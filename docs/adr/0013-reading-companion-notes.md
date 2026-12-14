# ADR-0013: Reading companion — your own notes on characters, places and spells

- Status: accepted. Built on `feat/reading-companion`; the device checks below are still to do.
- Date: 2026-12-14
- Relates to: ADR-0005 (user.db first in source order), ADR-0009 (additive user.db tables), ADR-0011 (book/page context for a lookup), ADR-0012 (lookup fallback, shipped)

## Context and Problem Statement

Readers of long fiction (fantasy and science-fiction series especially) meet hundreds of invented names: characters, places, houses, spells, artefacts, titles. A dictionary is where they reach when a name comes back 200 pages later and they've forgotten who it is. SnDict already lets you save a word, but it fails at what a reader needs:

1. **You can only add a word when the lookup finds nothing.** The "Add definition" form lives in the not-found state of `DefinitionPopup`. A character called Will, Rand or Light, or a spell called Shield, hits WordNet, so there is no way to attach your own note. Once you've saved a word, it is found too, so the button never comes back.
2. **Saved words can't be edited, renamed or deleted.** `userEntries.ts` only has `addUserEntry` (INSERT).
3. **Saving the same word again is silently lost.** user.db has no `aliases` table, so `sqliteDictSource` reads it first-row-wins (`LIMIT 1`). A host probe confirmed it: after saving "Hermione" twice, both rows exist and lookup still shows the first. To a reader that is "my edit wasn't saved".
4. **Selections often missed the saved word.** `Hermione's,` didn't find `Hermione`. *Fixed by ADR-0012*: the lookup now retries without punctuation, possessive or inflection.
5. **Nothing records where you were** when you wrote or changed a note, and there is no way to see where else the term appears in the book.

## How the dictionary can serve a fiction reader (brainstorm)

The moments, roughly in order of how often they happen:

| Moment | What the reader wants from the popup |
|---|---|
| "Who is this again?" — a name returns after a long gap | **My note** first, above any dictionary sense; when I wrote it (book, page); the **first mention** in the book |
| "What's a *gom jabbar*?" — invented vocabulary | Add a note in a few taps, even when a dictionary has an unrelated real-word meaning ("Light", "Power", "Will") |
| The story reveals more | **Update** the note without retyping it: add a dated, page-stamped line ("p. 210 — revealed as a Forsaken"), or edit the summary |
| "Where did they first appear / what did I write when?" | A **trail**: created on p. 12, line added on p. 87, edited on p. 140, each tappable to jump back there |
| "Where else does this name come up?" | **Find in this book**: pages and a snippet per mention, tap to jump; first mention highlighted |
| Nicknames and titles: Strider = Aragorn, the Dragon Reborn = Rand | **Aliases**: looking up any of them opens the same note |
| Re-reading, or snippets from pages ahead | A **spoiler shield**: lines written, and mentions found, *after* my current page are hidden until tapped |
| A series spans many files | One glossary across books; each note knows which book it came from |
| Picking a book up after a break | **Browse the glossary**: characters so far, by type, A–Z or by first appearance |
| Sharing with a book club, or reading notes on a computer | **Export** the glossary (Markdown/CSV); a fan-made glossary can already be imported as a CSV dictionary today |

Lower-priority ideas: a type chip (Character / Place / Magic / Group / Item / Term) for filtering (built); "names you might want to note" (built); a pronunciation field for invented names (`entries.phonetic` already exists); "see also" links between notes; Supernote keywords for notes written in a NOTE file (`PluginFileAPI.insertKeyWord`), so the device's own keyword index finds them.

## Decision

Turn the user's saved words into **notes**: one per name, editable and renameable, with nicknames, a type, and a trail of where each was written and changed. Notes live in **glossaries**: *General*, shown in every book, and one per **series**, shown only in that series' books, so one series' characters never turn up in another's. Around the notes: Find in this book, a glossary browser, export, and name suggestions.

The owner's answers to the open questions: series glossaries rather than one global glossary or one per book; the series is asked once per book, suggested from the book's folder; existing saved words go to General; a renamed note keeps its old name as a nickname, and any number of nicknames lead to the same note; page-stamped lines plus an editable summary; the spoiler shield is on by default.

### Data model: additive migration of user.db (the ADR-0009 pattern)

