import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { ContractsApi } from '../../core/api/contracts.api';
import { PAYMENT_METHOD_LABELS, toOptions } from '../../core/api/labels';
import type { PaymentItem, PaymentKind, PaymentMethod, PlanInstallment } from '../../core/api/models';
import { PaymentsApi } from '../../core/api/payments.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { EurPipe, fromCents, toCents } from '../../shared/money';

interface OpenRow {
  inst: PlanInstallment;
  residualCents: number;
  /** Quota manuale in euro (numero dall'input). */
  share: number | null;
}

/**
 * Registrazione di un incasso o di un rimborso. L'incasso si imputa da solo alla rata non pagata
 * più vecchia; l'imputazione manuale serve quando il cliente indica quali rate sta pagando.
 */
@Component({
  selector: 'app-record-payment-dialog',
  imports: [DatePipe, FormsModule, Button, DatePicker, Dialog, InputNumber, InputText, Message, Select, SelectButton, Textarea, ToggleSwitch, EurPipe],
  template: `
    <p-dialog [header]="header()" [(visible)]="visible" [modal]="true" [style]="{ width: '46rem' }" [draggable]="false">
      <div class="form-grid">
        <div class="field span-6">
          <span class="label">Tipo</span>
          <p-selectbutton [options]="kindOptions" optionLabel="label" optionValue="value" [(ngModel)]="kind" (ngModelChange)="touch()" [allowEmpty]="false" />
        </div>
        <div class="field span-6">
          <label for="pay-amount">Importo</label>
          <p-inputnumber inputId="pay-amount" [(ngModel)]="amount" (ngModelChange)="touch()" mode="currency" currency="EUR" locale="it-IT" [min]="0" [fluid]="true" />
        </div>
        <div class="field span-4">
          <label for="pay-date">Data dell'incasso</label>
          <p-datepicker inputId="pay-date" [(ngModel)]="receivedOn" (ngModelChange)="touch()" dateFormat="dd/mm/yy" [showIcon]="true" [maxDate]="today" appendTo="body" [fluid]="true" />
        </div>
        <div class="field span-4">
          <label for="pay-method">Metodo</label>
          <p-select inputId="pay-method" [options]="methodOptions" optionLabel="label" optionValue="value" [(ngModel)]="method" appendTo="body" [fluid]="true" />
        </div>
        <div class="field span-4">
          <label for="pay-ref">Riferimento (CRO/TRN)</label>
          <input pInputText id="pay-ref" [(ngModel)]="reference" maxlength="200" />
        </div>
        <div class="field">
          <label for="pay-notes">Note</label>
          <textarea pTextarea id="pay-notes" rows="2" [(ngModel)]="notes" maxlength="2000"></textarea>
        </div>
      </div>

      @if (kind === 'PAGAMENTO') {
        <div class="alloc-head">
          <p-toggleswitch inputId="pay-manual" [(ngModel)]="manual" (ngModelChange)="manualChanged()" />
          <label for="pay-manual">Scegli le rate da saldare</label>
          <span class="muted small">{{ manual ? '' : 'Altrimenti si salda dalla rata non pagata più vecchia.' }}</span>
        </div>
        @if (manual) {
          <table class="alloc">
            <thead>
              <tr><th>Rata</th><th>Scadenza</th><th class="num">Residuo</th><th class="num">Quota</th></tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.inst.id) {
                <tr>
                  <td>{{ r.inst.seq }}</td>
                  <td [class.late]="r.inst.dueDate < todayIso">{{ r.inst.dueDate | date: 'dd/MM/yyyy' }}</td>
                  <td class="num">{{ toEur(r.residualCents) | eur }}</td>
                  <td class="num">
                    <p-inputnumber [(ngModel)]="r.share" (ngModelChange)="touch()" mode="currency" currency="EUR" locale="it-IT" [min]="0" [max]="r.residualCents / 100" size="small" />
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="muted">Nessuna rata da pagare</td></tr>
              }
            </tbody>
          </table>
          <p class="small" [class.mismatch]="manualCents() !== amountCents()">
            Quote: {{ toEur(manualCents()) | eur }} su {{ toEur(amountCents()) | eur }}
            @if (manualCents() !== amountCents()) { — devono coincidere con l'importo }
          </p>
        }
      } @else {
        <p class="muted small">Il rimborso non riduce le rate: resta nello storico degli incassi del contratto (es. dopo un recesso).</p>
      }

      @if (error()) {
        <p-message severity="error" class="mt-3">{{ error() }}</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="kind === 'PAGAMENTO' ? 'Registra incasso' : 'Registra rimborso'" icon="pi pi-check" (onClick)="save()" [loading]="saving()" [disabled]="!valid()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .label { font-weight: 500; }
    .alloc-head { display: flex; gap: 0.6rem; align-items: center; margin: 0.5rem 0 0.75rem; }
    .alloc { width: 100%; border-collapse: collapse; }
    .alloc th, .alloc td { padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--p-surface-200); text-align: left; }
    .alloc .num { text-align: right; }
    .late { color: var(--p-red-600); }
    .small { font-size: 0.85rem; }
    .mismatch { color: var(--p-red-600); }
  `,
})
export class RecordPaymentDialog {
  private readonly contracts = inject(ContractsApi);
  private readonly api = inject(PaymentsApi);

