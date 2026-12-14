// Add a page-stamped line to a note, or correct one (ADR-0013). The
// quick way to update a note while reading: one field, the page is
// filled in.

import React, {useState} from 'react';
import {Pressable, Text, TextInput, View} from 'react-native';
import type {NoteOutcome, NotesContext} from '../../core/notes/noteActions';
import type {Note, NoteEvent} from '../../core/notes/types';
import {popupStyles as styles} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {outcomeMessage} from './NoteForm';
import {t, tf} from '../../i18n/i18n';

export type LineFormProps = {
  ctx: NotesContext;
  note: Note;
  // The line being corrected; absent for a new line.
  event?: NoteEvent;
  onSave: (text: string) => Promise<NoteOutcome>;
  onSaved: () => void;
  onCancel: () => void;
};

export const LineForm = ({
  ctx,
  note,
  event,
  onSave,
  onSaved,
  onCancel,
}: LineFormProps): React.JSX.Element => {
  const [text, setText] = useState(event?.text ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const page = event === undefined ? ctx.place.page : event.page;
  const title =
    (event === undefined ? t('notes.addLine') : t('notes.editLine')) +
    (page === null ? '' : ` · ${tf('notes.page', {n: page + 1})}`);

  const save = (): void => {
    if (saving) {
      return;
    }
    if (event === undefined && text.trim() === '') {
      setError(t('notes.emptyLine'));
      return;
    }
    setError(null);
    setSaving(true);
    onSave(text)
      .then(outcome => {
        setSaving(false);
        if (outcome.ok) {
          onSaved();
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
      <Text style={ns.formTitle}>{note.word}</Text>
      <Text style={styles.addFieldLabel}>{title}</Text>
      <TextInput
        accessibilityLabel={t('notes.line')}
        style={styles.addBodyInput}
        value={text}
        onChangeText={setText}
        multiline
        autoFocus
      />
      {event !== undefined ? <Text style={ns.hint}>{t('notes.lineHint')}</Text> : null}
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
