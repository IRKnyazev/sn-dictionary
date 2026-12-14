import {
  accentVariants,
  isPortugueseWord,
  portugueseCandidates,
  portugueseGuesses,
} from '../src/core/dict/portugueseForms';

// The guesses are a superset (most are not words): the test asserts that
// the right headword is among them and comes before the wrong readings
// that matter.
const has = (word: string, lemma: string): boolean => portugueseCandidates(word).includes(lemma);
const before = (word: string, first: string, second: string): boolean => {
  const list = portugueseCandidates(word);
  return list.indexOf(first) >= 0 && (list.indexOf(second) < 0 || list.indexOf(first) < list.indexOf(second));
};

describe('portugueseCandidates — attached pronouns', () => {
  test.each([
    ['fazê-lo', 'fazer'],
    ['amá-la', 'amar'],
    ['parti-los', 'partir'],
    ['pô-lo', 'pôr'],
    ['fê-lo', 'fez'],
    ['fê-lo', 'fazer'],
    ['amamo-lo', 'amamos'],
    ['disse-lhe', 'disse'],
    ['disse-lhe', 'dizer'],
    ['encontrou-se', 'encontrou'],
    ['encontrou-se', 'encontrar'],
    ['vamo-nos', 'vamos'],
    ['dão-no', 'dão'],
    ['dá-no-lo', 'dar'],
    ['dir-lhe-ei', 'direi'],
    ['dir-lhe-ei', 'dizer'],
    ['fá-lo-á', 'fará'],
    ['fá-lo-á', 'fazer'],
    ['amá-lo-ia', 'amaria'],
    ['amá-lo-ia', 'amar'],
  ])('%s -> %s', (word, lemma) => {
    expect(has(word, lemma)).toBe(true);
  });

  test('the infinitive comes first after -lo', () => {
    expect(portugueseCandidates('fazê-lo')[0]).toBe('fazer');
  });

  test('a compound noun is not read as a verb with a pronoun', () => {
    expect(portugueseCandidates('guarda-chuvas')).toEqual(
      expect.arrayContaining(['guarda-chuva']),
    );
    expect(portugueseCandidates('guarda-chuvas').some(c => c.endsWith('ar'))).toBe(false);
  });

  test('a third part that is neither a pronoun nor an ending is not a verb', () => {
    expect(portugueseCandidates('disse-lhe-casa')).not.toContain('disse');
    expect(portugueseCandidates('disse-lhe-casa')).not.toContain('dizer');
  });
});

describe('portugueseCandidates — nouns and adjectives', () => {
  test.each([
    ['canções', 'canção'],
    ['pães', 'pão'],
    ['mãos', 'mão'],
    ['animais', 'animal'],
    ['papéis', 'papel'],
    ['níveis', 'nível'],
    ['fáceis', 'fácil'],
    ['lençóis', 'lençol'],
    ['azuis', 'azul'],
    ['barris', 'barril'],
    ['homens', 'homem'],
    ['ingleses', 'inglês'],
    ['flores', 'flor'],
    ['vozes', 'voz'],
    ['países', 'país'],
    ['casas', 'casa'],
    ['bonitas', 'bonito'],
    ['professora', 'professor'],
    ['portuguesa', 'português'],
    ['leoa', 'leão'],
    ['irmã', 'irmão'],
    ['gatinho', 'gato'],
    ['casinha', 'casa'],
    ['lindíssimo', 'lindo'],
    ['felizmente', 'feliz'],
    ['rapidamente', 'rapido'],
  ])('%s -> %s', (word, lemma) => {
    expect(has(word, lemma)).toBe(true);
  });

  test('a plural noun prefers its singular over a verb reading', () => {
    expect(before('casas', 'casa', 'casar')).toBe(true);
    expect(before('pares', 'par', 'parar')).toBe(true);
  });
});

describe('portugueseCandidates — verbs', () => {
  test.each([
    ['falaram', 'falar'],
    ['falávamos', 'falar'],
    ['comeu', 'comer'],
    ['partiu', 'partir'],
    ['partiremos', 'partir'],
    ['fiquei', 'ficar'],
    ['cheguei', 'chegar'],
    ['comecei', 'começar'],
    ['conheço', 'conhecer'],
    ['protejo', 'proteger'],
    ['foi', 'ser'],
    ['foi', 'ir'],
    ['tinha', 'ter'],
    ['trouxeram', 'trazer'],
    ['estiveram', 'estar'],
    ['disse', 'dizer'],
    ['pude', 'poder'],
    ['vimos', 'ver'],
    ['vimos', 'vir'],
    ['farei', 'fazer'],
    ['posto', 'pôr'],
  ])('%s -> %s', (word, lemma) => {
    expect(has(word, lemma)).toBe(true);
  });
});

