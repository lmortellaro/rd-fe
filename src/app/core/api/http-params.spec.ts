import { toParams } from './http-params';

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
