// The glossary browser (ADR-0013): listing, search, type filter, sorts,
// the "All series" view with series rename/delete, the book's series,
// and opening a note and coming back.

jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
  TextInput: 'TextInput',
  StyleSheet: {create: (s: unknown) => s},
}));

jest.mock('sn-plugin-lib', () => ({
  PluginManager: {closePluginView: jest.fn(() => Promise.resolve(true))},
}));

jest.mock('../src/native/clipboard', () => ({
  copyToClipboard: jest.fn(() => Promise.resolve({success: true, code: 'OK', message: ''})),
}));

jest.mock('../src/native/penToolObserver', () => ({getPenToolObserver: () => null}));

import React from 'react';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {PluginManager} from 'sn-plugin-lib';
import DefinitionPopup from '../src/ui/DefinitionPopup';
import {
  getCurrentState,
  setPopupActions,
  showGlossary,
  showNoteFromGlossary,
  type PopupActions,
  __testing__,
} from '../src/ui/popupController';
import type {ExportOutcome, GlossaryData, NoteActions, NotesContext} from '../src/core/notes/noteActions';
import type {GlossaryInfo, Note, NoteSummary} from '../src/core/notes/types';
import type {LookupResult} from '../src/core/lookup';
import {__glossaryTesting__, GLOSSARY_ROW_LIMIT, seriesMessage} from '../src/ui/notes/GlossaryPanel';
import {DEFAULT_VIEW, filterNotes, groupByGlossary} from '../src/ui/notes/glossaryView';
import {__suggestTesting__} from '../src/ui/notes/NameSuggestions';
import {__resetNoteTypesForTests} from '../src/ui/notes/noteTypesStore';
import {exportLabels} from '../src/ui/notes/GlossaryPanel';
import type {BookSearch, NameProgress} from '../src/core/notes/bookSearch';

const BOOK = '/Document/WoT/Eye.epub';

const summary = (over: Partial<NoteSummary>): NoteSummary => ({
  id: 1,
  word: 'x',
  definition: '',
  category: null,
  glossaryId: 1,
  aliases: [],
  createdAt: '2026-01-01',
  updatedAt: null,
  firstPage: null,
  lineCount: 0,
  ...over,
});

const RAND = summary({
  id: 7,
  word: 'Rand',
  definition: 'A shepherd.',
  category: 'character',
  glossaryId: 2,
  aliases: ['Dragon Reborn'],
  updatedAt: '2026-03-01',
  firstPage: 40,
});
const CAEMLYN = summary({id: 8, word: 'Caemlyn', category: 'place', glossaryId: 2, createdAt: '2026-02-01', firstPage: 10});
const TEA = summary({id: 9, word: 'tea', glossaryId: 1, createdAt: '2026-01-15'});
const PAUL = summary({id: 10, word: 'Paul', glossaryId: 3, createdAt: '2026-01-02'});

const GLOSSARIES: GlossaryInfo[] = [
  {id: 1, name: 'General', noteCount: 1, books: []},
  {id: 2, name: 'Wheel of Time', noteCount: 2, books: [BOOK]},
  {id: 3, name: 'Dune', noteCount: 0, books: []},
];

const ctx = (over: Partial<NotesContext> = {}): NotesContext => ({
  available: true,
  place: {book: BOOK, page: 50, totalPages: 800, anchor: null},
  bookGlossary: {book: BOOK, assigned: true, series: {id: 2, name: 'Wheel of Time'}},
  suggestion: null,
  glossaries: GLOSSARIES,
  spoilerShield: true,
  ...over,
});

const data = (over: Partial<GlossaryData> = {}, c: Partial<NotesContext> = {}): GlossaryData => ({
  ctx: ctx(c),
  notes: [RAND, CAEMLYN, TEA],
  ...over,
});

const fullNote: Note = {
  id: 7,
  word: 'Rand',
  definition: 'A shepherd.',
  category: 'character',
  glossary: {id: 2, name: 'Wheel of Time'},
  aliases: ['Dragon Reborn'],
  createdAt: '2026-01-01',
  updatedAt: null,
  events: [],
};

const noteResult = (note: Note = fullNote): LookupResult => ({
  queriedFor: note.word,
  hits: [{source: 'User', entry: {word: note.word, definition: note.definition, format: 'plain', notes: [note]}}],
  loading: [],
});

type Mocks = {[K in keyof NoteActions]: jest.Mock};

