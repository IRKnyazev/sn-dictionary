// Page text as Find in book and the name suggestions read it (ADR-0013).

// Page text as it is matched: soft hyphens and words hyphenated across
// a line break are joined, curly apostrophes made straight, and runs of
// white space made one space.
export const cleanPageText = (text: string): string =>
  text
    .replace(/\u00AD/g, '')
    .replace(/(\S)-[ \t]*\r?\n\s*(?=\S)/g, '$1')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

// A letter or digit. Letters are told by having case, so scripts
// without case (Chinese, Japanese, Thai) match inside a run of text,
// which is how those scripts are written.
export const isWordChar = (ch: string | undefined): boolean =>
  ch !== undefined && (ch.toLowerCase() !== ch.toUpperCase() || (ch >= '0' && ch <= '9'));
