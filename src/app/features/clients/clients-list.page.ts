import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { ClientsApi, type ClientsQuery } from '../../core/api/clients.api';
import type { ClientKind, ClientListItem } from '../../core/api/models';
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUS_SEVERITY } from '../../core/api/labels';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeader } from '../../shared/page-header';

@Component({
  selector: 'app-clients-list',
  imports: [
    FormsModule, RouterLink, DatePipe, TableModule, Button, InputText, IconField, InputIcon,
    SelectButton, ToggleSwitch, Tag, PageHeader,
  ],
  template: `
    <app-page-header title="Clienti" subtitle="Anagrafica unica di clienti e garanti">
      @if (auth.can('clients.write')) {
        <p-button label="Nuovo cliente" icon="pi pi-plus" routerLink="/clienti/nuovo" />
      }
    </app-page-header>

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="search"
            class="w-full"
            placeholder="Nome, ragione sociale, CF, P.IVA, codice, telefono, email, città"
            [ngModel]="query().q"
            (ngModelChange)="search$.next($event)"
          />
        </p-iconfield>
        <p-selectbutton
          [options]="kindOptions"
          optionLabel="label"
          optionValue="value"
          [ngModel]="query().kind ?? null"
          (ngModelChange)="patch({ kind: $event ?? undefined })"
          [allowEmpty]="true"
        />
        <label class="flex items-center gap-2 nowrap">
          <p-toggleswitch [ngModel]="query().archived ?? false" (ngModelChange)="patch({ archived: $event })" />
          Archiviati
        </label>
      </div>

      <p-table
        [value]="rows()"
        [lazy]="true"
        (onLazyLoad)="onLazy($event)"
        [paginator]="true"
        [rows]="query().pageSize ?? 25"
        [first]="((query().page ?? 1) - 1) * (query().pageSize ?? 25)"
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
            <th style="width: 8rem">Codice</th>
            <th>Nominativo</th>
            <th>CF / P.IVA</th>
            <th>Contatti</th>
            <th>Città</th>
            <th>Consulente</th>
            <th>Pagamenti</th>
            <th style="width: 8rem">Inserito</th>
          </tr>
        </ng-template>
        <ng-template #body let-c>
          <tr class="clickable" (click)="open(c)">
            <td class="mono">{{ c.code }}</td>
            <td>
              <div class="flex items-center gap-2">
                <p-tag [value]="c.kind" [severity]="c.kind === 'PF' ? 'info' : 'secondary'" />
                <span class="font-medium">{{ c.displayName }}</span>
              </div>
            </td>
            <td class="mono">{{ c.taxCode ?? c.vatNumber ?? '—' }}</td>
            <td>
              <div>{{ c.mobile ?? c.phone ?? '—' }}</div>
              <small class="muted">{{ c.email }}</small>
            </td>
            <td>{{ c.city ?? '—' }}{{ c.province ? ' (' + c.province + ')' : '' }}</td>
            <td>{{ c.owner?.name ?? '—' }}</td>
            <td>
              @if (c.paymentStatus) {
                <p-tag [value]="payLabels[c.paymentStatus]" [severity]="$any(paySeverity[c.paymentStatus])" />
                @if (c.daysPastDue > 0) {
                  <div class="small-late" [class.grace]="c.paymentStatus === 'REGOLARE'">{{ c.daysPastDue }} gg</div>
                }
              } @else { — }
            </td>
            <td>{{ c.createdAt | date: 'dd/MM/yyyy' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="8" class="muted">Nessun cliente trovato</td></tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 280px; }
    .small-late { font-size: 0.8rem; color: var(--p-red-600); margin-top: 0.15rem; }
    .small-late.grace { color: var(--p-text-muted-color); }
  `,
})
export class ClientsListPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly kindOptions: { label: string; value: ClientKind }[] = [
    { label: 'Persone fisiche', value: 'PF' },
    { label: 'Persone giuridiche', value: 'PG' },
  ];

  protected readonly payLabels = PAYMENT_STATUS_LABELS as Record<string, string>;
  protected readonly paySeverity = PAYMENT_STATUS_SEVERITY as Record<string, string>;
  protected readonly rows = signal<ClientListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<ClientsQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();

  constructor() {
    // I filtri vivono nell'URL: link condivisibili e "indietro" che ripristina la ricerca.
    this.route.queryParamMap.subscribe((p) => {
      this.query.set({
        q: p.get('q') ?? undefined,
        kind: (p.get('kind') as ClientKind | null) ?? undefined,
        archived: p.get('archived') === 'true',
        page: Number(p.get('page') ?? 1),
        pageSize: Number(p.get('pageSize') ?? 25),
      });
      this.load();
    });
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q || undefined }));
  }

  protected patch(change: Partial<ClientsQuery>) {
    const next = { ...this.query(), ...change };
    if (!('page' in change)) next.page = 1;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: next.q || null,
        kind: next.kind ?? null,
        archived: next.archived ? 'true' : null,
        page: next.page && next.page > 1 ? next.page : null,
        pageSize: next.pageSize !== 25 ? next.pageSize : null,
      },
    });
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    const page = Math.floor((e.first ?? 0) / pageSize) + 1;
    const q = this.query();
    if (page !== q.page || pageSize !== q.pageSize) this.patch({ page, pageSize });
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

  protected open(c: ClientListItem) {
    void this.router.navigate(['/clienti', c.id]);
  }
}
