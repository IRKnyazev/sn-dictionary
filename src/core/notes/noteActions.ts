// What the popup can do with notes (ADR-0013), off the device: read the
// reading context, save a note from the form, add or correct a line,
// delete, and jump back to where a line was written. index.js supplies
// the SDK ports; everything here is host-tested.

import type {APIResponse, Logger} from '../../sdk/types';
import type {SqliteDb} from '../dict/sqlite/db';
import {
  addNoteLine,
  assignBook,
  createGlossary,
  createNote,
  deleteGlossary,
  deleteNote,
  editNoteLine,
  findNoteIds,
  getBookGlossary,
  getNotes,
  listGlossaries,
  listNotes,
  renameGlossary,
  splitAliases,
  suggestSeries,
  updateNote,
  visibleGlossaryIds,
  type GlossaryFailure,
  type NoteFailure,
} from '../dict/sqlite/notes';
import {notesEntry} from '../dict/sqlite/notesSource';
import {normalizeKey} from '../dict/normalizeKey';
import type {LookupResult} from '../lookup';
import {getAppSetting, setAppSetting} from '../dict/sqlite/settings';
import {callWithDeadline} from '../../sdk/withDeadline';
import {NOTE_TYPES_KEY, parseNoteTypes, serializeNoteTypes, type NoteType} from './noteTypes';
import {readPlace, scaledPage, type PlaceDeps} from './readingPlace';
import {
  exportFileName,
  glossaryCsv,
  glossaryMarkdown,
  type ExportLabels,
} from './exportGlossary';
import {
  GENERAL_GLOSSARY_ID,
  type BookGlossary,
  type GlossaryInfo,
  type NoteCategory,
  type NoteSummary,
  type ReadingPlace,
  type SeriesSuggestion,
} from './types';

export const SPOILER_SHIELD_KEY = 'spoilerShield';

export type NotesContext = {
  // False when user.db or the notes tables are missing: the popup then
  // shows notes read-only.
  available: boolean;
  // Book, page and page count now (no anchor).
  place: ReadingPlace;
  // The open book's series; null when the book is unknown.
  bookGlossary: BookGlossary | null;
  // For a book never asked about: what to offer in the series question.
  suggestion: SeriesSuggestion | null;
  glossaries: GlossaryInfo[];
  // Hide trail lines written later in this book than the current page.
  spoilerShield: boolean;
};

// Where a note goes: an existing glossary, or a new series made on save.
export type NoteTarget =
  | {kind: 'glossary'; id: number}
  | {kind: 'new-series'; name: string};

export type NoteDraft = {
  // null for a new note.
  id: number | null;
  word: string;
  definition: string;
  // As typed: comma-separated.
  aliases: string;
  category: NoteCategory | null;
  target: NoteTarget;
  // Also record the target as this book's series (the answer to the
  // ask-once series question; General means "no series").
  assignBook: boolean;
  // The selected text, to find the sentence around it on this page.
  term?: string;
};

export type NoteOutcome =
  | {ok: true; id: number; word?: string}
  | {ok: false; reason: NoteFailure | GlossaryFailure | 'exists' | 'unavailable'; id?: number};

export type JumpTarget = Pick<ReadingPlace, 'book' | 'page' | 'totalPages' | 'anchor'>;

// The glossary browser's two views: the open book's notes (its series
// and General), or every glossary.
export type GlossaryScope = 'book' | 'all';

export type GlossaryData = {
  ctx: NotesContext;
  // In the scope's glossaries; first pages are in the open book.
  notes: NoteSummary[];
};

// noAccess: shared storage isn't allowed. `saved`: the files written
// before the failure, now newer than the rest.
export type ExportOutcome =
  | {ok: true; paths: string[]}
  | {ok: false; reason: 'unavailable' | 'noAccess' | 'failed'; saved?: string[]};

