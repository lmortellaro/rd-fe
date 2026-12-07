import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { AdminApi } from '../../core/api/admin.api';
import { ClientsApi } from '../../core/api/clients.api';
import { ContractsApi } from '../../core/api/contracts.api';
import type { AuditItem, ClientDetail, ContractListItem, GuaranteeItem, PositionListItem, TimelineItem } from '../../core/api/models';
import {
  AUDIT_ACTION_LABELS,
  CONTRACT_PHASE_LABELS,
  CONTRACT_PHASE_SEVERITY,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_SEVERITY,
  GUARANTEE_TYPE_LABELS,
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
} from '../../core/api/labels';
import { PositionsApi, TimelineApi } from '../../core/api/positions.api';
import { WorkLogsPanel } from '../../shared/work-logs-panel';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { ClientDocuments } from './client-documents';
import { ClientSituationPanel } from './client-situation';
import { AnonymizeDialog } from './anonymize-dialog';
import { PositionRef } from '../../shared/position-ref';

/**
 * Scheda cliente. Le tab Documenti/PEC/Lavorazioni si attivano nelle fasi successive:
 * la struttura resta stabile per chi la usa ogni giorno.
 */
import { CallButton } from '../../shared/call-button';
import { CallLog } from '../../shared/call-log';
import { WhatsappInbox } from '../../shared/whatsapp-inbox';
import { WhatsappTemplateDialog } from '../../shared/whatsapp-template-dialog';
@Component({
  selector: 'app-client-detail',
  imports: [PositionRef, DatePipe, RouterLink, Button, Tag, TableModule, Tabs, TabList, Tab, TabPanels, TabPanel, PageHeader, DashPipe, EurPipe, ClientDocuments, WorkLogsPanel, ClientSituationPanel, AnonymizeDialog, CallButton, CallLog, WhatsappInbox, WhatsappTemplateDialog],
  templateUrl: './client-detail.page.html',
  styles: `
    .wa-bar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.75rem; font-size: 0.9rem; }
    .wa-bar .consent-ok { color: var(--p-green-600); }
    .badges { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }
    .placeholder { padding: 2rem; text-align: center; }
    .num { text-align: right; }
    .tl-row { display: flex; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--p-surface-100); }
    .tl-row small { min-width: 9rem; }
    .audit-row { display: flex; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--p-surface-100); }
    .audit-row small { min-width: 9rem; }
    pre { margin: 0.25rem 0 0; font-size: 0.8rem; white-space: pre-wrap; color: var(--p-text-muted-color); }
  `,
})
export class ClientDetailPage {
  readonly id = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly api = inject(ClientsApi);
  private readonly adminApi = inject(AdminApi);
  private readonly contractsApi = inject(ContractsApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly timelineApi = inject(TimelineApi);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  protected readonly client = signal<ClientDetail | null>(null);
  /** Per il telefono: chi si chiama (la barra di chiamata mostra il nome e linka la scheda). */
  protected readonly callee = computed(() => {
    const c = this.client();
    return c ? { id: c.id, name: c.displayName, code: c.code } : null;
  });
  protected readonly notFound = signal(false);
  protected readonly anonymizing = signal(false);
  protected readonly waTemplateOpen = signal(false);
  protected readonly waOpenId = signal<string | null>(null);
  protected readonly history = signal<AuditItem[]>([]);
  protected readonly actionLabels = AUDIT_ACTION_LABELS;
  protected readonly contracts = signal<ContractListItem[]>([]);
  protected readonly positions = signal<PositionListItem[]>([]);
  protected readonly guarantees = signal<GuaranteeItem[]>([]);
  protected readonly timeline = signal<TimelineItem[]>([]);
  protected readonly L = {
    phase: CONTRACT_PHASE_LABELS as Record<string, string>,
    phaseSev: CONTRACT_PHASE_SEVERITY as Record<string, string>,
    status: CONTRACT_STATUS_LABELS as Record<string, string>,
    statusSev: CONTRACT_STATUS_SEVERITY as Record<string, string>,
    pos: POSITION_STATUS_LABELS as Record<string, string>,
    posSev: POSITION_STATUS_SEVERITY as Record<string, string>,
    guarantee: GUARANTEE_TYPE_LABELS as Record<string, string>,
  };

  protected readonly upcomingTabs = [
    { value: 'pec', label: 'PEC', icon: 'pi pi-envelope', phase: 5 },
  ];

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected reload() {
    this.load(this.id());
  }

  private load(id: string) {
    this.notFound.set(false);
    this.api.get(id).subscribe({
      next: (c) => this.client.set(c),
      error: () => this.notFound.set(true),
    });
    this.timelineApi.forClient(id, { pageSize: 100 }).subscribe((p) => this.timeline.set(p.items));
    if (this.auth.can('contracts.read')) {
      this.contractsApi.list({ clientId: id, pageSize: 100 }).subscribe((p) => this.contracts.set(p.items));
    }
    if (this.auth.can('positions.read')) {
      this.positionsApi.list({ clientId: id, pageSize: 100 }).subscribe((p) => this.positions.set(p.items));
      this.positionsApi.guaranteesOf(id).subscribe((g) => this.guarantees.set(g));
    }
    if (this.auth.can('audit.read')) {
      this.adminApi
        .audit({ entity: 'client', entityId: id, pageSize: 50 })
        .subscribe((p) => this.history.set(p.items));
    }
  }

  protected toggleArchive() {
    const c = this.client();
    if (!c) return;
    const archiving = !c.archivedAt;
    this.confirm.confirm({
      header: archiving ? 'Archiviare il cliente?' : 'Ripristinare il cliente?',
      message: archiving
        ? 'Il cliente non comparirà più nelle ricerche ordinarie. Lo storico resta consultabile.'
        : 'Il cliente tornerà visibile nelle ricerche.',
      acceptLabel: archiving ? 'Archivia' : 'Ripristina',
      rejectLabel: 'Annulla',
      accept: () => {
        (archiving ? this.api.archive(c.id) : this.api.restore(c.id)).subscribe({
          next: (updated) => {
            this.client.set(updated);
            this.messages.add({ severity: 'success', summary: archiving ? 'Cliente archiviato' : 'Cliente ripristinato' });
          },
          error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
        });
      },
    });
  }

  protected go(path: string, id: string) {
    void this.router.navigate([path, id]);
  }

  protected json(v: unknown) {
    return JSON.stringify(v, null, 1);
  }

  protected back() {
    void this.router.navigate(['/clienti']);
  }
}
