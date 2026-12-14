// Portuguese headword guesses for a word the dictionaries miss as written.
//
// A Portuguese dictionary lists "fazer", "casa", "canção", "falar"; a
// book prints "fazê-lo", "casinhas", "canções", "falaram". These rules
// turn the printed form into the headwords it may come from:
//
//   - attached pronouns: "disse-lhe" -> "disse", "fazê-lo" -> "fazer",
//     "vamo-nos" -> "vamos", and the future/conditional with the pronoun
//     inside: "dir-lhe-ei" -> "direi", "amá-lo-ia" -> "amaria";
//   - the most common irregular verbs ("foi" -> "ser", "ir"; "tinha" ->
//     "ter"; "trouxeram" -> "trazer");
//   - plurals ("canções" -> "canção", "animais" -> "animal", "homens" ->
//     "homem"), feminine forms ("bonita" -> "bonito"), diminutives
//     ("gatinho" -> "gato"), "-íssimo" and "-mente";
//   - regular verb endings ("falaram" -> "falar", "comeu" -> "comer",
//     "fiquei" -> "ficar");
//   - spellings from before the 1990 agreement ("acção" -> "ação",
//     "óptimo" -> "ótimo", "idéia" -> "ideia", "freqüente" ->
//     "frequente") and the European/Brazilian accent pair ("económico" /
//     "econômico").
//
// accentVariants adds the accents a word typed or printed without them may
// need ("acao" -> "ação", "voce" -> "você"); those are many guesses, so the
// caller checks them all against the dictionary in one query.
//
// Every result is only a guess, most of them not words. The caller keeps
// the first that a Portuguese dictionary has, so the order here is the
// order of preference. Input is one word; anything else gives [].
//
// Explicit character ranges, no \p{…} escapes (see lookupVariants).

import {normalizeKey} from './normalizeKey';

// Lower-case Latin letters with the accents Portuguese uses (and the rest
// of Latin-1), optionally joined by hyphens: "fazê-lo", "dir-lhe-ei",
// "guarda-chuvas".
const LETTERS = 'a-zà-öø-ÿ';
const PT_WORD = new RegExp(`^[${LETTERS}]+(?:-[${LETTERS}]+){0,2}$`);
const HAS_DIACRITIC = /[à-öø-ÿ]/;

// Pronouns that attach to a verb with a hyphen.
const CLITICS = new Set([
  'me', 'te', 'se', 'lhe', 'lhes', 'nos', 'vos',
  'o', 'a', 'os', 'as', 'lo', 'la', 'los', 'las', 'no', 'na', 'nas',
  'mo', 'ma', 'mos', 'mas', 'to', 'ta', 'tos', 'tas',
  'lho', 'lha', 'lhos', 'lhas',
]);
// "-lo" and friends replace a final r, s or z of the verb.
const L_CLITICS = new Set(['lo', 'la', 'los', 'las']);
// Future and conditional endings that follow a pronoun inside the verb.
const MESOCLITIC_ENDINGS = new Set([
  'ei', 'ás', 'á', 'emos', 'eis', 'ão',
  'ia', 'ias', 'íamos', 'íeis', 'iam',
]);

// One accent off a final vowel: "fazê" -> "faze", "amá" -> "ama".
const UNACCENT_LAST: Record<string, string> = {
  'á': 'a', 'â': 'a', 'é': 'e', 'ê': 'e',
  'í': 'i', 'ó': 'o', 'ô': 'o', 'ú': 'u',
};
const unaccentLast = (stem: string): string => {
  const last = stem.slice(-1);
  const plain = UNACCENT_LAST[last];
  return plain === undefined ? stem : stem.slice(0, -1) + plain;
};

