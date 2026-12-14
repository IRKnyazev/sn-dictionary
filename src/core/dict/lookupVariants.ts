// Fallback spellings to try when a lookup finds nothing as selected.
//
// A selection in the reader rarely arrives as a bare headword: it brings
// the comma or quote next to it ("dog," / “Aragorn”), a soft hyphen or a
// line-break hyphen from the page layout ("drag-\non"), a possessive
// ("Rand's") or an inflection ("ran", "Shardblades"). WordNet and most
// StarDicts only hold headwords, so all of these used to miss.
//
// lookupVariants returns, in the order to try them:
//   1. the CLEANED text: invisible characters (soft hyphen, zero-width
//      spaces, BOM) removed, line-break hyphens joined, whitespace
//      collapsed, and punctuation stripped from both ends;
//   2. the cleaned text with a line-break hyphen KEPT ("well-\nknown" ->
//      "well-known"), when the selection had one;
//   3. the cleaned text without a possessive ("Rand's" -> "Rand");
//   4. for a single English word, its likely headwords: a small table of
//      irregular forms, then WordNet-morphy-style suffix rules ("dogs" ->
//      "dog", "tried" -> "try", "hopping" -> "hop", "wolves" -> "wolf").
//
// Every candidate is only a guess: the caller looks each one up and keeps
// the first that some dictionary actually has, so a rule that produces a
// non-word ("visite" from "visited") just costs one extra lookup. The
// exact text is always tried first by the caller, so a word with an entry
// of its own ("better", "left", "news") never reaches this list.
//
// Explicit character ranges, no \p{…} escapes: the Hermes build this runs
// on is not relied on for Unicode property escapes anywhere in the app.

import {irregularBase} from './englishIrregulars';
import {normalizeKey} from './normalizeKey';

export type LookupVariants = {
  // What the popup should say was looked up when a fallback runs: the
  // cleaned selection (falls back to the trimmed original when cleaning
  // leaves nothing).
  display: string;
  // Spellings to try, in order, after the exact text missed. Never
  // contains the exact text itself (compared by lookup key) and has no
  // two entries with the same lookup key. The rules yield at most about
  // seven, and each is one more fan-out over the dictionaries, so a miss
  // costs a handful of indexed SQLite reads per source.
  candidates: string[];
};

// Soft hyphen, zero-width space / non-joiner / joiner, word joiner, BOM.
const INVISIBLE = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;

// Letters on both sides of a hyphen that ends a line. Latin letters
// (with accents), Greek and Cyrillic.
const LETTER = 'A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF\u0400-\u04FF';
const LINE_BREAK_HYPHEN = new RegExp(
  `([${LETTER}])[-\u2010\u2011][ \\t]*(?:\\r\\n|\\r|\\n)\\s*(?=[${LETTER}])`,
  'g',
);

// Characters stripped from either end of a selection: whitespace, ASCII
// and typographic punctuation, quotes and brackets, dashes, bullets,
// footnote marks and superscript footnote numbers. Symbols that can be
// part of a term ("C++", "C#", "AT&T", "<3") are left alone.
const EDGE_CHARS =
  '\\s' +
  '!"\'()*,\\-./:;?\\[\\]_`{}' +
  '\u00A1\u00A7\u00AB\u00B6\u00B7\u00BB\u00BF' + // ¡ § « ¶ · » ¿
  '\u00B2\u00B3\u00B9\u2070\u2074-\u2079' + // superscript digits
  '\u2010-\u2015\u2018-\u201F\u2020-\u2022\u2026\u2039\u203A' + // dashes, quotes, † ‡ •, …, ‹ ›
  '\u3001\u3002\u300C-\u300F\uFF01\uFF08\uFF09\uFF0C\uFF0E\uFF1A\uFF1B\uFF1F'; // CJK punctuation
const EDGE = new RegExp(`^[${EDGE_CHARS}]+|[${EDGE_CHARS}]+$`, 'g');

