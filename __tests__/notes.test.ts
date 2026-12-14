// Reading-companion notes in user.db (ADR-0013): migration, notes with
// nicknames and a trail, and series glossaries.

import {createSeededDb} from './_helpers/betterSqliteDb';
import type {SqliteDb} from '../src/core/dict/sqlite/db';
import {
  CREATE_USER_ENTRIES_TABLE,
  INSERT_USER_ENTRY,
} from '../src/core/dict/sqlite/schema';
import {
  addNoteLine,
  assignBook,
  cleanName,
  createGlossary,
  createNote,
  deleteGlossary,
  deleteNote,
  editNoteLine,
  findNoteIds,
  getBookGlossary,
  getNote,
  getNotes,
  listGlossaries,
  listNotes,
  MAX_ALIASES,
  MAX_DEFINITION_LEN,
  MAX_GLOSSARY_NAME_LEN,
  MAX_HEADWORD_LEN,
  MAX_LINE_LEN,
  mergeDuplicateNotes,
  migrateNotes,
  renameGlossary,
  splitAliases,
  suggestSeries,
  unassignBook,
  updateNote,
  visibleGlossaryIds,
} from '../src/core/dict/sqlite/notes';
import {GENERAL_GLOSSARY_ID, type ReadingPlace} from '../src/core/notes/types';

const T0 = '2026-01-01T00:00:00.000Z';
let tick = 0;
const clock = (): string => new Date(Date.parse(T0) + tick++ * 1000).toISOString();

const legacyDb = (): Promise<SqliteDb> =>
  createSeededDb(async d => {
    await d.run(CREATE_USER_ENTRIES_TABLE);
  });

const notesDb = async (): Promise<SqliteDb> => {
  const db = await legacyDb();
  await migrateNotes(db, () => T0);
  return db;
};

const at = (page: number, book = '/Document/WoT/Eye.epub'): ReadingPlace => ({
  book,
  page,
  totalPages: 800,
  anchor: `sentence on ${page}`,
});

const ok = (r: {ok: boolean; id?: number}): number => {
  if (!r.ok || r.id === undefined) {
    throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  }
  return r.id;
};

beforeEach(() => {
  tick = 0;
});

