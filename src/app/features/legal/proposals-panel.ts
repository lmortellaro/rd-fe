import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import {
  PROPOSAL_KIND_LABELS,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUS_SEVERITY,
  toOptions,
} from '../../core/api/labels';
import type { PositionListItem, ProposalItem, ProposalKind } from '../../core/api/models';
import { ProposalsApi, type ProposalOutcomeKind } from '../../core/api/proposals.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { NEGOTIABLE, ProposalDialog } from './proposal-dialog';
import { PositionRef } from '../../shared/position-ref';

type Action = 'send' | 'outcome' | 'withdraw';

/** Proposte di una pratica legale, dalla più recente: trattativa con i creditori e i suoi esiti. */
@Component({
  selector: 'app-proposals-panel',
  imports: [
    PositionRef, DatePipe,
    FormsModule,
    RouterLink,
    Button,
    DatePicker,
    Dialog,
    InputNumber,
    Message,
    RadioButton,
    Select,
    Tag,
    Textarea,
    Tooltip,
    EurPipe,
    ProposalDialog,
  ],
  template: `
    <div class="panel-head">
      <h4>Proposte ai creditori</h4>
      @if (canWrite && !closed()) {
        <p-button
          label="Nuova proposta"
          icon="pi pi-plus"
          size="small"
          [outlined]="true"
          [disabled]="!hasNegotiable()"
          (onClick)="edit(null)"
        />
      }
    </div>
    @if (!items().length) {
      <p class="muted empty">
        Nessuna proposta. Prepara la prima: il PDF si genera dal modello e parte via PEC al
        creditore o alla società di recupero.
      </p>
    }
    @for (p of items(); track p.id) {
      <div class="card" [class.creditor]="p.fromCreditor" [class.done]="p.status === 'ACCETTATA'">
        <div class="row">
          <div class="title">
            <span class="mono">{{ p.code }}</span>
            <strong>{{
              p.fromCreditor
                ? 'Controproposta di ' + p.recipient.name
                : (p.seq > 1 ? 'Nostro rilancio a ' : 'Proposta a ') + p.recipient.name
            }}</strong>
            <p-tag [value]="statusLabels[p.status]" [severity]="$any(statusSeverity[p.status])" />
            @if (p.seq > 1) {
              <small class="muted">· passo {{ p.seq }} della trattativa</small>
            }
          </div>
          <div class="actions">
            @if (p.document || p.status === 'BOZZA') {
              <p-button
                [label]="p.document ? 'PDF' : 'Anteprima'"
                icon="pi pi-file-pdf"
                size="small"
                severity="secondary"
                [text]="true"
                (onClick)="openPdf(p)"
              />
            }
            @if (p.pec) {
              <p-button
                label="PEC"
                icon="pi pi-envelope"
                size="small"
                severity="secondary"
                [text]="true"
                [routerLink]="['/pec']"
                [queryParams]="{ vista: 'inviate', apri: p.pec.id }"
              />
            }
            @if (canWrite && !closed()) {
              @switch (p.status) {
                @case ('BOZZA') {
                  <p-button
                    icon="pi pi-pencil"
                    size="small"
                    severity="secondary"
                    [text]="true"
                    pTooltip="Modifica"
                    ariaLabel="Modifica"
                    (onClick)="edit(p)"
                  />
                  <p-button
                    icon="pi pi-times"
                    size="small"
                    severity="danger"
                    [text]="true"
                    pTooltip="Ritira la bozza"
                    ariaLabel="Ritira"
                    (onClick)="ask(p, 'withdraw')"
                  />
                  <p-button
                    label="Invia"
                    icon="pi pi-send"
                    size="small"
                    (onClick)="ask(p, 'send')"
                  />
                }
                @case ('INVIATA') {
                  <p-button
                    icon="pi pi-times"
                    size="small"
                    severity="danger"
                    [text]="true"
                    pTooltip="Ritira la proposta"
                    ariaLabel="Ritira"
                    (onClick)="ask(p, 'withdraw')"
                  />
                  <p-button
                    label="Registra la risposta"
                    icon="pi pi-reply"
                    size="small"
                    (onClick)="ask(p, 'outcome')"
                  />
                }
                @case ('RICEVUTA') {
                  <p-button
                    label="Rilancia"
                    icon="pi pi-arrow-right-arrow-left"
                    size="small"
                    severity="secondary"
                    [outlined]="true"
                    (onClick)="counter(p)"
                  />
                  <p-button
                    label="Rispondi"
                    icon="pi pi-reply"
                    size="small"
                    (onClick)="ask(p, 'outcome')"
                  />
                }
                @case ('RIFIUTATA') {
                  @if (isLatest(p)) {
                    <p-button
                      label="Nuova proposta"
                      icon="pi pi-arrow-right-arrow-left"
                      size="small"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="counter(p)"
                    />
                  }
                }
                @case ('SCADUTA') {
                  @if (isLatest(p)) {
                    <p-button
                      label="Nuova proposta"
                      icon="pi pi-arrow-right-arrow-left"
                      size="small"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="counter(p)"
                    />
                  }
                }
              }
            }
          </div>
        </div>
        <div class="figures">
          <div><span class="muted">Tipo</span>{{ kindLabels[p.kind] }}</div>
          <div><span class="muted">Debito</span>{{ p.totalDebt | eur }}</div>
          <div>
            <span class="muted">{{ p.fromCreditor ? 'Richiesta' : 'Offerta' }}</span
            ><strong>{{ p.amount | eur }}</strong>
          </div>
          <div>
            <span class="muted">Stralcio</span><strong>{{ pct(p.writeOffPercent) }}</strong>
          </div>
          @if (p.installments) {
            <div>
              <span class="muted">Pagamento</span
              >{{
                p.installments === 1
                  ? 'Unica soluzione'
                  : p.installments + ' rate da ' + (p.installmentAmount | eur)
              }}
            </div>
          }
          @if (p.validUntil) {
            <div>
              <span class="muted">Valida fino al</span>{{ p.validUntil | date: 'dd/MM/yyyy' }}
            </div>
          }
          @if (p.sentAt) {
            <div>
              <span class="muted">{{ p.fromCreditor ? 'Ricevuta il' : 'Inviata il' }}</span
              >{{ p.sentAt | date: 'dd/MM/yyyy' }}
            </div>
          }
          @if (p.agreedAmount) {
            <div>
              <span class="muted">Accordo</span
              ><strong class="ok">{{ p.agreedAmount | eur }}</strong>
            </div>
          }
        </div>
        <div class="muted small">
          Posizioni:
          @for (x of p.positions; track x.id; let last = $last) {
            <app-position-ref [position]="x" /> ({{
              x.debtAmount | eur
            }}
            @if (x.finalAmount) {
              → <strong>{{ x.finalAmount | eur }}</strong>
            }
            ){{ last ? '' : ', ' }}
          }
        </div>
        @if (p.conditions) {
          <div class="small pre">{{ p.conditions }}</div>
        }
        @if (p.outcomeNotes) {
          <div class="small pre note"><span class="muted">Note:</span> {{ p.outcomeNotes }}</div>
        }
      </div>
    }

    <app-proposal-dialog
      [(visible)]="editOpen"
      [legalCaseId]="legalCaseId()"
      [positions]="positions()"
      [proposal]="editing()"
      (saved)="changed()"
    />

    <p-dialog
      [header]="actionTitle()"
      [visible]="!!action()"
      (visibleChange)="!$event && action.set(null)"
      [modal]="true"
      [style]="{ width: action() === 'outcome' ? '42rem' : '34rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      @if (target(); as p) {
        @switch (action()) {
          @case ('send') {
            <p class="mt-0">
              {{ p.seq > 1 ? 'Controproposta' : 'Proposta' }} <strong>{{ p.code }}</strong>:
              {{ p.amount | eur }} su un debito di {{ p.totalDebt | eur }}. Il PDF si genera dal
              modello e resta nei documenti del cliente.
            </p>
            <div class="choice">
              <label class="radio"
                ><p-radiobutton
                  name="via"
                  [value]="true"
                  [(ngModel)]="byPec"
                  [disabled]="!p.recipient.pec"
                />
                Via PEC a
                <strong>{{ p.recipient.pec ?? 'nessun indirizzo in anagrafica' }}</strong></label
              >
              <label class="radio"
                ><p-radiobutton name="via" [value]="false" [(ngModel)]="byPec" /> Già inviata per
                altra via (raccomandata, portale del creditore): la registro soltanto</label
              >
            </div>
            <p class="muted small">Le posizioni al legale passano «In trattativa».</p>
          }
          @case ('outcome') {
            <p class="mt-0">
              {{
                p.fromCreditor
                  ? 'Risposta alla controproposta di ' + p.recipient.name
                  : 'Risposta di ' + p.recipient.name + ' alla proposta ' + p.code
              }}
            </p>
            <div class="choice">
              @for (o of outcomeOptions(); track o.value) {
                <label class="radio"
                  ><p-radiobutton name="outcome" [value]="o.value" [(ngModel)]="outcome" />
                  {{ o.label }}</label
                >
              }
            </div>
            @if (outcome === 'ACCETTATA') {
              <div class="form-grid">
                <div class="field span-6">
                  <label for="po-agreed">Importo accordato</label>
                  <p-inputnumber
                    inputId="po-agreed"
                    [(ngModel)]="agreed"
                    mode="currency"
                    currency="EUR"
                    locale="it-IT"
                    [min]="0"
                    [fluid]="true"
                  />
                </div>
              </div>
              <p class="muted small">
                Le posizioni passano «Accordo» con l'importo ripartito in proporzione al debito; poi
                si chiudono con il loro esito.
              </p>
            }
            @if (outcome === 'CONTROPROPOSTA') {
              <div class="form-grid">
                <div class="field span-6">
                  <label for="pc-kind">Tipo</label>
                  <p-select
                    inputId="pc-kind"
                    [options]="kinds"
                    optionLabel="label"
                    optionValue="value"
                    [(ngModel)]="counterKind"
                    [fluid]="true"
                    appendTo="body"
                  />
                </div>
                <div class="field span-6">
                  <label for="pc-amount">Importo richiesto dal creditore *</label>
                  <p-inputnumber
                    inputId="pc-amount"
                    [(ngModel)]="counterAmount"
                    mode="currency"
                    currency="EUR"
                    locale="it-IT"
                    [min]="0"
                    [fluid]="true"
                  />
                </div>
                <div class="field span-6">
                  <label for="pc-inst">Numero di rate</label>
                  <p-inputnumber
                    inputId="pc-inst"
                    [(ngModel)]="counterInstallments"
                    [min]="1"
                    [max]="600"
                    [fluid]="true"
                    placeholder="Unica soluzione"
                  />
                </div>
                <div class="field span-6">
                  <label for="pc-valid">Valida fino al</label>
                  <p-datepicker
                    inputId="pc-valid"
                    [(ngModel)]="counterValid"
                    dateFormat="dd/mm/yy"
                    [showIcon]="true"
                    [showClear]="true"
                    [fluid]="true"
                    appendTo="body"
                  />
                </div>
              </div>
            }
            <div class="field">
              <label for="po-notes">Note</label>
              <textarea
                pTextarea
                id="po-notes"
                rows="3"
                [(ngModel)]="notes"
                [fluid]="true"
                placeholder="Es. risposta via PEC del 10/12, referente…"
              ></textarea>
            </div>
          }
          @case ('withdraw') {
            <p class="mt-0">
              La {{ p.status === 'BOZZA' ? 'bozza' : 'proposta' }}
              <strong>{{ p.code }}</strong> viene ritirata e resta nello storico.
            </p>
            <div class="field">
              <label for="pw-reason">Motivo *</label>
              <textarea
                pTextarea
                id="pw-reason"
                rows="3"
                [(ngModel)]="notes"
                [fluid]="true"
              ></textarea>
            </div>
          }
        }
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="action.set(null)" />
        <p-button
          [label]="actionLabel()"
          [icon]="action() === 'send' ? 'pi pi-send' : 'pi pi-check'"
          [severity]="action() === 'withdraw' ? 'danger' : undefined"
          [disabled]="!actionValid()"
          [loading]="busy()"
          (onClick)="submit()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .panel-head h4 {
      margin: 0;
    }
    .empty {
      margin: 0;
    }
    .card {
      border: 1px solid var(--p-surface-200);
      border-radius: 10px;
      padding: 0.75rem 1rem;
      margin-bottom: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .card.creditor {
      border-left: 4px solid var(--p-orange-400);
    }
    .card.done {
      border-left: 4px solid var(--p-green-500);
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .title {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      flex-wrap: wrap;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      flex-wrap: wrap;
    }
    .figures {
      display: flex;
      gap: 1.75rem;
      flex-wrap: wrap;
    }
    .figures div {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
    }
    .figures .muted {
      font-size: 0.8rem;
    }
    .ok {
      color: var(--p-green-700);
    }
    .small {
      font-size: 0.875rem;
    }
    .pre {
      white-space: pre-line;
    }
    .note {
      border-left: 3px solid var(--p-surface-300);
      padding-left: 0.5rem;
    }
    .choice {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      margin: 0.5rem 0 1rem;
    }
    .radio {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 400;
      cursor: pointer;
    }
    .mt-0 {
      margin-top: 0;
    }
  `,
})
export class ProposalsPanel {
  private readonly api = inject(ProposalsApi);
  private readonly messages = inject(MessageService);
  protected readonly canWrite = inject(AuthService).can('proposals.write');