const POSSESSIVE = /^(.+?)['\u2019\u02BC]s$/i;

// Inflection rules only run on a plain single English word of 2+ letters
// ("is" and "am" are in the irregular table).
const ENGLISH_WORD = /^[A-Za-z]{2,}$/;
const VOWEL = /[aeiou]/;

const clean = (text: string, keepBreakHyphen: boolean): string =>
  text
    .replace(INVISIBLE, '')
    .replace(LINE_BREAK_HYPHEN, keepBreakHyphen ? '$1-' : '$1')
    .replace(/\s+/g, ' ')
    .replace(EDGE, '');

// A stem ending consonant-vowel-consonant ("hop", "hat", "us"), or in
// c / s / u / v / z / th / dg / rg / lg, more often dropped an "e" before
// -ed, -ing, -er or -est ("hope", "dance", "close", "argue", "love",
// "bathe", "judge", "large"), so its "+e" form is tried first. Otherwise
// the bare stem goes first ("sing" before "singe", "want" before
// "wante").
const prefersE = (stem: string): boolean =>
  /(?:^|[^aeiou])[aeiouy][^aeiouwxy]$/.test(stem) ||
  /(?:[csuvz]|th|dg|rg|lg)$/.test(stem);

// "stopp" -> "stop", "bigg" -> "big". Doubles that are usually part of the
// word itself (call, miss, stuff, buzz) are tried as-is first, then with
// an "e", and undoubled last.
const DOUBLED = /([bdgkmnprtv])\1$/;
const NATURAL_DOUBLE = /([lsfz])\1$/;

// Candidate headwords for a stem left after cutting -ed / -ing / -er /
// -est, in the order to try them.
const stemCandidates = (stem: string): string[] => {
  if (stem.length < 2 || !VOWEL.test(stem)) {
    return [];
  }
  if (NATURAL_DOUBLE.test(stem)) {
    return [stem, `${stem}e`, stem.slice(0, -1)];
  }
  if (DOUBLED.test(stem)) {
    return [stem.slice(0, -1), stem];
  }
  return prefersE(stem) ? [`${stem}e`, stem] : [stem, `${stem}e`];
};

// WordNet-morphy-style guesses for one lowercase English word.
const inflectionCandidates = (word: string): string[] => {
  const out: string[] = [];
  const irregular = irregularBase(word);
  if (irregular !== null) {
    out.push(irregular);
  }
  const ends = (suffix: string): boolean =>
    word.length > suffix.length + 1 && word.endsWith(suffix);
  const cut = (n: number): string => word.slice(0, -n);

  // Plural nouns and third-person verbs.
  if (ends('ies')) {
    out.push(`${cut(3)}y`);
  }
  if (ends('ves')) {
    out.push(`${cut(3)}f`, `${cut(3)}fe`);
  }
  if (ends('men')) {
    out.push(`${cut(3)}man`);
  }
  if (/(?:[sxzo]|ch|sh)es$/.test(word) && word.length > 4) {
    out.push(cut(2));
  }
  if (ends('s') && !word.endsWith('ss') && !word.endsWith('us')) {
    out.push(cut(1));
  }
  // Past tense and participles.
  if (ends('ied')) {
    out.push(`${cut(3)}y`);
  }
  if (ends('ed')) {
    out.push(...stemCandidates(cut(2)));
  }
  if (word.length >= 5 && word.endsWith('ying')) {
    out.push(`${cut(4)}ie`);
  }
  if (ends('ing')) {
    out.push(...stemCandidates(cut(3)));
  }
  // Comparatives and superlatives.
  if (ends('iest')) {
    out.push(`${cut(4)}y`);
  }
  if (ends('ier')) {
    out.push(`${cut(3)}y`);
  }
  if (ends('est')) {
    out.push(...stemCandidates(cut(3)));
  }
  if (ends('er')) {
    out.push(...stemCandidates(cut(2)));
  }
  return out;
};

export const lookupVariants = (text: string): LookupVariants => {
  const trimmed = text.trim();
  const cleaned = clean(text, false);
  const display = cleaned !== '' ? cleaned : trimmed;

  const ordered: string[] = [cleaned, clean(text, true)];
  const possessive = POSSESSIVE.exec(cleaned);
  const base = possessive !== null ? possessive[1] : cleaned;
  ordered.push(base);
  if (ENGLISH_WORD.test(base)) {
    ordered.push(...inflectionCandidates(base.toLowerCase()));
  }

  const seen = new Set<string>([normalizeKey(trimmed)]);
  const candidates: string[] = [];
  for (const candidate of ordered) {
    const key = normalizeKey(candidate);
    if (key === '' || seen.has(key)) {
      continue;
    }
    seen.add(key);
    candidates.push(candidate);
  }
  return {display, candidates};
};
