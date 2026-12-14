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
// Streaming, tuned for e-ink (every popup change is a screen refresh):
// the exact round streams as before, minus its empty final snapshot when
// candidates follow (that would flash "not found" before the answer).
// Fallback rounds only forward snapshots that already carry a hit, so the
// loading placeholders don't redraw once per round; a full miss ends with
// one final snapshot.

import type {DictLookup, LookupOnUpdate, LookupResult} from '../lookup';
import {lookupVariants} from './lookupVariants';

export const withLookupFallback = (inner: DictLookup): DictLookup => ({
  async lookup(text: string, onUpdate?: LookupOnUpdate): Promise<LookupResult> {
    const {display, candidates} = lookupVariants(text);
    if (candidates.length === 0) {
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
    for (const candidate of candidates) {
      const result = await inner.lookup(
        candidate,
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
    }
    const missed = {...last, queriedFor: display};
    emit(missed);
    return missed;
  },
});
