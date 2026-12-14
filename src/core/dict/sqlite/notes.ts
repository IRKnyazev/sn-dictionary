// Reading-companion notes in user.db (ADR-0013): the user's saved words
// as editable notes with nicknames, a type, a trail of page-stamped
// events, and series glossaries.
//
// Every function takes `db: SqliteDb | null` and returns a result
// object: bad input and a missing user.db are answers ({ok:false,
// reason}), never throws. Only a real SQLite/IO failure rejects, so the
// UI can tell "you typed nothing" from "the save failed".
//
// Device statements autocommit one at a time (db.ts). Writes are
// ordered so a crash between two leaves a usable note: the entry row is
// written before its nicknames and trail, and deleted after them.

import {normalizeKey} from '../normalizeKey';
import type {SqliteDb} from './db';
import {runAdditiveColumnMigration} from './db';
import * as S from './notesSchema';
import {
  GENERAL_GLOSSARY_ID,
  NO_PLACE,
  isNoteCategory,
  type BookGlossary,
  type Glossary,
  type GlossaryInfo,
  type Note,
  type NoteCategory,
  type NoteEvent,
  type NoteEventKind,
  type NoteSummary,
  type ReadingPlace,
  type SeriesSuggestion,
} from '../../notes/types';
import {baseName, bookTitle, folderOf} from '../../notes/readingPlace';

export const MAX_HEADWORD_LEN = 128;
export const MAX_DEFINITION_LEN = 8192;
export const MAX_LINE_LEN = 2000;
export const MAX_ALIASES = 40;
export const MAX_GLOSSARY_NAME_LEN = 80;

type Now = () => string;
const isoNow: Now = () => new Date().toISOString();

export type NoteFailure =
  | 'no-db'
  | 'empty-name'
  | 'empty-line'
  | 'too-long'
  | 'not-found'
  | 'no-glossary';

export type NoteWriteResult =
  | {ok: true; id: number}
  | {ok: false; reason: NoteFailure}
  // Another note in the same glossary already has this name.
  | {ok: false; reason: 'exists'; id: number};

export type GlossaryFailure =
  | 'no-db'
  | 'empty-name'
  | 'too-long'
  | 'not-found'
  | 'general'
  | 'not-empty';

export type GlossaryWriteResult =
  | {ok: true; glossary: Glossary}
  | {ok: false; reason: GlossaryFailure}
  | {ok: false; reason: 'exists'; glossary: Glossary};

const isUniqueViolation = (e: unknown): boolean =>
  /UNIQUE constraint/i.test(String(e));

// --- migration ------------------------------------------------------

// Bring user.db up to the notes schema. Idempotent; run on every start
// after the entries table exists. Duplicate saves of the same word (the
// old insert-only form) are merged first so the one-note-per-name index
// can be created; if it still can't (an unexpected duplicate), notes
// keep working without it and the next start tries again.
export const migrateNotes = async (
  db: SqliteDb,
  now: Now = isoNow,
  logger?: {warn: (msg: string) => void},
): Promise<void> => {
  await db.run(S.CREATE_GLOSSARIES_TABLE);
  await db.run(S.SEED_GENERAL_GLOSSARY, [now()]);
  await db.run(S.CREATE_GLOSSARY_BOOKS_TABLE);
  await db.run(S.CREATE_GLOSSARY_BOOKS_TITLE_INDEX);
  await runAdditiveColumnMigration(db, S.ALTER_ENTRIES_ADD_GLOSSARY);
  await runAdditiveColumnMigration(db, S.ALTER_ENTRIES_ADD_UPDATED_AT);
  await runAdditiveColumnMigration(db, S.ALTER_ENTRIES_ADD_CATEGORY);
  await db.run(S.CREATE_NOTE_ALIASES_TABLE);
  await db.run(S.CREATE_NOTE_ALIASES_KEY_INDEX);
  await db.run(S.CREATE_NOTE_ALIASES_ENTRY_INDEX);
  await db.run(S.CREATE_NOTE_EVENTS_TABLE);
  await db.run(S.CREATE_NOTE_EVENTS_ENTRY_INDEX);
  await mergeDuplicateNotes(db);
  try {
    await db.run(S.CREATE_ENTRIES_GLOSSARY_KEY_UNIQUE);
  } catch (e) {
    logger?.warn(`[notes] one-note-per-name index not created: ${(e as Error).message}`);
  }
};

