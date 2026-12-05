import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import {
  INSTALLMENT_STATUS_LABELS,
  INSTALLMENT_STATUS_SEVERITY,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_SEVERITY,
  toOptions,
} from '../../core/api/labels';
import type { JobRunItem, ScheduleItem, SchedulePage } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PaymentsApi, type ScheduleQuery, type ScheduleView } from '../../core/api/payments.api';
import { AuthService } from '../../core/auth/auth.service';
import { toIsoDate } from '../../shared/dates';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { RecordPaymentDialog } from './record-payment-dialog';

/** Scadenziario dell'amministrazione: rate per scadenza, con incasso rapido dalla riga. */
@Component({
  selector: 'app-schedule',
  imports: [
    DatePipe, FormsModule, RouterLink, Button, DatePicker, IconField, InputIcon, InputText, Select, SelectButton, TableModule, Tag, Tooltip,
    EurPipe, PageHeader, RecordPaymentDialog,
  ],
  template: `
    <app-page-header title="Scadenziario" subtitle="Rate in scadenza, scadute e pagate di tutti i contratti" />

    <div class="job" [class.error]="lastRun()?.status === 'ERRORE'">
      <i class="pi pi-clock"></i>
      @if (lastRun(); as r) {
        <span>
          Controllo giornaliero: ultimo {{ r.trigger === 'MANUALE' ? 'manuale' : 'automatico' }} il <strong>{{ r.startedAt | date: 'dd/MM/yyyy HH:mm' }}</strong>
          @if (r.triggeredBy) {
            da {{ r.triggeredBy.name }}
          }
          @if (r.status === 'ERRORE') {
            — <span class="late">non completato: {{ r.error }}</span>
          } @else if (r.summary; as s) {
            — {{ s.contracts }} contratti, {{ s.reminders }} solleciti, {{ s.suspended }} sospesi, {{ s.resumed }} ripresi{{ s.errors ? ', ' + s.errors + ' errori' : '' }}
          }
        </span>
      } @else {
        <span class="muted">Il controllo giornaliero (stati pagamenti, solleciti, sospensioni) non è ancora stato eseguito.</span>
      }
      @if (canRun) {
        <p-button label="Esegui ora" icon="pi pi-play" size="small" [text]="true" [loading]="running()" (onClick)="runJob()" />
      }
    </div>

    <div class="panel">
      <div class="filters">
        <p-selectbutton [options]="viewOptions" optionLabel="label" optionValue="value" [ngModel]="query().view" (ngModelChange)="patch({ view: $event })" [allowEmpty]="false" />
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input pInputText type="search" class="w-full" placeholder="Cliente o numero contratto" (input)="search$.next($any($event.target).value)" />
        </p-iconfield>
        <p-datepicker [(ngModel)]="from" (ngModelChange)="patch({ from: iso($event) })" dateFormat="dd/mm/yy" placeholder="Scadenza dal" [showClear]="true" [showIcon]="true" />
        <p-datepicker [(ngModel)]="to" (ngModelChange)="patch({ to: iso($event) })" dateFormat="dd/mm/yy" placeholder="al" [showClear]="true" [showIcon]="true" />
        <p-select [options]="payOptions" optionLabel="label" optionValue="value" [ngModel]="query().paymentStatus" (ngModelChange)="patch({ paymentStatus: $event ?? undefined })" placeholder="Stato pagamenti" [showClear]="true" />
      </div>

      @if (page(); as p) {
        <div class="totals">
          <span><span class="muted">Rate:</span> <strong>{{ p.total }}</strong></span>
          <span><span class="muted">Importo:</span> <strong>{{ p.totals.amount | eur }}</strong></span>
          <span><span class="muted">Da incassare:</span> <strong [class.late]="query().view === 'overdue'">{{ p.totals.residual | eur }}</strong></span>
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
        dataKey="installmentId"
        currentPageReportTemplate="{first}–{last} di {totalRecords}"
        [showCurrentPageReport]="true"
        class="mt-2"
      >
        <ng-template #header>
          <tr>
            <th style="width: 8rem">Scadenza</th>
            <th>Cliente</th>
            <th>Contratto</th>
            <th>Rata</th>
            <th class="num">Importo</th>
            <th class="num">Pagato</th>
            <th class="num">Residuo</th>
            <th>Stato rata</th>
            <th>Pagamenti</th>
            <th></th>
          </tr>
        </ng-template>
        <ng-template #body let-r>
          <tr>
            <td class="nowrap">{{ r.dueDate | date: 'dd/MM/yyyy' }}</td>
            <td><a [routerLink]="['/clienti', r.client.id]">{{ r.client.displayName }}</a></td>
            <td class="mono"><a [routerLink]="['/contratti', r.contractId]" [queryParams]="{ tab: 'pagamenti' }">{{ r.contractNumber }}</a></td>
            <td>{{ r.seq }}</td>
            <td class="num">{{ r.amount | eur }}</td>
            <td class="num">{{ r.paidAmount | eur }}</td>
            <td class="num"><strong>{{ r.residual | eur }}</strong></td>
            <td>
              <p-tag [value]="L.inst[r.status]" [severity]="$any(L.instSev[r.status])" />
              @if (r.daysLate > 0) {
                <div class="small late">{{ r.daysLate }} gg di ritardo</div>
              }
            </td>
            <td><p-tag [value]="L.pay[r.paymentStatus]" [severity]="$any(L.paySev[r.paymentStatus])" /></td>
            <td class="actions">
              @if (canWrite && r.residual !== '0.00' && r.contractStatus !== 'RECEDUTO') {
                <p-button icon="pi pi-wallet" label="Incassa" size="small" [outlined]="true" (onClick)="collect(r)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="10" class="muted">Nessuna rata con questi filtri</td></tr>
        </ng-template>
      </p-table>
    </div>

    @if (target(); as t) {
      <app-record-payment-dialog [(visible)]="dialog" [contractId]="t.contractId" [contractNumber]="t.contractNumber" (saved)="saved()" />
    }
  `,
  styles: `
    .job { display: flex; align-items: center; gap: 0.6rem; padding: 0.55rem 1rem; margin-bottom: 1rem; border-radius: 10px; background: var(--p-surface-100); font-size: 0.9rem; }
    .job.error { background: var(--p-red-50); }
    .job p-button { margin-left: auto; }
    .filters { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 220px; }
    .totals { display: flex; gap: 2rem; margin-top: 1rem; flex-wrap: wrap; }
    .totals strong { margin-left: 0.35rem; }
    .filters p-datepicker { width: 11.5rem; }
    .mono a { white-space: nowrap; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .small { font-size: 0.8rem; }
    .late { color: var(--p-red-600); }
    .actions { text-align: right; }
  `,
})
export class ScheduleListPage {
  private readonly api = inject(PaymentsApi);
  private readonly messages = inject(MessageService);
  private readonly auth = inject(AuthService);
  protected readonly canWrite = this.auth.can('payments.write');
  protected readonly canRun = this.auth.can('jobs.run');
  protected readonly lastRun = signal<JobRunItem | null>(null);
  protected readonly running = signal(false);

