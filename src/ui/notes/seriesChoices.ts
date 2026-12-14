// Where the note form offers to save a note (ADR-0013), as plain data.
//
//   - Editing: the note's own glossary, the book's series, General.
//   - A book in a series: that series (default) or General.
//   - A book with no series: General.
//   - A book never asked about (the ask-once question): the series of
//     other books in its folder, a new series (named after the folder),
//     no series, then every other series. The default is a same-folder
//     series, else the new series when the folder is a real name, else
//     no series. Whatever is picked also becomes the book's series.
//   - An unknown book (no path): General.

import type {NotesContext, NoteTarget} from '../../core/notes/noteActions';
import {GENERAL_GLOSSARY_ID, type Glossary, type Note} from '../../core/notes/types';
import {t} from '../../i18n/i18n';

export type SeriesChoice = {
  key: string;
  label: string;
  target: NoteTarget;
};

export type SeriesChoices = {
  // True for the ask-once question: the choice is also saved as the
  // book's series.
  asking: boolean;
  choices: SeriesChoice[];
  defaultKey: string;
  // Prefill for the new-series name field.
  newName: string;
};

const glossaryChoice = (g: Glossary, label?: string): SeriesChoice => ({
  key: `g${g.id}`,
  label: label ?? (g.id === GENERAL_GLOSSARY_ID ? generalLabel() : g.name),
  target: {kind: 'glossary', id: g.id},
});

const generalLabel = (): string => `${t('notes.general')} (${t('notes.generalHint')})`;
const GENERAL: Glossary = {id: GENERAL_GLOSSARY_ID, name: 'General'};

export const NEW_SERIES_KEY = 'new';

export const seriesChoices = (ctx: NotesContext, note: Note | null): SeriesChoices => {
  const bg = ctx.bookGlossary;
  if (note !== null) {
    const list: SeriesChoice[] = [glossaryChoice(note.glossary)];
    if (bg?.series && bg.series.id !== note.glossary.id) {
      list.push(glossaryChoice(bg.series));
    }
    if (note.glossary.id !== GENERAL_GLOSSARY_ID) {
      list.push(glossaryChoice(GENERAL));
    }
    return {asking: false, choices: list, defaultKey: list[0].key, newName: ''};
  }
  if (bg === null || bg.assigned || ctx.suggestion === null) {
    const list = bg?.series ? [glossaryChoice(bg.series), glossaryChoice(GENERAL)] : [glossaryChoice(GENERAL)];
    return {asking: false, choices: list, defaultKey: list[0].key, newName: ''};
  }
  const {sameFolder, newName, fromFolder} = ctx.suggestion;
  const same = sameFolder.map(g => glossaryChoice(g));
  const others = ctx.glossaries
    .filter(g => g.id !== GENERAL_GLOSSARY_ID && !sameFolder.some(s => s.id === g.id))
    .map(g => glossaryChoice(g));
  const newSeries: SeriesChoice = {
    key: NEW_SERIES_KEY,
    label: t('notes.newSeries'),
    target: {kind: 'new-series', name: newName},
  };
  const none = glossaryChoice(GENERAL, t('notes.noSeries'));
  const defaultKey = same.length > 0 ? same[0].key : fromFolder ? NEW_SERIES_KEY : none.key;
  return {
    asking: true,
    choices: [...same, newSeries, none, ...others],
    defaultKey,
    newName,
  };
};
