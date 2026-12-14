// Find in book (ADR-0013): matching names in page text, and scanning
// the open document through the SDK with progress, Stop and a page cache.

import {
  cleanPageText,
  createBookSearch,
  findMentions,
  isSearchableBook,
  NO_TEXT_GIVE_UP,
  pageHit,
  searchTerms,
  snippetAround,
  type BookSearchDeps,
  type FindProgress,
  type NameProgress,
} from '../src/core/notes/bookSearch';

const ok = <T>(result: T) => Promise.resolve({success: true, result});
const fail = () => Promise.resolve({success: false, error: {code: 1, message: 'no'}});

describe('page text and names', () => {
  it('joins hyphenated line breaks, straightens apostrophes and squashes space', () => {
    expect(cleanPageText('Moi-\n raine said’s\n\n  hello­world')).toBe("Moiraine said's helloworld");
    expect(cleanPageText('well -\nknown')).toBe('well - known');
    expect(cleanPageText('  ')).toBe('');
  });

  it('cleans and orders the names, longest first, without duplicates', () => {
    expect(searchTerms(['Rand', ' Rand al’Thor ', 'rand', '', '  '])).toEqual(["rand al'thor", 'rand']);
  });

  it('matches whole words only, any case, after an apostrophe or before one', () => {
    const page = "Rand's sword. Randland is far; RAND ran. Grand rand-bow";
    expect(findMentions(page, ['rand']).map(([s]) => page.slice(s, s + 4))).toEqual(['Rand', 'RAND', 'rand']);
  });

  it('counts a name inside a longer nickname once', () => {
    const page = "Rand al'Thor met Rand.";
    expect(findMentions(page, searchTerms(['Rand', "Rand al'Thor"]))).toEqual([
      [0, 12],
      [17, 21],
    ]);
  });

  it('matches accented names whole, and caseless scripts anywhere', () => {
    expect(findMentions('Éowyn and Éowynne', ['éowyn'])).toHaveLength(1);
    expect(findMentions('Straße Straßen', ['straße'])).toHaveLength(1);
    expect(findMentions('他见到了哈利波特和哈利', ['哈利'])).toHaveLength(2);
    expect(findMentions('agent 007 and 0070', ['007'])).toHaveLength(1);
  });

  it('cuts a snippet at word breaks around the mention', () => {
    const page = 'one two three four five six seven eight nine ten Rand eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen';
    const at = page.indexOf('Rand');
    const snip = snippetAround(page, at, at + 4);
    expect(snip.startsWith('…')).toBe(true);
    expect(snip.endsWith('…')).toBe(true);
    expect(snip).toContain('Rand');
    expect(snip).not.toMatch(/… |\w…\w/);
    expect(snippetAround('Rand here', 0, 4)).toBe('Rand here');
    // No space to cut at: cut mid-word.
    const long = 'x'.repeat(40) + 'Rand' + 'y'.repeat(60);
    expect(snippetAround(long, 40, 44)).toBe(`…${'x'.repeat(30)}Rand${'y'.repeat(50)}…`);
  });

  it('builds a page hit, or null when the page has no mention', () => {
    expect(pageHit(3, 'Rand met Rand', ['rand'])).toEqual({page: 3, count: 2, snippet: 'Rand met Rand'});
    expect(pageHit(3, 'nobody', ['rand'])).toBeNull();
    // Lower-casing a dotted capital I changes the length: snippet from the start.
    expect(pageHit(0, 'İstanbul and Rand', ['rand'])?.snippet).toBe('İstanbul and Rand');
  });

  it('searches documents, not handwritten notes', () => {
    expect(isSearchableBook('/Document/WoT/Eye.epub')).toBe(true);
    expect(isSearchableBook('/Note/Ideas.NOTE')).toBe(false);
    expect(isSearchableBook(null)).toBe(false);
    expect(isSearchableBook('  ')).toBe(false);
  });
});

type Book = {path: string | null; pages: Array<string | null>; current?: number | null};

const fakeDeps = (book: Book, over: Partial<BookSearchDeps> = {}) => {
  let now = 0;
  const reads: number[] = [];
  const deps: BookSearchDeps = {
    comm: {
      getCurrentPageNum: jest.fn(() => (book.current === null ? fail() : ok(book.current ?? 0))) as never,
      jumpToPage: jest.fn(() => ok(true)) as never,
    },
    doc: {
      getCurrentDocText: jest.fn((page: number) => {
        reads.push(page);
        now += 300;
        const text = book.pages[page];
        return text === null || text === undefined ? fail() : ok(text);
      }) as never,
      getCurrentTotalPages: jest.fn(() => ok(book.pages.length)) as never,
    },
    currentBook: jest.fn(async () => book.path),
    closePopup: jest.fn(),
    logger: {log: jest.fn()},
    timeoutMs: 50,
    clock: () => now,
    ...over,
  };
  return {deps, reads};
};

