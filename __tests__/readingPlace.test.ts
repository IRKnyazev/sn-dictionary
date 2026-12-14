// Reading place for notes (ADR-0013) and the shared SDK deadline.

import {
  baseName,
  bookTitle,
  cachedCurrentBook,
  folderOf,
  readPlace,
  scaledPage,
  type PlaceDeps,
} from '../src/core/notes/readingPlace';
import {callWithDeadline} from '../src/sdk/withDeadline';

const okRes = <T,>(result: T) => ({success: true, result});
const failRes = {success: false, error: {code: 1, message: 'nope'}};

const deps = (over: Partial<{
  path: unknown;
  page: unknown;
  total: unknown;
  text: unknown;
}> = {}): PlaceDeps & {logger: {log: jest.Mock}} => ({
  comm: {
    getCurrentFilePath: jest.fn(async () => (over.path ?? okRes('/Document/WoT/Eye.epub')) as never),
    getCurrentPageNum: jest.fn(async () => (over.page ?? okRes(41)) as never),
  },
  doc: {
    getCurrentDocText: jest.fn(async () => (over.text ?? okRes('It began. Rand ran up the hill. Then rain.')) as never),
    getCurrentTotalPages: jest.fn(async () => (over.total ?? okRes(800)) as never),
  },
  logger: {log: jest.fn()},
  timeoutMs: 50,
});

describe('readPlace', () => {
  it('reads book, page, page count and the sentence around the term', async () => {
    expect(await readPlace(deps(), 'Rand')).toEqual({
      book: '/Document/WoT/Eye.epub',
      page: 41,
      totalPages: 800,
      anchor: 'Rand ran up the hill.',
    });
  });

  it('skips the page text without a term, and degrades each failing piece to null', async () => {
    const d = deps({path: failRes, total: failRes});
    expect(await readPlace(d)).toEqual({book: null, page: 41, totalPages: null, anchor: null});
    expect(d.doc.getCurrentDocText).not.toHaveBeenCalled();
    expect(d.logger.log).toHaveBeenCalledWith(expect.stringContaining('[notes] getCurrentFilePath unavailable'));
    expect((await readPlace(deps(), '  ')).anchor).toBeNull();
  });

  it('tries each term until one is on the page', async () => {
    expect((await readPlace(deps(), ["Rand's", 'Rand'])).anchor).toBe('Rand ran up the hill.');
    expect((await readPlace(deps(), ['Mat', 'Perrin'])).anchor).toBeNull();
  });

  it('has no anchor without a page or page text', async () => {
    expect((await readPlace(deps({page: failRes}), 'Rand')).anchor).toBeNull();
    expect((await readPlace(deps({text: failRes}), 'Rand')).anchor).toBeNull();
  });

  it('uses a 3 s deadline by default', async () => {
    jest.useFakeTimers();
    try {
      const d = deps();
      delete d.timeoutMs;
      d.comm.getCurrentFilePath = () => new Promise(() => undefined);
      const pending = readPlace(d);
      await jest.advanceTimersByTimeAsync(3000);
      expect((await pending).book).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('cachedCurrentBook', () => {
  it('remembers the path for the TTL, then asks again', async () => {
    const d = deps();
    let now = 0;
    const current = cachedCurrentBook(d, 2000, () => now);
    expect(await current()).toBe('/Document/WoT/Eye.epub');
    now = 1999;
    await current();
    expect(d.comm.getCurrentFilePath).toHaveBeenCalledTimes(1);
    now = 2000;
    await current();
    expect(d.comm.getCurrentFilePath).toHaveBeenCalledTimes(2);
  });

  it('defaults to Date.now, a 2 s TTL and a 3 s deadline', async () => {
    const d = deps();
    delete d.timeoutMs;
    const current = cachedCurrentBook(d);
    await current();
    await current();
    expect(d.comm.getCurrentFilePath).toHaveBeenCalledTimes(1);
  });
});

describe('path helpers', () => {
  it('split paths', () => {
    expect(baseName('/a/b/c.epub')).toBe('c.epub');
    expect(baseName('c.epub')).toBe('c.epub');
    expect(folderOf('/a/b/c.epub')).toBe('/a/b');
    expect(folderOf('/c.epub')).toBe('');
    expect(folderOf('c.epub')).toBe('');
    expect(bookTitle('/a/The Eye of the World.epub')).toBe('The Eye of the World');
    expect(bookTitle('/a/.hidden')).toBe('.hidden');
    expect(bookTitle('/a/noext')).toBe('noext');
  });
});

describe('scaledPage', () => {
  it('keeps the page when the layout is the same or unknown', () => {
    expect(scaledPage(40, 800, 800)).toBe(40);
    expect(scaledPage(40, null, 800)).toBe(40);
    expect(scaledPage(40, 800, null)).toBe(40);
    expect(scaledPage(40, 0, 800)).toBe(40);
  });

  it('scales by the change in page count and stays inside the book', () => {
    expect(scaledPage(400, 800, 400)).toBe(200);
    expect(scaledPage(799, 800, 1000)).toBe(999);
    expect(scaledPage(900, 900, 900)).toBe(899);
    expect(scaledPage(-3, null, null)).toBe(0);
    expect(scaledPage(5, 10, 0)).toBe(5);
  });
});

describe('callWithDeadline', () => {
  it('returns the result, or null with a tagged log on failure or a throw', async () => {
    const logger = {log: jest.fn()};
    expect(await callWithDeadline('t', 'ok', async () => okRes(3), 50, logger)).toBe(3);
    expect(await callWithDeadline('t', 'bad', async () => failRes as never, 50, logger)).toBeNull();
    expect(
      await callWithDeadline(
        't',
        'sync',
        () => {
          throw new Error('boom');
        },
        50,
        logger,
      ),
    ).toBeNull();
    expect(logger.log).toHaveBeenCalledWith('[t] sync unavailable: boom');
  });
});
