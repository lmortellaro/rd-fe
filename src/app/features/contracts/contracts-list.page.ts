import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { ContractsApi, type ContractsQuery } from '../../core/api/contracts.api';
import {
  CONTRACT_PHASE_LABELS,
  CONTRACT_PHASE_SEVERITY,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_SEVERITY,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_SEVERITY,
  toOptions,
} from '../../core/api/labels';
import type { ContractListItem } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';

@Component({
  selector: 'app-contracts-list',
  imports: [FormsModule, RouterLink, DatePipe, Button, IconField, InputIcon, InputText, Select, TableModule, Tag, PageHeader, EurPipe],
  template: `
    <app-page-header title="Contratti" subtitle="Contratti di consulenza, firme e integrazioni">
      @if (auth.can('contracts.write')) {
        <p-button label="Nuovo contratto" icon="pi pi-plus" routerLink="/contratti/nuovo" />
      }
    </app-page-header>

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input pInputText type="search" class="w-full" placeholder="Numero contratto o cliente" (input)="search$.next($any($event.target).value)" />
        </p-iconfield>
        <p-select [options]="phaseOptions" optionLabel="label" optionValue="value" [ngModel]="query().phase" (ngModelChange)="patch({ phase: $event ?? undefined })" placeholder="Fase" [showClear]="true" />
        <p-select [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="query().status" (ngModelChange)="patch({ status: $event ?? undefined })" placeholder="Stato" [showClear]="true" />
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
            <th style="width: 9rem">Numero</th>
            <th>Cliente</th>
            <th>Consulente</th>
            <th>Fase</th>
            <th>Stato</th>
            <th>Pagamenti</th>
            <th class="num">Totale</th>
            <th>Posizioni</th>
            <th style="width: 8rem">Firmato</th>
          </tr>
        </ng-template>
        <ng-template #body let-c>
          <tr class="clickable" (click)="open(c)">
            <td class="mono">{{ c.number }}</td>
            <td><span class="font-medium">{{ c.client.displayName }}</span><br /><small class="muted">{{ c.client.code }}</small></td>
            <td>{{ c.consultant?.name ?? '—' }}</td>
            <td><p-tag [value]="L.phase[c.phase]" [severity]="$any(L.phaseSev[c.phase])" /></td>
            <td><p-tag [value]="L.status[c.status]" [severity]="$any(L.statusSev[c.status])" /></td>
            <td>
              @if (c.signedAt) {
                <p-tag [value]="L.pay[c.paymentStatus]" [severity]="$any(L.paySev[c.paymentStatus])" />
              } @else { — }
            </td>
            <td class="num">{{ c.totalAmount | eur }}</td>
            <td>{{ c.positionsCount }}</td>
            <td>{{ c.signedAt ? (c.signedAt | date: 'dd/MM/yyyy') : '—' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="9" class="muted">Nessun contratto trovato</td></tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 260px; }
    .num { text-align: right; }
  `,
})
export class ContractsListPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ContractsApi);
  private readonly router = inject(Router);

  protected readonly L = {
    phase: CONTRACT_PHASE_LABELS as Record<string, string>,
    phaseSev: CONTRACT_PHASE_SEVERITY as Record<string, string>,
    status: CONTRACT_STATUS_LABELS as Record<string, string>,
    statusSev: CONTRACT_STATUS_SEVERITY as Record<string, string>,
    pay: PAYMENT_STATUS_LABELS as Record<string, string>,
    paySev: PAYMENT_STATUS_SEVERITY as Record<string, string>,
  };
  protected readonly phaseOptions = toOptions(CONTRACT_PHASE_LABELS);
  protected readonly statusOptions = toOptions(CONTRACT_STATUS_LABELS);

  protected readonly rows = signal<ContractListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<ContractsQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
  }

  protected patch(change: Partial<ContractsQuery>) {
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

  protected open(c: ContractListItem) {
    void this.router.navigate(['/contratti', c.id]);
  }
}
