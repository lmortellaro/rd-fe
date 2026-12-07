import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import {
  EMAIL_STATUS_LABELS,
  EMAIL_STATUS_SEVERITY,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_SEVERITY,
  PEC_STATUS_LABELS,
  PEC_STATUS_SEVERITY,
} from '../../core/api/labels';
import type { ContractPaymentSummary, DunningNoticeItem, PaymentItem, RescheduleResult } from '../../core/api/models';
import { PaymentsApi } from '../../core/api/payments.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { EurPipe } from '../../shared/money';
import { RecordPaymentDialog } from './record-payment-dialog';
import { RescheduleDialog } from './reschedule-dialog';

/** Scheda "Pagamenti" del contratto: riepilogo, incassi e rimborsi, storni. */
@Component({
  selector: 'app-payments-panel',
  imports: [DatePipe, FormsModule, RouterLink, Button, Dialog, Message, TableModule, Tag, Textarea, Tooltip, EurPipe, RecordPaymentDialog, RescheduleDialog],
  template: `
    @if (summary(); as s) {
      <div class="cards">
        <div class="card">
          <span class="muted">Stato pagamenti</span>
          <p-tag [value]="L.pay[s.paymentStatus]" [severity]="$any(L.paySev[s.paymentStatus])" />
          @if (s.daysPastDue > 0) {
            <span class="small late">{{ s.daysPastDue }} giorni di ritardo</span>
          }
        </div>
        <div class="card"><span class="muted">Incassato</span><strong>{{ s.paidAmount | eur }}</strong></div>
        <div class="card" [class.alert]="s.overdueAmount !== '0.00'"><span class="muted">Scaduto non pagato</span><strong>{{ s.overdueAmount | eur }}</strong></div>
        <div class="card"><span class="muted">Ancora da pagare</span><strong>{{ s.residualAmount | eur }}</strong></div>
        <div class="card">
          <span class="muted">Prossima scadenza</span>
          @if (s.nextDue; as n) {
            <strong>{{ n.amount | eur }}</strong><span class="small">il {{ n.dueDate | date: 'dd/MM/yyyy' }}</span>
          } @else {
            <strong>—</strong>
          }
        </div>
      </div>
    }

    <div class="head">
      <h4>Incassi e rimborsi</h4>
      <div class="head-actions">
        @if (canReschedule && summary()?.canRecord && summary()?.residualAmount !== '0.00') {
          <p-button label="Ripianifica" icon="pi pi-calendar-plus" severity="secondary" [outlined]="true" (onClick)="rescheduling.set(true)" />
        }
        @if (canWrite && summary()?.canRecord) {
          <p-button label="Registra incasso" icon="pi pi-plus" (onClick)="dialog.set(true)" />
        }
      </div>
    </div>
    <p-table [value]="items()" size="small" [rowHover]="true">
      <ng-template #header>
        <tr>
          <th>Data</th>
          <th>Tipo</th>
          <th class="num">Importo</th>
          <th>Metodo</th>
          <th>Imputato a</th>
          <th>Registrato da</th>
          <th></th>
        </tr>
      </ng-template>
      <ng-template #body let-p>
        <tr [class.reversed]="p.reversedAt">
          <td class="nowrap">{{ p.receivedOn | date: 'dd/MM/yyyy' }}</td>
          <td>
            @if (p.kind === 'RIMBORSO') {
              <p-tag value="Rimborso" severity="warn" />
            } @else {
              Incasso
            }
            @if (p.reversedAt) {
              <p-tag value="Stornato" severity="secondary" class="ml-1" [pTooltip]="p.reversalReason" />
            }
          </td>
          <td class="num amount">{{ (p.kind === 'RIMBORSO' ? '-' + p.amount : p.amount) | eur }}</td>
          <td>
            {{ L.method[p.method] }}
            @if (p.reference) {
              <div class="muted small">{{ p.reference }}</div>
            }
          </td>
          <td class="small">
            @for (a of p.allocations; track a.installmentId) {
              <div>Rata {{ a.seq }} del {{ a.dueDate | date: 'dd/MM/yyyy' }} · {{ a.amount | eur }}</div>
            } @empty {
              <span class="muted">—</span>
            }
          </td>
          <td class="small">
            {{ p.recordedBy?.name ?? '—' }}
            <div class="muted">{{ p.createdAt | date: 'dd/MM/yyyy HH:mm' }}</div>
          </td>
          <td class="actions">
            @if (canWrite && !p.reversedAt) {
              <p-button icon="pi pi-undo" [text]="true" [rounded]="true" severity="danger" pTooltip="Storna" (onClick)="askReverse(p)" />
            }
          </td>
        </tr>
        @if (p.notes || p.reversalReason) {
          <tr class="note-row">
            <td></td>
            <td colspan="6" class="muted small">
              {{ p.notes }}
              @if (p.reversalReason) {
                <span> Storno: {{ p.reversalReason }}</span>
              }
            </td>
          </tr>
        }
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="7" class="muted">Nessun incasso registrato</td></tr>
      </ng-template>
    </p-table>

    <div class="head mt-4">
      <h4>Solleciti</h4>
      <span class="muted small">Inviati dal lavoro giornaliero secondo il calendario delle impostazioni</span>
    </div>
    <p-table [value]="notices()" size="small">
      <ng-template #header>
        <tr>
          <th>Data</th>
          <th>Sollecito</th>
          <th>Rata più vecchia</th>
          <th class="num">Ritardo</th>
          <th class="num">Scaduto</th>
          <th>Canale</th>
          <th>Email</th>
          <th>WhatsApp</th>
        </tr>
      </ng-template>
      <ng-template #body let-n>
        <tr>
          <td class="nowrap">{{ n.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td><p-tag [value]="'Livello ' + n.level" [severity]="n.level >= 3 ? 'danger' : n.level === 2 ? 'warn' : 'info'" /></td>
          <td>Rata {{ n.installment.seq }} del {{ n.installment.dueDate | date: 'dd/MM/yyyy' }}</td>
          <td class="num">{{ n.daysPastDue }} gg</td>
          <td class="num">{{ n.overdueAmount | eur }}</td>
          <td>
            {{ n.sentVia === 'PEC' ? 'PEC' : 'Email' }}
            @if (n.channel !== n.sentVia) {
              <i class="pi pi-info-circle muted ml-1" pTooltip="Previsto via PEC, ma il cliente non ha un indirizzo PEC o non c'è una casella PEC attiva: il sollecito è partito per email"></i>
            }
          </td>
          <td class="small">
            @if (n.email; as e) {
              <p-tag [value]="L.email[e.status] ?? e.status" [severity]="$any(L.emailSev[e.status] ?? 'secondary')" [pTooltip]="e.error ?? e.to ?? ''" />
            } @else if (n.pec; as p) {
              <p-tag [value]="L.pec[p.status] ?? p.status" [severity]="$any(L.pecSev[p.status] ?? 'secondary')" [pTooltip]="p.error ?? p.to.join(', ')" />
            } @else {
              <span class="muted">—</span>
            }
          </td>
          <td class="small">
            @if (n.whatsapp; as w) {
              <a [routerLink]="['/whatsapp']" [queryParams]="{ apri: w.conversationId }" class="wa-link">
                <p-tag [value]="L.wa[w.status] ?? w.status" [severity]="$any(L.waSev[w.status] ?? 'secondary')" [pTooltip]="w.error ?? 'Apri la chat'" icon="pi pi-whatsapp" />
              </a>
            } @else {
              <span class="muted" pTooltip="Il cliente non ha dato il consenso WhatsApp, non ha il cellulare o WhatsApp non è attivo">—</span>
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="8" class="muted">Nessun sollecito inviato</td></tr>
      </ng-template>
    </p-table>

    <app-reschedule-dialog [(visible)]="rescheduling" [contractId]="contractId()" [contractNumber]="contractNumber()" (saved)="onRescheduled($event)" />

    <app-record-payment-dialog [(visible)]="dialog" [contractId]="contractId()" [contractNumber]="contractNumber()" (saved)="onSaved($event)" />

    <p-dialog header="Storno dell'incasso" [visible]="!!reversing()" (visibleChange)="!$event && reversing.set(null)" [modal]="true" [style]="{ width: '32rem' }" [draggable]="false">
      @if (reversing(); as p) {
        <p>
          {{ p.kind === 'RIMBORSO' ? 'Rimborso' : 'Incasso' }} di <strong>{{ p.amount | eur }}</strong> del {{ p.receivedOn | date: 'dd/MM/yyyy' }}.
          Lo storno non cancella la registrazione: la rende inefficace e riapre le rate saldate.
        </p>
        <label for="rev-reason">Motivo</label>
        <textarea pTextarea id="rev-reason" rows="2" class="w-full" [(ngModel)]="reason" placeholder="Es. bonifico respinto, importo registrato due volte"></textarea>
        @if (error()) {
          <p-message severity="error" class="mt-2">{{ error() }}</p-message>
        }
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="reversing.set(null)" />
        <p-button label="Storna" icon="pi pi-undo" severity="danger" [disabled]="reason.trim().length < 3" [loading]="busy()" (onClick)="reverse()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem; }
    .card { border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.3rem; align-items: flex-start; }
    .card strong { font-size: 1.15rem; }
    .card.alert { border-color: var(--p-red-300); background: var(--p-red-50); }
    .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.5rem; }
    .head h4 { margin: 0; }
    .head-actions { display: flex; gap: 0.5rem; }
    .mt-4 { margin-top: 1.75rem; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .small { font-size: 0.85rem; }
    .late { color: var(--p-red-600); }
    .actions { text-align: right; }
    .reversed td { opacity: 0.55; }
    .reversed .amount { text-decoration: line-through; }
    .note-row td { border-top: none; padding-top: 0; }
  `,
})
export class PaymentsPanel {
  private readonly api = inject(PaymentsApi);
  private readonly messages = inject(MessageService);

