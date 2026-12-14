// A Kindle-format copy of the lookup history (ADR-0011). Our vocab.db
// keeps one plain `lookups` table; tools made for the Kindle Vocabulary
// Builder (flashcard importers, Anki add-ons) read Kindle's own tables
// instead. On request, Settings writes EXPORT/SnDict/Kindle/vocab.db with
// those tables, rebuilt from the history each time:
//
//   WORDS      one row per word: id "en:<stem>", the form first looked
//              up, its stem (our normalized key), first lookup time
//   LOOKUPS    one row per lookup: the word, book and dictionary keys,
//              the sentence (usage), the time
//   BOOK_INFO  one row per book: the file name as the title; id and guid
//              are the same key, since tools join on either. Lookups
//              made outside a book go under a book titled "SnDict"
//   DICT_INFO  one row for SnDict
//
// Timestamps are milliseconds since 1970, as on a Kindle. The history
// stores no author or page, so authors and pos are empty. It doesn't
// store the language of a lookup either, so every word is marked
// English ("en"), whatever the dictionary.

import {bookTitle} from '../../notes/readingPlace';
import type {OpenSqliteDb, SqlParam, SqliteDb} from './db';
import {CREATE_LOOKUPS_TABLE, LOOKUPS_JOURNAL_MODE} from './schema';
import {normalizeKey} from '../normalizeKey';

export const KINDLE_TABLES = ['WORDS', 'LOOKUPS', 'BOOK_INFO', 'DICT_INFO'] as const;

export const CREATE_KINDLE_TABLES = [
  'CREATE TABLE WORDS (id TEXT PRIMARY KEY NOT NULL UNIQUE, word TEXT, stem TEXT, ' +
    'lang TEXT, category INTEGER DEFAULT 0, timestamp INTEGER DEFAULT 0, profileid TEXT)',
  'CREATE TABLE LOOKUPS (id TEXT PRIMARY KEY NOT NULL, word_key TEXT, book_key TEXT, ' +
    'dict_key TEXT, pos TEXT, usage TEXT, timestamp INTEGER DEFAULT 0)',
  'CREATE TABLE BOOK_INFO (id TEXT PRIMARY KEY NOT NULL, asin TEXT, guid TEXT, lang TEXT, ' +
    'title TEXT, authors TEXT)',
  'CREATE TABLE DICT_INFO (id TEXT PRIMARY KEY NOT NULL, asin TEXT, langin TEXT, langout TEXT)',
];

export const SELECT_LOOKUPS_IN_ORDER =
  'SELECT word, usage, book, timestamp FROM lookups ORDER BY timestamp, rowid';

export const DICT_KEY = 'sndict';
// The book of lookups made outside one. Book keys are "sndict:<file>",
// so this one can't clash with a book's.
export const NO_BOOK_KEY = DICT_KEY;
const NO_BOOK_TITLE = 'SnDict';
// Kindle's "learning" category (100 is "mastered").
const LEARNING = 0;
// SQLite's oldest limit on bound values per statement is 999.
const MAX_PARAMS = 900;

export type LookupRow = {
  word: string;
  usage: string | null;
  book: string | null;
  timestamp: string;
};

export type KindleRows = {
  words: SqlParam[][];
  lookups: SqlParam[][];
  books: SqlParam[][];
  dicts: SqlParam[][];
};

