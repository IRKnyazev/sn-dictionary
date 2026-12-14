// One of the user's notes in the popup (ADR-0013): which glossary it is
// in, its type, nicknames, summary, and the trail of where it was
// written, each page tappable to jump back there. Lines written later in
// this book than the current page stay hidden behind "Show" while the
// spoiler shield is on.

import React, {useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import type {Note, NoteEvent} from '../../core/notes/types';
import {GENERAL_GLOSSARY_ID} from '../../core/notes/types';
import type {NotesContext} from '../../core/notes/noteActions';
import {popupStyles as styles, scaled} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {eventText, pageLabel, splitTrail} from './trail';
import {t, tf} from '../../i18n/i18n';
import {labelOfType, useNoteTypes} from './noteTypesStore';

export type NoteCardProps = {
  note: Note;
  // Show the note's name (when several notes share the popup).
  showWord: boolean;
  showDivider: boolean;
  fontScale: number;
  // null while the reading context loads: the trail waits for it, so a
  // later line never flashes up before the shield knows the page.
  ctx: NotesContext | null;
  onAddLine?: (note: Note) => void;
  onEdit?: (note: Note) => void;
  onEditLine?: (note: Note, event: NoteEvent) => void;
  onDelete?: (note: Note) => void;
  onJump?: (event: NoteEvent) => void;
  onFind?: (note: Note) => void;
};

export const glossaryLabel = (glossary: {id: number; name: string}): string =>
  glossary.id === GENERAL_GLOSSARY_ID ? t('notes.general') : glossary.name;

const ActionButton = ({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}): React.JSX.Element => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={ns.button}>
    <Text style={ns.buttonLabel}>{label}</Text>
  </Pressable>
);

export const NoteCard = ({
  note,
  showWord,
  showDivider,
  fontScale,
  ctx,
  onAddLine,
  onEdit,
  onEditLine,
  onDelete,
  onJump,
  onFind,
}: NoteCardProps): React.JSX.Element => {
  const [revealed, setRevealed] = useState(false);
  const types = useNoteTypes();
  const editable = ctx !== null && ctx.available;
  const trail =
    ctx === null ? null : splitTrail(note.events, ctx.place, ctx.spoilerShield && !revealed);

  const renderEvent = (event: NoteEvent): React.JSX.Element => {
    const page = pageLabel(event, ctx?.place.book ?? null);
    const isLine = event.kind === 'note';
    return (
      <View key={event.id} style={ns.trailRow}>
        {page !== null && onJump !== undefined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tf('notes.goToPage', {n: (event.page as number) + 1})}
            onPress={() => onJump(event)}>
            <Text style={ns.trailPage}>{page}</Text>
          </Pressable>
        ) : (
          <Text style={ns.trailPageStatic}>{page ?? '·'}</Text>
        )}
        <Text style={isLine ? scaled(ns.trailText, fontScale) : ns.trailMeta}>
          {eventText(event)}
        </Text>
        {isLine && editable && onEditLine !== undefined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('notes.editLine')}
            onPress={() => onEditLine(note, event)}
            style={ns.trailEdit}>
            <Text style={ns.trailEditLabel}>✎</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.section, showDivider && styles.sectionDivider]}>
      <View style={ns.headerRow}>
        <Text style={styles.sourceBadge}>{glossaryLabel(note.glossary)}</Text>
        {note.category !== null ? (
          <Text style={ns.categoryChip}>{labelOfType(note.category, types)}</Text>
        ) : null}
      </View>
      {showWord ? <Text style={scaled(ns.word, fontScale)}>{note.word}</Text> : null}
      {note.aliases.length > 0 ? (
        <Text style={scaled(ns.also, fontScale)}>
          {`${t('notes.also')}: ${note.aliases.join(', ')}`}
        </Text>
      ) : null}
      {note.definition !== '' ? (
        <Text style={scaled(styles.definition, fontScale)}>{note.definition}</Text>
      ) : null}
      <View style={ns.trail}>
        {trail === null ? (
          <Text style={styles.loading}>{t('popup.loading')}</Text>
        ) : (
          <>
            {trail.shown.map(renderEvent)}
            {trail.hidden.length > 0 ? (
              <View style={ns.laterRow}>
                <Text style={ns.laterText}>
                  {tf('notes.laterLines', {n: trail.hidden.length})}
                </Text>
                <ActionButton label={t('notes.show')} onPress={() => setRevealed(true)} />
              </View>
            ) : null}
          </>
        )}
      </View>
      {editable || onFind !== undefined ? (
        <View style={ns.buttonRow}>
          {editable && onAddLine !== undefined ? (
            <ActionButton label={t('notes.addLine')} onPress={() => onAddLine(note)} />
          ) : null}
          {editable && onEdit !== undefined ? (
            <ActionButton label={t('notes.editNote')} onPress={() => onEdit(note)} />
          ) : null}
          {onFind !== undefined ? (
            <ActionButton label={t('notes.findInBook')} onPress={() => onFind(note)} />
          ) : null}
          {editable && onDelete !== undefined ? (
            <ActionButton label={t('common.delete')} onPress={() => onDelete(note)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
};
