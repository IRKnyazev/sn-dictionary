// user.db tables for reading-companion notes (ADR-0013). Additive like
// every other user.db change (ADR-0009): CREATE ... IF NOT EXISTS and
// ALTER ... ADD COLUMN, so an older build ignores what it doesn't know.
//
// Notes stay in `entries` (the saved words), so Export/Restore keep
// working unchanged. note_aliases and note_events point at entries'
// implicit rowid, like imported dictionaries' aliases do: nothing may
// VACUUM user.db or rebuild `entries`.
//
// Device statements autocommit one by one (see db.ts), so writes are
// ordered to leave a usable state if the app dies between two of them.

// Glossaries: General (id 1, every book) and one per series.
export const CREATE_GLOSSARIES_TABLE =
  'CREATE TABLE IF NOT EXISTS glossaries (' +
  'id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL)';
export const SEED_GENERAL_GLOSSARY =
  "INSERT OR IGNORE INTO glossaries (id, name, created_at) VALUES (1, 'General', ?)";

// Which glossary a book belongs to, by full path. `title` is the file
// name, used to find a moved or renamed-folder book again. A book
// assigned to General (1) has no series.
export const CREATE_GLOSSARY_BOOKS_TABLE =
  'CREATE TABLE IF NOT EXISTS glossary_books (' +
  'book TEXT PRIMARY KEY, title TEXT NOT NULL, ' +
  'glossary_id INTEGER NOT NULL, added_at TEXT NOT NULL)';
export const CREATE_GLOSSARY_BOOKS_TITLE_INDEX =
  'CREATE INDEX IF NOT EXISTS idx_glossary_books_title ON glossary_books(title)';

// New entries columns. Existing saved words land in General.
export const ALTER_ENTRIES_ADD_GLOSSARY =
  'ALTER TABLE entries ADD COLUMN glossary_id INTEGER NOT NULL DEFAULT 1';
export const ALTER_ENTRIES_ADD_UPDATED_AT =
  'ALTER TABLE entries ADD COLUMN updated_at TEXT';
export const ALTER_ENTRIES_ADD_CATEGORY =
  'ALTER TABLE entries ADD COLUMN category TEXT';

// One note per name per glossary. Created after the duplicates that
// insert-only saving left behind are merged.
export const CREATE_ENTRIES_GLOSSARY_KEY_UNIQUE =
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_user_glossary_key ON entries(glossary_id, key)';

// Nicknames. Not named `aliases`: sqliteDictSource switches to its
// StarDict merge query when an `aliases` table exists, and an older
// build reading this user.db should keep its plain query.
export const CREATE_NOTE_ALIASES_TABLE =
  'CREATE TABLE IF NOT EXISTS note_aliases (' +
  'key TEXT NOT NULL, entry_rowid INTEGER NOT NULL, word TEXT NOT NULL)';
export const CREATE_NOTE_ALIASES_KEY_INDEX =
  'CREATE INDEX IF NOT EXISTS idx_note_aliases_key ON note_aliases(key)';
export const CREATE_NOTE_ALIASES_ENTRY_INDEX =
  'CREATE INDEX IF NOT EXISTS idx_note_aliases_entry ON note_aliases(entry_rowid)';

// The trail (see NoteEventKind).
export const CREATE_NOTE_EVENTS_TABLE =
  'CREATE TABLE IF NOT EXISTS note_events (' +
  'entry_rowid INTEGER NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL, ' +
  'book TEXT, page INTEGER, total_pages INTEGER, anchor TEXT, text TEXT)';
export const CREATE_NOTE_EVENTS_ENTRY_INDEX =
  'CREATE INDEX IF NOT EXISTS idx_note_events_entry ON note_events(entry_rowid)';

// --- dedupe ---------------------------------------------------------
export const SELECT_DUPLICATE_KEYS =
  'SELECT glossary_id, key FROM entries GROUP BY glossary_id, key HAVING COUNT(*) > 1';
export const SELECT_ENTRIES_FOR_KEY_OLDEST_FIRST =
  'SELECT rowid AS id, definition FROM entries ' +
  'WHERE glossary_id = ? AND key = ? ORDER BY created_at, rowid';
export const MOVE_NOTE_EVENTS =
  'UPDATE note_events SET entry_rowid = ? WHERE entry_rowid = ?';
export const MOVE_NOTE_ALIASES =
  'UPDATE note_aliases SET entry_rowid = ? WHERE entry_rowid = ?';

// --- notes ----------------------------------------------------------
export const NOTE_COLUMNS =
  'e.rowid AS id, e.word, e.definition, e.category, e.glossary_id, ' +
  'e.created_at, e.updated_at, g.name AS glossary_name';

export type NoteRow = {
  id: number;
  word: string;
  definition: string;
  category: string | null;
  glossary_id: number;
  created_at: string;
  updated_at: string | null;
  glossary_name: string | null;
};

export const SELECT_NOTE_BY_ID =
  `SELECT ${NOTE_COLUMNS} FROM entries e ` +
  'LEFT JOIN glossaries g ON g.id = e.glossary_id WHERE e.rowid = ?';

// The note that owns a key in a glossary, by name or by nickname.
export const SELECT_NOTE_ID_BY_NAME =
  'SELECT rowid AS id FROM entries WHERE glossary_id = ? AND key = ?';
export const SELECT_NOTE_ID_BY_ALIAS =
  'SELECT a.entry_rowid AS id FROM note_aliases a ' +
  'JOIN entries e ON e.rowid = a.entry_rowid WHERE e.glossary_id = ? AND a.key = ?';

