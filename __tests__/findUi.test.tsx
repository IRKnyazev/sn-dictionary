// Find in book in the popup (ADR-0013): the button under results and on
// note cards, progress with Stop, first mention, the earlier / this /
// later split with the spoiler shield, and jumping to a page.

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
import DefinitionPopup from '../src/ui/DefinitionPopup';
import {setPopupActions, showDefinition, type PopupActions, __testing__} from '../src/ui/popupController';
import type {BookSearch, FindProgress, PageHit} from '../src/core/notes/bookSearch';
import type {NoteActions, NotesContext} from '../src/core/notes/noteActions';
import type {Note} from '../src/core/notes/types';
import {groupHits, mentionCount, ROW_LIMIT} from '../src/ui/notes/FindPanel';

const BOOK = '/Document/WoT/Eye.epub';

type FakeSearch = {
  search: {[K in keyof BookSearch]: jest.Mock};
  stop: jest.Mock;
  emit: (p: FindProgress) => Promise<void>;
  finish: (p: FindProgress) => Promise<void>;
};

const fakeSearch = (can: boolean | Error = true): FakeSearch => {
  let listener: (p: FindProgress) => void = () => undefined;
  let resolve: (p: FindProgress) => void = () => undefined;
  const stop = jest.fn();
  const search = {
    canSearch: jest.fn(() => (can instanceof Error ? Promise.reject(can) : Promise.resolve(can))),
    find: jest.fn((_terms: readonly string[], onProgress: (p: FindProgress) => void) => {
      listener = onProgress;
      return {stop, done: new Promise<FindProgress>(r => (resolve = r))};
    }),
    scanNames: jest.fn(),
    jumpTo: jest.fn(async () => true),
  };
  return {
    search,
    stop,
    emit: async p => {
      await act(async () => listener(p));
    },
    finish: async p => {
      await act(async () => {
        listener(p);
        resolve(p);
      });
    },
  };
};

const hit = (page: number, count = 1, snippet = `text on ${page + 1}`): PageHit => ({page, count, snippet});

const progress = (over: Partial<FindProgress> = {}): FindProgress => ({
  state: 'done',
  scanned: 10,
  total: 10,
  current: 4,
  hits: [],
  ...over,
});

const ctx = (over: Partial<NotesContext> = {}): NotesContext => ({
  available: true,
  place: {book: BOOK, page: 4, totalPages: 10, anchor: null},
  bookGlossary: {book: BOOK, assigned: true, series: {id: 2, name: 'Wheel of Time'}},
  suggestion: null,
  glossaries: [],
  spoilerShield: true,
  ...over,
});

const noteActions = (c: NotesContext = ctx()): NoteActions => ({
  notesContext: jest.fn(async () => c),
  saveNote: jest.fn(),
  addNoteLine: jest.fn(),
  editNoteLine: jest.fn(),
  confirmDeleteNote: jest.fn(),
  deleteNote: jest.fn(),
  setSpoilerShield: jest.fn(),
  jumpTo: jest.fn(),
  glossary: jest.fn(),
  noteResult: jest.fn(),
  renameSeries: jest.fn(),
  deleteSeries: jest.fn(),
  setBookSeries: jest.fn(),
  exportGlossary: jest.fn(),
});

const actions = (search: FakeSearch | undefined, notes?: NoteActions): PopupActions => ({
  lookupThesaurus: async () => ({lang: 'en', omw: {synonyms: [], antonyms: []}}),
  addUserEntry: async () => undefined,
  relookup: async () => undefined,
  listDictPrefs: async () => [],
  setDictPrefs: async () => undefined,
  getKeepSources: async () => true,
  setKeepSources: async () => undefined,
  notes,
  bookSearch: search?.search as unknown as BookSearch,
});

const note: Note = {
  id: 7,
  word: 'Rand',
  definition: 'A shepherd.',
  category: 'character',
  glossary: {id: 2, name: 'Wheel of Time'},
  aliases: ['Dragon Reborn', 'Car’a’carn'],
  createdAt: '2026-01-01',
  updatedAt: null,
  events: [],
};

