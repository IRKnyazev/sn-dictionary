// The popup's note actions (ADR-0013), against a real user.db.

import {createSeededDb} from './_helpers/betterSqliteDb';
import type {SqliteDb} from '../src/core/dict/sqlite/db';
import {CREATE_USER_ENTRIES_TABLE} from '../src/core/dict/sqlite/schema';
import {ensureSettingsTables} from '../src/core/dict/sqlite/settings';
import {
  assignBook,
  createGlossary,
  createNote,
  findNoteIds,
  getBookGlossary,
  getNote,
  migrateNotes,
} from '../src/core/dict/sqlite/notes';
import {
  ANCHOR_SEARCH_RADIUS,
  createNoteActions,
  pageHasAnchor,
  searchOrder,
  type NoteActionDeps,
  type NoteDraft,
} from '../src/core/notes/noteActions';
import type {ExportLabels} from '../src/core/notes/exportGlossary';

const BOOK = '/storage/emulated/0/Document/Wheel of Time/Eye.epub';
const ok = <T,>(result: T) => ({success: true, result});

type Harness = {
  db: SqliteDb;
  deps: NoteActionDeps;
  jumpToPage: jest.Mock;
  openFile: jest.Mock;
  closePopup: jest.Mock;
  pages: Record<number, string>;
  state: {book: string | null; page: number; total: number};
};

const harness = async (over: Partial<NoteActionDeps> = {}): Promise<Harness> => {
  const db = await createSeededDb(async d => {
    await d.run(CREATE_USER_ENTRIES_TABLE);
    await ensureSettingsTables(d);
  });
  await migrateNotes(db);
  const state = {book: BOOK as string | null, page: 40, total: 800};
  const pages: Record<number, string> = {40: 'Rand ran. Then Mat laughed.'};
  const jumpToPage = jest.fn(async () => ok(true));
  const openFile = jest.fn(async () => ok(true));
  const closePopup = jest.fn();
  const deps: NoteActionDeps = {
    db: () => db,
    ready: true,
    place: {
      comm: {
        getCurrentFilePath: async () =>
          state.book === null ? {success: false} : ok(state.book),
        getCurrentPageNum: async () => ok(state.page),
      },
      doc: {
        getCurrentDocText: async (p: number) =>
          p in pages ? ok(pages[p]) : {success: false, error: {code: 1, message: 'no text'}},
        getCurrentTotalPages: async () => ok(state.total),
      },
      logger: {log: jest.fn()},
      timeoutMs: 50,
    },
    nav: {jumpToPage, openFile},
    closePopup,
    confirmDelete: async () => true,
    logger: {log: jest.fn(), warn: jest.fn()},
    now: () => '2026-03-01T00:00:00.000Z',
    ...over,
  };
  return {db, deps, jumpToPage, openFile, closePopup, pages, state};
};

const draft = (over: Partial<NoteDraft> = {}): NoteDraft => ({
  id: null,
  word: 'Rand',
  definition: 'A shepherd',
  aliases: 'Dragon Reborn, Car\'a\'carn',
  category: 'character',
  target: {kind: 'glossary', id: 1},
  assignBook: false,
  ...over,
});