const BOOK = '/Document/WoT/Eye.epub';

describe('createBookSearch', () => {
  it('reads every page in order and reports progress about once a second', async () => {
    const {deps} = fakeDeps({
      path: BOOK,
      current: 3,
      pages: ['Rand', 'nobody', 'the Dragon Reborn rode', '', 'Rand and Rand', 'x', 'Rand'],
    });
    const search = createBookSearch(deps);
    const reports: FindProgress[] = [];
    const result = await search.find(['Rand', 'Dragon Reborn'], p => reports.push(p)).done;
    expect(result.state).toBe('done');
    expect(result.scanned).toBe(7);
    expect(result.total).toBe(7);
    expect(result.current).toBe(3);
    expect(result.hits.map(h => [h.page, h.count])).toEqual([
      [0, 1],
      [2, 1],
      [4, 2],
      [6, 1],
    ]);
    // Start, then every ~1000 ms of reading (300 ms a page), then the end.
    expect(reports[0]).toMatchObject({state: 'searching', scanned: 0, hits: []});
    expect(reports.map(r => r.scanned)).toEqual([0, 4, 7]);
    expect(reports[reports.length - 1]).toBe(result);
  });

  it('keeps page text for a second search of the same book', async () => {
    const book: Book = {path: BOOK, pages: ['Rand', 'Mat', 'Perrin']};
    const {deps, reads} = fakeDeps(book);
    const search = createBookSearch(deps);
    await search.find(['Rand'], () => undefined).done;
    expect(reads).toEqual([0, 1, 2]);
    const second = await search.find(['Perrin'], () => undefined).done;
    expect(reads).toEqual([0, 1, 2]);
    expect(second.hits.map(h => h.page)).toEqual([2]);
    // A different page count (re-flowed EPUB) reads again.
    book.pages = ['Rand', 'Mat', 'Perrin', 'Egwene'];
    await search.find(['Egwene'], () => undefined).done;
    expect(reads).toEqual([0, 1, 2, 0, 1, 2, 3]);
  });

  it('retries pages that failed to read, but keeps empty ones', async () => {
    const book: Book = {path: BOOK, pages: ['Rand', null, '']};
    const {deps, reads} = fakeDeps(book);
    const search = createBookSearch(deps);
    const first = await search.find(['Rand'], () => undefined).done;
    expect(first.state).toBe('done');
    await search.find(['Rand'], () => undefined).done;
    expect(reads).toEqual([0, 1, 2, 1]);
  });

  it('stops when asked, keeping what it found', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: ['Rand', 'Rand', 'Rand', 'Rand']});
    const search = createBookSearch(deps);
    const handle = search.find(['Rand'], p => {
      if (p.state === 'searching') {
        handle.stop();
      }
    });
    const result = await handle.done;
    expect(result.state).toBe('stopped');
    expect(result.scanned).toBe(0);
  });

  it('a new search stops the one still running', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: Array(20).fill('Rand')});
    const search = createBookSearch(deps);
    const first = search.find(['Rand'], () => undefined);
    const second = search.find(['Rand'], () => undefined);
    expect((await first.done).state).toBe('stopped');
    expect((await second.done).state).toBe('done');
  });

  it('gives up as "no text" on a note, an unknown page count, no names, or unreadable pages', async () => {
    const note = createBookSearch(fakeDeps({path: '/Note/a.note', pages: ['Rand']}).deps);
    expect((await note.find(['Rand'], () => undefined).done).state).toBe('noText');

    const noTotal = fakeDeps({path: BOOK, pages: ['Rand']});
    noTotal.deps.doc.getCurrentTotalPages = jest.fn(() => fail()) as never;
    expect((await createBookSearch(noTotal.deps).find(['Rand'], () => undefined).done).state).toBe('noText');

    const empty = createBookSearch(fakeDeps({path: BOOK, pages: ['Rand']}).deps);
    expect((await empty.find(['  '], () => undefined).done).state).toBe('noText');

    const scanned = fakeDeps({path: BOOK, pages: Array(50).fill(null)});
    const result = await createBookSearch(scanned.deps).find(['Rand'], () => undefined).done;
    expect(result.state).toBe('noText');
    expect(scanned.reads).toHaveLength(NO_TEXT_GIVE_UP);

    const blank = createBookSearch(fakeDeps({path: BOOK, pages: ['', '', '']}).deps);
    expect((await blank.find(['Rand'], () => undefined).done).state).toBe('noText');
  });

  it('keeps going past unreadable pages once text was seen', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: ['x', ...Array(NO_TEXT_GIVE_UP + 1).fill(null), 'Rand']});
    const result = await createBookSearch(deps).find(['Rand'], () => undefined).done;
    expect(result.state).toBe('done');
    expect(result.hits.map(h => h.page)).toEqual([NO_TEXT_GIVE_UP + 2]);
  });

  it('reports an unknown reader page as null', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: ['Rand'], current: null});
    expect((await createBookSearch(deps).find(['Rand'], () => undefined).done).current).toBeNull();
  });

  it('turns a crash into "no text" and logs it', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: ['Rand']});
    deps.currentBook = jest.fn(async () => {
      throw new Error('bridge down');
    });
    const reports: FindProgress[] = [];
    const result = await createBookSearch(deps).find(['Rand'], p => reports.push(p)).done;
    expect(result.state).toBe('noText');
    expect(reports).toEqual([result]);
    expect(deps.logger.log).toHaveBeenCalledWith('[find] search failed: bridge down');
  });

  it('canSearch follows the open file', async () => {
    expect(await createBookSearch(fakeDeps({path: BOOK, pages: []}).deps).canSearch()).toBe(true);
    expect(await createBookSearch(fakeDeps({path: '/Note/a.note', pages: []}).deps).canSearch()).toBe(false);
    expect(await createBookSearch(fakeDeps({path: null, pages: []}).deps).canSearch()).toBe(false);
  });

  it('jumpTo closes the popup and goes to the page', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: []});
    const search = createBookSearch(deps);
    expect(await search.jumpTo(5)).toBe(true);
    expect(deps.closePopup).toHaveBeenCalled();
    expect(deps.comm.jumpToPage).toHaveBeenCalledWith(5);
    deps.comm.jumpToPage = jest.fn(() => fail()) as never;
    expect(await search.jumpTo(5)).toBe(false);
  });

  it('uses the real clock and default timings when none are given', async () => {
    const {deps} = fakeDeps({path: BOOK, pages: ['Rand']});
    delete deps.clock;
    delete deps.timeoutMs;
    const result = await createBookSearch(deps).find(['Rand'], () => undefined).done;
    expect(result.state).toBe('done');
  });
});

