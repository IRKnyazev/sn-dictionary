// The reader's list of note types (noteTypes.ts): parsing, labels and
// the list edits Settings makes.

import {
  DEFAULT_NOTE_TYPES,
  MAX_NOTE_TYPES,
  MAX_TYPE_LABEL,
  addType,
  moveType,
  newTypeKey,
  parseNoteTypes,
  renameType,
  serializeNoteTypes,
  setTypeHidden,
  shownTypes,
  typeLabel,
  type NoteType,
} from '../src/core/notes/noteTypes';
import {NOTE_CATEGORIES, isBuiltInCategory, isNoteCategory} from '../src/core/notes/types';

const builtIn = (key: string): string => `[${key}]`;
const keys = (types: readonly NoteType[] | null): string[] | undefined => types?.map(type => type.key);

describe('type keys', () => {
  it('any short lower-case key is a type; built-ins are the fixed ones', () => {
    expect(isNoteCategory('character')).toBe(true);
    expect(isNoteCategory('t12')).toBe(true);
    expect(isNoteCategory('a'.repeat(32))).toBe(true);
    expect(isNoteCategory('a'.repeat(33))).toBe(false);
    expect(isNoteCategory('Villain')).toBe(false);
    expect(isNoteCategory('9lives')).toBe(false);
    expect(isNoteCategory('no pe')).toBe(false);
    expect(isNoteCategory('')).toBe(false);
    expect(isNoteCategory(null)).toBe(false);
    expect(isNoteCategory(3)).toBe(false);
    expect(isBuiltInCategory('magic')).toBe(true);
    expect(isBuiltInCategory('t1')).toBe(false);
    expect(NOTE_CATEGORIES).toContain('event');
    expect(NOTE_CATEGORIES).toContain('theme');
  });
});

describe('parseNoteTypes', () => {
  it('reads the defaults when unset, damaged or not a list', () => {
    expect(parseNoteTypes(null)).toEqual(DEFAULT_NOTE_TYPES);
    expect(parseNoteTypes('{oops')).toEqual(DEFAULT_NOTE_TYPES);
    expect(parseNoteTypes('{"key":"place"}')).toEqual(DEFAULT_NOTE_TYPES);
    // A copy, so edits never touch the defaults.
    expect(parseNoteTypes(null)).not.toBe(DEFAULT_NOTE_TYPES);
    expect(DEFAULT_NOTE_TYPES.find(type => type.key === 'magic')?.hidden).toBe(true);
  });

  it('keeps good rows and drops bad keys, repeats and nameless added types', () => {
    const raw = JSON.stringify([
      {key: 'place', label: '  Realm  ', hidden: false},
      {key: 'place', label: 'again'},
      {key: 'Bad key', label: 'x'},
      'not a row',
      null,
      {key: 't1', label: 'Ship'},
      {key: 't2'},
      {key: 't3', label: '   '},
      {key: 'character', hidden: true, label: 7},
    ]);
    expect(parseNoteTypes(raw)).toEqual([
      {key: 'place', label: 'Realm'},
      {key: 't1', label: 'Ship'},
      {key: 'character', hidden: true},
    ]);
  });

  it('trims long names and stops at the most types', () => {
    const long = parseNoteTypes(JSON.stringify([{key: 't1', label: 'x'.repeat(100)}]));
    expect(long[0].label).toHaveLength(MAX_TYPE_LABEL);
    const many = Array.from({length: MAX_NOTE_TYPES + 5}, (_, i) => ({key: `t${i + 1}`, label: `T${i + 1}`}));
    expect(parseNoteTypes(JSON.stringify(many))).toHaveLength(MAX_NOTE_TYPES);
  });

  it('round-trips through serializeNoteTypes', () => {
    const types: NoteType[] = [{key: 'place', label: 'Realm', hidden: true}, {key: 't1', label: 'Ship'}, {key: 'term'}];
    expect(serializeNoteTypes(types)).toBe(
      '[{"key":"place","label":"Realm","hidden":true},{"key":"t1","label":"Ship"},{"key":"term"}]',
    );
    expect(parseNoteTypes(serializeNoteTypes(types))).toEqual(types);
    expect(serializeNoteTypes([{key: 'item', hidden: false}])).toBe('[{"key":"item"}]');
  });
});

