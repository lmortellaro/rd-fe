import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
  PROPOSAL_KIND_LABELS,
  toOptions,
} from '../../core/api/labels';
import type { PositionListItem, ProposalItem, ProposalKind } from '../../core/api/models';
import { ProposalsApi } from '../../core/api/proposals.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate } from '../../shared/dates';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { PositionRef } from '../../shared/position-ref';

/** Posizioni su cui il legale può trattare. */
export const NEGOTIABLE = ['AL_LEGALE', 'IN_TRATTATIVA'];
const debtOf = (p: PositionListItem) => p.residualDebt ?? p.initialAmount;
const recipientOf = (p: PositionListItem) => p.collectionAgency ?? p.lender;

/** Nuova proposta su posizioni della pratica, o modifica di una bozza. */
@Component({
  selector: 'app-proposal-dialog',
  imports: [
    PositionRef, FormsModule,
    Button,
    Checkbox,
    DatePicker,
    Dialog,
    InputNumber,
    Message,
    Select,
    Tag,
    Textarea,
    EurPipe,
  ],
  template: `
    <p-dialog
      [header]="header()"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: 'min(52rem, 95vw)' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <h4 class="sub">Posizioni</h4>
      @if (!candidates().length) {
        <p class="muted">Nessuna posizione della pratica è al legale o in trattativa.</p>
      } @else {
        <table class="pick">
          @for (p of candidates(); track p.id) {
            <tr>
              <td class="check">
                <p-checkbox
                  [binary]="true"
                  [ngModel]="picked().has(p.id)"
                  (ngModelChange)="pick(p.id, $event)"
                  [inputId]="'pp-' + p.id"
                />
              </td>
              <td>
                <label [for]="'pp-' + p.id"><app-position-ref [position]="p" [link]="false" /></label>
              </td>
              <td>
                {{ recipient(p).name }}
                @if (p.collectionAgency) {
                  <small class="muted sep">per {{ p.lender.name }}</small>
                }
              </td>
              <td>
                <p-tag
                  [value]="positionLabels[p.status]"
                  [severity]="$any(positionSeverity[p.status])"
                />
              </td>
              <td class="num">{{ debt(p) | eur }}</td>
            </tr>
          }
        </table>
      }
      @if (recipients().length > 1) {
        <p-message severity="warn" class="mt-2"
          >Una proposta va a un solo destinatario: scegli posizioni dello stesso creditore o della
          stessa società di recupero.</p-message
        >
      }

      <div class="form-grid mt-3">
        <div class="field span-6">
          <label for="pr-kind">Tipo *</label>
          <p-select
            inputId="pr-kind"
            [options]="kinds"
            optionLabel="label"
            optionValue="value"
            [ngModel]="kind()"
            (ngModelChange)="kind.set($event)"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field span-6">
          <label for="pr-amount">Importo offerto *</label>
          <p-inputnumber
            inputId="pr-amount"
            [ngModel]="amount()"
            (ngModelChange)="amount.set($event)"
            mode="currency"
            currency="EUR"
            locale="it-IT"
            [min]="0"
            [fluid]="true"
          />
        </div>
        <div class="field span-4">
          <label for="pr-inst">Numero di rate</label>
          <p-inputnumber
            inputId="pr-inst"
            [ngModel]="installments()"
            (ngModelChange)="installments.set($event)"
            [min]="1"
            [max]="600"
            [fluid]="true"
            placeholder="Unica soluzione"
          />
        </div>
        <div class="field span-4">
          <label for="pr-first">Prima scadenza</label>
          <p-datepicker
            inputId="pr-first"
            [ngModel]="firstDue()"
            (ngModelChange)="firstDue.set($event)"
            dateFormat="dd/mm/yy"
            [showIcon]="true"
            [showClear]="true"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field span-4">
          <label for="pr-valid">Valida fino al</label>
          <p-datepicker
            inputId="pr-valid"
            [ngModel]="validUntil()"
            (ngModelChange)="validUntil.set($event)"
            dateFormat="dd/mm/yy"
            [showIcon]="true"
            [showClear]="true"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field">
          <label for="pr-cond">Condizioni</label>
          <textarea
            pTextarea
            id="pr-cond"
            rows="3"
            [ngModel]="conditions()"
            (ngModelChange)="conditions.set($event)"
            [fluid]="true"
            placeholder="Es. pagamento a saldo e stralcio, liberatoria e cancellazione delle segnalazioni"
          ></textarea>
        </div>
      </div>

      <div class="summary">
        <div>
          <span class="muted">Debito complessivo</span><strong>{{ totalDebt() | eur }}</strong>
        </div>
        <div>
          <span class="muted">Offerta</span><strong>{{ amountStr() | eur }}</strong>
        </div>
        <div>
          <span class="muted">Stralcio</span><strong class="rd-display">{{ writeOff() }}</strong>
        </div>
        @if (installments(); as n) {
          <div>
            <span class="muted">Rata</span><strong>{{ installment() | eur }} × {{ n }}</strong>
          </div>
        }
      </div>

      <ng-template #footer>
        <p-button
          label="Annulla"
          severity="secondary"
          [text]="true"
          (onClick)="visible.set(false)"
        />
        <p-button
          [label]="proposal() ? 'Salva' : 'Crea la bozza'"
          icon="pi pi-check"
          [disabled]="!valid()"
          [loading]="busy()"
          (onClick)="save()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .sub {
      margin: 0 0 0.5rem;
    }
    .pick {
      width: 100%;
      border-collapse: collapse;
    }
    .pick td {
      padding: 0.35rem 0.5rem;
      border-bottom: 1px solid var(--p-surface-100);
    }
    .pick .check {
      width: 2.5rem;
    }
    .num {
      text-align: right;
      white-space: nowrap;
    }
    .sep {
      margin-left: 0.35rem;
    }
    .mt-2 {
      margin-top: 0.5rem;
      display: block;
    }
    .mt-3 {
      margin-top: 1rem;
    }
    .summary {
      display: flex;
      gap: 2rem;
      flex-wrap: wrap;
      padding: 0.75rem 1rem;
      margin-top: 0.5rem;
      border-radius: 8px;
      background: var(--p-surface-50);
      border: 1px solid var(--p-surface-200);
    }
    .summary div {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .summary strong {
      font-size: 1.1rem;
    }
  `,
})
export class ProposalDialog {
  private readonly api = inject(ProposalsApi);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly legalCaseId = input.required<string>();
  /** Posizioni attive della pratica. */
  readonly positions = input.required<PositionListItem[]>();
  /** null = nuova proposta; altrimenti la bozza da modificare. */
  readonly proposal = input<ProposalItem | null>(null);
  readonly saved = output<ProposalItem>();

