import { monthName, shiftMonth, trend } from './consultant-performance';

describe('risultati del consulente', () => {
  it('mesi', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthName('2026-03')).toBe('marzo 2026');
  });

  it('variazione rispetto al mese prima', () => {
    expect(trend('1200.00', '1000.00')).toBe(20);
    expect(trend('500.00', '1000.00')).toBe(-50);
    expect(trend('500.00', '0.00')).toBeNull();
  });
});
