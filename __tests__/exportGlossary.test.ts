// Glossary export (ADR-0013): Markdown to read, CSV for a spreadsheet.

import {
  CSV_COLUMNS,
  csvField,
  describeExport,
  escapeMarkdown,
  exportFileName,
  glossaryCsv,
  glossaryMarkdown,
  noteLines,
  type ExportLabels,
} from '../src/core/notes/exportGlossary';
import type {Note, NoteEvent} from '../src/core/notes/types';

const EYE = '/storage/emulated/0/Document/Wheel of Time/Eye of the World.epub';
const HUNT = '/storage/emulated/0/Document/Wheel of Time/Great Hunt.epub';

let nextEvent = 1;
const event = (over: Partial<NoteEvent>): NoteEvent => ({
  id: nextEvent++,
  kind: 'note',
  at: '2026-03-01T00:00:00.000Z',
  book: EYE,
  page: null,
  totalPages: 800,
  anchor: null,
  text: null,
  ...over,
});

const note = (over: Partial<Note>): Note => ({
  id: 1,
  word: 'x',
  definition: '',
  category: null,
  glossary: {id: 2, name: 'Wheel of Time'},
  aliases: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: null,
  events: [],
  ...over,
});

const LABELS: ExportLabels = {
  title: 'Wheel of Time',
  categories: {
    character: 'Characters',
    place: 'Places',
    magic: 'Magic',
    group: 'Groups',
    item: 'Items',
    term: 'Terms',
  },
  uncategorized: 'Notes',
  nicknames: 'Nicknames',
  page: n => `p. ${n}`,
  empty: 'No notes yet.',
};

const RAND = note({
  id: 7,
  word: 'Rand',
  definition: 'A shepherd from the Two Rivers.\nTall, red hair.\n\nMay be the Dragon.',
  category: 'character',
  aliases: ['Dragon Reborn', "Car'a'carn"],
  updatedAt: '2026-03-02T00:00:00.000Z',
  events: [
    event({kind: 'created', page: 39}),
    event({page: 120, text: 'Kills a Trolloc'}),
    event({page: 40, text: 'Runs from the farm'}),
    event({kind: 'renamed', text: 'Rand al Thor'}),
    event({page: null, text: 'Ask Tam'}),
    event({page: 41, text: '   '}),
  ],
});
const MAT = note({id: 8, word: 'mat', category: 'character', events: [event({page: 52, text: 'Takes the dagger'})]});
const CAEMLYN = note({id: 9, word: 'Caemlyn', category: 'place'});
const TEA = note({id: 10, word: 'tea'});

describe('names and paths', () => {
  it('makes a file name a file system can hold', () => {
    expect(exportFileName('Wheel of Time', 'md')).toBe('Glossary - Wheel of Time.md');
    expect(exportFileName('A/B: "C"? <D>|*\\', 'csv')).toBe('Glossary - A_B_ _C__ _D____.csv');
    // Two names that differ only there stay two files.
    expect(exportFileName('Dune: Messiah', 'md')).not.toBe(exportFileName('Dune Messiah', 'md'));
    expect(exportFileName('  ..Dune\tChronicles..  ', 'md')).toBe('Glossary - Dune Chronicles.md');
    expect(exportFileName('Bad' + String.fromCharCode(0, 31, 127) + 'Name', 'md')).toBe('Glossary - BadName.md');
    expect(exportFileName(' . .. ', 'md')).toBe('Glossary - Untitled.md');
    expect(exportFileName(' / . ', 'md')).toBe('Glossary - _.md');
    const long = exportFileName('x'.repeat(200), 'md');
    expect(long).toBe(`Glossary - ${'x'.repeat(80)}.md`);
    // At most 200 bytes of name: 3 a CJK character, 4 an emoji.
    expect(exportFileName('\u6f22'.repeat(80), 'md')).toBe(`Glossary - ${'\u6f22'.repeat(66)}.md`);
    expect(exportFileName('\u{1F600}'.repeat(80), 'md')).toBe(`Glossary - ${'\u{1F600}'.repeat(50)}.md`);
    expect(exportFileName('\u00e9'.repeat(80), 'md')).toBe(`Glossary - ${'\u00e9'.repeat(80)}.md`);
  });

  it('describes where the files went from where storage begins', () => {
    expect(
      describeExport([
        '/storage/emulated/0/EXPORT/SnDict/Glossary - X.md',
        '/storage/emulated/0/EXPORT/SnDict/Glossary - X.csv',
      ]),
    ).toBe('EXPORT/SnDict/Glossary - X.md, .csv');
    expect(describeExport(['/other/Glossary - X.md'])).toBe('/other/Glossary - X.md');
    expect(describeExport([])).toBe('');
  });
});

