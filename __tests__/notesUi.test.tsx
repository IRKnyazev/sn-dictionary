// Reading-companion notes in the popup (ADR-0013): note cards with the
// trail and spoiler shield, the note and line forms, the ask-once series
// question, and the Settings toggle.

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
import DefinitionPopup, {noteSeedName} from '../src/ui/DefinitionPopup';
import {
  setPopupActions,
  showDefinition,
  showSettings,
  type PopupActions,
  __testing__,
} from '../src/ui/popupController';
import type {LookupResult} from '../src/core/lookup';
import type {Note, NoteEvent, ReadingPlace} from '../src/core/notes/types';
import type {NoteActions, NoteDraft, NotesContext} from '../src/core/notes/noteActions';
import {seriesChoices, NEW_SERIES_KEY} from '../src/ui/notes/seriesChoices';
import {eventText, isLaterLine, pageLabel, splitTrail} from '../src/ui/notes/trail';
import {outcomeMessage} from '../src/ui/notes/NoteForm';
import {glossaryLabel} from '../src/ui/notes/NoteCard';

const BOOK = '/Document/WoT/Eye.epub';

const event = (over: Partial<NoteEvent> = {}): NoteEvent => ({
  id: 1,
  kind: 'note',
  at: '2026-01-01',
  book: BOOK,
  page: 11,
  totalPages: 800,
  anchor: null,
  text: 'a line',
  ...over,
});

const note = (over: Partial<Note> = {}): Note => ({
  id: 7,
  word: 'Rand',
  definition: 'A shepherd from the Two Rivers.',
  category: 'character',
  glossary: {id: 2, name: 'Wheel of Time'},
  aliases: ['Dragon Reborn'],
  createdAt: '2026-01-01',
  updatedAt: null,
  events: [
    event({id: 1, kind: 'created', page: 11, text: null}),
    event({id: 2, kind: 'note', page: 86, text: 'can channel'}),
    event({id: 3, kind: 'note', page: 400, text: 'is the Dragon'}),
    event({id: 4, kind: 'renamed', page: 20, text: 'Rand al Thor'}),
    event({id: 5, kind: 'edited', page: null, text: 'old'}),
    event({id: 6, kind: 'note', book: '/Document/WoT/Hunt.epub', page: 9, text: 'other book'}),
  ],
  ...over,
});

const place = (page: number | null, book: string | null = BOOK): ReadingPlace => ({
  book,
  page,
  totalPages: 800,
  anchor: null,
});

const ctx = (over: Partial<NotesContext> = {}): NotesContext => ({
  available: true,
  place: place(100),
  bookGlossary: {book: BOOK, assigned: true, series: {id: 2, name: 'Wheel of Time'}},
  suggestion: null,
  glossaries: [
    {id: 1, name: 'General', noteCount: 0, books: []},
    {id: 2, name: 'Wheel of Time', noteCount: 1, books: [BOOK]},
  ],
  spoilerShield: true,
  ...over,
});

const withNotes = (notes: Note[], queriedFor = 'Rand', extra: LookupResult['hits'] = []): LookupResult => ({
  queriedFor,
  hits: [
    {
      source: 'User',
      entry: {word: notes[0].word, definition: notes[0].definition, format: 'plain', notes},
    },
    ...extra,
  ],
  loading: [],
});

type Mocks = {[K in keyof NoteActions]: jest.Mock};

const noteActionsMock = (c: NotesContext | Promise<NotesContext> = ctx()): Mocks => ({
  notesContext: jest.fn(() => Promise.resolve(c)),
  saveNote: jest.fn(async (d: NoteDraft) => ({ok: true, id: 9, word: d.word.trim()})),
  addNoteLine: jest.fn(async () => ({ok: true, id: 7})),
  editNoteLine: jest.fn(async () => ({ok: true, id: 7})),
  confirmDeleteNote: jest.fn(async () => true),
  deleteNote: jest.fn(async () => ({ok: true, id: 7})),
  setSpoilerShield: jest.fn(async () => undefined),
  jumpTo: jest.fn(async () => true),
  glossary: jest.fn(),
  noteResult: jest.fn(async () => null),
  renameSeries: jest.fn(),
  deleteSeries: jest.fn(),
  setBookSeries: jest.fn(),
  exportGlossary: jest.fn(),
});

