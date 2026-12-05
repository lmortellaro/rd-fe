import { toParams } from './http-params';
import { filenameFrom } from './positions.api';

describe('toParams', () => {
  it('salta valori vuoti e converte in stringa', () => {
    const p = toParams({ q: 'rossi', page: 2, kind: undefined, archived: false, empty: '' });
    expect(p.get('q')).toBe('rossi');
    expect(p.get('page')).toBe('2');
    expect(p.get('archived')).toBe('false');
    expect(p.has('kind')).toBe(false);
    expect(p.has('empty')).toBe(false);
  });
});

describe('filenameFrom', () => {
  it('preferisce filename* (UTF-8) e ricade su filename', () => {
    expect(filenameFrom(`attachment; filename="Posizioni - Societ_ - 2026.xlsx"; filename*=UTF-8''Posizioni%20-%20Societ%C3%A0%20-%202026.xlsx`)).toBe(
      'Posizioni - Società - 2026.xlsx',
    );
    expect(filenameFrom('attachment; filename="a.csv"')).toBe('a.csv');
    expect(filenameFrom(null)).toBeNull();
  });
});
