// The Kindle-format copy of the lookup history (ADR-0011), written to a
// real SQLite file and read back with the queries Kindle tools use.

import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import {openBetterSqliteDb} from './_helpers/betterSqliteDb';
import type {SqliteDb} from '../src/core/dict/sqlite/db';
import {CREATE_LOOKUPS_TABLE, INSERT_LOOKUP} from '../src/core/dict/sqlite/schema';
import {
  DICT_KEY,
  exportKindleVocab,
  insertMany,
  kindleRows,
  NO_BOOK_KEY,
  writeKindleTables,
  type KindleExportDeps,
  type LookupRow,
} from '../src/core/dict/sqlite/kindleVocab';

const row = (word: string, over: Partial<LookupRow> = {}): LookupRow => ({
  word,
  usage: null,
  book: 'Eye of the World.epub',
  timestamp: '2026-03-01T10:00:00.000Z',
  ...over,
});

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindle-vocab-'));
});
afterEach(() => {
  fs.rmSync(dir, {recursive: true, force: true});
});

const seedHistory = async (rows: LookupRow[]): Promise<string> => {
  const file = path.join(dir, 'vocab.db');
  const db = (await openBetterSqliteDb(file)()) as SqliteDb;
  await db.run(CREATE_LOOKUPS_TABLE);
  for (const r of rows) {
    await db.run(INSERT_LOOKUP, [r.word, r.usage, r.book, r.timestamp]);
  }
  await db.close();
  return file;
};

const deps = (history: string | null, kindle: string | null): KindleExportDeps & {logger: {log: jest.Mock; warn: jest.Mock}} => ({
  openHistory: openBetterSqliteDb(history),
  openKindle: openBetterSqliteDb(kindle),
  logger: {log: jest.fn(), warn: jest.fn()},
});

describe('kindleRows', () => {
  it('makes one word per stem, one book per file and one lookup per row', () => {
    const rows = kindleRows([
      row('Ta’veren', {usage: 'He is ta’veren.', timestamp: '2026-03-01T10:00:00.000Z'}),
      row('  ta\'veren ', {book: 'Great Hunt.epub', timestamp: '2026-03-02T10:00:00.000Z'}),
      row('Two  Rivers', {book: null, timestamp: 'not a date'}),
      row(' … ', {}),
      row('Rand', {book: ''}),
    ]);
    expect(rows.words).toEqual([
      ["en:ta'veren", 'Ta’veren', "ta'veren", 'en', 0, Date.parse('2026-03-01T10:00:00.000Z'), ''],
      ['en:two rivers', 'Two Rivers', 'two rivers', 'en', 0, 0, ''],
      ['en:rand', 'Rand', 'rand', 'en', 0, Date.parse('2026-03-01T10:00:00.000Z'), ''],
    ]);
    expect(rows.books).toEqual([
      ['sndict:Eye of the World.epub', '', 'sndict:Eye of the World.epub', 'en', 'Eye of the World', ''],
      ['sndict:Great Hunt.epub', '', 'sndict:Great Hunt.epub', 'en', 'Great Hunt', ''],
      // Lookups made outside a book: one book of their own.
      [NO_BOOK_KEY, '', NO_BOOK_KEY, 'en', 'SnDict', ''],
    ]);
    expect(rows.lookups.map(l => [l[0], l[1], l[2], l[5]])).toEqual([
      ['sndict:Eye of the World.epub:1', "en:ta'veren", 'sndict:Eye of the World.epub', 'He is ta’veren.'],
      ['sndict:Great Hunt.epub:2', "en:ta'veren", 'sndict:Great Hunt.epub', null],
      ['sndict:3', 'en:two rivers', NO_BOOK_KEY, null],
      ['sndict:4', 'en:rand', NO_BOOK_KEY, null],
    ]);
    expect(rows.dicts).toEqual([[DICT_KEY, '', 'en', 'en']]);
  });

  it('takes the language given, and has no dictionary row without lookups', () => {
    expect(kindleRows([row('Haus')], 'de').words[0].slice(0, 4)).toEqual(['de:haus', 'Haus', 'haus', 'de']);
    expect(kindleRows([])).toEqual({words: [], lookups: [], books: [], dicts: []});
  });
});

describe('insertMany', () => {
  it('splits large inserts under the bound-value limit', async () => {
    const file = path.join(dir, 'many.db');
    const db = (await openBetterSqliteDb(file)()) as SqliteDb;
    await db.run('CREATE TABLE T (a TEXT, b INTEGER)');
    const run = jest.spyOn(db, 'run');
    const rows = Array.from({length: 1000}, (_, i) => [`w${i}`, i]);
    await insertMany(db, 'T', rows);
    // 900 values per statement / 2 columns = 450 rows: 450 + 450 + 100.
    expect(run).toHaveBeenCalledTimes(3);
    expect((await db.query<{n: number}>('SELECT COUNT(*) AS n FROM T'))[0].n).toBe(1000);
    await insertMany(db, 'T', []);
    expect(run).toHaveBeenCalledTimes(3);
    await db.close();
  });
});