describe('notesContext', () => {
  it('reports the place, an unasked book with suggestions, glossaries and the shield', async () => {
    const h = await harness();
    const ctx = await createNoteActions(h.deps).notesContext();
    expect(ctx).toEqual({
      available: true,
      place: {book: BOOK, page: 40, totalPages: 800, anchor: null},
      bookGlossary: {book: BOOK, assigned: false, series: null},
      suggestion: {sameFolder: [], newName: 'Wheel of Time', fromFolder: true},
      glossaries: [{id: 1, name: 'General', noteCount: 0, books: []}],
      spoilerShield: true,
    });
  });

  it('has no suggestion for an assigned or unknown book, and reads the shield setting', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    await assignBook(h.db, BOOK, 1);
    await actions.setSpoilerShield(false);
    let ctx = await actions.notesContext();
    expect(ctx.bookGlossary).toEqual({book: BOOK, assigned: true, series: null});
    expect(ctx.suggestion).toBeNull();
    expect(ctx.spoilerShield).toBe(false);
    await actions.setSpoilerShield(true);
    h.state.book = null;
    ctx = await actions.notesContext();
    expect(ctx.bookGlossary).toBeNull();
    expect(ctx.suggestion).toBeNull();
    expect(ctx.spoilerShield).toBe(true);
  });

  it('reads the note types (defaults when unset) and stores a new list', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    expect((await actions.noteTypes!()).map(type => type.key)).toEqual([
      'character', 'place', 'group', 'item', 'event', 'theme', 'term', 'magic',
    ]);
    await actions.setNoteTypes!([{key: 'place', label: 'Realm'}, {key: 't1', label: 'Ship', hidden: true}]);
    expect(await actions.noteTypes!()).toEqual([{key: 'place', label: 'Realm'}, {key: 't1', label: 'Ship', hidden: true}]);
  });

  it('is unavailable when notes are not ready or user.db is gone', async () => {
    const h = await harness({ready: false});
    const actions = createNoteActions(h.deps);
    const ctx = await actions.notesContext();
    expect(ctx.available).toBe(false);
    expect(ctx.glossaries).toEqual([{id: 1, name: 'General', noteCount: 0, books: []}]);
    expect(await actions.saveNote(draft())).toEqual({ok: false, reason: 'unavailable'});
    expect(await actions.addNoteLine(1, 'x')).toEqual({ok: false, reason: 'unavailable'});
    expect(await actions.editNoteLine(1, 'x')).toEqual({ok: false, reason: 'unavailable'});
    expect(await actions.deleteNote(1)).toEqual({ok: false, reason: 'unavailable'});
    await actions.setSpoilerShield(false);
    expect(h.deps.logger.warn).toHaveBeenCalled();
  });
});

describe('saveNote', () => {
  it('creates a note with nicknames, stamped where the reader is', async () => {
    const h = await harness();
    const outcome = await createNoteActions(h.deps).saveNote(draft({word: '  Rand  ', term: "Rand's"}));
    expect(outcome).toEqual({ok: true, id: expect.any(Number), word: 'Rand'});
    const note = await getNote(h.db, (outcome as {id: number}).id);
    expect(note).toMatchObject({
      word: 'Rand',
      aliases: ['Dragon Reborn', "Car'a'carn"],
      category: 'character',
      glossary: {id: 1},
    });
    expect(note?.events[0]).toMatchObject({
      kind: 'created',
      book: BOOK,
      page: 40,
      totalPages: 800,
      anchor: 'Rand ran.',
      at: '2026-03-01T00:00:00.000Z',
    });
    // Not the ask-once answer: the book stays unassigned.
    expect((await getBookGlossary(h.db, BOOK)).assigned).toBe(false);
  });

  it('answers the series question with a new series named on the spot', async () => {
    const h = await harness();
    const outcome = await createNoteActions(h.deps).saveNote(
      draft({target: {kind: 'new-series', name: 'Wheel of Time'}, assignBook: true}),
    );
    expect(outcome.ok).toBe(true);
    const bg = await getBookGlossary(h.db, BOOK);
    expect(bg).toEqual({book: BOOK, assigned: true, series: {id: 2, name: 'Wheel of Time'}});
    const [id] = await findNoteIds(h.db, 'rand', [2]);
    expect(id).toBe((outcome as {id: number}).id);
  });

  it('reuses an existing series of the same name, and refuses an empty one', async () => {
    const h = await harness();
    await createGlossary(h.db, 'Wheel of Time');
    const actions = createNoteActions(h.deps);
    expect(
      (await actions.saveNote(draft({target: {kind: 'new-series', name: 'wheel of time'}, assignBook: true}))).ok,
    ).toBe(true);
    expect((await getBookGlossary(h.db, BOOK)).series?.id).toBe(2);
    expect(
      await actions.saveNote(draft({word: 'Mat', target: {kind: 'new-series', name: '  '}})),
    ).toEqual({ok: false, reason: 'empty-name'});
  });

  it('"No series" records the book under General', async () => {
    const h = await harness();
    await createNoteActions(h.deps).saveNote(draft({assignBook: true}));
    expect(await getBookGlossary(h.db, BOOK)).toEqual({book: BOOK, assigned: true, series: null});
  });

  it('does not assign when the book is unknown', async () => {
    const h = await harness();
    h.state.book = null;
    expect((await createNoteActions(h.deps).saveNote(draft({assignBook: true}))).ok).toBe(true);
    expect(await h.db.query('SELECT * FROM glossary_books')).toEqual([]);
  });

  it('edits an existing note: rename keeps the old name as a nickname', async () => {
    const h = await harness();
    const created = await createNote(h.db, {word: 'Strider', glossaryId: 1});
    if (!created.ok) {
      throw new Error('no note');
    }
    const outcome = await createNoteActions(h.deps).saveNote(
      draft({id: created.id, word: 'Aragorn', aliases: 'Elessar', definition: 'King', category: null}),
    );
    expect(outcome).toEqual({ok: true, id: created.id, word: 'Aragorn'});
    const note = await getNote(h.db, created.id);
    expect(note?.aliases).toEqual(['Strider', 'Elessar']);
    expect(note?.events.map(e => e.kind)).toEqual(['created', 'renamed', 'edited']);
  });

  it('passes validation failures through, and does not assign on failure', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    expect(await actions.saveNote(draft({word: ' ', assignBook: true}))).toEqual({ok: false, reason: 'empty-name'});
    expect((await getBookGlossary(h.db, BOOK)).assigned).toBe(false);
    const first = await actions.saveNote(draft());
    expect(await actions.saveNote(draft())).toEqual({
      ok: false,
      reason: 'exists',
      id: (first as {id: number}).id,
    });
    expect(
      await actions.saveNote(draft({target: {kind: 'new-series', name: 'x'.repeat(200)}})),
    ).toEqual({ok: false, reason: 'too-long'});
  });
});