  readonly legalCaseId = input.required<string>();
  readonly positions = input.required<PositionListItem[]>();
  readonly closed = input(false);
  /** Dopo ogni cambiamento: gli stati delle posizioni possono essere cambiati. */
  readonly updated = output<void>();

  protected readonly statusLabels = PROPOSAL_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = PROPOSAL_STATUS_SEVERITY as Record<string, string>;
  protected readonly kindLabels = PROPOSAL_KIND_LABELS as Record<string, string>;
  protected readonly kinds = toOptions(PROPOSAL_KIND_LABELS);
  protected readonly items = signal<ProposalItem[]>([]);
  protected readonly editing = signal<ProposalItem | null>(null);
  protected readonly action = signal<Action | null>(null);
  protected readonly target = signal<ProposalItem | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected editOpen = false;
  protected byPec = true;
  protected outcome: ProposalOutcomeKind | null = null;
  protected agreed: number | null = null;
  protected notes = '';
  protected counterKind: ProposalKind = 'SALDO_STRALCIO';
  protected counterAmount: number | null = null;
  protected counterInstallments: number | null = null;
  protected counterValid: Date | null = null;

  protected readonly hasNegotiable = computed(() =>
    this.positions().some((p) => NEGOTIABLE.includes(p.status)),
  );
  protected readonly outcomeOptions = computed(() => {
    const p = this.target();
    if (p?.fromCreditor) {
      return [
        { value: 'ACCETTATA', label: 'Accettiamo la controproposta' },
        { value: 'RIFIUTATA', label: 'La rifiutiamo (per rilanciare usa «Rilancia»)' },
      ];
    }
    return [
      { value: 'ACCETTATA', label: 'Accettata' },
      { value: 'CONTROPROPOSTA', label: 'Il creditore fa una controproposta' },
      { value: 'RIFIUTATA', label: 'Rifiutata' },
      { value: 'SCADUTA', label: 'Scaduta senza risposta' },
    ];
  });
  protected readonly actionTitle = computed(
    () =>
      ({ send: 'Invia la proposta', outcome: 'Registra la risposta', withdraw: 'Ritira' })[
        this.action() ?? 'send'
      ],
  );
  protected readonly actionLabel = computed(
    () => ({ send: 'Invia', outcome: 'Registra', withdraw: 'Ritira' })[this.action() ?? 'send'],
  );