  readonly visible = model(false);
  readonly contractId = input.required<string>();
  readonly contractNumber = input<string>('');
  readonly saved = output<PaymentItem>();

  protected readonly today = new Date();
  protected readonly todayIso = toIsoDate(this.today)!;
  protected readonly methodOptions = toOptions(PAYMENT_METHOD_LABELS);
  protected readonly kindOptions: { label: string; value: PaymentKind }[] = [
    { label: 'Incasso', value: 'PAGAMENTO' },
    { label: 'Rimborso', value: 'RIMBORSO' },
  ];
  protected readonly rows = signal<OpenRow[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly version = signal(0);

  protected kind: PaymentKind = 'PAGAMENTO';
  protected amount: number | null = null;
  protected receivedOn: Date = new Date();
  protected method: PaymentMethod = 'BONIFICO';
  protected reference = '';
  protected notes = '';
  protected manual = false;

  protected readonly header = computed(() => `Registra incasso${this.contractNumber() ? ' — ' + this.contractNumber() : ''}`);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.reset();
      this.contracts.currentPlan(this.contractId()).subscribe((plan) => {
        const open = (plan?.installments ?? []).filter((i) => ['DA_PAGARE', 'PARZIALE', 'SCADUTA'].includes(i.status) && plan?.status === 'ATTIVO');
        this.rows.set(open.map((inst) => ({ inst, residualCents: toCents(inst.amount) - toCents(inst.paidAmount), share: null })));
        // Proposta: l'importo scaduto (o la prossima rata).
        const overdue = open.filter((i) => i.dueDate < this.todayIso).reduce((s, i) => s + toCents(i.amount) - toCents(i.paidAmount), 0);
        const next = open[0] ? toCents(open[0].amount) - toCents(open[0].paidAmount) : 0;
        this.amount = (overdue || next) / 100 || null;
        this.touch();
      });
    });
  }

  protected toEur(cents: number) {
    return fromCents(cents);
  }

  protected amountCents = computed(() => {
    this.version();
    return Math.round((this.amount ?? 0) * 100);
  });

  protected manualCents = computed(() => {
    this.version();
    return this.rows().reduce((s, r) => s + Math.round((r.share ?? 0) * 100), 0);
  });

  protected valid = computed(() => {
    this.version();
    if (this.amountCents() <= 0 || !this.receivedOn) return false;
    if (this.kind === 'PAGAMENTO' && this.manual) return this.manualCents() === this.amountCents();
    return true;
  });

  /** Passando all'imputazione manuale si parte dalla proposta automatica (rata più vecchia). */
  protected manualChanged() {
    if (this.manual) {
      let left = this.amountCents();
      for (const r of this.rows()) {
        const take = Math.min(r.residualCents, Math.max(left, 0));
        r.share = take > 0 ? take / 100 : null;
        left -= take;
      }
    }
    this.touch();
  }

  /** I campi sono semplici proprietà: si segnala il cambiamento ai computed. */
  protected touch() {
    this.version.update((v) => v + 1);
  }

  protected save() {
    this.saving.set(true);
    this.error.set(null);
    const manual = this.kind === 'PAGAMENTO' && this.manual;
    this.api
      .record(this.contractId(), {
        kind: this.kind,
        amount: fromCents(this.amountCents()),
        receivedOn: toIsoDate(this.receivedOn)!,
        method: this.method,
        reference: this.reference.trim() || null,
        notes: this.notes.trim() || null,
        allocations: manual ? this.rows().filter((r) => (r.share ?? 0) > 0).map((r) => ({ installmentId: r.inst.id, amount: fromCents(Math.round(r.share! * 100)) })) : undefined,
      })
      .subscribe({
        next: (p) => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit(p);
        },
        error: (e) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(e));
        },
      });
  }

  private reset() {
    this.kind = 'PAGAMENTO';
    this.amount = null;
    this.receivedOn = new Date();
    this.method = 'BONIFICO';
    this.reference = '';
    this.notes = '';
    this.manual = false;
    this.error.set(null);
    this.rows.set([]);
  }
}