const dictionaryResult = (queriedFor = 'Light') => ({
  queriedFor,
  hits: [{source: 'WordNet', entry: {word: 'light', definition: 'd', format: 'plain' as const}}],
  loading: [],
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
    await Promise.resolve();
    await Promise.resolve();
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

beforeEach(() => {
  __testing__.reset();
});

describe('groupHits', () => {
  it('splits around the reader page, or keeps everything together when it is unknown', () => {
    const hits = [hit(1), hit(4), hit(9)];
    expect(groupHits(hits, 4)).toEqual({earlier: [hit(1)], here: [hit(4)], later: [hit(9)]});
    expect(groupHits(hits, null)).toEqual({earlier: hits, here: [], later: []});
    expect(mentionCount([hit(1, 3), hit(2)])).toBe(4);
  });
});

describe('popup — Find in book', () => {
  it('searches a dictionary word from the results and lists where it appears', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult("Light's")));
    await flush();
    await press(tree, 'Find in book');
    expect(f.search.find).toHaveBeenCalledWith(['Light'], expect.any(Function));
    expect(text(tree)).toContain('Find in book: Light');
    expect(text(tree)).toContain('Loading');

    await f.emit(progress({state: 'searching', scanned: 3, hits: [hit(1)]}));
    expect(text(tree)).toContain('Searching… p. 3 of 10');
    expect(text(tree)).toContain('First mention: p. 2');
    await press(tree, 'Stop');
    expect(f.stop).toHaveBeenCalled();

    await f.finish(progress({hits: [hit(1, 2), hit(4), hit(7, 1, 'a later secret'), hit(9)]}));
    const t = text(tree);
    expect(t).toContain('5 found');
    expect(t).toContain('Earlier pages');
    expect(t).toContain('×2  text on 2');
    expect(t).toContain('This page');
    expect(t).toContain('Later pages: 2');
    expect(t).not.toContain('a later secret');
    expect(byLabel(tree, 'Stop')).toHaveLength(0);
    await press(tree, 'Show');
    expect(text(tree)).toContain('a later secret');

    await press(tree, 'Go to page 8');
    expect(f.search.jumpTo).toHaveBeenCalledWith(7);
    // The first mention is a jump too.
    await press(tree, 'Go to page 2');
    expect(f.search.jumpTo).toHaveBeenLastCalledWith(1);
    f.search.jumpTo.mockRejectedValueOnce(new Error('no'));
    await press(tree, 'Go to page 10');

    await press(tree, 'Back');
    expect(byLabel(tree, 'Find in book')).toHaveLength(1);
    // Leaving the panel stops a search still running.
    expect(f.stop).toHaveBeenCalledTimes(2);
    // Progress that arrives afterwards is ignored.
    await f.emit(progress({hits: [hit(1)]}));
    expect(text(tree)).not.toContain('First mention');
  });

  it('is not offered in a handwritten note, or when the check fails', async () => {
    for (const can of [false, new Error('bridge')]) {
      __testing__.reset();
      setPopupActions(actions(fakeSearch(can)));
      const tree = renderPopup();
      act(() => showDefinition(dictionaryResult()));
      await flush();
      expect(byLabel(tree, 'Find in book')).toHaveLength(0);
      act(() => tree.unmount());
    }
  });

  it('a note card searches its name and nicknames; shield off shows later pages', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f, noteActions(ctx({spoilerShield: false}))));
    const tree = renderPopup();
    act(() =>
      showDefinition({
        queriedFor: 'Rand',
        hits: [{source: 'User', entry: {word: 'Rand', definition: 'A shepherd.', format: 'plain', notes: [note]}}],
        loading: [],
      }),
    );
    await flush();
    await press(tree, 'Find in book');
    expect(f.search.find).toHaveBeenCalledWith(['Rand', 'Dragon Reborn', 'Car’a’carn'], expect.any(Function));
    expect(text(tree)).toContain('Find in book: Rand, Dragon Reborn, Car’a’carn');
    await f.finish(progress({hits: [hit(8, 1, 'later on')]}));
    expect(text(tree)).toContain('later on');
    expect(byLabel(tree, 'Show')).toHaveLength(0);
  });

  it('says when the file has no text, or the name never appears', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult()));
    await flush();
    await press(tree, 'Find in book');
    await f.emit(progress({state: 'noText'}));
    expect(text(tree)).toContain('This file has no searchable text.');
    expect(byLabel(tree, 'Stop')).toHaveLength(0);
    await f.finish(progress());
    expect(text(tree)).toContain('Not found in this book.');
  });

  it('a stopped search with nothing found says nothing more', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult()));
    await flush();
    await press(tree, 'Find in book');
    await f.finish(progress({state: 'stopped', scanned: 4}));
    expect(text(tree)).not.toContain('Not found');
    expect(text(tree)).not.toContain('found');
  });

  it('without a known page, lists every hit with no headings', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult()));
    await flush();
    await press(tree, 'Find in book');
    await f.finish(progress({current: null, hits: [hit(1), hit(9)]}));
    const t = text(tree);
    expect(t).toContain('text on 10');
    expect(t).not.toContain('Earlier pages');
    expect(t).not.toContain('Later pages');
  });

  it('shows the first rows of a long list, then the rest on request', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult()));
    await flush();
    await press(tree, 'Find in book');
    const many = Array.from({length: ROW_LIMIT + 5}, (_, i) => hit(i));
    await f.finish(progress({current: 100, total: 200, hits: many}));
    expect(byLabel(tree, 'Go to page 30')).toHaveLength(1);
    expect(byLabel(tree, 'Go to page 31')).toHaveLength(0);
    await press(tree, '5 more pages');
    expect(byLabel(tree, 'Go to page 35')).toHaveLength(1);
  });

  it('is offered on a miss next to "Add note", or next to "Add definition" without notes', async () => {
    const f = fakeSearch();
    setPopupActions(actions(f, noteActions()));
    let tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Moiraine', hits: [], loading: []}));
    await flush();
    expect(byLabel(tree, 'Add note')).toHaveLength(1);
    expect(byLabel(tree, 'Find in book')).toHaveLength(1);
    act(() => tree.unmount());

    __testing__.reset();
    setPopupActions(actions(f));
    tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Moiraine', hits: [], loading: []}));
    await flush();
    expect(byLabel(tree, 'Add definition')).toHaveLength(1);
    expect(byLabel(tree, 'Find in book')).toHaveLength(1);
  });

  it('without a search action there is no button, and an empty query asks nothing', async () => {
    setPopupActions(actions(undefined));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult()));
    await flush();
    expect(byLabel(tree, 'Find in book')).toHaveLength(0);
    act(() => tree.unmount());

    __testing__.reset();
    const f = fakeSearch();
    setPopupActions(actions(f));
    renderPopup();
    act(() => showDefinition(dictionaryResult('')));
    await flush();
    expect(f.search.canSearch).not.toHaveBeenCalled();
  });

  it('a check that answers after the next lookup is ignored', async () => {
    let answer!: (v: boolean) => void;
    const f = fakeSearch();
    f.search.canSearch.mockImplementationOnce(() => new Promise<boolean>(r => (answer = r)));
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult('one')));
    act(() => showDefinition(dictionaryResult('two')));
    await flush();
    await act(async () => answer(false));
    // 'two' was checked as searchable; the late 'no' for 'one' is dropped.
    expect(byLabel(tree, 'Find in book')).toHaveLength(1);
  });

  it('a check that fails after the next lookup is ignored too', async () => {
    let refuse!: (e: Error) => void;
    const f = fakeSearch();
    f.search.canSearch.mockImplementationOnce(() => new Promise<boolean>((_, r) => (refuse = r)));
    setPopupActions(actions(f));
    const tree = renderPopup();
    act(() => showDefinition(dictionaryResult('one')));
    act(() => showDefinition(dictionaryResult('two')));
    await flush();
    await act(async () => refuse(new Error('late')));
    expect(byLabel(tree, 'Find in book')).toHaveLength(1);
  });
});