const mocks = (d: GlossaryData | Error = data()): Mocks => ({
  notesContext: jest.fn(async () => (d instanceof Error ? ctx() : d.ctx)),
  saveNote: jest.fn(async () => ({ok: true, id: 7, word: 'Rand'})),
  addNoteLine: jest.fn(),
  editNoteLine: jest.fn(),
  confirmDeleteNote: jest.fn(async () => true),
  deleteNote: jest.fn(async () => ({ok: true, id: 7})),
  setSpoilerShield: jest.fn(),
  jumpTo: jest.fn(),
  glossary: jest.fn(async () => {
    if (d instanceof Error) {
      throw d;
    }
    return d;
  }),
  noteResult: jest.fn(async () => noteResult()),
  renameSeries: jest.fn(async (id: number) => ({ok: true, id})),
  deleteSeries: jest.fn(async (id: number) => ({ok: true, id})),
  setBookSeries: jest.fn(async () => ({ok: true, id: 2})),
  exportGlossary: jest.fn(async () => ({ok: true, paths: ['/storage/emulated/0/EXPORT/SnDict/Glossary - Wheel of Time.md', '/storage/emulated/0/EXPORT/SnDict/Glossary - Wheel of Time.csv']})),
});

const actions = (
  notes?: Mocks,
  relookup = jest.fn(async () => undefined),
  bookSearch?: BookSearch,
): PopupActions => ({
  lookupThesaurus: async () => ({lang: 'en', omw: {synonyms: [], antonyms: []}}),
  addUserEntry: async () => undefined,
  relookup,
  listDictPrefs: async () => [],
  setDictPrefs: async () => undefined,
  getKeepSources: async () => true,
  setKeepSources: async () => undefined,
  notes: notes as unknown as NoteActions,
  bookSearch,
});

const renderPopup = (): ReactTestRenderer => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<DefinitionPopup />);
  });
  return tree;
};

const flush = async (): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  });
};

const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll(n => typeof n.type === 'string' && n.props.accessibilityLabel === label);

const press = async (tree: ReactTestRenderer, label: string, i = 0): Promise<void> => {
  await act(async () => {
    byLabel(tree, label)[i].props.onPress();
  });
  await flush();
};

const type = async (tree: ReactTestRenderer, label: string, value: string): Promise<void> => {
  await act(async () => byLabel(tree, label)[0].props.onChangeText(value));
  await flush();
};