  constructor() {
    effect(() => {
      this.legalCaseId();
      untracked(() => this.reload());
    });
  }

  reload() {
    this.api
      .list({ legalCaseId: this.legalCaseId(), pageSize: 100 })
      .subscribe((p) => this.items.set(p.items));
  }

  protected isLatest(p: ProposalItem) {
    return !this.items().some((x) => x.parentId === p.id && x.status !== 'RITIRATA');
  }

  protected pct(v: string) {
    return `${Number(v).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }

  protected openPdf(p: ProposalItem) {
    window.open(this.api.pdfUrl(p.id), '_blank', 'noopener');
  }

  protected edit(p: ProposalItem | null) {
    this.editing.set(p);
    this.editOpen = true;
  }

  protected changed() {
    this.reload();
    this.updated.emit();
  }

  protected ask(p: ProposalItem, action: Action) {
    this.target.set(p);
    this.error.set(null);
    this.byPec = !!p.recipient.pec;
    this.outcome = null;
    this.agreed = Number(p.amount);
    this.notes = '';
    this.counterKind = p.kind;
    this.counterAmount = null;
    this.counterInstallments = null;
    this.counterValid = null;
    this.action.set(action);
  }

  protected actionValid() {
    switch (this.action()) {
      case 'send':
        return true;
      case 'withdraw':
        return !!this.notes.trim();
      case 'outcome':
        return (
          !!this.outcome &&
          (this.outcome !== 'CONTROPROPOSTA' || this.counterAmount !== null) &&
          (this.outcome !== 'ACCETTATA' || this.agreed !== null)
        );
      default:
        return false;
    }
  }

  protected counter(p: ProposalItem) {
    this.api.counter(p.id).subscribe({
      next: (draft) => {
        this.changed();
        this.edit(draft);
      },
      error: (e) =>
        this.messages.add({
          severity: 'warn',
          summary: 'Rilancio non creato',
          detail: apiErrorMessage(e),
        }),
    });
  }

  protected submit() {
    const p = this.target()!;
    const notes = this.notes.trim() || null;
    const money = (n: number | null) => (n === null ? null : fromCents(toCents(n)));
    const req =
      this.action() === 'send'
        ? this.api.send(p.id, this.byPec)
        : this.action() === 'withdraw'
          ? this.api.withdraw(p.id, this.notes.trim())
          : this.api.outcome(p.id, {
              outcome: this.outcome!,
              notes,
              agreedAmount: this.outcome === 'ACCETTATA' ? money(this.agreed) : undefined,
              counter:
                this.outcome === 'CONTROPROPOSTA'
                  ? {
                      kind: this.counterKind,
                      amount: money(this.counterAmount)!,
                      installments: this.counterInstallments,
                      validUntil: toIsoDate(this.counterValid),
                    }
                  : undefined,
            });
    const done = {
      send: 'Proposta inviata',
      withdraw: 'Proposta ritirata',
      outcome: 'Risposta registrata',
    }[this.action()!];
    this.busy.set(true);
    this.error.set(null);
    req.subscribe({
      next: () => {
        this.busy.set(false);
        this.action.set(null);
        this.messages.add({ severity: 'success', summary: done, detail: p.code });
        this.changed();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
