import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputText } from 'primeng/inputtext';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { switchMap, type Observable } from 'rxjs';
import { ContractsApi } from '../../core/api/contracts.api';
import { DocumentsApi, DocumentTypesApi, openBlob, SignaturesApi } from '../../core/api/documents.api';
import { DocumentsPanel, UPLOAD_ACCEPT } from './documents-panel';
import { PaymentsPanel } from '../payments/payments-panel';
import { EmailsPanel } from './emails-panel';
import { PecPanel } from './pec-panel';
import { ClosurePanel } from './closure-panel';
import {
  AMENDMENT_STATUS_LABELS,
  CONTRACT_PHASE_LABELS,
  CONTRACT_PHASE_SEVERITY,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_SEVERITY,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_SEVERITY,
  PLAN_MODE_LABELS,
  PLAN_REASON_LABELS,
  PLAN_STATUS_LABELS,
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
  PRODUCT_TYPE_LABELS,
  SUSPENSION_REASON_LABELS,
  toOptions,
} from '../../core/api/labels';
import type {
  AmendmentItem,
  ContractDetail,
  PaymentPlan,
  PlanPreview,
  PlanSummary,
  PositionListItem,
  SignatureLink,
  SuspensionReason,
} from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { WorkLogsPanel } from '../../shared/work-logs-panel';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate } from '../../shared/dates';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { PlanTable, type PlanRow } from '../../shared/plan-table';
import { AmendmentDialog } from './amendment-dialog';
import { PositionDialog } from './position-dialog';
import { SignaturePanel } from './signature-panel';
import { PositionRef } from '../../shared/position-ref';

type PromptKind = 'sign' | 'cancel' | 'withdraw' | 'suspend' | 'resume';
interface Prompt {
  kind: PromptKind;
  title: string;
  /** Integrazione, se l'azione riguarda un'integrazione. */
  amendment: AmendmentItem | null;
}

@Component({
  selector: 'app-contract-detail',
  imports: [
    PositionRef, DatePipe, FormsModule, RouterLink, Button, DatePicker, Dialog, Message, TableModule, Tabs, TabList, Tab, TabPanels,
    TabPanel, Tag, Textarea, InputText, Select, PageHeader, PlanTable, EurPipe, DashPipe, PositionDialog, AmendmentDialog, SignaturePanel,
    DocumentsPanel,
    ClosurePanel,
    EmailsPanel,
    PecPanel,
    PaymentsPanel,
    WorkLogsPanel,
  ],
  templateUrl: './contract-detail.page.html',
  styles: `
    .badges { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }
    .versions { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .amendment { border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 1rem; margin-bottom: 1rem; }
    .amendment header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .num { text-align: right; }
    ul { margin: 0.5rem 0 0; padding-left: 1.1rem; }
    .link-box { display: flex; gap: 0.5rem; align-items: center; }
    .link-box input { flex: 1; font-family: var(--font-mono, monospace); font-size: 0.8rem; }
  `,
})
export class ContractDetailPage {
  readonly id = input.required<string>();
  /** Scheda da aprire (es. `?tab=documenti` dalla Scrivania). */
  readonly initialTab = input<string | undefined>(undefined, { alias: 'tab' });

