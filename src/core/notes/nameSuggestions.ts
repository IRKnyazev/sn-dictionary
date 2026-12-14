// "Names you might want to note" (ADR-0013): capitalized words and
// phrases that recur in the pages read so far and are not notes yet.
// Pure: the book search feeds it page text, up to the reader's page only
// so that nothing from further on is suggested.
//
// A name is a run of capitalized words ("Moiraine", "Two Rivers").
// Capitals at the start of a sentence or of quoted speech prove nothing,
// so a name must be seen at least once in the middle of a sentence, and
// a single word must never be seen in lower case ("Then", "Light" are
// words; "Moiraine" is not).

import {cleanPageText, isWordChar} from './pageText';

export type NameSuggestion = {
  // As most often written.
  name: string;
  // Times seen capitalized, sentence starts included.
  count: number;
};

// Shown at most.
export const NAME_LIMIT = 30;
// Seen at least this often.
export const MIN_SEEN = 2;
// Longer runs of capitals are headings or titles, not names.
export const MAX_NAME_WORDS = 4;

// Capitalized words that are never names on their own.
const NEVER = new Set(['i', "i'm", "i'll", "i've", "i'd", 'mr', 'mrs', 'ms', 'dr', 'st', 'ok']);
// Capitalized words that never begin a name ("I Rand" is "I" + "Rand").
const NEVER_FIRST = new Set(['a', 'i', "i'm", "i'll", "i've", "i'd"]);

// What ends a sentence or opens quoted speech, between two words: also
// the guillemets and dialogue dashes of Portuguese, French and Spanish
// books (« ‹ „ — –), and Spanish ¿ ¡.
const STARTS_SENTENCE = /[.!?:"([\u201C\u201E\u2026\u00AB\u2039\u2013\u2014\u00BF\u00A1]/;
// A single quote opening speech (\u2018 is made ' with the page text):
// after a space, or first. An apostrophe inside a word never gets here.
const OPENS_QUOTE = /(^|\s)'$/;

type Token = {
  word: string;
  // First word of a sentence, of quoted speech, or of the page.
  start: boolean;
  // Follows the previous word after one space and nothing else.
  joined: boolean;
};

const hasCase = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase();

// Words with their inner apostrophes and hyphens ("al'Thor",
// "half-man").
export const tokenize = (text: string): Token[] => {
  const tokens: Token[] = [];
  let sep = '';
  let i = 0;
  while (i < text.length) {
    if (!isWordChar(text[i])) {
      sep += text[i];
      i++;
      continue;
    }
    let j = i + 1;
    while (
      j < text.length &&
      (isWordChar(text[j]) || ((text[j] === "'" || text[j] === '-') && isWordChar(text[j + 1])))
    ) {
      j++;
    }
    tokens.push({
      word: text.slice(i, j),
      start: tokens.length === 0 || STARTS_SENTENCE.test(sep) || OPENS_QUOTE.test(sep),
      joined: sep === ' ',
    });
    sep = '';
    i = j;
  }
  return tokens;
};

const withoutPossessive = (word: string): string =>
  word.length > 2 && /'s$/i.test(word) ? word.slice(0, -2) : word;

const isCapitalized = (word: string): boolean => {
  const first = word[0];
  if (!hasCase(first) || first !== first.toUpperCase()) {
    return false;
  }
  // "CHAPTER", "THE END": headings, not names. One capital letter is fine.
  return word.length === 1 || word !== word.toUpperCase();
};

const isLower = (word: string): boolean => hasCase(word[0]) && word[0] === word[0].toLowerCase();

type Tally = {forms: Map<string, number>; mid: number; start: number};

export type NameTally = {
  addPage(text: string): void;
  // The best suggestions so far, leaving out the names given (notes and
  // their nicknames, in any case).
  result(exclude: readonly string[], limit?: number): NameSuggestion[];
};

export const createNameTally = (): NameTally => {
  // Runs seen in the middle of a sentence, by lower case.
  const mid = new Map<string, Map<string, number>>();
  // Runs that started a sentence, as written: decided at the end, once
  // it is known whether their first word is an ordinary word.
  const atStart = new Map<string, number>();
  const lowerSeen = new Set<string>();

  const bump = <K>(map: Map<K, number>, key: K, n = 1): void => {
    map.set(key, (map.get(key) ?? 0) + n);
  };

  const record = (words: string[], sentenceStart: boolean): void => {
    let run = words;
    let start = sentenceStart;
    while (run.length > 0 && NEVER_FIRST.has(run[0].toLowerCase())) {
      run = run.slice(1);
      start = false;
    }
    if (run.length === 0 || run.length > MAX_NAME_WORDS) {
      return;
    }
    const text = run.join(' ');
    if (start) {
      bump(atStart, text);
      return;
    }
    const key = text.toLowerCase();
    if (!mid.has(key)) {
      mid.set(key, new Map());
    }
    bump(mid.get(key) as Map<string, number>, text);
  };

  return {
    addPage: text => {
      let run: string[] = [];
      let runStart = false;
      const flush = () => {
        if (run.length > 0) {
          record(run, runStart);
          run = [];
        }
      };
      for (const token of tokenize(text)) {
        const word = withoutPossessive(token.word);
        if (isCapitalized(word)) {
          if (run.length > 0 && token.joined && !token.start) {
            run.push(word);
          } else {
            flush();
            run = [word];
            runStart = token.start;
          }
        } else {
          flush();
          if (isLower(word)) {
            lowerSeen.add(word.toLowerCase());
          }
        }
      }
      flush();
    },

    result: (exclude, limit = NAME_LIMIT) => {
      const tallies = new Map<string, Tally>();
      const add = (text: string, n: number, where: 'mid' | 'start'): void => {
        const key = text.toLowerCase();
        const tally = tallies.get(key) ?? {forms: new Map(), mid: 0, start: 0};
        bump(tally.forms, text, n);
        tally[where] += n;
        tallies.set(key, tally);
      };
      for (const forms of mid.values()) {
        for (const [text, n] of forms) {
          add(text, n, 'mid');
        }
      }
      for (const [text, n] of atStart) {
        const words = text.split(' ');
        const first = words[0].toLowerCase();
        const rest = words.slice(1).join(' ');
        // "Then Rand": the name follows an ordinary first word, one seen
        // in lower case or one whose rest is a name seen mid-sentence.
        if (lowerSeen.has(first) || NEVER.has(first) || mid.has(rest.toLowerCase())) {
          if (rest !== '') {
            add(rest, n, 'mid');
          }
        } else {
          add(text, n, 'start');
        }
      }
      // Cleaned like the page text, so that "Muad\u2019Dib" leaves out "Muad'Dib".
      const excluded = new Set(exclude.map(e => cleanPageText(e).toLowerCase()));
      const names: NameSuggestion[] = [];
      for (const [key, tally] of tallies) {
        const count = tally.mid + tally.start;
        const single = !key.includes(' ');
        if (
          tally.mid === 0 ||
          count < MIN_SEEN ||
          key.length < 2 ||
          excluded.has(key) ||
          (single && (lowerSeen.has(key) || NEVER.has(key)))
        ) {
          continue;
        }
        const [name] = [...tally.forms].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
        names.push({name, count});
      }
      return names
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, limit);
    },
  };
};
