import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import type { Observable } from 'rxjs';
import { ClientsApi } from '../../core/api/clients.api';
import {
  CLOSURE_OUTCOME_LABELS,
  DEPARTMENT_LABELS,
  GUARANTEE_TYPE_LABELS,
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
  PRODUCT_TYPE_LABELS,
  toOptions,
} from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { ClientListItem, ClosureOutcome, GuaranteeType, Lender, PositionDetail } from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { WorkLogsPanel } from '../../shared/work-logs-panel';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { AgendaTaskDialog } from '../../shared/agenda-task-dialog';
import { PositionDialog } from '../contracts/position-dialog';
import { AccelerationDialog } from './acceleration-dialog';

type DialogKind = 'close' | 'reopen' | 'guarantor' | 'agency' | 'endAgency';
const OUTCOMES_WITH_AMOUNT: ClosureOutcome[] = ['SALDATA', 'STRALCIATA', 'RISTRUTTURATA'];

@Component({
  selector: 'app-position-detail',
  imports: [AgendaTaskDialog, 
    DatePipe, FormsModule, RouterLink, AutoComplete, Button, DatePicker, Dialog, InputNumber, InputText, Message, Select,
    TableModule, Tag, Textarea, PageHeader, DashPipe, EurPipe, PositionDialog, WorkLogsPanel, AccelerationDialog,
  ],
  templateUrl: './position-detail.page.html',
  styles: `
    .legal-link { display: inline-flex; align-items: center; gap: 0.35rem; }
    .badges { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }
    .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 1rem; }
    .section-head { display: flex; justify-content: space-between; align-items: center; }
    .section-head h4 { margin: 0; }
  `,
})
export class PositionDetailPage {
  readonly id = input.required<string>();
  protected agendaOpen = false;
  protected readonly canAgenda = inject(AuthService).can('agenda.write');

