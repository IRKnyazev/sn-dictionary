// What the glossary browser lists (ADR-0013): notes filtered by a search
// (name or nickname) and a type, sorted A–Z, by most recent change, or
// by first page in the open book, and grouped by glossary in the "All"
// view.

import type {GlossaryScope} from '../../core/notes/noteActions';
import {
  GENERAL_GLOSSARY_ID,
  type GlossaryInfo,
  type NoteCategory,
  type NoteSummary,
} from '../../core/notes/types';

export type GlossarySort = 'az' | 'recent' | 'page';

export type GlossaryViewState = {
  scope: GlossaryScope;
  query: string;
  type: NoteCategory | null;
  sort: GlossarySort;
  // The book "Names you might want to note" was opened in: shown in that
  // book only, so that another book opens on its list, not on a scan.
  suggest: string | null;
};

export const DEFAULT_VIEW: GlossaryViewState = {
  scope: 'book',
  query: '',
  type: null,
  sort: 'az',
  suggest: null,
};

const byName = (a: NoteSummary, b: NoteSummary): number =>
  a.word.localeCompare(b.word, undefined, {sensitivity: 'base'}) || a.id - b.id;

const lastChange = (n: NoteSummary): string => n.updatedAt ?? n.createdAt;

const pageOf = (n: NoteSummary): number => n.firstPage ?? Number.MAX_SAFE_INTEGER;

// The notes to show, in order. "By page" only applies to the open book;
// in the "All" view it falls back to A–Z.
export const filterNotes = (
  notes: readonly NoteSummary[],
  view: GlossaryViewState,
): NoteSummary[] => {
  const q = view.query.trim().toLowerCase();
  const shown = notes.filter(
    n =>
      (view.type === null || n.category === view.type) &&
      (q === '' ||
        n.word.toLowerCase().includes(q) ||
        n.aliases.some(a => a.toLowerCase().includes(q))),
  );
  const sort = view.sort === 'page' && view.scope !== 'book' ? 'az' : view.sort;
  if (sort === 'recent') {
    // ISO timestamps sort as text; newest first.
    return shown.sort((a, b) => lastChange(b).localeCompare(lastChange(a)) || byName(a, b));
  }
  if (sort === 'page') {
    // Notes with no page in this book go last.
    return shown.sort((a, b) => pageOf(a) - pageOf(b) || byName(a, b));
  }
  return shown.sort(byName);
};

export type GlossaryGroup = {glossary: GlossaryInfo; notes: NoteSummary[]};

// The "All" view: one group per glossary, series first and General last.
// With a search or type filter on, glossaries with nothing to show are
// left out; without one, an empty series still shows (so it can be
// renamed or deleted).
export const groupByGlossary = (
  glossaries: readonly GlossaryInfo[],
  notes: readonly NoteSummary[],
  filtered: boolean,
): GlossaryGroup[] => {
  const ordered = [
    ...glossaries.filter(g => g.id !== GENERAL_GLOSSARY_ID),
    ...glossaries.filter(g => g.id === GENERAL_GLOSSARY_ID),
  ];
  return ordered
    .map(glossary => ({glossary, notes: notes.filter(n => n.glossaryId === glossary.id)}))
    .filter(g => g.notes.length > 0 || (!filtered && g.glossary.id !== GENERAL_GLOSSARY_ID));
};
