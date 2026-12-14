import {withLookupFallback} from '../src/core/dict/fallbackLookup';
import {createMultiDictLookup} from '../src/core/dict/multiDictLookup';
import type {
  DictEntry,
  DictLookup,
  DictSource,
  LookupResult,
} from '../src/core/lookup';

const entry = (word: string, definition: string): DictEntry => ({
  word,
  definition,
  format: 'plain',
});

// A source that knows a fixed set of headwords (matched case-insensitively,
// as the SQLite sources do through normalizeKey).
const stubSource = (name: string, table: Record<string, string>): DictSource => ({
  name,
  lookup: jest.fn(async (word: string) => {
    const def = table[word.trim().toLowerCase()];
    return def ? entry(word.trim().toLowerCase(), def) : null;
  }),
});

const fanOut = (table: Record<string, string>) => {
  const source = stubSource('WordNet', table);
  return {source, lookup: withLookupFallback(createMultiDictLookup([source]))};
};

const queried = (source: DictSource): string[] =>
  (source.lookup as jest.Mock).mock.calls.map(call => call[0]);

describe('withLookupFallback', () => {
  test('an exact hit is returned untouched and nothing else is tried', async () => {
    const {source, lookup} = fanOut({dog: 'an animal'});
    const result = await lookup.lookup('dog');
    expect(result).toEqual({
      queriedFor: 'dog',
      hits: [{source: 'WordNet', entry: entry('dog', 'an animal')}],
      loading: [],
    });
    expect(queried(source)).toEqual(['dog']);
  });

  test('a word that has candidates still wins on its own entry', async () => {
    const {source, lookup} = fanOut({dogs: 'a card game', dog: 'an animal'});
    const seen: LookupResult[] = [];
    const result = await lookup.lookup('dogs', s => seen.push(s));
    expect(result.hits.map(h => h.entry.word)).toEqual(['dogs']);
    expect(result.queriedFor).toBe('dogs');
    expect(queried(source)).toEqual(['dogs']);
    expect(seen[seen.length - 1]).toEqual(result);
  });

  test('punctuation around a selection falls back to the bare word', async () => {
    const {source, lookup} = fanOut({dog: 'an animal'});
    const result = await lookup.lookup('dog,');
    expect(result.queriedFor).toBe('dog');
    expect(result.hits).toEqual([
      {source: 'WordNet', entry: entry('dog', 'an animal')},
    ]);
    expect(queried(source)).toEqual(['dog,', 'dog']);
  });

  test('stops at the first candidate a source has', async () => {
    const {source, lookup} = fanOut({hop: 'to jump'});
    const result = await lookup.lookup('hopping');
    expect(result.hits[0].entry.word).toBe('hop');
    expect(queried(source)).toEqual(['hopping', 'hop']);
  });

  test('possessives and inflections reach a user entry', async () => {
    const user = stubSource('User', {rand: 'the Dragon Reborn'});
    const base = stubSource('WordNet', {run: 'to move fast'});
    const lookup = withLookupFallback(createMultiDictLookup([user, base]));
    const rand = await lookup.lookup("Rand's");
    expect(rand.hits.map(h => h.source)).toEqual(['User']);
    expect(rand.queriedFor).toBe("Rand's");
    const ran = await lookup.lookup('ran');
    expect(ran.hits.map(h => h.entry.word)).toEqual(['run']);
  });

  test('when nothing matches, reports the cleaned selection', async () => {
    const {source, lookup} = fanOut({});
    const result = await lookup.lookup('  "Zzyzx," ');
    expect(result).toEqual({queriedFor: 'Zzyzx', hits: [], loading: []});
    // The fan-out trims before asking its sources.
    expect(queried(source)).toEqual(['"Zzyzx,"', 'Zzyzx']);
  });

  test('text with no candidates goes straight through', async () => {
    const inner: DictLookup = {
      lookup: jest.fn(async (text: string) => ({
        queriedFor: text,
        hits: [],
        loading: [],
      })),
    };
    const onUpdate = jest.fn();
    const result = await withLookupFallback(inner).lookup('C++', onUpdate);
    expect(result).toEqual({queriedFor: 'C++', hits: [], loading: []});
    expect(inner.lookup).toHaveBeenCalledTimes(1);
    expect(inner.lookup).toHaveBeenCalledWith('C++', onUpdate);
  });

  test('works without a progress listener', async () => {
    const {lookup} = fanOut({dog: 'an animal'});
    expect((await lookup.lookup('dogs')).hits).toHaveLength(1);
  });
});

