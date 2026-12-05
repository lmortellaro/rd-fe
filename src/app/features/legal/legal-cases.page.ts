import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule, type TableLazyLoadEvent } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Subject, debounceTime } from 'rxjs';
import {
  LEGAL_CASE_STATUS_LABELS,
  LEGAL_CASE_STATUS_SEVERITY,
  toOptions,
} from '../../core/api/labels';
import { LegalApi, type LegalCasesQuery } from '../../core/api/legal.api';
import type { LegalCaseListItem } from '../../core/api/models';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';

/** Elenco delle pratiche legali (di default: le mie, non chiuse). */
@Component({
  selector: 'app-legal-cases',
  imports: [
    DatePipe,
    FormsModule,
    IconField,
    InputIcon,
    InputText,
    Select,
    SelectButton,
    TableModule,
    Tag,
    DashPipe,
    EurPipe,
    PageHeader,
  ],
  template: `
    <app-page-header
      title="Pratiche legali"
      subtitle="Gruppi di posizioni dello stesso cliente seguiti dal reparto legale"
    />

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="search"
            class="w-full"
            placeholder="Codice o titolo della pratica, cliente"
            (input)="search$.next($any($event.target).value)"
          />
        </p-iconfield>
        <p-selectbutton
          [options]="scopes"
          optionLabel="label"
          optionValue="value"
          [ngModel]="scope()"
          (ngModelChange)="setScope($event)"
          [allowEmpty]="false"
        />
        <p-select
          [options]="statusOptions"
          optionLabel="label"
          optionValue="value"
          [ngModel]="query().status"
          (ngModelChange)="patch({ status: $event ?? undefined })"
          placeholder="Stato"
          [showClear]="true"
        />
      </div>

      <p-table
        [value]="rows()"
        [lazy]="true"
        (onLazyLoad)="onLazy($event)"
        [paginator]="true"
        [rows]="query().pageSize ?? 25"
        [totalRecords]="total()"
        [loading]="loading()"
        [rowHover]="true"
        currentPageReportTemplate="{first}–{last} di {totalRecords}"
        [showCurrentPageReport]="true"
        class="mt-3"
      >
        <ng-template #header>
          <tr>
            <th>Pratica</th>
            <th>Cliente</th>
            <th>Assegnata a</th>
            <th class="num">Posizioni</th>
            <th class="num">Debito</th>
            <th>Aperta il</th>
            <th>Stato</th>
          </tr>
        </ng-template>
        <ng-template #body let-c>
          <tr class="clickable" (click)="open(c)">
            <td>
              <span class="mono">{{ c.code }}</span>
              <div class="muted small">{{ c.title }}</div>
            </td>
            <td>
              {{ c.client.displayName }}
              <div class="muted small">{{ c.client.code }}</div>
            </td>
            <td>{{ c.assignedUser?.name | dash }}</td>
            <td class="num">{{ c.positionCount }}</td>
            <td class="num">{{ c.totalDebt | eur }}</td>
            <td>{{ c.openedAt | date: 'dd/MM/yyyy' }}</td>
            <td>
              <p-tag [value]="statusLabels[c.status]" [severity]="$any(statusSeverity[c.status])" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr>
            <td colspan="7" class="muted">Nessuna pratica.</td>
          </tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .filters {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      flex-wrap: wrap;
    }
    .search {
      flex: 1;
      min-width: 16rem;
    }
    .small {
      font-size: 0.85rem;
    }
    .num {
      text-align: right;
    }
  `,
})
export class LegalCasesPage {
  private readonly api = inject(LegalApi);
  private readonly router = inject(Router);

  protected readonly statusLabels = LEGAL_CASE_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = LEGAL_CASE_STATUS_SEVERITY as Record<string, string>;
  protected readonly statusOptions = toOptions(LEGAL_CASE_STATUS_LABELS);
  protected readonly scopes = [
    { label: 'Le mie aperte', value: 'mine' },
    { label: 'Tutte le aperte', value: 'open' },
    { label: 'Tutte', value: 'all' },
  ];
  protected readonly scope = signal<'mine' | 'open' | 'all'>('mine');
  protected readonly rows = signal<LegalCaseListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<LegalCasesQuery>({
    page: 1,
    pageSize: 25,
    mine: true,
    open: true,
  });
  protected readonly search$ = new Subject<string>();

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
  }

  protected setScope(s: 'mine' | 'open' | 'all') {
    this.scope.set(s);
    this.patch({ mine: s === 'mine' || undefined, open: s !== 'all' || undefined });
  }

  protected patch(change: Partial<LegalCasesQuery>) {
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
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected open(c: LegalCaseListItem) {
    void this.router.navigate(['/legale/pratiche', c.id]);
  }
}