describe('noteLines', () => {
  it('keeps page-stamped lines with text, book by book, then by page', () => {
    const n = note({
      events: [
        event({book: HUNT, page: 5, text: 'b5'}),
        event({book: EYE, page: 9, text: 'e9'}),
        event({book: HUNT, page: 2, text: 'b2'}),
        event({book: null, page: 1, text: 'none'}),
        event({book: HUNT, page: null, text: 'b?'}),
        event({book: HUNT, page: 2, text: 'b2 again'}),
        event({kind: 'edited', text: 'old summary'}),
        event({text: null}),
      ],
    });
    expect(noteLines(n).map(e => e.text)).toEqual(['b2', 'b2 again', 'b5', 'b?', 'e9', 'none']);
  });
});

describe('Markdown', () => {
  it('escapes what Markdown would read as formatting', () => {
    expect(escapeMarkdown('a*b_c [d] <e> `f` |g| ~h~ \\i')).toBe(
      'a\\*b\\_c \\[d\\] \\<e\\> \\`f\\` \\|g\\| \\~h\\~ \\\\i',
    );
    expect(escapeMarkdown('# not a heading')).toBe('\\# not a heading');
    expect(escapeMarkdown('- not a list')).toBe('\\- not a list');
    expect(escapeMarkdown('  + not a list')).toBe('  \\+ not a list');
    expect(escapeMarkdown('> not a quote')).toBe('\\> not a quote');
    expect(escapeMarkdown('12. not a list')).toBe('12\\. not a list');
    expect(escapeMarkdown('3) not a list')).toBe('3\\) not a list');
    expect(escapeMarkdown('=== not a rule')).toBe('\\=== not a rule');
    expect(escapeMarkdown('Mid-sentence - and 2. are fine')).toBe('Mid-sentence - and 2. are fine');
  });

  it('groups by type, A–Z, with nicknames, summary and page-stamped lines', () => {
    expect(glossaryMarkdown([TEA, RAND, CAEMLYN, MAT], LABELS)).toBe(
      [
        '# Wheel of Time',
        '## Characters',
        '### mat',
        '- **p. 53:** Takes the dagger',
        '### Rand',
        "*Nicknames:* Dragon Reborn, Car'a'carn",
        'A shepherd from the Two Rivers.  \nTall, red hair.\n\nMay be the Dragon.',
        '- **p. 41:** Runs from the farm\n- **p. 121:** Kills a Trolloc\n- Ask Tam',
        '## Places',
        '### Caemlyn',
        '## Notes',
        '### tea',
      ].join('\n\n') + '\n',
    );
  });

  it('names the book on each line when the lines come from several books', () => {
    const n = note({
      word: 'Moiraine',
      definition: '- Aes Sedai\n',
      events: [
        event({book: EYE, page: 9, text: 'Arrives\nin Emond\'s Field'}),
        event({book: HUNT, page: 0, text: 'Leaves'}),
        event({book: null, page: null, text: 'Somewhere'}),
      ],
    });
    expect(glossaryMarkdown([n], {...LABELS, title: 'W*T'})).toBe(
      [
        '# W\\*T',
        '## Notes',
        '### Moiraine',
        '\\- Aes Sedai',
        "- **Eye of the World, p. 10:** Arrives  \n  in Emond's Field\n- **Great Hunt, p. 1:** Leaves\n- Somewhere",
      ].join('\n\n') + '\n',
    );
  });

  it('keeps notes whose names differ only in case in the order they were made', () => {
    const md = glossaryMarkdown([note({id: 3, word: 'Mat'}), note({id: 2, word: 'mat'})], LABELS);
    expect(md.indexOf('### mat')).toBeLessThan(md.indexOf('### Mat'));
  });

  it('follows the reader type order, then types left out of it by name, then notes with none', () => {
    const notes = [
      note({id: 1, word: 'Rocinante', category: 't1'}),
      note({id: 2, word: 'Ceres', category: 'place'}),
      note({id: 3, word: 'OPA', category: 't3'}),
      note({id: 4, word: 'Protomolecule', category: 'zz'}),
      note({id: 5, word: 'Holden', category: 'character'}),
      note({id: 6, word: 'Spin', category: null}),
    ];
    const labels: ExportLabels = {
      ...LABELS,
      categories: {...LABELS.categories, t1: 'Ships', t3: 'Factions'},
      typeOrder: ['place', 't1', 'character'],
    };
    const headings = glossaryMarkdown(notes, labels)
      .split('\n')
      .filter(line => line.startsWith('## '));
    expect(headings).toEqual(['## Places', '## Ships', '## Characters', '## Factions', '## zz', '## Notes']);
  });

  it('says when the glossary is empty', () => {
    expect(glossaryMarkdown([], LABELS)).toBe('# Wheel of Time\n\n*No notes yet.*\n');
  });
});

