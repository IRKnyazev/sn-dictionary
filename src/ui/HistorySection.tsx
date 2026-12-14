import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {getPopupActions} from './popupController';
import type {KindleExportOutcome} from '../core/dict/sqlite/kindleVocab';
import {popupStyles as styles} from './popupStyles';
import {t, tf} from '../i18n/i18n';

// Settings → Lookup history (ADR-0011): write a Kindle-format copy of the
// history (EXPORT/SnDict/Kindle/vocab.db) for flashcard tools made for
// Kindle's Vocabulary Builder. Hidden when the port isn't wired.

export const kindleMessage = (outcome: KindleExportOutcome): string => {
  if (outcome.ok) {
    return tf('history.kindleDone', {n: outcome.lookups});
  }
  // Unavailable: no shared storage, the one thing the user can change.
  return outcome.reason === 'empty'
    ? t('history.kindleEmpty')
    : outcome.reason === 'unavailable'
      ? t('files.noAccess')
      : t('history.kindleFailed');
};

export default function HistorySection(): React.JSX.Element | null {
  const exportKindle = getPopupActions()?.exportKindleVocab;
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const liveRef = React.useRef(true);
  React.useEffect(
    () => () => {
      liveRef.current = false;
    },
    [],
  );

  if (!exportKindle) {
    return null;
  }

  const run = (): void => {
    if (busy) {
      return;
    }
    setBusy(true);
    setMessage(null);
    exportKindle()
      .then(kindleMessage, () => t('history.kindleFailed'))
      .then(text => {
        if (liveRef.current) {
          setMessage(text);
          setBusy(false);
        }
      });
  };

  return (
    <View>
      <Text style={styles.settingsSectionTitle}>{t('history.title')}</Text>
      <View style={styles.exportActionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('history.kindle')}
          accessibilityState={{busy}}
          onPress={run}
          style={styles.exportButton}>
          <Text style={styles.exportButtonLabel}>{t('history.kindle')}</Text>
        </Pressable>
      </View>
      <Text style={styles.settingsToggleHint}>{t('history.kindleHint')}</Text>
      {busy ? <Text style={styles.loading}>{t('popup.loading')}</Text> : null}
      {message !== null ? (
        <Text accessibilityRole="alert" style={styles.exportSummary}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}