describe('exportKindleVocab', () => {
  it('writes the Kindle tables that Vocabulary Builder tools join', async () => {
    const history = await seedHistory([
      row('ta\'veren', {usage: 'He is ta\'veren.'}),
      row('Trolloc', {book: 'Great Hunt.epub', timestamp: '2026-03-02T10:00:00.000Z'}),
      row('ta\'veren', {timestamp: '2026-02-01T10:00:00.000Z'}),
    ]);
    const kindle = path.join(dir, 'Kindle-vocab.db');
    const d = deps(history, kindle);
    expect(await exportKindleVocab(d)).toEqual({ok: true, words: 2, lookups: 3});
    expect(d.logger.log).toHaveBeenCalledWith('[history] Kindle copy: 2 words, 3 lookups');

    const k = new Database(kindle, {readonly: true});
    const joined = k
      .prepare(
        'SELECT w.word, w.stem, l.usage, b.title, d.langin, l.timestamp FROM LOOKUPS l ' +
          'LEFT JOIN WORDS w ON l.word_key = w.id ' +
          'LEFT JOIN BOOK_INFO b ON l.book_key = b.guid ' +
          'LEFT JOIN DICT_INFO d ON l.dict_key = d.id ORDER BY l.timestamp',
      )
      .all();
    expect(joined).toEqual([
      {word: "ta'veren", stem: "ta'veren", usage: null, title: 'Eye of the World', langin: 'en', timestamp: Date.parse('2026-02-01T10:00:00.000Z')},
      {word: "ta'veren", stem: "ta'veren", usage: "He is ta'veren.", title: 'Eye of the World', langin: 'en', timestamp: Date.parse('2026-03-01T10:00:00.000Z')},
      {word: 'Trolloc', stem: 'trolloc', usage: null, title: 'Great Hunt', langin: 'en', timestamp: Date.parse('2026-03-02T10:00:00.000Z')},
    ]);
    // The word's own time is its first lookup.
    expect(k.prepare('SELECT timestamp FROM WORDS WHERE id = ?').get("en:ta'veren")).toEqual({
      timestamp: Date.parse('2026-02-01T10:00:00.000Z'),
    });
    k.close();

    // Again: the tables are rebuilt, not appended to.
    expect(await exportKindleVocab(d)).toEqual({ok: true, words: 2, lookups: 3});
    const again = new Database(kindle, {readonly: true});
    expect(again.prepare('SELECT COUNT(*) AS n FROM LOOKUPS').get()).toEqual({n: 3});
    again.close();
    // No journal left beside either file.
    expect(fs.readdirSync(dir).sort()).toEqual(['Kindle-vocab.db', 'vocab.db']);
  });

  it('says when there is nothing to copy, and writes no file', async () => {
    const kindle = path.join(dir, 'Kindle-vocab.db');
    // A history never written: the table is made on the way.
    expect(await exportKindleVocab(deps(path.join(dir, 'vocab.db'), kindle))).toEqual({ok: false, reason: 'empty'});
    const blanks = await seedHistory([row('  ')]);
    expect(await exportKindleVocab(deps(blanks, kindle))).toEqual({ok: false, reason: 'empty'});
    expect(fs.existsSync(kindle)).toBe(false);
  });

  it('is unavailable without shared storage, and logs a failure', async () => {
    expect(await exportKindleVocab(deps(null, null))).toEqual({ok: false, reason: 'unavailable'});
    const history = await seedHistory([row('Rand')]);
    expect(await exportKindleVocab(deps(history, null))).toEqual({ok: false, reason: 'unavailable'});

    const broken = deps(history, null);
    broken.openKindle = async () => Promise.reject(new Error('read-only file system'));
    expect(await exportKindleVocab(broken)).toEqual({ok: false, reason: 'failed'});
    expect(broken.logger.warn).toHaveBeenCalledWith('[history] Kindle copy failed: read-only file system');

    const odd = deps(history, null);
    odd.openHistory = async () => Promise.reject(null);
    expect(await exportKindleVocab(odd)).toEqual({ok: false, reason: 'failed'});
    expect(odd.logger.warn).toHaveBeenCalledWith('[history] Kindle copy failed: null');
  });

  it('closes the copy even when a write fails', async () => {
    const history = await seedHistory([row('Rand')]);
    const close = jest.fn(async () => undefined);
    const d = deps(history, null);
    d.openKindle = async () => ({
      query: async () => [],
      run: async () => Promise.reject(new Error('disk full')),
      transaction: async () => undefined,
      close,
    });
    expect(await exportKindleVocab(d)).toEqual({ok: false, reason: 'failed'});
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('drops the tables again when a write fails part way', async () => {
    const file = path.join(dir, 'Kindle-vocab.db');
    const db = (await openBetterSqliteDb(file)()) as SqliteDb;
    const rows = kindleRows([row('Rand'), row('Moiraine')]);
    const run = db.run.bind(db);
    jest.spyOn(db, 'run').mockImplementation(async (sql, params) =>
      /^INSERT INTO LOOKUPS/.test(sql) ? Promise.reject(new Error('disk full')) : run(sql, params),
    );
    await expect(writeKindleTables(db, rows)).rejects.toThrow('disk full');
    // WORDS was written before the failure, and is gone again.
    expect(await db.query("SELECT name FROM sqlite_master WHERE type = 'table'")).toEqual([]);

    // A failing drop on the way out doesn't hide the first error.
    let drops = 0;
    jest.spyOn(db, 'run').mockImplementation(async (sql, params) => {
      if (/^DROP/.test(sql) && ++drops > 4) {
        return Promise.reject(new Error('locked'));
      }
      return /^INSERT INTO LOOKUPS/.test(sql) ? Promise.reject(new Error('disk full')) : run(sql, params);
    });
    await expect(writeKindleTables(db, rows)).rejects.toThrow('disk full');
    await db.close();
  });
});
