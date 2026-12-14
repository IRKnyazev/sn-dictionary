// Add or edit a note (ADR-0013): name, nicknames, type, summary, and
// where to save it. For a book never asked about, "Save in" becomes the
// ask-once series question.

import React, {useState} from 'react';
import {Pressable, Text, TextInput, View} from 'react-native';
import type {NoteDraft, NoteOutcome, NotesContext} from '../../core/notes/noteActions';
import type {Note, NoteCategory} from '../../core/notes/types';
import {shownTypes} from '../../core/notes/noteTypes';
import {labelOfType, useNoteTypes} from './noteTypesStore';
import {popupStyles as styles} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {NEW_SERIES_KEY, seriesChoices} from './seriesChoices';
import {t} from '../../i18n/i18n';

export type NoteFormProps = {
  ctx: NotesContext;
  // null for a new note.
  note: Note | null;
  // Name to start a new note with (the cleaned selection).
  seedWord: string;
  // The selected text, for the anchor sentence.
  term: string;
  onSave: (draft: NoteDraft) => Promise<NoteOutcome>;
  onSaved: (word: string) => void;
  onCancel: () => void;
};

// The message for a failed save.
export const outcomeMessage = (outcome: NoteOutcome | null): string | null => {
  if (outcome === null || outcome.ok) {
    return null;
  }
  switch (outcome.reason) {
    case 'empty-name':
      return t('notes.emptyName');
    case 'empty-line':
      return t('notes.emptyLine');
    case 'too-long':
      return t('notes.tooLong');
    case 'exists':
      return t('notes.exists');
    case 'unavailable':
    case 'no-db':
      return t('notes.unavailable');
    default:
      return t('popup.addFailedError');
  }
};

export const Chip = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}): React.JSX.Element => (
  <Pressable
    accessibilityRole="radio"
    accessibilityLabel={label}
    accessibilityState={{selected: active}}
    onPress={onPress}
    style={[ns.chip, active && ns.chipActive]}>
    <Text style={[ns.chipLabel, active && ns.chipLabelActive]}>{label}</Text>
  </Pressable>
);

export const NoteForm = ({
  ctx,
  note,
  seedWord,
  term,
  onSave,
  onSaved,
  onCancel,
}: NoteFormProps): React.JSX.Element => {
  const plan = seriesChoices(ctx, note);
  const [word, setWord] = useState(note?.word ?? seedWord);
  const [aliases, setAliases] = useState(note?.aliases.join(', ') ?? '');
  const [category, setCategory] = useState<NoteCategory | null>(note?.category ?? null);
  const [definition, setDefinition] = useState(note?.definition ?? '');
  const [choiceKey, setChoiceKey] = useState(plan.defaultKey);
  const [seriesName, setSeriesName] = useState(plan.newName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The reader's shown types, and the note's own type even when hidden,
  // so editing a note never drops its type.
  const types = useNoteTypes(true);
  const typeChips: NoteCategory[] = [
    ...new Set([
      ...shownTypes(types).map(type => type.key),
      ...(note?.category != null ? [note.category] : []),
    ]),
  ];

  const save = (): void => {
    if (saving) {
      return;
    }
    if (word.trim() === '') {
      setError(t('notes.emptyName'));
      return;
    }
    const choice = plan.choices.find(c => c.key === choiceKey) ?? plan.choices[0];
    const target =
      choice.key === NEW_SERIES_KEY ? {kind: 'new-series' as const, name: seriesName} : choice.target;
    if (target.kind === 'new-series' && target.name.trim() === '') {
      setError(t('notes.emptyName'));
      return;
    }
    setError(null);
    setSaving(true);
    onSave({
      id: note?.id ?? null,
      word,
      definition,
      aliases,
      category,
      target,
      assignBook: plan.asking,
      term,
    })
      .then(outcome => {
        setSaving(false);
        if (outcome.ok) {
          onSaved(outcome.word ?? word.trim());
        } else {
          setError(outcomeMessage(outcome));
        }
      })
      .catch(() => {
        setSaving(false);
        setError(t('popup.addFailedError'));
      });
  };

  return (
    <View style={styles.addForm}>
      <Text style={ns.formTitle}>{note === null ? t('notes.addNote') : t('notes.editNote')}</Text>
      <Text style={styles.addFieldLabel}>{t('notes.name')}</Text>
      <TextInput
        accessibilityLabel={t('notes.name')}
        style={styles.addHeadwordInput}
        value={word}
        onChangeText={setWord}
      />
      <Text style={styles.addFieldLabel}>{t('notes.nicknames')}</Text>
      <TextInput
        accessibilityLabel={t('notes.nicknames')}
        style={styles.addHeadwordInput}
        value={aliases}
        onChangeText={setAliases}
      />
      <Text style={ns.hint}>{t('notes.nicknamesHint')}</Text>
      <Text style={styles.addFieldLabel}>{t('notes.type')}</Text>
      <View style={ns.chipRow}>
        <Chip label={t('notes.typeNone')} active={category === null} onPress={() => setCategory(null)} />
        {typeChips.map(c => (
          <Chip key={c} label={labelOfType(c, types)} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>
      <Text style={styles.addFieldLabel}>{t('notes.summary')}</Text>
      <TextInput
        accessibilityLabel={t('notes.summary')}
        style={styles.addBodyInput}
        value={definition}
        onChangeText={setDefinition}
        multiline
      />
      {plan.choices.length > 1 || plan.asking ? (
        <>
          <Text style={plan.asking ? ns.question : styles.addFieldLabel}>
            {plan.asking ? t('notes.whichSeries') : t('notes.saveIn')}
          </Text>
          <View style={ns.chipRow}>
            {plan.choices.map(c => (
              <Chip key={c.key} label={c.label} active={choiceKey === c.key} onPress={() => setChoiceKey(c.key)} />
            ))}
          </View>
          {choiceKey === NEW_SERIES_KEY ? (
            <TextInput
              accessibilityLabel={t('notes.seriesName')}
              style={[styles.addHeadwordInput, ns.seriesNameInput]}
              value={seriesName}
              onChangeText={setSeriesName}
            />
          ) : null}
        </>
      ) : null}
      {error !== null ? <Text style={styles.addError}>{error}</Text> : null}
      <View style={ns.buttonRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('popup.save')}
          accessibilityState={{disabled: saving}}
          onPress={save}
          style={[ns.button, saving && ns.buttonDisabled]}>
          <Text style={[ns.buttonLabel, saving && ns.buttonLabelDisabled]}>{t('popup.save')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          onPress={onCancel}
          style={ns.button}>
          <Text style={ns.buttonLabel}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
    </View>
  );
};
