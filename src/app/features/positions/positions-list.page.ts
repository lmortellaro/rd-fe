import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { POSITION_STATUS_LABELS, POSITION_STATUS_SEVERITY, PRODUCT_TYPE_LABELS, toOptions } from '../../core/api/labels';
import type { PositionListItem } from '../../core/api/models';
import { PositionsApi, type PositionsQuery } from '../../core/api/positions.api';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { PositionRef } from '../../shared/position-ref';

@Component({
  selector: 'app-positions-list',
  imports: [PositionRef, FormsModule, IconField, InputIcon, InputText, Select, TableModule, Tag, ToggleSwitch, PageHeader, EurPipe],
  template: `
    <app-page-header title="Posizioni" subtitle="Debiti dei clienti verso creditori e società di recupero" />

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input pInputText type="search" class="w-full" placeholder="Codice o numero posizione, cliente o codice cliente" (input)="search$.next($any($event.target).value)" />
        </p-iconfield>
        <p-select [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="query().status" (ngModelChange)="patch({ status: $event ?? undefined })" placeholder="Stato" [showClear]="true" />
        <label class="flex items-center gap-2 nowrap">
          <p-toggleswitch [ngModel]="query().open ?? false" (ngModelChange)="patch({ open: $event || undefined })" />
          Solo aperte
        </label>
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
            <th>Posizione</th><th>Cliente</th><th>Creditore</th><th>Tipo</th><th class="num">Iniziale</th><th class="num">Residuo</th>
            <th>Recupero crediti</th><th>Contratto</th><th>Stato</th>
          </tr>
        </ng-template>
        <ng-template #body let-p>
          <tr class="clickable" (click)="open(p)">
            <td><app-position-ref [position]="p" [link]="false" /></td>
            <td>{{ p.client.displayName }}</td>
            <td>{{ p.lender.name }}</td>
            <td>{{ products[p.productType] }}</td>
            <td class="num">{{ p.initialAmount | eur }}</td>
            <td class="num">{{ p.residualDebt | eur }}</td>
            <td>{{ p.collectionAgency?.name ?? '—' }}</td>
            <td class="mono">{{ p.contract.number }}</td>
            <td><p-tag [value]="statusLabels[p.status]" [severity]="$any(statusSeverity[p.status])" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="9" class="muted">Nessuna posizione trovata</td></tr></ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 260px; }
    .num { text-align: right; }
  `,
})
export class PositionsListPage {
  private readonly api = inject(PositionsApi);
  private readonly router = inject(Router);

  protected readonly statusLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly products = PRODUCT_TYPE_LABELS as Record<string, string>;
  protected readonly statusOptions = toOptions(POSITION_STATUS_LABELS);

  protected readonly rows = signal<PositionListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<PositionsQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();

  /** Filtro di stato dall'indirizzo (es. `?stato=DECADUTA` dal contatore del legale). */
  readonly stato = input<string>();

  constructor() {
    effect(() => {
      const s = this.stato();
      if (s && s in POSITION_STATUS_LABELS) untracked(() => this.patch({ status: s as PositionsQuery['status'] }));
    });
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
  }

  protected patch(change: Partial<PositionsQuery>) {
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

  protected open(p: PositionListItem) {
    void this.router.navigate(['/posizioni', p.id]);
  }
}
