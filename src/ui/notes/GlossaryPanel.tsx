// The glossary browser (ADR-0013), opened from the sidebar Glossary
// button: every note in the open book's series and General ("This
// book"), or in every glossary ("All"), with a search over names and
// nicknames, a type filter and three sorts. Tapping a row opens the
// note. The open book's series can be changed here, a series renamed or
// (once empty) deleted, and any glossary exported to Markdown and CSV.
// In a document, "Names you might want to note" lists recurring names
// from the pages read so far.
//
// The view (scope, search, type, sort) is remembered for the session,
// so coming back from a note finds the list as it was left.

import React, {useEffect, useState} from 'react';
import {Pressable, ScrollView, Text, TextInput, View} from 'react-native';
import {getPopupActions, showNewNoteFromGlossary, showNoteFromGlossary} from '../popupController';
import type {ExportOutcome, GlossaryData, NoteOutcome, NoteTarget} from '../../core/notes/noteActions';
import {
  GENERAL_GLOSSARY_ID,
  NOTE_CATEGORIES,
  type Glossary,
  type GlossaryInfo,
  type NoteCategory,
  type NoteSummary,
} from '../../core/notes/types';
import {describeExport, type ExportLabels} from '../../core/notes/exportGlossary';
import {DEFAULT_NOTE_TYPES, shownTypes, type NoteType} from '../../core/notes/noteTypes';
import {labelOfType, useNoteTypes} from './noteTypesStore';
import {popupStyles as styles} from '../popupStyles';
import {noteStyles as ns} from './noteStyles';
import {Chip} from './NoteForm';
import {glossaryLabel} from './NoteCard';
import {
  DEFAULT_VIEW,
  filterNotes,
  groupByGlossary,
  type GlossarySort,
  type GlossaryViewState,
} from './glossaryView';
import NameSuggestions from './NameSuggestions';
import {t, tf} from '../../i18n/i18n';

// Rows shown before "{n} more".
export const GLOSSARY_ROW_LIMIT = 50;

let rememberedView: GlossaryViewState = DEFAULT_VIEW;

export const __glossaryTesting__ = {
  reset: (): void => {
    rememberedView = DEFAULT_VIEW;
  },
};

// The message for a failed series change.
export const seriesMessage = (outcome: NoteOutcome | null): string | null => {
  if (outcome === null || outcome.ok) {
    return null;
  }
  switch (outcome.reason) {
    case 'exists':
      return t('notes.seriesExists');
    case 'empty-name':
      return t('notes.emptyName');
    case 'too-long':
      return t('notes.tooLong');
    case 'not-empty':
      return t('notes.seriesNotEmpty');
    default:
      return t('notes.unavailable');
  }
};

// The words of an exported glossary, in the user's language.
export const exportLabels = (title: string, types: readonly NoteType[] = DEFAULT_NOTE_TYPES): ExportLabels => ({
  title,
  categories: Object.fromEntries(
    [...new Set([...NOTE_CATEGORIES, ...types.map(type => type.key)])].map(key => [key, labelOfType(key, types)]),
  ),
  typeOrder: types.map(type => type.key),
  uncategorized: t('notes.notes'),
  nicknames: t('notes.nicknames'),
  page: n => tf('notes.page', {n}),
  empty: t('notes.empty'),
});

// Where an export went, or why it didn't.
export const exportMessage = (outcome: ExportOutcome): string => {
  if (outcome.ok) {
    return tf('notes.exported', {path: describeExport(outcome.paths)});
  }
  if (outcome.saved !== undefined) {
    return tf('notes.exportPartial', {path: describeExport(outcome.saved)});
  }
  return outcome.reason === 'noAccess' ? t('files.noAccess') : t('notes.exportFailed');
};

const Button = ({label, onPress}: {label: string; onPress: () => void}): React.JSX.Element => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={ns.button}>
    <Text style={ns.buttonLabel}>{label}</Text>
  </Pressable>
);

const SORTS: Array<{key: GlossarySort; label: () => string}> = [
  {key: 'az', label: () => t('notes.sortAZ')},
  {key: 'recent', label: () => t('notes.sortRecent')},
  {key: 'page', label: () => t('notes.sortFirstPage')},
];

// The book-series chooser: "No series" (General), each series, or a new one.
type SeriesChoice = {key: string; target: NoteTarget};