  protected readonly L = {
    inst: INSTALLMENT_STATUS_LABELS as Record<string, string>,
    instSev: INSTALLMENT_STATUS_SEVERITY as Record<string, string>,
    pay: PAYMENT_STATUS_LABELS as Record<string, string>,
    paySev: PAYMENT_STATUS_SEVERITY as Record<string, string>,
  };
  protected readonly viewOptions: { label: string; value: ScheduleView }[] = [
    { label: 'Da pagare', value: 'open' },
    { label: 'Scadute', value: 'overdue' },
    { label: 'Pagate', value: 'paid' },
    { label: 'Tutte', value: 'all' },
  ];
  protected readonly payOptions = toOptions(PAYMENT_STATUS_LABELS);
  protected readonly page = signal<SchedulePage | null>(null);
  protected readonly loading = signal(false);
  protected readonly query = signal<ScheduleQuery>({ page: 1, pageSize: 25, view: 'open' });
  protected readonly search$ = new Subject<string>();
  protected readonly target = signal<ScheduleItem | null>(null);
  protected readonly dialog = signal(false);
  protected from: Date | null = null;
  protected to: Date | null = null;

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
    this.api.jobRuns().subscribe((runs) => this.lastRun.set(runs[0] ?? null));
  }

  protected runJob() {
    this.running.set(true);
    this.api.runDailyJob().subscribe({
      next: (r) => {
        this.running.set(false);
        this.lastRun.set(r);
        const s = r.summary;
        this.messages.add({
          severity: r.status === 'ERRORE' ? 'error' : 'success',
          summary: r.status === 'ERRORE' ? 'Controllo non completato' : 'Controllo eseguito',
          detail: s ? `${s.reminders} solleciti, ${s.suspended} sospesi, ${s.resumed} ripresi` : (r.error ?? ''),
        });
        this.load();
      },
      error: (e) => {
        this.running.set(false);
        this.messages.add({ severity: 'warn', summary: apiErrorMessage(e) });
      },
    });
  }

  protected iso(d: Date | null) {
    return toIsoDate(d) ?? undefined;
  }

  protected patch(change: Partial<ScheduleQuery>) {
    this.query.update((q) => ({ ...q, page: 1, ...change }));
    this.load();
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    this.query.update((q) => ({ ...q, pageSize, page: Math.floor((e.first ?? 0) / pageSize) + 1 }));
    this.load();
  }

  protected collect(r: ScheduleItem) {
    this.target.set(r);
    this.dialog.set(true);
  }

  protected saved() {
    this.messages.add({ severity: 'success', summary: 'Incasso registrato' });
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.api.schedule(this.query()).subscribe({
      next: (p) => {
        this.page.set(p);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