describe('lines and delete', () => {
  it('adds a line stamped with the page and anchor, corrects it, deletes the note', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    const made = await actions.saveNote(draft());
    const id = (made as {id: number}).id;
    h.state.page = 41;
    h.pages[41] = 'Later, Mat found the dagger.';
    expect(await actions.addNoteLine(id, 'took the dagger', 'Mat')).toEqual({ok: true, id});
    let note = await getNote(h.db, id);
    const line = note?.events[1];
    expect(line).toMatchObject({kind: 'note', page: 41, anchor: 'Later, Mat found the dagger.', text: 'took the dagger'});
    expect(await actions.editNoteLine(line?.id as number, 'took the Shadar Logoth dagger')).toEqual({ok: true, id});
    note = await getNote(h.db, id);
    expect(note?.events[1].text).toBe('took the Shadar Logoth dagger');
    expect(await actions.addNoteLine(id, '')).toEqual({ok: false, reason: 'empty-line'});
    expect(await actions.confirmDeleteNote('Rand')).toBe(true);
    expect(await actions.deleteNote(id)).toEqual({ok: true, id});
    expect(await getNote(h.db, id)).toBeNull();
    expect(await actions.deleteNote(id)).toEqual({ok: false, reason: 'not-found'});
  });

  it('adds a line without an anchor when no term is given', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    const id = ((await actions.saveNote(draft())) as {id: number}).id;
    await actions.addNoteLine(id, 'x');
    expect((await getNote(h.db, id))?.events[1].anchor).toBeNull();
  });
});

