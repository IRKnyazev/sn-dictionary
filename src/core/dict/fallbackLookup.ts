// Wraps a DictLookup so a selection that finds nothing as-is gets a
// second chance under its likely headwords (see lookupVariants): the
// selection without its punctuation, line-break hyphen or possessive, then
// for a single English word its plural / past-tense / comparative base.
//
// The exact text is always looked up first and, when anything has it,
// returned untouched — callers see no change for every lookup that
// already worked. Only when the exact lookup comes back empty are the
// candidates tried, one after another, and the first that some source
// has wins. The result then reports the CLEANED selection as queriedFor
// (what the popup's edit field and not-found line show), so "dog," shows
// as "dog".
//
// Streaming: progress snapshots pass straight through, except an EMPTY
// final snapshot from a round that still has candidates after it — that
// would flash "not found" on e-ink just before the fallback's answer.

import type {DictLookup, LookupOnUpdate, LookupResult} from '../lookup';
import {lookupVariants} from './lookupVariants';

const isEmptyFinal = (snap: LookupResult): boolean =>
  snap.hits.length === 0 && snap.loading.length === 0;

export const withLookupFallback = (inner: DictLookup): DictLookup => ({
  async lookup(text: string, onUpdate?: LookupOnUpdate): Promise<LookupResult> {
    const {display, candidates} = lookupVariants(text);
    if (candidates.length === 0) {
      return inner.lookup(text, onUpdate);
    }

    // Forward a round's snapshots under `queriedFor`, holding back its
    // empty final one unless it is the last round.
    const relay = (
      queriedFor: string,
      lastRound: boolean,
    ): LookupOnUpdate | undefined =>
      onUpdate === undefined
        ? undefined
        : snap => {
            if (!lastRound && isEmptyFinal(snap)) {
              return;
            }
            onUpdate({...snap, queriedFor});
          };

    const exact = await inner.lookup(text, relay(text, false));
    if (exact.hits.length > 0) {
      return exact;
    }
    let last = exact;
    for (let i = 0; i < candidates.length; i++) {
      const lastRound = i === candidates.length - 1;
      const result = await inner.lookup(
        candidates[i],
        relay(display, lastRound),
      );
      if (result.hits.length > 0) {
        return {...result, queriedFor: display};
      }
      last = result;
    }
    return {...last, queriedFor: display};
  },
});
