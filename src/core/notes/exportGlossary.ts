// Glossary export (ADR-0013): one glossary as a Markdown file to read and
// a CSV file for a spreadsheet, written to EXPORT/SnDict/ where they can
// be copied over USB. Pure: the caller supplies the notes and the
// localized words; index.js writes the files.

import {bookTitle} from './readingPlace';
import {NOTE_CATEGORIES, isBuiltInCategory, type Note, type NoteCategory, type NoteEvent} from './types';

// The localized words of the Markdown file. The CSV keeps English column
// names and the stable type keys, so that a spreadsheet or a script can
// rely on them in any language.
export type ExportLabels = {
  // The glossary's name as shown (General is localized).
  title: string;
  // A name per type key; a key without one shows as itself.
  categories: Record<NoteCategory, string>;
  // The reader's type order for the headings; types used by notes but
  // not listed follow A–Z. Defaults to the built-in order.
  typeOrder?: readonly NoteCategory[];
  // Heading for notes without a type.
  uncategorized: string;
  nicknames: string;
  // A 1-based page number, e.g. "p. 12".
  page: (n: number) => string;
  // Shown when the glossary has no notes.
  empty: string;
};

export const CSV_COLUMNS = [
  'glossary',
  'name',
  'nicknames',
  'type',
  'summary',
  'lines',
  'created',
  'updated',
] as const;

// Where the user sees shared storage begin.
const STORAGE_ROOT = '/storage/emulated/0/';
const MAX_NAME_CHARS = 80;
// A file name may be 255 bytes. CJK takes 3 a character and emoji 4, and
// the native write adds ".tmp", so the name itself stays under this.
const MAX_NAME_BYTES = 200;
const BOM = String.fromCharCode(0xfeff);

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