// Merge rows that share a name in a glossary into the oldest one: the
// later bodies are appended (skipping any the kept body already holds,
// so a re-run after a crash doesn't repeat them), their trail and
// nicknames move over, then the later rows go. Returns how many names
// were merged.
export const mergeDuplicateNotes = async (db: SqliteDb): Promise<number> => {
  const groups = await db.query<{glossary_id: number; key: string}>(
    S.SELECT_DUPLICATE_KEYS,
  );
  for (const group of groups) {
    const rows = await db.query<{id: number; definition: string}>(
      S.SELECT_ENTRIES_FOR_KEY_OLDEST_FIRST,
      [group.glossary_id, group.key],
    );
    const [keep, ...rest] = rows;
    let body = keep.definition;
    for (const row of rest) {
      const extra = row.definition.trim();
      if (extra !== '' && !body.includes(extra)) {
        body = body.trim() === '' ? extra : `${body}\n\n${extra}`;
      }
    }
    if (body !== keep.definition) {
      await db.run(S.SET_NOTE_DEFINITION, [body, keep.id]);
    }
    for (const row of rest) {
      await db.run(S.MOVE_NOTE_EVENTS, [keep.id, row.id]);
      await db.run(S.MOVE_NOTE_ALIASES, [keep.id, row.id]);
      await db.run(S.DELETE_NOTE, [row.id]);
    }
  }
  return groups.length;
};

// --- input clean-up -------------------------------------------------

// Collapse runs of whitespace; a name is one line.
export const cleanName = (s: string): string => s.trim().replace(/\s+/g, ' ');

// Nicknames typed as one field: split on commas, semicolons and line
// breaks.
export const splitAliases = (text: string): string[] =>
  text
    .split(/[,;\n]/)
    .map(cleanName)
    .filter(s => s !== '');

// Drop empties, the note's own name, and repeats (by folded key), in
// order.
const cleanAliases = (aliases: readonly string[], ownKey: string): string[] => {
  const seen = new Set<string>([ownKey]);
  const out: string[] = [];
  for (const raw of aliases) {
    const word = cleanName(raw);
    const key = normalizeKey(word);
    if (key !== '' && !seen.has(key)) {
      seen.add(key);
      out.push(word);
    }
  }
  return out;
};

const validateName = (
  word: string,
): {ok: true; word: string} | {ok: false; reason: 'empty-name' | 'too-long'} => {
  const clean = cleanName(word);
  if (normalizeKey(clean) === '') {
    return {ok: false, reason: 'empty-name'};
  }
  if (clean.length > MAX_HEADWORD_LEN) {
    return {ok: false, reason: 'too-long'};
  }
  return {ok: true, word: clean};
};

const aliasesTooLong = (aliases: readonly string[]): boolean =>
  aliases.length > MAX_ALIASES || aliases.some(a => a.length > MAX_HEADWORD_LEN);

// --- reads ----------------------------------------------------------

const toEvent = (row: S.NoteEventRow): NoteEvent => ({
  id: row.id,
  kind: row.kind as NoteEventKind,
  at: row.at,
  book: row.book,
  page: row.page,
  totalPages: row.total_pages,
  anchor: row.anchor,
  text: row.text,
});

const glossaryName = (id: number, name: string | null): string =>
  name ?? (id === GENERAL_GLOSSARY_ID ? 'General' : '');

