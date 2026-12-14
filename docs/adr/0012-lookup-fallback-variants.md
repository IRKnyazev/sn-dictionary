# ADR-0012: Lookup fallback — clean the selection, then try its likely headwords

- Status: accepted
- Date: 2026-12-14
- Relates to: ADR-0005 (source precedence by ordering), ADR-0007 (base.db is the dict.org WordNet: headwords only)

## Context and Problem Statement

A selection in the reader rarely arrives as a bare headword. It brings the punctuation next to it (`dog,` `"Aragorn"` `(dog)`), invisible layout characters (a soft hyphen U+00AD, zero-width spaces), a line-break hyphen from a PDF text layer (`drag-` + newline + `on`), a possessive (`Rand's`) or an inflection (`ran`, `dogs`, `Shardblades`). The lookup key (`normalizeKey`) only folds typographic punctuation, case and Unicode form, and the bundled WordNet has no inflected forms or `.syn` aliases, so every one of these missed. A host probe against `createSqliteDictSource` confirmed misses for `dog.`, `dog,`, `"dog"`, `(dog)`, `dogs`, `running`, `ran`, a soft-hyphenated `dog` and a line-broken `do-g`.

It also hurt the user's own words: a reader who selected `Hermione's,`, got "not found", and saved the entry as `Hermione` still got "not found" the next time they selected `Hermione's,`. Saving again only added a second row that lookup never shows (user.db is first-row-wins), which reads as "my edit wasn't saved".

## Decision

Wrap the fan-out (`createMultiDictLookup`) in **`withLookupFallback`** (`src/core/dict/fallbackLookup.ts`), wired in `bootstrap`:

1. The exact text is looked up first. Any hit is returned **untouched**, so every lookup that worked before behaves exactly as before.
2. On a miss, `lookupVariants(text)` (`src/core/dict/lookupVariants.ts`, pure) lists candidates in order, and they are looked up one at a time; the **first candidate any source has wins**:
   1. the cleaned text: invisible characters removed, line-break hyphens joined, whitespace collapsed, punctuation stripped from both ends (symbols that can be part of a term, such as `+ # & < > @`, are kept, so `C++` stays `C++`);
   2. the cleaned text with the line-break hyphen kept (`well-known`);
   3. the cleaned text without a possessive (`'s`, `’s`);
   4. for a single ASCII word: a ~250-entry irregular-form table (`englishIrregulars.ts`: `ran→run`, `mice→mouse`, `worse→bad`), then WordNet-morphy-style suffix rules (`-s/-es/-ies/-ves/-men`, `-ed/-ied`, `-ing/-ying`, `-er/-est/-ier/-iest`) with doubled-consonant and silent-`e` handling. A stem ending consonant-vowel-consonant, or in `c s u v z th dg rg lg`, tries `+e` first (`hoped→hope`, `judged→judge`); otherwise the bare stem goes first (`singing→sing`).
3. A result found by a candidate reports the **cleaned selection** as `queriedFor` (the popup's edit field and not-found line show `dog`, not `dog,`).
4. Streaming, tuned for e-ink (every popup change is a screen refresh): the exact round streams as before, minus its empty final snapshot when candidates follow, so the popup never flashes "not found" just before the answer. Fallback rounds only forward snapshots that carry a hit, so the loading placeholders do not redraw once per round. A full miss ends with one final snapshot. A source that is still priming stays visible as loading.

Candidates are guesses that a dictionary must confirm: a rule that produces a non-word (`visite` from `visited`) costs one extra lookup and nothing else. The rules yield at most about seven candidates.

## Considered Options

- **Strip punctuation inside `normalizeKey`.** It runs at import time too, so every imported dictionary would need re-importing, and terms like `C++` or `AT&T` would lose their keys. Rejected.
- **Build inflections into base.db** (WordNet exception lists plus morphy as alias rows at build time). More complete for WordNet, but it does nothing for the user's own entries or imported dictionaries, and needs a base.db rebuild. The full WordNet exception lists (~6k rows) can still be added to base.db later, on top of this.
- **Look up every candidate in parallel and merge.** Faster on a miss, but N times the work on every miss and a popup mixing several headwords. Rejected; misses are the rarer case and stop at the first hit.
- **Inflection rules for other languages.** Out of scope; only the clean-up (steps 1–3) applies to every script.

## Consequences

- Selections with punctuation, soft or line-break hyphens, possessives, regular plurals and tenses, and common irregular forms now find their entry, in every source including the user's own words.
- A miss costs up to about seven more fan-outs, each an indexed `SELECT` per source (milliseconds). Still to measure on a device with several imported dictionaries.
- A suffix rule can land on a related but different word when both exist (`lunged` → `lung` before `lunge`). The popup always shows the headword it found, so the reader can see it. The exact form always wins when a dictionary has it (`better`, `left`, `news`).
- `queriedFor` on a fallback result is the cleaned selection, not the raw text. Only the popup reads it. Lookup history (ADR-0011) still records the raw selection.
