import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { INSTALLMENT_STATUS_LABELS, INSTALLMENT_STATUS_SEVERITY } from '../core/api/labels';
import type { InstallmentStatus } from '../core/api/models';
import { EurPipe, formatEur, fromCents, toCents } from './money';

export interface PlanRow {
  seq: number;
  dueDate: string;
  amount: string;
  paidAmount?: string;
  status?: InstallmentStatus;
  /** Ripartizione della rata sui servizi, già con le etichette. */
  allocations: { label: string; amount: string }[];
}

/** Tabella del piano rate con riepilogo: usata in anteprima (wizard, integrazioni) e nel contratto. */
@Component({
  selector: 'app-plan-table',
  imports: [DatePipe, TableModule, Tag, EurPipe],
  template: `
    <div class="summary">
      <div><span class="muted">Rate</span><strong>{{ rows().length }}</strong></div>
      <div><span class="muted">Totale</span><strong>{{ total() | eur }}</strong></div>
      @if (rows().length) {
        <div><span class="muted">Prima rata</span><strong>{{ rows()[0].amount | eur }} · {{ rows()[0].dueDate | date: 'dd/MM/yyyy' }}</strong></div>
        <div><span class="muted">Ultima rata</span><strong>{{ rows()[rows().length - 1].amount | eur }} · {{ rows()[rows().length - 1].dueDate | date: 'dd/MM/yyyy' }}</strong></div>
      }
      @if (showStatus()) {
        <div><span class="muted">Pagato</span><strong>{{ paid() | eur }}</strong></div>
      }
    </div>
    <p-table [value]="rows()" [scrollable]="true" [scrollHeight]="scrollHeight()" size="small">
      <ng-template #header>
        <tr>
          <th style="width: 3.5rem">N.</th>
          <th style="width: 8rem">Scadenza</th>
          <th style="width: 9rem" class="num">Importo</th>
          <th>Ripartizione sui servizi</th>
          @if (showStatus()) {
            <th style="width: 9rem" class="num">Pagato</th>
            <th style="width: 8rem">Stato</th>
          }
        </tr>
      </ng-template>
      <ng-template #body let-r>
        <tr [class.dim]="r.status === 'SOSTITUITA' || r.status === 'ANNULLATA'">
          <td>{{ r.seq }}</td>
          <td>{{ r.dueDate | date: 'dd/MM/yyyy' }}</td>
          <td class="num font-medium">{{ r.amount | eur }}</td>
          <td>
            <small class="muted">
              @for (a of r.allocations; track $index) {
                <span class="alloc">{{ a.label }} {{ fmt(a.amount) }}</span>
              }
            </small>
          </td>
          @if (showStatus()) {
            <td class="num">{{ r.paidAmount | eur }}</td>
            <td><p-tag [value]="statusLabels[r.status]" [severity]="$any(statusSeverity[r.status])" /></td>
          }
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td [attr.colspan]="showStatus() ? 6 : 4" class="muted">Nessuna rata</td></tr>
      </ng-template>
    </p-table>
  `,
  styles: `
    .summary { display: flex; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
    .summary div { display: flex; flex-direction: column; font-size: 0.85rem; }
    .summary strong { font-size: 1rem; }
    .num { text-align: right; }
    .alloc:not(:last-child)::after { content: ' · '; }
    tr.dim td { opacity: 0.5; text-decoration: line-through; }
  `,
})
export class PlanTable {
  readonly rows = input.required<PlanRow[]>();
  readonly showStatus = input(false);
  readonly scrollHeight = input('420px');

  protected readonly statusLabels: Record<string, string> = INSTALLMENT_STATUS_LABELS;
  protected readonly statusSeverity: Record<string, string> = INSTALLMENT_STATUS_SEVERITY;
  protected readonly total = computed(() =>
    fromCents(
      this.rows()
        .filter((r) => r.status !== 'SOSTITUITA' && r.status !== 'ANNULLATA')
        .reduce((s, r) => s + toCents(r.amount), 0),
    ),
  );
  protected readonly paid = computed(() => fromCents(this.rows().reduce((s, r) => s + toCents(r.paidAmount), 0)));
  protected fmt = formatEur;
}