export const getNote = async (
  db: SqliteDb | null,
  id: number,
): Promise<Note | null> => {
  if (db === null) {
    return null;
  }
  const rows = await db.query<S.NoteRow>(S.SELECT_NOTE_BY_ID, [id]);
  if (rows.length === 0) {
    return null;
  }
  const row = rows[0];
  const [aliases, events] = await Promise.all([
    db.query<{word: string}>(S.SELECT_ALIASES_FOR_NOTE, [id]),
    db.query<S.NoteEventRow>(S.SELECT_EVENTS_FOR_NOTE, [id]),
  ]);
  return {
    id: row.id,
    word: row.word,
    definition: row.definition,
    category: isNoteCategory(row.category) ? row.category : null,
    glossary: {id: row.glossary_id, name: glossaryName(row.glossary_id, row.glossary_name)},
    aliases: aliases.map(a => a.word),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    events: events.map(toEvent),
  };
};

export const getNotes = async (
  db: SqliteDb | null,
  ids: readonly number[],
): Promise<Note[]> => {
  const notes: Note[] = [];
  for (const id of ids) {
    const note = await getNote(db, id);
    if (note !== null) {
      notes.push(note);
    }
  }
  return notes;
};

// The notes a looked-up key reaches in the given glossaries, in
// glossary order (a series before General), names before nicknames.
export const findNoteIds = async (
  db: SqliteDb | null,
  key: string,
  glossaryIds: readonly number[],
): Promise<number[]> => {
  if (db === null || key === '') {
    return [];
  }
  const ids: number[] = [];
  for (const glossaryId of glossaryIds) {
    const byName = await db.query<{id: number}>(S.SELECT_NOTE_ID_BY_NAME, [glossaryId, key]);
    const byAlias = await db.query<{id: number}>(S.SELECT_NOTE_ID_BY_ALIAS, [glossaryId, key]);
    for (const {id} of [...byName, ...byAlias]) {
      if (!ids.includes(id)) {
        ids.push(id);
      }
    }
  }
  return ids;
};

// Every note in the given glossaries, for the glossary browser. `book`
// fills each note's first page in that book.
export const listNotes = async (
  db: SqliteDb | null,
  glossaryIds: readonly number[],
  book: string | null = null,
): Promise<NoteSummary[]> => {
  if (db === null || glossaryIds.length === 0) {
    return [];
  }
  const rows = await db.query<S.NoteSummaryRow>(
    S.SELECT_NOTE_SUMMARIES_IN(glossaryIds.length),
    [...glossaryIds],
  );
  const aliasRows = await db.query<{entry_rowid: number; word: string}>(S.SELECT_ALL_ALIASES);
  const aliases = new Map<number, string[]>();
  for (const a of aliasRows) {
    const list = aliases.get(a.entry_rowid) ?? [];
    list.push(a.word);
    aliases.set(a.entry_rowid, list);
  }
  const firstPages = new Map<number, number>();
  if (book !== null) {
    const pages = await db.query<{entry_rowid: number; first_page: number}>(
      S.SELECT_FIRST_PAGES_IN_BOOK,
      [book],
    );
    for (const p of pages) {
      firstPages.set(p.entry_rowid, p.first_page);
    }
  }
  return rows.map(row => ({
    id: row.id,
    word: row.word,
    definition: row.definition,
    category: isNoteCategory(row.category) ? row.category : null,
    glossaryId: row.glossary_id,
    aliases: aliases.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    firstPage: firstPages.get(row.id) ?? null,
    lineCount: row.line_count,
  }));
};

// --- writes ---------------------------------------------------------

const logEvent = async (
  db: SqliteDb,
  id: number,
  kind: NoteEventKind,
  at: string,
  place: ReadingPlace,
  text: string | null,
): Promise<void> => {
  await db.run(S.INSERT_NOTE_EVENT, [
    id,
    kind,
    at,
    place.book,
    place.page,
    place.totalPages,
    place.anchor,
    text,
  ]);
};

