import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { ProgressBar } from 'primeng/progressbar';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { AgendaApi } from '../../core/api/agenda.api';
import { ClientsApi } from '../../core/api/clients.api';
import {
  CONTRACT_PHASE_LABELS,
  CONTRACT_PHASE_SEVERITY,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_SEVERITY,
  DEPARTMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_SEVERITY,
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
} from '../../core/api/labels';
import type { AgendaTaskItem, ClientSituation, SituationLight } from '../../core/api/models';
import { duration } from '../../core/api/work-timer.service';
import { AuthService } from '../../core/auth/auth.service';
import { AgendaList } from '../../shared/agenda-list';
import { AgendaTaskDialog, type AgendaLinks } from '../../shared/agenda-task-dialog';
import { EurPipe } from '../../shared/money';

const HEADLINE: Record<SituationLight, string> = {
  ROSSO: 'Da seguire con urgenza',
  GIALLO: 'Richiede attenzione',
  VERDE: 'Tutto in ordine',
  GRIGIO: 'Nessuna pratica in corso',
};
export const LIGHT_LABELS: Record<SituationLight, string> = { ROSSO: 'Urgente', GIALLO: 'Attenzione', VERDE: 'In ordine', GRIGIO: 'Chiusa' };

/**
 * Scheda "Situazione" del cliente: semaforo complessivo con i motivi, posizioni con semaforo,
 * prossime azioni dell'agenda, contratti (fase, pagamenti, documenti) e tempo lavorato.
 * Le sezioni senza permesso non compaiono.
 */