export type NoteActions = {
  notesContext(): Promise<NotesContext>;
  saveNote(draft: NoteDraft): Promise<NoteOutcome>;
  addNoteLine(id: number, text: string, term?: string): Promise<NoteOutcome>;
  editNoteLine(eventId: number, text: string): Promise<NoteOutcome>;
  confirmDeleteNote(word: string): Promise<boolean>;
  deleteNote(id: number): Promise<NoteOutcome>;
  setSpoilerShield(on: boolean): Promise<void>;
  // The reader's note types (noteTypes.ts): read (defaults when unset)
  // and replace. Optional so older fakes and hosts still fit.
  noteTypes?(): Promise<NoteType[]>;
  setNoteTypes?(types: NoteType[]): Promise<void>;
  // Close the popup and go to the page; false when the SDK refused.
  jumpTo(target: JumpTarget): Promise<boolean>;
  // The glossary browser (ADR-0013).
  glossary(scope: GlossaryScope): Promise<GlossaryData>;
  // A note as a lookup result, by id (a row in the browser) or by name in
  // any glossary, the open book's first (to show a note again after an
  // edit). null when there is no such note.
  noteResult(by: {id: number} | {word: string}): Promise<LookupResult | null>;
  renameSeries(id: number, name: string): Promise<NoteOutcome>;
  // Only an empty series can go; its books are asked again.
  deleteSeries(id: number): Promise<NoteOutcome>;
  // Put the open book in a series (General: no series).
  setBookSeries(target: NoteTarget): Promise<NoteOutcome>;
  // Write a glossary as Markdown and CSV; the paths written.
  exportGlossary(id: number, labels: ExportLabels): Promise<ExportOutcome>;
};

export type NoteActionDeps = {
  // The live user.db, or null when degraded.
  db: () => SqliteDb | null;
  // False when the notes migration failed.
  ready: boolean;
  place: PlaceDeps;
  nav: {
    jumpToPage: (page: number) => Promise<APIResponse<boolean>>;
    openFile: (path: string, page: number) => Promise<APIResponse<boolean>>;
  };
  closePopup: () => void;
  // The native two-button "delete this note?" confirm; true to delete.
  confirmDelete: (word: string) => Promise<boolean>;
  logger: Pick<Logger, 'log' | 'warn'>;
  now?: () => string;
  // Write a text file to the export folder; its full path, or null when
  // shared storage isn't allowed. Absent: no export.
  exportFile?: (name: string, text: string) => Promise<string | null>;
};

// The stored name of General (notesSchema), for its export's file name.
const GENERAL_FILE_TITLE = 'General';

// How far either side of the scaled page to look for the anchor
// sentence after an EPUB reflow.
export const ANCHOR_SEARCH_RADIUS = 3;

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

// Does this page hold the anchor sentence? A page break can cut the
// sentence, so its first or last 40 characters are enough.
export const pageHasAnchor = (pageText: string, anchor: string): boolean => {
  const text = squash(pageText);
  const a = squash(anchor);
  if (a === '') {
    return false;
  }
  return text.includes(a) || text.includes(a.slice(0, 40)) || text.includes(a.slice(-40));
};

// Pages to search, nearest first: p, p+1, p-1, p+2, ...
export const searchOrder = (page: number, total: number | null, radius: number): number[] => {
  const pages: number[] = [];
  for (let d = 0; d <= radius; d++) {
    for (const p of d === 0 ? [page] : [page + d, page - d]) {
      if (p >= 0 && (total === null || p < total)) {
        pages.push(p);
      }
    }
  }
  return pages;
};

