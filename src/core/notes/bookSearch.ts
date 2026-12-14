// Find in this book (ADR-0013): read the open document page by page
// through the SDK and list the pages that mention a name or any of its
// nicknames. Pages are read in order, so the first hit is the first
// mention as soon as it is found. Page text is kept in memory for the
// open book, so a second search (after jumping to a page and coming
// back) runs without reading the pages again.

import type {APIResponse, Logger} from '../../sdk/types';
import {callWithDeadline} from '../../sdk/withDeadline';

export type PageHit = {
  // 0-based, as the SDK counts.
  page: number;
  // Mentions on the page (a name inside a longer nickname counts once).
  count: number;
  // A short stretch of text around the first mention.
  snippet: string;
};

export type FindState = 'searching' | 'done' | 'stopped' | 'noText';

export type FindProgress = {
  state: FindState;
  // Pages read so far, and the book's page count (0 when unknown).
  scanned: number;
  total: number;
  // The reader's page when the search started (0-based), if known.
  current: number | null;
  // In page order.
  hits: PageHit[];
};

export type FindHandle = {
  stop(): void;
  done: Promise<FindProgress>;
};

export type BookSearch = {
  // True when the open file is a document with page text (not a
  // handwritten note).
  canSearch(): Promise<boolean>;
  find(terms: readonly string[], onProgress: (p: FindProgress) => void): FindHandle;
  // Close the popup and go to a page of the open book.
  jumpTo(page: number): Promise<boolean>;
};

export type BookSearchDeps = {
  comm: {
    getCurrentPageNum: () => Promise<APIResponse<number>>;
    jumpToPage: (page: number) => Promise<APIResponse<boolean>>;
  };
  doc: {
    getCurrentDocText: (page: number) => Promise<APIResponse<string>>;
    getCurrentTotalPages: () => Promise<APIResponse<number>>;
  };
  // The open file's path (cached briefly by the caller).
  currentBook: () => Promise<string | null>;
  closePopup: () => void;
  logger: Pick<Logger, 'log'>;
  timeoutMs?: number;
  // How often progress is reported while searching. Every report
  // redraws the popup, which is slow on e-ink.
  progressEveryMs?: number;
  clock?: () => number;
};

// Pages that fail to read in a row, with no text seen yet, before the
// search gives up as "no searchable text".
export const NO_TEXT_GIVE_UP = 5;
const SNIPPET_BEFORE = 30;
const SNIPPET_AFTER = 50;

// Handwritten notes have no page text to search.
export const isSearchableBook = (path: string | null): boolean =>
  path !== null && path.trim() !== '' && !/\.note$/i.test(path.trim());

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
const isWordChar = (ch: string | undefined): boolean =>
  ch !== undefined && (ch.toLowerCase() !== ch.toUpperCase() || (ch >= '0' && ch <= '9'));

// The names to look for: cleaned like page text, lower-cased, without
// duplicates, longest first so "Rand al'Thor" claims its words before
// "Rand" does.
export const searchTerms = (terms: readonly string[]): string[] => {
  const seen = new Set<string>();
  for (const term of terms) {
    const t = cleanPageText(term).toLowerCase();
    if (t !== '') {
      seen.add(t);
    }
  }
  return [...seen].sort((a, b) => b.length - a.length);
};

// Every whole-word mention of the terms in one cleaned page, as
// [start, end) ranges in page order. A mention inside a longer one
// already found is not counted again.
export const findMentions = (page: string, terms: readonly string[]): Array<[number, number]> => {
  const lower = page.toLowerCase();
  const found: Array<[number, number]> = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const at = lower.indexOf(term, from);
      if (at < 0) {
        break;
      }
      const end = at + term.length;
      from = at + 1;
      const whole = !isWordChar(lower[at - 1]) && !isWordChar(lower[end]);
      const overlaps = found.some(([s, e]) => at < e && end > s);
      if (whole && !overlaps) {
        found.push([at, end]);
      }
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
};

// A short stretch around a mention, cut at word breaks.
export const snippetAround = (page: string, start: number, end: number): string => {
  let from = Math.max(0, start - SNIPPET_BEFORE);
  let to = Math.min(page.length, end + SNIPPET_AFTER);
  if (from > 0) {
    const space = page.indexOf(' ', from);
    from = space >= 0 && space < start ? space + 1 : from;
  }
  if (to < page.length) {
    const space = page.lastIndexOf(' ', to);
    to = space > end ? space : to;
  }
  return `${from > 0 ? '…' : ''}${page.slice(from, to)}${to < page.length ? '…' : ''}`;
};

