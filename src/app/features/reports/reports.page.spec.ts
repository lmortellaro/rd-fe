import { formatCell, presetPeriod } from './reports.page';

describe('report', () => {
  it('periodi predefiniti', () => {
    expect(presetPeriod('month', '2026-12-06')).toEqual({ from: '2026-12-01', to: '2026-12-06' });
    expect(presetPeriod('last_month', '2026-03-15')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(presetPeriod('last_month', '2026-01-10')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetPeriod('year', '2026-12-06')).toEqual({ from: '2026-01-01', to: '2026-12-06' });
    expect(presetPeriod('last12', '2026-12-06')).toEqual({ from: '2025-12-07', to: '2026-12-06' });
  });

  it('formattazione delle celle', () => {
    expect(formatCell('1234.5', 'money')).toMatch(/^1\.234,50\s€$/);
    expect(formatCell(52.25, 'percent')).toMatch(/^52,[23]%$/);
    expect(formatCell(90, 'minutes')).toBe('1 h 30 min');
    expect(formatCell('2026-03-04', 'date')).toBe('04/03/2026');
    expect(formatCell(null, 'money')).toBe('—');
  });
});