const text = (tree: ReactTestRenderer): string => {
  const acc: string[] = [];
  const visit = (node: unknown): void => {
    if (typeof node === 'string') {
      acc.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (node && typeof node === 'object' && 'children' in node) {
      visit((node as {children: unknown}).children);
    }
  };
  visit(tree.toJSON());
  return acc.join(' | ');
};

const WORDS = ['Rand', 'Caemlyn', 'tea', 'Paul'];
const rows = (tree: ReactTestRenderer): string[] =>
  tree.root
    .findAll(n => (n.type as unknown) === 'Pressable' && WORDS.includes(n.props.accessibilityLabel))
    .map(n => n.props.accessibilityLabel);

const openGlossary = async (m?: Mocks, bookSearch?: BookSearch): Promise<ReactTestRenderer> => {
  setPopupActions(actions(m, undefined, bookSearch));
  const tree = renderPopup();
  act(() => showGlossary());
  await flush();
  return tree;
};

beforeEach(() => {
  __testing__.reset();
  __glossaryTesting__.reset();
  __suggestTesting__.reset();
  __resetNoteTypesForTests();
});

describe('glossary view helpers', () => {
  const all = [RAND, CAEMLYN, TEA];

  it('sorts A–Z, by latest change, or by first page with pageless notes last', () => {
    expect(filterNotes(all, DEFAULT_VIEW).map(n => n.word)).toEqual(['Caemlyn', 'Rand', 'tea']);
    expect(filterNotes(all, {...DEFAULT_VIEW, sort: 'recent'}).map(n => n.word)).toEqual(['Rand', 'Caemlyn', 'tea']);
    expect(filterNotes(all, {...DEFAULT_VIEW, sort: 'page'}).map(n => n.word)).toEqual(['Caemlyn', 'Rand', 'tea']);
    // "By page" means nothing across series: A–Z.
    expect(filterNotes([TEA, RAND], {...DEFAULT_VIEW, scope: 'all', sort: 'page'}).map(n => n.word)).toEqual(['Rand', 'tea']);
    // Ties: by name, then id.
    const twin = summary({id: 11, word: 'Rand', createdAt: RAND.updatedAt as string});
    expect(filterNotes([twin, RAND], {...DEFAULT_VIEW, sort: 'recent'}).map(n => n.id)).toEqual([7, 11]);
    expect(filterNotes([twin, RAND], {...DEFAULT_VIEW, sort: 'page'}).map(n => n.id)).toEqual([7, 11]);
  });

  it('filters by name or nickname and by type', () => {
    expect(filterNotes(all, {...DEFAULT_VIEW, query: ' DRAG '}).map(n => n.word)).toEqual(['Rand']);
    expect(filterNotes(all, {...DEFAULT_VIEW, query: 'cae'}).map(n => n.word)).toEqual(['Caemlyn']);
    expect(filterNotes(all, {...DEFAULT_VIEW, type: 'place'}).map(n => n.word)).toEqual(['Caemlyn']);
  });

  it('groups series first and General last; empty series only without a filter', () => {
    const groups = groupByGlossary(GLOSSARIES, [RAND, TEA], false);
    expect(groups.map(g => [g.glossary.name, g.notes.length])).toEqual([
      ['Wheel of Time', 1],
      ['Dune', 0],
      ['General', 1],
    ]);
    expect(groupByGlossary(GLOSSARIES, [RAND], true).map(g => g.glossary.name)).toEqual(['Wheel of Time']);
    expect(groupByGlossary(GLOSSARIES, [], false).map(g => g.glossary.name)).toEqual(['Wheel of Time', 'Dune']);
  });

  it('seriesMessage explains each refusal', () => {
    expect(seriesMessage(null)).toBeNull();
    expect(seriesMessage({ok: true, id: 1})).toBeNull();
    expect(seriesMessage({ok: false, reason: 'exists'})).toBe('A series with this name already exists.');
    expect(seriesMessage({ok: false, reason: 'empty-name'})).toBe('Enter a name.');
    expect(seriesMessage({ok: false, reason: 'too-long'})).toContain('Too long');
    expect(seriesMessage({ok: false, reason: 'not-empty'})).toBe('Move or delete its notes first.');
    expect(seriesMessage({ok: false, reason: 'general'})).toContain('unavailable');
  });
});

describe('glossary panel', () => {
  it('lists the book\'s notes with type, first page, nicknames and summary', async () => {
    let resolve!: (d: GlossaryData) => void;
    const m = mocks();
    m.glossary.mockImplementationOnce(() => new Promise<GlossaryData>(r => (resolve = r)));
    setPopupActions(actions(m));
    const tree = renderPopup();
    act(() => showGlossary());
    expect(text(tree)).toContain('Loading');
    await act(async () => resolve(data()));
    const t = text(tree);
    expect(m.glossary).toHaveBeenCalledWith('book');
    expect(t).toContain('This book — Series: Wheel of Time');
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'tea']);
    expect(t).toContain('Character · p. 41');
    expect(t).toContain('Also: Dragon Reborn');
    expect(t).toContain('A shepherd.');
  });

  it('searches, filters by type, sorts, and remembers the view for next time', async () => {
    const m = mocks();
    let tree = await openGlossary(m);
    await press(tree, 'Recent');
    expect(rows(tree)).toEqual(['Rand', 'Caemlyn', 'tea']);
    await press(tree, 'By page');
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'tea']);
    await press(tree, 'Place');
    expect(rows(tree)).toEqual(['Caemlyn']);
    await press(tree, 'All', 0);
    await type(tree, 'Search', 'dragon');
    expect(rows(tree)).toEqual(['Rand']);
    await type(tree, 'Search', 'zzz');
    expect(text(tree)).toContain('No matching notes.');
    await type(tree, 'Search', 'dragon');
    act(() => tree.unmount());

    tree = renderPopup();
    act(() => showGlossary());
    await flush();
    expect(byLabel(tree, 'Search')[0].props.value).toBe('dragon');
    expect(rows(tree)).toEqual(['Rand']);
  });

  it('says when there are no notes yet', async () => {
    const tree = await openGlossary(mocks(data({notes: []})));
    expect(text(tree)).toContain('No notes yet.');
  });

  it('shows the first rows of a long list, then the rest', async () => {
    const many = Array.from({length: GLOSSARY_ROW_LIMIT + 5}, (_, i) =>
      summary({id: 100 + i, word: `n${String(i).padStart(3, '0')}`, glossaryId: 2}),
    );
    const tree = await openGlossary(mocks(data({notes: many})));
    expect(byLabel(tree, `n0${GLOSSARY_ROW_LIMIT - 1}`)).toHaveLength(1);
    expect(byLabel(tree, `n0${GLOSSARY_ROW_LIMIT}`)).toHaveLength(0);
    await press(tree, '5 more');
    expect(byLabel(tree, `n0${GLOSSARY_ROW_LIMIT + 4}`)).toHaveLength(1);
    // A new filter collapses the list again.
    await press(tree, 'Recent');
    expect(byLabel(tree, '5 more')).toHaveLength(1);
  });

  it('the "All series" view groups by glossary, with counts and series actions', async () => {
    const m = mocks(data({notes: [RAND, CAEMLYN, TEA, PAUL]}));
    const tree = await openGlossary(m);
    await press(tree, 'All series');
    expect(m.glossary).toHaveBeenLastCalledWith('all');
    const t = text(tree);
    expect(t).toContain('Wheel of Time');
    expect(t).toContain('2 notes · 1 books');
    expect(t).toContain('0 notes · 0 books');
    expect(t).not.toContain('This book — Series');
    expect(t).not.toContain('p. 41');
    expect(byLabel(tree, 'By page')).toHaveLength(0);
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'Paul', 'tea']);
    // Rename and Delete for each series, not for General.
    expect(byLabel(tree, 'Rename')).toHaveLength(2);
    await type(tree, 'Search', 'zzz');
    expect(text(tree)).toContain('No matching notes.');
  });

  it('the "All series" view says when there are no notes, and caps long lists', async () => {
    let tree = await openGlossary(mocks(data({notes: []}, {glossaries: [GLOSSARIES[0]]})));
    await press(tree, 'All series');
    expect(text(tree)).toContain('No notes yet.');
    act(() => tree.unmount());

    __testing__.reset();
    __glossaryTesting__.reset();
    const many = Array.from({length: GLOSSARY_ROW_LIMIT + 3}, (_, i) =>
      summary({id: 100 + i, word: `n${String(i).padStart(3, '0')}`, glossaryId: i % 2 === 0 ? 2 : 1}),
    );
    tree = await openGlossary(mocks(data({notes: many})));
    await press(tree, 'All series');
    expect(byLabel(tree, '3 more')).toHaveLength(1);
    await press(tree, '3 more');
    expect(byLabel(tree, '3 more')).toHaveLength(0);
  });

  it('renames a series, showing refusals inline', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    await press(tree, 'All series');
    await press(tree, 'Rename', 1);
    expect(byLabel(tree, 'Series name')[0].props.value).toBe('Dune');
    await press(tree, 'Cancel');
    expect(byLabel(tree, 'Series name')).toHaveLength(0);
    await press(tree, 'Rename', 1);
    await type(tree, 'Series name', 'Wheel of Time');
    m.renameSeries.mockResolvedValueOnce({ok: false, reason: 'exists'});
    await press(tree, 'Save');
    expect(text(tree)).toContain('A series with this name already exists.');
    m.renameSeries.mockRejectedValueOnce(new Error('disk'));
    await press(tree, 'Save');
    expect(text(tree)).toContain('unavailable');
    await type(tree, 'Series name', 'Arrakis');
    const loads = m.glossary.mock.calls.length;
    await press(tree, 'Save');
    expect(m.renameSeries).toHaveBeenLastCalledWith(3, 'Arrakis');
    expect(m.glossary.mock.calls.length).toBe(loads + 1);
    expect(byLabel(tree, 'Series name')).toHaveLength(0);
  });

  it('deletes an empty series; one with notes says why not', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    await press(tree, 'All series');
    m.deleteSeries.mockResolvedValueOnce({ok: false, reason: 'not-empty'});
    await press(tree, 'Delete series', 0);
    expect(text(tree)).toContain('Move or delete its notes first.');
    await press(tree, 'Delete series', 1);
    expect(m.deleteSeries).toHaveBeenLastCalledWith(3);
    expect(text(tree)).not.toContain('Move or delete');
  });

  it('changes the book\'s series: an existing one, a new one, or none', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    await press(tree, 'Change series');
    expect(byLabel(tree, 'Wheel of Time')[0].props.accessibilityState).toEqual({selected: true});
    await press(tree, 'Dune');
    await press(tree, 'Save');
    expect(m.setBookSeries).toHaveBeenLastCalledWith({kind: 'glossary', id: 3});
    expect(byLabel(tree, 'Change series')).toHaveLength(1);

    await press(tree, 'Change series');
    await press(tree, 'New series');
    await type(tree, 'Series name', 'The Wheel');
    m.setBookSeries.mockResolvedValueOnce({ok: false, reason: 'empty-name'});
    await press(tree, 'Save');
    expect(text(tree)).toContain('Enter a name.');
    await press(tree, 'Save');
    expect(m.setBookSeries).toHaveBeenLastCalledWith({kind: 'new-series', name: 'The Wheel'});

    await press(tree, 'Change series');
    await press(tree, 'No series');
    await press(tree, 'Cancel');
    expect(m.setBookSeries).toHaveBeenCalledTimes(3);
  });

  it('exports a glossary and says where it went, or that it failed', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    // This book: its series.
    await press(tree, 'Export glossary');
    expect(m.exportGlossary).toHaveBeenLastCalledWith(2, expect.objectContaining({title: 'Wheel of Time'}));
    expect(text(tree)).toContain('Saved to EXPORT/SnDict/Glossary - Wheel of Time.md, .csv');
    // All series: each glossary, General by its shown name.
    await press(tree, 'All series');
    expect(byLabel(tree, 'Export glossary')).toHaveLength(3);
    m.exportGlossary.mockResolvedValueOnce({ok: false, reason: 'failed'});
    await press(tree, 'Export glossary', 2);
    expect(m.exportGlossary).toHaveBeenLastCalledWith(1, expect.objectContaining({title: 'General'}));
    expect(text(tree)).toContain("Couldn't export.");
    m.exportGlossary.mockRejectedValueOnce(new Error('disk'));
    await press(tree, 'Export glossary', 1);
    expect(m.exportGlossary).toHaveBeenLastCalledWith(3, expect.anything());
    expect(text(tree).match(/Couldn't export/g)).toHaveLength(1);
  });

  it('exports one at a time, and says why an export failed', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    let finish!: (o: ExportOutcome) => void;
    m.exportGlossary.mockImplementationOnce(() => new Promise<ExportOutcome>(r => (finish = r)));
    await press(tree, 'Export glossary');
    expect(text(tree)).toContain('Exporting…');
    await press(tree, 'Export glossary');
    expect(m.exportGlossary).toHaveBeenCalledTimes(1);
    await act(async () => finish({ok: false, reason: 'noAccess'}));
    expect(text(tree)).toContain("SnDict isn't allowed to save files.");

    m.exportGlossary.mockResolvedValueOnce({
      ok: false,
      reason: 'failed',
      saved: ['/storage/emulated/0/EXPORT/SnDict/Glossary - Wheel of Time.md'],
    });
    await press(tree, 'Export glossary');
    expect(m.exportGlossary).toHaveBeenCalledTimes(2);
    expect(text(tree)).toContain('Only EXPORT/SnDict/Glossary - Wheel of Time.md was saved; the rest failed.');
  });

  it('exports General from a book with no series, in the user\'s words', async () => {
    const m = mocks(data({}, {bookGlossary: {book: BOOK, assigned: true, series: null}}));
    const tree = await openGlossary(m);
    await press(tree, 'Export glossary');
    const [id, labels] = m.exportGlossary.mock.calls[0];
    expect(id).toBe(1);
    expect(labels.title).toBe('General');
    expect(labels.categories.place).toBe('Place');
    expect(labels.uncategorized).toBe('Notes');
    expect(labels.nicknames).toBe('Nicknames');
    expect(labels.page(12)).toBe('p. 12');
    expect(labels.empty).toBe('No notes yet.');
  });

  it('uses the reader note types: their names, their order, hidden types still in use', async () => {
    const m = mocks(data({notes: [{...RAND, category: 't1'}, CAEMLYN, TEA]}));
    m.noteTypes = jest.fn(async () => [
      {key: 'place', label: 'Realm'},
      {key: 't1', label: 'Hero', hidden: true},
      {key: 't2', label: 'Ship'},
    ]);
    const tree = await openGlossary(m);
    expect(text(tree)).toContain('Hero · p. 41');
    // Shown types, then a hidden one a note still has; no built-ins left out.
    expect(byLabel(tree, 'Realm')).toHaveLength(1);
    expect(byLabel(tree, 'Ship')).toHaveLength(1);
    expect(byLabel(tree, 'Hero')).toHaveLength(1);
    expect(byLabel(tree, 'Character')).toHaveLength(0);
    await press(tree, 'Hero');
    expect(rows(tree)).toEqual(['Rand']);
    await press(tree, 'Export glossary');
    const labels = m.exportGlossary.mock.calls[0][1];
    expect(labels.typeOrder).toEqual(['place', 't1', 't2']);
    expect(labels.categories).toEqual(expect.objectContaining({place: 'Realm', t1: 'Hero', character: 'Character'}));
    expect(exportLabels('x').typeOrder).toEqual(['character', 'place', 'group', 'item', 'event', 'theme', 'term', 'magic']);
  });

  it('a book with no series starts the chooser on "No series"', async () => {
    const tree = await openGlossary(mocks(data({}, {bookGlossary: {book: BOOK, assigned: false, series: null}})));
    expect(text(tree)).toContain('This book — Series: No series');
    await press(tree, 'Change series');
    expect(byLabel(tree, 'No series')[0].props.accessibilityState).toEqual({selected: true});
  });

  it('read-only, failed or missing notes show the notice', async () => {
    let tree = await openGlossary(mocks(data({}, {available: false})));
    expect(text(tree)).toContain('Notes are unavailable');
    expect(byLabel(tree, 'Change series')).toHaveLength(0);
    act(() => tree.unmount());

    __testing__.reset();
    tree = await openGlossary(mocks(data({}, {place: {book: null, page: null, totalPages: null, anchor: null}})));
    expect(byLabel(tree, 'Change series')).toHaveLength(0);
    act(() => tree.unmount());

    __testing__.reset();
    tree = await openGlossary(mocks(new Error('bridge')));
    expect(text(tree)).toContain('Notes are unavailable');
    act(() => tree.unmount());

    __testing__.reset();
    tree = await openGlossary(undefined);
    expect(text(tree)).toContain('Notes are unavailable');
  });

  it('a load for a view already left is dropped, before and after closing', async () => {
    let resolveAll!: (d: GlossaryData) => void;
    let refuseBook!: (e: Error) => void;
    const m = mocks();
    m.glossary
      .mockImplementationOnce(async () => data())
      .mockImplementationOnce(() => new Promise<GlossaryData>(r => (resolveAll = r)))
      .mockImplementationOnce(() => new Promise<GlossaryData>((_, r) => (refuseBook = r)));
    const tree = await openGlossary(m);
    await press(tree, 'All series');
    await press(tree, 'This book');
    await act(async () => resolveAll(data({notes: [PAUL]})));
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'tea']);
    act(() => tree.unmount());
    await act(async () => refuseBook(new Error('late')));
  });

  it('Close hides the popup', async () => {
    const tree = await openGlossary(mocks());
    await press(tree, 'Close');
    expect(getCurrentState()).toEqual({visible: false});
    expect(PluginManager.closePluginView).toHaveBeenCalled();
  });
});