const writeAliases = async (
  db: SqliteDb,
  id: number,
  aliases: readonly string[],
): Promise<void> => {
  await db.run(S.DELETE_ALIASES_FOR_NOTE, [id]);
  for (const word of aliases) {
    await db.run(S.INSERT_NOTE_ALIAS, [normalizeKey(word), id, word]);
  }
};

const glossaryExists = async (db: SqliteDb, id: number): Promise<boolean> =>
  (await db.query(S.SELECT_GLOSSARY_BY_ID, [id])).length > 0;

const nameOwner = async (
  db: SqliteDb,
  glossaryId: number,
  key: string,
): Promise<number | null> => {
  const rows = await db.query<{id: number}>(S.SELECT_NOTE_ID_BY_NAME, [glossaryId, key]);
  return rows.length > 0 ? rows[0].id : null;
};

export type NoteInput = {
  word: string;
  definition?: string;
  aliases?: readonly string[];
  category?: NoteCategory | null;
  glossaryId: number;
};

// Make a note. The summary may be empty (a name to fill in later). The
// trail starts with a `created` event at `place`.
export const createNote = async (
  db: SqliteDb | null,
  input: NoteInput,
  place: ReadingPlace = NO_PLACE,
  now: Now = isoNow,
): Promise<NoteWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  const name = validateName(input.word);
  if (!name.ok) {
    return name;
  }
  const definition = (input.definition ?? '').trim();
  const key = normalizeKey(name.word);
  const aliases = cleanAliases(input.aliases ?? [], key);
  if (definition.length > MAX_DEFINITION_LEN || aliasesTooLong(aliases)) {
    return {ok: false, reason: 'too-long'};
  }
  if (!(await glossaryExists(db, input.glossaryId))) {
    return {ok: false, reason: 'no-glossary'};
  }
  const existing = await nameOwner(db, input.glossaryId, key);
  if (existing !== null) {
    return {ok: false, reason: 'exists', id: existing};
  }
  const at = now();
  try {
    await db.run(S.INSERT_NOTE, [
      key,
      name.word,
      definition,
      at,
      input.glossaryId,
      input.category ?? null,
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const owner = await nameOwner(db, input.glossaryId, key);
      if (owner !== null) {
        return {ok: false, reason: 'exists', id: owner};
      }
    }
    throw e;
  }
  // The (glossary, name) pair is unique, so this finds the row just
  // written; the port has no insert-id.
  const id = (await nameOwner(db, input.glossaryId, key)) as number;
  await writeAliases(db, id, aliases);
  await logEvent(db, id, 'created', at, place, null);
  return {ok: true, id};
};

export type NoteChanges = {
  word?: string;
  definition?: string;
  aliases?: readonly string[];
  category?: NoteCategory | null;
  glossaryId?: number;
};