  readonly contractId = input.required<string>();
  readonly contractNumber = input<string>('');
  /** Dopo un incasso o uno storno: la pagina ricarica contratto e piano. */
  readonly changed = output<void>();

  protected readonly L = {
    wa: { QUEUED: 'In coda', SENT: 'Inviato', DELIVERED: 'Consegnato', READ: 'Letto', FAILED: 'Non consegnato', RECEIVED: 'Ricevuto' } as Record<string, string>,
    waSev: { QUEUED: 'secondary', SENT: 'info', DELIVERED: 'success', READ: 'success', FAILED: 'danger' } as Record<string, string>,
    pay: PAYMENT_STATUS_LABELS as Record<string, string>,
    paySev: PAYMENT_STATUS_SEVERITY as Record<string, string>,
    method: PAYMENT_METHOD_LABELS as Record<string, string>,
    email: EMAIL_STATUS_LABELS as Record<string, string>,
    emailSev: EMAIL_STATUS_SEVERITY as Record<string, string>,
    pec: PEC_STATUS_LABELS as Record<string, string>,
    pecSev: PEC_STATUS_SEVERITY as Record<string, string>,
  };
  private readonly auth = inject(AuthService);
  protected readonly canWrite = this.auth.can('payments.write');
  protected readonly canReschedule = this.auth.can('payment_plans.manage');
  protected readonly rescheduling = signal(false);
  protected readonly items = signal<PaymentItem[]>([]);
  protected readonly summary = signal<ContractPaymentSummary | null>(null);
  protected readonly notices = signal<DunningNoticeItem[]>([]);
  protected readonly dialog = signal(false);
  protected readonly reversing = signal<PaymentItem | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected reason = '';