describe('migrateNotes', () => {
  it('seeds General, moves existing saved words into it, and is idempotent', async () => {
    const db = await legacyDb();
    await db.run(INSERT_USER_ENTRY, ['hermione', 'Hermione', 'a witch', 'plain', 'und', T0]);
    await migrateNotes(db, clock);
    await migrateNotes(db, clock);
    expect(await listGlossaries(db)).toEqual([
      {id: GENERAL_GLOSSARY_ID, name: 'General', noteCount: 1, books: []},
    ]);
    const [id] = await findNoteIds(db, 'hermione', [GENERAL_GLOSSARY_ID]);
    const note = await getNote(db, id);
    expect(note).toMatchObject({
      word: 'Hermione',
      definition: 'a witch',
      category: null,
      glossary: {id: 1, name: 'General'},
      aliases: [],
      createdAt: T0,
      updatedAt: null,
      events: [],
    });
  });

  it('merges words saved twice into the oldest, keeping every body once', async () => {
    const db = await legacyDb();
    await db.run(INSERT_USER_ENTRY, ['hermione', 'Hermione', 'second', 'plain', 'und', '2026-02-01']);
    await db.run(INSERT_USER_ENTRY, ['hermione', 'hermione', 'first', 'plain', 'und', '2026-01-01']);
    await db.run(INSERT_USER_ENTRY, ['hermione', 'Hermione', 'first', 'plain', 'und', '2026-03-01']);
    await db.run(INSERT_USER_ENTRY, ['hermione', 'Hermione', '  ', 'plain', 'und', '2026-04-01']);
    await migrateNotes(db, clock);
    const ids = await findNoteIds(db, 'hermione', [1]);
    expect(ids).toHaveLength(1);
    const note = await getNote(db, ids[0]);
    expect(note?.word).toBe('hermione');
    expect(note?.definition).toBe('first\n\nsecond');
    expect(note?.createdAt).toBe('2026-01-01');
    // The unique index now stops a second row for the same name. The
    // error is matched by message: better-sqlite3 is a native module
    // loaded once per Jest worker, so its errors come from whichever
    // test file loaded it first and need not be `instanceof Error` here.
    await expect(
      db.run(INSERT_USER_ENTRY, ['hermione', 'Hermione', 'x', 'plain', 'und', T0]),
    ).rejects.toMatchObject({message: expect.stringMatching(/UNIQUE/)});
  });

  it('runs with the real clock and merges identical saves without repeating them', async () => {
    const db = await legacyDb();
    await db.run(INSERT_USER_ENTRY, ['egg', 'egg', 'same', 'plain', 'und', '2026-01-01']);
    await db.run(INSERT_USER_ENTRY, ['egg', 'egg', 'same', 'plain', 'und', '2026-02-01']);
    await db.run("INSERT INTO entries (key, word, definition, format, created_at) VALUES ('x', 'x', 'x', 'plain', ?)", [T0]);
    await migrateNotes(db);
    const [id] = await findNoteIds(db, 'egg', [1]);
    expect((await getNote(db, id))?.definition).toBe('same');
    const [{created_at: seeded}] = await db.query<{created_at: string}>('SELECT created_at FROM glossaries');
    expect(Number.isNaN(Date.parse(seeded))).toBe(false);
  });

  it('a merge into an empty body takes the later body as is', async () => {
    const db = await legacyDb();
    await db.run(INSERT_USER_ENTRY, ['x', 'X', '', 'plain', 'und', '2026-01-01']);
    await db.run(INSERT_USER_ENTRY, ['x', 'X', 'later', 'plain', 'und', '2026-02-01']);
    await migrateNotes(db, clock);
    const [id] = await findNoteIds(db, 'x', [1]);
    expect((await getNote(db, id))?.definition).toBe('later');
  });

  it('moves the trail and nicknames of merged rows onto the kept note', async () => {
    const db = await notesDb();
    await db.run('DROP INDEX idx_user_glossary_key');
    await db.run(INSERT_USER_ENTRY, ['rand', 'Rand', 'a', 'plain', 'und', '2026-01-01']);
    await db.run(INSERT_USER_ENTRY, ['rand', 'Rand', 'b', 'plain', 'und', '2026-02-01']);
    const rows = await db.query<{id: number}>('SELECT rowid AS id FROM entries ORDER BY rowid');
    await db.run("INSERT INTO note_events (entry_rowid, kind, at) VALUES (?, 'note', ?)", [rows[1].id, T0]);
    await db.run("INSERT INTO note_aliases (key, entry_rowid, word) VALUES ('dragon', ?, 'Dragon')", [rows[0].id]);
    await db.run("INSERT INTO note_aliases (key, entry_rowid, word) VALUES ('dragon', ?, 'Dragon')", [rows[1].id]);
    expect(await mergeDuplicateNotes(db)).toBe(1);
    // Both rows had the nickname: the merged note is reached once.
    expect(await findNoteIds(db, 'dragon', [1])).toEqual([rows[0].id]);
    const note = await getNote(db, rows[0].id);
    expect(note?.definition).toBe('a\n\nb');
    expect(note?.aliases).toEqual(['Dragon', 'Dragon']);
    expect(note?.events).toHaveLength(1);
    expect(await getNote(db, rows[1].id)).toBeNull();
  });

  it('keeps working when the unique index cannot be created', async () => {
    const db = await notesDb();
    await db.run('DROP INDEX idx_user_glossary_key');
    const warn = jest.fn();
    const failing: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.includes('idx_user_glossary_key')) {
          throw new Error('disk I/O error');
        }
        return db.run(sql, params);
      },
    };
    await migrateNotes(failing, clock, {warn});
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('disk I/O error'));
    await migrateNotes(failing, clock);
  });
});