```sql
CREATE TABLE IF NOT EXISTS glossaries (id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
-- id 1 is General: seeded by the migration, never renamed or deleted.
CREATE TABLE IF NOT EXISTS glossary_books (
  book TEXT PRIMARY KEY,       -- full path of the file
  title TEXT NOT NULL,         -- its file name, to find a moved book again
  glossary_id INTEGER NOT NULL,-- 1 (General) = "no series"
  added_at TEXT NOT NULL);

ALTER TABLE entries ADD COLUMN glossary_id INTEGER NOT NULL DEFAULT 1;  -- existing words land in General
ALTER TABLE entries ADD COLUMN updated_at TEXT;
ALTER TABLE entries ADD COLUMN category TEXT;  -- character | place | magic | group | item | term | NULL
-- After merging the duplicates insert-only saving left (bodies joined oldest
-- first, nothing lost): one note per name per glossary.
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_glossary_key ON entries(glossary_id, key);

CREATE TABLE IF NOT EXISTS note_aliases (key TEXT NOT NULL, entry_rowid INTEGER NOT NULL, word TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS note_events (
  entry_rowid INTEGER NOT NULL,
  kind TEXT NOT NULL,          -- created | edited | renamed | note
  at TEXT NOT NULL,            -- ISO-8601
  book TEXT, page INTEGER,     -- full path; 0-based page
  total_pages INTEGER,         -- page count then (EPUB pages reflow)
  anchor TEXT,                 -- the sentence around the term on that page
  text TEXT);                  -- note: the line; edited: the old summary; renamed: the old name
```

- Notes stay in `entries`, so Settings → Export/Restore and the CSV plumbing keep working unchanged.
- The nickname table is `note_aliases`, not `aliases`: `sqliteDictSource` switches to its StarDict merge query when an `aliases` table exists, and an older build reading this user.db should keep its plain query.
- `note_aliases` and `note_events` point at `entries`' implicit rowid, as imported dictionaries' aliases do. Nothing may VACUUM user.db or rebuild `entries`.
- Device statements autocommit one at a time (db.ts), so writes are ordered to leave a usable note if the app dies between two: the entry row is written before its nicknames and trail, and deleted after them.
- Book, page, page count and anchor come from the SDK getters with 3 s deadlines (as lookup history does, ADR-0011); any of them can be NULL.

### Lookup

A notes source replaces the plain user.db source. A lookup finds notes by name or nickname in the glossaries visible in the open book (its series, then General) and carries the whole notes (summary, nicknames, type, trail) on the hit, so the popup renders them without a second query.

### Popup

