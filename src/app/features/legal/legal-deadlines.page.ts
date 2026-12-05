import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectButton } from 'primeng/selectbutton';
import type { LegalWorksQuery } from '../../core/api/legal.api';
import { toIsoDate } from '../../shared/dates';
import { PageHeader } from '../../shared/page-header';
import { LegalWorksList } from './legal-works-list';

type Horizon = 'late' | '7' | '30' | 'all';

/** Lavorazioni legali aperte per scadenza: di default le mie entro 7 giorni (ritardi compresi). */
@Component({
  selector: 'app-legal-deadlines',
  imports: [FormsModule, SelectButton, PageHeader, LegalWorksList],
  template: `
    <app-page-header
      title="Lavorazioni in scadenza"
      subtitle="Lavorazioni legali da fare o in corso, dalla scadenza più vicina"
    />
    <div class="panel">
      <div class="filters">
        <p-selectbutton
          [options]="whoOptions"
          optionLabel="label"
          optionValue="value"
          [ngModel]="mine()"
          (ngModelChange)="mine.set($event)"
          [allowEmpty]="false"
        />
        <p-selectbutton
          [options]="horizonOptions"
          optionLabel="label"
          optionValue="value"
          [ngModel]="horizon()"
          (ngModelChange)="horizon.set($event)"
          [allowEmpty]="false"
        />
      </div>
      <app-legal-works-list
        class="mt-3 block"
        [query]="query()"
        [showCase]="true"
        emptyText="Nessuna lavorazione in scadenza."
      />
    </div>
  `,
  styles: `
    .filters {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .block {
      display: block;
    }
  `,
})
export class LegalDeadlinesPage {
  protected readonly whoOptions = [
    { label: 'Le mie', value: true },
    { label: 'Di tutti', value: false },
  ];
  protected readonly horizonOptions: { label: string; value: Horizon }[] = [
    { label: 'Scadute', value: 'late' },
    { label: 'Entro 7 giorni', value: '7' },
    { label: 'Entro 30 giorni', value: '30' },
    { label: 'Tutte le aperte', value: 'all' },
  ];
  protected readonly mine = signal(true);
  protected readonly horizon = signal<Horizon>('7');

  protected readonly query = computed<LegalWorksQuery>(() => {
    const h = this.horizon();
    const d = new Date();
    if (h === 'late') d.setDate(d.getDate() - 1);
    else if (h !== 'all') d.setDate(d.getDate() + Number(h));
    return {
      open: true,
      mine: this.mine() || undefined,
      dueTo: h === 'all' ? undefined : toIsoDate(d)!,
    };
  });
}