// One page's hit, or null when the page doesn't mention the terms.
export const pageHit = (page: number, text: string, terms: readonly string[]): PageHit | null => {
  const mentions = findMentions(text, terms);
  if (mentions.length === 0) {
    return null;
  }
  // Lower-casing can change a string's length (a dotted capital I); the
  // offsets are then off, so the snippet comes from the page start.
  const [start, end] = text.toLowerCase().length === text.length ? mentions[0] : [0, 0];
  return {page, count: mentions.length, snippet: snippetAround(text, start, end)};
};

type PageCache = {book: string; total: number; pages: Map<number, string | null>};

export const createBookSearch = (deps: BookSearchDeps): BookSearch => {
  const ms = deps.timeoutMs ?? 3000;
  const every = deps.progressEveryMs ?? 1000;
  const clock = deps.clock ?? Date.now;
  const sdk = <T>(name: string, call: () => Promise<APIResponse<T>>) =>
    callWithDeadline('find', name, call, ms, deps.logger);
  // Cleaned text of the open book's pages (null: the page couldn't be
  // read). A different book or page count (an EPUB re-flowed at another
  // font size) starts it afresh.
  let cache: PageCache | null = null;
  let running: {stopped: boolean} | null = null;

  const pageText = async (c: PageCache, page: number): Promise<string | null> => {
    if (c.pages.has(page)) {
      return c.pages.get(page) as string | null;
    }
    const raw = await sdk('getCurrentDocText', () => deps.doc.getCurrentDocText(page));
    const text = raw === null ? null : cleanPageText(raw);
    // A failed read is retried next time; an empty page is kept.
    if (text !== null) {
      c.pages.set(page, text);
    }
    return text;
  };

  const run = async (
    terms: string[],
    onProgress: (p: FindProgress) => void,
    token: {stopped: boolean},
  ): Promise<FindProgress> => {
    const [book, total, current] = await Promise.all([
      deps.currentBook(),
      sdk('getCurrentTotalPages', () => deps.doc.getCurrentTotalPages()),
      sdk('getCurrentPageNum', () => deps.comm.getCurrentPageNum()),
    ]);
    const progress: FindProgress = {
      state: 'searching',
      scanned: 0,
      total: total ?? 0,
      current,
      hits: [],
    };
    if (!isSearchableBook(book) || total === null || total <= 0 || terms.length === 0) {
      return {...progress, state: 'noText'};
    }
    if (cache === null || cache.book !== book || cache.total !== total) {
      cache = {book: book as string, total, pages: new Map()};
    }
    const c = cache;
    onProgress({...progress, hits: []});
    let lastReport = clock();
    let sawText = false;
    let failures = 0;
    for (let page = 0; page < total; page++) {
      if (token.stopped) {
        return {...progress, hits: [...progress.hits], state: 'stopped'};
      }
      const text = await pageText(c, page);
      progress.scanned = page + 1;
      if (text === null) {
        failures += 1;
        if (!sawText && failures >= NO_TEXT_GIVE_UP) {
          return {...progress, hits: [], state: 'noText'};
        }
        continue;
      }
      failures = 0;
      sawText = sawText || text !== '';
      const hit = pageHit(page, text, terms);
      if (hit !== null) {
        progress.hits.push(hit);
      }
      if (clock() - lastReport >= every) {
        lastReport = clock();
        onProgress({...progress, hits: [...progress.hits]});
      }
    }
    return {...progress, hits: [...progress.hits], state: sawText ? 'done' : 'noText'};
  };

  return {
    canSearch: async () => isSearchableBook(await deps.currentBook()),
    find: (raw, onProgress) => {
      // One search at a time: a new one stops the last.
      if (running !== null) {
        running.stopped = true;
      }
      const token = {stopped: false};
      running = token;
      const done = run(searchTerms(raw), onProgress, token)
        .catch((e: unknown): FindProgress => {
          deps.logger.log(`[find] search failed: ${(e as Error).message}`);
          return {state: 'noText', scanned: 0, total: 0, current: null, hits: []};
        })
        .then(result => {
          if (running === token) {
            running = null;
          }
          onProgress(result);
          return result;
        });
      return {
        stop: () => {
          token.stopped = true;
        },
        done,
      };
    },
    jumpTo: async page => {
      deps.closePopup();
      const jumped = await sdk('jumpToPage', () => deps.comm.jumpToPage(page));
      return jumped === true;
    },
  };
};
