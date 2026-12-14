// Reading-companion notes (ADR-0013). A note is one of the user's saved
// words: a name, a summary, nicknames, a type, and a trail of where it
// was written and changed. Notes live in glossaries: General (shown in
// every book) and one per series (shown only in that series' books).

// What kind of thing a note is about (its "type"). Optional on every
// note; the glossary browser filters by it. A key: one of the built-in
// ones below, or a type the reader added ("t1", "t2", …). Which types are
// offered, in what order and under what names is the reader's choice
// (noteTypes.ts); a note keeps its key whatever happens to the list.
export type NoteCategory = string;

// The built-in keys, labelled by the UI's notes.cat.* strings. "magic"
// is kept for notes made when it was a default; it starts hidden.
export const NOTE_CATEGORIES = [
  'character',
  'place',
  'group',
  'item',
  'event',
  'theme',
  'term',
  'magic',
] as const;
export type BuiltInNoteCategory = (typeof NOTE_CATEGORIES)[number];

export const isBuiltInCategory = (v: string): v is BuiltInNoteCategory =>
  (NOTE_CATEGORIES as readonly string[]).includes(v);

// A well-formed type key: lower-case letters and digits, starting with a
// letter.
const CATEGORY_KEY = /^[a-z][a-z0-9]{0,31}$/;

export const isNoteCategory = (v: unknown): v is NoteCategory =>
  typeof v === 'string' && CATEGORY_KEY.test(v);

// The General glossary's id. Seeded by the migration, never deleted or
// renamed; its display name is localized by the UI.
export const GENERAL_GLOSSARY_ID = 1;

export type Glossary = {
  id: number;
  name: string;
};

// Where the reader was. Every piece is optional: the SDK getters can
// fail or time out, and a handwritten note has no page text.
export type ReadingPlace = {
  // Full path of the open file (getCurrentFilePath).
  book: string | null;
  // 0-based page index (getCurrentPageNum).
  page: number | null;
  // Page count at that moment (EPUB pages reflow with font size).
  totalPages: number | null;
  // The sentence around the term on that page, to find the spot again
  // after a reflow.
  anchor: string | null;
};

export const NO_PLACE: ReadingPlace = {
  book: null,
  page: null,
  totalPages: null,
  anchor: null,
};

//   created  the note was made
//   edited   the summary changed; text = the previous summary
//   renamed  the name changed; text = the previous name
//   note     a page-stamped line; text = the line
export type NoteEventKind = 'created' | 'edited' | 'renamed' | 'note';

export type NoteEvent = {
  id: number;
  kind: NoteEventKind;
  at: string;
  book: string | null;
  page: number | null;
  totalPages: number | null;
  anchor: string | null;
  text: string | null;
};

export type Note = {
  id: number;
  word: string;
  // The editable summary. May be empty: a note can start as a name and
  // grow by page-stamped lines.
  definition: string;
  category: NoteCategory | null;
  glossary: Glossary;
  // Nicknames, titles, other spellings. Looking any of them up opens
  // this note.
  aliases: string[];
  createdAt: string;
  updatedAt: string | null;
  // Oldest first.
  events: NoteEvent[];
};

// A row of the glossary browser: enough to list and sort, without the
// trail.
export type NoteSummary = {
  id: number;
  word: string;
  definition: string;
  category: NoteCategory | null;
  glossaryId: number;
  aliases: string[];
  createdAt: string;
  updatedAt: string | null;
  // The earliest page-stamped event in the given book, for "sort by
  // first page"; null when the note has no event there.
  firstPage: number | null;
  lineCount: number;
};

export type GlossaryInfo = Glossary & {
  noteCount: number;
  // Full paths of the books assigned to this glossary.
  books: string[];
};

// Which glossary a book belongs to. `assigned` false means the user was
// never asked (the first note in this book will ask). A book assigned to
// General has no series.
export type BookGlossary = {
  book: string;
  assigned: boolean;
  series: Glossary | null;
};

// Suggestions for an unassigned book: the series of other books in the
// same folder (most books first) and a name for a new series: the
// folder's name (`fromFolder`), or the book's title when the folder is a
// generic one like Document.
export type SeriesSuggestion = {
  sameFolder: Glossary[];
  newName: string;
  fromFolder: boolean;
};
