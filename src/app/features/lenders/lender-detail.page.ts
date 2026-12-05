import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { openBlob } from '../../core/api/documents.api';
import { LENDER_KIND_LABELS, POSITION_STATUS_LABELS, POSITION_STATUS_SEVERITY, PRODUCT_TYPE_LABELS, toOptions } from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { Lender, PositionListItem, PositionStatus, PositionsSummary } from '../../core/api/models';
import { PositionsApi, type PositionsFilter, type PositionsQuery } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { LenderDialog } from './lender-dialog';
import { KIND_SEVERITY } from './lenders.page';
import { PositionRef } from '../../shared/position-ref';

/** Una società di recupero ha posizioni "in carico"; può anche essere creditore (crediti ceduti). */
type Role = 'agency' | 'lender';

/**
 * Dettaglio di una finanziaria o società di recupero: anagrafica e posizioni che ha in carico,
 * con stato, cliente, filtri ed export Excel/CSV degli stessi filtri.
 */
@Component({
  selector: 'app-lender-detail',
  imports: [
    PositionRef, FormsModule, RouterLink, Button, IconField, InputIcon, InputText, Select, SelectButton, TableModule, Tag, ToggleSwitch,
    PageHeader, EurPipe, DashPipe, LenderDialog,
  ],
  template: `
    @if (notFound()) {
      <div class="panel"><h3>Anagrafica non trovata</h3><a [routerLink]="backLink()">Torna all'elenco</a></div>
    } @else if (lender(); as l) {
      <app-page-header [title]="l.name" [subtitle]="kindLabels[l.kind] + (l.archivedAt ? ' · archiviata' : '')">
        <p-button label="Elenco" icon="pi pi-arrow-left" severity="secondary" [text]="true" [routerLink]="backLink()" />
        <p-button [label]="auth.can('lenders.write') ? 'Modifica' : 'Dati completi'" icon="pi pi-pencil" severity="secondary" [outlined]="true" (onClick)="dialogOpen.set(true)" />
      </app-page-header>

      <div class="panel">
        <dl class="kv">
          <div><dt>Tipo</dt><dd><p-tag [value]="kindLabels[l.kind]" [severity]="$any(kindSeverity[l.kind])" /></dd></div>
          <div><dt>PEC</dt><dd>{{ l.pec | dash }}</dd></div>
          <div><dt>Email</dt><dd>{{ l.email | dash }}</dd></div>
          <div><dt>Telefono</dt><dd>{{ l.phone | dash }}</dd></div>
          <div><dt>Indirizzo</dt><dd>{{ address() | dash }}</dd></div>
          <div><dt>Partita IVA</dt><dd class="mono">{{ l.vatNumber | dash }}</dd></div>
          <div><dt>Risposta PEC attesa</dt><dd>{{ l.slaDays }} giorni</dd></div>
          <div><dt>Testo PEC automatiche</dt><dd>{{ l.pecTemplateCode ?? 'Quello dell\'automazione' }}</dd></div>
        </dl>
      </div>

      @if (auth.can('positions.read')) {
        <div class="panel mt-3">
          <div class="section-head">
            <h3>Posizioni in carico</h3>
            @if (l.kind === 'RECUPERO_CREDITI') {
              <p-selectbutton [options]="roleOptions" optionLabel="label" optionValue="value" [ngModel]="role()" (ngModelChange)="setRole($event)" [allowEmpty]="false" />
            }
            <span class="grow"></span>
            @if (auth.can('positions.export')) {
              <p-button label="Excel" icon="pi pi-file-excel" severity="secondary" [outlined]="true" (onClick)="exportAs('xlsx')" [loading]="exporting() === 'xlsx'" [disabled]="!total()" />
              <p-button label="CSV" icon="pi pi-file" severity="secondary" [outlined]="true" (onClick)="exportAs('csv')" [loading]="exporting() === 'csv'" [disabled]="!total()" />
            }
          </div>

          @if (summary(); as s) {
            <div class="tiles">
              <div class="tile"><span class="muted">Posizioni</span><strong>{{ s.total }}</strong></div>
              <div class="tile"><span class="muted">Aperte</span><strong>{{ s.open }}</strong></div>
              <div class="tile"><span class="muted">Importo iniziale</span><strong>{{ s.initialAmount | eur }}</strong></div>
              <div class="tile"><span class="muted">Debito residuo</span><strong>{{ s.residualDebt | eur }}</strong></div>
            </div>
            <div class="chips">
              @for (st of statuses; track st) {
                @if (s.byStatus[st]) {
                  <button type="button" class="chip" [class.active]="query().status === st" (click)="toggleStatus(st)">
                    <p-tag [value]="statusLabels[st] + ' · ' + s.byStatus[st]" [severity]="$any(statusSeverity[st])" />
                  </button>
                }
              }
            </div>
            <p class="muted small">I totali si riferiscono a {{ role() === 'agency' ? 'tutte le posizioni affidate' : 'tutte le posizioni verso questo creditore' }}; filtri e export usano i filtri qui sotto.</p>
          }

          <div class="filters">
            <p-iconfield class="search">
              <p-inputicon class="pi pi-search" />
              <input pInputText type="search" class="w-full" placeholder="Codice o numero posizione, cliente" (input)="search$.next($any($event.target).value)" />
            </p-iconfield>
            <p-select [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="query().status ?? null" (ngModelChange)="patch({ status: $event ?? undefined })" placeholder="Stato" [showClear]="true" />
            <p-select [options]="productOptions" optionLabel="label" optionValue="value" [ngModel]="query().productType ?? null" (ngModelChange)="patch({ productType: $event ?? undefined })" placeholder="Tipo" [showClear]="true" />
            <label class="flex items-center gap-2 nowrap">
              <p-toggleswitch [ngModel]="query().open ?? false" (ngModelChange)="patch({ open: $event || undefined })" /> Solo aperte
            </label>
          </div>

          <p-table
            [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="query().pageSize ?? 25"
            [totalRecords]="total()" [rowsPerPageOptions]="[25, 50, 100]" [loading]="loading()" [rowHover]="true" dataKey="id"
            currentPageReportTemplate="{first}–{last} di {totalRecords}" [showCurrentPageReport]="true" class="mt-3"
          >
            <ng-template #header>
              <tr>
                <th>Posizione</th><th>Cliente</th><th>Contratto</th>
                <th>{{ role() === 'agency' ? 'Creditore' : 'Recupero crediti' }}</th>
                <th>Tipo</th><th class="num">Iniziale</th><th class="num">Residuo</th><th>Stato</th>
              </tr>
            </ng-template>
            <ng-template #body let-p>
              <tr class="clickable" (click)="openPosition(p)">
                <td><app-position-ref [position]="p" [link]="false" /></td>
                <td>
                  <a [routerLink]="['/clienti', p.client.id]" (click)="$event.stopPropagation()">{{ p.client.displayName }}</a>
                  <div class="muted small mono">{{ p.client.code }}</div>
                </td>
                <td class="mono">{{ p.contract.number }}</td>
                <td>{{ role() === 'agency' ? p.lender.name : (p.collectionAgency?.name ?? '—') }}</td>
                <td>{{ products[p.productType] }}</td>
                <td class="num">{{ p.initialAmount | eur }}</td>
                <td class="num">{{ p.residualDebt | eur }}</td>
                <td><p-tag [value]="statusLabels[p.status]" [severity]="$any(statusSeverity[p.status])" /></td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="8" class="muted">Nessuna posizione</td></tr></ng-template>
          </p-table>
        </div>
      }

      <app-lender-dialog [(visible)]="dialogOpen" [lender]="l" (saved)="onSaved($event)" />
    }
  `,
  styles: `
    .section-head { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
    .section-head h3 { margin: 0; }
    .grow { flex: 1; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; }
    .tile { border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.25rem; }
    .tile strong { font-size: 1.35rem; }
    .chips { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.9rem 0 0.25rem; }
    .chip { border: 2px solid transparent; background: none; padding: 0; border-radius: 8px; cursor: pointer; }
    .chip.active { border-color: var(--p-primary-color); }
    .small { font-size: 0.8rem; }
    .filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; margin-top: 0.75rem; }
    .search { flex: 1; min-width: 260px; }
    .num { text-align: right; }
    @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `,
})
export class LenderDetailPage {
  readonly id = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly lendersApi = inject(LendersApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  protected readonly kindLabels: Record<string, string> = LENDER_KIND_LABELS;
  protected readonly kindSeverity: Record<string, string> = KIND_SEVERITY;
  protected readonly statusLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly products = PRODUCT_TYPE_LABELS as Record<string, string>;
  protected readonly statusOptions = toOptions(POSITION_STATUS_LABELS);
  protected readonly productOptions = toOptions(PRODUCT_TYPE_LABELS);
  protected readonly statuses = Object.keys(POSITION_STATUS_LABELS) as PositionStatus[];
  protected readonly roleOptions = [
    { label: 'Affidate in recupero', value: 'agency' },
    { label: 'Come creditore', value: 'lender' },
  ];

  protected readonly lender = signal<Lender | null>(null);
  protected readonly notFound = signal(false);
  protected readonly role = signal<Role>('lender');
  protected readonly summary = signal<PositionsSummary | null>(null);
  protected readonly rows = signal<PositionListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly exporting = signal<'xlsx' | 'csv' | null>(null);
  protected readonly query = signal<PositionsQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();
  protected readonly dialogOpen = signal(false);

  protected readonly backLink = computed(() => (this.lender()?.kind === 'RECUPERO_CREDITI' ? '/recupero-crediti' : '/finanziarie'));
  protected readonly address = computed(() => {
    const l = this.lender();
    if (!l) return null;
    const city = [l.zip, l.city, l.province ? `(${l.province})` : null].filter(Boolean).join(' ');
    return [l.address, city].filter(Boolean).join(', ') || null;
  });

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q.trim() || undefined }));
    effect(() => this.loadLender(this.id()));
  }

  private loadLender(id: string) {
    this.notFound.set(false);
    this.lendersApi.get(id).subscribe({
      next: (l) => {
        this.lender.set(l);
        this.role.set(l.kind === 'RECUPERO_CREDITI' ? 'agency' : 'lender');
        this.query.set({ page: 1, pageSize: this.query().pageSize ?? 25 });
        this.reload();
      },
      error: () => this.notFound.set(true),
    });
  }

  /** Filtro che lega le posizioni a questa anagrafica, secondo il ruolo scelto. */
  private scope(): PositionsFilter {
    const id = this.lender()!.id;
    return this.role() === 'agency' ? { agencyId: id } : { lenderId: id };
  }

  private filter(): PositionsFilter {
    const { page: _p, pageSize: _s, ...rest } = this.query();
    return { ...rest, ...this.scope() };
  }

  private reload() {
    if (!this.auth.can('positions.read') || !this.lender()) return;
    this.positionsApi.summary(this.scope()).subscribe((s) => this.summary.set(s));
    this.loadRows();
  }

  protected setRole(role: Role) {
    this.role.set(role);
    this.query.update((q) => ({ ...q, page: 1 }));
    this.reload();
  }

  protected patch(change: Partial<PositionsQuery>) {
    this.query.update((q) => ({ ...q, page: 1, ...change }));
    this.loadRows();
  }

  protected toggleStatus(status: PositionStatus) {
    this.patch({ status: this.query().status === status ? undefined : status });
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    this.query.update((q) => ({ ...q, pageSize, page: Math.floor((e.first ?? 0) / pageSize) + 1 }));
    this.loadRows();
  }

  private loadRows() {
    if (!this.lender()) return;
    this.loading.set(true);
    this.positionsApi.list({ ...this.query(), ...this.scope() }).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected exportAs(format: 'xlsx' | 'csv') {
    this.exporting.set(format);
    this.positionsApi.export(this.filter(), format).subscribe({
      next: ({ blob, filename }) => {
        this.exporting.set(null);
        openBlob(blob, filename);
      },
      error: async (e) => {
        this.exporting.set(null);
        // Con responseType blob il messaggio d'errore va letto dal corpo.
        let detail = apiErrorMessage(e, 'Export non riuscito');
        const body = (e as { error?: unknown }).error;
        if (body instanceof Blob) {
          try {
            detail = (JSON.parse(await body.text()) as { message?: string }).message ?? detail;
          } catch {
            /* corpo non JSON */
          }
        }
        this.messages.add({ severity: 'warn', summary: 'Export non riuscito', detail });
      },
    });
  }

  protected openPosition(p: PositionListItem) {
    void this.router.navigate(['/posizioni', p.id]);
  }

  protected onSaved(l: Lender) {
    this.lender.set(l);
  }
}