  protected readonly auth = inject(AuthService);
  private readonly api = inject(ContractsApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly signatures = inject(SignaturesApi);

  protected readonly contract = signal<ContractDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly positions = signal<PositionListItem[]>([]);
  protected readonly versions = signal<PlanSummary[]>([]);
  protected readonly plan = signal<PaymentPlan | null>(null);
  protected readonly amendmentPreview = signal<{ amendmentId: string; preview: PlanPreview | null } | null>(null);

  protected readonly L = {
    phase: CONTRACT_PHASE_LABELS as Record<string, string>,
    phaseSev: CONTRACT_PHASE_SEVERITY as Record<string, string>,
    status: CONTRACT_STATUS_LABELS as Record<string, string>,
    statusSev: CONTRACT_STATUS_SEVERITY as Record<string, string>,
    pay: PAYMENT_STATUS_LABELS as Record<string, string>,
    paySev: PAYMENT_STATUS_SEVERITY as Record<string, string>,
    mode: PLAN_MODE_LABELS as Record<string, string>,
    planStatus: PLAN_STATUS_LABELS as Record<string, string>,
    planReason: PLAN_REASON_LABELS as Record<string, string>,
    amendment: AMENDMENT_STATUS_LABELS as Record<string, string>,
    pos: POSITION_STATUS_LABELS as Record<string, string>,
    posSev: POSITION_STATUS_SEVERITY as Record<string, string>,
    product: PRODUCT_TYPE_LABELS as Record<string, string>,
    suspension: SUSPENSION_REASON_LABELS as Record<string, string>,
  };

  protected readonly openAmendment = computed(() =>
    this.contract()?.amendments.find((a) => a.status === 'BOZZA' || a.status === 'IN_FIRMA') ?? null,
  );
  protected readonly amendmentSeq = computed(() => new Map(this.contract()?.amendments.map((a) => [a.id, a]) ?? []));
  protected readonly planRows = computed<PlanRow[]>(() =>
    (this.plan()?.installments ?? []).map((i) => ({
      seq: i.seq,
      dueDate: i.dueDate,
      amount: i.amount,
      paidAmount: i.paidAmount,
      status: i.status,
      allocations: i.allocations.map((a) => ({ label: a.description, amount: a.amount })),
    })),
  );
  protected readonly previewRows = computed<PlanRow[]>(() => {
    const p = this.amendmentPreview()?.preview;
    const c = this.contract();
    if (!p || !c) return [];
    const labels = new Map([...c.services, ...c.amendments.flatMap((a) => a.services)].map((s) => [s.id, s.description]));
    return p.installments.map((i) => ({
      seq: i.seq,
      dueDate: i.dueDate,
      amount: i.amount,
      allocations: i.allocations.map((a) => ({ label: labels.get(a.serviceKey) ?? '', amount: a.amount })),
    }));
  });

  // Dialoghi
  protected readonly positionDialog = signal(false);
  protected readonly positionAmendmentId = signal<string | null>(null);
  protected readonly amendmentDialog = signal(false);
  protected readonly editingAmendment = signal<AmendmentItem | null>(null);
  protected readonly prompt = signal<Prompt | null>(null);
  protected promptDate: Date | null = new Date();
  protected promptReason = '';
  protected suspendReason: SuspensionReason = 'RICHIESTA_CLIENTE';
  protected readonly suspendOptions = toOptions(SUSPENSION_REASON_LABELS);
  protected readonly promptError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly today = new Date();

  // Firma OTP
  /** Link appena creato o rinnovato: mostrato una sola volta (sul DB c'è solo l'hash del token). */
  protected readonly signatureLink = signal<SignatureLink | null>(null);
  protected readonly signaturesVersion = signal(0);
  protected readonly tab = signal('riepilogo');
  protected readonly canReadPec = inject(AuthService).can('pec.read');
  private readonly documents = inject(DocumentsApi);
  private readonly documentTypes = inject(DocumentTypesApi);
  protected readonly uploadAccept = UPLOAD_ACCEPT;
  protected withdrawFile: File | null = null;

  /** Giorni che restano per il recesso (0 = ultimo giorno), null se non applicabile. */
  protected readonly withdrawalDaysLeft = computed(() => {
    const c = this.contract();
    if (!c?.withdrawalDeadline || !c.can.withdraw) return null;
    const deadline = fromIsoDate(c.withdrawalDeadline)!;
    const today = new Date(this.today.getFullYear(), this.today.getMonth(), this.today.getDate());
    return Math.round((deadline.getTime() - today.getTime()) / 86_400_000);
  });
  protected readonly signedDate = computed(() => fromIsoDate(this.contract()?.signedAt?.slice(0, 10)));

  constructor() {
    effect(() => {
      const t = this.initialTab();
      if (t) this.tab.set(t);
    });
    effect(() => this.load(this.id()));
  }

  protected load(id: string) {
    this.notFound.set(false);
    this.api.get(id).subscribe({
      next: (c) => this.contract.set(c),
      error: () => this.notFound.set(true),
    });
    this.positionsApi.list({ contractId: id, pageSize: 100 }).subscribe((p) => this.positions.set(p.items));
    if (this.auth.can('payments.read')) {
      this.api.currentPlan(id).subscribe((p) => this.plan.set(p));
      this.api.planVersions(id).subscribe((v) => this.versions.set(v));
    }
  }

  protected showVersion(v: PlanSummary) {
    this.api.plan(v.id).subscribe((p) => this.plan.set(p));
  }

  protected refresh(c?: ContractDetail) {
    if (c) this.contract.set(c);
    this.amendmentPreview.set(null);
    this.load(this.id());
  }

  // Posizioni
  protected addPosition(amendmentId: string | null) {
    this.positionAmendmentId.set(amendmentId);
    this.positionDialog.set(true);
  }

  protected openPosition(p: PositionListItem) {
    void this.router.navigate(['/posizioni', p.id]);
  }

  // Integrazioni
  protected newAmendment() {
    this.editingAmendment.set(null);
    this.amendmentDialog.set(true);
  }

  protected editAmendment(a: AmendmentItem) {
    this.editingAmendment.set(a);
    this.amendmentDialog.set(true);
  }

  protected previewAmendment(a: AmendmentItem) {
    this.api.amendmentPlanPreview(a.id).subscribe({
      next: (preview) => this.amendmentPreview.set({ amendmentId: a.id, preview }),
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Anteprima non disponibile', detail: apiErrorMessage(e) }),
    });
  }

  // Firma / annullamento (contratto o integrazione)
  protected openPrompt(kind: PromptKind, amendment: AmendmentItem | null = null) {
    const what = amendment ? `l'integrazione n. ${amendment.seq}` : 'il contratto';
    this.promptDate = new Date();
    this.promptReason = '';
    this.promptError.set(null);
    this.withdrawFile = null;
    const titles: Record<PromptKind, string> = {
      sign: `Registra la firma su carta per ${what}`,
      cancel: `Annulla ${what}`,
      withdraw: 'Registra il recesso del cliente',
      suspend: 'Sospendi la lavorazione del contratto',
      resume: 'Riprendi la lavorazione del contratto',
    };
    this.suspendReason = 'RICHIESTA_CLIENTE';
    this.prompt.set({ kind, amendment, title: titles[kind] });
  }

  protected confirmPrompt() {
    const p = this.prompt();
    const c = this.contract();
    if (!p || !c) return;
    let req: Observable<ContractDetail>;
    if (p.kind === 'sign') {
      const date = toIsoDate(this.promptDate);
      if (!date) return;
      req = p.amendment ? this.api.signAmendment(p.amendment.id, date) : this.api.signManually(c.id, date);
    } else if (p.kind === 'withdraw') {
      const date = toIsoDate(this.promptDate);
      if (!date) return;
      const body = { notifiedOn: date, notes: this.promptReason.trim() || null };
      const file = this.withdrawFile;
      // Prima si archivia la comunicazione del cliente, poi si registra il recesso che la cita.
      req = file
        ? this.documentTypes.types().pipe(
            switchMap((types) => this.documents.upload(c.id, file, { typeId: types.find((t) => t.code === 'RECESSO')?.id })),
            switchMap((doc) => this.api.withdraw(c.id, { ...body, documentId: doc.id })),
          )
        : this.api.withdraw(c.id, body);
    } else if (p.kind === 'suspend') {
      req = this.api.suspend(c.id, { reason: this.suspendReason, notes: this.promptReason.trim() || null });
    } else if (p.kind === 'resume') {
      req = this.api.resume(c.id, this.promptReason.trim() || null);
    } else {
      if (!this.promptReason.trim()) return;
      req = p.amendment ? this.api.cancelAmendment(p.amendment.id, this.promptReason.trim()) : this.api.cancel(c.id, this.promptReason.trim());
    }
    this.busy.set(true);
    req.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.prompt.set(null);
        const done: Record<PromptKind, string> = {
          sign: 'Firma registrata',
          cancel: 'Annullamento registrato',
          withdraw: 'Recesso registrato',
          suspend: 'Contratto sospeso',
          resume: 'Lavorazione ripresa',
        };
        this.messages.add({ severity: 'success', summary: done[p.kind] });
        this.refresh(updated);
      },
      error: (e) => {
        this.busy.set(false);
        this.promptError.set(apiErrorMessage(e));
      },
    });
  }

  protected confirmLabel() {
    const labels: Record<PromptKind, string> = {
      sign: 'Registra firma',
      withdraw: 'Conferma recesso',
      cancel: 'Conferma annullamento',
      suspend: 'Sospendi',
      resume: 'Riprendi',
    };
    return labels[this.prompt()?.kind ?? 'cancel'];
  }

  protected closePrompt() {
    this.prompt.set(null);
  }

  // Firma con OTP (contratto o integrazione)
  protected sendForSignature(amendment: AmendmentItem | null = null) {
    const c = this.contract();
    if (!c) return;
    this.busy.set(true);
    const req = amendment ? this.signatures.requestForAmendment(amendment.id) : this.signatures.requestForContract(c.id);
    req.subscribe({
      next: (link) => {
        this.busy.set(false);
        this.showLink(link);
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Invio in firma non riuscito', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected showLink(link: SignatureLink) {
    this.signatureLink.set(link);
    this.signaturesVersion.update((v) => v + 1);
  }

  protected async copyLink() {
    const link = this.signatureLink()?.link;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      this.messages.add({ severity: 'success', summary: 'Link copiato' });
    } catch {
      this.messages.add({ severity: 'warn', summary: 'Copia non riuscita', detail: 'Seleziona il link e copialo a mano' });
    }
  }

  protected previewDocument(amendment: AmendmentItem | null = null) {
    const c = this.contract();
    if (!c) return;
    const req = amendment ? this.signatures.previewAmendment(amendment.id) : this.signatures.previewContract(c.id);
    req.subscribe({
      next: (pdf) => openBlob(pdf),
      error: () => this.messages.add({ severity: 'warn', summary: 'Anteprima non disponibile', detail: 'Controlla che esista un modello attivo' }),
    });
  }
}
