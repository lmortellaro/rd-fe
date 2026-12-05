import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';

import { AdminApi } from '../../core/api/admin.api';
import { ClientsApi } from '../../core/api/clients.api';
import { CatalogApi, ContractsApi } from '../../core/api/contracts.api';
import { PLAN_MODE_LABELS } from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { CatalogItem, ClientListItem, ContractDetail, Lender, PlanPreview, UserOption } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { firstOfNextMonth, fromIsoDate, toIsoDate } from '../../shared/dates';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { PlanEditor, type PlanParams } from './plan-editor';
import { isPositionValid, PositionsEditor, toPositionPayload, type PositionRow } from './positions-editor';
import { isRowValid, newServiceRow, ServicesEditor, toServicePayload, type ServiceRow } from './services-editor';

type StepId = 'cliente' | 'servizi' | 'piano' | 'posizioni' | 'riepilogo';
const CREDITOR_KINDS = ['FINANZIARIA', 'BANCA', 'RECUPERO_CREDITI', 'ALTRO'];

/**
 * Nuovo contratto (cliente → servizi → piano rate con anteprima → posizioni → riepilogo) e
 * modifica di un contratto in bozza (servizi e piano).
 */
@Component({
  selector: 'app-contract-wizard',
  imports: [
    FormsModule, RouterLink, DatePipe, AutoComplete, Button, Message, Select, Textarea, PageHeader,
    ServicesEditor, PlanEditor, PositionsEditor, EurPipe,
  ],
  templateUrl: './contract-wizard.page.html',
  styles: `
    .steps { display: flex; gap: 0.25rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .step { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.9rem; border-radius: 999px; border: 1px solid var(--p-surface-200); background: var(--p-surface-0); cursor: pointer; font-size: 0.9rem; }
    .step .n { width: 1.5rem; height: 1.5rem; border-radius: 50%; display: grid; place-items: center; background: var(--p-surface-100); font-size: 0.8rem; }
    .step.active { border-color: var(--p-primary-color); color: var(--p-primary-color); font-weight: 600; }
    .step.active .n, .step.done .n { background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
    .nav { display: flex; justify-content: space-between; margin-top: 1.25rem; }
    .summary-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
    .summary-grid .panel { padding: 1rem; }
    .summary-grid h4 { margin: 0 0 0.5rem; }
    ul { margin: 0; padding-left: 1.1rem; }
  `,
})
export class ContractWizardPage implements OnInit {
  /** Presente in modifica (`/contratti/:id/modifica`). */
  readonly id = input<string>();

  protected readonly auth = inject(AuthService);
  private readonly contractsApi = inject(ContractsApi);
  private readonly catalogApi = inject(CatalogApi);
  private readonly clientsApi = inject(ClientsApi);
  private readonly lendersApi = inject(LendersApi);
  private readonly adminApi = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(MessageService);

  protected readonly editing = computed(() => !!this.id());
  protected readonly steps = computed<{ id: StepId; label: string }[]>(() =>
    this.editing()
      ? [
          { id: 'servizi', label: 'Servizi' },
          { id: 'piano', label: 'Piano rate' },
          { id: 'riepilogo', label: 'Riepilogo' },
        ]
      : [
          { id: 'cliente', label: 'Cliente' },
          { id: 'servizi', label: 'Servizi' },
          { id: 'piano', label: 'Piano rate' },
          { id: 'posizioni', label: 'Posizioni' },
          { id: 'riepilogo', label: 'Riepilogo' },
        ],
  );
  protected readonly stepIndex = signal(0);
  protected readonly step = computed(() => this.steps()[this.stepIndex()].id);

  // Dati
  protected readonly catalog = signal<CatalogItem[]>([]);
  protected readonly lenders = signal<Lender[]>([]);
  protected readonly consultants = signal<UserOption[]>([]);
  protected readonly contract = signal<ContractDetail | null>(null);

  protected client: ClientListItem | null = null;
  protected readonly clientSuggestions = signal<ClientListItem[]>([]);
  protected readonly selectedClient = signal<ClientListItem | null>(null);
  protected consultantId: string | null = null;
  protected notes = '';
  protected readonly services = signal<ServiceRow[]>([newServiceRow()]);
  protected readonly plan = signal<PlanParams>({ planMode: 'PER_SERVIZIO', firstDueDate: firstOfNextMonth(), durationMonths: null, customAmounts: [] });
  protected readonly positions = signal<PositionRow[]>([]);
  protected readonly preview = signal<PlanPreview | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly planModeLabels: Record<string, string> = PLAN_MODE_LABELS;

