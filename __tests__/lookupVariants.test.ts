import {lookupVariants} from '../src/core/dict/lookupVariants';
import {irregularBase} from '../src/core/dict/englishIrregulars';

const candidates = (text: string): string[] => {
  const variants = lookupVariants(text);
  return [...variants.candidates, ...variants.english];
};
const first = (text: string): string | undefined => candidates(text)[0];

describe('lookupVariants \u2014 selection clean-up', () => {
  test.each([
    ['dog,', 'dog'],
    ['dog.', 'dog'],
    ['"dog"', 'dog'],
    ['(dog)', 'dog'],
    ['\u201CAragorn\u201D', 'Aragorn'],
    ['\u00ABdog\u00BB', 'dog'],
    ['\u2014dog\u2026', 'dog'],
    ['dog!?', 'dog'],
    ['word\u00B9', 'word'],
    ['word*', 'word'],
    ['word\u2020', 'word'],
    ['\u8F9E\u66F8\u3002', '\u8F9E\u66F8'],
  ])('%j -> %j', (text, expected) => {
    expect(lookupVariants(text).display).toBe(expected);
    expect(first(text)).toBe(expected);
  });

  test('a soft hyphen or zero-width character inside the word is removed', () => {
    expect(first('do\u00ADg')).toBe('dog');
    expect(first('do\u200Bg')).toBe('dog');
    // trim() already drops a leading BOM, so the exact lookup gets "dog".
    expect(candidates('\uFEFFdog')).toEqual([]);
  });

  test('a line-break hyphen is joined first, then kept as a hyphen', () => {
    expect(candidates('drag-\non')).toEqual(['dragon', 'drag-on']);
    expect(candidates('well-\r\nknown')).toEqual(['wellknown', 'well-known']);
    expect(lookupVariants('drag-\non').display).toBe('dragon');
    // Typographic hyphen with trailing spaces before the break.
    expect(candidates('drag\u2010  \non')[0]).toBe('dragon');
  });

  test('a hyphen inside a line is left alone', () => {
    expect(candidates('well-known')).toEqual([]);
  });

  test('runs of whitespace (a selection across lines) collapse to one space', () => {
    expect(candidates('Aes\n  Sedai')).toEqual(['Aes Sedai']);
  });

  test('symbols that can be part of a term are kept', () => {
    expect(candidates('C++')).toEqual([]);
    expect(candidates('C#')).toEqual([]);
    expect(candidates('AT&T')).toEqual([]);
  });

  test('a selection that is only punctuation or space has no candidates', () => {
    expect(lookupVariants('...')).toEqual({display: '...', candidates: [], english: []});
    expect(lookupVariants('   ')).toEqual({display: '', candidates: [], english: []});
    expect(lookupVariants('')).toEqual({display: '', candidates: [], english: []});
  });
});

describe('lookupVariants \u2014 possessives', () => {
  test('strips \'s and \u2019s', () => {
    expect(candidates("Rand's")).toEqual(['Rand']);
    expect(candidates('Rand\u2019s,')).toEqual(['Rand\u2019s', 'Rand']);
    expect(candidates("Aes Sedai's")).toEqual(['Aes Sedai']);
  });

  test('a plural possessive loses its apostrophe, then its plural', () => {
    expect(candidates("Weasleys'")).toEqual(['Weasleys', 'weasley']);
  });

  test('keeps the possessive form on display', () => {
    expect(lookupVariants("Rand's").display).toBe("Rand's");
  });
});

describe('lookupVariants \u2014 English inflections', () => {
  test.each([
    ['dogs', 'dog'],
    ['Shardblades', 'shardblade'],
    ['flies', 'fly'],
    ['wolves', 'wolf'],
    ['boxes', 'box'],
    ['churches', 'church'],
    ['potatoes', 'potato'],
    ['firemen', 'fireman'],
    ['tried', 'try'],
    ['hoped', 'hope'],
    ['hopped', 'hop'],
    ['wanted', 'want'],
    ['closed', 'close'],
    ['judged', 'judge'],
    ['bathed', 'bathe'],
    ['filled', 'fill'],
    ['running', 'run'],
    ['singing', 'sing'],
    ['making', 'make'],
    ['dying', 'die'],
    ['bigger', 'big'],
    ['larger', 'large'],
    ['nicer', 'nice'],
    ['happiest', 'happy'],
    ['fastest', 'fast'],
    ['ran', 'run'],
    ['went', 'go'],
    ['children', 'child'],
    ['mice', 'mouse'],
    ['worse', 'bad'],
  ])('%s -> %s first', (word, base) => {
    expect(first(word)).toBe(base);
  });

  test('wrong guesses are allowed later in the list (the caller validates)', () => {
    expect(candidates('horses')).toEqual(['hors', 'horse']);
    expect(candidates('visited')).toEqual(['visite', 'visit']);
  });

  test('a capitalised word is matched case-insensitively', () => {
    expect(first('Dogs')).toBe('dog');
  });

  test('no inflection guesses for multi-word, non-Latin or short text', () => {
    expect(candidates('Aes Sedai')).toEqual([]);
    expect(candidates('\u041C\u043E\u0441\u043A\u0432\u044B')).toEqual([]);
    expect(candidates('is')).toEqual(['be']);
    expect(candidates('as')).toEqual([]);
    expect(candidates('1984')).toEqual([]);
  });

  test('stems without a vowel produce no guesses', () => {
    expect(candidates('string')).toEqual([]);
  });

  test('-ss and -us words are not cut to -s', () => {
    expect(candidates('glass')).toEqual([]);
    expect(candidates('status')).toEqual([]);
  });
});

describe('lookupVariants \u2014 list hygiene', () => {
  test('never repeats the exact text (by lookup key) and has no duplicates', () => {
    for (const text of ['dog', 'Dog', 'DOGS', "Rand's", 'running', 'drag-\non']) {
      const list = candidates(text);
      const keys = list.map(c => c.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys).not.toContain(text.trim().toLowerCase());
    }
  });

  test('stays short even when many rules fire (each is a fan-out)', () => {
    for (const text of [
      'happiest',
      'flies',
      'tried',
      'starrier',
      'hopping',
      '\u201Csta-\nves\u2019s\u201D',
      '\u201CHop-\npiest\u2019s\u201D',
    ]) {
      expect(candidates(text).length).toBeLessThanOrEqual(8);
    }
  });
});

describe('irregularBase', () => {
  test('maps a known form and returns null otherwise', () => {
    expect(irregularBase('ran')).toBe('run');
    expect(irregularBase('goes')).toBe('go');
    expect(irregularBase('dog')).toBeNull();
  });
});
