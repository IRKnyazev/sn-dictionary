import {withLookupFallback, type FormsRound} from '../src/core/dict/fallbackLookup';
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

describe('withLookupFallback — word forms per language', () => {
  // A source that also answers existingKeys from its table.
  const probedSource = (name: string, table: Record<string, string>): DictSource => ({
    ...stubSource(name, table),
    existingKeys: jest.fn(async (keys: string[]) => keys.filter(key => key in table)),
  });
  const round = (forms: 'en' | 'pt', sources: DictSource[]): FormsRound => ({
    forms,
    lookup: createMultiDictLookup(sources),
    ...(sources.some(s => s.existingKeys) && {
      existingKeys: async (keys: string[]) => {
        const found = await Promise.all(
          sources.map(s => (s.existingKeys ? s.existingKeys(keys) : Promise.resolve([]))),
        );
        return new Set(found.flat());
      },
    }),
  });

  test('English guesses never reach a Portuguese dictionary', async () => {
    const pt = probedSource('Dicionário', {pare: 'forma de parar', par: 'dois'});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [round('pt', [pt])]);
    const result = await lookup.lookup('pares');
    expect(result.hits[0].entry.word).toBe('par');
    expect(queried(pt)).toEqual(['pares', 'par']);
  });

  test('Portuguese guesses never reach an English dictionary', async () => {
    // WordNet lacks "casa": its English round misses, the Portuguese one hits.
    const wordnet = stubSource('WordNet', {canto: 'a song'});
    const pt = probedSource('Dicionário', {casa: 'habitação'});
    const lookup = withLookupFallback(createMultiDictLookup([wordnet, pt]), [
      round('en', [wordnet]),
      round('pt', [pt]),
    ]);
    const result = await lookup.lookup('casas');
    expect(result.hits).toEqual([{source: 'Dicionário', entry: entry('casa', 'habitação')}]);
    // WordNet saw the selection and its English guess only.
    expect(queried(wordnet)).toEqual(['casas', 'casa']);
    expect(result.queriedFor).toBe('casas');
  });

  test('only the Portuguese guesses a dictionary holds are looked up', async () => {
    const pt = probedSource('Dicionário', {fazer: 'to do'});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [round('pt', [pt])]);
    const result = await lookup.lookup('«fazê-lo»');
    expect(result.queriedFor).toBe('fazê-lo');
    expect(result.hits[0].entry.word).toBe('fazer');
    expect(queried(pt)).toEqual(['«fazê-lo»', 'fazê-lo', 'fazer']);
    expect(pt.existingKeys).toHaveBeenCalledTimes(1);
  });

  test('missing accents are restored', async () => {
    const pt = probedSource('Dicionário', {ação: 'action', coração: 'heart'});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [round('pt', [pt])]);
    expect((await lookup.lookup('acao')).hits[0].entry.word).toBe('ação');
    expect((await lookup.lookup('coracao')).hits[0].entry.word).toBe('coração');
  });

  test('without existingKeys the rule guesses are tried one at a time, capped', async () => {
    const pt = stubSource('Dicionário', {falar: 'to speak'});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [round('pt', [pt])]);
    expect((await lookup.lookup('falaram')).hits[0].entry.word).toBe('falar');
    // No accent guesses this way.
    const miss = stubSource('Dicionário', {ação: 'action'});
    const noProbe = withLookupFallback(createMultiDictLookup([miss]), [round('pt', [miss])]);
    expect((await noProbe.lookup('acao')).hits).toEqual([]);
    expect(queried(miss).length).toBeLessThanOrEqual(1 + 12);
  });

  test('a throwing key probe falls back to one at a time', async () => {
    const pt = stubSource('Dicionário', {canção: 'song'});
    const broken: FormsRound = {
      forms: 'pt',
      lookup: createMultiDictLookup([pt]),
      existingKeys: async () => {
        throw new Error('closed');
      },
    };
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [broken]);
    expect((await lookup.lookup('canções')).hits[0].entry.word).toBe('canção');
  });

  test('rounds run in the order given', async () => {
    const wordnet = stubSource('WordNet', {par: 'golf score'});
    const pt = probedSource('Dicionário', {par: 'dois'});
    const ptFirst = withLookupFallback(createMultiDictLookup([pt, wordnet]), [
      round('pt', [pt]),
      round('en', [wordnet]),
    ]);
    expect((await ptFirst.lookup('pars')).hits[0].source).toBe('Dicionário');
    const enFirst = withLookupFallback(createMultiDictLookup([wordnet, pt]), [
      round('en', [wordnet]),
      round('pt', [pt]),
    ]);
    expect((await enFirst.lookup('pars')).hits[0].source).toBe('WordNet');
  });

  test('no rounds at all: clean-up spellings only', async () => {
    const pt = stubSource('Dicionário', {casa: 'house'});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), []);
    expect((await lookup.lookup('casas')).hits).toEqual([]);
    expect((await lookup.lookup('casa,')).hits[0].entry.word).toBe('casa');
  });

  test('a Portuguese round with nothing new to try misses quietly', async () => {
    const pt = probedSource('Dicionário', {});
    const lookup = withLookupFallback(createMultiDictLookup([pt]), [round('pt', [pt])]);
    expect((await lookup.lookup('xyzq')).hits).toEqual([]);
    expect((await lookup.lookup('duas casas')).hits).toEqual([]);
    // Clean-up spellings but no Portuguese word: the round is skipped.
    expect((await lookup.lookup('R2-D2,')).hits).toEqual([]);
    expect(pt.existingKeys).not.toHaveBeenCalledWith(expect.arrayContaining(['r2-d2']));
  });
});