// Change a note. A new name keeps the old one as a nickname (so the
// name you knew them by still finds them) and logs `renamed`; a new
// summary logs `edited` with the previous text, so nothing typed is
// lost. Omitted fields keep their values.
export const updateNote = async (
  db: SqliteDb | null,
  id: number,
  changes: NoteChanges,
  place: ReadingPlace = NO_PLACE,
  now: Now = isoNow,
): Promise<NoteWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  const rows = await db.query<S.NoteRow>(S.SELECT_NOTE_BY_ID, [id]);
  if (rows.length === 0) {
    return {ok: false, reason: 'not-found'};
  }
  const row = rows[0];
  const name = validateName(changes.word ?? row.word);
  if (!name.ok) {
    return name;
  }
  const definition =
    changes.definition === undefined ? row.definition : changes.definition.trim();
  const glossaryId = changes.glossaryId ?? row.glossary_id;
  const category =
    changes.category === undefined
      ? isNoteCategory(row.category)
        ? row.category
        : null
      : changes.category;
  const key = normalizeKey(name.word);
  const oldKey = normalizeKey(row.word);
  const current = (await db.query<{word: string}>(S.SELECT_ALIASES_FOR_NOTE, [id])).map(
    a => a.word,
  );
  const wanted = [...(changes.aliases ?? current)];
  if (key !== oldKey) {
    wanted.unshift(row.word);
  }
  const aliases = cleanAliases(wanted, key);
  if (definition.length > MAX_DEFINITION_LEN || aliasesTooLong(aliases)) {
    return {ok: false, reason: 'too-long'};
  }
  if (glossaryId !== row.glossary_id && !(await glossaryExists(db, glossaryId))) {
    return {ok: false, reason: 'no-glossary'};
  }
  if (key !== oldKey || glossaryId !== row.glossary_id) {
    const owner = await nameOwner(db, glossaryId, key);
    if (owner !== null && owner !== id) {
      return {ok: false, reason: 'exists', id: owner};
    }
  }
  const at = now();
  try {
    await db.run(S.UPDATE_NOTE, [key, name.word, definition, category, glossaryId, at, id]);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const owner = await nameOwner(db, glossaryId, key);
      if (owner !== null && owner !== id) {
        return {ok: false, reason: 'exists', id: owner};
      }
    }
    throw e;
  }
  if (aliases.join('\n') !== current.join('\n')) {
    await writeAliases(db, id, aliases);
  }
  if (name.word !== row.word) {
    await logEvent(db, id, 'renamed', at, place, row.word);
  }
  if (definition !== row.definition) {
    await logEvent(db, id, 'edited', at, place, row.definition);
  }
  return {ok: true, id};
};

// Add a page-stamped line to a note's trail ("p. 210: revealed as a
// Forsaken"). The quick way to update a note while reading.
export const addNoteLine = async (
  db: SqliteDb | null,
  id: number,
  text: string,
  place: ReadingPlace = NO_PLACE,
  now: Now = isoNow,
): Promise<NoteWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  const line = text.trim();
  if (line === '') {
    return {ok: false, reason: 'empty-line'};
  }
  if (line.length > MAX_LINE_LEN) {
    return {ok: false, reason: 'too-long'};
  }
  if ((await db.query(S.SELECT_NOTE_BY_ID, [id])).length === 0) {
    return {ok: false, reason: 'not-found'};
  }
  const at = now();
  await logEvent(db, id, 'note', at, place, line);
  await db.run(S.TOUCH_NOTE, [at, id]);
  return {ok: true, id};
};

// Correct a line (its page stays). Empty text removes it. Only `note`
// lines can change: the rest of the trail is history.
export const editNoteLine = async (
  db: SqliteDb | null,
  eventId: number,
  text: string,
  now: Now = isoNow,
): Promise<NoteWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  const rows = await db.query<S.NoteEventRow>(S.SELECT_EVENT_BY_ID, [eventId]);
  if (rows.length === 0 || rows[0].kind !== 'note') {
    return {ok: false, reason: 'not-found'};
  }
  const noteId = rows[0].entry_rowid;
  const line = text.trim();
  if (line.length > MAX_LINE_LEN) {
    return {ok: false, reason: 'too-long'};
  }
  if (line === '') {
    await db.run(S.DELETE_EVENT, [eventId]);
  } else {
    await db.run(S.UPDATE_EVENT_TEXT, [line, eventId]);
  }
  await db.run(S.TOUCH_NOTE, [now(), noteId]);
  return {ok: true, id: noteId};
};

// Delete a note with its nicknames and trail. The entry goes last: a
// rowid can be reused once it is the highest, so leftovers must not
// outlive it.
export const deleteNote = async (
  db: SqliteDb | null,
  id: number,
): Promise<NoteWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  if ((await db.query(S.SELECT_NOTE_BY_ID, [id])).length === 0) {
    return {ok: false, reason: 'not-found'};
  }
  await db.run(S.DELETE_EVENTS_FOR_NOTE, [id]);
  await db.run(S.DELETE_ALIASES_FOR_NOTE, [id]);
  await db.run(S.DELETE_NOTE, [id]);
  return {ok: true, id};
};

