// The reader's note types in the popup: Settings → Notes → Note types
// (rename, reorder, hide, show, add, reset), the shared store, and the
// note form and card showing the reader's names.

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
import {
  setPopupActions,
  showDefinition,
  showSettings,
  type PopupActions,
  __testing__,
} from '../src/ui/popupController';
import type {Note} from '../src/core/notes/types';
import type {NoteActions, NoteDraft, NotesContext} from '../src/core/notes/noteActions';
import {DEFAULT_NOTE_TYPES, type NoteType} from '../src/core/notes/noteTypes';
import {
  __resetNoteTypesForTests,
  labelOfType,
  refreshNoteTypes,
  saveNoteTypes,
} from '../src/ui/notes/noteTypesStore';
import {resetTypes} from '../src/ui/notes/NoteTypesSection';

const BOOK = '/Document/Expanse/Leviathan.epub';

const ctx = (over: Partial<NotesContext> = {}): NotesContext => ({
  available: true,
  place: {book: BOOK, page: 100, totalPages: 600, anchor: null},
  bookGlossary: {book: BOOK, assigned: true, series: {id: 2, name: 'The Expanse'}},
  suggestion: null,
  glossaries: [
    {id: 1, name: 'General', noteCount: 0, books: []},
    {id: 2, name: 'The Expanse', noteCount: 1, books: [BOOK]},
  ],
  spoilerShield: true,
  ...over,
});

const note = (over: Partial<Note> = {}): Note => ({
  id: 7,
  word: 'Rocinante',
  definition: 'A Martian corvette.',
  category: 't1',
  glossary: {id: 2, name: 'The Expanse'},
  aliases: [],
  createdAt: '2026-01-01',
  updatedAt: null,
  events: [],
  ...over,
});

type Mocks = {[K in keyof NoteActions]-?: jest.Mock};

const mocksWith = (stored: NoteType[] = DEFAULT_NOTE_TYPES.map(type => ({...type}))): Mocks => {
  let saved = stored;
  return {
    notesContext: jest.fn(async () => ctx()),
    saveNote: jest.fn(async (d: NoteDraft) => ({ok: true, id: 9, word: d.word.trim()})),
    addNoteLine: jest.fn(),
    editNoteLine: jest.fn(),
    confirmDeleteNote: jest.fn(),
    deleteNote: jest.fn(),
    setSpoilerShield: jest.fn(async () => undefined),
    noteTypes: jest.fn(async () => saved),
    setNoteTypes: jest.fn(async (types: NoteType[]) => {
      saved = types;
    }),
    jumpTo: jest.fn(),
    glossary: jest.fn(),
    noteResult: jest.fn(async () => null),
    renameSeries: jest.fn(),
    deleteSeries: jest.fn(),
    setBookSeries: jest.fn(),
    exportGlossary: jest.fn(),
  };
};