describe('createNote', () => {
  it('saves a note with nicknames, a type and a created event at the reading place', async () => {
    const db = await notesDb();
    const id = ok(
      await createNote(
        db,
        {
          word: '  Rand   al\'Thor ',
          definition: ' Shepherd from the Two Rivers. ',
          aliases: ['the Dragon Reborn', ' rand al\'thor ', '', 'Dragon Reborn', 'the dragon reborn'],
          category: 'character',
          glossaryId: 1,
        },
        at(12),
        clock,
      ),
    );
    const note = await getNote(db, id);
    expect(note).toMatchObject({
      word: "Rand al'Thor",
      definition: 'Shepherd from the Two Rivers.',
      category: 'character',
      aliases: ['the Dragon Reborn', 'Dragon Reborn'],
      createdAt: T0,
    });
    expect(note?.events).toEqual([
      {
        id: expect.any(Number),
        kind: 'created',
        at: T0,
        book: '/Document/WoT/Eye.epub',
        page: 12,
        totalPages: 800,
        anchor: 'sentence on 12',
        text: null,
      },
    ]);
    // Any nickname finds it.
    expect(await findNoteIds(db, 'dragon reborn', [1])).toEqual([id]);
  });

  it('allows an empty summary and an unknown place', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Moiraine', glossaryId: 1}));
    const note = await getNote(db, id);
    expect(note?.definition).toBe('');
    expect(note?.events[0]).toMatchObject({book: null, page: null, anchor: null});
  });

  it('answers bad input instead of throwing', async () => {
    const db = await notesDb();
    expect(await createNote(null, {word: 'x', glossaryId: 1})).toEqual({ok: false, reason: 'no-db'});
    expect(await createNote(db, {word: '  ', glossaryId: 1})).toEqual({ok: false, reason: 'empty-name'});
    expect(await createNote(db, {word: 'x'.repeat(MAX_HEADWORD_LEN + 1), glossaryId: 1})).toEqual({
      ok: false,
      reason: 'too-long',
    });
    expect(
      await createNote(db, {word: 'x', definition: 'y'.repeat(MAX_DEFINITION_LEN + 1), glossaryId: 1}),
    ).toEqual({ok: false, reason: 'too-long'});
    expect(
      await createNote(db, {word: 'x', aliases: ['z'.repeat(MAX_HEADWORD_LEN + 1)], glossaryId: 1}),
    ).toEqual({ok: false, reason: 'too-long'});
    const many = Array.from({length: MAX_ALIASES + 1}, (_, i) => `n${i}`);
    expect(await createNote(db, {word: 'x', aliases: many, glossaryId: 1})).toEqual({
      ok: false,
      reason: 'too-long',
    });
    expect(await createNote(db, {word: 'x', glossaryId: 99})).toEqual({ok: false, reason: 'no-glossary'});
  });

  it('refuses a second note with the same name in a glossary, naming the first', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Egwene', glossaryId: 1}));
    expect(await createNote(db, {word: 'EGWENE', glossaryId: 1})).toEqual({
      ok: false,
      reason: 'exists',
      id,
    });
  });

  it('allows the same name in two glossaries', async () => {
    const db = await notesDb();
    const wot = await createGlossary(db, 'Wheel of Time', clock);
    if (!wot.ok) {
      throw new Error('no glossary');
    }
    const a = ok(await createNote(db, {word: 'Light', glossaryId: 1}));
    const b = ok(await createNote(db, {word: 'Light', glossaryId: wot.glossary.id}));
    expect(a).not.toBe(b);
    expect(await findNoteIds(db, 'light', [wot.glossary.id, 1])).toEqual([b, a]);
  });

  it('reports a race on the unique index as exists', async () => {
    const db = await notesDb();
    let first = true;
    const racing: SqliteDb = {
      ...db,
      query: async (sql, params) => {
        // The pre-check misses the other writer's row once.
        if (first && sql.includes('FROM entries WHERE glossary_id = ? AND key = ?')) {
          first = false;
          await db.run(INSERT_USER_ENTRY, ['nynaeve', 'Nynaeve', '', 'plain', 'und', T0]);
          return [];
        }
        return db.query(sql, params);
      },
    };
    const result = await createNote(racing, {word: 'Nynaeve', glossaryId: 1});
    expect(result).toEqual({ok: false, reason: 'exists', id: expect.any(Number)});
  });

  it('rethrows a real write failure', async () => {
    const db = await notesDb();
    const broken: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.startsWith('INSERT INTO entries')) {
          throw new Error('disk full');
        }
        return db.run(sql, params);
      },
    };
    await expect(createNote(broken, {word: 'Perrin', glossaryId: 1})).rejects.toThrow('disk full');
  });

  it('rethrows a unique violation when no owner can be found', async () => {
    const db = await notesDb();
    const odd: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.startsWith('INSERT INTO entries')) {
          throw new Error('UNIQUE constraint failed: something else');
        }
        return db.run(sql, params);
      },
    };
    await expect(createNote(odd, {word: 'Mat', glossaryId: 1})).rejects.toThrow(/UNIQUE/);
  });
});

