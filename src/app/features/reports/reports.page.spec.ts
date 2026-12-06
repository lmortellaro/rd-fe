import { formatCell, groupReports, presetPeriod } from './reports.page';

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

describe('catalogo dei report', () => {
  const item = (key: string, title: string, area: string, favorite = false) =>
    ({ key, title, area, favorite, description: `Descrizione di ${title}`, usesPeriod: true }) as Parameters<typeof groupReports>[0][number];
  const list = [
    item('pipeline', 'Pratiche per fase', 'Direzione'),
    item('payments', 'Incassi e scaduto', 'Amministrazione', true),
    item('productivity', 'Produttività operatori', 'Direzione'),
  ];

  it('preferiti in cima, poi le aree in ordine alfabetico', () => {
    expect(groupReports(list).map((g) => [g.label, g.reports.map((r) => r.key)])).toEqual([
      ['Preferiti', ['payments']],
      ['Amministrazione', ['payments']],
      ['Direzione', ['pipeline', 'productivity']],
    ]);
  });

  it('ricerca senza accenti su tutte le parole', () => {
    expect(groupReports(list, 'produttivita')).toEqual([{ label: 'Risultati (1)', reports: [list[2]] }]);
    expect(groupReports(list, 'direzione fase').flatMap((g) => g.reports.map((r) => r.key))).toEqual(['pipeline']);
    expect(groupReports(list, 'nulla')).toEqual([]);
  });
});