  protected readonly servicesTotal = computed(() => fromCents(this.services().reduce((s, r) => s + toCents(r.price), 0)));
  protected readonly lenderName = (id: string | null) => this.lenders().find((l) => l.id === id)?.name ?? '—';

  /** Ogni passo dice se si può proseguire (e perché no). */
  protected readonly blocker = computed<string | null>(() => {
    switch (this.step()) {
      case 'cliente':
        return this.selectedClient() ? null : 'Seleziona il cliente';
      case 'servizi':
        return this.services().length && this.services().every(isRowValid) ? null : 'Completa i servizi: descrizione, importo e mensilità';
      case 'piano':
        return this.preview() ? null : 'Il piano rate non è valido';
      case 'posizioni':
        return this.positions().every(isPositionValid) ? null : 'Completa le posizioni: creditore, numero e importo iniziale';
      default:
        return null;
    }
  });

  ngOnInit() {
    this.catalogApi.list().subscribe((c) => this.catalog.set(c));
    this.adminApi.userOptions().subscribe((u) => this.consultants.set(u));
    this.lendersApi
      .list({ pageSize: 100 })
      .subscribe((p) => this.lenders.set(p.items.filter((l) => CREDITOR_KINDS.includes(l.kind))));

    const id = this.id();
    if (id) {
      this.contractsApi.get(id).subscribe((c) => this.loadContract(c));
    } else {
      this.consultantId = this.auth.user()?.id ?? null;
      const clientId = this.route.snapshot.queryParamMap.get('clientId');
      if (clientId) {
        this.clientsApi.get(clientId).subscribe((c) => {
          this.client = c;
          this.selectedClient.set(c);
          this.stepIndex.set(1);
        });
      }
    }
  }

  private loadContract(c: ContractDetail) {
    if (!c.can.edit) {
      this.messages.add({ severity: 'warn', summary: 'Contratto non modificabile', detail: 'Usa un\'integrazione' });
      void this.router.navigate(['/contratti', c.id]);
      return;
    }
    this.contract.set(c);
    this.services.set(
      c.services.map((s) =>
        newServiceRow({
          serviceId: s.serviceId,
          description: s.description,
          price: Number(s.price),
          installments: s.installments,
          startMonth: s.startOffset + 1,
        }),
      ),
    );
    this.plan.set({
      planMode: c.planMode,
      firstDueDate: fromIsoDate(c.firstDueDate),
      durationMonths: c.planDurationMonths,
      customAmounts: (c.planCustomAmounts ?? []).map(Number),
    });
  }

  protected searchClients(e: AutoCompleteCompleteEvent) {
    this.clientsApi.list({ q: e.query, pageSize: 10 }).subscribe((p) => this.clientSuggestions.set(p.items));
  }

  protected go(i: number) {
    // Avanti solo se i passi precedenti sono completi.
    if (i > this.stepIndex() && this.blocker()) return;
    this.stepIndex.set(i);
  }

  protected next() {
    if (!this.blocker()) this.stepIndex.update((i) => Math.min(i + 1, this.steps().length - 1));
  }

  protected prev() {
    this.stepIndex.update((i) => Math.max(i - 1, 0));
  }

  private planPayload() {
    const p = this.plan();
    return {
      planMode: p.planMode,
      planDurationMonths: p.planMode === 'COSTANTE' ? p.durationMonths : null,
      planCustomAmounts:
        p.planMode === 'PERSONALIZZATO' ? p.customAmounts.filter((a): a is number => !!a).map((a) => fromCents(toCents(a))) : null,
      firstDueDate: toIsoDate(p.firstDueDate)!,
    };
  }

  protected save() {
    this.saving.set(true);
    this.error.set(null);
    const services = this.services().map(toServicePayload).map(({ key: _k, ...s }) => s);
    const existing = this.contract();
    const request = existing
      ? this.contractsApi.replaceServices(existing.id, { services, ...this.planPayload() })
      : this.contractsApi.create({
          clientId: this.selectedClient()!.id,
          consultantId: this.consultantId,
          notes: this.notes.trim() || null,
          services,
          positions: this.positions().map(toPositionPayload),
          ...this.planPayload(),
        });
    request.subscribe({
      next: (c) => {
        this.messages.add({ severity: 'success', summary: existing ? 'Contratto aggiornato' : `Contratto ${c.number} creato` });
        void this.router.navigate(['/contratti', c.id]);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected cancelLink(): unknown[] {
    const c = this.contract();
    if (c) return ['/contratti', c.id];
    const client = this.selectedClient();
    return client ? ['/clienti', client.id] : ['/contratti'];
  }
}