const actionsWith = (notes: Mocks | undefined, relookup = jest.fn(async () => undefined)): PopupActions => ({
  lookupThesaurus: async () => ({lang: 'en', omw: {synonyms: [], antonyms: []}}),
  addUserEntry: async () => undefined,
  relookup,
  listDictPrefs: async () => [],
  setDictPrefs: async () => undefined,
  getKeepSources: async () => true,
  setKeepSources: async () => undefined,
  notes: notes as unknown as NoteActions,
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

const type = (tree: ReactTestRenderer, label: string, text: string): void => {
  act(() => byLabel(tree, label)[0].props.onChangeText(text));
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

describe('trail helpers', () => {
  it('hides only lines written later in this book', () => {
    expect(isLaterLine(event({page: 101}), place(100))).toBe(true);
    expect(isLaterLine(event({page: 100}), place(100))).toBe(false);
    expect(isLaterLine(event({kind: 'created', page: 300}), place(100))).toBe(false);
    expect(isLaterLine(event({book: '/other.epub', page: 300}), place(100))).toBe(false);
    expect(isLaterLine(event({page: null}), place(100))).toBe(false);
    expect(isLaterLine(event({page: 300}), place(null))).toBe(false);
    expect(isLaterLine(event({page: 300}), place(100, null))).toBe(false);
    // Page 300 of 800 is page 150 of 400: later than 100.
    expect(isLaterLine(event({page: 300}), {...place(100), totalPages: 400})).toBe(true);
    expect(isLaterLine(event({page: 300}), {...place(160), totalPages: 400})).toBe(false);
  });

  it('splitTrail honours the shield', () => {
    const events = note().events;
    expect(splitTrail(events, place(100), true).hidden.map(e => e.id)).toEqual([3]);
    expect(splitTrail(events, place(100), false).hidden).toEqual([]);
  });

  it('labels pages and events', () => {
    expect(pageLabel(event({page: 11}), BOOK)).toBe('p. 12');
    expect(pageLabel(event({page: 11, book: '/x/The Great Hunt.epub'}), BOOK)).toBe('The Great Hunt, p. 12');
    expect(pageLabel(event({page: 11, book: null}), BOOK)).toBe('p. 12');
    expect(pageLabel(event({page: null}), BOOK)).toBeNull();
    expect(eventText(event({kind: 'note', text: 'hi'}))).toBe('hi');
    expect(eventText(event({kind: 'note', text: null}))).toBe('');
    expect(eventText(event({kind: 'renamed', text: 'Old'}))).toBe('Renamed from Old');
    expect(eventText(event({kind: 'renamed', text: null}))).toBe('Renamed from ');
    expect(eventText(event({kind: 'edited'}))).toBe('Summary edited');
    expect(eventText(event({kind: 'created'}))).toBe('Created');
  });

  it('names General by its localized label', () => {
    expect(glossaryLabel({id: 1, name: 'General'})).toBe('General');
    expect(glossaryLabel({id: 3, name: 'Dune'})).toBe('Dune');
  });

  it('noteSeedName drops a possessive', () => {
    expect(noteSeedName(" Rand's ")).toBe('Rand');
    expect(noteSeedName('Rand’S')).toBe('Rand');
    expect(noteSeedName('Moiraine')).toBe('Moiraine');
  });

  it('outcomeMessage maps each failure', () => {
    expect(outcomeMessage(null)).toBeNull();
    expect(outcomeMessage({ok: true, id: 1})).toBeNull();
    expect(outcomeMessage({ok: false, reason: 'empty-name'})).toBe('Enter a name.');
    expect(outcomeMessage({ok: false, reason: 'empty-line'})).toBe('Enter some text.');
    expect(outcomeMessage({ok: false, reason: 'too-long'})).toContain('Too long');
    expect(outcomeMessage({ok: false, reason: 'exists', id: 2})).toContain('already a note');
    expect(outcomeMessage({ok: false, reason: 'unavailable'})).toContain('unavailable');
    expect(outcomeMessage({ok: false, reason: 'no-db'})).toContain('unavailable');
    expect(outcomeMessage({ok: false, reason: 'not-found'})).toContain('Could not save');
  });
});

describe('seriesChoices', () => {
  it('edit: own glossary, the book series, General', () => {
    const general = note({glossary: {id: 1, name: 'General'}});
    expect(seriesChoices(ctx(), general).choices.map(c => c.key)).toEqual(['g1', 'g2']);
    const other = note({glossary: {id: 5, name: 'Dune'}});
    const plan = seriesChoices(ctx(), other);
    expect(plan.choices.map(c => c.label)).toEqual(['Dune', 'Wheel of Time', 'General (every book)']);
    expect(plan.defaultKey).toBe('g5');
    expect(plan.asking).toBe(false);
    expect(seriesChoices(ctx({bookGlossary: null}), note()).choices.map(c => c.key)).toEqual(['g2', 'g1']);
  });

  it('a book in a series offers it first; no series or unknown book offers General', () => {
    expect(seriesChoices(ctx(), null).choices.map(c => c.key)).toEqual(['g2', 'g1']);
    expect(
      seriesChoices(ctx({bookGlossary: {book: BOOK, assigned: true, series: null}}), null).choices.map(c => c.key),
    ).toEqual(['g1']);
    expect(seriesChoices(ctx({bookGlossary: null}), null).choices.map(c => c.key)).toEqual(['g1']);
  });

  it('asks once for an unasked book, preselecting by folder', () => {
    const unasked = {book: BOOK, assigned: false, series: null};
    const withSame = seriesChoices(
      ctx({
        bookGlossary: unasked,
        suggestion: {sameFolder: [{id: 2, name: 'Wheel of Time'}], newName: 'WoT', fromFolder: true},
        glossaries: [
          {id: 1, name: 'General', noteCount: 0, books: []},
          {id: 2, name: 'Wheel of Time', noteCount: 0, books: []},
          {id: 3, name: 'Dune', noteCount: 0, books: []},
        ],
      }),
      null,
    );
    expect(withSame.asking).toBe(true);
    expect(withSame.choices.map(c => c.label)).toEqual(['Wheel of Time', 'New series', 'No series', 'Dune']);
    expect(withSame.defaultKey).toBe('g2');
    expect(withSame.newName).toBe('WoT');
    const byFolder = seriesChoices(
      ctx({bookGlossary: unasked, suggestion: {sameFolder: [], newName: 'WoT', fromFolder: true}}),
      null,
    );
    expect(byFolder.defaultKey).toBe(NEW_SERIES_KEY);
    const generic = seriesChoices(
      ctx({bookGlossary: unasked, suggestion: {sameFolder: [], newName: 'Eye', fromFolder: false}}),
      null,
    );
    expect(generic.defaultKey).toBe('g1');
  });
});

describe('popup — note cards', () => {
  it('shows the series, type, nicknames, summary and a shielded trail', async () => {
    const mocks = noteActionsMock();
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    // The trail waits for the context.
    expect(text(tree)).toContain('Loading');
    await flush();
    const t = text(tree);
    expect(t).toContain('Wheel of Time');
    expect(t).toContain('Character');
    expect(t).toContain('Also: Dragon Reborn');
    expect(t).toContain('A shepherd from the Two Rivers.');
    expect(t).toContain('can channel');
    expect(t).toContain('Renamed from Rand al Thor');
    expect(t).toContain('Hunt, p. 10');
    expect(t).not.toContain('is the Dragon');
    expect(t).toContain('1 from later pages');
    // The single note's name is the header already.
    expect(t.split('Rand').length).toBeGreaterThan(1);
    // No "Add note" when a note was found.
    expect(byLabel(tree, 'Add note')).toHaveLength(0);
    await press(tree, 'Show');
    expect(text(tree)).toContain('is the Dragon');
    expect(mocks.notesContext).toHaveBeenCalledTimes(1);
  });

  it('shows every line with the shield off, and names each of several notes', async () => {
    setPopupActions(actionsWith(noteActionsMock(ctx({spoilerShield: false}))));
    const tree = renderPopup();
    const general = note({id: 8, word: 'Light', glossary: {id: 1, name: 'General'}, category: null, aliases: [], definition: '', events: []});
    act(() => showDefinition(withNotes([note({word: 'Light'}), general], 'Light')));
    await flush();
    const t = text(tree);
    expect(t).toContain('is the Dragon');
    expect(t).toContain('General');
  });

  it('jumps to a trail page, edits and deletes', async () => {
    const mocks = noteActionsMock();
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    await flush();
    await press(tree, 'Go to page 87');
    expect(mocks.jumpTo).toHaveBeenCalledWith(expect.objectContaining({id: 2, page: 86}));
    await press(tree, 'Delete');
    expect(mocks.confirmDeleteNote).toHaveBeenCalledWith('Rand');
    expect(mocks.deleteNote).toHaveBeenCalledWith(7);
    expect(relookup).toHaveBeenCalledWith('Rand');
  });

  it('a declined or failed delete leaves the note', async () => {
    const mocks = noteActionsMock();
    mocks.confirmDeleteNote.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('x'));
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    await flush();
    await press(tree, 'Delete');
    await press(tree, 'Delete');
    expect(mocks.deleteNote).not.toHaveBeenCalled();
    expect(relookup).not.toHaveBeenCalled();
    mocks.jumpTo.mockRejectedValueOnce(new Error('no'));
    await press(tree, 'Go to page 12');
  });

  it('shows notes read-only when the context says notes are unavailable or fails to load', async () => {
    const mocks = noteActionsMock(ctx({available: false}));
    setPopupActions(actionsWith(mocks));
    let tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    await flush();
    expect(byLabel(tree, 'Edit')).toHaveLength(0);
    expect(byLabel(tree, 'Edit line')).toHaveLength(0);
    act(() => tree.unmount());

    __testing__.reset();
    const failing = noteActionsMock();
    failing.notesContext.mockRejectedValue(new Error('bridge'));
    setPopupActions(actionsWith(failing));
    tree = renderPopup();
    act(() => showDefinition({queriedFor: 'x', hits: [{source: 'WordNet', entry: {word: 'x', definition: 'd', format: 'plain'}}], loading: []}));
    await press(tree, 'Add note');
    expect(text(tree)).toContain('unavailable');
    expect(byLabel(tree, 'Name')).toHaveLength(0);
    // The notice stays under the results once the form is dismissed.
    await press(tree, 'Cancel');
    expect(byLabel(tree, 'Add note')).toHaveLength(0);
    expect(text(tree)).toContain('unavailable');
  });

  it('a stale context load after a new lookup is dropped', async () => {
    let resolve!: (c: NotesContext) => void;
    const mocks = noteActionsMock(new Promise<NotesContext>(r => (resolve = r)));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    act(() => showDefinition({queriedFor: 'other', hits: [], loading: []}));
    await act(async () => resolve(ctx()));
    expect(text(tree)).toContain('No definition found');
  });
});

describe('popup — adding a note', () => {
  it('offers "Add note" under dictionary results and on a miss, never the old form', async () => {
    setPopupActions(actionsWith(noteActionsMock()));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Light', hits: [{source: 'WordNet', entry: {word: 'light', definition: 'd', format: 'plain'}}], loading: []}));
    expect(byLabel(tree, 'Add note')).toHaveLength(1);
    act(() => showDefinition({queriedFor: 'Light', hits: [], loading: ['WordNet']}));
    expect(byLabel(tree, 'Add note')).toHaveLength(0);
    act(() => showDefinition({queriedFor: 'Moiraine', hits: [], loading: []}));
    expect(byLabel(tree, 'Add note')).toHaveLength(1);
    expect(byLabel(tree, 'Add definition')).toHaveLength(0);
  });

  it('saves a new note into the book series with nicknames and a type, then looks it up', async () => {
    const mocks = noteActionsMock();
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: "Moiraine's", hits: [], loading: []}));
    await press(tree, 'Add note');
    expect(byLabel(tree, 'Name')[0].props.value).toBe('Moiraine');
    type(tree, 'Nicknames', 'Moiraine Sedai, the Aes Sedai');
    type(tree, 'Summary', 'An Aes Sedai of the Blue Ajah.');
    await press(tree, 'Place');
    await press(tree, 'Character');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith({
      id: null,
      word: 'Moiraine',
      definition: 'An Aes Sedai of the Blue Ajah.',
      aliases: 'Moiraine Sedai, the Aes Sedai',
      category: 'character',
      target: {kind: 'glossary', id: 2},
      assignBook: false,
      term: "Moiraine's",
    });
    expect(relookup).toHaveBeenCalledWith('Moiraine');
    // The context reloads after a save (the book may now have a series).
    expect(mocks.notesContext).toHaveBeenCalledTimes(1);
  });

  it('can save into General instead, or with no type', async () => {
    const mocks = noteActionsMock();
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'tea', hits: [], loading: []}));
    await press(tree, 'Add note');
    await press(tree, 'Item');
    await press(tree, 'None');
    await press(tree, 'General (every book)');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({target: {kind: 'glossary', id: 1}, category: null}),
    );
  });

  it('with only General to choose, there is no "Save in" row', async () => {
    const mocks = noteActionsMock(ctx({bookGlossary: null}));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'tea', hits: [], loading: []}));
    await press(tree, 'Add note');
    expect(text(tree)).not.toContain('Save in');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(expect.objectContaining({target: {kind: 'glossary', id: 1}}));
  });

  it('asks which series an unasked book is in, with a new series by default', async () => {
    const mocks = noteActionsMock(
      ctx({
        bookGlossary: {book: BOOK, assigned: false, series: null},
        suggestion: {sameFolder: [], newName: 'WoT', fromFolder: true},
      }),
    );
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Rand', hits: [], loading: []}));
    await press(tree, 'Add note');
    expect(text(tree)).toContain('Which series is this book in?');
    expect(byLabel(tree, 'Series name')[0].props.value).toBe('WoT');
    type(tree, 'Series name', 'The Wheel of Time');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({target: {kind: 'new-series', name: 'The Wheel of Time'}, assignBook: true}),
    );
  });

  it('"No series" hides the name field and saves to General', async () => {
    const mocks = noteActionsMock(
      ctx({
        bookGlossary: {book: BOOK, assigned: false, series: null},
        suggestion: {sameFolder: [], newName: 'WoT', fromFolder: true},
      }),
    );
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Rand', hits: [], loading: []}));
    await press(tree, 'Add note');
    await press(tree, 'No series');
    expect(byLabel(tree, 'Series name')).toHaveLength(0);
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({target: {kind: 'glossary', id: 1}, assignBook: true}),
    );
  });

  it('checks names before saving and shows failures inline', async () => {
    const mocks = noteActionsMock(
      ctx({
        bookGlossary: {book: BOOK, assigned: false, series: null},
        suggestion: {sameFolder: [], newName: 'WoT', fromFolder: true},
      }),
    );
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: '  ', hits: [], loading: []}));
    await press(tree, 'Add note');
    await press(tree, 'Save');
    expect(text(tree)).toContain('Enter a name.');
    type(tree, 'Name', 'Rand');
    type(tree, 'Series name', ' ');
    await press(tree, 'Save');
    expect(mocks.saveNote).not.toHaveBeenCalled();
    type(tree, 'Series name', 'WoT');
    mocks.saveNote.mockResolvedValueOnce({ok: false, reason: 'exists', id: 3});
    await press(tree, 'Save');
    expect(text(tree)).toContain('already a note');
    mocks.saveNote.mockRejectedValueOnce(new Error('disk'));
    await press(tree, 'Save');
    expect(text(tree)).toContain('Could not save');
    mocks.saveNote.mockResolvedValueOnce({ok: true, id: 3});
    await press(tree, 'Save');
    expect(relookup).toHaveBeenCalledWith('Rand');
  });

  it('ignores a second tap while saving, and Cancel returns to the result', async () => {
    let finish!: (v: unknown) => void;
    const mocks = noteActionsMock();
    mocks.saveNote.mockImplementation(() => new Promise(r => (finish = r)));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Rand', hits: [], loading: []}));
    await press(tree, 'Add note');
    await press(tree, 'Save');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledTimes(1);
    await act(async () => finish({ok: false, reason: 'too-long'}));
    expect(text(tree)).toContain('Too long');
    await press(tree, 'Cancel');
    expect(byLabel(tree, 'Add note')).toHaveLength(1);
  });

  it('waits for the context before showing the form', async () => {
    let resolve!: (c: NotesContext) => void;
    const mocks = noteActionsMock(new Promise<NotesContext>(r => (resolve = r)));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Rand', hits: [], loading: []}));
    await press(tree, 'Add note');
    expect(byLabel(tree, 'Name')).toHaveLength(0);
    expect(text(tree)).toContain('Loading');
    await act(async () => resolve(ctx()));
    expect(byLabel(tree, 'Name')).toHaveLength(1);
  });

  it('the thesaurus tab still works while a form is open', async () => {
    setPopupActions(actionsWith(noteActionsMock()));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Light', hits: [{source: 'WordNet', entry: {word: 'light', definition: 'd', format: 'plain'}}], loading: []}));
    await press(tree, 'Add note');
    await press(tree, 'Thesaurus');
    expect(byLabel(tree, 'Name')).toHaveLength(0);
    await press(tree, 'Definition');
    expect(byLabel(tree, 'Name')).toHaveLength(1);
  });
});