  protected readonly positionLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly positionSeverity = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly kinds = toOptions(PROPOSAL_KIND_LABELS);
  protected readonly picked = signal(new Set<string>());
  protected readonly kind = signal<ProposalKind>('SALDO_STRALCIO');
  protected readonly amount = signal<number | null>(null);
  protected readonly installments = signal<number | null>(null);
  protected readonly firstDue = signal<Date | null>(null);
  protected readonly validUntil = signal<Date | null>(null);
  protected readonly conditions = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly header = computed(() => {
    const p = this.proposal();
    return p
      ? `Modifica ${p.seq > 1 ? 'controproposta' : 'proposta'} ${p.code}`
      : 'Nuova proposta al creditore';
  });
  protected readonly candidates = computed(() => {
    const inProposal = new Set(this.proposal()?.positions.map((p) => p.id) ?? []);
    return this.positions().filter((p) => NEGOTIABLE.includes(p.status) || inProposal.has(p.id));
  });
  private readonly selected = computed(() =>
    this.candidates().filter((p) => this.picked().has(p.id)),
  );
  protected readonly recipients = computed(() => [
    ...new Set(this.selected().map((p) => recipientOf(p).id)),
  ]);
  protected readonly totalDebt = computed(() =>
    fromCents(this.selected().reduce((s, p) => s + toCents(debtOf(p)), 0)),
  );
  protected readonly amountStr = computed(() =>
    this.amount() === null ? null : fromCents(toCents(this.amount())),
  );
  protected readonly writeOff = computed(() => {
    const t = toCents(this.totalDebt());
    const a = toCents(this.amount());
    if (!t || this.amount() === null) return '—';
    const pct = a >= t ? 0 : ((t - a) * 100) / t;
    return `${pct.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  });
  protected readonly installment = computed(() => {
    const n = this.installments();
    return n ? fromCents(Math.round(toCents(this.amount()) / n)) : null;
  });
  protected readonly valid = computed(
    () => this.selected().length > 0 && this.recipients().length === 1 && this.amount() !== null,
  );

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const p = this.proposal();
      untracked(() => this.reset(p));
    });
  }

  private reset(p: ProposalItem | null) {
    this.error.set(null);
    this.picked.set(new Set(p ? p.positions.map((x) => x.id) : []));
    this.kind.set(p?.kind ?? 'SALDO_STRALCIO');
    this.amount.set(p ? Number(p.amount) : null);
    this.installments.set(p?.installments ?? null);
    this.firstDue.set(fromIsoDate(p?.firstDueDate));
    this.validUntil.set(fromIsoDate(p?.validUntil));
    this.conditions.set(p?.conditions ?? '');
  }

  protected recipient(p: PositionListItem) {
    return recipientOf(p);
  }

  protected debt(p: PositionListItem) {
    return debtOf(p);
  }

  protected pick(id: string, on: boolean) {
    const next = new Set(this.picked());
    if (on) next.add(id);
    else next.delete(id);
    this.picked.set(next);
  }

  protected save() {
    const p = this.proposal();
    const body = {
      positionIds: [...this.picked()],
      kind: this.kind(),
      amount: this.amountStr()!,
      installments: this.installments(),
      installmentAmount: null,
      firstDueDate: toIsoDate(this.firstDue()),
      validUntil: toIsoDate(this.validUntil()),
      conditions: this.conditions().trim() || null,
    };
    this.busy.set(true);
    this.error.set(null);
    (p ? this.api.update(p.id, body) : this.api.create(this.legalCaseId(), body)).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.visible.set(false);
        this.messages.add({
          severity: 'success',
          summary: p ? 'Bozza aggiornata' : 'Bozza creata',
          detail: `${saved.code}: puoi vedere il PDF e inviarla`,
        });
        this.saved.emit(saved);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