// Lemmas of common irregular forms. Each line: lemma(s) before the colon,
// forms after it. A form of two verbs lists both ("foi": ser, ir).
const IRREGULAR_TABLE = `
ser: sou és é somos sois são era eras éramos éreis eram seja sejas sejamos sejais sejam sendo sido sê
ir: vou vais vai vamos ides vão vá vás vades indo ido
ser ir: fui foste foi fomos fostes foram fora foras fôramos fôreis fosse fosses fôssemos fôsseis fossem for fores formos fordes forem
estar: estou estás está estão esteja estejas estejamos estejais estejam esteve
ter: tenho tens tem temos tendes têm tinha tinhas tínhamos tínheis tinham tenha tenhas tenhamos tenhais tenham teve
vir: venho vens vem vindes vêm vinha vinhas vínhamos vínheis vinham venha venhas venhamos venhais venham vim veio vindo
ver vir: vimos
ver: vejo vês vê veem vêem vi viste viu vistes viram veja vejas vejamos vejais vejam visto vira viras víramos víreis visse visses víssemos vísseis vissem vires virmos virdes virem
fazer: faço faz fiz fez faça faças façamos façais façam feito feita feitos feitas farei farás fará faremos fareis farão faria farias faríamos faríeis fariam
dizer: digo diz diga digas digamos digais digam dito dita ditos ditas direi dirás dirá diremos direis dirão diria dirias diríamos diríeis diriam
trazer: trago traz traga tragas tragamos tragais tragam trarei trarás trará traremos trareis trarão traria trarias traríamos traríeis trariam
poder: posso pôde possa possas possamos possais possam
querer: quer quis queira queiras queiramos queirais queiram
saber: sei saiba saibas saibamos saibais saibam
haver: hei hás há hão haja hajas hajamos hajais hajam
caber: caibo caiba caibas caibamos caibais caibam coube
dar: dou dás dá dão dei deste deu demos destes deram dera deras déramos déreis desse desses déssemos désseis dessem der deres dermos derdes derem dê dês deem dêem
pôr: ponho pões põe pomos pondes põem punha punhas púnhamos púnheis punham pôs pondo posto posta postos postas porei porás porá poremos poreis porão poria porias poríamos poríeis poriam ponha ponhas ponhamos ponhais ponham
ler: leio lês lê leem lêem leia leias leiamos leiais leiam
crer: creio crês crê creem crêem creia creiam
ouvir: ouço ouça ouças ouçamos ouçais ouçam
pedir: peço peça peças peçamos peçais peçam
perder: perco perca percas percamos percais percam
valer: valho valha valhas valham
sair: saio sais sai saímos saís saem saía saías saíamos saíeis saíam saí saíste saiu saíram saia saias saiamos saiais saiam
cair: caio cais cai caímos caem caía caíam caí caiu caíram caia caiam
rir: rio ris ri rimos riem
dormir: durmo durma durmas durmamos durmais durmam
abrir: aberto aberta abertos abertas
cobrir: coberto coberta cobertos cobertas
escrever: escrito escrita escritos escritas
`;

const IRREGULAR = new Map<string, string[]>();
for (const line of IRREGULAR_TABLE.trim().split('\n')) {
  const [lemmas, forms] = line.split(':');
  for (const form of forms.trim().split(/\s+/)) {
    IRREGULAR.set(form, lemmas.trim().split(/\s+/));
  }
}

// Stems of the strong preterite ("estive", "estiveram", "estivesse"),
// followed by one of STRONG_ENDINGS.
const STRONG_STEMS: Record<string, string> = {
  estiv: 'estar', tiv: 'ter', fiz: 'fazer', diss: 'dizer', pud: 'poder',
  quis: 'querer', soub: 'saber', houv: 'haver', troux: 'trazer',
  pus: 'pôr', vie: 'vir', coub: 'caber',
};
const STRONG_ENDINGS = [
  'e', 'este', 'emos', 'estes', 'eram',
  'era', 'eras', 'éramos', 'éreis',
  'esse', 'esses', 'éssemos', 'ésseis', 'essem',
  'er', 'eres', 'ermos', 'erdes', 'erem',
];

// Regular verb endings, per infinitive ending.
const REGULAR_ENDINGS: Array<[string, string[]]> = [
  [
    'ar',
    ('o as a amos ais am ei aste ou ámos astes aram ava avas ávamos áveis avam ' +
      'ara aras áramos áreis e es emos eis em asse asses ássemos ásseis assem ' +
      'ares armos ardes arem ando ado ada ados adas ' +
      'arei arás ará aremos areis arão aria arias aríamos aríeis ariam').split(' '),
  ],
  [
    'er',
    ('o es e emos eis em i este eu estes eram ia ias íamos íeis iam ' +
      'era eras êramos êreis a as amos ais am esse esses êssemos êsseis essem ' +
      'eres ermos erdes erem endo ido ida idos idas ' +
      'erei erás erá eremos ereis erão eria erias eríamos eríeis eriam').split(' '),
  ],
  [
    'ir',
    ('o es e imos is em i iste iu istes iram ia ias íamos íeis iam ' +
      'ira iras íramos íreis a as amos ais am isse isses íssemos ísseis issem ' +
      'ires irmos irdes irem indo ido ida idos idas ' +
      'irei irás irá iremos ireis irão iria irias iríamos iríeis iriam').split(' '),
  ],
];
// Longest ending first, so the most specific reading comes first.
const VERB_ENDINGS: Array<[string, string]> = REGULAR_ENDINGS.flatMap(
  ([infinitive, endings]) => endings.map((e): [string, string] => [e, infinitive]),
).sort((a, b) => b[0].length - a[0].length);

