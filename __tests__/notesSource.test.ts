// The User source over notes (ADR-0013).

import {createSeededDb} from './_helpers/betterSqliteDb';
import {CREATE_USER_ENTRIES_TABLE} from '../src/core/dict/sqlite/schema';
import {
  assignBook,
  createGlossary,
  createNote,
  migrateNotes,
} from '../src/core/dict/sqlite/notes';
import {createNotesSource} from '../src/core/dict/sqlite/notesSource';
import type {SqliteDb} from '../src/core/dict/sqlite/db';

const setup = async (): Promise<{db: SqliteDb; series: number}> => {
  const db = await createSeededDb(async d => {
    await d.run(CREATE_USER_ENTRIES_TABLE);
  });
  await migrateNotes(db);
  const g = await createGlossary(db, 'Wheel of Time');
  if (!g.ok) {
    throw new Error('no glossary');
  }
  await assignBook(db, '/Document/WoT/Eye.epub', g.glossary.id);
  return {db, series: g.glossary.id};
};

describe('createNotesSource', () => {
  it('is named User and finds a note by name or nickname', async () => {
    const {db} = await setup();
    await createNote(db, {word: 'Aragorn', definition: 'ranger', aliases: ['Strider'], glossaryId: 1});
    const source = createNotesSource({db, currentBook: async () => null});
    expect(source.name).toBe('User');
    const entry = await source.lookup('Strider');
    expect(entry).toMatchObject({word: 'Aragorn', definition: 'ranger', format: 'plain'});
    expect(entry?.notes?.map(n => n.word)).toEqual(['Aragorn']);
    expect(entry?.parts).toBeUndefined();
  });

  it('returns nothing for blank input or no match', async () => {
    const {db} = await setup();
    const currentBook = jest.fn(async () => null);
    const source = createNotesSource({db, currentBook});
    expect(await source.lookup('   ')).toBeNull();
    expect(currentBook).not.toHaveBeenCalled();
    expect(await source.lookup('nobody')).toBeNull();
  });

  it('lists the series note before the General one, each as a part', async () => {
    const {db, series} = await setup();
    await createNote(db, {word: 'Light', definition: 'general sense', glossaryId: 1});
    await createNote(db, {word: 'Light', definition: 'the Creator', glossaryId: series});
    const source = createNotesSource({db, currentBook: async () => '/Document/WoT/Eye.epub'});
    const entry = await source.lookup('light');
    expect(entry?.definition).toBe('the Creator');
    expect(entry?.parts?.map(p => p.definition)).toEqual(['the Creator', 'general sense']);
    expect(entry?.notes?.map(n => n.glossary.name)).toEqual(['Wheel of Time', 'General']);
  });

  it('falls back to General when the book cannot be read', async () => {
    const {db, series} = await setup();
    await createNote(db, {word: 'Rand', glossaryId: series});
    await createNote(db, {word: 'Tea', glossaryId: 1});
    const source = createNotesSource({
      db,
      currentBook: async () => {
        throw new Error('bridge down');
      },
    });
    expect(await source.lookup('Rand')).toBeNull();
    expect((await source.lookup('Tea'))?.word).toBe('Tea');
  });
});