const utf8Bytes = (c: string): number => {
  const code = c.codePointAt(0) as number;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

// "Glossary - <name>.<ext>": control characters taken out, and the ones a
// file name can't hold made "_" (so that "Dune: Messiah" and "Dune
// Messiah" stay two files).
export const exportFileName = (title: string, ext: 'md' | 'csv'): string => {
  const kept = Array.from(oneLine(title))
    .filter(c => {
      const code = c.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .map(c => ('\\/:*?"<>|'.includes(c) ? '_' : c))
    .join('');
  let bytes = 0;
  const name = Array.from(oneLine(kept).replace(/^[.\s]+|[.\s]+$/g, ''))
    .slice(0, MAX_NAME_CHARS)
    .filter(c => (bytes += utf8Bytes(c)) <= MAX_NAME_BYTES)
    .join('')
    .trim();
  return `Glossary - ${name === '' ? 'Untitled' : name}.${ext}`;
};

// "EXPORT/SnDict/Glossary - X.md, .csv": the first path from where the
// user sees storage begin, then the other files' extensions.
export const describeExport = (paths: readonly string[]): string => {
  const [first = '', ...rest] = paths;
  const shown = first.startsWith(STORAGE_ROOT) ? first.slice(STORAGE_ROOT.length) : first;
  const exts = rest.map(p => p.slice(p.lastIndexOf('.')));
  return [shown, ...exts].join(', ');
};

const byName = (a: Note, b: Note): number =>
  a.word.localeCompare(b.word, undefined, {sensitivity: 'base'}) || a.id - b.id;

// The page-stamped lines of a note, book by book (in the order they were
// first written in), then by page; lines without a page last.
export const noteLines = (note: Note): NoteEvent[] => {
  const lines = note.events.filter(e => e.kind === 'note' && (e.text ?? '').trim() !== '');
  const books: (string | null)[] = [];
  for (const e of lines) {
    if (!books.includes(e.book)) {
      books.push(e.book);
    }
  }
  const pageKey = (e: NoteEvent) => (e.page === null ? Number.POSITIVE_INFINITY : e.page);
  return lines
    .map((e, i) => ({e, i}))
    .sort(
      (x, y) =>
        books.indexOf(x.e.book) - books.indexOf(y.e.book) ||
        pageKey(x.e) - pageKey(y.e) ||
        x.i - y.i,
    )
    .map(x => x.e);
};

// Name the book on each line only when the glossary's lines come from
// more than one book.
const linesFromManyBooks = (notes: readonly Note[]): boolean => {
  const books = new Set<string | null>();
  for (const note of notes) {
    for (const e of noteLines(note)) {
      books.add(e.book);
    }
  }
  return books.size > 1;
};

// "Book, p. 12" / "p. 12" / "Book" / "".
const lineWhere = (e: NoteEvent, page: (n: number) => string, withBook: boolean): string => {
  const parts: string[] = [];
  if (withBook && e.book !== null) {
    parts.push(bookTitle(e.book));
  }
  if (e.page !== null) {
    parts.push(page(e.page + 1));
  }
  return parts.join(', ');
};

// ---- Markdown ----

// Characters that mean something to Markdown anywhere in a line, and
// what starts a heading, quote, list or rule at the start of one.
const MD_INLINE = /[\\`*_[\]<>|~]/g;
const MD_LINE_START = /^(\s*)(#|>|[-+=]|\d+[.)])/;

export const escapeMarkdown = (text: string): string =>
  text.replace(MD_INLINE, c => '\\' + c).replace(MD_LINE_START, (_m, space, mark) => {
    // "12." → "12\.": a list number only needs its dot escaped.
    const escaped = /^\d/.test(mark) ? mark.slice(0, -1) + '\\' + mark.slice(-1) : '\\' + mark;
    return space + escaped;
  });

// A summary keeps its line breaks and paragraphs.
const markdownBlock = (text: string, indent = ''): string =>
  text
    .trim()
    .split(/\n\s*\n/)
    .map(para =>
      para
        .split('\n')
        .map(line => escapeMarkdown(line.trim()))
        .join('  \n' + indent),
    )
    .join('\n\n' + indent);

const markdownNote = (note: Note, labels: ExportLabels, withBook: boolean): string => {
  const out = [`### ${escapeMarkdown(oneLine(note.word))}`];
  if (note.aliases.length > 0) {
    const names = note.aliases.map(a => escapeMarkdown(oneLine(a))).join(', ');
    out.push(`*${escapeMarkdown(labels.nicknames)}:* ${names}`);
  }
  if (note.definition.trim() !== '') {
    out.push(markdownBlock(note.definition));
  }
  const lines = noteLines(note).map(e => {
    const where = lineWhere(e, labels.page, withBook);
    const text = markdownBlock(e.text as string, '  ');
    return where === '' ? `- ${text}` : `- **${escapeMarkdown(where)}:** ${text}`;
  });
  if (lines.length > 0) {
    out.push(lines.join('\n'));
  }
  return out.join('\n\n');
};

// The glossary as Markdown: a heading per type (in the type order, notes
// without a type last), then each note A–Z with its nicknames, summary
// and page-stamped lines.
export const glossaryMarkdown = (notes: readonly Note[], labels: ExportLabels): string => {
  const out = [`# ${escapeMarkdown(oneLine(labels.title))}`];
  if (notes.length === 0) {
    out.push(`*${escapeMarkdown(labels.empty)}*`);
    return out.join('\n\n') + '\n';
  }
  const withBook = linesFromManyBooks(notes);
  const label = (key: NoteCategory): string => labels.categories[key] ?? key;
  const listed = [...(labels.typeOrder ?? NOTE_CATEGORIES)];
  const others = [
    ...new Set(
      notes.map(n => n.category).filter((c): c is NoteCategory => c !== null && !listed.includes(c)),
    ),
  ].sort((a, b) => label(a).localeCompare(label(b)));
  const groups: [string, Note[]][] = [
    ...[...listed, ...others].map(c => [label(c), notes.filter(n => n.category === c)] as [string, Note[]]),
    [labels.uncategorized, notes.filter(n => n.category === null)],
  ];
  for (const [heading, members] of groups) {
    if (members.length === 0) {
      continue;
    }
    out.push(`## ${escapeMarkdown(heading)}`);
    for (const note of [...members].sort(byName)) {
      out.push(markdownNote(note, labels, withBook));
    }
  }
  return out.join('\n\n') + '\n';
};

// ---- CSV ----

// Text a spreadsheet would run as a formula; a leading apostrophe makes
// it plain text.
const FORMULA_START = /^[=+\-@\t\r]/;

// RFC 4180: quote a field holding a comma, quote or line break, doubling
// its quotes.
export const csvField = (value: string): string => {
  const safe = FORMULA_START.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};

const csvRow = (fields: readonly string[]): string => fields.map(csvField).join(',');

// One row per note (A–Z), with a byte-order mark so that Excel reads it
// as UTF-8, and CRLF line ends. The lines column holds the page-stamped
// lines, one per line inside the cell. The type column holds a built-in
// type's stable English key ("character"), and for a type the reader
// added (key "t3") the name they gave it, from `typeNames`.
export const glossaryCsv = (
  notes: readonly Note[],
  title: string,
  typeNames: Readonly<Record<NoteCategory, string>> = {},
): string => {
  const typeCell = (key: NoteCategory | null): string =>
    key === null ? '' : isBuiltInCategory(key) ? key : typeNames[key] ?? key;
  const withBook = linesFromManyBooks(notes);
  const page = (n: number) => `p. ${n}`;
  const rows = [csvRow(CSV_COLUMNS)];
  for (const note of [...notes].sort(byName)) {
    const lines = noteLines(note).map(e => {
      const where = lineWhere(e, page, withBook);
      const text = (e.text as string).trim();
      return where === '' ? text : `${where}: ${text}`;
    });
    rows.push(
      csvRow([
        title,
        note.word,
        note.aliases.join(', '),
        typeCell(note.category),
        note.definition.trim(),
        lines.join('\n'),
        note.createdAt,
        note.updatedAt ?? '',
      ]),
    );
  }
  return BOM + rows.join('\r\n') + '\r\n';
};
