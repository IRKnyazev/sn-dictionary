// Find in book (ADR-0013): where a name and its nicknames appear in the
// open document. The first mention comes first; the rest are split into
// earlier pages, this page and later pages. While the spoiler shield is
// on, later pages show only as a count until "Show".

import React, {useEffect, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import type {BookSearch, FindProgress, PageHit} from '../../core/notes/bookSearch';
import {popupStyles as styles, scaled} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {t, tf} from '../../i18n/i18n';

// Rows shown per group before "{n} more pages".
export const ROW_LIMIT = 30;

export type FindGroups = {
  earlier: PageHit[];
  here: PageHit[];
  later: PageHit[];
};

// Split hits around the reader's page. With no known page, every hit is
// "earlier" (shown, never shielded).
export const groupHits = (hits: readonly PageHit[], current: number | null): FindGroups => ({
  earlier: hits.filter(h => current === null || h.page < current),
  here: current === null ? [] : hits.filter(h => h.page === current),
  later: current === null ? [] : hits.filter(h => h.page > current),
});

export const mentionCount = (hits: readonly PageHit[]): number =>
  hits.reduce((n, h) => n + h.count, 0);

type Props = {
  search: BookSearch;
  // The name first, then nicknames.
  terms: readonly string[];
  shield: boolean;
  fontScale: number;
  onJump: (page: number) => void;
  onClose: () => void;
};

const PageButton = ({page, onJump}: {page: number; onJump: (page: number) => void}): React.JSX.Element => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={tf('notes.goToPage', {n: page + 1})}
    onPress={() => onJump(page)}>
    <Text style={ns.trailPage}>{tf('notes.page', {n: page + 1})}</Text>
  </Pressable>
);

const Button = ({label, onPress}: {label: string; onPress: () => void}): React.JSX.Element => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={ns.button}>
    <Text style={ns.buttonLabel}>{label}</Text>
  </Pressable>
);

export const FindPanel = ({search, terms, shield, fontScale, onJump, onClose}: Props): React.JSX.Element => {
  const [progress, setProgress] = useState<FindProgress | null>(null);
  const [stop, setStop] = useState<(() => void) | null>(null);
  const [showLater, setShowLater] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const key = terms.join('\n');

  useEffect(() => {
    let live = true;
    const handle = search.find(key.split('\n'), p => {
      if (live) {
        setProgress(p);
      }
    });
    setStop(() => handle.stop);
    handle.done.then(() => {
      if (live) {
        setStop(null);
      }
    });
    return () => {
      live = false;
      handle.stop();
    };
  }, [search, key]);

  const renderRows = (group: string, hits: PageHit[]): React.JSX.Element => {
    const all = expanded[group] === true;
    const shown = all ? hits : hits.slice(0, ROW_LIMIT);
    return (
      <View>
        {shown.map(h => (
          <View key={h.page} style={ns.trailRow}>
            <PageButton page={h.page} onJump={onJump} />
            <Text style={scaled(ns.trailText, fontScale)}>
              {h.count > 1 ? `×${h.count}  ${h.snippet}` : h.snippet}
            </Text>
          </View>
        ))}
        {hits.length > shown.length ? (
          <Button
            label={tf('notes.morePages', {n: hits.length - shown.length})}
            onPress={() => setExpanded(e => ({...e, [group]: true}))}
          />
        ) : null}
      </View>
    );
  };

  const renderResults = (p: FindProgress): React.JSX.Element | null => {
    if (p.state === 'noText') {
      return <Text style={ns.unavailable}>{t('notes.noText')}</Text>;
    }
    if (p.hits.length === 0) {
      return p.state === 'done' ? <Text style={ns.unavailable}>{t('notes.noMentions')}</Text> : null;
    }
    const groups = groupHits(p.hits, p.current);
    const first = p.hits[0].page;
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tf('notes.goToPage', {n: first + 1})}
          onPress={() => onJump(first)}>
          <Text style={ns.question}>{tf('notes.firstMention', {n: first + 1})}</Text>
        </Pressable>
        {groups.earlier.length > 0 ? (
          <View style={ns.trail}>
            {p.current !== null ? <Text style={styles.addFieldLabel}>{t('notes.earlierPages')}</Text> : null}
            {renderRows('earlier', groups.earlier)}
          </View>
        ) : null}
        {groups.here.length > 0 ? (
          <View style={ns.trail}>
            <Text style={styles.addFieldLabel}>{t('notes.thisPage')}</Text>
            {renderRows('here', groups.here)}
          </View>
        ) : null}
        {groups.later.length > 0 ? (
          <View style={ns.trail}>
            <View style={ns.laterRow}>
              <Text style={ns.laterText}>{tf('notes.laterPages', {n: groups.later.length})}</Text>
              {shield && !showLater ? <Button label={t('notes.show')} onPress={() => setShowLater(true)} /> : null}
            </View>
            {!shield || showLater ? renderRows('later', groups.later) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.section}>
      <Text style={ns.formTitle}>{`${t('notes.findInBook')}: ${terms.join(', ')}`}</Text>
      {progress === null ? (
        <Text style={styles.loading}>{t('popup.loading')}</Text>
      ) : (
        <>
          {progress.state === 'searching' ? (
            <Text style={ns.hint}>
              {tf('notes.searching', {page: progress.scanned, total: progress.total})}
            </Text>
          ) : progress.state !== 'noText' && progress.hits.length > 0 ? (
            <Text style={ns.hint}>{tf('notes.found', {n: mentionCount(progress.hits)})}</Text>
          ) : null}
          {renderResults(progress)}
        </>
      )}
      <View style={ns.buttonRow}>
        {stop !== null && progress?.state !== 'noText' ? (
          <Button label={t('notes.stop')} onPress={() => stop()} />
        ) : null}
        <Button label={t('settings.back')} onPress={onClose} />
      </View>
    </View>
  );
};
