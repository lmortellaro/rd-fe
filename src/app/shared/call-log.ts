import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { AdminApi } from '../core/api/admin.api';
import { CALL_OUTCOME_OPTIONS, CALL_STATUS_LABELS, CALL_STATUS_SEVERITY, DEPARTMENT_LABELS, toOptions } from '../core/api/labels';
import type { CallSummary, CallsQuery } from '../core/api/models';
import { TelephonyApi } from '../core/api/telephony.api';
import { AuthService } from '../core/auth/auth.service';
import { CallButton } from './call-button';

const isoDate = (d: Date | null | undefined) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : undefined;

/** Durata leggibile: "45 s", "3 min 05 s", "1 h 02 min". */
export function callDuration(seconds: number | null | undefined): string {
  if (seconds == null) return '—';
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${Math.floor(seconds / 3600)} h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')} min`;
}

/**
 * Registro delle chiamate in entrata e in uscita (D37), con filtri e dettaglio. Nella pagina Telefonate
 * mostra tutto ciò che l'utente può vedere; nella scheda cliente (`clientId`) solo le chiamate di quel cliente.
 * Il server limita la vista alle chiamate proprie e del reparto senza `telephony.view_all`.
 */
@Component({
  selector: 'app-call-log',
  imports: [DatePipe, FormsModule, RouterLink, DatePicker, Dialog, IconField, InputIcon, InputText, Select, TableModule, Tag, CallButton],
  template: `
    <div class="filters">
      <p-iconfield class="search">
        <p-inputicon class="pi pi-search" />
        <input pInputText type="search" class="w-full" [placeholder]="clientId() ? 'Numero' : 'Numero, cliente o codice cliente'" (input)="search$.next($any($event.target).value)" />
      </p-iconfield>
      <p-select [options]="directionOptions" optionLabel="label" optionValue="value" [ngModel]="query().direction" (ngModelChange)="patch({ direction: $event ?? undefined })" placeholder="Entrata e uscita" [showClear]="true" />
      <p-select [options]="outcomeOptions" optionLabel="label" optionValue="value" [ngModel]="query().status" (ngModelChange)="patch({ status: $event ?? undefined })" placeholder="Esito" [showClear]="true" />
      @if (!clientId()) {
        <p-select [options]="departmentOptions" optionLabel="label" optionValue="value" [ngModel]="query().department" (ngModelChange)="patch({ department: $event ?? undefined })" placeholder="Reparto" [showClear]="true" />
        <p-select [options]="operators()" optionLabel="label" optionValue="value" [ngModel]="query().userId" (ngModelChange)="patch({ userId: $event ?? undefined })" placeholder="Operatore" [showClear]="true" [filter]="true" filterBy="label" />
      }
      <p-datepicker [(ngModel)]="range" (ngModelChange)="rangeChanged()" selectionMode="range" [readonlyInput]="true" dateFormat="dd/mm/yy" placeholder="Periodo" [showButtonBar]="true" [showIcon]="true" class="period" />
    </div>

    <p-table
      [value]="rows()"
      [lazy]="true"
      (onLazyLoad)="onLazy($event)"
      [paginator]="true"
      [rows]="query().pageSize ?? 25"
      [totalRecords]="total()"
      [rowsPerPageOptions]="[25, 50, 100]"
      [loading]="loading()"
      [rowHover]="true"
      dataKey="id"
      currentPageReportTemplate="{first}–{last} di {totalRecords}"
      [showCurrentPageReport]="true"
      class="mt-3"
    >
      <ng-template #header>
        <tr>
          <th style="width: 2.5rem"></th>
          <th>Quando</th>
          <th>Numero</th>
          @if (!clientId()) {
            <th>Cliente</th>
          }
          <th>Reparto</th>
          <th>Operatore</th>
          <th class="num">Durata</th>
          <th>Esito</th>
          <th>Registrato</th>
        </tr>
      </ng-template>
      <ng-template #body let-c>
        <tr class="clickable" [class.selected]="c.id === detail()?.id" (click)="detail.set(c)">
          <td><i [class]="c.direction === 'INBOUND' ? 'pi pi-arrow-down-left in' : 'pi pi-arrow-up-right out'" [title]="c.direction === 'INBOUND' ? 'In entrata' : 'In uscita'"></i></td>
          <td class="nowrap">{{ c.startedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td class="mono nowrap">{{ c.externalNumber }}</td>
          @if (!clientId()) {
            <td class="nowrap">
              @if (c.client) {
                <a [routerLink]="['/clienti', c.client.id]" (click)="$event.stopPropagation()">{{ c.client.name }}</a><small class="muted code">{{ c.client.code }}</small>
              } @else {
                <span class="muted">Sconosciuto</span>
              }
            </td>
          }
          <td class="nowrap">{{ c.department ? departments[c.department] : '—' }}</td>
          <td class="nowrap">{{ c.user?.name ?? '—' }}</td>
          <td class="num nowrap">{{ duration(c.durationSeconds) }}</td>
          <td class="nowrap"><p-tag [value]="statusLabels[c.status]" [severity]="severity[c.status]" /></td>
          <td class="note">
            @if (c.workLog) {
              <span [title]="c.workLog.description ?? ''">{{ c.workLog.minutes }} min{{ c.workLog.description ? ' · ' + c.workLog.description : '' }}</span>
            } @else if (c.agendaTaskId) {
              <span class="muted"><i class="pi pi-calendar"></i> Da richiamare</span>
            } @else {
              <span class="muted">—</span>
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td [attr.colspan]="clientId() ? 8 : 9" class="muted">Nessuna telefonata</td></tr>
      </ng-template>
    </p-table>

    @if (detail(); as d) {
      <p-dialog [header]="d.direction === 'INBOUND' ? 'Chiamata ricevuta' : 'Chiamata fatta'" [visible]="true" (visibleChange)="!$event && detail.set(null)" [modal]="true" [style]="{ width: '34rem' }" [draggable]="false" [dismissableMask]="true">
        <dl class="facts">
          <dt>Numero</dt>
          <dd class="mono">{{ d.externalNumber }}</dd>
          <dt>Cliente</dt>
          <dd>
            @if (d.client) {
              <a [routerLink]="['/clienti', d.client.id]" (click)="detail.set(null)">{{ d.client.name }}</a><small class="muted code">{{ d.client.code }}</small>
            } @else {
              <span class="muted">Numero non in anagrafica</span>
            }
          </dd>
          <dt>Esito</dt>
          <dd><p-tag [value]="statusLabels[d.status]" [severity]="severity[d.status]" />@if (d.status === 'ABANDONED') {<small class="muted"> il chiamante ha chiuso mentre squillava</small>}</dd>
          @if (d.department) {
            <dt>{{ d.direction === 'INBOUND' ? 'Reparto scelto' : 'Reparto' }}</dt>
            <dd>{{ departments[d.department] }}</dd>
          }
          <dt>Operatore</dt>
          <dd>{{ d.user?.name ?? 'Nessuno ha risposto' }}</dd>
          <dt>Inizio</dt>
          <dd>{{ d.startedAt | date: 'dd/MM/yyyy HH:mm:ss' }}</dd>
          @if (d.answeredAt) {
            <dt>Risposta</dt>
            <dd>{{ d.answeredAt | date: 'HH:mm:ss' }}</dd>
          }
          @if (d.endedAt) {
            <dt>Fine</dt>
            <dd>{{ d.endedAt | date: 'HH:mm:ss' }}</dd>
          }
          <dt>Conversazione</dt>
          <dd>{{ duration(d.durationSeconds) }}</dd>
          <dt>Lavorazione</dt>
          <dd>
            @if (d.workLog) {
              {{ d.workLog.minutes }} min{{ d.workLog.description ? ': ' + d.workLog.description : '' }}
            } @else if (d.workLogId) {
              Registrata
            } @else {
              <span class="muted">Non registrata</span>
            }
          </dd>
          @if (d.agendaTaskId) {
            <dt>Agenda</dt>
            <dd>Attività “Richiamare” al reparto · <a routerLink="/agenda" (click)="detail.set(null)">Apri l'agenda</a></dd>
          }
        </dl>
        <ng-template #footer>
          <app-call-button [number]="d.externalNumber" [client]="d.client" label="Richiama" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .filters { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 220px; }
    .period { width: 15rem; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .nowrap p-tag { white-space: nowrap; }
    .code { margin-left: 0.35rem; }
    .in { color: var(--p-green-600); }
    .out { color: var(--p-primary-color); }
    tr.selected > td { background: var(--p-highlight-background); }
    .note { max-width: 22rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .facts { display: grid; grid-template-columns: 9rem 1fr; gap: 0.6rem 1rem; margin: 0; }
    .facts dt { color: var(--p-text-muted-color); }
    .facts dd { margin: 0; }
  `,
})
export class CallLog {
  private readonly api = inject(TelephonyApi);
  private readonly admin = inject(AdminApi);
  protected readonly auth = inject(AuthService);

