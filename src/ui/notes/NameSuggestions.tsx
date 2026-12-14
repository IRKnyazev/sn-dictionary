// "Names you might want to note" (ADR-0013), in the glossary's This book
// view: capitalized names that recur on the pages read so far (never
// further on) and are not notes or nicknames yet. Tapping one opens the
// new-note form for it.
//
// The last finished scan is kept for the session, so coming back from a
// new note shows the list again (without the name just noted) instead
// of reading the pages again.

import React, {useEffect, useRef, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import type {BookSearch, NameProgress, NameScanHandle} from '../../core/notes/bookSearch';
import {cleanPageText} from '../../core/notes/pageText';
import {popupStyles as styles} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {t, tf} from '../../i18n/i18n';

let remembered: NameProgress | null = null;

export const __suggestTesting__ = {
  reset: (): void => {
    remembered = null;
  },
};

const Button = ({label, onPress}: {label: string; onPress: () => void}): React.JSX.Element => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={ns.button}>
    <Text style={ns.buttonLabel}>{label}</Text>
  </Pressable>
);

export default function NameSuggestions(props: {
  search: BookSearch;
  // The open book and the reader's page (0-based): a scan kept from
  // another book, or from before the reader moved on, is not shown.
  book: string | null;
  page: number | null;
  // Names and nicknames that already have notes.
  exclude: readonly string[];
  onPick: (name: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const kept =
    remembered !== null &&
    remembered.book === props.book &&
    (props.page === null || remembered.total === props.page + 1)
      ? remembered
      : null;
  const [progress, setProgress] = useState<NameProgress | null>(kept);
  const handle = useRef<NameScanHandle | null>(null);
  const live = useRef(true);

  const scan = (): void => {
    handle.current?.stop();
    const h = props.search.scanNames(props.exclude, p => {
      if (live.current) {
        setProgress(p);
      }
    });
    handle.current = h;
    h.done.then(result => {
      if (result.state === 'done') {
        remembered = result;
      }
    });
  };

  useEffect(() => {
    live.current = true;
    if (kept === null) {
      scan();
    }
    return () => {
      live.current = false;
      handle.current?.stop();
    };
    // Once per opening: a rescan is the user's to ask for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const excluded = new Set(props.exclude.map(e => cleanPageText(e).toLowerCase()));
  const names = (progress?.names ?? []).filter(n => !excluded.has(n.name.toLowerCase()));
  const searching = progress === null || progress.state === 'searching';

  return (
    <View>
      <Text style={styles.settingsSectionTitle}>{t('notes.suggest')}</Text>
      <Text style={ns.rowMeta}>{t('notes.suggestHint')}</Text>
      {searching ? (
        <View>
          <Text style={styles.loading}>
            {tf('notes.searching', {page: progress?.scanned ?? 0, total: progress?.total ?? 0})}
          </Text>
          <View style={ns.buttonRow}>
            <Button label={t('notes.stop')} onPress={() => handle.current?.stop()} />
          </View>
        </View>
      ) : progress.state === 'noText' ? (
        <Text style={ns.unavailable}>{t('notes.noText')}</Text>
      ) : progress.state === 'noPage' ? (
        <Text style={ns.unavailable}>{t('notes.noPage')}</Text>
      ) : names.length === 0 ? (
        <Text style={ns.unavailable}>{t('notes.noSuggestions')}</Text>
      ) : (
        names.map(n => (
          <Pressable
            key={n.name}
            accessibilityRole="button"
            accessibilityLabel={n.name}
            onPress={() => props.onPick(n.name)}
            style={ns.glossaryRow}>
            <Text style={ns.rowTitle}>{`${n.name}  ${tf('notes.timesSeen', {n: n.count})}`}</Text>
          </Pressable>
        ))
      )}
      <View style={ns.buttonRow}>
        {!searching ? <Button label={t('notes.scan')} onPress={scan} /> : null}
        <Button label={t('settings.back')} onPress={props.onClose} />
      </View>
    </View>
  );
}
