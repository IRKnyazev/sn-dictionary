// Which dictionaries a lookup uses, and which word-form rules reach each.
//
// Word forms (app setting `dictForms`): each dictionary is set to English,
// Portuguese or no word-form guesses. A miss in an English book then
// retries "wolves" as "wolf" only in English dictionaries, and a miss in
// a Portuguese book retries "canções" as "canção" only in Portuguese
// ones; a dictionary set to Off only ever sees the selection and its
// clean-up spellings. The setting holds only the choices that differ from
// the default: the bundled WordNet and the saved words are English, an
// imported dictionary follows its meta.json language ("en", "pt"), and
// any other language is Off.
//
// Folder lists (app setting `folderDicts`): a folder of books can have its
// own enabled set and order, so Portuguese books look in the Portuguese
// dictionary first and leave WordNet out. Books in a folder without a
// list use the main list. The folder is the book's path up to its last
// "/".
//
// Both settings are JSON in app_settings, parsed defensively: a damaged
// value reads as "nothing set", never as an error.

import type {DictPref} from './sqlite/settings';

export type WordForms = 'en' | 'pt' | 'off';

export const WORD_FORMS: readonly WordForms[] = ['en', 'pt', 'off'];
export const DICT_FORMS_KEY = 'dictForms';
export const FOLDER_DICTS_KEY = 'folderDicts';

const isWordForms = (value: unknown): value is WordForms =>
  typeof value === 'string' && (WORD_FORMS as readonly string[]).includes(value);

// The default for a dictionary: built-in sources (WordNet, saved words)
// are English; an imported one follows its language code.
export const defaultWordForms = (lang: string, builtIn: boolean): WordForms => {
  if (builtIn) {
    return 'en';
  }
  const code = lang.toLowerCase();
  if (code === 'en') {
    return 'en';
  }
  if (code === 'pt') {
    return 'pt';
  }
  return 'off';
};

// The next choice on the Settings chip: English -> Portuguese -> Off.
export const nextWordForms = (forms: WordForms): WordForms =>
  WORD_FORMS[(WORD_FORMS.indexOf(forms) + 1) % WORD_FORMS.length];

const parseJsonObject = (raw: string | null): Record<string, unknown> => {
  if (raw === null) {
    return {};
  }
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

// prefKey -> word forms, only well-formed entries.
export const parseWordForms = (raw: string | null): Record<string, WordForms> => {
  const out: Record<string, WordForms> = {};
  for (const [key, value] of Object.entries(parseJsonObject(raw))) {
    if (isWordForms(value)) {
      out[key] = value;
    }
  }
  return out;
};

// folder -> its list, as DictPref rows (name and removable are not
// stored: mergeDictPrefs reads only prefKey, enabled and sortOrder).
export const parseFolderDicts = (raw: string | null): Record<string, DictPref[]> => {
  const out: Record<string, DictPref[]> = {};
  for (const [folder, value] of Object.entries(parseJsonObject(raw))) {
    if (!Array.isArray(value)) {
      continue;
    }
    const rows: DictPref[] = [];
    for (const item of value as unknown[]) {
      if (typeof item !== 'object' || item === null) {
        continue;
      }
      const row = item as Record<string, unknown>;
      if (
        typeof row.prefKey === 'string' &&
        typeof row.enabled === 'boolean' &&
        typeof row.sortOrder === 'number'
      ) {
        rows.push({
          prefKey: row.prefKey,
          name: '',
          enabled: row.enabled,
          sortOrder: row.sortOrder,
          removable: false,
        });
      }
    }
    if (folder !== '' && rows.length > 0) {
      out[folder] = rows;
    }
  }
  return out;
};

export const serializeFolderDicts = (lists: Record<string, DictPref[]>): string =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(lists).map(([folder, rows]) => [
        folder,
        rows.map(({prefKey, enabled, sortOrder}) => ({prefKey, enabled, sortOrder})),
      ]),
    ),
  );

// The folder of a book path ("/a/b/book.epub" -> "/a/b"); null for no
// path or a bare file name.
export const folderOf = (path: string | null | undefined): string | null => {
  if (path === null || path === undefined) {
    return null;
  }
  const slash = path.lastIndexOf('/');
  return slash > 0 ? path.slice(0, slash) : null;
};

// The last part of a folder, for labels ("/a/Livros" -> "Livros").
export const folderLabel = (folder: string): string => {
  const trimmed = folder.replace(/\/+$/, '');
  return trimmed.slice(trimmed.lastIndexOf('/') + 1) || folder;
};