@Component({
  selector: 'app-client-situation',
  imports: [DatePipe, RouterLink, Button, ProgressBar, Tag, Tooltip, AgendaList, AgendaTaskDialog, EurPipe],
  template: `
    @if (s(); as s) {
      <section class="banner" [attr.data-light]="s.light">
        <span class="light big" [attr.data-light]="s.light"></span>
        <div class="b-text">
          <h2 class="rd-display">{{ headline[s.light] }}</h2>
          <ul class="reasons">
            @for (r of s.reasons; track r) {
              <li>{{ r }}</li>
            }
          </ul>
        </div>
        <div class="kpis">
          @if (s.totals; as t) {
            <div class="kpi"><small>Posizioni aperte</small><strong>{{ t.open }} / {{ t.positions }}</strong></div>
            <div class="kpi"><small>Debito residuo</small><strong>{{ t.residualDebt | eur }}</strong></div>
            @if (+t.settled > 0) {
              <div class="kpi"><small>Concordato o saldato</small><strong>{{ t.settled | eur }}</strong></div>
            }
          }
          @if (s.pec; as p) {
            <div class="kpi" [class.bad]="p.overdue > 0">
              <small>PEC in attesa di risposta</small>
              <strong>{{ p.awaitingReply }}@if (p.overdue) { · {{ p.overdue }} oltre SLA }</strong>
            </div>
          }
          @if (s.time; as tm) {
            <div class="kpi"><small>Tempo lavorato</small><strong>{{ dur(tm.totalMinutes) }}</strong></div>
          }
        </div>
      </section>

      <div class="grid">
        @if (s.positions; as positions) {
          <section class="panel">
            <h3>Posizioni</h3>
            @for (p of positions; track p.id) {
              <div class="pos" [class.closed]="p.light === 'GRIGIO'">
                <span class="light" [attr.data-light]="p.light" [pTooltip]="lightLabels[p.light]"></span>
                <div class="pos-main">
                  <div class="pos-head">
                    <a class="mono" [routerLink]="['/posizioni', p.id]">{{ p.code }}</a>
                    <span class="muted">{{ p.positionNumber }}</span>
                    <span>{{ p.lender.name }}</span>
                    <p-tag [value]="posLabels[p.status]" [severity]="posSev[p.status]" />
                    @if (p.legalCase; as lc) {
                      <a class="mono small" [routerLink]="['/legale/pratiche', lc.id]">{{ lc.code }}</a>
                    }
                  </div>
                  <ul class="pos-reasons">
                    @for (r of p.reasons; track r) {
                      <li>{{ r }}</li>
                    }
                  </ul>
                </div>
                <div class="pos-amount">
                  @if (p.status === 'CHIUSA' || p.status === 'ACCORDO') {
                    <small class="muted">{{ p.status === 'ACCORDO' ? 'Accordo' : 'Chiusa' }}</small>
                    <strong>{{ (p.finalAmount ?? p.residualDebt ?? p.initialAmount) | eur }}</strong>
                  } @else {
                    <small class="muted">Residuo</small>
                    <strong>{{ (p.residualDebt ?? p.initialAmount) | eur }}</strong>
                  }
                </div>
              </div>
            } @empty {
              <p class="muted">Nessuna posizione.</p>
            }
          </section>
        }

        @if (canAgenda) {
          <section class="panel">
            <div class="panel-head">
              <h3>Prossime azioni</h3>
              @if (canWriteAgenda) {
                <p-button label="Aggiungi in agenda" icon="pi pi-calendar-plus" size="small" [text]="true" (onClick)="adding = true" />
              }
            </div>
            <app-agenda-list [tasks]="tasks()" [showClient]="false" emptyText="Nessuna attività aperta per questo cliente." (changed)="reload()" />
            @if (s.legal; as l) {
              @if (l.openCases || l.openWorks) {
                <p class="legal muted">
                  <i class="pi pi-briefcase"></i>
                  {{ l.openCases }} {{ l.openCases === 1 ? 'pratica legale aperta' : 'pratiche legali aperte' }}, {{ l.openWorks }} lavorazioni da fare
                  @if (l.overdueWorks) {
                    <span class="bad">({{ l.overdueWorks }} scadute)</span>
                  }
                  @if (l.nextWork; as w) {
                    · prossima: <a [routerLink]="['/legale/pratiche', w.legalCaseId]">{{ w.title }}</a> entro il {{ w.dueDate | date: 'dd/MM/yyyy' }}
                  }
                </p>
              }
            }
          </section>
        }
      </div>

      @if (s.contracts?.length) {
        <h3 class="section">Contratti</h3>
        <div class="contracts">
          @for (k of s.contracts; track k.id) {
            <section class="panel contract">
              <div class="k-head">
                <span class="light" [attr.data-light]="k.light" [pTooltip]="lightLabels[k.light]"></span>
                <a class="mono" [routerLink]="['/contratti', k.id]">{{ k.number }}</a>
                <p-tag [value]="phaseLabels[k.phase]" [severity]="phaseSev[k.phase]" />
                @if (k.status !== 'ATTIVO') {
                  <p-tag [value]="statusLabels[k.status]" [severity]="statusSev[k.status]" />
                }
                @if (k.signedAt) {
                  <small class="muted">firmato il {{ k.signedAt | date: 'dd/MM/yyyy' }}</small>
                }
              </div>
              <ul class="pos-reasons">
                @for (r of k.reasons; track r) {
                  <li>{{ r }}</li>
                }
              </ul>
              @if (k.payments; as pay) {
                <div class="pay">
                  <div class="pay-row">
                    <span>Pagamenti <p-tag [value]="payLabels[pay.status]" [severity]="paySev[pay.status]" /></span>
                    <span><strong>{{ pay.paid | eur }}</strong> <span class="muted">&nbsp;di {{ pay.total | eur }} · {{ pay.installmentsPaid }}/{{ pay.installmentsTotal }} rate</span></span>
                  </div>
                  <p-progressbar [value]="percent(pay.paid, pay.total)" [showValue]="false" class="bar" />
                  <div class="pay-row small">
                    @if (+pay.overdue > 0) {
                      <span class="bad">Scaduto non pagato {{ pay.overdue | eur }}</span>
                    } @else {
                      <span class="muted">Nessuna rata scaduta</span>
                    }
                    @if (pay.nextInstallment; as n) {
                      <span>Prossima rata {{ n.amount | eur }} il {{ n.dueDate | date: 'dd/MM/yyyy' }}</span>
                    }
                  </div>
                </div>
              }
              @if (k.documents.required) {
                <div class="docs small">
                  <i class="pi pi-folder"></i>
                  Documenti obbligatori {{ k.documents.received }}/{{ k.documents.required }}
                  @if (k.documents.missing.length) {
                    <span class="muted">· mancano: {{ k.documents.missing.join(', ') }}</span>
                  }
                </div>
              }
            </section>
          }
        </div>
      }

      @if (s.time; as tm) {
        @if (tm.totalMinutes) {
          <h3 class="section">Tempo lavorato</h3>
          <section class="panel time">
            <div class="t-sum">
              <div class="kpi"><small>Totale</small><strong>{{ dur(tm.totalMinutes) }}</strong></div>
              <div class="kpi"><small>Ultimi 30 giorni</small><strong>{{ dur(tm.last30DaysMinutes) }}</strong></div>
              @if (tm.lastActivityAt) {
                <div class="kpi"><small>Ultima lavorazione</small><strong>{{ tm.lastActivityAt | date: 'dd/MM/yyyy' }}</strong></div>
              }
            </div>
            <div class="deps">
              @for (d of tm.byDepartment; track d.department) {
                <div class="dep">
                  <span>{{ depLabels[d.department] }}</span>
                  <p-progressbar [value]="percent(d.minutes, tm.totalMinutes)" [showValue]="false" class="bar" />
                  <span class="muted">{{ dur(d.minutes) }}</span>
                </div>
              }
            </div>
          </section>
        }
      }

      <app-agenda-task-dialog [(visible)]="adding" [links]="links()" (saved)="reload()" />
    } @else {
      <p class="muted">Caricamento…</p>
    }
  `,
  styles: `
    :host { display: block; }
    .light { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 50%; flex: none; background: var(--p-surface-400); }
    .light[data-light='VERDE'] { background: var(--p-green-500); }
    .light[data-light='GIALLO'] { background: var(--p-amber-400); }
    .light[data-light='ROSSO'] { background: var(--p-red-500); }
    .light.big { width: 1.6rem; height: 1.6rem; margin-top: 0.3rem; }
    .banner {
      display: flex; gap: 1rem; align-items: flex-start; flex-wrap: wrap; padding: 1rem 1.25rem; margin-bottom: 1rem;
      border-radius: var(--p-content-border-radius); border: 1px solid var(--p-content-border-color); background: var(--p-content-background);
      border-left: 6px solid var(--p-surface-400);
    }
    .banner[data-light='VERDE'] { border-left-color: var(--p-green-500); }
    .banner[data-light='GIALLO'] { border-left-color: var(--p-amber-400); }
    .banner[data-light='ROSSO'] { border-left-color: var(--p-red-500); }
    .b-text { flex: 1; min-width: 16rem; }
    .b-text h2 { margin: 0 0 0.25rem; font-size: 1.35rem; }
    .reasons { margin: 0; padding-left: 1.1rem; }
    .reasons li { margin: 0.1rem 0; }
    .kpis { display: flex; gap: 1.5rem; flex-wrap: wrap; }
    .kpi { display: flex; flex-direction: column; gap: 0.1rem; }
    .kpi small { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; white-space: nowrap; }
    .kpi strong { font-size: 1.1rem; white-space: nowrap; }
    .bad { color: var(--p-red-600); }
    .kpi.bad strong { color: var(--p-red-600); }
    .grid { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 1rem; align-items: start; }
    @media (max-width: 1100px) { .grid { grid-template-columns: minmax(0, 1fr); } }
    h3 { margin: 0 0 0.5rem; font-size: 1.05rem; }
    h3.section { margin: 1.5rem 0 0.75rem; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; }
    .pos { display: flex; gap: 0.75rem; align-items: flex-start; padding: 0.6rem 0; border-bottom: 1px solid var(--p-content-border-color); }
    .pos:last-child { border-bottom: 0; }
    .pos .light { margin-top: 0.35rem; }
    .pos.closed { opacity: 0.7; }
    .pos-main { flex: 1; min-width: 0; }
    .pos-head { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .pos-reasons { margin: 0.25rem 0 0; padding-left: 1.1rem; font-size: 0.85rem; color: var(--p-text-muted-color); }
    .pos-amount { display: flex; flex-direction: column; align-items: flex-end; white-space: nowrap; }
    .small { font-size: 0.85rem; }
    .legal { margin: 0.75rem 0 0; font-size: 0.85rem; }
    .contracts { display: grid; grid-template-columns: repeat(auto-fill, minmax(26rem, 1fr)); gap: 1rem; }
    .k-head { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .pay { margin-top: 0.75rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .pay-row { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .bar { height: 0.5rem; }
    .docs { margin-top: 0.75rem; }
    .t-sum { display: flex; gap: 2rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .deps { display: flex; flex-direction: column; gap: 0.5rem; max-width: 40rem; }
    .dep { display: grid; grid-template-columns: 10rem 1fr 6rem; gap: 0.75rem; align-items: center; }
    .dep .muted { text-align: right; }
  `,
})
export class ClientSituationPanel {
  readonly clientId = input.required<string>();
  readonly clientName = input<string>('');