describe('labels and keys', () => {
  const types: NoteType[] = [{key: 'place', label: 'Realm'}, {key: 'character'}, {key: 't1', label: 'Ship'}];

  it('uses the reader name, the built-in name, then the key', () => {
    expect(typeLabel('place', types, builtIn)).toBe('Realm');
    expect(typeLabel('character', types, builtIn)).toBe('[character]');
    expect(typeLabel('magic', types, builtIn)).toBe('[magic]');
    expect(typeLabel('t1', types, builtIn)).toBe('Ship');
    expect(typeLabel('t9', types, builtIn)).toBe('t9');
  });

  it('newTypeKey takes the next free number', () => {
    expect(newTypeKey([])).toBe('t1');
    expect(newTypeKey(types)).toBe('t2');
    expect(newTypeKey([{key: 't2', label: 'x'}])).toBe('t1');
  });

  it('shownTypes leaves hidden ones out', () => {
    expect(keys(shownTypes(DEFAULT_NOTE_TYPES))).toEqual(['character', 'place', 'group', 'item', 'event', 'theme', 'term']);
  });
});

describe('list edits', () => {
  const base: NoteType[] = [
    {key: 'character'},
    {key: 'place', label: 'Realm'},
    {key: 'magic', hidden: true},
    {key: 't1', label: 'Ship'},
  ];

  it('addType appends a named type, and refuses an empty name or a full list', () => {
    expect(addType(base, '  Planet ')).toEqual([...base, {key: 't2', label: 'Planet'}]);
    expect(addType(base, '   ')).toBeNull();
    const full = Array.from({length: MAX_NOTE_TYPES}, (_, i) => ({key: `t${i + 1}`, label: 'x'}));
    expect(addType(full, 'One more')).toBeNull();
  });

  it('renameType names a type; an empty name resets a built-in only', () => {
    expect(renameType(base, 'character', 'Person')?.[0]).toEqual({key: 'character', label: 'Person'});
    expect(renameType(base, 'place', '')?.[1]).toEqual({key: 'place'});
    expect(renameType(base, 't1', 'Vessel')?.[3]).toEqual({key: 't1', label: 'Vessel'});
    expect(renameType(base, 't1', ' ')).toBeNull();
    expect(renameType(base, 'group', 'Faction')).toBeNull();
    expect(renameType(base, 'magic', 'Spell')?.[2]).toEqual({key: 'magic', label: 'Spell', hidden: true});
  });

  it('setTypeHidden hides and shows a type', () => {
    expect(setTypeHidden(base, 'place', true)?.[1]).toEqual({key: 'place', label: 'Realm', hidden: true});
    expect(setTypeHidden(base, 'magic', false)?.[2]).toEqual({key: 'magic'});
    expect(setTypeHidden(base, 'group', true)).toBeNull();
  });

  it('moveType swaps shown neighbours, stepping over hidden ones', () => {
    expect(keys(moveType(base, 't1', -1))).toEqual(['character', 't1', 'magic', 'place']);
    expect(keys(moveType(base, 'character', 1))).toEqual(['place', 'character', 'magic', 't1']);
    expect(moveType(base, 'character', -1)).toBeNull();
    expect(moveType(base, 't1', 1)).toBeNull();
    expect(moveType(base, 'magic', 1)).toBeNull();
    expect(moveType(base, 'group', 1)).toBeNull();
  });

  it('never changes the list it was given', () => {
    const copy = JSON.parse(JSON.stringify(base));
    addType(base, 'x');
    renameType(base, 'place', '');
    setTypeHidden(base, 'place', true);
    moveType(base, 't1', -1);
    expect(base).toEqual(copy);
  });
});
