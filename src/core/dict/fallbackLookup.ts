// Wraps a DictLookup so a selection that finds nothing as-is gets a
// second chance under its likely headwords (see lookupVariants): the
// selection without its punctuation, line-break hyphen or possessive,
// then the word-form guesses of each language that has dictionaries set
// to it (English plural / past tense / comparative; Portuguese pronouns,
// plurals, verb endings, old spellings and missing accents).
//
// The exact text is always looked up first and, when anything has it,
// returned untouched — callers see no change for every lookup that
// already worked. Only when the exact lookup comes back empty are the
// guesses tried, one after another, and the first that a dictionary has
// wins. The result then reports the CLEANED selection as queriedFor
// (what the popup's edit field and not-found line show), so "dog," shows
// as "dog".
//
// Rounds. The clean-up spellings go to every dictionary. Word-form
// guesses go only to the dictionaries set to that language's forms
// (Settings → Dictionaries), one round per language, in the order the
// rounds are given — so English rules never reach a Portuguese
// dictionary ("pares" no longer finds "pare") and Portuguese rules never
// reach WordNet. Without rounds the English guesses go to the whole
// lookup, as before.
//
// The Portuguese round has dozens of guesses (accent-free spellings
// expand quickly), so when its dictionaries can say which keys they hold
// (DictSource.existingKeys) it asks them all in one query and looks up
// only the guesses that exist. Otherwise it tries the rule guesses (no
// accent guesses) one at a time, at most MAX_SEQUENTIAL of them.
//
// Streaming, tuned for e-ink (every popup change is a screen refresh):
// the exact round streams as before, minus its empty final snapshot when
// guesses follow (that would flash "not found" before the answer).
// Fallback rounds only forward snapshots that already carry a hit, so the
// loading placeholders don't redraw once per round; a full miss ends with
// one final snapshot.

import type {DictLookup, LookupOnUpdate, LookupResult} from '../lookup';
import {lookupVariants} from './lookupVariants';
import {normalizeKey} from './normalizeKey';
import {isPortugueseWord, portugueseCandidates, portugueseGuesses} from './portugueseForms';

export type FormsRound = {
  forms: 'en' | 'pt';
  // Fan-out over the dictionaries set to these word forms.
  lookup: DictLookup;
  // Which of these lookup keys any of those dictionaries holds; absent
  // when none of them can say.
  existingKeys?: (keys: string[]) => Promise<Set<string>>;
};

const MAX_SEQUENTIAL = 12;

export const withLookupFallback = (
  inner: DictLookup,
  rounds?: FormsRound[],
): DictLookup => ({
  async lookup(text: string, onUpdate?: LookupOnUpdate): Promise<LookupResult> {
    const {display, candidates, english} = lookupVariants(text);
    const plan = rounds ?? [{forms: 'en', lookup: inner}];
    const portuguese =
      plan.some(round => round.forms === 'pt') && isPortugueseWord(display);
    const hasEnglish = english.length > 0 && plan.some(round => round.forms === 'en');
    if (candidates.length === 0 && !hasEnglish && !portuguese) {
      return inner.lookup(text, onUpdate);
    }
    // Same contract as the fan-out: a throwing listener never breaks the
    // lookup.
    const emit = (snap: LookupResult): void => {
      try {
        onUpdate?.(snap);
      } catch {
        // Listeners must not break the lookup pipeline.
      }
    };

    const exact = await inner.lookup(
      text,
      onUpdate &&
        (snap => {
          if (snap.hits.length > 0 || snap.loading.length > 0) {
            emit(snap);
          }
        }),
    );
    if (exact.hits.length > 0) {
      return exact;
    }
    let last = exact;
    // One guess through one lookup; the result when it hit, else null.
    const attempt = async (
      guess: string,
      through: DictLookup,
    ): Promise<LookupResult | null> => {
      const result = await through.lookup(
        guess,
        onUpdate &&
          (snap => {
            if (snap.hits.length > 0) {
              emit({...snap, queriedFor: display});
            }
          }),
      );
      if (result.hits.length > 0) {
        return {...result, queriedFor: display};
      }
      last = result;
      return null;
    };
    const firstHit = async (
      guesses: string[],
      through: DictLookup,
    ): Promise<LookupResult | null> => {
      for (const guess of guesses) {
        const hit = await attempt(guess, through);
        if (hit !== null) {
          return hit;
        }
      }
      return null;
    };

    const tried = new Set<string>([normalizeKey(text), ...candidates.map(normalizeKey)]);
    const general = await firstHit(candidates, inner);
    if (general !== null) {
      return general;
    }
    for (const round of plan) {
      let guesses: string[];
      if (round.forms === 'en') {
        guesses = english;
      } else if (portuguese) {
        guesses = await portugueseRound(display, round, tried);
      } else {
        continue;
      }
      const hit = await firstHit(guesses, round.lookup);
      if (hit !== null) {
        return hit;
      }
    }
    const missed = {...last, queriedFor: display};
    emit(missed);
    return missed;
  },
});

// The Portuguese guesses worth a lookup, in order: with existingKeys,
// only those some dictionary holds; without, the first rule guesses.
const portugueseRound = async (
  display: string,
  round: FormsRound,
  tried: Set<string>,
): Promise<string[]> => {
  const notTried = (words: string[]): string[] =>
    words.filter(word => !tried.has(normalizeKey(word)));
  if (round.existingKeys !== undefined) {
    const guesses = notTried(portugueseGuesses(display));
    if (guesses.length === 0) {
      return [];
    }
    try {
      const found = await round.existingKeys(guesses.map(normalizeKey));
      return guesses.filter(word => found.has(normalizeKey(word)));
    } catch {
      // Fall through to the guesses one at a time.
    }
  }
  return notTried(portugueseCandidates(display)).slice(0, MAX_SEQUENTIAL);
};