describe('jumpTo', () => {
  it('closes the popup and jumps within the book when the layout is the same', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    expect(await actions.jumpTo({book: BOOK, page: 12, totalPages: 800, anchor: 'x'})).toBe(true);
    expect(h.closePopup).toHaveBeenCalled();
    expect(h.jumpToPage).toHaveBeenCalledWith(12);
  });

  it('scales the page after a reflow and finds the anchor nearby', async () => {
    const h = await harness();
    h.state.total = 400;
    h.pages[101] = 'He drew the dagger from its sheath.';
    const actions = createNoteActions(h.deps);
    // p. 200 of 800 -> p. 100 of 400; the anchor is one page on.
    await actions.jumpTo({book: BOOK, page: 200, totalPages: 800, anchor: 'He drew the dagger from its sheath.'});
    expect(h.jumpToPage).toHaveBeenCalledWith(101);
  });

  it('keeps the scaled page when the anchor is not nearby', async () => {
    const h = await harness();
    h.state.total = 400;
    await createNoteActions(h.deps).jumpTo({book: BOOK, page: 200, totalPages: 800, anchor: 'nowhere'});
    expect(h.jumpToPage).toHaveBeenCalledWith(100);
  });

  it('jumps when the book is unknown on either side', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    await actions.jumpTo({book: null, page: 3, totalPages: null, anchor: null});
    h.state.book = null;
    await actions.jumpTo({book: '/x.epub', page: 4, totalPages: null, anchor: null});
    expect(h.jumpToPage.mock.calls).toEqual([[3], [4]]);
    expect(h.openFile).not.toHaveBeenCalled();
  });

  it('opens another book at the recorded page', async () => {
    const h = await harness();
    expect(
      await createNoteActions(h.deps).jumpTo({book: '/Document/WoT/Hunt.epub', page: 7, totalPages: 600, anchor: null}),
    ).toBe(true);
    expect(h.openFile).toHaveBeenCalledWith('/Document/WoT/Hunt.epub', 7);
    expect(h.jumpToPage).not.toHaveBeenCalled();
  });

  it('reports a refused jump and ignores an event without a page', async () => {
    const h = await harness();
    h.jumpToPage.mockResolvedValue({success: false, error: {code: 2, message: 'no'}});
    h.openFile.mockResolvedValue(ok(false));
    const actions = createNoteActions(h.deps);
    expect(await actions.jumpTo({book: BOOK, page: 1, totalPages: null, anchor: null})).toBe(false);
    expect(await actions.jumpTo({book: '/other.epub', page: 1, totalPages: null, anchor: null})).toBe(false);
    expect(await actions.jumpTo({book: BOOK, page: null, totalPages: null, anchor: null})).toBe(false);
    expect(h.closePopup).toHaveBeenCalledTimes(2);
  });

  it('uses a 3 s SDK deadline and an ISO clock by default', async () => {
    const h = await harness();
    delete h.deps.place.timeoutMs;
    delete h.deps.now;
    const actions = createNoteActions(h.deps);
    expect(await actions.jumpTo({book: BOOK, page: 1, totalPages: null, anchor: null})).toBe(true);
    const made = await actions.saveNote(draft());
    const note = await getNote(h.db, (made as {id: number}).id);
    expect(Number.isNaN(Date.parse(note?.createdAt as string))).toBe(false);
  });
});