export const createNoteActions = (deps: NoteActionDeps): NoteActions => {
  const db = (): SqliteDb | null => (deps.ready ? deps.db() : null);
  const ms = deps.place.timeoutMs ?? 3000;
  const sdk = <T>(name: string, call: () => Promise<APIResponse<T>>) =>
    callWithDeadline('notes', name, call, ms, deps.logger);
  const now = deps.now ?? (() => new Date().toISOString());

  const notesContext = async (): Promise<NotesContext> => {
    const d = db();
    const place = await readPlace(deps.place);
    const bookGlossary = place.book === null ? null : await getBookGlossary(d, place.book);
    const suggestion =
      place.book !== null && bookGlossary !== null && !bookGlossary.assigned
        ? await suggestSeries(d, place.book)
        : null;
    return {
      available: d !== null,
      place,
      bookGlossary,
      suggestion,
      glossaries: await listGlossaries(d),
      spoilerShield: (await getAppSetting(d, SPOILER_SHIELD_KEY)) !== '0',
    };
  };

  const saveNote = async (draft: NoteDraft): Promise<NoteOutcome> => {
    const d = db();
    if (d === null) {
      return {ok: false, reason: 'unavailable'};
    }
    // A new series whose name is taken uses the existing one.
    const chosen = await targetGlossary(d, draft.target);
    if (!chosen.ok) {
      return chosen;
    }
    const glossaryId = chosen.id;
    const place = await readPlace(deps.place, [draft.term ?? '', draft.word]);
    const fields = {
      word: draft.word,
      definition: draft.definition,
      aliases: splitAliases(draft.aliases),
      category: draft.category,
      glossaryId,
    };
    const result =
      draft.id === null
        ? await createNote(d, fields, place, now)
        : await updateNote(d, draft.id, fields, place, now);
    if (!result.ok) {
      return result;
    }
    if (draft.assignBook && place.book !== null) {
      await assignBook(d, place.book, glossaryId, now);
    }
    return {ok: true, id: result.id, word: draft.word.trim()};
  };

  // A new series by name (or the one already called that), else the
  // glossary given.
  const targetGlossary = async (
    d: SqliteDb,
    target: NoteTarget,
  ): Promise<{ok: true; id: number} | {ok: false; reason: GlossaryFailure}> => {
    if (target.kind === 'glossary') {
      return {ok: true, id: target.id};
    }
    const made = await createGlossary(d, target.name, now);
    return made.ok || made.reason === 'exists'
      ? {ok: true, id: made.glossary.id}
      : {ok: false, reason: made.reason};
  };

  const glossary = async (scope: GlossaryScope): Promise<GlossaryData> => {
    const ctx = await notesContext();
    const d = db();
    const ids =
      scope === 'all'
        ? ctx.glossaries.map(g => g.id)
        : await visibleGlossaryIds(d, ctx.place.book);
    return {ctx, notes: await listNotes(d, ids, ctx.place.book)};
  };

  const noteResult = async (
    by: {id: number} | {word: string},
  ): Promise<LookupResult | null> => {
    const d = db();
    if (d === null) {
      return null;
    }
    let notes;
    let queriedFor: string;
    if ('id' in by) {
      notes = await getNotes(d, [by.id]);
      queriedFor = notes[0]?.word ?? '';
    } else {
      const book = await sdk('getCurrentFilePath', () => deps.place.comm.getCurrentFilePath());
      const first = await visibleGlossaryIds(d, book);
      const rest = (await listGlossaries(d)).map(g => g.id).filter(id => !first.includes(id));
      notes = await getNotes(d, await findNoteIds(d, normalizeKey(by.word), [...first, ...rest]));
      queriedFor = by.word;
    }
    if (notes.length === 0) {
      return null;
    }
    return {queriedFor, hits: [{source: 'User', entry: notesEntry(notes)}], loading: []};
  };

  const seriesOutcome = async (
    run: (d: SqliteDb) => Promise<{ok: true} | {ok: false; reason: GlossaryFailure | 'exists'}>,
    id: number,
  ): Promise<NoteOutcome> => {
    const d = db();
    if (d === null) {
      return {ok: false, reason: 'unavailable'};
    }
    const result = await run(d);
    return result.ok ? {ok: true, id} : {ok: false, reason: result.reason};
  };

  const setBookSeries = async (target: NoteTarget): Promise<NoteOutcome> => {
    const d = db();
    if (d === null) {
      return {ok: false, reason: 'unavailable'};
    }
    const book = await sdk('getCurrentFilePath', () => deps.place.comm.getCurrentFilePath());
    if (book === null) {
      return {ok: false, reason: 'not-found'};
    }
    const chosen = await targetGlossary(d, target);
    if (!chosen.ok) {
      return chosen;
    }
    const assigned = await assignBook(d, book, chosen.id, now);
    return assigned.ok ? {ok: true, id: chosen.id} : assigned;
  };

  const exportGlossary = async (id: number, labels: ExportLabels): Promise<ExportOutcome> => {
    const d = db();
    const write = deps.exportFile;
    if (d === null || write === undefined) {
      return {ok: false, reason: 'unavailable'};
    }
    const paths: string[] = [];
    const failed = (reason: 'noAccess' | 'failed'): ExportOutcome =>
      paths.length > 0 ? {ok: false, reason, saved: paths} : {ok: false, reason};
    try {
      const notes = await getNotes(d, (await listNotes(d, [id])).map(n => n.id));
      // General's file is named in English, as it is stored: its label in
      // the user's language could be a series' name too.
      const fileTitle = id === GENERAL_GLOSSARY_ID ? GENERAL_FILE_TITLE : labels.title;
      const files: [string, string][] = [
        [exportFileName(fileTitle, 'md'), glossaryMarkdown(notes, labels)],
        [exportFileName(fileTitle, 'csv'), glossaryCsv(notes, labels.title, labels.categories)],
      ];
      for (const [name, text] of files) {
        const path = await write(name, text);
        if (path === null) {
          return failed('noAccess');
        }
        paths.push(path);
      }
      return {ok: true, paths};
    } catch (e) {
      deps.logger.warn(`[notes] export failed: ${String((e as Error | null)?.message ?? e)}`);
      return failed('failed');
    }
  };

  const lineOutcome = async (
    run: (d: SqliteDb) => Promise<{ok: true; id: number} | {ok: false; reason: NoteFailure} | {ok: false; reason: 'exists'; id: number}>,
  ): Promise<NoteOutcome> => {
    const d = db();
    if (d === null) {
      return {ok: false, reason: 'unavailable'};
    }
    const result = await run(d);
    return result.ok ? {ok: true, id: result.id} : result;
  };

  const jumpTo = async (target: JumpTarget): Promise<boolean> => {
    if (target.page === null) {
      return false;
    }
    const current = await sdk('getCurrentFilePath', () => deps.place.comm.getCurrentFilePath());
    deps.closePopup();
    if (target.book !== null && current !== null && target.book !== current) {
      // Another book: open it at the recorded page. Its layout is only
      // known once open, so no reflow correction here.
      const opened = await sdk('openFile', () => deps.nav.openFile(target.book as string, target.page as number));
      return opened === true;
    }
    const total = await sdk('getCurrentTotalPages', () => deps.place.doc.getCurrentTotalPages());
    let page = scaledPage(target.page, target.totalPages, total);
    if (target.anchor !== null && target.totalPages !== total) {
      for (const p of searchOrder(page, total, ANCHOR_SEARCH_RADIUS)) {
        const text = await sdk('getCurrentDocText', () => deps.place.doc.getCurrentDocText(p));
        if (text !== null && pageHasAnchor(text, target.anchor)) {
          page = p;
          break;
        }
      }
    }
    const jumped = await sdk('jumpToPage', () => deps.nav.jumpToPage(page));
    return jumped === true;
  };

  return {
    notesContext,
    saveNote,
    addNoteLine: async (id, text, term) => {
      const d = db();
      const place = d === null ? undefined : await readPlace(deps.place, term);
      return lineOutcome(x => addNoteLine(x, id, text, place, now));
    },
    editNoteLine: (eventId, text) => lineOutcome(x => editNoteLine(x, eventId, text, now)),
    confirmDeleteNote: word => deps.confirmDelete(word),
    deleteNote: id => lineOutcome(x => deleteNote(x, id)),
    setSpoilerShield: async on => {
      await setAppSetting(db(), SPOILER_SHIELD_KEY, on ? '1' : '0', deps.logger);
    },
    noteTypes: async () => parseNoteTypes(await getAppSetting(db(), NOTE_TYPES_KEY)),
    setNoteTypes: async types => {
      await setAppSetting(db(), NOTE_TYPES_KEY, serializeNoteTypes(types), deps.logger);
    },
    jumpTo,
    glossary,
    noteResult,
    renameSeries: (id, name) => seriesOutcome(x => renameGlossary(x, id, name), id),
    deleteSeries: id => seriesOutcome(x => deleteGlossary(x, id), id),
    setBookSeries,
    exportGlossary,
  };
};

// The General glossary id, re-exported for the UI.
export {GENERAL_GLOSSARY_ID};
