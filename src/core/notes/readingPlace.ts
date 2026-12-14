// Where the reader is: book, page, page count and the sentence around a
// term. Read from the same SDK getters as lookup history (ADR-0011),
// each with a deadline, so a hung or failing getter leaves that piece
// null instead of blocking a save.

import type {APIResponse, Logger} from '../../sdk/types';
import {callWithDeadline} from '../../sdk/withDeadline';
import {sentenceAround} from '../dict/sqlite/lookupHistory';
import type {ReadingPlace} from './types';

export type PlaceDeps = {
  comm: {
    getCurrentFilePath: () => Promise<APIResponse<string>>;
    getCurrentPageNum: () => Promise<APIResponse<number>>;
  };
  doc: {
    getCurrentDocText: (page: number) => Promise<APIResponse<string>>;
    getCurrentTotalPages: () => Promise<APIResponse<number>>;
  };
  logger: Pick<Logger, 'log'>;
  timeoutMs?: number;
};

// The reader's place. With `term`, also the sentence around it on the
// current page (null for a handwritten note, which has no page text).
// Several terms are tried in order: the selection ("Rand's") may not be
// on the page as typed when the name ("Rand") is.
export const readPlace = async (
  deps: PlaceDeps,
  term?: string | readonly string[],
): Promise<ReadingPlace> => {
  const terms = (typeof term === 'string' ? [term] : term ?? []).filter(
    x => x.trim() !== '',
  );
  const ms = deps.timeoutMs ?? 3000;
  const ctx = <T>(name: string, call: () => Promise<APIResponse<T>>) =>
    callWithDeadline('notes', name, call, ms, deps.logger);
  const [book, page, totalPages] = await Promise.all([
    ctx('getCurrentFilePath', () => deps.comm.getCurrentFilePath()),
    ctx('getCurrentPageNum', () => deps.comm.getCurrentPageNum()),
    ctx('getCurrentTotalPages', () => deps.doc.getCurrentTotalPages()),
  ]);
  let anchor: string | null = null;
  if (terms.length > 0 && page !== null) {
    const text = await ctx('getCurrentDocText', () =>
      deps.doc.getCurrentDocText(page),
    );
    for (const t of terms) {
      anchor = text === null ? null : sentenceAround(text, t);
      if (anchor !== null) {
        break;
      }
    }
  }
  return {book, page, totalPages, anchor};
};

// The open book's path, remembered for `ttlMs`. A lookup that retries
// past punctuation runs the notes source once per round; this keeps it
// to one SDK call per lookup.
export const cachedCurrentBook = (
  deps: Pick<PlaceDeps, 'comm' | 'logger' | 'timeoutMs'>,
  ttlMs: number = 2000,
  clock: () => number = Date.now,
): (() => Promise<string | null>) => {
  let cached: {at: number; value: Promise<string | null>} | null = null;
  return () => {
    const now = clock();
    if (cached !== null && now - cached.at < ttlMs) {
      return cached.value;
    }
    const value = callWithDeadline(
      'notes',
      'getCurrentFilePath',
      () => deps.comm.getCurrentFilePath(),
      deps.timeoutMs ?? 3000,
      deps.logger,
    );
    cached = {at: now, value};
    return value;
  };
};

// File name of a path; the path itself when it has no slash.
export const baseName = (path: string): string =>
  path.slice(path.lastIndexOf('/') + 1);

// Folder of a path ('' at the root or with no slash).
export const folderOf = (path: string): string => {
  const at = path.lastIndexOf('/');
  return at <= 0 ? '' : path.slice(0, at);
};

// A book's title: its file name without the extension.
export const bookTitle = (path: string): string => {
  const name = baseName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

// Where to jump for a page recorded under another layout. EPUB pages
// reflow when the font changes, so a page number is scaled by how the
// page count changed. Returns a 0-based page inside the book.
export const scaledPage = (
  page: number,
  thenTotal: number | null,
  nowTotal: number | null,
): number => {
  let target = page;
  if (thenTotal !== null && nowTotal !== null && thenTotal > 0 && nowTotal > 0 && thenTotal !== nowTotal) {
    target = Math.round((page * nowTotal) / thenTotal);
  }
  if (nowTotal !== null && nowTotal > 0) {
    target = Math.min(target, nowTotal - 1);
  }
  return Math.max(0, target);
};
