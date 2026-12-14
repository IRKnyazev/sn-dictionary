// Settings → Notes → Note types: rename, reorder, hide and add the types
// the note form offers (noteTypes.ts). Every change is stored at once
// (like the spoiler shield), not staged for the dictionary Save button.

import React, {useState} from 'react';
import {Pressable, Text, TextInput, View} from 'react-native';
import {
  DEFAULT_NOTE_TYPES,
  addType,
  moveType,
  renameType,
  setTypeHidden,
  shownTypes,
  type NoteType,
} from '../../core/notes/noteTypes';
import {isBuiltInCategory, type NoteCategory} from '../../core/notes/types';
import {t} from '../../i18n/i18n';
import {popupStyles as styles} from '../popupStyles';
import {labelOfType, saveNoteTypes, useNoteTypes} from './noteTypesStore';

// The defaults, keeping the reader's own types (hidden) so notes that use
// them keep their names.
export const resetTypes = (types: readonly NoteType[]): NoteType[] => [
  ...DEFAULT_NOTE_TYPES.map(type => ({...type})),
  ...types
    .filter(type => !isBuiltInCategory(type.key))
    .map(type => ({...type, hidden: true})),
];

export default function NoteTypesSection(): React.JSX.Element {
  const types = useNoteTypes(true);
  const [renaming, setRenaming] = useState<{key: NoteCategory; text: string} | null>(null);
  const [adding, setAdding] = useState('');
  const [failed, setFailed] = useState(false);

  const apply = (next: NoteType[] | null): void => {
    if (next === null) {
      return;
    }
    setFailed(false);
    saveNoteTypes(next).catch(() => setFailed(true));
  };

  const commitRename = (): void => {
    if (renaming !== null) {
      apply(renameType(types, renaming.key, renaming.text));
      setRenaming(null);
    }
  };

  const add = (): void => {
    const next = addType(types, adding);
    if (next !== null) {
      apply(next);
      setAdding('');
    }
  };

  const shown = shownTypes(types);
  const hidden = types.filter(type => type.hidden === true);

  return (
    <View>
      <Text style={styles.settingsToggleLabel}>{t('notes.types')}</Text>
      <Text style={styles.settingsToggleHint}>{t('notes.typesHint')}</Text>
      {shown.map((type, index) => {
        const label = labelOfType(type.key, types);
        const editing = renaming !== null && renaming.key === type.key;
        return (
          <View key={type.key} style={styles.dictRow}>
            {editing ? (
              <TextInput
                accessibilityLabel={`${t('notes.typeRename')}: ${label}`}
                style={[styles.addHeadwordInput, styles.typeRenameInput]}
                value={renaming.text}
                onChangeText={text => setRenaming({key: type.key, text})}
                onSubmitEditing={commitRename}
                autoFocus
              />
            ) : (
              <Text style={styles.dictName} numberOfLines={1}>
                {label}
              </Text>
            )}
            <View style={styles.dictRowControls}>
              {editing ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('popup.save')}: ${label}`}
                  onPress={commitRename}
                  style={styles.removeButton}>
                  <Text style={styles.removeButtonLabel}>{t('popup.save')}</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('notes.typeRename')}: ${label}`}
                  onPress={() => setRenaming({key: type.key, text: label})}
                  style={styles.removeButton}>
                  <Text style={styles.removeButtonLabel}>{t('notes.typeRename')}</Text>
                </Pressable>
              )}
              {index > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('settings.moveUp')}: ${label}`}
                  onPress={() => apply(moveType(types, type.key, -1))}
                  style={styles.dictArrowButton}>
                  <Text style={styles.dictArrowLabel}>↑</Text>
                </Pressable>
              ) : null}
              {index < shown.length - 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('settings.moveDown')}: ${label}`}
                  onPress={() => apply(moveType(types, type.key, 1))}
                  style={styles.dictArrowButton}>
                  <Text style={styles.dictArrowLabel}>↓</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('notes.typeHide')}: ${label}`}
                onPress={() => apply(setTypeHidden(types, type.key, true))}
                style={styles.removeButton}>
                <Text style={styles.removeButtonLabel}>{t('notes.typeHide')}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      {hidden.length > 0 ? (
        <View style={styles.settingsScopeRow}>
          <Text style={[styles.settingsToggleHint, styles.typeHiddenLabel]}>{t('notes.typesHidden')}</Text>
          {hidden.map(type => {
            const label = labelOfType(type.key, types);
            return (
              <Pressable
                key={type.key}
                accessibilityRole="button"
                accessibilityLabel={`+ ${label}`}
                onPress={() => apply(setTypeHidden(types, type.key, false))}
                style={styles.settingsScopeChip}>
                <Text style={styles.settingsScopeLabel}>{`+ ${label}`}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={styles.dictRow}>
        <TextInput
          accessibilityLabel={t('notes.typeNew')}
          placeholder={t('notes.typeNew')}
          style={[styles.addHeadwordInput, styles.typeRenameInput]}
          value={adding}
          onChangeText={setAdding}
          onSubmitEditing={add}
        />
        <View style={styles.dictRowControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('notes.typeAdd')}
            onPress={add}
            style={styles.removeButton}>
            <Text style={styles.removeButtonLabel}>{t('notes.typeAdd')}</Text>
          </Pressable>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('notes.typesReset')}
        onPress={() => apply(resetTypes(types))}
        style={styles.settingsInlineButton}>
        <Text style={styles.settingsInlineButtonLabel}>{t('notes.typesReset')}</Text>
      </Pressable>
      {failed ? (
        <Text accessibilityRole="alert" style={styles.settingsWarning}>
          {t('settings.saveFailed')}
        </Text>
      ) : null}
    </View>
  );
}