  protected readonly auth = inject(AuthService);
  private readonly api = inject(PositionsApi);
  private readonly clientsApi = inject(ClientsApi);
  private readonly lendersApi = inject(LendersApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  protected readonly position = signal<PositionDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly editDialog = signal(false);

  protected readonly L = {
    status: POSITION_STATUS_LABELS as Record<string, string>,
    statusSev: POSITION_STATUS_SEVERITY as Record<string, string>,
    product: PRODUCT_TYPE_LABELS as Record<string, string>,
    outcome: CLOSURE_OUTCOME_LABELS as Record<string, string>,
    guarantee: GUARANTEE_TYPE_LABELS as Record<string, string>,
    dept: DEPARTMENT_LABELS as Record<string, string>,
  };
  protected readonly outcomeOptions = toOptions(CLOSURE_OUTCOME_LABELS);
  protected readonly guaranteeOptions = toOptions(GUARANTEE_TYPE_LABELS);

  /** Si lavora solo su contratti firmati e attivi; prima della firma la posizione si modifica dal contratto. */
  protected readonly writable = computed(() => {
    const p = this.position();
    return !!p && this.auth.can('positions.write') && p.contract.status === 'ATTIVO';
  });
  /** Decadenza: solo su posizioni in lavorazione di contratti attivi, con il permesso dedicato. */
  protected readonly canAccelerate = computed(() => {
    const p = this.position();
    return !!p && this.auth.can('positions.acceleration') && p.status === 'IN_LAVORAZIONE' && p.contract.status === 'ATTIVO';
  });
  protected readonly accelerationDialog = signal(false);

  protected accelerated(p: PositionDetail) {
    this.position.set(p);
    this.messages.add({ severity: 'success', summary: 'Decadenza registrata', detail: `Posizione ${p.code} passata al reparto legale` });
  }

  protected readonly currentAgency = computed(() => this.position()?.collectionAgencies.find((a) => !a.toDate) ?? null);

  // Dialogo azioni
  protected readonly dialog = signal<DialogKind | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly today = new Date();
  protected form = this.emptyForm();
  protected readonly clientSuggestions = signal<ClientListItem[]>([]);
  protected readonly agencies = signal<Lender[]>([]);

  constructor() {
    effect(() => this.load(this.id()));
  }

  private emptyForm() {
    return {
      outcome: null as ClosureOutcome | null,
      finalAmount: null as number | null,
      notes: '',
      guarantor: null as ClientListItem | string | null,
      guaranteeType: 'FIDEIUSSIONE' as GuaranteeType,
      agencyId: null as string | null,
      date: new Date() as Date | null,
      externalReference: '',
    };
  }

  private load(id: string) {
    this.notFound.set(false);
    this.api.get(id).subscribe({ next: (p) => this.position.set(p), error: () => this.notFound.set(true) });
  }

  protected needsAmount() {
    return !!this.form.outcome && OUTCOMES_WITH_AMOUNT.includes(this.form.outcome);
  }

  protected open(kind: DialogKind) {
    this.form = this.emptyForm();
    this.error.set(null);
    // Dopo un accordo l'importo finale è quello accordato con il creditore.
    const p = this.position();
    if (kind === 'close' && p?.status === 'ACCORDO' && p.finalAmount) {
      this.form.finalAmount = Number(p.finalAmount);
      this.form.outcome = 'STRALCIATA';
    }
    if (kind === 'agency' && this.agencies().length === 0) {
      this.lendersApi.list({ kind: 'RECUPERO_CREDITI', pageSize: 100 }).subscribe((p) => this.agencies.set(p.items));
    }
    this.dialog.set(kind);
  }

  protected title() {
    switch (this.dialog()) {
      case 'close': return 'Chiudi posizione';
      case 'reopen': return 'Riapri posizione';
      case 'guarantor': return 'Aggiungi garante';
      case 'agency': return 'Affida a società di recupero';
      case 'endAgency': return 'Termina affidamento';
      default: return '';
    }
  }

  protected searchClients(e: AutoCompleteCompleteEvent) {
    const debtor = this.position()?.client.id;
    this.clientsApi.list({ q: e.query, pageSize: 10 }).subscribe((p) => this.clientSuggestions.set(p.items.filter((c) => c.id !== debtor)));
  }

  protected submit() {
    const p = this.position();
    const f = this.form;
    if (!p) return;
    let req: Observable<PositionDetail> | null = null;
    switch (this.dialog()) {
      case 'close':
        if (!f.outcome || (this.needsAmount() && f.finalAmount === null)) return this.error.set("Indica l'esito e, se serve, l'importo finale.");
        req = this.api.close(p.id, {
          outcome: f.outcome,
          finalAmount: f.finalAmount === null ? null : fromCents(toCents(f.finalAmount)),
          notes: f.notes.trim() || null,
        });
        break;
      case 'reopen':
        if (!f.notes.trim()) return this.error.set('Indica il motivo della riapertura.');
        req = this.api.reopen(p.id, f.notes.trim());
        break;
      case 'guarantor':
        if (!f.guarantor || typeof f.guarantor === 'string') return this.error.set("Scegli il garante dall'anagrafica clienti.");
        req = this.api.addGuarantor(p.id, { guarantorClientId: f.guarantor.id, guaranteeType: f.guaranteeType, notes: f.notes.trim() || null });
        break;
      case 'agency': {
        const fromDate = toIsoDate(f.date);
        if (!f.agencyId || !fromDate) return this.error.set('Scegli la società e la data di affidamento.');
        req = this.api.assignAgency(p.id, { agencyId: f.agencyId, fromDate, externalReference: f.externalReference.trim() || null, notes: f.notes.trim() || null });
        break;
      }
      case 'endAgency': {
        const toDate = toIsoDate(f.date);
        if (!toDate) return;
        req = this.api.endAgency(p.id, toDate);
        break;
      }
    }
    if (!req) return;
    this.busy.set(true);
    req.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.position.set(updated);
        this.dialog.set(null);
        this.messages.add({ severity: 'success', summary: 'Posizione aggiornata' });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected removeGuarantor(g: PositionDetail['guarantors'][number]) {
    const p = this.position();
    if (!p) return;
    this.confirm.confirm({
      header: 'Rimuovere il garante?',
      message: `${g.client.displayName} non risulterà più garante di questa posizione.`,
      acceptLabel: 'Rimuovi',
      rejectLabel: 'Annulla',
      accept: () =>
        this.api.removeGuarantor(p.id, g.id).subscribe({
          next: (updated) => this.position.set(updated),
          error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
        }),
    });
  }
}