describe('portugueseCandidates — spellings', () => {
  test.each([
    ['acção', 'ação'],
    ['óptimo', 'ótimo'],
    ['director', 'diretor'],
    ['idéia', 'ideia'],
    ['heróico', 'heroico'],
    ['freqüente', 'frequente'],
    ['vôo', 'voo'],
    ['lêem', 'leem'],
    ['económico', 'econômico'],
    ['econômico', 'económico'],
    ['António', 'antônio'],
  ])('%s -> %s', (word, lemma) => {
    expect(has(word, lemma)).toBe(true);
  });

  test('every old-spelling change at once', () => {
    expect(has('acçõespt', 'açõespt')).toBe(true);
  });
});

describe('portugueseCandidates — input', () => {
  test('upper case is folded', () => {
    expect(has('Casas', 'casa')).toBe(true);
  });

  test('not one Portuguese-looking word: nothing', () => {
    expect(portugueseCandidates('duas casas')).toEqual([]);
    expect(portugueseCandidates('C++')).toEqual([]);
    expect(portugueseCandidates('')).toEqual([]);
    expect(portugueseCandidates('a-b-c-d')).toEqual([]);
  });

  test('never contains the word itself or repeats', () => {
    const list = portugueseCandidates('casas');
    expect(list).not.toContain('casas');
    expect(new Set(list).size).toBe(list.length);
  });

  test('isPortugueseWord', () => {
    expect(isPortugueseWord('Fazê-lo')).toBe(true);
    expect(isPortugueseWord('canções')).toBe(true);
    expect(isPortugueseWord('two words')).toBe(false);
    expect(isPortugueseWord('3D')).toBe(false);
  });
});

describe('accentVariants', () => {
  test.each([
    ['acao', 'ação'],
    ['licoes', 'lições'],
    ['mae', 'mãe'],
    ['orgaos', 'órgãos'],
    ['voce', 'você'],
    ['nao', 'não'],
    ['tambem', 'também'],
    ['sabado', 'sábado'],
    ['coracao', 'coração'],
    ['informacoes', 'informações'],
    ['paes', 'pães'],
    ['maos', 'mãos'],
  ])('%s -> %s', (word, accented) => {
    expect(accentVariants(word)).toContain(accented);
  });

  test('a fixed ending comes first', () => {
    expect(accentVariants('acao')[0]).toBe('ação');
  });

  test('a word with any accent gets none', () => {
    expect(accentVariants('você')).toEqual([]);
    expect(accentVariants('two words')).toEqual([]);
  });

  test('one change only when not deep', () => {
    expect(accentVariants('coracao', false)).toContain('coração');
    expect(accentVariants('tambem', false)).toContain('também');
    expect(accentVariants('coracao', false).length).toBeLessThan(accentVariants('coracao').length);
    // Two marks away and no ending fix: only the deep pass finds it.
    expect(accentVariants('peca', false)).not.toContain('pêça');
    expect(accentVariants('acucar')).toContain('açúcar');
    expect(accentVariants('acucar', false)).not.toContain('açúcar');
  });

  test('never contains the word itself or repeats', () => {
    const list = accentVariants('coracao');
    expect(list).not.toContain('coracao');
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('portugueseGuesses', () => {
  test('rules first, then accents of the word and of each rule guess', () => {
    const list = portugueseGuesses('faceis');
    expect(list).toContain('fáceis');
    expect(list).toContain('fácil');
    expect(list.indexOf('facil')).toBeLessThan(list.indexOf('fácil'));
    expect(portugueseGuesses('rapidamente')).toContain('rápido');
    expect(portugueseGuesses('licoes')).toContain('lição');
    expect(portugueseGuesses('cafezinho')).toContain('café');
  });

  test('is capped', () => {
    expect(portugueseGuesses('coracao', 5)).toHaveLength(5);
  });

  test('nothing for text that is not one word', () => {
    expect(portugueseGuesses('duas casas')).toEqual([]);
  });
});