describe('updateNote', () => {
  it('renames, keeping the old name as a nickname, and logs the change', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Strider', definition: 'A ranger', glossaryId: 1}, at(1), clock));
    ok(await updateNote(db, id, {word: 'Aragorn'}, at(300), clock));
    const note = await getNote(db, id);
    expect(note?.word).toBe('Aragorn');
    expect(note?.aliases).toEqual(['Strider']);
    expect(note?.updatedAt).toBe('2026-01-01T00:00:01.000Z');
    expect(note?.events.map(e => [e.kind, e.page, e.text])).toEqual([
      ['created', 1, null],
      ['renamed', 300, 'Strider'],
    ]);
    // Both names reach the note.
    expect(await findNoteIds(db, 'strider', [1])).toEqual([id]);
    expect(await findNoteIds(db, 'aragorn', [1])).toEqual([id]);
  });

  it('a change of case is a rename but adds no nickname', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'hermione', glossaryId: 1}));
    ok(await updateNote(db, id, {word: 'Hermione'}));
    const note = await getNote(db, id);
    expect(note?.aliases).toEqual([]);
    expect(note?.events.map(e => e.kind)).toEqual(['created', 'renamed']);
  });

  it('keeps the old name even when nicknames are replaced in the same save', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Strider', aliases: ['Longshanks'], glossaryId: 1}));
    ok(await updateNote(db, id, {word: 'Aragorn', aliases: ['Elessar', 'Aragorn']}));
    expect((await getNote(db, id))?.aliases).toEqual(['Strider', 'Elessar']);
  });

  it('maps many nicknames to one note and replaces them', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Aragorn', glossaryId: 1}));
    ok(await updateNote(db, id, {aliases: ['Strider', 'Elessar', 'Estel']}));
    for (const nick of ['strider', 'elessar', 'estel']) {
      expect(await findNoteIds(db, nick, [1])).toEqual([id]);
    }
    ok(await updateNote(db, id, {aliases: ['Elessar']}));
    expect(await findNoteIds(db, 'strider', [1])).toEqual([]);
    // Nickname changes alone are not trail events.
    expect((await getNote(db, id))?.events.map(e => e.kind)).toEqual(['created']);
  });

  it('logs an edited summary with the previous text', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Lan', definition: 'A warder', glossaryId: 1}));
    ok(await updateNote(db, id, {definition: ' A warder; last king of Malkier ', category: 'character'}, at(90)));
    const note = await getNote(db, id);
    expect(note?.definition).toBe('A warder; last king of Malkier');
    expect(note?.category).toBe('character');
    expect(note?.events[1]).toMatchObject({kind: 'edited', page: 90, text: 'A warder'});
    // A save that doesn't mention the type keeps it.
    ok(await updateNote(db, id, {word: 'al\'Lan Mandragoran'}));
    expect((await getNote(db, id))?.category).toBe('character');
    // Clearing the type.
    ok(await updateNote(db, id, {category: null}));
    expect((await getNote(db, id))?.category).toBeNull();
  });

  it('an unchanged save logs nothing', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Thom', definition: 'gleeman', aliases: ['Merrilin'], glossaryId: 1}));
    ok(await updateNote(db, id, {word: 'Thom', definition: 'gleeman', aliases: ['Merrilin']}));
    expect((await getNote(db, id))?.events).toHaveLength(1);
  });

  it('moves a note to another glossary', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'Dune');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    const id = ok(await createNote(db, {word: 'Paul', glossaryId: 1}));
    ok(await updateNote(db, id, {glossaryId: g.glossary.id}));
    expect((await getNote(db, id))?.glossary).toEqual({id: g.glossary.id, name: 'Dune'});
    expect(await updateNote(db, id, {glossaryId: 77})).toEqual({ok: false, reason: 'no-glossary'});
  });

  it('refuses a name another note in the glossary has', async () => {
    const db = await notesDb();
    const a = ok(await createNote(db, {word: 'Min', glossaryId: 1}));
    const b = ok(await createNote(db, {word: 'Elayne', glossaryId: 1}));
    expect(await updateNote(db, b, {word: 'MIN'})).toEqual({ok: false, reason: 'exists', id: a});
  });

  it('refuses a move into a glossary that has the name', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'Series');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    const there = ok(await createNote(db, {word: 'Aviendha', glossaryId: g.glossary.id}));
    const here = ok(await createNote(db, {word: 'Aviendha', glossaryId: 1}));
    expect(await updateNote(db, here, {glossaryId: g.glossary.id})).toEqual({
      ok: false,
      reason: 'exists',
      id: there,
    });
  });

  it('answers bad input instead of throwing', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Loial', glossaryId: 1}));
    expect(await updateNote(null, id, {})).toEqual({ok: false, reason: 'no-db'});
    expect(await updateNote(db, 999, {})).toEqual({ok: false, reason: 'not-found'});
    expect(await updateNote(db, id, {word: ' '})).toEqual({ok: false, reason: 'empty-name'});
    expect(await updateNote(db, id, {definition: 'x'.repeat(MAX_DEFINITION_LEN + 1)})).toEqual({
      ok: false,
      reason: 'too-long',
    });
  });

  it('reports a race on the unique index as exists, and rethrows other failures', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Gawyn', glossaryId: 1}));
    let other = 0;
    const racing: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.startsWith('UPDATE entries SET key')) {
          other = ok(await createNote(db, {word: 'Galad', glossaryId: 1}));
          throw new Error('UNIQUE constraint failed: entries.glossary_id, entries.key');
        }
        return db.run(sql, params);
      },
    };
    expect(await updateNote(racing, id, {word: 'Galad'})).toEqual({ok: false, reason: 'exists', id: other});
    const broken: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.startsWith('UPDATE entries SET key')) {
          throw new Error('UNIQUE constraint failed: but nobody owns it');
        }
        return db.run(sql, params);
      },
    };
    await expect(updateNote(broken, id, {word: 'Gareth'})).rejects.toThrow(/UNIQUE/);
    const full: SqliteDb = {
      ...db,
      run: async (sql, params) => {
        if (sql.startsWith('UPDATE entries SET key')) {
          throw new Error('disk full');
        }
        return db.run(sql, params);
      },
    };
    await expect(updateNote(full, id, {word: 'Gareth'})).rejects.toThrow('disk full');
  });

  it('a stored type that is not a type key reads as none', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Ba\'alzamon', glossaryId: 1}));
    await db.run("UPDATE entries SET category = 'Villain!' WHERE rowid = ?", [id]);
    expect((await getNote(db, id))?.category).toBeNull();
    ok(await updateNote(db, id, {definition: 'x'}));
    expect((await getNote(db, id))?.category).toBeNull();
  });

  it('keeps a type the reader added (any key-shaped type)', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Ba\'alzamon', glossaryId: 1, category: 't1'}));
    expect((await getNote(db, id))?.category).toBe('t1');
    await db.run("UPDATE entries SET category = 'villain' WHERE rowid = ?", [id]);
    expect((await getNote(db, id))?.category).toBe('villain');
  });
});