describe('CSV', () => {
  it('quotes fields as RFC 4180 does and keeps formulas as text', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a, b')).toBe('"a, b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvField('-1, then')).toBe("\"'-1, then\"");
    expect(csvField('@x')).toBe("'@x");
    expect(csvField('')).toBe('');
  });

  it('writes a BOM, a header and one row per note A–Z with CRLF line ends', () => {
    const csv = glossaryCsv([RAND, TEA, MAT], 'Wheel of Time');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const rows = csv.slice(1).split('\r\n');
    expect(rows).toEqual([
      CSV_COLUMNS.join(','),
      'Wheel of Time,mat,,character,,p. 53: Takes the dagger,2026-01-01T00:00:00.000Z,',
      'Wheel of Time,Rand,"Dragon Reborn, Car\'a\'carn",character,' +
        '"A shepherd from the Two Rivers.\nTall, red hair.\n\nMay be the Dragon.",' +
        '"p. 41: Runs from the farm\np. 121: Kills a Trolloc\nAsk Tam",' +
        '2026-01-01T00:00:00.000Z,2026-03-02T00:00:00.000Z',
      'Wheel of Time,tea,,,,,2026-01-01T00:00:00.000Z,',
      '',
    ]);
  });

  it('names the book on each line when the lines come from several books', () => {
    const n = note({
      word: 'Perrin',
      events: [event({book: EYE, page: 2, text: 'Axe'}), event({book: HUNT, page: null, text: 'Wolves'})],
    });
    const csv = glossaryCsv([n], 'General');
    expect(csv).toContain('"Eye of the World, p. 3: Axe\nGreat Hunt: Wolves"');
  });

  it('writes a built-in type as its key and an added type by its name', () => {
    const ship = note({id: 3, word: 'Rocinante', category: 't1'});
    const odd = note({id: 4, word: 'Ceres', category: 't9'});
    const csv = glossaryCsv([RAND, ship, odd], 'Expanse', {character: 'Crew', t1: 'Ship'});
    expect(csv).toContain('Expanse,Rocinante,,Ship,');
    expect(csv).toContain('Expanse,Ceres,,t9,');
    expect(csv).toContain(`"Dragon Reborn, Car'a'carn",character,`);
    expect(csv).not.toContain('Crew');
  });

  it('is a header alone for an empty glossary', () => {
    expect(glossaryCsv([], 'General')).toBe(String.fromCharCode(0xfeff) + CSV_COLUMNS.join(',') + '\r\n');
  });
});
