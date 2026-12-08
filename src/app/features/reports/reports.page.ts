import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService, type SortEvent } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { openBlob } from '../../core/api/documents.api';
import type { ReportCatalogItem, ReportCell, ReportColumnKind, ReportFilterKey, ReportKey, ReportResult } from '../../core/api/models';
import { ReportsApi, type ReportPeriod, type ReportQuery } from '../../core/api/reports.api';
import { duration } from '../../core/api/work-timer.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate, todayIso } from '../../shared/dates';
import { formatEur } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';

type Preset = 'month' | 'last_month' | 'year' | 'last12' | 'custom';

const ICONS: Record<ReportKey, string> = {
  pipeline: 'pi pi-sitemap',
  pec_sla: 'pi pi-clock',
  proposals: 'pi pi-comments',
  savings: 'pi pi-percentage',
  productivity: 'pi pi-users',
  payments: 'pi pi-wallet',
  revenue: 'pi pi-chart-line',
  collections: 'pi pi-euro',
  case_trend: 'pi pi-chart-line',
  stalled: 'pi pi-hourglass',
  case_departments: 'pi pi-building',
  position_states: 'pi pi-list-check',
  phase_times: 'pi pi-stopwatch',
  workload: 'pi pi-briefcase',
  service_levels: 'pi pi-headphones',
};
const FILTER_KEYS: ReportFilterKey[] = ['days', 'department', 'phase', 'state'];
const NUMERIC: ReportColumnKind[] = ['int', 'money', 'percent', 'minutes'];

/** Periodo di un preset, a partire da oggi. */
export function presetPeriod(p: Exclude<Preset, 'custom'>, today = todayIso()): { from: string; to: string } {
  const [y, m, d] = [Number(today.slice(0, 4)), Number(today.slice(5, 7)), Number(today.slice(8, 10))];
  const iso = (d: Date) => toIsoDate(d)!;
  switch (p) {
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'last_month':
      return { from: iso(new Date(y, m - 2, 1)), to: iso(new Date(y, m - 1, 0)) };
    case 'year':
      return { from: `${y}-01-01`, to: today };
    case 'last12':
      return { from: iso(new Date(y - 1, m - 1, d + 1)), to: today };
  }
}

