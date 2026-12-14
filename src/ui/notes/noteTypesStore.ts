// The reader's note types for the UI: one shared copy, loaded from the
// notes actions and updated in place when Settings changes it, so the
// note form, the note cards and the glossary agree without each asking.
// Labels come from noteTypes.typeLabel with the translated built-in names.

import {useEffect, useState} from 'react';
import {DEFAULT_NOTE_TYPES, typeLabel, type NoteType} from '../../core/notes/noteTypes';
import type {NoteCategory} from '../../core/notes/types';
import {t, type StringId} from '../../i18n/i18n';
import {getPopupActions} from '../popupController';

let current: NoteType[] = DEFAULT_NOTE_TYPES.map(type => ({...type}));
let loaded = false;
const listeners = new Set<(types: NoteType[]) => void>();

const publish = (types: NoteType[]): void => {
  current = types;
  listeners.forEach(listener => listener(types));
};

// Read the list again (a missing action or a failure keeps the copy).
export const refreshNoteTypes = (): Promise<void> => {
  const read = getPopupActions()?.notes?.noteTypes;
  if (read === undefined) {
    return Promise.resolve();
  }
  return read()
    .then(types => {
      loaded = true;
      publish(types);
    })
    .catch(() => undefined);
};

// Show the new list at once and store it. Rejects when the store fails
// (the shown list stays: the next refresh corrects it).
export const saveNoteTypes = async (types: NoteType[]): Promise<void> => {
  publish(types);
  await getPopupActions()?.notes?.setNoteTypes?.(types);
};

// The list, kept current. `refresh` reads it again on mount (the form,
// the glossary and Settings); other users read it only the first time.
export const useNoteTypes = (refresh = false): NoteType[] => {
  const [types, setTypes] = useState<NoteType[]>(current);
  useEffect(() => {
    listeners.add(setTypes);
    setTypes(current);
    if (refresh || !loaded) {
      refreshNoteTypes();
    }
    return () => {
      listeners.delete(setTypes);
    };
  }, [refresh]);
  return types;
};

export const builtInTypeLabel = (key: NoteCategory): string => t(`notes.cat.${key}` as StringId);

export const labelOfType = (key: NoteCategory, types: readonly NoteType[]): string =>
  typeLabel(key, types, builtInTypeLabel);

export const __resetNoteTypesForTests = (): void => {
  current = DEFAULT_NOTE_TYPES.map(type => ({...type}));
  loaded = false;
  listeners.clear();
};