describe('note lines', () => {
  it('adds page-stamped lines and touches the note', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Lanfear', glossaryId: 1}, at(40), clock));
    ok(await addNoteLine(db, id, '  Revealed as one of the Forsaken ', at(210), clock));
    const note = await getNote(db, id);
    expect(note?.events[1]).toMatchObject({kind: 'note', page: 210, text: 'Revealed as one of the Forsaken'});
    expect(note?.updatedAt).toBe('2026-01-01T00:00:01.000Z');
  });

  it('answers bad input instead of throwing', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Ishamael', glossaryId: 1}));
    expect(await addNoteLine(null, id, 'x')).toEqual({ok: false, reason: 'no-db'});
    expect(await addNoteLine(db, id, '  ')).toEqual({ok: false, reason: 'empty-line'});
    expect(await addNoteLine(db, id, 'x'.repeat(MAX_LINE_LEN + 1))).toEqual({ok: false, reason: 'too-long'});
    expect(await addNoteLine(db, 999, 'x')).toEqual({ok: false, reason: 'not-found'});
  });

  it('corrects or removes a line, but not other trail events', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Padan Fain', glossaryId: 1}));
    ok(await addNoteLine(db, id, 'peddlr', at(5)));
    let note = await getNote(db, id);
    const [created, line] = note?.events ?? [];
    expect(await editNoteLine(db, line.id, ' peddler ')).toEqual({ok: true, id});
    note = await getNote(db, id);
    expect(note?.events[1]).toMatchObject({text: 'peddler', page: 5});
    expect(await editNoteLine(db, created.id, 'x')).toEqual({ok: false, reason: 'not-found'});
    expect(await editNoteLine(db, line.id, 'x'.repeat(MAX_LINE_LEN + 1))).toEqual({ok: false, reason: 'too-long'});
    expect(await editNoteLine(null, line.id, 'x')).toEqual({ok: false, reason: 'no-db'});
    expect(await editNoteLine(db, line.id, '')).toEqual({ok: true, id});
    expect((await getNote(db, id))?.events.map(e => e.kind)).toEqual(['created']);
    expect(await editNoteLine(db, line.id, 'x')).toEqual({ok: false, reason: 'not-found'});
  });
});