// --- glossaries -----------------------------------------------------

export const listGlossaries = async (
  db: SqliteDb | null,
): Promise<GlossaryInfo[]> => {
  if (db === null) {
    return [{id: GENERAL_GLOSSARY_ID, name: 'General', noteCount: 0, books: []}];
  }
  const rows = await db.query<{id: number; name: string; note_count: number}>(
    S.SELECT_GLOSSARIES,
  );
  const books = await db.query<{book: string; glossary_id: number}>(
    S.SELECT_ALL_GLOSSARY_BOOKS,
  );
  return rows.map(row => ({
    id: row.id,
    name: row.name,
    noteCount: row.note_count,
    books: books.filter(b => b.glossary_id === row.id).map(b => b.book),
  }));
};

const validateGlossaryName = (
  name: string,
): {ok: true; name: string} | {ok: false; reason: 'empty-name' | 'too-long'} => {
  const clean = cleanName(name);
  if (clean === '') {
    return {ok: false, reason: 'empty-name'};
  }
  if (clean.length > MAX_GLOSSARY_NAME_LEN) {
    return {ok: false, reason: 'too-long'};
  }
  return {ok: true, name: clean};
};

const glossaryNamed = async (db: SqliteDb, name: string): Promise<Glossary | null> => {
  const rows = await db.query<Glossary>(S.SELECT_GLOSSARY_BY_NAME, [name]);
  return rows.length > 0 ? rows[0] : null;
};

// A new series glossary. Names are unique ignoring case.
export const createGlossary = async (
  db: SqliteDb | null,
  name: string,
  now: Now = isoNow,
): Promise<GlossaryWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  const valid = validateGlossaryName(name);
  if (!valid.ok) {
    return valid;
  }
  const existing = await glossaryNamed(db, valid.name);
  if (existing !== null) {
    return {ok: false, reason: 'exists', glossary: existing};
  }
  await db.run(S.INSERT_GLOSSARY, [valid.name, now()]);
  return {ok: true, glossary: (await glossaryNamed(db, valid.name)) as Glossary};
};

export const renameGlossary = async (
  db: SqliteDb | null,
  id: number,
  name: string,
): Promise<GlossaryWriteResult> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  if (id === GENERAL_GLOSSARY_ID) {
    return {ok: false, reason: 'general'};
  }
  const valid = validateGlossaryName(name);
  if (!valid.ok) {
    return valid;
  }
  if (!(await glossaryExists(db, id))) {
    return {ok: false, reason: 'not-found'};
  }
  const existing = await glossaryNamed(db, valid.name);
  if (existing !== null && existing.id !== id) {
    return {ok: false, reason: 'exists', glossary: existing};
  }
  await db.run(S.RENAME_GLOSSARY, [valid.name, id]);
  return {ok: true, glossary: {id, name: valid.name}};
};

// Delete a series. Only an empty one: its notes would otherwise have
// nowhere to go. Its books become unassigned (asked again on their next
// note).
export const deleteGlossary = async (
  db: SqliteDb | null,
  id: number,
): Promise<{ok: true} | {ok: false; reason: GlossaryFailure}> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  if (id === GENERAL_GLOSSARY_ID) {
    return {ok: false, reason: 'general'};
  }
  if (!(await glossaryExists(db, id))) {
    return {ok: false, reason: 'not-found'};
  }
  const [{n}] = await db.query<{n: number}>(S.COUNT_NOTES_IN_GLOSSARY, [id]);
  if (n > 0) {
    return {ok: false, reason: 'not-empty'};
  }
  await db.run(S.DELETE_BOOKS_IN_GLOSSARY, [id]);
  await db.run(S.DELETE_GLOSSARY, [id]);
  return {ok: true};
};

