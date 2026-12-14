// "Did you mean": headwords close to a word no dictionary has.
//
// Each dictionary that can (DictSource.nearWords) returns the headwords
// that share the word's first letters (three for words of four letters
// or more, else two) and are within two letters of its length — one
// indexed range read, at most ROWS_PER_SOURCE rows. Those are ranked by
// edit distance (insert, delete, substitute, swap two neighbours) on the
// words without accents, so "coracao" ranks "coração" first and a
// learner's missing accent counts for nothing; the distance with accents
// breaks ties. Words more than two edits away (one for words of four
// letters or fewer) are dropped. The first five distinct words win.
//
// The range is read for the prefix as written and for each spelling of it
// with one accent added ("sab", "sáb", "sâb", …), so "sabado" still
// reaches "sábado". A word whose error is otherwise in its first letters
// is not found: the range read is what keeps this cheap on a
// 100,000-word dictionary.

import type {DictSource, NearWord} from '../lookup';
import {lookupVariants} from './lookupVariants';
import {normalizeKey} from './normalizeKey';

const ROWS_PER_SOURCE = 2000;
const MIN_LENGTH = 3;

// Accented forms of Latin letters, for the prefix spellings.
const ACCENTED: Record<string, string> = {
  a: 'áâãàä',
  e: 'éêèë',
  i: 'íîìï',
  o: 'óôõòö',
  u: 'úûùü',
  c: 'ç',
  n: 'ñ',
};

// The prefix, then each spelling with one accent added.
export const prefixSpellings = (prefix: string): string[] => {
  const out = [prefix];
  [...prefix].forEach((letter, index) => {
    for (const accented of ACCENTED[letter] ?? '') {
      out.push(prefix.slice(0, index) + accented + prefix.slice(index + 1));
    }
  });
  return out;
};

// Remove combining accents after NFD ("coração" -> "coracao").
export const stripAccents = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Optimal-string-alignment distance, giving up (returning max + 1) once
// every path is over `max`.
export const editDistance = (a: string, b: string, max: number): number => {
  if (Math.abs(a.length - b.length) > max) {
    return max + 1;
  }
  let before: number[] = [];
  let previous: number[] = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, before[j - 2] + 1);
      }
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) {
      return max + 1;
    }
    before = previous;
    previous = current;
  }
  return previous[b.length];
};

type Ranked = {word: string; key: string; plain: number; exact: number; order: number};

export const suggestNearWords = async (
  text: string,
  sources: DictSource[],
  logger?: {warn: (msg: string) => void},
  limit = 5,
): Promise<string[]> => {
  const key = normalizeKey(lookupVariants(text).display);
  const chars = [...key];
  if (chars.length < MIN_LENGTH || key.includes(' ')) {
    return [];
  }
  const max = chars.length <= 4 ? 1 : 2;
  const prefix = chars.slice(0, chars.length >= 4 ? 3 : 2).join('');
  const queries = prefixSpellings(prefix).map(spelling => ({
    prefix: spelling,
    minLength: chars.length - max,
    maxLength: chars.length + max,
    limit: ROWS_PER_SOURCE,
  }));
  const reads = await Promise.all(
    sources.map(async (source): Promise<NearWord[]> => {
      if (source.nearWords === undefined) {
        return [];
      }
      const nearWords = source.nearWords.bind(source);
      try {
        const rows: NearWord[] = [];
        for (const query of queries) {
          rows.push(...(await nearWords(query)));
        }
        return rows;
      } catch (e) {
        logger?.warn(`[suggest] "${source.name}" threw: ${(e as Error).message}`);
        return [];
      }
    }),
  );
  const plainKey = stripAccents(key);
  const ranked: Ranked[] = [];
  let order = 0;
  for (const rows of reads) {
    for (const row of rows) {
      order++;
      if (row.key === key) {
        continue;
      }
      const plain = editDistance(plainKey, stripAccents(row.key), max);
      if (plain > max) {
        continue;
      }
      const exact = editDistance(key, row.key, max + 2);
      ranked.push({word: row.word, key: row.key, plain, exact, order});
    }
  }
  ranked.sort((a, b) => a.plain - b.plain || a.exact - b.exact || a.order - b.order);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of ranked) {
    if (!seen.has(item.key)) {
      seen.add(item.key);
      out.push(item.word);
      if (out.length === limit) {
        break;
      }
    }
  }
  return out;
};
