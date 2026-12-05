import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { LENDER_KIND_LABELS } from '../../core/api/labels';
import { LendersApi, type LendersQuery } from '../../core/api/lenders.api';
import type { Lender, LenderKind } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeader } from '../../shared/page-header';
import { LenderDialog } from './lender-dialog';

/** Due anagrafiche sulla stessa tabella `lenders`: creditori (e SIC) da una parte, società di recupero dall'altra. */
export type LendersMode = 'creditori' | 'recupero';

export const KIND_SEVERITY: Record<LenderKind, 'info' | 'success' | 'warn' | 'secondary' | 'contrast'> = {
  FINANZIARIA: 'info',
  BANCA: 'success',
  RECUPERO_CREDITI: 'warn',
  SIC: 'contrast',
  ALTRO: 'secondary',
};

const MODES: Record<LendersMode, { title: string; subtitle: string; empty: string; base: string }> = {
  creditori: {
    title: 'Finanziarie',
    subtitle: 'Finanziarie, banche e sistemi di informazione creditizia',
    empty: 'Nessuna finanziaria',
    base: '/finanziarie',
  },
  recupero: {
    title: 'Recupero crediti',
    subtitle: 'Società di recupero crediti che hanno in carico posizioni dei clienti',
    empty: 'Nessuna società di recupero',
    base: '/recupero-crediti',
  },
};

@Component({
  selector: 'app-lenders',
  imports: [FormsModule, PageHeader, TableModule, Button, InputText, Select, Tag, IconField, InputIcon, ToggleSwitch, LenderDialog],
  template: `
    <app-page-header [title]="m().title" [subtitle]="m().subtitle">
      @if (auth.can('lenders.write')) {
        <p-button label="Nuova" icon="pi pi-plus" (onClick)="dialogOpen.set(true)" />
      }
    </app-page-header>

    <div class="panel">
      <div class="filters">
        <p-iconfield class="search">
          <p-inputicon class="pi pi-search" />
          <input pInputText type="search" class="w-full" placeholder="Cerca per nome" (input)="search$.next($any($event.target).value)" />
        </p-iconfield>
        @if (mode() === 'creditori') {
          <p-select
            [options]="kindOptions" optionLabel="label" optionValue="value" placeholder="Tutti i tipi" [showClear]="true"
            [ngModel]="query().kind ?? null" (ngModelChange)="patch({ kind: $event ?? undefined, page: 1 })"
          />
        }
        <label class="flex items-center gap-2 nowrap">
          <p-toggleswitch [ngModel]="query().archived ?? false" (ngModelChange)="patch({ archived: $event, page: 1 })" /> Archiviate
        </label>
      </div>

      <p-table
        [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="25"
        [totalRecords]="total()" [loading]="loading()" [rowHover]="true" dataKey="id" class="mt-3"
        currentPageReportTemplate="{first}–{last} di {totalRecords}" [showCurrentPageReport]="true"
      >
        <ng-template #header>
          <tr><th>Nome</th><th>Tipo</th><th>PEC</th><th>Telefono</th><th>Città</th><th style="width: 9rem">SLA risposta</th></tr>
        </ng-template>
        <ng-template #body let-l>
          <tr class="clickable" (click)="open(l)">
            <td class="font-medium">{{ l.name }}</td>
            <td><p-tag [value]="kindLabels[l.kind]" [severity]="$any(kindSeverity[l.kind])" /></td>
            <td>{{ l.pec ?? '—' }}</td>
            <td>{{ l.phone ?? '—' }}</td>
            <td>{{ l.city ?? '—' }}</td>
            <td>{{ l.slaDays }} giorni</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="muted">{{ m().empty }}</td></tr></ng-template>
      </p-table>
    </div>

    <app-lender-dialog [(visible)]="dialogOpen" [defaultKind]="mode() === 'recupero' ? 'RECUPERO_CREDITI' : 'FINANZIARIA'" (saved)="open($event)" />
  `,
  styles: `.filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; } .search { flex: 1; min-width: 260px; }`,
})
export class LendersPage {
  /** Dal `data` della rotta. */
  readonly mode = input<LendersMode>('creditori');

  protected readonly auth = inject(AuthService);
  private readonly api = inject(LendersApi);
  private readonly router = inject(Router);

  protected readonly m = computed(() => MODES[this.mode()]);
  protected readonly kindLabels: Record<string, string> = LENDER_KIND_LABELS;
  protected readonly kindSeverity: Record<string, string> = KIND_SEVERITY;
  protected readonly kindOptions = (Object.keys(LENDER_KIND_LABELS) as LenderKind[])
    .filter((k) => k !== 'RECUPERO_CREDITI')
    .map((value) => ({ value, label: LENDER_KIND_LABELS[value] }));

  protected readonly rows = signal<Lender[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<LendersQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();
  protected readonly dialogOpen = signal(false);

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q || undefined, page: 1 }));
  }

  protected patch(change: Partial<LendersQuery>) {
    this.query.update((q) => ({ ...q, ...change }));
    this.load();
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    this.patch({ page: Math.floor((e.first ?? 0) / pageSize) + 1, pageSize });
  }

  private load() {
    const byMode: Partial<LendersQuery> =
      this.mode() === 'recupero' ? { kind: 'RECUPERO_CREDITI', excludeKind: undefined } : { excludeKind: 'RECUPERO_CREDITI' };
    this.loading.set(true);
    this.api.list({ ...this.query(), ...byMode, ...(this.mode() === 'creditori' ? { kind: this.query().kind } : {}) }).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected open(l: Lender) {
    // Il dettaglio sta sotto l'anagrafica del suo tipo (una società di recupero creata da "Finanziarie" va lì).
    void this.router.navigate([l.kind === 'RECUPERO_CREDITI' ? '/recupero-crediti' : '/finanziarie', l.id]);
  }
}