const FRONT_VOWEL = /^[eéê]/;
const BACK_VOWEL = /^[oa]/;

// The stem spelling that changes before some endings: "fiqu-ei" (ficar),
// "chegu-ei" (chegar), "comec-ei" (começar), "conheç-o" (conhecer),
// "protej-o" (proteger).
const stemSpellings = (stem: string, ending: string, infinitive: string): string[] => {
  const out = [stem];
  if (infinitive === 'ar' && FRONT_VOWEL.test(ending)) {
    if (stem.endsWith('qu')) {
      out.push(`${stem.slice(0, -2)}c`);
    } else if (stem.endsWith('gu')) {
      out.push(`${stem.slice(0, -2)}g`);
    } else if (stem.endsWith('c')) {
      out.push(`${stem.slice(0, -1)}ç`);
    }
  }
  if (infinitive !== 'ar' && BACK_VOWEL.test(ending)) {
    if (stem.endsWith('ç')) {
      out.push(`${stem.slice(0, -1)}c`);
    } else if (stem.endsWith('j')) {
      out.push(`${stem.slice(0, -1)}g`);
    }
  }
  return out;
};

const verbLemmas = (word: string): string[] => {
  const out: string[] = [];
  const irregular = IRREGULAR.get(word);
  if (irregular !== undefined) {
    out.push(...irregular);
  }
  for (const [stem, lemma] of Object.entries(STRONG_STEMS)) {
    if (word.startsWith(stem) && STRONG_ENDINGS.includes(word.slice(stem.length))) {
      out.push(lemma);
    }
  }
  return out;
};

const regularVerbLemmas = (word: string): string[] => {
  const out: string[] = [];
  for (const [ending, infinitive] of VERB_ENDINGS) {
    if (!word.endsWith(ending) || word.length - ending.length < 2) {
      continue;
    }
    const stem = word.slice(0, -ending.length);
    for (const spelling of stemSpellings(stem, ending, infinitive)) {
      out.push(spelling + infinitive);
    }
  }
  return out;
};

// [suffix, replacements] for plurals, tried in this order; every
// matching rule contributes.
const PLURAL_RULES: Array<[string, string[]]> = [
  ['ões', ['ão']], // canções -> canção
  ['ães', ['ão']], // pães -> pão
  ['ãos', ['ão']], // mãos -> mão
  ['oes', ['ao']], // licoes -> licao (accents follow)
  ['aes', ['ao']],
  ['ais', ['al']], // animais -> animal
  ['éis', ['el']], // papéis -> papel
  ['eis', ['el', 'il']], // níveis -> nível, fáceis -> fácil
  ['óis', ['ol']], // lençóis -> lençol
  ['ois', ['ol']],
  ['uis', ['ul']], // azuis -> azul
  ['is', ['il']], // barris -> barril
  ['ns', ['m']], // homens -> homem
  ['eses', ['ês']], // ingleses -> inglês
  ['res', ['r']], // flores -> flor
  ['zes', ['z']], // vozes -> voz
  ['ses', ['s']], // países -> país
  ['les', ['l']], // males -> mal
  ['s', ['']], // casas -> casa
];

// Feminine and other forms of one singular.
const FORM_RULES: Array<[string, string[]]> = [
  ['ora', ['or']], // professora -> professor
  ['esa', ['ês']], // portuguesa -> português
  ['ona', ['ão']], // valentona -> valentão
  ['oa', ['ão']], // leoa -> leão
  ['ã', ['ão']], // irmã -> irmão
  ['zinho', ['']], // cafezinho -> cafe (accents follow)
  ['zinha', ['']],
  ['inho', ['o']], // gatinho -> gato
  ['inha', ['a']], // casinha -> casa
  ['íssimo', ['o']], // lindíssimo -> lindo
  ['íssima', ['a', 'o']],
  ['issimo', ['o']],
  ['issima', ['a', 'o']],
  ['a', ['o']], // bonita -> bonito
];

const applyRules = (word: string, rules: Array<[string, string[]]>): string[] => {
  const out: string[] = [];
  for (const [suffix, replacements] of rules) {
    if (word.length > suffix.length && word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      out.push(...replacements.map(r => stem + r));
    }
  }
  return out;
};

