import { firstOfNextMonth, toIsoDate } from './dates';
import { formatEur, fromCents, toCents } from './money';

describe('importi', () => {
  it('converte in centesimi senza errori di virgola mobile', () => {
    expect(toCents('1200.10')).toBe(120_010);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(null)).toBe(0);
    expect(fromCents(38_334)).toBe('383.34');
  });

  it('formatta in euro all’italiana', () => {
    expect(formatEur('1200.5').replace(/\s/g, ' ')).toBe('1.200,50 €');
    expect(formatEur(null)).toBe('—');
  });
});

describe('date di calendario', () => {
  it('usa la data locale, non UTC', () => {
    expect(toIsoDate(new Date(2027, 0, 31, 23, 30))).toBe('2027-01-31');
  });

  it('la prima scadenza proposta è il primo del mese dopo, anche a fine anno', () => {
    expect(toIsoDate(firstOfNextMonth(new Date(2026, 11, 15)))).toBe('2027-01-01');
  });
});
