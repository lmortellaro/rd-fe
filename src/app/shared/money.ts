import { Pipe, type PipeTransform } from '@angular/core';

/**
 * Importi: il BE usa stringhe con 2 decimali ("1200.00"). Le somme lato FE si fanno in
 * centesimi interi, mai con i float.
 */
export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  return Math.round(Number(value) * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

// 'always': in it-IT il separatore delle migliaia altrimenti compare solo da 10.000 in su.
const EUR = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  // (i tipi di TS in uso conoscono solo boolean: il valore è standard ES2023).
  useGrouping: 'always' as unknown as boolean,
});

export function formatEur(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return EUR.format(Number(value));
}

/** `{{ importo | eur }}` → "1.200,00 €". */
@Pipe({ name: 'eur' })
export class EurPipe implements PipeTransform {
  transform(value: string | number | null | undefined): string {
    return formatEur(value);
  }
}
