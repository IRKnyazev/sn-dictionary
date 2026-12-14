// The User source over reading-companion notes (ADR-0013). Replaces the
// plain user.db source: a lookup finds notes by name or nickname, but
// only in the glossaries visible in the open book (its series and
// General), so one series' characters never show up in another's books.
//
// The hit carries the whole notes (summary, nicknames, trail) on
// `entry.notes` so the popup renders them without a second query. With
// several notes (a name in both the series and General, or a nickname
// two characters share) each is also a part, for consumers that only
// read parts (copy).

import type {DictEntry, DictSource} from '../../lookup';
import {normalizeKey} from '../normalizeKey';
import type {SqliteDb} from './db';
import {findNoteIds, getNotes, visibleGlossaryIds} from './notes';

export type NotesSourceDeps = {
  db: SqliteDb;
  // The open book's full path, or null when unknown. Called once per
  // lookup (cache it: the fallback lookup can run several rounds).
  currentBook: () => Promise<string | null>;
};

export const createNotesSource = (deps: NotesSourceDeps): DictSource => ({
  name: 'User',
  async lookup(word: string): Promise<DictEntry | null> {
    const key = normalizeKey(word);
    if (key === '') {
      return null;
    }
    let book: string | null = null;
    try {
      book = await deps.currentBook();
    } catch {
      // Unknown book: General only.
    }
    const glossaryIds = await visibleGlossaryIds(deps.db, book);
    const notes = await getNotes(deps.db, await findNoteIds(deps.db, key, glossaryIds));
    if (notes.length === 0) {
      return null;
    }
    const entry: DictEntry = {
      word: notes[0].word,
      definition: notes[0].definition,
      format: 'plain',
      notes,
    };
    if (notes.length > 1) {
      entry.parts = notes.map(n => ({word: n.word, definition: n.definition, format: 'plain'}));
    }
    return entry;
  },
});