describe('popup — editing a note and its lines', () => {
  it('edits: the form is filled from the note, and saving renames', async () => {
    const mocks = noteActionsMock();
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    await flush();
    await press(tree, 'Edit');
    expect(byLabel(tree, 'Name')[0].props.value).toBe('Rand');
    expect(byLabel(tree, 'Nicknames')[0].props.value).toBe('Dragon Reborn');
    expect(byLabel(tree, 'Summary')[0].props.value).toBe('A shepherd from the Two Rivers.');
    type(tree, 'Name', "Rand al'Thor");
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({id: 7, word: "Rand al'Thor", target: {kind: 'glossary', id: 2}, assignBook: false}),
    );
    expect(relookup).toHaveBeenCalledWith("Rand al'Thor");
  });

  it('adds a line stamped with the current page', async () => {
    const mocks = noteActionsMock();
    const relookup = jest.fn(async () => undefined);
    setPopupActions(actionsWith(mocks, relookup));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()], "Rand's")));
    await flush();
    await press(tree, 'Add line');
    expect(text(tree)).toContain('Add line · p. 101');
    await press(tree, 'Save');
    expect(text(tree)).toContain('Enter some text.');
    type(tree, 'Line', 'fought at Falme');
    await press(tree, 'Save');
    expect(mocks.addNoteLine).toHaveBeenCalledWith(7, 'fought at Falme', "Rand's");
    expect(relookup).toHaveBeenCalledWith("Rand's");
  });

  it('corrects or removes a line, showing failures inline', async () => {
    const mocks = noteActionsMock(ctx({place: place(null)}));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note()])));
    await flush();
    await press(tree, 'Edit line');
    expect(byLabel(tree, 'Line')[0].props.value).toBe('can channel');
    expect(text(tree)).toContain('Edit line · p. 87');
    expect(text(tree)).toContain('Leave empty to remove the line.');
    mocks.editNoteLine.mockResolvedValueOnce({ok: false, reason: 'too-long'});
    await press(tree, 'Save');
    expect(text(tree)).toContain('Too long');
    mocks.editNoteLine.mockRejectedValueOnce(new Error('disk'));
    await press(tree, 'Save');
    expect(text(tree)).toContain('Could not save');
    type(tree, 'Line', '');
    await press(tree, 'Save');
    expect(mocks.editNoteLine).toHaveBeenLastCalledWith(2, '');
  });

  it('a new line with no known page has a plain title; Cancel and double taps are safe', async () => {
    let finish!: (v: unknown) => void;
    const mocks = noteActionsMock(ctx({place: place(null)}));
    mocks.addNoteLine.mockImplementation(() => new Promise(r => (finish = r)));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition(withNotes([note({events: []})])));
    await flush();
    await press(tree, 'Add line');
    expect(text(tree)).toContain('Add line');
    expect(text(tree)).not.toContain('Add line ·');
    type(tree, 'Line', 'x');
    await press(tree, 'Save');
    await press(tree, 'Save');
    expect(mocks.addNoteLine).toHaveBeenCalledTimes(1);
    await act(async () => finish({ok: true, id: 7}));
    act(() => showDefinition(withNotes([note()])));
    await flush();
    await press(tree, 'Add line');
    await press(tree, 'Cancel');
    expect(byLabel(tree, 'Add line')).toHaveLength(1);
  });
});