  /** Solo le chiamate di questo cliente (scheda cliente). */
  readonly clientId = input<string>();
  /** Chiamata da aprire subito (link `?apri=` delle attività "Richiamare"). */
  readonly openId = input<string>();

  protected readonly statusLabels = CALL_STATUS_LABELS as Record<string, string>;
  protected readonly severity = CALL_STATUS_SEVERITY as Record<string, 'success' | 'info' | 'warn' | 'danger' | 'secondary'>;
  protected readonly departments = DEPARTMENT_LABELS as Record<string, string>;
  protected readonly departmentOptions = toOptions(DEPARTMENT_LABELS);
  protected readonly outcomeOptions = CALL_OUTCOME_OPTIONS;
  protected readonly directionOptions = [
    { label: 'In entrata', value: 'INBOUND' },
    { label: 'In uscita', value: 'OUTBOUND' },
  ];
  protected readonly operators = signal<{ label: string; value: string }[]>([]);

  protected readonly rows = signal<CallSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<CallsQuery>({ page: 1, pageSize: 25 });
  protected readonly detail = signal<CallSummary | null>(null);
  protected readonly search$ = new Subject<string>();
  protected range: Date[] | null = null;
  protected readonly duration = callDuration;

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
    effect(() => {
      const clientId = this.clientId();
      untracked(() => this.query.update((q) => ({ ...q, page: 1, clientId })));
    });
    effect(() => {
      const id = this.openId();
      if (id) untracked(() => this.api.call(id).subscribe((c) => this.detail.set(c)));
    });
    this.admin.userOptions().subscribe((u) => this.operators.set(u.map((x) => ({ value: x.id, label: `${x.lastName} ${x.firstName}` })).sort((a, b) => a.label.localeCompare(b.label))));
  }

  protected rangeChanged() {
    const [from, to] = this.range ?? [];
    if (from && !to) return; // si sta ancora scegliendo la fine
    this.patch({ from: isoDate(from), to: isoDate(to ?? from) });
  }

  protected patch(change: Partial<CallsQuery>) {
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
    this.api.calls(this.query()).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
