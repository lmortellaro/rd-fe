import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ClosureApi } from '../../core/api/contracts.api';
import { openBlob } from '../../core/api/documents.api';
import { CLOSURE_OUTCOME_LABELS, DEPARTMENT_LABELS, POSITION_STATUS_LABELS, POSITION_STATUS_SEVERITY } from '../../core/api/labels';
import type { ClosureSummary } from '../../core/api/models';
import { duration } from '../../core/api/work-timer.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { EurPipe } from '../../shared/money';

/**
 * Scheda "Chiusura" del contratto: cosa manca per chiudere, risultati ottenuti (risparmio,
 * durata, ore per reparto, attività), chiusura con riepilogo PDF al cliente e riapertura.
 */
@Component({
  selector: 'app-closure-panel',
  imports: [DatePipe, FormsModule, RouterLink, Button, Checkbox, Dialog, Message, ProgressBar, TableModule, Tag, Textarea, EurPipe],
  template: `
    @if (s(); as s) {
      <div class="banner" [attr.data-state]="s.closedAt ? 'closed' : s.canClose ? 'ready' : 'blocked'">
        <div class="b-text">
          @if (s.closedAt) {
            <h2><i class="pi pi-check-circle"></i> Pratica chiusa il {{ s.closedAt | date: 'dd/MM/yyyy' }}</h2>
            <p class="muted m-0">
              Da {{ s.closedBy?.name ?? 'sistema' }}{{ s.durationLabel ? ' · durata ' + s.durationLabel : '' }}. Il riepilogo è archiviato tra i documenti del contratto.
            </p>
            @if (s.closureNotes) {
              <p class="notes">{{ s.closureNotes }}</p>
            }
          } @else if (s.canClose) {
            <h2><i class="pi pi-flag"></i> Pronta per la chiusura</h2>
            <p class="muted m-0">Tutte le posizioni sono chiuse. Chiudendo la pratica il cliente riceve il riepilogo finale in PDF.</p>
          } @else {
            <h2><i class="pi pi-lock"></i> Non ancora chiudibile</h2>
            <ul class="reasons">
              @for (b of s.blockers; track b) {
                <li>{{ b }}</li>
              }
            </ul>
          }
          @if (!s.closedAt && s.warnings.length) {
            <ul class="reasons warn">
              @for (w of s.warnings; track w) {
                <li><i class="pi pi-exclamation-circle"></i> {{ w }}</li>
              }
            </ul>
          }
        </div>
        <div class="actions">
          <p-button
            [label]="s.closedAt ? 'Riepilogo PDF' : 'Anteprima riepilogo'"
            icon="pi pi-file-pdf"
            severity="secondary"
            [outlined]="true"
            [loading]="pdfBusy()"
            (onClick)="openPdf()"
          />
          @if (canClose) {
            @if (s.closedAt) {
              <p-button label="Riapri pratica" icon="pi pi-replay" severity="secondary" [text]="true" (onClick)="reopenOpen = true; reason = ''; error.set(null)" />
            } @else {
              <p-button label="Chiudi pratica" icon="pi pi-flag" [disabled]="!s.canClose" (onClick)="openClose()" />
            }
          }
        </div>
      </div>

      <div class="tiles">
        <div class="tile accent">
          <small>Risparmio ottenuto</small>
          <strong class="rd-display">{{ s.totals.saving | eur }}</strong>
          <span class="muted">{{ s.totals.savingPct.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }}% del debito di partenza</span>
        </div>
        <div class="tile">
          <small>Importo concordato</small>
          <strong>{{ s.totals.defined ? (s.totals.definedAmount | eur) : '—' }}</strong>
          <span class="muted">
            @if (s.totals.defined) {
              invece di {{ s.totals.initialDebt | eur }} · {{ s.totals.defined }} di {{ s.totals.positions }} {{ s.totals.positions === 1 ? 'posizione definita' : 'posizioni definite' }}
            } @else {
              Nessuna posizione ancora definita
            }
          </span>
        </div>
        <div class="tile">
          <small>Durata</small>
          <strong>{{ s.durationLabel ?? '—' }}</strong>
          <span class="muted">{{ s.signedAt ? 'dalla firma del ' + (s.signedAt | date: 'dd/MM/yyyy') : 'contratto non firmato' }}</span>
        </div>
        <div class="tile">
          <small>Tempo lavorato</small>
          <strong>{{ fmt(s.time.totalMinutes) }}</strong>
          <span class="muted">{{ s.activities.length === 1 ? '1 tipo di attività' : s.activities.length + ' tipi di attività' }}</span>
        </div>
        <div class="tile">
          <small>Servizi incassati</small>
          <strong>{{ s.fees.paid | eur }} su {{ s.fees.total | eur }}</strong>
          <span class="muted" [class.bad]="s.fees.residual !== '0.00'">{{ s.fees.residual === '0.00' ? 'Tutto incassato' : 'Restano ' + (s.fees.residual | eur) }}</span>
        </div>
      </div>

      <h3 class="section">Esito delle posizioni</h3>
      <p-table [value]="s.positions" size="small">
        <ng-template #header>
          <tr><th>Posizione</th><th>Creditore</th><th>Esito</th><th class="num">Debito iniziale</th><th class="num">Importo definito</th><th class="num">Risparmio</th></tr>
        </ng-template>
        <ng-template #body let-p>
          <tr>
            <td><a [routerLink]="['/posizioni', p.id]" class="mono">{{ p.code }}</a>&nbsp;<span class="muted">({{ p.positionNumber }})</span></td>
            <td>{{ p.lender }}</td>
            <td>
              @if (p.outcome) {
                {{ outcomes[p.outcome] }}
              } @else {
                <p-tag [value]="posLabels[p.status]" [severity]="$any(posSev[p.status])" />
              }
            </td>
            <td class="num">{{ p.initialAmount | eur }}</td>
            <td class="num">{{ p.finalAmount ? (p.finalAmount | eur) : '—' }}</td>
            <td class="num">
              @if (p.saving) {
                <strong>{{ p.saving | eur }}</strong>&nbsp;<span class="muted">({{ p.savingPct }}%)</span>
              } @else {
                —
              }
            </td>
          </tr>
        </ng-template>
      </p-table>

      <div class="grid">
        <div>
          <h3 class="section">Tempo per reparto</h3>
          @for (d of s.time.byDepartment; track d.department) {
            <div class="bar-row">
              <span>{{ departments[d.department] ?? d.department }}</span>
              <p-progressbar [value]="share(d.minutes)" [showValue]="false" />
              <span class="num">{{ fmt(d.minutes) }}</span>
            </div>
          } @empty {
            <p class="muted">Nessuna lavorazione registrata.</p>
          }
          @if (s.legalWorks.length) {
            <h3 class="section">Attività legali svolte</h3>
            <ul class="plain">
              @for (w of s.legalWorks; track $index) {
                <li>
                  <strong>{{ w.title }}</strong>
                  <span class="muted"> · {{ w.completedAt ? (w.completedAt | date: 'dd/MM/yyyy') : '' }}{{ w.outcome ? ' · ' + w.outcome : '' }}</span>
                </li>
              }
            </ul>
          }
        </div>
        <div>
          <h3 class="section">Attività svolte</h3>
          <p-table [value]="s.activities" size="small">
            <ng-template #header><tr><th>Attività</th><th class="num">Volte</th><th class="num">Tempo</th></tr></ng-template>
            <ng-template #body let-a>
              <tr><td>{{ a.name }}</td><td class="num">{{ a.count }}</td><td class="num">{{ fmt(a.minutes) }}</td></tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="3" class="muted">Nessuna attività</td></tr></ng-template>
          </p-table>
        </div>
      </div>

      <p-dialog header="Chiudi la pratica" [(visible)]="closeOpen" [modal]="true" [style]="{ width: '34rem' }" [draggable]="false">
        @if (error()) {
          <p-message severity="error" class="mb-3">{{ error() }}</p-message>
        }
        <p class="mt-0">
          La pratica <strong>{{ s.number }}</strong> di {{ s.client.displayName }} passa in fase <strong>Chiusa</strong>: le lavorazioni si fermano, le rate dei servizi
          restano dovute.
        </p>
        @for (w of s.warnings; track w) {
          <p-message severity="warn" class="mb-2">{{ w }}</p-message>
        }
        <div class="field mt-3">
          <label for="cl-notes">Note finali (compaiono nel riepilogo)</label>
          <textarea pTextarea id="cl-notes" rows="3" [(ngModel)]="notes" [fluid]="true" placeholder="Es. Obiettivi raggiunti, il cliente è in regola con tutti i creditori"></textarea>
        </div>
        <div class="check">
          <p-checkbox inputId="cl-email" [binary]="true" [(ngModel)]="sendEmail" />
          <label for="cl-email">Invia il riepilogo al cliente via email</label>
        </div>
        <ng-template #footer>
          <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="closeOpen = false" />
          <p-button label="Chiudi pratica" icon="pi pi-flag" [loading]="busy()" (onClick)="close()" />
        </ng-template>
      </p-dialog>

      <p-dialog header="Riapri la pratica" [(visible)]="reopenOpen" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
        @if (error()) {
          <p-message severity="error" class="mb-3">{{ error() }}</p-message>
        }
        <p class="mt-0">La pratica torna in lavorazione. Il riepilogo già inviato resta tra i documenti.</p>
        <div class="field">
          <label for="cl-reason">Motivo *</label>
          <textarea pTextarea id="cl-reason" rows="2" [(ngModel)]="reason" [fluid]="true" placeholder="Es. È emerso un nuovo creditore"></textarea>
        </div>
        <ng-template #footer>
          <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="reopenOpen = false" />
          <p-button label="Riapri" icon="pi pi-replay" [disabled]="reason.trim().length < 3" [loading]="busy()" (onClick)="reopen()" />
        </ng-template>
      </p-dialog>
    } @else {
      <p class="muted">Caricamento…</p>
    }
  `,
  styles: `
    :host { display: block; }
    .banner {
      display: flex; gap: 1rem; align-items: flex-start; flex-wrap: wrap; padding: 1rem 1.25rem; margin-bottom: 1rem;
      border-radius: var(--p-content-border-radius); border: 1px solid var(--p-content-border-color); background: var(--p-content-background);
      border-left: 6px solid var(--p-surface-400);
    }
    .banner[data-state='ready'] { border-left-color: var(--p-primary-color); }
    .banner[data-state='closed'] { border-left-color: var(--p-green-500); }
    .banner[data-state='blocked'] { border-left-color: var(--p-amber-400); }
    .b-text { flex: 1; min-width: 18rem; }
    .b-text h2 { margin: 0 0 0.35rem; font-size: 1.3rem; display: flex; gap: 0.5rem; align-items: center; }
    .reasons { margin: 0.25rem 0 0; padding-left: 1.1rem; }
    .reasons.warn { list-style: none; padding-left: 0; color: var(--p-amber-700); font-size: 0.9rem; }
    .notes { margin: 0.5rem 0 0; white-space: pre-wrap; font-style: italic; }
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.75rem; }
    .tile {
      display: flex; flex-direction: column; gap: 0.2rem; padding: 0.85rem 1rem; border-radius: var(--p-content-border-radius);
      border: 1px solid var(--p-content-border-color); background: var(--p-content-background);
    }
    .tile small { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; }
    .tile strong { font-size: 1.1rem; white-space: nowrap; }
    .tile.accent { background: var(--p-primary-50); border-color: var(--p-primary-200); }
    .tile.accent strong { font-size: 1.6rem; color: var(--p-primary-700); }
    .tile span { font-size: 0.85rem; }
    .bad { color: var(--p-red-600); }
    h3.section { margin: 1.5rem 0 0.75rem; font-size: 1.05rem; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
    @media (max-width: 1100px) { .grid { grid-template-columns: minmax(0, 1fr); } }
    .bar-row { display: grid; grid-template-columns: 8rem minmax(0, 1fr) 6rem; gap: 0.75rem; align-items: center; margin: 0.4rem 0; }
    .bar-row p-progressbar { --p-progressbar-height: 0.6rem; }
    .plain { list-style: none; padding: 0; margin: 0; }
    .plain li { padding: 0.35rem 0; border-bottom: 1px solid var(--p-content-border-color); }
    .check { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
    .m-0 { margin: 0; }
  `,
})
export class ClosurePanel {
  private readonly api = inject(ClosureApi);
  private readonly messages = inject(MessageService);