describe('glossary browser', () => {
  it('lists the open book\'s series and General, or every glossary', async () => {
    const h = await harness();
    const wot = await createGlossary(h.db, 'Wheel of Time');
    const dune = await createGlossary(h.db, 'Dune');
    if (!wot.ok || !dune.ok) {
      throw new Error('setup');
    }
    await assignBook(h.db, BOOK, wot.glossary.id);
    const actions = createNoteActions(h.deps);
    await actions.saveNote(draft({target: {kind: 'glossary', id: wot.glossary.id}}));
    await actions.saveNote(draft({word: 'tea', aliases: '', category: null}));
    await actions.saveNote(draft({word: 'Paul', aliases: '', target: {kind: 'glossary', id: dune.glossary.id}}));
    const book = await actions.glossary('book');
    expect(book.ctx.bookGlossary?.series?.name).toBe('Wheel of Time');
    expect(book.notes.map(n => n.word).sort()).toEqual(['Rand', 'tea']);
    // The page the note was written on, in this book.
    expect(book.notes.find(n => n.word === 'Rand')?.firstPage).toBe(40);
    const all = await actions.glossary('all');
    expect(all.notes.map(n => n.word).sort()).toEqual(['Paul', 'Rand', 'tea']);
  });

  it('opens a note by id, or by name in any series with the open book\'s first', async () => {
    const h = await harness();
    const dune = await createGlossary(h.db, 'Dune');
    if (!dune.ok) {
      throw new Error('setup');
    }
    const actions = createNoteActions(h.deps);
    const paul = await actions.saveNote(draft({word: 'Paul', aliases: 'Usul', target: {kind: 'glossary', id: dune.glossary.id}}));
    await actions.saveNote(draft({word: 'Paul', aliases: '', definition: 'a General Paul'}));
    if (!paul.ok) {
      throw new Error('setup');
    }
    const byId = await actions.noteResult({id: paul.id});
    expect(byId?.queriedFor).toBe('Paul');
    expect(byId?.hits[0].entry.notes?.map(n => n.glossary.name)).toEqual(['Dune']);
    // By nickname, across series: General (visible in this book) first.
    const byName = await actions.noteResult({word: 'paul'});
    expect(byName?.queriedFor).toBe('paul');
    expect(byName?.hits[0].entry.notes?.map(n => n.glossary.id)).toEqual([1, dune.glossary.id]);
    expect(byName?.hits[0].entry.parts).toHaveLength(2);
    expect((await actions.noteResult({word: 'Usul'}))?.hits[0].entry.word).toBe('Paul');
    expect(await actions.noteResult({word: 'nobody'})).toBeNull();
    expect(await actions.noteResult({id: 999})).toBeNull();
    h.state.book = null;
    expect((await actions.noteResult({word: 'Paul'}))?.hits[0].entry.notes).toHaveLength(2);
  });

  it('renames and deletes a series, refusing General, a taken name and a series with notes', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    const dune = await createGlossary(h.db, 'Dune');
    const wot = await createGlossary(h.db, 'WoT');
    if (!dune.ok || !wot.ok) {
      throw new Error('setup');
    }
    expect(await actions.renameSeries(dune.glossary.id, 'Arrakis')).toEqual({ok: true, id: dune.glossary.id});
    expect(await actions.renameSeries(dune.glossary.id, 'wot')).toEqual({ok: false, reason: 'exists'});
    expect(await actions.renameSeries(1, 'Mine')).toEqual({ok: false, reason: 'general'});
    await actions.saveNote(draft({target: {kind: 'glossary', id: wot.glossary.id}}));
    expect(await actions.deleteSeries(wot.glossary.id)).toEqual({ok: false, reason: 'not-empty'});
    expect(await actions.deleteSeries(dune.glossary.id)).toEqual({ok: true, id: dune.glossary.id});
    expect((await actions.glossary('all')).ctx.glossaries.map(g => g.name)).toEqual(['General', 'WoT']);
  });

  it('puts the open book in a series, a new one, or none', async () => {
    const h = await harness();
    const actions = createNoteActions(h.deps);
    const made = await actions.setBookSeries({kind: 'new-series', name: 'Wheel of Time'});
    expect(made.ok).toBe(true);
    expect((await getBookGlossary(h.db, BOOK)).series?.name).toBe('Wheel of Time');
    // The same name again reuses it.
    expect(await actions.setBookSeries({kind: 'new-series', name: 'wheel of time'})).toEqual(made);
    expect(await actions.setBookSeries({kind: 'glossary', id: 1})).toEqual({ok: true, id: 1});
    expect(await getBookGlossary(h.db, BOOK)).toEqual({book: BOOK, assigned: true, series: null});
    expect(await actions.setBookSeries({kind: 'new-series', name: ' '})).toEqual({ok: false, reason: 'empty-name'});
    expect(await actions.setBookSeries({kind: 'glossary', id: 42})).toEqual({ok: false, reason: 'not-found'});
    h.state.book = null;
    expect(await actions.setBookSeries({kind: 'glossary', id: 1})).toEqual({ok: false, reason: 'not-found'});
  });

  it('is unavailable without user.db', async () => {
    const h = await harness({ready: false});
    const actions = createNoteActions(h.deps);
    expect(await actions.noteResult({id: 1})).toBeNull();
    expect(await actions.renameSeries(2, 'x')).toEqual({ok: false, reason: 'unavailable'});
    expect(await actions.deleteSeries(2)).toEqual({ok: false, reason: 'unavailable'});
    expect(await actions.setBookSeries({kind: 'glossary', id: 1})).toEqual({ok: false, reason: 'unavailable'});
    const data = await actions.glossary('all');
    expect(data.ctx.available).toBe(false);
    expect(data.notes).toEqual([]);
  });
});