/** Valore di una cella formattato per la tabella. */
export function formatCell(v: ReportCell, kind: ReportColumnKind): string {
  if (v === null || v === undefined || v === '') return '—';
  switch (kind) {
    case 'money':
      return formatEur(v);
    case 'percent':
      return `${Number(v).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    case 'minutes':
      return duration(Number(v));
    case 'int':
      return Number(v).toLocaleString('it-IT');
    case 'date':
      return fromIsoDate(String(v).slice(0, 10))!.toLocaleDateString('it-IT');
    default:
      return String(v);
  }
}

export interface ReportGroup {
  label: string;
  reports: ReportCatalogItem[];
}

/** Toglie accenti e maiuscole, per cercare "produttivita" e trovare "Produttività". */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Catalogo dei report raggruppato: prima i preferiti, poi per area in ordine alfabetico.
 * La ricerca (tutte le parole, in titolo, descrizione o area) mostra un unico gruppo di risultati.
 */
export function groupReports(list: ReportCatalogItem[], search = ''): ReportGroup[] {
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (words.length) {
    const found = list.filter((r) => {
      const text = fold(`${r.title} ${r.description} ${r.area}`);
      return words.every((w) => text.includes(w));
    });
    return found.length ? [{ label: `Risultati (${found.length})`, reports: found }] : [];
  }
  const groups: ReportGroup[] = [];
  const favorites = list.filter((r) => r.favorite);
  if (favorites.length) groups.push({ label: 'Preferiti', reports: favorites });
  const areas = [...new Set(list.map((r) => r.area))].sort((a, b) => a.localeCompare(b, 'it'));
  for (const area of areas) groups.push({ label: area, reports: list.filter((r) => r.area === area) });
  return groups;
}

/** Reportistica: un report alla volta, con periodo, indicatori, grafico, tabella ed export. */
@Component({
  selector: 'app-reports',
  imports: [FormsModule, Button, DatePicker, IconField, InputIcon, InputText, Select, SelectButton, TableModule, PageHeader],
  template: `
    <app-page-header title="Report" subtitle="Andamento delle pratiche, dei creditori e del lavoro, con export per Excel" />

    @if (reports().length === 0 && loaded()) {
      <div class="panel"><p class="muted m-0">Nessun report disponibile per il tuo ruolo.</p></div>
    } @else {
      <div class="layout">
        <aside class="catalog panel">
          <p-iconfield>
            <p-inputicon class="pi pi-search" />
            <input
              pInputText
              type="search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              (keydown.enter)="openFirst()"
              placeholder="Cerca un report"
              aria-label="Cerca un report"
              [fluid]="true"
            />
          </p-iconfield>
          <nav class="groups" aria-label="Report disponibili">
            @for (g of groups(); track g.label) {
              <div class="group">
                <div class="group-label">
                  @if (g.label === 'Preferiti') {
                    <i class="pi pi-star-fill"></i>
                  }
                  {{ g.label }}
                </div>
                @for (r of g.reports; track r.key) {
                  <div class="item" [class.active]="r.key === key()">
                    <button type="button" class="item-main" (click)="select(r.key)" [title]="r.description">
                      <i [class]="icons[r.key] ?? 'pi pi-chart-bar'"></i>
                      <span>{{ r.title }}</span>
                    </button>
                    <button
                      type="button"
                      class="star"
                      [class.on]="r.favorite"
                      (click)="toggleFavorite(r)"
                      [attr.aria-label]="r.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'"
                      [title]="r.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'"
                    >
                      <i [class]="r.favorite ? 'pi pi-star-fill' : 'pi pi-star'"></i>
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <p class="muted empty">Nessun report trovato.</p>
            }
          </nav>
          <p class="muted count">{{ reports().length }} {{ reports().length === 1 ? 'report disponibile' : 'report disponibili' }}</p>
        </aside>

        <div class="detail">
      @if (current(); as info) {
        <div class="panel">
          <div class="head">
            <div class="head-text">
              <small class="area">{{ info.area }}</small>
              <h2>
                {{ info.title }}
                <button type="button" class="star big" [class.on]="info.favorite" (click)="toggleFavorite(info)" [attr.aria-label]="info.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'" [title]="info.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'">
                  <i [class]="info.favorite ? 'pi pi-star-fill' : 'pi pi-star'"></i>
                </button>
              </h2>
              <p class="muted m-0">{{ info.description }}</p>
            </div>
            <div class="exports">
              <p-button label="Excel" icon="pi pi-file-excel" severity="secondary" [outlined]="true" [loading]="exporting() === 'xlsx'" (onClick)="download('xlsx')" />
              <p-button label="CSV" icon="pi pi-download" severity="secondary" [text]="true" [loading]="exporting() === 'csv'" (onClick)="download('csv')" />
            </div>
          </div>

          @if (info.usesPeriod) {
            <div class="period">
              <p-selectbutton [options]="presets" optionLabel="label" optionValue="value" [ngModel]="preset()" (ngModelChange)="setPreset($event)" [allowEmpty]="false" />
              @if (preset() === 'custom') {
                <p-datepicker [(ngModel)]="customFrom" dateFormat="dd/mm/yy" [showIcon]="true" placeholder="Dal" appendTo="body" (onSelect)="applyCustom()" />
                <p-datepicker [(ngModel)]="customTo" dateFormat="dd/mm/yy" [showIcon]="true" placeholder="Al" appendTo="body" (onSelect)="applyCustom()" />
              }
              @if (result()?.period; as p) {
                <span class="muted">dal {{ fmt(p.from, 'date') }} al {{ fmt(p.to, 'date') }}</span>
              }
            </div>
          } @else if (result(); as r) {
            <p class="muted period">Situazione al {{ fmt(r.generatedAt, 'date') }}</p>
          }

          @if (info.filters?.length) {
            <div class="filters">
              @for (f of info.filters; track f.key) {
                <label class="filter">
                  <small>{{ f.label }}</small>
                  <p-select
                    [options]="f.options"
                    optionLabel="label"
                    optionValue="value"
                    [ngModel]="filterValues()[f.key] ?? f.default"
                    (ngModelChange)="setFilter(f.key, $event)"
                    [ariaLabel]="f.label"
                    appendTo="body"
                  />
                </label>
              }
            </div>
          }

          @if (result(); as r) {
            <div class="kpis">
              @for (k of r.kpis; track k.label) {
                <div class="kpi" [title]="k.hint ?? ''">
                  <small>{{ k.label }}</small>
                  <strong>{{ fmt(k.value, k.kind) }}</strong>
                  @if (k.hint) {
                    <span class="muted">{{ k.hint }}</span>
                  }
                </div>
              }
            </div>

            @if (bars().length) {
              <h3 class="section">{{ chartTitle() }}</h3>
              <div class="bars">
                @for (b of bars(); track $index) {
                  <span class="bar-label" [title]="b.label">{{ b.label }}</span>
                  <span class="bar-track"><span class="bar" [style.width.%]="b.width"></span></span>
                  <span class="bar-value">{{ b.text }}</span>
                }
              </div>
            }

            <h3 class="section">Dettaglio</h3>
            <p-table [value]="r.rows" size="small" [rowHover]="true" [customSort]="true" (sortFunction)="sort($event)" [scrollable]="true">
              <ng-template #header>
                <tr>
                  @for (c of r.columns; track c.key) {
                    <th [pSortableColumn]="c.key" [class.num]="isNumeric(c.kind)">{{ c.label }} <p-sort-icon [field]="c.key" /></th>
                  }
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  @for (c of r.columns; track c.key) {
                    <td [class.num]="isNumeric(c.kind)">{{ fmt(row[c.key], c.kind) }}</td>
                  }
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td [attr.colspan]="r.columns.length" class="muted">{{ info.usesPeriod ? 'Nessun dato nel periodo scelto.' : 'Nessun dato.' }}</td></tr>
              </ng-template>
              <ng-template #footer>
                @if (r.totals && r.rows.length) {
                  <tr class="totals">
                    @for (c of r.columns; track c.key) {
                      <td [class.num]="isNumeric(c.kind)">{{ r.totals[c.key] === null || r.totals[c.key] === undefined ? '' : fmt(r.totals[c.key], c.kind) }}</td>
                    }
                  </tr>
                }
              </ng-template>
            </p-table>
          } @else {
            <p class="muted">Caricamento…</p>
          }
        </div>
      }
        </div>
      </div>
    }
  `,
  styles: `
    .layout { display: grid; grid-template-columns: 18.5rem minmax(0, 1fr); gap: 1rem; align-items: start; }
    @media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } .groups { max-height: 18rem; } }
    .catalog { position: sticky; top: 1rem; padding: 0.85rem; display: flex; flex-direction: column; gap: 0.6rem; }
    .groups { overflow-y: auto; max-height: calc(100vh - 14rem); margin: 0 -0.35rem; padding: 0 0.35rem; }
    .group + .group { margin-top: 0.6rem; }
    .group-label {
      display: flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.5rem 0.25rem; font-size: 0.72rem; font-weight: 600;
      text-transform: uppercase; letter-spacing: 0.05em; color: var(--p-text-muted-color);
    }
    .group-label i { color: var(--rd-gold); font-size: 0.75rem; }
    .item { display: flex; align-items: center; border-radius: var(--p-content-border-radius); }
    .item:hover { background: var(--p-content-hover-background); }
    .item.active { background: var(--p-primary-50); box-shadow: inset 3px 0 0 var(--p-primary-color); }
    .item-main {
      all: unset; box-sizing: border-box; cursor: pointer; flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.6rem;
      padding: 0.45rem 0.5rem; line-height: 1.25;
    }
    .item.active .item-main { font-weight: 600; }
    .item-main i { color: var(--p-primary-color); width: 1.1rem; text-align: center; flex: none; }
    .item-main:focus-visible, .star:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -2px; border-radius: 4px; }
    .star { all: unset; cursor: pointer; padding: 0.35rem 0.5rem; color: var(--p-text-muted-color); opacity: 0; flex: none; }
    .item:hover .star, .star.on, .star:focus-visible { opacity: 1; }
    .star.on { color: var(--rd-gold); }
    .star.big { opacity: 1; font-size: 1rem; vertical-align: middle; padding: 0 0.35rem; }
    .empty { padding: 0.5rem; margin: 0; }
    .count { margin: 0; font-size: 0.78rem; padding: 0 0.25rem; }
    .area { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .head { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; flex-wrap: wrap; }
    .head-text { flex: 1; min-width: 18rem; }
    .head h2 { margin: 0 0 0.25rem; font-size: 1.35rem; }
    .exports { display: flex; gap: 0.5rem; }
    .period { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin: 1rem 0; }
    .filters { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0 0 1rem; }
    .filter { display: flex; flex-direction: column; gap: 0.25rem; min-width: 12rem; }
    .filter small { color: var(--p-text-muted-color); }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.75rem; }
    .kpi {
      display: flex; flex-direction: column; gap: 0.2rem; padding: 0.85rem 1rem; border-radius: var(--p-content-border-radius);
      border: 1px solid var(--p-content-border-color); background: var(--p-content-background);
    }
    .kpi small { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; }
    .kpi strong { font-size: 1.35rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi span { font-size: 0.8rem; }
    h3.section { margin: 1.5rem 0 0.75rem; font-size: 1.05rem; }
    .bars { display: grid; grid-template-columns: minmax(8rem, 14rem) minmax(0, 1fr) 8rem; gap: 0.45rem 0.75rem; align-items: center; }
    .bar-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar-track { height: 0.7rem; border-radius: 999px; background: var(--p-content-hover-background); overflow: hidden; }
    .bar { display: block; height: 100%; border-radius: 999px; background: var(--p-primary-color); min-width: 2px; }
    .bar-value { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    :host ::ng-deep .p-datatable-thead > tr > th { white-space: nowrap; }
    :host ::ng-deep .p-datatable-tbody > tr > td:first-child { white-space: nowrap; }
    .totals td { font-weight: 600; border-top: 2px solid var(--p-content-border-color); }
    .m-0 { margin: 0; }
  `,
})
export class ReportsPage {
  private readonly api = inject(ReportsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  protected readonly icons = ICONS;
  protected readonly fmt = formatCell;
  protected readonly presets: { label: string; value: Preset }[] = [
    { label: 'Questo mese', value: 'month' },
    { label: 'Mese scorso', value: 'last_month' },
    { label: "Quest'anno", value: 'year' },
    { label: 'Ultimi 12 mesi', value: 'last12' },
    { label: 'Personalizzato', value: 'custom' },
  ];

  protected readonly reports = signal<ReportCatalogItem[]>([]);
  protected readonly search = signal('');
  protected readonly groups = computed(() => groupReports(this.reports(), this.search()));
  protected readonly loaded = signal(false);
  protected readonly result = signal<ReportResult | null>(null);
  protected readonly exporting = signal<'xlsx' | 'csv' | null>(null);
  protected readonly preset = signal<Preset>('year');
  protected customFrom: Date | null = null;
  protected customTo: Date | null = null;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly key = computed(() => {
    const wanted = this.query().get('r');
    const list = this.reports();
    return (list.find((r) => r.key === wanted) ?? list.find((r) => r.favorite) ?? list[0])?.key ?? null;
  });
  protected readonly current = computed(() => this.reports().find((r) => r.key === this.key()) ?? null);
  private readonly period = computed<ReportPeriod>(() => {
    const q = this.query();
    const from = q.get('from') ?? undefined;
    const to = q.get('to') ?? undefined;
    return from || to ? { from, to } : presetPeriod('year');
  });

  /** Filtri del report scelto, dall'indirizzo o predefiniti (10e). */
  protected readonly filterValues = computed<Partial<Record<ReportFilterKey, string>>>(() => {
    const q = this.query();
    return Object.fromEntries((this.current()?.filters ?? []).map((f) => [f.key, q.get(f.key) ?? f.default]));
  });
  /** Periodo (se il report lo usa) e filtri da inviare al BE. */
  private readonly request = computed<ReportQuery>(() => {
    const filters = Object.fromEntries(Object.entries(this.filterValues()).filter(([, v]) => v !== ''));
    return { ...(this.current()?.usesPeriod === false ? {} : this.period()), ...filters };
  });

  protected readonly chartTitle = computed(() => {
    const r = this.result();
    if (!r?.chart) return '';
    return r.columns.find((c) => c.key === r.chart!.value)?.label ?? '';
  });
  protected readonly bars = computed(() => {
    const r = this.result();
    if (!r?.chart || !r.rows.length) return [];
    const kind = r.columns.find((c) => c.key === r.chart!.value)?.kind ?? 'int';
    const values = r.rows.map((row) => ({ label: String(row[r.chart!.label] ?? '—'), raw: row[r.chart!.value], value: Math.max(0, Number(row[r.chart!.value] ?? 0)) }));
    const max = Math.max(...values.map((v) => v.value));
    if (max <= 0) return [];
    return values.slice(0, 15).map((v) => ({ label: v.label, width: (v.value / max) * 100, text: formatCell(v.raw, kind) }));
  });

  constructor() {
    this.api.list().subscribe({
      next: (list) => {
        this.reports.set(list);
        this.loaded.set(true);
      },
      error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
    });
    effect(() => {
      const key = this.key();
      const request = this.request();
      if (!key) return;
      untracked(() => this.load(key, request));
    });
    // Il preset mostrato segue il periodo nell'indirizzo.
    effect(() => {
      const p = this.period();
      const match = (['month', 'last_month', 'year', 'last12'] as const).find((x) => {
        const pp = presetPeriod(x);
        return pp.from === p.from && pp.to === p.to;
      });
      untracked(() => {
        this.preset.set(match ?? 'custom');
        if (!match) {
          this.customFrom = fromIsoDate(p.from);
          this.customTo = fromIsoDate(p.to);
        }
      });
    });
  }

  private load(key: ReportKey, request: ReportQuery) {
    this.result.set(null);
    this.api.run(key, request).subscribe({
      next: (r) => this.result.set(r),
      error: (e) => this.messages.add({ severity: 'error', summary: 'Report non disponibile', detail: apiErrorMessage(e) }),
    });
  }

  protected select(key: ReportKey) {
    // I filtri valgono per il report aperto: cambiando report si ripartono dai predefiniti.
    const reset = Object.fromEntries(FILTER_KEYS.map((k) => [k, null]));
    void this.router.navigate([], { queryParams: { r: key, ...reset }, queryParamsHandling: 'merge' });
  }

  protected setFilter(key: ReportFilterKey, value: string) {
    const f = this.current()?.filters?.find((x) => x.key === key);
    void this.router.navigate([], { queryParams: { [key]: value === f?.default ? null : value }, queryParamsHandling: 'merge' });
  }

  /** Invio nella ricerca: apre il primo risultato. */
  protected openFirst() {
    const first = this.groups()[0]?.reports[0];
    if (first) this.select(first.key);
  }

  protected toggleFavorite(r: ReportCatalogItem) {
    const favorite = !r.favorite;
    const update = (value: boolean) => this.reports.update((list) => list.map((x) => (x.key === r.key ? { ...x, favorite: value } : x)));
    update(favorite);
    this.api.setFavorite(r.key, favorite).subscribe({
      error: (e) => {
        update(!favorite);
        this.messages.add({ severity: 'error', summary: 'Preferiti non aggiornati', detail: apiErrorMessage(e) });
      },
    });
  }

  protected setPreset(p: Preset) {
    this.preset.set(p);
    if (p === 'custom') {
      const cur = this.period();
      this.customFrom = fromIsoDate(cur.from);
      this.customTo = fromIsoDate(cur.to);
      return;
    }
    void this.router.navigate([], { queryParams: presetPeriod(p), queryParamsHandling: 'merge' });
  }

  protected applyCustom() {
    const from = toIsoDate(this.customFrom);
    const to = toIsoDate(this.customTo);
    if (!from || !to) return;
    if (from > to) return this.messages.add({ severity: 'warn', summary: 'Periodo non valido', detail: 'La data iniziale è successiva a quella finale' });
    void this.router.navigate([], { queryParams: { from, to }, queryParamsHandling: 'merge' });
  }

  protected isNumeric(kind: ReportColumnKind) {
    return NUMERIC.includes(kind);
  }

  /** Ordina gli importi (stringhe) come numeri e il testo in ordine alfabetico italiano. */
  protected sort(e: SortEvent) {
    const r = this.result();
    const kind = r?.columns.find((c) => c.key === e.field)?.kind ?? 'text';
    const dir = e.order ?? 1;
    e.data?.sort((a: Record<string, ReportCell>, b: Record<string, ReportCell>) => {
      const x = a[e.field!];
      const y = b[e.field!];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (NUMERIC.includes(kind) ? Number(x) - Number(y) : String(x).localeCompare(String(y), 'it')) * dir;
    });
  }

  protected download(format: 'xlsx' | 'csv') {
    const key = this.key();
    if (!key) return;
    this.exporting.set(format);
    this.api.export(key, this.request(), format).subscribe({
      next: ({ blob, filename }) => {
        this.exporting.set(null);
        openBlob(blob, filename);
      },
      error: (e) => {
        this.exporting.set(null);
        this.messages.add({ severity: 'error', summary: 'Export non riuscito', detail: apiErrorMessage(e) });
      },
    });
  }
}