describe('scanNames', () => {
  const PAGES = [
    'Moiraine rode in. The Aes Sedai looked at Moiraine.',
    'Then Lan spoke. He said Lan was tired. Rand followed.',
    'Later, Lan met Moiraine and Rand.',
    // Past the reader's page: never read.
    'Ishamael waited. Ishamael smiled at Ishamael.',
  ];

  it('reads only up to the reader\'s page and leaves out notes', async () => {
    const {deps, reads} = fakeDeps({path: BOOK, current: 2, pages: PAGES});
    const reports: NameProgress[] = [];
    const result = await createBookSearch(deps).scanNames(['rand'], p => reports.push(p)).done;
    expect(reads).toEqual([0, 1, 2]);
    expect(result).toEqual({
      state: 'done',
      scanned: 3,
      total: 3,
      book: BOOK,
      names: [
        {name: 'Lan', count: 3},
        {name: 'Moiraine', count: 3},
      ],
    });
    expect(reports[0]).toMatchObject({state: 'searching', scanned: 0, names: []});
    expect(reports[reports.length - 1]).toBe(result);
  });

  it('keeps what it found when stopped, and has nothing without the reader\'s page', async () => {
    const {deps} = fakeDeps({path: BOOK, current: 2, pages: PAGES});
    const search = createBookSearch(deps);
    const handle = search.scanNames([], p => {
      if (p.state === 'searching' && p.scanned === 0) {
        handle.stop();
      }
    });
    expect(await handle.done).toMatchObject({state: 'stopped', names: []});

    // The reader's page unknown: worth another try, not "no text".
    const lost = fakeDeps({path: BOOK, current: null, pages: PAGES});
    expect(await createBookSearch(lost.deps).scanNames([], () => undefined).done).toMatchObject({
      state: 'noPage',
      total: 0,
    });
    expect(lost.reads).toEqual([]);
    // A handwritten note has no text, whatever the page.
    const note = fakeDeps({path: '/Note/Ideas.note', current: null, pages: PAGES});
    expect(await createBookSearch(note.deps).scanNames([], () => undefined).done).toMatchObject({state: 'noText'});
  });

  it('turns a crash into "no text"', async () => {
    const {deps} = fakeDeps({path: BOOK, current: 0, pages: PAGES});
    deps.currentBook = jest.fn(async () => Promise.reject(null));
    const result = await createBookSearch(deps).scanNames([], () => undefined).done;
    expect(result).toEqual({state: 'noText', scanned: 0, total: 0, book: null, names: []});
    expect(deps.logger.log).toHaveBeenCalledWith('[find] search failed: null');
  });
});