describe('exportGlossary', () => {
  const LABELS: ExportLabels = {
    title: 'Wheel of Time',
    categories: {character: 'Characters', place: 'Places', magic: 'Magic', group: 'Groups', item: 'Items', term: 'Terms'},
    uncategorized: 'Notes',
    nicknames: 'Nicknames',
    page: n => `p. ${n}`,
    empty: 'No notes yet.',
  };

  it('writes the glossary as Markdown and CSV and returns the paths', async () => {
    const files: Record<string, string> = {};
    const exportFile = jest.fn(async (name: string, text: string) => {
      files[name] = text;
      return `/storage/emulated/0/EXPORT/SnDict/${name}`;
    });
    const h = await harness({exportFile});
    const actions = createNoteActions(h.deps);
    const saved = await actions.saveNote(draft({target: {kind: 'new-series', name: 'Wheel of Time'}, category: 'character'}));
    if (!saved.ok) {
      throw new Error('save failed');
    }
    await actions.addNoteLine(saved.id, 'Runs from the farm');
    await actions.saveNote(draft({word: 'tea', aliases: '', target: {kind: 'glossary', id: 1}}));
    const series = (await getNote(h.db, saved.id))?.glossary.id as number;

    expect(await actions.exportGlossary(series, LABELS)).toEqual({
      ok: true,
      paths: [
        '/storage/emulated/0/EXPORT/SnDict/Glossary - Wheel of Time.md',
        '/storage/emulated/0/EXPORT/SnDict/Glossary - Wheel of Time.csv',
      ],
    });
    const md = files['Glossary - Wheel of Time.md'];
    expect(md).toContain('## Characters\n\n### Rand');
    expect(md).toContain('- **p. 41:** Runs from the farm');
    expect(md).not.toContain('tea');
    expect(files['Glossary - Wheel of Time.csv']).toContain('Wheel of Time,Rand,');
  });

  it('names General in English, as stored, whatever its label', async () => {
    const names: string[] = [];
    const h = await harness({
      exportFile: async (name: string) => {
        names.push(name);
        return `/x/${name}`;
      },
    });
    const outcome = await createNoteActions(h.deps).exportGlossary(1, {...LABELS, title: 'Allgemein'});
    expect(outcome.ok).toBe(true);
    expect(names).toEqual(['Glossary - General.md', 'Glossary - General.csv']);
  });

  it('says when shared storage is refused, and which file was saved before a failure', async () => {
    const refused = await harness({exportFile: async () => null});
    expect(await createNoteActions(refused.deps).exportGlossary(1, LABELS)).toEqual({ok: false, reason: 'noAccess'});

    const writes = [async (name: string) => `/x/${name}`, async () => Promise.reject(new Error('disk full'))];
    const half = await harness({exportFile: async (name: string) => (writes.shift() as (n: string) => Promise<string>)(name)});
    expect(await createNoteActions(half.deps).exportGlossary(1, LABELS)).toEqual({
      ok: false,
      reason: 'failed',
      saved: ['/x/Glossary - General.md'],
    });
  });

  it('fails when the write throws', async () => {
    const h = await harness({exportFile: async () => Promise.reject(new Error('disk full'))});
    expect(await createNoteActions(h.deps).exportGlossary(1, LABELS)).toEqual({ok: false, reason: 'failed'});
    expect(h.deps.logger.warn).toHaveBeenCalledWith('[notes] export failed: disk full');

    const odd = await harness({exportFile: async () => Promise.reject(null)});
    expect(await createNoteActions(odd.deps).exportGlossary(1, LABELS)).toEqual({ok: false, reason: 'failed'});
    expect(odd.deps.logger.warn).toHaveBeenCalledWith('[notes] export failed: null');
  });

  it('is unavailable without user.db or a way to write files', async () => {
    const noDb = await harness({ready: false, exportFile: async () => 'x'});
    expect(await createNoteActions(noDb.deps).exportGlossary(1, LABELS)).toEqual({ok: false, reason: 'unavailable'});
    const noPort = await harness();
    expect(await createNoteActions(noPort.deps).exportGlossary(1, LABELS)).toEqual({ok: false, reason: 'unavailable'});
  });
});

describe('anchor helpers', () => {
  it('pageHasAnchor matches the whole sentence or either end of it', () => {
    const anchor = 'The Wheel of Time turns, and Ages come and pass, leaving memories that become legend.';
    expect(pageHasAnchor(`x ${anchor} y`, anchor)).toBe(true);
    expect(pageHasAnchor('The Wheel of Time turns, and Ages come and', anchor)).toBe(true);
    expect(pageHasAnchor('pass, leaving memories that   become legend.', anchor)).toBe(true);
    expect(pageHasAnchor('nothing here', anchor)).toBe(false);
    expect(pageHasAnchor('anything', '  ')).toBe(false);
  });

  it('searchOrder goes outward from the page, inside the book', () => {
    expect(searchOrder(10, 100, 2)).toEqual([10, 11, 9, 12, 8]);
    expect(searchOrder(0, 3, ANCHOR_SEARCH_RADIUS)).toEqual([0, 1, 2]);
    expect(searchOrder(1, null, 1)).toEqual([1, 2, 0]);
  });
});