describe('opening a note from the glossary', () => {
  it('shows the note with a way back to the list', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    await press(tree, 'Rand');
    expect(m.noteResult).toHaveBeenCalledWith({id: 7});
    expect(text(tree)).toContain('A shepherd.');
    expect(byLabel(tree, 'Edit')).toHaveLength(1);
    await press(tree, 'Glossary');
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'tea']);
  });

  it('a note that is gone, or fails to open, reloads the list', async () => {
    const m = mocks();
    const tree = await openGlossary(m);
    m.noteResult.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('x'));
    await press(tree, 'Rand');
    await press(tree, 'Rand');
    expect(m.glossary).toHaveBeenCalledTimes(3);
    expect(getCurrentState()).toEqual({visible: true, kind: 'glossary'});
  });

  it('after an edit the note is shown again by name, or the list if it is gone', async () => {
    const m = mocks();
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actions(m, relookup));
    const tree = renderPopup();
    act(() => showNoteFromGlossary(noteResult()));
    await flush();
    await press(tree, 'Edit');
    await press(tree, 'Save');
    expect(m.noteResult).toHaveBeenLastCalledWith({word: 'Rand'});
    expect(relookup).not.toHaveBeenCalled();
    expect(getCurrentState()).toMatchObject({kind: 'result', fromGlossary: true});

    m.noteResult.mockResolvedValueOnce(null);
    await press(tree, 'Edit');
    await press(tree, 'Save');
    expect(getCurrentState()).toEqual({visible: true, kind: 'glossary'});

    act(() => showNoteFromGlossary(noteResult()));
    await flush();
    m.noteResult.mockRejectedValueOnce(new Error('x'));
    await press(tree, 'Edit');
    await press(tree, 'Save');
    expect(getCurrentState()).toEqual({visible: true, kind: 'glossary'});
  });

  it('deleting a note opened from the glossary goes back to the list', async () => {
    const m = mocks();
    setPopupActions(actions(m));
    const tree = renderPopup();
    act(() => showNoteFromGlossary(noteResult()));
    await flush();
    await press(tree, 'Delete');
    expect(m.deleteNote).toHaveBeenCalledWith(7);
    expect(getCurrentState()).toEqual({visible: true, kind: 'glossary'});
  });

  it('Settings and Back keep the way back to the glossary', async () => {
    const m = mocks();
    setPopupActions(actions(m));
    const tree = renderPopup();
    act(() => showNoteFromGlossary(noteResult()));
    await flush();
    await press(tree, 'Settings');
    await press(tree, 'Back');
    expect(byLabel(tree, 'Glossary')).toHaveLength(1);
  });
});

