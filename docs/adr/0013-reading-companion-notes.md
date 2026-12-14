# ADR-0013: Reading companion — your own notes on characters, places and spells

- Status: proposed (design for review; nothing below is built yet except where marked)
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

Lower-priority ideas: a type chip (Character / Place / Magic / Faction / Item / Term) for filtering; a pronunciation field for invented names (`entries.phonetic` already exists); "names you might want to note" (capitalised words that appear often in this book and aren't in any dictionary); "see also" links between entries; Supernote keywords for notes written in a NOTE file (`PluginFileAPI.insertKeyWord`), so the device's own keyword index finds them.

## Decision (proposed)

Turn the user's saved words into **notes**: one per name, editable, with a trail of where they were written, and a search of the current book. Build it in four phases so the editing problem is fixed first.

### Data model — additive migration of user.db (the ADR-0009 pattern, anchored on `user_meta`)

```sql
-- 1. One row per key. Existing duplicates are merged (bodies concatenated
--    oldest-first; oldest created_at kept), so no saved text is lost.
ALTER TABLE entries ADD COLUMN updated_at TEXT;
ALTER TABLE entries ADD COLUMN category  TEXT;   -- character | place | magic | faction | item | term | NULL

-- 2. Aliases, the same shape imported dictionaries already use. With this
--    table present, sqliteDictSource switches to its aliases query
--    automatically, so "Strider" finds Aragorn's note.
CREATE TABLE IF NOT EXISTS aliases (key TEXT NOT NULL, entry_rowid INTEGER NOT NULL, word TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_aliases_key ON aliases(key);

-- 3. The trail: where and when an entry was created, changed or added to.
CREATE TABLE IF NOT EXISTS entry_events (
  entry_rowid INTEGER NOT NULL,
  kind        TEXT NOT NULL,   -- created | edited | renamed | note
  at          TEXT NOT NULL,   -- ISO-8601, like entries.created_at
  book        TEXT,            -- getCurrentFilePath(); NULL when unknown
  page        INTEGER,         -- getCurrentPageNum(), 0-based
  total_pages INTEGER,         -- getCurrentTotalPages() at that moment (EPUB pages reflow)
  anchor      TEXT,            -- sentence around the term on that page (sentenceAround, ADR-0011)
  text        TEXT             -- note: the line; edited: the previous body; renamed: the previous name
);
CREATE INDEX IF NOT EXISTS idx_entry_events_entry ON entry_events(entry_rowid);
```

- Notes stay in `entries`, so the existing User source, lookup order (User first) and Settings → Export/Restore keep working unchanged.
- `entry_rowid` points at `entries`' implicit rowid, as imported dictionaries' aliases already do. Nothing in the app VACUUMs user.db, and restore copies the file whole; keep it that way.
- Context (book, page, total, anchor) comes from the same SDK getters as lookup history, with the same 3 s timeouts; any of them can be NULL.
- One global glossary rather than one per book: a character spans every book of a series, and per-book glossaries would force duplicates. The trail records the book, so "this book only" is a filter, not a scope.

### Core API (`src/core/dict/sqlite/userEntries.ts`, all total and null-db-degrading like today)

`saveUserEntry` (insert or update by key, logs `created`/`edited`), `appendNote` (logs `note`), `renameUserEntry` (the old name becomes an alias and the trail logs `renamed`; refuses a name another entry already uses), `deleteUserEntry` (with its aliases and trail), `setAliases`, and `getUserEntryDetails(word)` → `{entry, category, aliases, events}`. The popup fetches details lazily for the User hit (like the thesaurus tab, ADR-0004), so the `DictSource` contract doesn't change.

### Popup

- **"My note" button on every result**, not only "not found": "Add my note" when there is none (headword seeded from the cleaned selection without its possessive), "Edit my note" when there is.
- **User section** (already first): type chip, summary, then the trail, e.g. *Created p. 12 · Line added p. 87 · Edited p. 140*. Lines added as notes are listed with their page. Each item jumps there: `PluginCommAPI.jumpToPage` in the same book, `PluginFileAPI.openFile(path, page)` for another book.
- **Edit form**: name (rename), aliases (comma-separated), type chips, summary; **Add a line** as the quick default (one field, page filled in automatically), which keeps typing on e-ink short; **Delete** with a confirm step.
- **EPUB reflow**: a page number is only valid for the layout it was taken in. If `total_pages` changed since the event, scale the page (`page × now ÷ then`) and look for the anchor sentence within ±3 pages before jumping.
- **Spoiler shield** (setting, default on): trail lines written in this book after the current page show as "1 line from later pages — show".
- New UI strings go into all seven locales.

### Find in this book

- An action on any result, for user notes and dictionary hits alike: scan `getCurrentDocText(p)` for every page of `getCurrentTotalPages()`. Match the term and its aliases on word boundaries, after the same clean-up the lookup now uses (soft and line-break hyphens, typographic quotes, case, possessive). Results stream into the popup, *Searching… p. 120 / 480 · 14 found*, with Cancel.
- Results are grouped into **before this page** (with snippets), **this page**, and **after this page** (count only, snippets behind a tap: spoiler shield). The earliest match becomes **First mentioned p. N** on the user note.
- Keep page text in memory for the open book (a novel is ~1 MB of text) so a second search is instant. Move it to an on-disk cache only if the device measurement says so.
- DOC files only: handwritten NOTE pages have no text without OCR'ing every page.

### Glossary browser

A **sidebar button** (`PluginSideButton`, NOTE and DOC) opens the plugin view as a list of notes, with a search field, type chips, *This book / All*, and sorting by A–Z, recently edited or first page. Tapping a row opens the same popup as a lookup.

### Export (later)

A Markdown/CSV glossary in `EXPORT/SnDict/`, next to `vocab.db`. The SDK has no text-file write API (ADR-0011), so this needs a small native writer. Importing a fan-made glossary already works: drop a CSV into `MyStyle/SnDict/`.

## Phases

| Phase | Scope | Size | Device checks first |
|---|---|---|---|
| **1. Notes you can edit** | Migration (dedupe, `updated_at`, `category`, `aliases`, `entry_events`); save/rename/delete/append/details; "Add/Edit my note" on every result; trail with jump-back; i18n ×7; tests | M | `jumpToPage` while the popup is open (does the view stay up?); multi-line editing of a long note in the overlay |
| **2. Find in this book** | Page scan with progress and cancel, before/after split, first mention, in-memory page text | M | Time per `getCurrentDocText` call on a 500-page EPUB and a PDF; text of pages not on screen |
| **3. Glossary browser** | Sidebar button, list with search, filters and sort; aliases editing; spoiler-shield setting | M | Sidebar button in the DOC reader; `openFile(path, page)` to another book |
| **4. Take it with you** | Export Markdown/CSV (native writer), Kindle-style flashcards from `vocab.db`, "names you might want to note" | S–M | — |

## Considered Options

- **Keep insert-only and show every row of a key.** Turning on the aliases query for user.db would display duplicates, but you still couldn't change or remove anything, and the popup would fill with stale versions. Rejected; the merge plus a trail keeps the history without the clutter.
- **A separate `notes` table with its own DictSource.** Cleaner separation, but it duplicates lookup, export and CSV plumbing that `entries` already has. Rejected for now.
- **Per-book glossaries.** Simple filtering, but a series would need its characters re-entered in every book. Rejected in favour of global entries with the book on every trail event.
- **Only an editable summary (no page-stamped lines).** Simpler, but loses "where did I learn this" and makes a spoiler shield impossible. Kept as the Edit action alongside Add a line.
- **Search via the firmware's own document search.** No SDK API exposes it; scanning page text is the only route.

## Consequences

- Phase 1 alone fixes the reported problem: any looked-up term can carry your own note, you can change, rename and delete it, and every change records where you were.
- user.db gains three tables/columns; older builds ignore them (additive), but a downgrade would show merged bodies without the trail.
- Find in book costs one SDK call per page; its speed on device decides between in-memory and on-disk caching.
- Open questions for the owner: global vs per-book glossary (proposed: global); page-stamped lines plus summary vs summary only (proposed: both); spoiler shield on by default (proposed: yes); keep the old name as an alias after a rename (proposed: yes).
