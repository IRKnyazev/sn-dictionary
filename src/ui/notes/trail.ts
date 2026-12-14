// What a note's trail shows, as plain data (ADR-0013): a label per
// event, its page, and which lines the spoiler shield hides.

import type {NoteEvent, ReadingPlace} from '../../core/notes/types';
import {bookTitle, scaledPage} from '../../core/notes/readingPlace';
import {t, tf} from '../../i18n/i18n';

// A line written later in the open book than the reader is now. Pages
// are compared in today's layout (EPUB pages reflow). Only `note`
// lines carry content worth hiding; created/edited/renamed are history.
export const isLaterLine = (event: NoteEvent, place: ReadingPlace): boolean =>
  event.kind === 'note' &&
  place.book !== null &&
  place.page !== null &&
  event.book === place.book &&
  event.page !== null &&
  scaledPage(event.page, event.totalPages, place.totalPages) > place.page;

export const splitTrail = (
  events: readonly NoteEvent[],
  place: ReadingPlace,
  shield: boolean,
): {shown: NoteEvent[]; hidden: NoteEvent[]} => {
  if (!shield) {
    return {shown: [...events], hidden: []};
  }
  const shown: NoteEvent[] = [];
  const hidden: NoteEvent[] = [];
  for (const event of events) {
    (isLaterLine(event, place) ? hidden : shown).push(event);
  }
  return {shown, hidden};
};

// "p. 12", or "Book title, p. 12" for another book; null without a page.
export const pageLabel = (event: NoteEvent, currentBook: string | null): string | null => {
  if (event.page === null) {
    return null;
  }
  const page = tf('notes.page', {n: event.page + 1});
  return event.book !== null && event.book !== currentBook
    ? `${bookTitle(event.book)}, ${page}`
    : page;
};

// The event's text: the line itself, or what happened.
export const eventText = (event: NoteEvent): string => {
  switch (event.kind) {
    case 'note':
      return event.text ?? '';
    case 'renamed':
      return tf('notes.renamedFrom', {name: event.text ?? ''});
    case 'edited':
      return t('notes.edited');
    default:
      return t('notes.created');
  }
};
