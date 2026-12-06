import { Component, computed, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import type { ConsultantPerformance } from '../../core/api/models';
import { ReportsApi } from '../../core/api/reports.api';
import { todayIso } from '../../shared/dates';
import { formatEur } from '../../shared/money';

const MONTH = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "2026-12" → "dicembre 2026". */
export const monthName = (m: string) => MONTH.format(new Date(`${m}-01T00:00:00Z`));
/** Mese spostato di `delta` mesi ("2026-01", -1 → "2025-12"). */
export function shiftMonth(m: string, delta: number): string {
  const d = new Date(`${m}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}
/** Variazione percentuale rispetto al mese prima (null se prima era zero). */
export function trend(now: string, before: string): number | null {
  const b = Number(before);
  return b > 0 ? Math.round(((Number(now) - b) / b) * 100) : null;
}

/** Scrivania del consulente: fatturato e incassato netti del mese (contratti attivi) e posizione in classifica. */
@Component({
  selector: 'app-consultant-performance',
  imports: [Button],
  template: `
    <div class="panel perf">
      <div class="perf-head">
        <div>
          <h3>I tuoi risultati</h3>
          <p class="muted m-0">Importi netti, senza IVA, dei soli contratti attivi (esclusi recessi, annullati e sospesi)</p>
        </div>
        <div class="nav">
          <p-button icon="pi pi-chevron-left" [text]="true" severity="secondary" ariaLabel="Mese precedente" (onClick)="go(-1)" />
          <span class="month">{{ label() }}</span>
          <p-button icon="pi pi-chevron-right" [text]="true" severity="secondary" ariaLabel="Mese successivo" [disabled]="month() >= current" (onClick)="go(1)" />
        </div>
      </div>
      @if (data(); as d) {
        <div class="figures">
          <div class="fig">
            <small>Fatturato del mese</small>
            <strong>{{ eur(d.current.revenueNet) }}</strong>
            <span class="muted">{{ eur(d.current.revenueGross) }} lordi · {{ d.current.contracts }} {{ d.current.contracts === 1 ? 'contratto' : 'contratti' }}{{ d.current.amendments ? ' · ' + d.current.amendments + (d.current.amendments === 1 ? ' integrazione' : ' integrazioni') : '' }}</span>
            <span class="delta" [class.up]="(revenueTrend() ?? 0) > 0" [class.down]="(revenueTrend() ?? 0) < 0">{{ deltaText(revenueTrend(), d.previous.revenueNet) }}</span>
          </div>
          <div class="fig">
            <small>Incassato del mese</small>
            <strong>{{ eur(d.current.collectedNet) }}</strong>
            <span class="muted">{{ eur(d.current.collectedGross) }} lordi · {{ d.current.payments }} {{ d.current.payments === 1 ? 'incasso' : 'incassi' }}</span>
            <span class="delta" [class.up]="(collectedTrend() ?? 0) > 0" [class.down]="(collectedTrend() ?? 0) < 0">{{ deltaText(collectedTrend(), d.previous.collectedNet) }}</span>
          </div>
          <div class="fig rank" [class.first]="d.ranking?.position === 1">
            <small>Posizione in classifica</small>
            @if (d.ranking; as r) {
              <strong><i class="pi pi-trophy"></i> {{ r.position }}º <span class="of">su {{ r.of }}</span></strong>
              <span class="muted">Per incassato netto del mese tra i consulenti</span>
            } @else {
              <strong>—</strong>
              <span class="muted">La classifica riguarda i consulenti</span>
            }
          </div>
        </div>
      } @else {
        <p class="muted">Caricamento…</p>
      }
    </div>
  `,
  styles: `
    .perf-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
    h3 { margin: 0 0 0.2rem; }
    .m-0 { margin: 0; font-size: 0.85rem; }
    .nav { display: flex; align-items: center; gap: 0.25rem; }
    .month { min-width: 9.5rem; text-align: center; font-weight: 600; text-transform: capitalize; white-space: nowrap; }
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.75rem; }
    .fig {
      display: flex; flex-direction: column; gap: 0.25rem; padding: 1rem 1.1rem; border-radius: var(--p-content-border-radius);
      border: 1px solid var(--p-content-border-color); background: var(--p-content-background);
    }
    .fig small { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .fig strong { font-size: 1.6rem; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .fig span { font-size: 0.82rem; }
    .delta { color: var(--p-text-muted-color); }
    .delta.up { color: var(--p-green-600); }
    .delta.down { color: var(--p-red-600); }
    .rank strong i { color: var(--p-text-muted-color); font-size: 1.2rem; }
    .rank.first { border-color: var(--rd-gold); box-shadow: inset 0 0 0 1px var(--rd-gold); }
    .rank.first strong i { color: var(--rd-gold); }
    .of { font-size: 1rem; font-weight: 500; color: var(--p-text-muted-color); }
  `,
})
export class ConsultantPerformanceWidget {
  private readonly api = inject(ReportsApi);
  protected readonly current = todayIso().slice(0, 7);
  protected readonly month = signal(this.current);
  protected readonly data = signal<ConsultantPerformance | null>(null);
  protected readonly label = computed(() => monthName(this.month()));
  protected readonly revenueTrend = computed(() => {
    const d = this.data();
    return d ? trend(d.current.revenueNet, d.previous.revenueNet) : null;
  });
  protected readonly collectedTrend = computed(() => {
    const d = this.data();
    return d ? trend(d.current.collectedNet, d.previous.collectedNet) : null;
  });
  protected readonly eur = formatEur;

  constructor() {
    this.load();
  }

  protected go(delta: number) {
    const next = shiftMonth(this.month(), delta);
    if (next > this.current) return;
    this.month.set(next);
    this.load();
  }

  protected deltaText(pct: number | null, previous: string) {
    const prev = monthName(this.data()!.previous.month).split(' ')[0];
    if (pct === null) return Number(previous) ? '' : `A ${prev} nessun importo`;
    const sign = pct > 0 ? '+' : '';
    return `${sign}${pct}% rispetto a ${prev} (${formatEur(previous)})`;
  }

  private load() {
    this.data.set(null);
    this.api.performance(this.month()).subscribe((d) => this.data.set(d));
  }
}