// Noun and adjective guesses: singulars, then the forms of the word and of
// each singular ("bonitas" -> "bonita" -> "bonito"), then "-mente".
const nominalForms = (word: string): string[] => {
  const singulars = applyRules(word, PLURAL_RULES);
  const out = [...singulars];
  for (const base of [word, ...singulars]) {
    out.push(...applyRules(base, FORM_RULES));
  }
  if (word.length > 6 && word.endsWith('mente')) {
    const stem = word.slice(0, -5);
    out.push(stem, ...applyRules(stem, FORM_RULES));
  }
  return out;
};

// Spellings from before the 1990 agreement, and the European/Brazilian
// accent pair. Each change on its own, then all of them together.
const SPELLING_RULES: Array<[RegExp, string]> = [
  [/c(?=[çt])/g, ''], // acção -> ação, director -> diretor
  [/p(?=[çt])/g, ''], // óptimo -> ótimo, adopção -> adoção
  [/ü/g, 'u'], // freqüente -> frequente
  [/éi/g, 'ei'], // idéia -> ideia
  [/ói/g, 'oi'], // heróico -> heroico
  [/ôo/g, 'oo'], // vôo -> voo
  [/êem/g, 'eem'], // lêem -> leem
];
const ACCENT_PAIRS: Array<[RegExp, string]> = [
  [/é/g, 'ê'], // económico -> econômico
  [/ê/g, 'é'],
  [/ó/g, 'ô'], // António -> Antônio
  [/ô/g, 'ó'],
];

const spellingForms = (word: string): string[] => {
  const out: string[] = [];
  let all = word;
  for (const [pattern, replacement] of SPELLING_RULES) {
    out.push(word.replace(pattern, replacement));
    all = all.replace(pattern, replacement);
  }
  out.push(all);
  for (const [pattern, replacement] of ACCENT_PAIRS) {
    out.push(word.replace(pattern, replacement));
  }
  return out;
};

// Guesses for one word without hyphenated pronouns.
const wordForms = (word: string): string[] => [
  ...verbLemmas(word),
  ...nominalForms(word),
  ...regularVerbLemmas(word),
  ...spellingForms(word),
];

// "fazê-lo" -> fazer / fazes / fez / fazê; "disse-lhe" -> disse;
// "vamo-nos" -> vamo / vamos; "dir-lhe-ei" -> direi; "fá-lo-á" -> fará.
const cliticForms = (word: string): string[] => {
  const parts = word.split('-');
  if (parts.length < 2) {
    return [];
  }
  const [verb, second, third] = parts;
  if (!CLITICS.has(second)) {
    return [];
  }
  const out: string[] = [];
  if (third !== undefined && MESOCLITIC_ENDINGS.has(third)) {
    // Mesoclisis: stem-pronoun-ending. After lo/la the stem lost its r.
    const stem = L_CLITICS.has(second) ? `${unaccentLast(verb)}r` : verb;
    out.push(stem + third, stem);
  } else if (third !== undefined && !CLITICS.has(third)) {
    return [];
  } else {
    // Enclisis, one pronoun ("disse-lhe") or two ("dá-no-lo").
    const last = third ?? second;
    if (L_CLITICS.has(last)) {
      const plain = unaccentLast(verb);
      out.push(`${plain}r`, `${verb}r`, `${plain}s`, `${plain}z`, verb);
    } else {
      out.push(verb);
      if (second === 'nos') {
        out.push(`${verb}s`); // vamo-nos -> vamos
      }
    }
  }
  // The verb under the pronoun may itself be inflected ("encontrou-se"
  // -> "encontrou" -> "encontrar").
  return out.flatMap(form => [form, ...verbLemmas(form), ...regularVerbLemmas(form)]);
};

const unique = (words: string[], exclude: string): string[] => {
  const seen = new Set<string>([normalizeKey(exclude)]);
  const out: string[] = [];
  for (const word of words) {
    const key = normalizeKey(word);
    if (key !== '' && !seen.has(key)) {
      seen.add(key);
      out.push(word);
    }
  }
  return out;
};

// True for a single Portuguese-looking word (letters, at most two
// hyphens). Case does not matter.
export const isPortugueseWord = (text: string): boolean =>
  PT_WORD.test(text.toLowerCase());

// Headword guesses for one word, most likely first, without the word
// itself. Lower case.
export const portugueseCandidates = (text: string): string[] => {
  const word = text.toLowerCase();
  if (!PT_WORD.test(word)) {
    return [];
  }
  const clitic = cliticForms(word);
  if (clitic.length > 0) {
    return unique(clitic, word);
  }
  // A hyphenated word with no pronoun is a compound ("guarda-chuvas"):
  // plural and form rules only.
  return unique(word.includes('-') ? nominalForms(word) : wordForms(word), word);
};

