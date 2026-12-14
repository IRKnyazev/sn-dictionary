import {
  defaultWordForms,
  folderLabel,
  folderOf,
  nextWordForms,
  parseFolderDicts,
  parseWordForms,
  serializeFolderDicts,
} from '../src/core/dict/dictProfiles';

describe('word forms', () => {
  test('built-in sources are English; imports follow their language', () => {
    expect(defaultWordForms('und', true)).toBe('en');
    expect(defaultWordForms('en', false)).toBe('en');
    expect(defaultWordForms('EN', false)).toBe('en');
    expect(defaultWordForms('pt', false)).toBe('pt');
    expect(defaultWordForms('und', false)).toBe('off');
    expect(defaultWordForms('fr', false)).toBe('off');
  });

  test('the chip cycles English -> Portuguese -> Off -> English', () => {
    expect(nextWordForms('en')).toBe('pt');
    expect(nextWordForms('pt')).toBe('off');
    expect(nextWordForms('off')).toBe('en');
  });

  test('parse keeps only well-formed entries', () => {
    expect(parseWordForms(null)).toEqual({});
    expect(parseWordForms('not json')).toEqual({});
    expect(parseWordForms('[1,2]')).toEqual({});
    expect(parseWordForms('null')).toEqual({});
    expect(parseWordForms('{"a":"pt","b":"xx","c":3,"d":"off"}')).toEqual({a: 'pt', d: 'off'});
  });
});

describe('folder lists', () => {
  test('parse keeps well-formed rows and non-empty lists', () => {
    const raw = JSON.stringify({
      '/books/pt': [
        {prefKey: 'Dicionário|pt', enabled: true, sortOrder: 0},
        {prefKey: 'WordNet', enabled: false, sortOrder: 1},
        {prefKey: 7, enabled: true, sortOrder: 2},
        null,
        'x',
      ],
      '/books/empty': [],
      '/books/bad': 'nope',
      '': [{prefKey: 'WordNet', enabled: true, sortOrder: 0}],
    });
    expect(parseFolderDicts(raw)).toEqual({
      '/books/pt': [
        {prefKey: 'Dicionário|pt', name: '', enabled: true, sortOrder: 0, removable: false},
        {prefKey: 'WordNet', name: '', enabled: false, sortOrder: 1, removable: false},
      ],
    });
    expect(parseFolderDicts(null)).toEqual({});
    expect(parseFolderDicts('{')).toEqual({});
  });

  test('serialize stores only key, enabled and order, and round-trips', () => {
    const lists = {
      '/b': [{prefKey: 'K', name: 'Name', enabled: true, sortOrder: 0, removable: true, forms: 'pt' as const}],
    };
    const raw = serializeFolderDicts(lists);
    expect(JSON.parse(raw)).toEqual({'/b': [{prefKey: 'K', enabled: true, sortOrder: 0}]});
    expect(parseFolderDicts(raw)['/b'][0].prefKey).toBe('K');
  });

  test('folderOf is the path up to the last slash', () => {
    expect(folderOf('/storage/emulated/0/Document/Livros/Saramago.epub')).toBe(
      '/storage/emulated/0/Document/Livros',
    );
    expect(folderOf('book.epub')).toBeNull();
    expect(folderOf('/book.epub')).toBeNull();
    expect(folderOf(null)).toBeNull();
    expect(folderOf(undefined)).toBeNull();
  });

  test('folderLabel is the last part', () => {
    expect(folderLabel('/storage/emulated/0/Document/Livros')).toBe('Livros');
    expect(folderLabel('/a/b/')).toBe('b');
    expect(folderLabel('Livros')).toBe('Livros');
    expect(folderLabel('/')).toBe('/');
  });
});