  constructor() {
    effect(() => this.load(this.contractId()));
  }

  load(id = this.contractId()) {
    this.api.forContract(id).subscribe((items) => this.items.set(items));
    this.api.summary(id).subscribe((s) => this.summary.set(s));
    this.api.dunningNotices(id).subscribe((n) => this.notices.set(n));
  }

  protected onSaved(p: PaymentItem) {
    this.messages.add({ severity: 'success', summary: p.kind === 'PAGAMENTO' ? 'Incasso registrato' : 'Rimborso registrato' });
    this.load();
    this.changed.emit();
  }

  protected onRescheduled(r: RescheduleResult) {
    const detail = !r.email
      ? 'PDF del piano archiviato tra i documenti'
      : r.email.status === 'ERRORE'
        ? `Email non inviata: ${r.email.error}`
        : `Il PDF parte per email a ${r.email.to}`;
    this.messages.add({ severity: r.email?.status === 'ERRORE' ? 'warn' : 'success', summary: `Nuovo piano rate (versione ${r.version})`, detail, life: 6000 });
    this.load();
    this.changed.emit();
  }

  protected askReverse(p: PaymentItem) {
    this.reason = '';
    this.error.set(null);
    this.reversing.set(p);
  }

  protected reverse() {
    const p = this.reversing();
    if (!p) return;
    this.busy.set(true);
    this.api.reverse(p.id, this.reason.trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.reversing.set(null);
        this.messages.add({ severity: 'success', summary: 'Incasso stornato' });
        this.load();
        this.changed.emit();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