  readonly contractId = input.required<string>();
  /** Aggiornamento del contratto dopo chiusura o riapertura. */
  readonly changed = output<ClosureSummary>();

  protected readonly canClose = inject(AuthService).can('contracts.close');
  protected readonly outcomes = CLOSURE_OUTCOME_LABELS as Record<string, string>;
  protected readonly posLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly posSev = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly departments = DEPARTMENT_LABELS as Record<string, string>;
  protected readonly fmt = duration;

  protected readonly s = signal<ClosureSummary | null>(null);
  protected readonly busy = signal(false);
  protected readonly pdfBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly maxMinutes = computed(() => Math.max(1, ...(this.s()?.time.byDepartment.map((d) => d.minutes) ?? [])));
  protected closeOpen = false;
  protected reopenOpen = false;
  protected notes = '';
  protected sendEmail = true;
  protected reason = '';

  constructor() {
    effect(() => this.load(this.contractId()));
  }

  load(id = this.contractId()) {
    this.api.summary(id).subscribe({
      next: (s) => this.s.set(s),
      error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
    });
  }

  protected share(minutes: number) {
    return Math.round((minutes / this.maxMinutes()) * 100);
  }

  protected openPdf() {
    this.pdfBusy.set(true);
    this.api.pdf(this.contractId()).subscribe({
      next: (pdf) => {
        this.pdfBusy.set(false);
        openBlob(pdf);
      },
      error: () => {
        this.pdfBusy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Riepilogo non disponibile', detail: 'Controlla che esista un modello "Riepilogo chiusura" attivo' });
      },
    });
  }

  protected openClose() {
    this.notes = '';
    this.sendEmail = true;
    this.error.set(null);
    this.closeOpen = true;
  }

  protected close() {
    this.busy.set(true);
    this.error.set(null);
    this.api.close(this.contractId(), { notes: this.notes.trim() || null, sendEmail: this.sendEmail }).subscribe({
      next: (s) => this.done(s, 'Pratica chiusa', this.sendEmail ? 'Riepilogo archiviato e inviato al cliente' : 'Riepilogo archiviato tra i documenti'),
      error: (e) => this.fail(e),
    });
  }

  protected reopen() {
    this.busy.set(true);
    this.error.set(null);
    this.api.reopen(this.contractId(), this.reason.trim()).subscribe({
      next: (s) => this.done(s, 'Pratica riaperta', 'Torna in lavorazione'),
      error: (e) => this.fail(e),
    });
  }

  private done(s: ClosureSummary, summary: string, detail: string) {
    this.busy.set(false);
    this.closeOpen = false;
    this.reopenOpen = false;
    this.s.set(s);
    this.messages.add({ severity: 'success', summary, detail });
    this.changed.emit(s);
  }

  private fail(e: unknown) {
    this.busy.set(false);
    this.error.set(apiErrorMessage(e));
  }
}