export const INSERT_NOTE =
  'INSERT INTO entries (key, word, definition, format, lang, created_at, glossary_id, category, updated_at) ' +
  "VALUES (?, ?, ?, 'plain', 'und', ?, ?, ?, NULL)";
export const UPDATE_NOTE =
  'UPDATE entries SET key = ?, word = ?, definition = ?, category = ?, glossary_id = ?, updated_at = ? ' +
  'WHERE rowid = ?';
export const TOUCH_NOTE = 'UPDATE entries SET updated_at = ? WHERE rowid = ?';
export const DELETE_NOTE = 'DELETE FROM entries WHERE rowid = ?';

export const SELECT_ALIASES_FOR_NOTE =
  'SELECT word FROM note_aliases WHERE entry_rowid = ? ORDER BY rowid';
export const INSERT_NOTE_ALIAS =
  'INSERT INTO note_aliases (key, entry_rowid, word) VALUES (?, ?, ?)';
export const DELETE_ALIASES_FOR_NOTE =
  'DELETE FROM note_aliases WHERE entry_rowid = ?';

export const EVENT_COLUMNS =
  'rowid AS id, entry_rowid, kind, at, book, page, total_pages, anchor, text';
export type NoteEventRow = {
  id: number;
  entry_rowid: number;
  kind: string;
  at: string;
  book: string | null;
  page: number | null;
  total_pages: number | null;
  anchor: string | null;
  text: string | null;
};
export const SELECT_EVENTS_FOR_NOTE =
  `SELECT ${EVENT_COLUMNS} FROM note_events WHERE entry_rowid = ? ORDER BY at, rowid`;
export const INSERT_NOTE_EVENT =
  'INSERT INTO note_events (entry_rowid, kind, at, book, page, total_pages, anchor, text) ' +
  'VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
export const SELECT_EVENT_BY_ID = `SELECT ${EVENT_COLUMNS} FROM note_events WHERE rowid = ?`;
export const UPDATE_EVENT_TEXT = 'UPDATE note_events SET text = ? WHERE rowid = ?';
export const DELETE_EVENT = 'DELETE FROM note_events WHERE rowid = ?';
export const DELETE_EVENTS_FOR_NOTE =
  'DELETE FROM note_events WHERE entry_rowid = ?';

// Browser rows: every note in the given glossaries, with its line count.
export const SELECT_NOTE_SUMMARIES_IN = (n: number): string =>
  'SELECT e.rowid AS id, e.word, e.definition, e.category, e.glossary_id, ' +
  'e.created_at, e.updated_at, ' +
  "(SELECT COUNT(*) FROM note_events v WHERE v.entry_rowid = e.rowid AND v.kind = 'note') AS line_count " +
  `FROM entries e WHERE e.glossary_id IN (${new Array(n).fill('?').join(', ')})`;
export type NoteSummaryRow = {
  id: number;
  word: string;
  definition: string;
  category: string | null;
  glossary_id: number;
  created_at: string;
  updated_at: string | null;
  line_count: number;
};
export const SELECT_ALL_ALIASES =
  'SELECT entry_rowid, word FROM note_aliases ORDER BY rowid';
export const SELECT_FIRST_PAGES_IN_BOOK =
  'SELECT entry_rowid, MIN(page) AS first_page FROM note_events ' +
  'WHERE book = ? AND page IS NOT NULL GROUP BY entry_rowid';

// --- glossaries -----------------------------------------------------
export const SELECT_GLOSSARIES =
  'SELECT g.id, g.name, ' +
  '(SELECT COUNT(*) FROM entries e WHERE e.glossary_id = g.id) AS note_count ' +
  'FROM glossaries g ORDER BY g.id';
export const SELECT_GLOSSARY_BY_ID = 'SELECT id, name FROM glossaries WHERE id = ?';
export const SELECT_GLOSSARY_BY_NAME =
  'SELECT id, name FROM glossaries WHERE name = ? COLLATE NOCASE';
export const INSERT_GLOSSARY =
  'INSERT INTO glossaries (name, created_at) VALUES (?, ?)';
export const RENAME_GLOSSARY = 'UPDATE glossaries SET name = ? WHERE id = ?';
export const DELETE_GLOSSARY = 'DELETE FROM glossaries WHERE id = ?';
export const COUNT_NOTES_IN_GLOSSARY =
  'SELECT COUNT(*) AS n FROM entries WHERE glossary_id = ?';

export const SELECT_ALL_GLOSSARY_BOOKS =
  'SELECT book, glossary_id FROM glossary_books ORDER BY book';
export const SELECT_BOOK_GLOSSARY =
  'SELECT b.glossary_id, g.name FROM glossary_books b ' +
  'LEFT JOIN glossaries g ON g.id = b.glossary_id WHERE b.book = ?';
// A book found by file name only (it was moved), newest assignment first.
export const SELECT_BOOK_GLOSSARY_BY_TITLE =
  'SELECT b.glossary_id, g.name FROM glossary_books b ' +
  'LEFT JOIN glossaries g ON g.id = b.glossary_id WHERE b.title = ? ' +
  'ORDER BY b.added_at DESC LIMIT 1';
export const UPSERT_BOOK_GLOSSARY =
  'INSERT OR REPLACE INTO glossary_books (book, title, glossary_id, added_at) VALUES (?, ?, ?, ?)';
export const DELETE_BOOKS_IN_GLOSSARY =
  'DELETE FROM glossary_books WHERE glossary_id = ?';
export const DELETE_BOOK = 'DELETE FROM glossary_books WHERE book = ?';
export const SET_NOTE_DEFINITION =
  'UPDATE entries SET definition = ? WHERE rowid = ?';