- **Add note** under every result, dictionary hit or not, with the name seeded from the selection without its possessive. A note shows its type, summary, nicknames ("Also: …") and trail, with **Edit**, **Add line**, **Delete** (native confirm), and **Find in book**.
- **The form**: name (a rename keeps the old name as a nickname), nicknames (comma-separated), type chips, summary, and where to save it (the book's series or General). In a book never asked about, the form asks **which series the book is in**, once: the series of other books in the same folder first, or a new series named after the folder (or the book, for a generic folder like Document), or no series.
- **The trail**: created, summary edited, renamed from, and page-stamped lines, each with its page and a jump back there: `jumpToPage` in the same book, `openFile(path, page)` for another. If the page count changed since (an EPUB at another font size), the page is scaled and the anchor sentence looked for within ±3 pages.
- **Spoiler shield** (Settings, on by default): lines written later in this book than the current page show as "{n} from later pages — Show".
- Without user.db or the notes tables, notes are shown read-only with a notice.

### Find in this book

An action on any result and on every note. It reads `getCurrentDocText(p)` for each page in order, matching the name and its nicknames as whole words after cleaning page text (soft and line-break hyphens joined, curly apostrophes straightened). Progress is reported about once a second (each redraw is slow on e-ink), with Stop. Results show the **first mention**, then **earlier pages** with snippets, **this page**, and **later pages** as a count with snippets behind Show while the shield is on; 30 rows, then "{n} more pages". Page text is kept in memory for the open book, so a second search is instant. Handwritten notes are not searched (no page text); after five unreadable pages with no text the search reports "no searchable text".

### Glossary browser

A sidebar button (NOTE and DOC) opens the plugin view as the glossary: **This book** (its series and General) or **All series** (grouped by glossary, General last). A search over names and nicknames, type chips, and sorting A–Z, by latest change, or by first page in this book. A row opens the note in the popup, with "‹ Glossary" to come back; the view is remembered for the session. Here the open book's series can be changed, a series renamed, or deleted once empty.

### Export

**Export glossary**, on each glossary in the browser, writes two files to `EXPORT/SnDict/`, next to the lookup history, where they can be copied over USB:

- `Glossary - <name>.md`: notes grouped by type, A–Z, with nicknames, summary and page-stamped lines (naming the book when lines come from more than one), in the user's language.
- `Glossary - <name>.csv`: one row per note with stable English columns (`glossary, name, nicknames, type, summary, lines, created, updated`), a byte-order mark for Excel, RFC 4180 quoting, and cells that a spreadsheet would run as a formula made plain text. The type cell holds a built-in type's English key (`character`); a type the reader added has no such key, so its cell holds the reader's name for it (addendum, note types).

Characters a file name can't hold become `_`, and the name is cut to 200 bytes; General's files are always `Glossary - General`, its stored name, since its label in the user's language could be a series' name. The SDK has no text-file write, so the native module gains `writeText` (a temp file renamed over the last export, which is lost only if that rename fails). Shared storage is checked, never requested, as for the history; without it the export says to allow file access. If only the Markdown is saved, the message says so. Importing a fan-made glossary already works: drop a CSV into `MyStyle/SnDict/`.

### Names you might want to note

In a document's This book view: recurring capitalized names on the pages up to the reader's (never further on, so nothing is spoiled) that are not notes or nicknames yet, with how often each was seen; tapping one opens the new-note form for it. A name is a run of up to four capitalized words. Capitals that start a sentence or quoted speech (double or single quotes) prove nothing, so a name must be seen at least once mid-sentence and twice in all, and a single word must never be seen in lower case ("Then", "Light"); an ordinary first word is stripped from a run at a sentence start ("Then Lan" → "Lan"). Notes are matched with their apostrophes made straight, as the page text is ("Muad’Dib" leaves out "Muad'Dib"). It shares Find in book's page walk and page cache. The last finished scan is kept for the session and shown again while the reader is on the same page of the same book; the list stays open only in the book it was opened in. If the reader's page can't be read, it says so and offers a rescan.

## What was built, and what the device must confirm

| Phase | Built | Device checks |
|---|---|---|
| **1. Notes you can edit** | Migration (merge, series glossaries, nicknames, trail); notes source; Add/Edit/Add line/Delete; series question; trail with jump-back; spoiler shield; read-only fallback; 7 locales | `jumpToPage` and `openFile(path, page)` from the popup; typing a long summary in the overlay |
| **2. Find in this book** | Page walk with progress, Stop, first mention, earlier/this/later, in-memory page text | Time per `getCurrentDocText` on a 500-page EPUB and a PDF; text of pages not on screen |
| **3. Glossary browser** | Sidebar button; This book / All series; search, types, sorts; series rename/delete/change | The sidebar button in the DOC reader and in NOTE |
| **4. Take it with you** | Export to Markdown and CSV; Kindle-format copy of the history (ADR-0011); name suggestions | `writeText` into `EXPORT/SnDict/`; the files opening in a text editor and Excel |

## Considered Options

- **Keep insert-only and show every row of a key.** You still couldn't change or remove anything, and the popup would fill with stale versions. Rejected; the merge plus a trail keeps the history without the clutter.
- **A separate notes database with its own source.** Cleaner, but duplicates lookup, export and restore plumbing that `entries` already has. Rejected.
- **One global glossary.** A character spans a series, but series would bleed into each other ("the Dragon" in two unrelated books). **Per-book glossaries** would force a series' characters to be re-entered in every book. Rejected for series glossaries with a General one.
- **Only an editable summary (no page-stamped lines).** Loses "where did I learn this" and makes a spoiler shield impossible.
- **Search via the firmware's own document search.** No SDK API exposes it; scanning page text is the only route.
- **Suggest names by checking the dictionary.** Real-word names (Will, Hope, Mat) would be lost, and it would cost a query per word; never seeing the word in lower case is a better and free test.

## Consequences

- Any looked-up term can carry your own note; you can change, rename and delete it; every change records where you were; nicknames lead to the same note; and series stay apart.
- user.db gains tables and columns; older builds ignore them (additive), but a downgrade would show merged bodies without the trail, and every note as a plain saved word.
- Find in book and the name scan cost one SDK call per page; their speed on the device decides whether page text should also be cached on disk.

## Addendum (2026-12-14): note types the reader chooses

The fixed list of six types (Character, Place, Magic, Group, Item, Term) suited epic fantasy and little else. A science-fiction reader wants Ship and Planet, and a mystery reader wants Suspect and Clue.

- **A type is a key.** It is any short lower-case key (`/^[a-z][a-z0-9]{0,31}$/`), stored in `entries.category` as before.
  - Built-in keys: character, place, group, item, event, theme, term and magic (hidden by default). They show under their translated names.
  - A type the reader adds gets the key `t1`, `t2`, … and the name they gave it. Rows written by older builds keep working.
- **The reader's list** is the app setting `noteTypes`, JSON `[{key, label?, hidden?}]`. Its order is the order in the note form, the glossary filter and the export headings.
  - Settings → Notes → Note types renames, reorders, hides, shows and adds types, and saves each change at once.
  - An empty name gives a built-in type its translated name back. **Default types** restores the built-in list and hides, rather than deletes, the reader's own types.
- **Hiding never strips a note.**
  - A hidden type stays on its notes.
  - The note form keeps a note's own type when editing it.
  - The glossary offers every type its notes use as a filter.
  - A key no longer in the list shows as the key itself.
- **Exports.**
  - The Markdown groups notes in the reader's order under the reader's names, then any types not in the list, by name.
  - The CSV keeps a built-in type's English key in the type cell and writes the reader's name for an added type.
- **Considered:** free-text types typed on each note. Rejected: one typo makes a second type, and renaming would mean editing every note.