describe('names you might want to note', () => {
  // A book search whose name scans the test drives by hand.
  const fakeSearch = (can: boolean | Error = true) => {
    const scans: Array<{exclude: readonly string[]; report: (p: NameProgress) => void; finish: (p: NameProgress) => void; stop: jest.Mock}> = [];
    const search = {
      canSearch: jest.fn(() => (can instanceof Error ? Promise.reject(can) : Promise.resolve(can))),
      find: jest.fn(),
      jumpTo: jest.fn(),
      scanNames: jest.fn((exclude: readonly string[], report: (p: NameProgress) => void) => {
        let finish!: (p: NameProgress) => void;
        const done = new Promise<NameProgress>(r => {
          finish = r;
        });
        const stop = jest.fn();
        scans.push({exclude, report, finish: p => {
          report(p);
          finish(p);
        }, stop});
        return {stop, done};
      }),
    };
    return {search, scans};
  };

  const progress = (over: Partial<NameProgress> = {}): NameProgress => ({
    state: 'done',
    scanned: 51,
    total: 51,
    book: BOOK,
    names: [
      {name: 'Moiraine', count: 3},
      {name: 'Rand', count: 2},
    ],
    ...over,
  });

  it('scans the pages read, lists names that are not notes, and opens a note for one', async () => {
    const {search, scans} = fakeSearch();
    const tree = await openGlossary(mocks(), search as unknown as BookSearch);
    await press(tree, 'Names you might want to note');
    expect(scans).toHaveLength(1);
    expect(scans[0].exclude).toEqual(['Rand', 'Dragon Reborn', 'Caemlyn', 'tea']);
    expect(text(tree)).toContain('Searching… p. 0 of 0');
    await act(async () => scans[0].report(progress({state: 'searching', scanned: 12, names: []})));
    expect(text(tree)).toContain('Searching… p. 12 of 51');
    await press(tree, 'Stop');
    expect(scans[0].stop).toHaveBeenCalled();

    await act(async () => scans[0].finish(progress()));
    expect(text(tree)).toContain('Moiraine  ×3');
    // Rand is a note already.
    expect(byLabel(tree, 'Rand')).toHaveLength(0);

    await press(tree, 'Moiraine');
    const state = getCurrentState();
    expect(state).toMatchObject({kind: 'result', fromGlossary: true, startNote: true, result: {queriedFor: 'Moiraine'}});
    await flush();
    expect(byLabel(tree, 'Name')[0].props.value).toBe('Moiraine');

    // Back to the glossary: the kept list, not a new scan.
    await press(tree, 'Cancel');
    await press(tree, 'Glossary');
    expect(text(tree)).toContain('Moiraine  ×3');
    expect(scans).toHaveLength(1);

    await press(tree, 'Scan this book');
    expect(scans).toHaveLength(2);
    await act(async () => scans[1].finish(progress({names: []})));
    expect(text(tree)).toContain('No new names found.');
    await press(tree, 'Back');
    expect(rows(tree)).toEqual(['Caemlyn', 'Rand', 'tea']);
  });

  it('says when the book has no text, and stops a scan when the panel closes', async () => {
    const {search, scans} = fakeSearch();
    const tree = await openGlossary(mocks(), search as unknown as BookSearch);
    await press(tree, 'Names you might want to note');
    await act(async () => scans[0].finish(progress({state: 'noText', names: []})));
    expect(text(tree)).toContain('This file has no searchable text.');
    await press(tree, 'Scan this book');
    await press(tree, 'Close');
    expect(scans[1].stop).toHaveBeenCalled();
    // A late report after closing changes nothing.
    await act(async () => scans[1].report(progress()));
  });

  it('says when the reader\'s page is unknown, and leaves out notes written with a curly apostrophe', async () => {
    const {search, scans} = fakeSearch();
    const muad = summary({id: 11, word: 'Muad\u2019Dib', glossaryId: 2});
    const tree = await openGlossary(mocks(data({notes: [RAND, CAEMLYN, TEA, muad]})), search as unknown as BookSearch);
    await press(tree, 'Names you might want to note');
    await act(async () => scans[0].finish(progress({state: 'noPage', total: 0, names: []})));
    expect(text(tree)).toContain("Couldn't tell which page you're on.");
    await press(tree, 'Scan this book');
    await act(async () => scans[1].finish(progress({names: [{name: "Muad'Dib", count: 4}, {name: 'Moiraine', count: 3}]})));
    expect(text(tree)).toContain('Moiraine  ×3');
    expect(text(tree)).not.toContain('Muad');
  });

  it('rescans once the reader has moved on, and opens on the list in another book', async () => {
    const {search, scans} = fakeSearch();
    const tree = await openGlossary(mocks(), search as unknown as BookSearch);
    await press(tree, 'Names you might want to note');
    await act(async () => scans[0].finish(progress()));
    act(() => tree.unmount());

    // Read on to page 81: the kept list (51 pages) is not shown again.
    const later = await openGlossary(mocks(data({}, {place: {book: BOOK, page: 80, totalPages: 800, anchor: null}})), search as unknown as BookSearch);
    expect(scans).toHaveLength(2);
    expect(text(later)).toContain('Searching…');
    act(() => later.unmount());

    // Another book: its plain list, and no scan until asked.
    const other = '/storage/emulated/0/Document/Dune.epub';
    const t3 = await openGlossary(mocks(data({}, {place: {book: other, page: 5, totalPages: 300, anchor: null}})), search as unknown as BookSearch);
    expect(scans).toHaveLength(2);
    expect(rows(t3)).toEqual(['Caemlyn', 'Rand', 'tea']);
    act(() => t3.unmount());
  });

  it('rescans when the kept list is another book\'s, or was stopped', async () => {
    const {search, scans} = fakeSearch();
    const tree = await openGlossary(mocks(), search as unknown as BookSearch);
    await press(tree, 'Names you might want to note');
    await act(async () => scans[0].finish(progress({book: '/Document/Other.epub'})));
    await press(tree, 'Back');
    await press(tree, 'Names you might want to note');
    expect(scans).toHaveLength(2);
    await act(async () => scans[1].finish(progress({state: 'stopped'})));
    expect(text(tree)).toContain('Moiraine  ×3');
    await press(tree, 'Back');
    await press(tree, 'Names you might want to note');
    expect(scans).toHaveLength(3);
  });

  it('is offered only in a document with page text, in the This book view', async () => {
    const note = fakeSearch(false);
    const tree = await openGlossary(mocks(), note.search as unknown as BookSearch);
    expect(byLabel(tree, 'Names you might want to note')).toHaveLength(0);
    act(() => tree.unmount());

    const broken = fakeSearch(new Error('bridge'));
    const t2 = await openGlossary(mocks(), broken.search as unknown as BookSearch);
    expect(byLabel(t2, 'Names you might want to note')).toHaveLength(0);
    act(() => t2.unmount());

    const doc = fakeSearch();
    const t3 = await openGlossary(mocks(data({}, {available: false})), doc.search as unknown as BookSearch);
    expect(byLabel(t3, 'Names you might want to note')).toHaveLength(0);
    act(() => t3.unmount());

    const t4 = await openGlossary(mocks(), doc.search as unknown as BookSearch);
    await press(t4, 'All series');
    expect(byLabel(t4, 'Names you might want to note')).toHaveLength(0);
    act(() => t4.unmount());

    // The answer arriving after the panel closed changes nothing.
    let answer!: (can: boolean) => void;
    const late = fakeSearch();
    late.search.canSearch.mockImplementationOnce(() => new Promise<boolean>(r => (answer = r)));
    const t5 = await openGlossary(mocks(), late.search as unknown as BookSearch);
    act(() => t5.unmount());
    await act(async () => answer(true));
  });
});
