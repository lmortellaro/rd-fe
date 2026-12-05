import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Tooltip } from 'primeng/tooltip';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { PAYMENT_KIND_LABELS, PAYMENT_METHOD_LABELS, toOptions } from '../../core/api/labels';
import type { PaymentsPage } from '../../core/api/models';
import { PaymentsApi, type PaymentsQuery } from '../../core/api/payments.api';
import { toIsoDate } from '../../shared/dates';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';

/** Registro degli incassi e dei rimborsi di tutti i contratti. */
@Component({
  selector: 'app-payments-list',
  imports: [DatePipe, FormsModule, RouterLink, DatePicker, IconField, InputIcon, InputText, Select, TableModule, Tag, ToggleSwitch, Tooltip, EurPipe, PageHeader],
  template: `
    <app-page-header title="Incassi" subtitle="Incassi e rimborsi registrati; gli storni restano visibili barrati" />

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input pInputText type="search" class="w-full" placeholder="Cliente, contratto o riferimento (CRO)" (input)="search$.next($any($event.target).value)" />
        </p-iconfield>
        <p-datepicker [(ngModel)]="from" (ngModelChange)="patch({ from: iso($event) })" dateFormat="dd/mm/yy" placeholder="Dal" [showClear]="true" [showIcon]="true" />
        <p-datepicker [(ngModel)]="to" (ngModelChange)="patch({ to: iso($event) })" dateFormat="dd/mm/yy" placeholder="Al" [showClear]="true" [showIcon]="true" />
        <p-select [options]="methodOptions" optionLabel="label" optionValue="value" [ngModel]="query().method" (ngModelChange)="patch({ method: $event ?? undefined })" placeholder="Metodo" [showClear]="true" />
        <p-select [options]="kindOptions" optionLabel="label" optionValue="value" [ngModel]="query().kind" (ngModelChange)="patch({ kind: $event ?? undefined })" placeholder="Tipo" [showClear]="true" />
        <label class="toggle">
          <p-toggleswitch [ngModel]="query().includeReversed" (ngModelChange)="patch({ includeReversed: $event })" />
          Mostra stornati
        </label>
      </div>

      @if (page(); as p) {
        <div class="totals">
          <span><span class="muted">Movimenti:</span> <strong>{{ p.total }}</strong></span>
          <span><span class="muted">Incassato netto (esclusi storni):</span> <strong>{{ p.netAmount | eur }}</strong></span>
        </div>
      }

      <p-table
        [value]="page()?.items ?? []"
        [lazy]="true"
        (onLazyLoad)="onLazy($event)"
        [paginator]="true"
        [rows]="query().pageSize ?? 25"
        [totalRecords]="page()?.total ?? 0"
        [rowsPerPageOptions]="[25, 50, 100]"
        [loading]="loading()"
        [rowHover]="true"
        dataKey="id"
        currentPageReportTemplate="{first}–{last} di {totalRecords}"
        [showCurrentPageReport]="true"
        class="mt-2"
      >
        <ng-template #header>
          <tr>
            <th style="width: 8rem">Data</th>
            <th>Cliente</th>
            <th>Contratto</th>
            <th>Tipo</th>
            <th class="num">Importo</th>
            <th>Metodo</th>
            <th>Riferimento</th>
            <th>Rate</th>
            <th>Registrato da</th>
          </tr>
        </ng-template>
        <ng-template #body let-p>
          <tr [class.reversed]="p.reversedAt">
            <td class="nowrap">{{ p.receivedOn | date: 'dd/MM/yyyy' }}</td>
            <td><a [routerLink]="['/clienti', p.client.id]">{{ p.client.displayName }}</a></td>
            <td class="mono"><a [routerLink]="['/contratti', p.contractId]" [queryParams]="{ tab: 'pagamenti' }">{{ p.contractNumber }}</a></td>
            <td>
              @if (p.kind === 'RIMBORSO') {
                <p-tag value="Rimborso" severity="warn" />
              } @else {
                Incasso
              }
              @if (p.reversedAt) {
                <p-tag value="Stornato" severity="secondary" class="ml-1" [pTooltip]="p.reversalReason" />
              }
            </td>
            <td class="num amount">{{ (p.kind === 'RIMBORSO' ? '-' + p.amount : p.amount) | eur }}</td>
            <td>{{ L.method[p.method] }}</td>
            <td>{{ p.reference ?? '—' }}</td>
            <td class="small">{{ installments(p.allocations) }}</td>
            <td class="small">{{ p.recordedBy?.name ?? '—' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="9" class="muted">Nessun incasso con questi filtri</td></tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .filters { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 300px; }
    .toggle { display: flex; gap: 0.5rem; align-items: center; }
    .totals { display: flex; gap: 2rem; margin-top: 1rem; flex-wrap: wrap; }
    .totals strong { margin-left: 0.35rem; }
    .filters p-datepicker { width: 11.5rem; }
    .mono a { white-space: nowrap; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .small { font-size: 0.85rem; }
    .reversed td { opacity: 0.55; }
    .reversed .amount { text-decoration: line-through; }
  `,
})
export class PaymentsListPage {
  private readonly api = inject(PaymentsApi);

  protected readonly L = { method: PAYMENT_METHOD_LABELS as Record<string, string> };
  protected readonly methodOptions = toOptions(PAYMENT_METHOD_LABELS);
  protected readonly kindOptions = toOptions(PAYMENT_KIND_LABELS);
  protected readonly page = signal<PaymentsPage | null>(null);
  protected readonly loading = signal(false);
  protected readonly query = signal<PaymentsQuery>({ page: 1, pageSize: 25, includeReversed: true });
  protected readonly search$ = new Subject<string>();
  protected from: Date | null = null;
  protected to: Date | null = null;

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
  }

  protected iso(d: Date | null) {
    return toIsoDate(d) ?? undefined;
  }

  protected installments(a: { seq: number }[]) {
    return a.length ? 'Rate ' + a.map((x) => x.seq).join(', ') : '—';
  }

  protected patch(change: Partial<PaymentsQuery>) {
    this.query.update((q) => ({ ...q, page: 1, ...change }));
    this.load();
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    this.query.update((q) => ({ ...q, pageSize, page: Math.floor((e.first ?? 0) / pageSize) + 1 }));
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.api.list(this.query()).subscribe({
      next: (p) => {
        this.page.set(p);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