describe('popup — without notes actions', () => {
  it('keeps the plain add-definition form', () => {
    setPopupActions(actionsWith(undefined));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'photon', hits: [], loading: []}));
    expect(byLabel(tree, 'Add definition')).toHaveLength(1);
    expect(byLabel(tree, 'Add note')).toHaveLength(0);
  });
});

describe('settings — spoiler shield', () => {
  it('shows the toggle when notes are available and saves a flip', async () => {
    const mocks = noteActionsMock(ctx({spoilerShield: true}));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showSettings());
    await flush();
    const toggle = byLabel(tree, 'Hide lines from later pages')[0];
    expect(toggle.props.accessibilityState).toEqual({checked: true});
    await press(tree, 'Hide lines from later pages');
    expect(mocks.setSpoilerShield).toHaveBeenCalledWith(false);
    expect(byLabel(tree, 'Hide lines from later pages')[0].props.accessibilityState).toEqual({checked: false});
    mocks.setSpoilerShield.mockRejectedValueOnce(new Error('disk'));
    await press(tree, 'Hide lines from later pages');
    expect(byLabel(tree, 'Hide lines from later pages')[0].props.accessibilityState).toEqual({checked: true});
  });

  it('hides the section when notes are unavailable or the context fails', async () => {
    const mocks = noteActionsMock(ctx({available: false}));
    setPopupActions(actionsWith(mocks));
    let tree = renderPopup();
    act(() => showSettings());
    await flush();
    expect(byLabel(tree, 'Hide lines from later pages')).toHaveLength(0);
    act(() => tree.unmount());
    __testing__.reset();
    const failing = noteActionsMock();
    failing.notesContext.mockRejectedValue(new Error('x'));
    setPopupActions(actionsWith(failing));
    tree = renderPopup();
    act(() => showSettings());
    await flush();
    expect(byLabel(tree, 'Hide lines from later pages')).toHaveLength(0);
  });

  it('a context that resolves after the panel closed is ignored', async () => {
    let resolve!: (c: NotesContext) => void;
    const mocks = noteActionsMock(new Promise<NotesContext>(r => (resolve = r)));
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showSettings());
    act(() => showDefinition({queriedFor: 'x', hits: [], loading: []}));
    await act(async () => resolve(ctx()));
    expect(byLabel(tree, 'Hide lines from later pages')).toHaveLength(0);
  });
});