  private readonly api = inject(ClientsApi);
  private readonly agenda = inject(AgendaApi);
  private readonly auth = inject(AuthService);

  protected readonly canAgenda = this.auth.can('agenda.read');
  protected readonly canWriteAgenda = this.auth.can('agenda.write');
  protected readonly s = signal<ClientSituation | null>(null);
  protected readonly tasks = signal<AgendaTaskItem[]>([]);
  protected adding = false;
  protected readonly links = computed<AgendaLinks>(() => ({ clientId: this.clientId(), label: this.clientName() }));

  protected readonly headline = HEADLINE;
  protected readonly lightLabels = LIGHT_LABELS;
  protected readonly posLabels = POSITION_STATUS_LABELS;
  protected readonly posSev = POSITION_STATUS_SEVERITY;
  protected readonly phaseLabels = CONTRACT_PHASE_LABELS;
  protected readonly phaseSev = CONTRACT_PHASE_SEVERITY;
  protected readonly statusLabels = CONTRACT_STATUS_LABELS;
  protected readonly statusSev = CONTRACT_STATUS_SEVERITY;
  protected readonly payLabels = PAYMENT_STATUS_LABELS;
  protected readonly paySev = PAYMENT_STATUS_SEVERITY;
  protected readonly depLabels = DEPARTMENT_LABELS;

  constructor() {
    effect(() => this.load(this.clientId()));
  }

  private load(id: string) {
    this.api.situation(id).subscribe((s) => this.s.set(s));
    if (this.canAgenda) this.agenda.list({ clientId: id, status: 'APERTA' }).subscribe((t) => this.tasks.set(t));
  }

  protected reload() {
    this.load(this.clientId());
  }

  protected dur(m: number) {
    return m ? duration(m) : '—';
  }

  protected percent(part: string | number, total: string | number) {
    const t = Number(total);
    return t > 0 ? Math.min(100, Math.round((Number(part) / t) * 100)) : 0;
  }
}
