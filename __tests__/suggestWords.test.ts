import {
  editDistance,
  prefixSpellings,
  stripAccents,
  suggestNearWords,
} from '../src/core/dict/suggestWords';
import {normalizeKey} from '../src/core/dict/normalizeKey';
import type {DictSource, NearWord, NearWordsQuery} from '../src/core/lookup';

// A source answering nearWords from a word list the way SQLite does: key
// range for the prefix, length band, key order, limit.
const listSource = (name: string, words: string[]): DictSource & {queries: NearWordsQuery[]} => {
  const queries: NearWordsQuery[] = [];
  return {
    name,
    queries,
    lookup: async () => null,
    nearWords: async (query: NearWordsQuery): Promise<NearWord[]> => {
      queries.push(query);
      return words
        .map(word => ({key: normalizeKey(word), word}))
        .filter(
          row =>
            row.key.startsWith(query.prefix) &&
            row.key.length >= query.minLength &&
            row.key.length <= query.maxLength,
        )
        .sort((a, b) => (a.key < b.key ? -1 : 1))
        .slice(0, query.limit);
    },
  };
};

describe('editDistance', () => {
  test.each([
    ['casa', 'casa', 0],
    ['casa', 'cása', 1],
    ['teh', 'the', 1], // swap
    ['recieve', 'receive', 1],
    ['kitten', 'sitting', 3],
    ['', 'abc', 3],
  ])('%s / %s = %d', (a, b, d) => {
    expect(editDistance(a, b, 5)).toBe(d);
  });

  test('gives up past the limit', () => {
    expect(editDistance('kitten', 'sitting', 1)).toBe(2);
    expect(editDistance('a', 'abcdef', 2)).toBe(3);
  });
});

test('prefixSpellings adds one accent at a time', () => {
  expect(prefixSpellings('sab')).toEqual(['sab', 'sáb', 'sâb', 'sãb', 'sàb', 'säb']);
  expect(prefixSpellings('xyz')).toEqual(['xyz']);
  expect(prefixSpellings('ca')).toContain('ça');
});

test('stripAccents', () => {
  expect(stripAccents('coração ações pôr')).toBe('coracao acoes por');
});

describe('suggestNearWords', () => {
  test('ranks by distance without accents, then with them', async () => {
    // "coração" differs only by accents (0 edits without them), so it
    // beats "coroação" (one edit); "corar" and "cor" are too short.
    const source = listSource('Dicionário', ['coroação', 'coração', 'corar', 'cor']);
    expect(await suggestNearWords('coracao', [source])).toEqual(['coração', 'coroação']);
    // Equal without accents: fewer edits with them first.
    const both = listSource('Dicionário', ['sabádo', 'sábado']);
    expect(await suggestNearWords('sabado', [both])).toEqual(['sabádo', 'sábado']);
    expect(await suggestNearWords('sabadó', [both])).toEqual(['sabádo', 'sábado']);
  });

  test('reads the prefix range and length band', async () => {
    const source = listSource('WordNet', ['receive', 'recipe']);
    await suggestNearWords('recieve', [source]);
    expect(source.queries[0]).toEqual({prefix: 'rec', minLength: 5, maxLength: 9, limit: 2000});
    expect(source.queries.map(q => q.prefix)).toEqual(prefixSpellings('rec'));
    source.queries.length = 0;
    await suggestNearWords('teh', [source]);
    expect(source.queries[0]).toEqual({prefix: 'te', minLength: 2, maxLength: 4, limit: 2000});
  });

  test('short words allow one edit only', async () => {
    const source = listSource('WordNet', ['tea', 'ten', 'tenth', 'the']);
    expect(await suggestNearWords('teh', [source])).toEqual(['tea', 'ten']);
  });

  test('cleans the selection first and skips the word itself', async () => {
    const source = listSource('WordNet', ['dragon', 'dragons']);
    expect(await suggestNearWords('“dragon,”', [source])).toEqual(['dragons']);
  });

  test('merges sources in order, one entry per key, up to the limit', async () => {
    // Only words starting "hou" are read; "housing" is three edits away.
    const a = listSource('A', ['house', 'housed', 'horse']);
    const b = listSource('B', ['house', 'houses', 'housing']);
    expect(await suggestNearWords('housr', [a, b])).toEqual(['house', 'housed', 'houses']);
    expect(await suggestNearWords('housr', [a, b], undefined, 2)).toEqual(['house', 'housed']);
  });

  test('a throwing source or one without nearWords is skipped', async () => {
    const warn = jest.fn();
    const broken: DictSource = {
      name: 'Broken',
      lookup: async () => null,
      nearWords: async () => {
        throw new Error('db closed');
      },
    };
    const plain: DictSource = {name: 'Plain', lookup: async () => null};
    const good = listSource('Good', ['house']);
    expect(await suggestNearWords('housr', [broken, plain, good], {warn})).toEqual(['house']);
    expect(warn).toHaveBeenCalledWith('[suggest] "Broken" threw: db closed');
    expect(await suggestNearWords('housr', [broken], undefined)).toEqual([]);
  });

  test('nothing for short text or phrases', async () => {
    const source = listSource('WordNet', ['at', 'an']);
    expect(await suggestNearWords('ab', [source])).toEqual([]);
    expect(await suggestNearWords('two words', [source])).toEqual([]);
    expect(source.queries).toEqual([]);
  });
});