// Which glossary `book` is in. A book never assigned is looked up by
// file name too, so moving a book to another folder keeps its series.
export const getBookGlossary = async (
  db: SqliteDb | null,
  book: string,
): Promise<BookGlossary> => {
  const unassigned: BookGlossary = {book, assigned: false, series: null};
  if (db === null) {
    return unassigned;
  }
  let rows = await db.query<{glossary_id: number; name: string | null}>(
    S.SELECT_BOOK_GLOSSARY,
    [book],
  );
  if (rows.length === 0) {
    rows = await db.query(S.SELECT_BOOK_GLOSSARY_BY_TITLE, [baseName(book)]);
  }
  // A row pointing at a deleted glossary counts as never asked.
  if (rows.length === 0 || rows[0].name === null) {
    return unassigned;
  }
  const {glossary_id: id, name} = rows[0];
  return {
    book,
    assigned: true,
    series: id === GENERAL_GLOSSARY_ID ? null : {id, name},
  };
};

// Put a book in a series, or in General for "no series".
export const assignBook = async (
  db: SqliteDb | null,
  book: string,
  glossaryId: number,
  now: Now = isoNow,
): Promise<{ok: true} | {ok: false; reason: 'no-db' | 'not-found'}> => {
  if (db === null) {
    return {ok: false, reason: 'no-db'};
  }
  if (!(await glossaryExists(db, glossaryId))) {
    return {ok: false, reason: 'not-found'};
  }
  await db.run(S.UPSERT_BOOK_GLOSSARY, [book, baseName(book), glossaryId, now()]);
  return {ok: true};
};

// Forget a book's series (it will be asked again).
export const unassignBook = async (
  db: SqliteDb | null,
  book: string,
): Promise<void> => {
  if (db !== null) {
    await db.run(S.DELETE_BOOK, [book]);
  }
};

// Folder names that hold every kind of book on a Supernote, so they say
// nothing about a series.
const GENERIC_FOLDERS = new Set(
  ['document', 'documents', 'books', 'book', 'ebooks', 'note', 'notes', 'inbox', 'export', 'mystyle', 'download', 'downloads', '0', 'emulated', 'storage', 'sdcard'],
);

// Suggestions for a book that has no series yet: the series of other
// books in its folder (the most books first), and a name for a new one.
// The new name is the folder's, or the book's title when the folder is a
// generic one like Document.
export const suggestSeries = async (
  db: SqliteDb | null,
  book: string,
): Promise<SeriesSuggestion> => {
  const folder = folderOf(book);
  const folderName = baseName(folder);
  const fromFolder = folderName !== '' && !GENERIC_FOLDERS.has(folderName.toLowerCase());
  const newName = fromFolder ? folderName : bookTitle(book);
  if (db === null) {
    return {sameFolder: [], newName, fromFolder};
  }
  const rows = await db.query<{book: string; glossary_id: number}>(
    S.SELECT_ALL_GLOSSARY_BOOKS,
  );
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (row.book !== book && row.glossary_id !== GENERAL_GLOSSARY_ID && folderOf(row.book) === folder) {
      counts.set(row.glossary_id, (counts.get(row.glossary_id) ?? 0) + 1);
    }
  }
  const glossaries = await db.query<{id: number; name: string}>(S.SELECT_GLOSSARIES);
  const sameFolder = glossaries
    .filter(g => counts.has(g.id))
    .sort((a, b) => (counts.get(b.id) as number) - (counts.get(a.id) as number))
    .map(g => ({id: g.id, name: g.name}));
  return {sameFolder, newName, fromFolder};
};

// The glossaries whose notes show in `book`: its series (if any), then
// General.
export const visibleGlossaryIds = async (
  db: SqliteDb | null,
  book: string | null,
): Promise<number[]> => {
  if (book === null) {
    return [GENERAL_GLOSSARY_ID];
  }
  const {series} = await getBookGlossary(db, book);
  return series === null ? [GENERAL_GLOSSARY_ID] : [series.id, GENERAL_GLOSSARY_ID];
};