describe('deleteNote', () => {
  it('removes the note with its nicknames and trail', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'Siuan', aliases: ['Amyrlin'], glossaryId: 1}));
    ok(await addNoteLine(db, id, 'line'));
    expect(await deleteNote(db, id)).toEqual({ok: true, id});
    expect(await getNote(db, id)).toBeNull();
    expect(await findNoteIds(db, 'amyrlin', [1])).toEqual([]);
    expect(await db.query('SELECT * FROM note_events')).toEqual([]);
    expect(await deleteNote(db, id)).toEqual({ok: false, reason: 'not-found'});
    expect(await deleteNote(null, id)).toEqual({ok: false, reason: 'no-db'});
  });
});

describe('reads', () => {
  it('degrade with no db', async () => {
    expect(await getNote(null, 1)).toBeNull();
    expect(await getNotes(null, [1])).toEqual([]);
    expect(await findNoteIds(null, 'x', [1])).toEqual([]);
    expect(await listNotes(null, [1])).toEqual([]);
  });

  it('findNoteIds ignores an empty key and lists names before nicknames', async () => {
    const db = await notesDb();
    const lord = ok(await createNote(db, {word: 'Lord', glossaryId: 1}));
    const dragon = ok(await createNote(db, {word: 'Dragon', aliases: ['Lord'], glossaryId: 1}));
    expect(await findNoteIds(db, '', [1])).toEqual([]);
    expect(await findNoteIds(db, 'lord', [1])).toEqual([lord, dragon]);
    expect(await getNotes(db, [dragon, 999, lord])).toHaveLength(2);
  });

  it('a note pointing at a deleted glossary still reads', async () => {
    const db = await notesDb();
    const id = ok(await createNote(db, {word: 'X', glossaryId: 1}));
    await db.run('UPDATE entries SET glossary_id = 42 WHERE rowid = ?', [id]);
    expect((await getNote(db, id))?.glossary).toEqual({id: 42, name: ''});
    await db.run('UPDATE entries SET glossary_id = 1 WHERE rowid = ?', [id]);
    await db.run('DELETE FROM glossaries WHERE id = 1');
    expect((await getNote(db, id))?.glossary).toEqual({id: 1, name: 'General'});
  });

  it('listNotes returns summaries with nicknames, line counts and first page in a book', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'WoT');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    const book = '/Document/WoT/Eye.epub';
    const rand = ok(await createNote(db, {word: 'Rand', aliases: ['Dragon'], category: 'character', glossaryId: g.glossary.id}, at(30, book)));
    ok(await addNoteLine(db, rand, 'a', at(12, book)));
    ok(await addNoteLine(db, rand, 'b', at(2, '/Document/WoT/Great Hunt.epub')));
    const tar = ok(await createNote(db, {word: 'Tar Valon', category: 'place', glossaryId: g.glossary.id}));
    ok(await createNote(db, {word: 'Elsewhere', glossaryId: 1}));
    const rows = await listNotes(db, [g.glossary.id], book);
    expect(rows).toHaveLength(2);
    expect(rows.find(r => r.id === rand)).toMatchObject({
      word: 'Rand',
      aliases: ['Dragon'],
      category: 'character',
      glossaryId: g.glossary.id,
      firstPage: 12,
      lineCount: 2,
    });
    expect(rows.find(r => r.id === tar)).toMatchObject({firstPage: null, lineCount: 0, aliases: []});
    expect(await listNotes(db, [])).toEqual([]);
    const noBook = await listNotes(db, [1, g.glossary.id]);
    expect(noBook).toHaveLength(3);
    expect(noBook.every(r => r.firstPage === null)).toBe(true);
    await db.run("UPDATE entries SET category = 'no pe' WHERE rowid = ?", [tar]);
    expect((await listNotes(db, [g.glossary.id])).find(r => r.id === tar)?.category).toBeNull();
  });
});

