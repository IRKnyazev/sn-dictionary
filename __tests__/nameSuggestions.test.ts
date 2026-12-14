// "Names you might want to note" (ADR-0013): recurring capitalized names
// in the pages read so far.

import {
  createNameTally,
  MAX_NAME_WORDS,
  NAME_LIMIT,
  tokenize,
} from '../src/core/notes/nameSuggestions';
import {cleanPageText} from '../src/core/notes/pageText';

const names = (pages: string[], exclude: string[] = [], limit?: number) => {
  const tally = createNameTally();
  pages.forEach(p => tally.addPage(p));
  return tally.result(exclude, limit);
};

describe('tokenize', () => {
  it('keeps inner apostrophes and hyphens, and marks sentence starts and joins', () => {
    expect(tokenize("Rand al'Thor, a half-man. \"Go,\" said Mat (Cauthon)... Rand: Ok")).toEqual([
      {word: 'Rand', start: true, joined: false},
      {word: "al'Thor", start: false, joined: true},
      {word: 'a', start: false, joined: false},
      {word: 'half-man', start: false, joined: true},
      {word: 'Go', start: true, joined: false},
      {word: 'said', start: true, joined: false},
      {word: 'Mat', start: false, joined: true},
      {word: 'Cauthon', start: true, joined: false},
      {word: 'Rand', start: true, joined: false},
      {word: 'Ok', start: true, joined: false},
    ]);
    expect(tokenize("'tis -dash- end' ")).toEqual([
      {word: 'tis', start: true, joined: false},
      {word: 'dash', start: false, joined: false},
      {word: 'end', start: false, joined: false},
    ]);
    expect(tokenize('')).toEqual([]);
  });

  it('guillemets, dialogue dashes and ¿ ¡ open speech', () => {
    const starts = (text: string) => tokenize(text).map(t => t.start);
    expect(starts('disse «Então João')).toEqual([true, true, false]);
    expect(starts('disse ‹Então João')).toEqual([true, true, false]);
    expect(starts('sagte „Dann Hans')).toEqual([true, true, false]);
    expect(starts('disse — Então João')).toEqual([true, true, false]);
    expect(starts('dijo – Entonces Juan')).toEqual([true, true, false]);
    expect(starts('dijo ¿Entonces Juan')).toEqual([true, true, false]);
    expect(starts('dijo ¡Entonces Juan')).toEqual([true, true, false]);
  });
});

describe('name tally', () => {
  it('a word opening speech in guillemets is not taken for a name', () => {
    expect(
      names(['Ele disse: «Então João saiu.» Depois disse «Então Maria ficou.» Depois viu João e Maria.']),
    ).toEqual([
      {name: 'João', count: 2},
      {name: 'Maria', count: 2},
    ]);
  });

  it('finds names seen mid-sentence, counting sentence starts too', () => {
    expect(
      names([
        'Moiraine smiled. They followed Moiraine. Moiraine left.',
        'He saw Perrin once.',
      ]),
    ).toEqual([{name: 'Moiraine', count: 3}]);
  });

  it('needs a mid-sentence sighting, and leaves out words seen in lower case', () => {
    expect(names(['Suddenly it rained. Suddenly it stopped.'])).toEqual([]);
    expect(names(['Then it rained. Then it stopped. then'])).toEqual([]);
    expect(names(['He saw the Light. The Light shone. light came.', 'by the Light'])).toEqual([]);
  });

  it('keeps multi-word names whole, and strips an ordinary first word at a sentence start', () => {
    expect(
      names([
        'They rode to the Two Rivers. In the Two Rivers it rained.',
        'Then Aes Sedai came. Then Aes Sedai left. then',
        'Aes Sedai again. Mat Cauthon laughed. Mat Cauthon ran.',
      ]),
    ).toEqual([
      // Twice after "Then", once starting a page.
      {name: 'Aes Sedai', count: 3},
      {name: 'Two Rivers', count: 2},
    ]);
  });

  it('keeps a whole name at a sentence start when its first word is not an ordinary one', () => {
    expect(names(['Mat Cauthon laughed. She saw Mat Cauthon.'])).toEqual([{name: 'Mat Cauthon', count: 2}]);
  });

  it('drops possessives, headings in capitals, "I" and titles alone, and long runs', () => {
    expect(
      names([
        "CHAPTER ONE The ride. He met Egwene's father. Egwene's mother smiled. CHAPTER",
        "Then I said I'm fine. She told Mr Smith. He said Mr Smith twice. so I'll go.",
        'they saw A B. so A B. we Ran Far Away To The Sea. Ran Far Away To The Sea.',
      ]),
    ).toEqual([
      {name: 'Egwene', count: 2},
      {name: 'Mr Smith', count: 2},
    ]);
    expect(MAX_NAME_WORDS).toBe(4);
  });

  it('leaves out notes and nicknames in any case, and shows the most common spelling', () => {
    expect(
      names(['met Rand and RAND and Rand. met Mat. met Mat. met mAt', 'saw MacKenzie, saw Mackenzie, saw MacKenzie'], [' RAND ', 'mat']),
    ).toEqual([{name: 'MacKenzie', count: 3}]);
    // A tie between spellings goes alphabetically.
    const [first] = ['DeLuca', 'Deluca'].sort((a, b) => a.localeCompare(b));
    expect(names(['saw DeLuca, saw Deluca.'])).toEqual([{name: first, count: 2}]);
  });

  it('ranks by times seen, then A–Z, and shows the first few', () => {
    const pages = ['saw Zed, saw Zed, saw Zed. saw Amy, saw Amy. saw Bo, saw Bo.'];
    expect(names(pages).map(n => n.name)).toEqual(['Zed', 'Amy', 'Bo']);
    expect(names(pages, [], 2).map(n => n.name)).toEqual(['Zed', 'Amy']);
    const many = Array.from({length: NAME_LIMIT + 5}, (_, i) => `saw Name${String.fromCharCode(65 + (i % 26))}${i}, saw Name${String.fromCharCode(65 + (i % 26))}${i}.`);
    expect(names(many)).toHaveLength(NAME_LIMIT);
  });

  it('reads single-quoted speech as a sentence start, as the page text has it', () => {
    const page = cleanPageText(
      'He said, \u2018Then Rand went home.\u2019 Later, \u2018Then Rand came back.\u2019 Rand smiled at Mat\u2019s horse, at Rand.',
    );
    // Not "Then Rand": the closing quote before "Rand smiled" is no start.
    expect(names([page])).toEqual([{name: 'Rand', count: 4}]);
  });

  it('leaves out a note written with a curly apostrophe', () => {
    const page = cleanPageText('saw Muad\u2019Dib, saw Muad\u2019Dib.');
    expect(names([page])).toEqual([{name: "Muad'Dib", count: 2}]);
    expect(names([page], ['Muad\u2019Dib'])).toEqual([]);
  });

  it('ignores scripts without case', () => {
    expect(names(['他见到了哈利。他见到了哈利。'])).toEqual([]);
  });
});