const actionsWith = (notes: Partial<Mocks>): PopupActions => ({
  lookupThesaurus: async () => ({lang: 'en', omw: {synonyms: [], antonyms: []}}),
  addUserEntry: async () => undefined,
  relookup: jest.fn(async () => undefined),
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

const press = async (tree: ReactTestRenderer, label: string): Promise<void> => {
  await act(async () => {
    byLabel(tree, label)[0].props.onPress();
  });
  await flush();
};

const type = (tree: ReactTestRenderer, label: string, text: string): void => {
  act(() => byLabel(tree, label)[0].props.onChangeText(text));
};

const submit = async (tree: ReactTestRenderer, label: string): Promise<void> => {
  await act(async () => {
    byLabel(tree, label)[0].props.onSubmitEditing();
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

// The shown rows, in order, read from their Rename buttons.
const rows = (tree: ReactTestRenderer): string[] =>
  tree.root
    .findAll(n => typeof n.type === 'string' && /^Rename: /.test(String(n.props.accessibilityLabel)))
    .map(n => String(n.props.accessibilityLabel).slice('Rename: '.length));

const lastSaved = (mocks: Mocks): NoteType[] => mocks.setNoteTypes.mock.calls.at(-1)?.[0];

const openSettings = async (mocks: Partial<Mocks>): Promise<ReactTestRenderer> => {
  setPopupActions(actionsWith(mocks));
  const tree = renderPopup();
  act(() => showSettings());
  await flush();
  return tree;
};

beforeEach(() => {
  __testing__.reset();
  __resetNoteTypesForTests();
});

describe('settings — note types', () => {
  it('lists the shown types with the hidden ones as chips', async () => {
    const tree = await openSettings(mocksWith());
    expect(text(tree)).toContain('Note types');
    expect(rows(tree)).toEqual(['Character', 'Place', 'Group', 'Item', 'Event', 'Theme', 'Term']);
    expect(byLabel(tree, '+ Magic')).toHaveLength(1);
    // No "up" on the first row, no "down" on the last.
    expect(byLabel(tree, 'Move up: Character')).toHaveLength(0);
    expect(byLabel(tree, 'Move down: Term')).toHaveLength(0);
  });

  it('renames a type, and an empty name puts a built-in name back', async () => {
    const mocks = mocksWith();
    const tree = await openSettings(mocks);
    await press(tree, 'Rename: Place');
    expect(byLabel(tree, 'Rename: Place')[0].props.value).toBe('Place');
    type(tree, 'Rename: Place', 'Planet');
    await press(tree, 'Save: Place');
    expect(rows(tree)).toContain('Planet');
    expect(lastSaved(mocks)[1]).toEqual({key: 'place', label: 'Planet'});
    await press(tree, 'Rename: Planet');
    type(tree, 'Rename: Planet', '');
    await submit(tree, 'Rename: Planet');
    expect(rows(tree)).toContain('Place');
    expect(lastSaved(mocks)[1]).toEqual({key: 'place'});
  });

  it('moves, hides, shows and adds types', async () => {
    const mocks = mocksWith();
    const tree = await openSettings(mocks);
    await press(tree, 'Move down: Character');
    expect(rows(tree).slice(0, 2)).toEqual(['Place', 'Character']);
    await press(tree, 'Move up: Character');
    expect(rows(tree).slice(0, 2)).toEqual(['Character', 'Place']);
    await press(tree, 'Hide: Theme');
    expect(rows(tree)).not.toContain('Theme');
    expect(byLabel(tree, '+ Theme')).toHaveLength(1);
    await press(tree, '+ Magic');
    expect(rows(tree)).toContain('Magic');
    type(tree, 'New type', '  Ship ');
    await press(tree, 'Add');
    expect(rows(tree).at(-1)).toBe('Ship');
    expect(byLabel(tree, 'New type')[0].props.value).toBe('');
    expect(lastSaved(mocks).at(-1)).toEqual({key: 't1', label: 'Ship'});
    // An empty name adds nothing and keeps the field.
    const calls = mocks.setNoteTypes.mock.calls.length;
    type(tree, 'New type', '   ');
    await submit(tree, 'New type');
    expect(mocks.setNoteTypes.mock.calls.length).toBe(calls);
    // An added type cannot lose its name: the old one stays.
    await press(tree, 'Rename: Ship');
    type(tree, 'Rename: Ship', ' ');
    await press(tree, 'Save: Ship');
    expect(rows(tree).at(-1)).toBe('Ship');
    expect(mocks.setNoteTypes.mock.calls.length).toBe(calls);
  });

  it('"Default types" restores the list and keeps added types hidden', async () => {
    const mocks = mocksWith([{key: 'place', label: 'Planet'}, {key: 't1', label: 'Ship'}]);
    const tree = await openSettings(mocks);
    expect(rows(tree)).toEqual(['Planet', 'Ship']);
    await press(tree, 'Default types');
    expect(rows(tree)).toEqual(['Character', 'Place', 'Group', 'Item', 'Event', 'Theme', 'Term']);
    expect(byLabel(tree, '+ Ship')).toHaveLength(1);
    expect(resetTypes([{key: 't2', label: 'Spell'}]).at(-1)).toEqual({key: 't2', label: 'Spell', hidden: true});
  });

  it('says so when a change cannot be stored, and clears that on the next change', async () => {
    const mocks = mocksWith();
    mocks.setNoteTypes.mockRejectedValueOnce(new Error('disk'));
    const tree = await openSettings(mocks);
    await press(tree, 'Hide: Term');
    expect(text(tree)).toContain("Couldn't save settings");
    await press(tree, '+ Term');
    expect(text(tree)).not.toContain("Couldn't save settings");
  });

  it('is not shown when notes are unavailable', async () => {
    const mocks = mocksWith();
    mocks.notesContext.mockResolvedValue(ctx({available: false}));
    const tree = await openSettings(mocks);
    expect(text(tree)).not.toContain('Note types');
  });
});

describe('note types store', () => {
  it('keeps the defaults when the actions cannot read the list', async () => {
    setPopupActions(actionsWith({}));
    await refreshNoteTypes();
    const failing = mocksWith();
    failing.noteTypes.mockRejectedValue(new Error('x'));
    setPopupActions(actionsWith(failing));
    await refreshNoteTypes();
    expect(labelOfType('place', DEFAULT_NOTE_TYPES)).toBe('Place');
    // Saving without a store still shows the list.
    await expect(saveNoteTypes([{key: 'place', label: 'Realm'}])).resolves.toBeUndefined();
  });

  it('names a type not in the list by its key', () => {
    expect(labelOfType('t7', DEFAULT_NOTE_TYPES)).toBe('t7');
  });
});

describe('note form and card — the reader types', () => {
  const shipTypes: NoteType[] = [
    {key: 'character', label: 'Crew'},
    {key: 'place'},
    {key: 't1', label: 'Ship'},
    {key: 't2', label: 'Faction', hidden: true},
  ];

  it('offers the reader names and saves the chosen key', async () => {
    const mocks = mocksWith(shipTypes);
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    act(() => showDefinition({queriedFor: 'Tachi', hits: [], loading: []}));
    await press(tree, 'Add note');
    expect(byLabel(tree, 'Crew')).toHaveLength(1);
    expect(byLabel(tree, 'Faction')).toHaveLength(0);
    expect(byLabel(tree, 'Group')).toHaveLength(0);
    await press(tree, 'Ship');
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(expect.objectContaining({category: 't1'}));
  });

  it('shows the note type on the card and keeps a hidden type when editing', async () => {
    const mocks = mocksWith(shipTypes);
    setPopupActions(actionsWith(mocks));
    const tree = renderPopup();
    const faction = note({word: 'OPA', category: 't2'});
    act(() =>
      showDefinition({
        queriedFor: 'OPA',
        hits: [{source: 'User', entry: {word: 'OPA', definition: faction.definition, format: 'plain', notes: [faction]}}],
        loading: [],
      }),
    );
    await flush();
    expect(text(tree)).toContain('Faction');
    await press(tree, 'Edit');
    expect(byLabel(tree, 'Faction')[0].props.accessibilityState).toEqual({selected: true});
    await press(tree, 'Save');
    expect(mocks.saveNote).toHaveBeenCalledWith(expect.objectContaining({category: 't2'}));
  });
});