describe('glossaries', () => {
  it('creates, renames and lists series with their books and note counts', async () => {
    const db = await notesDb();
    const created = await createGlossary(db, '  The Wheel  of Time ', clock);
    expect(created).toEqual({ok: true, glossary: {id: 2, name: 'The Wheel of Time'}});
    expect(await createGlossary(db, 'the wheel of time')).toEqual({
      ok: false,
      reason: 'exists',
      glossary: {id: 2, name: 'The Wheel of Time'},
    });
    expect(await createGlossary(db, 'general')).toMatchObject({ok: false, reason: 'exists'});
    expect(await createGlossary(db, ' ')).toEqual({ok: false, reason: 'empty-name'});
    expect(await createGlossary(db, 'x'.repeat(MAX_GLOSSARY_NAME_LEN + 1))).toEqual({ok: false, reason: 'too-long'});
    expect(await createGlossary(null, 'x')).toEqual({ok: false, reason: 'no-db'});

    expect(await renameGlossary(db, 2, 'Wheel of Time')).toEqual({ok: true, glossary: {id: 2, name: 'Wheel of Time'}});
    expect(await renameGlossary(db, 2, 'WHEEL OF TIME')).toEqual({ok: true, glossary: {id: 2, name: 'WHEEL OF TIME'}});
    expect(await renameGlossary(db, 1, 'Mine')).toEqual({ok: false, reason: 'general'});
    expect(await renameGlossary(db, 9, 'Mine')).toEqual({ok: false, reason: 'not-found'});
    expect(await renameGlossary(db, 2, '')).toEqual({ok: false, reason: 'empty-name'});
    expect(await renameGlossary(db, 2, 'General')).toMatchObject({ok: false, reason: 'exists'});
    expect(await renameGlossary(null, 2, 'x')).toEqual({ok: false, reason: 'no-db'});

    ok(await createNote(db, {word: 'Rand', glossaryId: 2}));
    await assignBook(db, '/Document/WoT/Eye.epub', 2, clock);
    await assignBook(db, '/Document/Hobbit.epub', 1, clock);
    expect(await listGlossaries(db)).toEqual([
      {id: 1, name: 'General', noteCount: 0, books: ['/Document/Hobbit.epub']},
      {id: 2, name: 'WHEEL OF TIME', noteCount: 1, books: ['/Document/WoT/Eye.epub']},
    ]);
    expect(await listGlossaries(null)).toEqual([{id: 1, name: 'General', noteCount: 0, books: []}]);
  });

  it('deletes only an empty series, unassigning its books', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'Dune');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    const id = g.glossary.id;
    await assignBook(db, '/Document/Dune.epub', id);
    const note = ok(await createNote(db, {word: 'Paul', glossaryId: id}));
    expect(await deleteGlossary(db, id)).toEqual({ok: false, reason: 'not-empty'});
    ok(await deleteNote(db, note));
    expect(await deleteGlossary(db, id)).toEqual({ok: true});
    expect((await getBookGlossary(db, '/Document/Dune.epub')).assigned).toBe(false);
    expect(await deleteGlossary(db, id)).toEqual({ok: false, reason: 'not-found'});
    expect(await deleteGlossary(db, 1)).toEqual({ok: false, reason: 'general'});
    expect(await deleteGlossary(null, id)).toEqual({ok: false, reason: 'no-db'});
  });

  it('assigns books, finds a moved book by file name, and forgets', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'Discworld');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    const book = '/Document/Pratchett/Mort.epub';
    expect(await getBookGlossary(db, book)).toEqual({book, assigned: false, series: null});
    expect(await assignBook(db, book, 99)).toEqual({ok: false, reason: 'not-found'});
    expect(await assignBook(null, book, 1)).toEqual({ok: false, reason: 'no-db'});
    expect(await assignBook(db, book, g.glossary.id)).toEqual({ok: true});
    expect(await getBookGlossary(db, book)).toEqual({book, assigned: true, series: {id: g.glossary.id, name: 'Discworld'}});
    const moved = '/Document/Read/Mort.epub';
    expect(await getBookGlossary(db, moved)).toEqual({book: moved, assigned: true, series: {id: g.glossary.id, name: 'Discworld'}});
    await assignBook(db, book, 1);
    expect(await getBookGlossary(db, book)).toEqual({book, assigned: true, series: null});
    await unassignBook(db, book);
    await unassignBook(null, book);
    expect((await getBookGlossary(db, book)).assigned).toBe(false);
    expect(await getBookGlossary(null, book)).toEqual({book, assigned: false, series: null});
  });

  it('a book pointing at a deleted series counts as never asked', async () => {
    const db = await notesDb();
    await db.run("INSERT INTO glossary_books (book, title, glossary_id, added_at) VALUES ('/a/b.epub', 'b.epub', 50, ?)", [T0]);
    expect((await getBookGlossary(db, '/a/b.epub')).assigned).toBe(false);
  });

  it('visibleGlossaryIds is the series then General', async () => {
    const db = await notesDb();
    const g = await createGlossary(db, 'Earthsea');
    if (!g.ok) {
      throw new Error('no glossary');
    }
    await assignBook(db, '/Document/Earthsea/1.epub', g.glossary.id);
    expect(await visibleGlossaryIds(db, null)).toEqual([1]);
    expect(await visibleGlossaryIds(db, '/Document/Other.epub')).toEqual([1]);
    expect(await visibleGlossaryIds(db, '/Document/Earthsea/1.epub')).toEqual([g.glossary.id, 1]);
  });

  it('suggests the series of books in the same folder, most books first', async () => {
    const db = await notesDb();
    const a = await createGlossary(db, 'Stormlight');
    const b = await createGlossary(db, 'Mistborn');
    if (!a.ok || !b.ok) {
      throw new Error('no glossary');
    }
    const dir = '/storage/emulated/0/Document/Sanderson';
    await assignBook(db, `${dir}/Way of Kings.epub`, a.glossary.id);
    await assignBook(db, `${dir}/Mistborn 1.epub`, b.glossary.id);
    await assignBook(db, `${dir}/Mistborn 2.epub`, b.glossary.id);
    await assignBook(db, `${dir}/Elantris.epub`, 1);
    await assignBook(db, '/storage/emulated/0/Document/Other/Mistborn 3.epub', b.glossary.id);
    expect(await suggestSeries(db, `${dir}/Words of Radiance.epub`)).toEqual({
      sameFolder: [
        {id: b.glossary.id, name: 'Mistborn'},
        {id: a.glossary.id, name: 'Stormlight'},
      ],
      newName: 'Sanderson',
      fromFolder: true,
    });
    // The book itself doesn't count.
    expect((await suggestSeries(db, `${dir}/Way of Kings.epub`)).sameFolder).toEqual([
      {id: b.glossary.id, name: 'Mistborn'},
    ]);
  });

  it('names a new series after the book when the folder is a generic one', async () => {
    expect(await suggestSeries(null, '/storage/emulated/0/Document/Dune.epub')).toEqual({
      sameFolder: [],
      newName: 'Dune',
      fromFolder: false,
    });
    expect((await suggestSeries(null, 'Dune.epub')).newName).toBe('Dune');
    expect((await suggestSeries(null, '/Books/.hidden')).newName).toBe('.hidden');
  });
});

describe('input helpers', () => {
  it('cleanName collapses whitespace', () => {
    expect(cleanName('  a \n b\t c ')).toBe('a b c');
  });

  it('splitAliases splits on commas, semicolons and line breaks', () => {
    expect(splitAliases(' Strider, Elessar;Estel\n\n , Wingfoot ')).toEqual([
      'Strider',
      'Elessar',
      'Estel',
      'Wingfoot',
    ]);
    expect(splitAliases('')).toEqual([]);
  });
});
