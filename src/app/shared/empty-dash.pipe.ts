import { Pipe, type PipeTransform } from '@angular/core';

/** Mostra "—" per valori vuoti nelle schede di dettaglio. */
@Pipe({ name: 'dash' })
export class DashPipe implements PipeTransform {
  transform(value: unknown): unknown {
    return value === null || value === undefined || value === '' ? '—' : value;
  }
}