describe('withLookupFallback — streaming snapshots', () => {
  test('an exact hit streams exactly what the inner lookup emits', async () => {
    const {lookup} = fanOut({dog: 'an animal'});
    const seen: LookupResult[] = [];
    await lookup.lookup('dog', s => seen.push(s));
    expect(seen).toEqual([
      {queriedFor: 'dog', hits: [], loading: ['WordNet']},
      {
        queriedFor: 'dog',
        hits: [{source: 'WordNet', entry: entry('dog', 'an animal')}],
        loading: [],
      },
    ]);
  });

  test('never shows "not found" before the fallback answers', async () => {
    const {lookup} = fanOut({dog: 'an animal'});
    const seen: LookupResult[] = [];
    await lookup.lookup('dog,', s => seen.push(s));
    const emptyFinals = seen.filter(
      s => s.hits.length === 0 && s.loading.length === 0,
    );
    expect(emptyFinals).toEqual([]);
    expect(seen[seen.length - 1]).toEqual({
      queriedFor: 'dog',
      hits: [{source: 'WordNet', entry: entry('dog', 'an animal')}],
      loading: [],
    });
  });

  test('fallback rounds are labelled with the cleaned selection', async () => {
    const {lookup} = fanOut({dog: 'an animal'});
    const seen: LookupResult[] = [];
    await lookup.lookup('dog,', s => seen.push(s));
    // The exact round reports the raw text, every later one the clean form.
    expect(seen[0].queriedFor).toBe('dog,');
    expect(seen.slice(1).every(s => s.queriedFor === 'dog')).toBe(true);
  });

  test('a full miss ends with exactly one empty final snapshot', async () => {
    const {lookup} = fanOut({});
    const seen: LookupResult[] = [];
    await lookup.lookup('dogs,', s => seen.push(s));
    const emptyFinals = seen.filter(
      s => s.hits.length === 0 && s.loading.length === 0,
    );
    expect(emptyFinals).toEqual([{queriedFor: 'dogs', hits: [], loading: []}]);
    expect(seen[seen.length - 1]).toBe(emptyFinals[0]);
  });

  test('fallback rounds do not redraw the loading state once per round', async () => {
    const {lookup} = fanOut({dog: 'an animal'});
    const seen: LookupResult[] = [];
    // Rounds: "dogs," (exact), "dogs" (cleaned), "dog" (plural rule).
    await lookup.lookup('dogs,', s => seen.push(s));
    expect(seen).toEqual([
      {queriedFor: 'dogs,', hits: [], loading: ['WordNet']},
      {
        queriedFor: 'dogs',
        hits: [{source: 'WordNet', entry: entry('dog', 'an animal')}],
        loading: [],
      },
    ]);
  });

  test('a throwing listener does not break the lookup', async () => {
    const {lookup} = fanOut({});
    const result = await lookup.lookup('dogs,', () => {
      throw new Error('listener boom');
    });
    expect(result).toEqual({queriedFor: 'dogs', hits: [], loading: []});
  });

  test('a still-loading source is shown, not hidden, between rounds', async () => {
    const priming: DictSource = {
      name: 'Big',
      status: () => 'loading',
      lookup: jest.fn(async () => null),
    };
    const lookup = withLookupFallback(createMultiDictLookup([priming]));
    const seen: LookupResult[] = [];
    const result = await lookup.lookup('dogs', s => seen.push(s));
    expect(result).toEqual({queriedFor: 'dogs', hits: [], loading: ['Big']});
    expect(seen.every(s => s.loading.includes('Big'))).toBe(true);
  });
});