export default function GlossaryPanel(props: {
  maximized?: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const notes = getPopupActions()?.notes ?? null;
  const bookSearch = getPopupActions()?.bookSearch ?? null;
  // Name suggestions need page text: a document, not a handwritten note.
  const [findable, setFindable] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [view, setViewState] = useState<GlossaryViewState>(rememberedView);
  const [data, setData] = useState<GlossaryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [showAll, setShowAll] = useState(false);
  // Series editing: the book-series chooser, a rename, and the last error.
  const [choosing, setChoosing] = useState<string | null>(null);
  const [newSeriesName, setNewSeriesName] = useState('');
  const [renaming, setRenaming] = useState<{id: number; name: string} | null>(null);
  const [message, setMessage] = useState<{at: string; text: string} | null>(null);
  // The reader's types: the shown ones, then any hidden or unlisted type
  // a note in view still has (so a filter never strands a note).
  const types = useNoteTypes(true);
  const typeChips: NoteCategory[] = [
    ...new Set([
      ...shownTypes(types).map(type => type.key),
      ...(data?.notes ?? []).map(n => n.category).filter((c): c is NoteCategory => c !== null),
      ...(view.type !== null ? [view.type] : []),
    ]),
  ];

  const setView = (change: Partial<GlossaryViewState>): void => {
    const next = {...view, ...change};
    rememberedView = next;
    setViewState(next);
    setShowAll(false);
  };

  useEffect(() => {
    if (notes === null) {
      return;
    }
    let live = true;
    notes
      .glossary(view.scope)
      .then(d => {
        if (live) {
          setData(d);
          setFailed(false);
        }
      })
      .catch(() => {
        if (live) {
          setFailed(true);
        }
      });
    return () => {
      live = false;
    };
  }, [notes, view.scope, reload]);

  useEffect(() => {
    let live = true;
    bookSearch
      ?.canSearch()
      .then(can => {
        if (live) {
          setFindable(can);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bookSearch]);

  const refresh = (): void => {
    setMessage(null);
    setReload(n => n + 1);
  };

  const open = (id: number): void => {
    notes
      ?.noteResult({id})
      .then(result => {
        if (result !== null) {
          showNoteFromGlossary(result);
        } else {
          refresh();
        }
      })
      .catch(() => refresh());
  };

  // Run a series change; on success reload, else show why at `at`.
  const change = (at: string, run: () => Promise<NoteOutcome>, after: () => void): void => {
    run()
      .then(outcome => {
        const text = seriesMessage(outcome);
        if (text === null) {
          after();
          refresh();
        } else {
          setMessage({at, text});
        }
      })
      .catch(() => setMessage({at, text: t('notes.unavailable')}));
  };

  // Export a glossary; say where it went (or that it failed) at `at`.
  // One at a time: a large glossary takes a while to read.
  const exportGlossary = (at: string, g: Glossary): void => {
    if (exporting) {
      return;
    }
    setExporting(true);
    setMessage({at, text: t('notes.exporting')});
    (notes as NonNullable<typeof notes>)
      .exportGlossary(g.id, exportLabels(glossaryLabel(g), types))
      .then(exportMessage, () => t('notes.exportFailed'))
      .then(text => {
        setMessage({at, text});
        setExporting(false);
      });
  };

  const renderRow = (n: NoteSummary): React.JSX.Element => {
    const meta = [
      n.category !== null ? labelOfType(n.category, types) : null,
      n.firstPage !== null && view.scope === 'book' ? tf('notes.page', {n: n.firstPage + 1}) : null,
    ].filter((x): x is string => x !== null);
    return (
      <Pressable
        key={n.id}
        accessibilityRole="button"
        accessibilityLabel={n.word}
        onPress={() => open(n.id)}
        style={ns.glossaryRow}>
        <Text style={ns.rowTitle}>{n.word}</Text>
        {meta.length > 0 ? <Text style={ns.rowMeta}>{meta.join(' · ')}</Text> : null}
        {n.aliases.length > 0 ? (
          <Text style={ns.rowMeta}>{`${t('notes.also')}: ${n.aliases.join(', ')}`}</Text>
        ) : null}
        {n.definition !== '' ? (
          <Text style={ns.rowSummary} numberOfLines={2}>
            {n.definition}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  const renderBookSeries = (d: GlossaryData): React.JSX.Element | null => {
    const book = d.ctx.place.book;
    if (book === null || !d.ctx.available) {
      return null;
    }
    const series = d.ctx.bookGlossary?.series ?? null;
    const others = d.ctx.glossaries.filter(g => g.id !== GENERAL_GLOSSARY_ID);
    const choices: SeriesChoice[] = [
      {key: 'g1', target: {kind: 'glossary', id: GENERAL_GLOSSARY_ID}},
      ...others.map(g => ({key: `g${g.id}`, target: {kind: 'glossary', id: g.id} as NoteTarget})),
      {key: 'new', target: {kind: 'new-series', name: newSeriesName}},
    ];
    const label = (c: SeriesChoice): string =>
      c.key === 'g1'
        ? t('notes.noSeries')
        : c.key === 'new'
          ? t('notes.newSeries')
          : (others.find(g => `g${g.id}` === c.key) as GlossaryInfo).name;
    return (
      <View style={ns.trail}>
        <Text style={ns.rowMeta}>
          {`${t('notes.thisBook')} — ${t('notes.series')}: ${series?.name ?? t('notes.noSeries')}`}
        </Text>
        {choosing === null ? (
          <View>
            <View style={ns.buttonRow}>
              <Button
                label={t('notes.changeSeries')}
                onPress={() => {
                  setChoosing(series === null ? 'g1' : `g${series.id}`);
                  setNewSeriesName('');
                  setMessage(null);
                }}
              />
              <Button
                label={t('notes.export')}
                onPress={() => exportGlossary('bookExport', series ?? {id: GENERAL_GLOSSARY_ID, name: ''})}
              />
            </View>
            {message?.at === 'bookExport' ? <Text style={styles.addError}>{message.text}</Text> : null}
          </View>
        ) : (
          <View>
            <View style={ns.chipRow}>
              {choices.map(c => (
                <Chip key={c.key} label={label(c)} active={choosing === c.key} onPress={() => setChoosing(c.key)} />
              ))}
            </View>
            {choosing === 'new' ? (
              <TextInput
                accessibilityLabel={t('notes.seriesName')}
                style={[styles.addHeadwordInput, ns.seriesNameInput]}
                value={newSeriesName}
                onChangeText={setNewSeriesName}
              />
            ) : null}
            {message?.at === 'book' ? <Text style={styles.addError}>{message.text}</Text> : null}
            <View style={ns.buttonRow}>
              <Button
                label={t('popup.save')}
                onPress={() => {
                  const chosen = choices.find(c => c.key === choosing) as SeriesChoice;
                  change('book', () => (notes as NonNullable<typeof notes>).setBookSeries(chosen.target), () => setChoosing(null));
                }}
              />
              <Button label={t('common.cancel')} onPress={() => setChoosing(null)} />
            </View>
          </View>
        )}
      </View>
    );
  };

  const renderGroupHeader = (g: GlossaryInfo): React.JSX.Element => {
    const at = `g${g.id}`;
    const editable = g.id !== GENERAL_GLOSSARY_ID;
    return (
      <View style={ns.groupHeader}>
        {renaming?.id === g.id ? (
          <View>
            <TextInput
              accessibilityLabel={t('notes.seriesName')}
              style={styles.addHeadwordInput}
              value={renaming.name}
              onChangeText={name => setRenaming({id: g.id, name})}
            />
            <View style={ns.buttonRow}>
              <Button
                label={t('popup.save')}
                onPress={() =>
                  change(at, () => (notes as NonNullable<typeof notes>).renameSeries(g.id, renaming.name), () => setRenaming(null))
                }
              />
              <Button label={t('common.cancel')} onPress={() => setRenaming(null)} />
            </View>
          </View>
        ) : (
          <Text style={ns.groupTitle}>{glossaryLabel(g)}</Text>
        )}
        <Text style={ns.rowMeta}>
          {`${tf('notes.noteCount', {n: g.noteCount})} · ${tf('notes.books', {n: g.books.length})}`}
        </Text>
        {renaming?.id !== g.id ? (
          <View style={ns.buttonRow}>
            {editable ? (
              <Button
                label={t('notes.rename')}
                onPress={() => {
                  setRenaming({id: g.id, name: g.name});
                  setMessage(null);
                }}
              />
            ) : null}
            {editable ? (
              <Button
                label={t('notes.deleteSeries')}
                onPress={() => change(at, () => (notes as NonNullable<typeof notes>).deleteSeries(g.id), () => undefined)}
              />
            ) : null}
            <Button label={t('notes.export')} onPress={() => exportGlossary(at, g)} />
          </View>
        ) : null}
        {message?.at === at ? <Text style={styles.addError}>{message.text}</Text> : null}
      </View>
    );
  };

  const renderList = (d: GlossaryData): React.JSX.Element => {
    const shown = filterNotes(d.notes, view);
    const filtered = view.query.trim() !== '' || view.type !== null;
    if (view.scope === 'all') {
      const groups = groupByGlossary(d.ctx.glossaries, shown, filtered);
      let budget = showAll ? Number.MAX_SAFE_INTEGER : GLOSSARY_ROW_LIMIT;
      let hidden = 0;
      return (
        <View>
          {groups.map(g => {
            const rows = g.notes.slice(0, Math.max(0, budget));
            budget -= rows.length;
            hidden += g.notes.length - rows.length;
            return (
              <View key={g.glossary.id}>
                {renderGroupHeader(g.glossary)}
                {rows.map(renderRow)}
              </View>
            );
          })}
          {shown.length === 0 ? (
            <Text style={ns.unavailable}>{filtered ? t('notes.noMatches') : t('notes.empty')}</Text>
          ) : null}
          {hidden > 0 ? <Button label={tf('notes.more', {n: hidden})} onPress={() => setShowAll(true)} /> : null}
        </View>
      );
    }
    const rows = showAll ? shown : shown.slice(0, GLOSSARY_ROW_LIMIT);
    return (
      <View>
        {rows.map(renderRow)}
        {shown.length === 0 ? (
          <Text style={ns.unavailable}>
            {filtered && d.notes.length > 0 ? t('notes.noMatches') : t('notes.empty')}
          </Text>
        ) : null}
        {shown.length > rows.length ? (
          <Button label={tf('notes.more', {n: shown.length - rows.length})} onPress={() => setShowAll(true)} />
        ) : null}
      </View>
    );
  };

  const renderBody = (): React.JSX.Element => {
    if (notes === null || failed) {
      return <Text style={ns.unavailable}>{t('notes.unavailable')}</Text>;
    }
    if (data === null) {
      return <Text style={styles.loading}>{t('popup.loading')}</Text>;
    }
    const book = data.ctx.place.book;
    if (view.scope === 'book' && book !== null && view.suggest === book && findable && bookSearch !== null) {
      return (
        <NameSuggestions
          search={bookSearch}
          book={book}
          page={data.ctx.place.page}
          exclude={data.notes.flatMap(n => [n.word, ...n.aliases])}
          onPick={showNewNoteFromGlossary}
          onClose={() => setView({suggest: null})}
        />
      );
    }
    return (
      <View>
        {!data.ctx.available ? <Text style={ns.unavailable}>{t('notes.unavailable')}</Text> : null}
        <View style={ns.chipRow}>
          <Chip label={t('notes.thisBook')} active={view.scope === 'book'} onPress={() => setView({scope: 'book'})} />
          <Chip label={t('notes.allSeries')} active={view.scope === 'all'} onPress={() => setView({scope: 'all'})} />
        </View>
        {view.scope === 'book' ? renderBookSeries(data) : null}
        {view.scope === 'book' && findable && data.ctx.available ? (
          <View style={ns.buttonRow}>
            <Button label={t('notes.suggest')} onPress={() => setView({suggest: data.ctx.place.book})} />
          </View>
        ) : null}
        <TextInput
          accessibilityLabel={t('notes.search')}
          placeholder={t('notes.search')}
          style={[styles.addHeadwordInput, ns.searchInput]}
          value={view.query}
          onChangeText={query => setView({query})}
        />
        <Text style={styles.addFieldLabel}>{t('notes.type')}</Text>
        <View style={ns.chipRow}>
          <Chip label={t('notes.allTypes')} active={view.type === null} onPress={() => setView({type: null})} />
          {typeChips.map(c => (
            <Chip key={c} label={labelOfType(c, types)} active={view.type === c} onPress={() => setView({type: c})} />
          ))}
        </View>
        <View style={ns.chipRow}>
          {SORTS.filter(s => s.key !== 'page' || view.scope === 'book').map(s => (
            <Chip key={s.key} label={s.label()} active={view.sort === s.key} onPress={() => setView({sort: s.key})} />
          ))}
        </View>
        {renderList(data)}
      </View>
    );
  };

  return (
    <View style={props.maximized ? [styles.card, styles.cardMaximized] : styles.card}>
      <View style={styles.settingsHeaderRow}>
        <Text style={styles.settingsTitle}>{t('notes.glossary')}</Text>
        <View style={styles.settingsHeaderActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('popup.close')}
            onPress={props.onClose}
            style={styles.settingsBackButton}>
            <Text style={styles.settingsBackLabel}>{t('popup.close')}</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView style={styles.settingsBody}>{renderBody()}</ScrollView>
    </View>
  );
}
