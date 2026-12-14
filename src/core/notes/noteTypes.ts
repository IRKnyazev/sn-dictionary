// The reader's list of note types (app setting `noteTypes`): which types
// the note form and the glossary offer, in what order, and under what
// names. Every fiction needs different ones ("Spell", "Ship", "Planet",
// "Family"), so the list can be renamed, reordered, added to and
// trimmed in Settings → Notes.
//
// A type is a key with an optional label. Built-in keys (types.ts) show
// their translated name unless renamed; an added type has a key like
// "t3" and the name it was given. Removing a type hides it rather than
// deleting it: notes of that type keep it and still show its name, and
// Settings can show it again. Stored as JSON; a damaged or missing value
// reads as the defaults.

import {isBuiltInCategory, isNoteCategory, type NoteCategory} from './types';

export type NoteType = {
  key: NoteCategory;
  // The reader's name for it; absent for a built-in type shown under its
  // translated name.
  label?: string;
  hidden?: boolean;
};

export const NOTE_TYPES_KEY = 'noteTypes';
export const MAX_TYPE_LABEL = 40;
export const MAX_NOTE_TYPES = 40;

export const DEFAULT_NOTE_TYPES: readonly NoteType[] = [
  {key: 'character'},
  {key: 'place'},
  {key: 'group'},
  {key: 'item'},
  {key: 'event'},
  {key: 'theme'},
  {key: 'term'},
  {key: 'magic', hidden: true},
];

const cleanLabel = (label: unknown): string | undefined => {
  if (typeof label !== 'string') {
    return undefined;
  }
  const trimmed = label.replace(/\s+/g, ' ').trim().slice(0, MAX_TYPE_LABEL);
  return trimmed === '' ? undefined : trimmed;
};

// The stored list, or the defaults. Rows with a bad key, a repeated key
// or (for an added type) no name are dropped.
export const parseNoteTypes = (raw: string | null): NoteType[] => {
  if (raw === null) {
    return DEFAULT_NOTE_TYPES.map(type => ({...type}));
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_NOTE_TYPES.map(type => ({...type}));
  }
  if (!Array.isArray(value)) {
    return DEFAULT_NOTE_TYPES.map(type => ({...type}));
  }
  const seen = new Set<string>();
  const out: NoteType[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const row = item as Record<string, unknown>;
    if (!isNoteCategory(row.key) || seen.has(row.key)) {
      continue;
    }
    const label = cleanLabel(row.label);
    if (label === undefined && !isBuiltInCategory(row.key)) {
      continue;
    }
    seen.add(row.key);
    out.push({
      key: row.key,
      ...(label !== undefined && {label}),
      ...(row.hidden === true && {hidden: true}),
    });
    if (out.length === MAX_NOTE_TYPES) {
      break;
    }
  }
  return out;
};

export const serializeNoteTypes = (types: readonly NoteType[]): string =>
  JSON.stringify(
    types.map(({key, label, hidden}) => ({
      key,
      ...(label !== undefined && {label}),
      ...(hidden === true && {hidden: true}),
    })),
  );

// The types to offer, in order.
export const shownTypes = (types: readonly NoteType[]): NoteType[] =>
  types.filter(type => type.hidden !== true);

// A key for a new type: "t" and the next free number.
export const newTypeKey = (types: readonly NoteType[]): NoteCategory => {
  let n = 1;
  const keys = new Set(types.map(type => type.key));
  while (keys.has(`t${n}`)) {
    n++;
  }
  return `t${n}`;
};

// The name to show for a key: the reader's, else the translated built-in
// name (`builtIn`), else the key itself (a type no longer in the list).
export const typeLabel = (
  key: NoteCategory,
  types: readonly NoteType[],
  builtIn: (key: NoteCategory) => string,
): string => {
  const label = types.find(type => type.key === key)?.label;
  if (label !== undefined) {
    return label;
  }
  return isBuiltInCategory(key) ? builtIn(key) : key;
};

// List edits, each returning a new list (null when nothing changes).

export const addType = (
  types: readonly NoteType[],
  label: string,
): NoteType[] | null => {
  const clean = cleanLabel(label);
  if (clean === undefined || types.length >= MAX_NOTE_TYPES) {
    return null;
  }
  return [...types, {key: newTypeKey(types), label: clean}];
};

export const renameType = (
  types: readonly NoteType[],
  key: NoteCategory,
  label: string,
): NoteType[] | null => {
  const clean = cleanLabel(label);
  const index = types.findIndex(type => type.key === key);
  if (index < 0 || (clean === undefined && !isBuiltInCategory(key))) {
    return null;
  }
  const next = types.slice();
  const rest: NoteType = {...next[index]};
  delete rest.label;
  // An empty name puts a built-in type back to its translated name.
  next[index] = clean === undefined ? rest : {...rest, label: clean};
  return next;
};

export const setTypeHidden = (
  types: readonly NoteType[],
  key: NoteCategory,
  hidden: boolean,
): NoteType[] | null => {
  const index = types.findIndex(type => type.key === key);
  if (index < 0) {
    return null;
  }
  const next = types.slice();
  const rest: NoteType = {...next[index]};
  delete rest.hidden;
  next[index] = hidden ? {...rest, hidden: true} : rest;
  return next;
};

// Swap a shown type with its shown neighbour (hidden ones keep their
// place).
export const moveType = (
  types: readonly NoteType[],
  key: NoteCategory,
  delta: -1 | 1,
): NoteType[] | null => {
  const shown = types.map((type, index) => ({type, index})).filter(e => e.type.hidden !== true);
  const at = shown.findIndex(e => e.type.key === key);
  const to = at + delta;
  if (at < 0 || to < 0 || to >= shown.length) {
    return null;
  }
  const next = types.slice();
  [next[shown[at].index], next[shown[to].index]] = [next[shown[to].index], next[shown[at].index]];
  return next;
};