// Nothing but spaces and ASCII punctuation, once normalizeKey has folded
// curly quotes, dashes and the ellipsis to ASCII.
const NOT_A_WORD = /^[\s!-/:-@[-`{-~]*$/;

const millis = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

// The history as Kindle rows, in the column order of the tables above.
// Lookups of nothing (an empty or punctuation-only selection) are left
// out.
export const kindleRows = (rows: readonly LookupRow[], lang = 'en'): KindleRows => {
  const words = new Map<string, SqlParam[]>();
  const books = new Map<string, SqlParam[]>();
  const lookups: SqlParam[][] = [];
  for (const row of rows) {
    const word = row.word.trim().replace(/\s+/g, ' ');
    const stem = normalizeKey(word);
    if (NOT_A_WORD.test(stem)) {
      continue;
    }
    const at = millis(row.timestamp);
    const wordKey = `${lang}:${stem}`;
    if (!words.has(wordKey)) {
      words.set(wordKey, [wordKey, word, stem, lang, LEARNING, at, '']);
    }
    const inBook = row.book !== null && row.book !== '';
    const bookKey = inBook ? `${DICT_KEY}:${row.book}` : NO_BOOK_KEY;
    if (!books.has(bookKey)) {
      const title = inBook ? bookTitle(row.book as string) : NO_BOOK_TITLE;
      books.set(bookKey, [bookKey, '', bookKey, lang, title, '']);
    }
    lookups.push([
      `${bookKey}:${lookups.length + 1}`,
      wordKey,
      bookKey,
      DICT_KEY,
      '',
      row.usage,
      at,
    ]);
  }
  return {
    words: [...words.values()],
    lookups,
    books: [...books.values()],
    dicts: lookups.length > 0 ? [[DICT_KEY, '', lang, lang]] : [],
  };
};

// Many rows per INSERT: each statement commits on its own on the device,
// so one per row would be slow on a large history.
export const insertMany = async (
  db: SqliteDb,
  table: string,
  rows: readonly SqlParam[][],
): Promise<void> => {
  if (rows.length === 0) {
    return;
  }
  const columns = rows[0].length;
  const perStatement = Math.max(1, Math.floor(MAX_PARAMS / columns));
  const tuple = `(${new Array(columns).fill('?').join(', ')})`;
  for (let i = 0; i < rows.length; i += perStatement) {
    const chunk = rows.slice(i, i + perStatement);
    await db.run(
      `INSERT INTO ${table} VALUES ${chunk.map(() => tuple).join(', ')}`,
      chunk.flat(),
    );
  }
};

const dropKindleTables = async (dest: SqliteDb): Promise<void> => {
  for (const table of KINDLE_TABLES) {
    await dest.run(`DROP TABLE IF EXISTS ${table}`);
  }
};

// Replace the Kindle tables in `dest` with `rows`. Each statement commits
// on its own, so a failure part way drops the tables again (as far as it
// can) rather than leave a copy that looks whole but isn't.
export const writeKindleTables = async (dest: SqliteDb, rows: KindleRows): Promise<void> => {
  await dest.run(LOOKUPS_JOURNAL_MODE);
  await dropKindleTables(dest);
  try {
    for (const sql of CREATE_KINDLE_TABLES) {
      await dest.run(sql);
    }
    await insertMany(dest, 'WORDS', rows.words);
    await insertMany(dest, 'LOOKUPS', rows.lookups);
    await insertMany(dest, 'BOOK_INFO', rows.books);
    await insertMany(dest, 'DICT_INFO', rows.dicts);
  } catch (e) {
    await dropKindleTables(dest).catch(() => undefined);
    throw e;
  }
};

export type KindleExportDeps = {
  // Our history vocab.db; null when shared storage isn't allowed.
  openHistory: OpenSqliteDb;
  // The Kindle copy (EXPORT/SnDict/Kindle/vocab.db).
  openKindle: OpenSqliteDb;
  logger: {log: (msg: string) => void; warn: (msg: string) => void};
  lang?: string;
};

export type KindleExportOutcome =
  | {ok: true; words: number; lookups: number}
  | {ok: false; reason: 'unavailable' | 'empty' | 'failed'};

const withDb = async <T>(db: SqliteDb, fn: (db: SqliteDb) => Promise<T>): Promise<T> => {
  try {
    return await fn(db);
  } finally {
    await db.close();
  }
};

export const exportKindleVocab = async (deps: KindleExportDeps): Promise<KindleExportOutcome> => {
  try {
    const history = await deps.openHistory();
    if (history === null) {
      return {ok: false, reason: 'unavailable'};
    }
    const found = await withDb(history, async db => {
      // A history never written yet has no table.
      await db.run(LOOKUPS_JOURNAL_MODE);
      await db.run(CREATE_LOOKUPS_TABLE);
      return db.query<LookupRow>(SELECT_LOOKUPS_IN_ORDER);
    });
    const rows = kindleRows(found, deps.lang);
    if (rows.lookups.length === 0) {
      return {ok: false, reason: 'empty'};
    }
    const kindle = await deps.openKindle();
    if (kindle === null) {
      return {ok: false, reason: 'unavailable'};
    }
    await withDb(kindle, db => writeKindleTables(db, rows));
    deps.logger.log(`[history] Kindle copy: ${rows.words.length} words, ${rows.lookups.length} lookups`);
    return {ok: true, words: rows.words.length, lookups: rows.lookups.length};
  } catch (e) {
    deps.logger.warn(`[history] Kindle copy failed: ${String((e as Error | null)?.message ?? e)}`);
    return {ok: false, reason: 'failed'};
  }
};
