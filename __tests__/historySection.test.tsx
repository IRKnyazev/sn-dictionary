// Settings → Lookup history (ADR-0011): the Kindle-format copy button.

jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable',
  StyleSheet: {create: (s: unknown) => s},
}));

import React from 'react';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import HistorySection, {kindleMessage} from '../src/ui/HistorySection';
import {setPopupActions, type PopupActions} from '../src/ui/popupController';
import type {KindleExportOutcome} from '../src/core/dict/sqlite/kindleVocab';

const actions = (exportKindleVocab?: () => Promise<KindleExportOutcome>): PopupActions => ({
  lookupThesaurus: async () => ({lang: 'en', omw: {synonyms: [], antonyms: []}}),
  addUserEntry: async () => undefined,
  relookup: async () => undefined,
  listDictPrefs: async () => [],
  setDictPrefs: async () => undefined,
  getKeepSources: async () => true,
  setKeepSources: async () => undefined,
  exportKindleVocab,
});

const render = (): ReactTestRenderer => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<HistorySection />);
  });
  return tree;
};

const button = (tree: ReactTestRenderer) =>
  tree.root.find(n => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === 'Make a Kindle copy');

const press = async (tree: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    button(tree).props.onPress();
    await Promise.resolve();
  });
};

const text = (tree: ReactTestRenderer): string => JSON.stringify(tree.toJSON());

describe('kindleMessage', () => {
  it('says how many lookups were copied, that there are none, or that it failed', () => {
    expect(kindleMessage({ok: true, words: 2, lookups: 3})).toBe('Saved 3 lookups to EXPORT/SnDict/Kindle/vocab.db');
    expect(kindleMessage({ok: false, reason: 'empty'})).toBe('No lookups recorded yet.');
    expect(kindleMessage({ok: false, reason: 'unavailable'})).toContain("isn't allowed to save files");
    expect(kindleMessage({ok: false, reason: 'failed'})).toBe("Couldn't make the copy.");
  });
});

describe('HistorySection', () => {
  it('is hidden when the copy is not wired', () => {
    setPopupActions(actions());
    expect(render().toJSON()).toBeNull();
  });

  it('makes the copy once at a time and shows the outcome', async () => {
    let finish!: (o: KindleExportOutcome) => void;
    const exportKindle = jest.fn(
      () => new Promise<KindleExportOutcome>(resolve => {
        finish = resolve;
      }),
    );
    setPopupActions(actions(exportKindle));
    const tree = render();
    expect(text(tree)).toContain('Lookup history');
    expect(text(tree)).toContain('Kindle Vocabulary Builder format');
    await press(tree);
    expect(text(tree)).toContain('Loading');
    expect(button(tree).props.accessibilityState).toEqual({busy: true});
    // A second tap while busy does nothing.
    await press(tree);
    expect(exportKindle).toHaveBeenCalledTimes(1);
    await act(async () => finish({ok: true, words: 1, lookups: 4}));
    expect(text(tree)).toContain('Saved 4 lookups');
    expect(text(tree)).not.toContain('Loading');

    exportKindle.mockImplementationOnce(() => Promise.reject(new Error('x')));
    await press(tree);
    await act(async () => undefined);
    expect(text(tree)).toContain("Couldn't make the copy.");
    expect(text(tree)).not.toContain('Saved 4');
  });

  it('ignores an outcome that arrives after the panel closed', async () => {
    let finish!: (o: KindleExportOutcome) => void;
    setPopupActions(
      actions(
        () =>
          new Promise<KindleExportOutcome>(resolve => {
            finish = resolve;
          }),
      ),
    );
    const tree = render();
    await press(tree);
    act(() => tree.unmount());
    await act(async () => finish({ok: false, reason: 'empty'}));
    expect(tree.toJSON()).toBeNull();
  });
});