// --- Accents ------------------------------------------------------------

// Endings that almost always carry a tilde or cedilla, fixed before any
// single-letter guess: "acao" -> "ação", "licoes" -> "lições", "mae" ->
// "mãe".
const ACCENT_SUFFIXES: Array<[string, string]> = [
  ['coes', 'ções'],
  ['cao', 'ção'],
  ['oes', 'ões'],
  ['aes', 'ães'],
  ['aos', 'ãos'],
  ['ao', 'ão'],
  ['ae', 'ãe'],
];
// Written stress (at most one per word) and the marks that can come on
// top of it (tilde, cedilla).
const STRESS: Record<string, string[]> = {
  a: ['á', 'â'],
  e: ['é', 'ê'],
  i: ['í'],
  o: ['ó', 'ô'],
  u: ['ú'],
};
const NASAL: Record<string, string[]> = {
  a: ['ã'],
  o: ['õ'],
  c: ['ç'],
};

type Change = {index: number; letter: string};

const changesAt = (word: string, table: Record<string, string[]>): Change[] => {
  const out: Change[] = [];
  for (let index = 0; index < word.length; index++) {
    for (const letter of table[word[index]] ?? []) {
      out.push({index, letter});
    }
  }
  return out;
};

const applyChanges = (word: string, changes: Change[]): string => {
  const letters = word.split('');
  for (const {index, letter} of changes) {
    letters[index] = letter;
  }
  return letters.join('');
};

// The word with one change of accent: each stress mark, then each tilde
// or cedilla.
const singleAccents = (word: string): string[] =>
  [...changesAt(word, STRESS), ...changesAt(word, NASAL)].map(change =>
    applyChanges(word, [change]),
  );

// Two changes, at most one of them a stress mark: "coracao" ->
// "coração" (cedilla and tilde), "sabado" + nothing else needed.
const doubleAccents = (word: string): string[] => {
  const stress = changesAt(word, STRESS);
  const nasal = changesAt(word, NASAL);
  const out: string[] = [];
  for (let i = 0; i < nasal.length; i++) {
    for (let j = i + 1; j < nasal.length; j++) {
      if (nasal[i].index !== nasal[j].index) {
        out.push(applyChanges(word, [nasal[i], nasal[j]]));
      }
    }
    for (const s of stress) {
      if (s.index !== nasal[i].index) {
        out.push(applyChanges(word, [nasal[i], s]));
      }
    }
  }
  return out;
};

// The word with its ending fixed, and how many letters before the ending
// were left as they were.
const withSuffixFix = (word: string): {fixed: string; head: number} | null => {
  for (const [plain, accented] of ACCENT_SUFFIXES) {
    if (word.length > plain.length && word.endsWith(plain)) {
      const head = word.length - plain.length;
      return {fixed: word.slice(0, head) + accented, head};
    }
  }
  return null;
};

// Accented spellings of a word that has no accents at all, most likely
// first. `deep` allows two changes (for the word as selected); derived
// guesses get one. Empty for a word that already has an accent.
export const accentVariants = (text: string, deep = true): string[] => {
  const word = text.toLowerCase();
  if (HAS_DIACRITIC.test(word) || !PT_WORD.test(word)) {
    return [];
  }
  const out: string[] = [];
  const suffix = withSuffixFix(word);
  if (suffix !== null) {
    out.push(suffix.fixed);
    // One stress mark on top of the fixed ending: "orgaos" -> "órgãos".
    out.push(
      ...changesAt(word.slice(0, suffix.head), STRESS).map(change =>
        applyChanges(suffix.fixed, [change]),
      ),
    );
  }
  out.push(...singleAccents(word));
  if (deep) {
    out.push(...doubleAccents(word));
  }
  return unique(out, word);
};

// Guesses for the Portuguese round, in order: the rules, then accents for
// the word and (one change) for each rule's guess, capped at `limit` keys
// so a long word cannot make one batch query unbounded.
export const portugueseGuesses = (text: string, limit = 1500): string[] => {
  const rules = portugueseCandidates(text);
  const word = text.toLowerCase();
  const accents = [
    ...accentVariants(word, true),
    ...rules.flatMap(rule => accentVariants(rule, false)),
  ];
  return unique([...rules, ...accents], word).slice(0, limit);
};
