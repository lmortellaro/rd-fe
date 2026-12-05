import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { TableModule, type TableLazyLoadEvent } from 'primeng/table';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { DocumentTypesApi } from '../../core/api/documents.api';
import {
  CONTRACT_PHASE_LABELS,
  CONTRACT_STATUS_LABELS,
  DEPARTMENT_LABELS,
  LENDER_KIND_LABELS,
  PEC_AUTOMATION_RUN_LABELS,
  PEC_AUTOMATION_RUN_SEVERITY,
  PEC_STATUS_LABELS,
} from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { PecAutomation, PecAutomationRun, PecAutomationRunStatus, PecAutomationTarget } from '../../core/api/models';
import { PecAutomationsApi } from '../../core/api/pec-automations.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';
import { AutomationDialog } from './automation-dialog';
import { AutomationPreviewDialog } from './automation-preview-dialog';

/** Admin: automazioni PEC ("quando il contratto passa a X, scrivi a …") ed esiti per destinatario. */
@Component({
  selector: 'app-pec-automations',
  imports: [DatePipe, FormsModule, RouterLink, Button, Select, TableModule, Tabs, TabList, Tab, TabPanels, TabPanel, Tag, PageHeader, AutomationDialog, AutomationPreviewDialog],
  template: `
    <app-page-header title="Automazioni PEC" subtitle="PEC ai creditori che partono da sole quando un contratto cambia fase o stato">
      <p-button label="Nuova automazione" icon="pi pi-plus" (onClick)="edit(null)" />
    </app-page-header>

    <p-tabs value="regole">
      <p-tablist>
        <p-tab value="regole"><i class="pi pi-bolt"></i> Automazioni ({{ automations().length }})</p-tab>
        <p-tab value="esiti" (click)="loadRuns()"><i class="pi pi-list-check"></i> Esiti</p-tab>
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="regole">
          <div class="cards">
            @for (a of automations(); track a.id) {
              <section class="panel card" [class.off]="!a.active">
                <div class="top">
                  <div>
                    <h2 class="rd-display">{{ a.name }}</h2>
                    <div class="when"><i class="pi pi-bolt"></i> Quando il contratto entra {{ a.triggerKind === 'FASE' ? 'nella fase' : 'nello stato' }} <strong>{{ triggerLabel(a) }}</strong></div>
                  </div>
                  <span class="grow"></span>
                  <p-tag [value]="a.active ? 'Attiva' : 'Disattivata'" [severity]="a.active ? 'success' : 'secondary'" />
                </div>
                @if (a.description) {
                  <p class="muted desc">{{ a.description }}</p>
                }
                <ul class="targets">
                  @for (t of a.targets; track $index) {
                    <li>
                      <i [class]="targetIcon(t)"></i>
                      <span>{{ targetLabel(t) }}</span>
                      <span class="muted">→ {{ t.templateCode ? textName(t.templateCode) : 'testo del creditore, altrimenti predefinito' }}</span>
                    </li>
                  }
                </ul>
                <div class="facts">
                  <span><span class="muted">Testo predefinito</span> {{ a.templateCode ? textName(a.templateCode) : '—' }}</span>
                  <span><span class="muted">Casella</span> {{ deptLabels[a.department] }}</span>
                  <span><span class="muted">Risposta</span> {{ a.expectsReply ? 'entro lo SLA del creditore' : 'non attesa' }}</span>
                  @if (a.attachmentTypeIds.length) {
                    <span><span class="muted">Allegati</span> {{ typeNames(a.attachmentTypeIds) }}</span>
                  }
                </div>
                <div class="bottom">
                  <span class="stats">
                    <strong>{{ a.stats.queued }}</strong> inviate · <strong>{{ a.stats.skipped }}</strong> saltate · <strong>{{ a.stats.errors }}</strong> errori
                    @if (a.stats.lastRunAt) {
                      <span class="muted"> · ultima {{ a.stats.lastRunAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                    }
                  </span>
                  <span class="grow"></span>
                  <p-button [label]="a.active ? 'Disattiva' : 'Attiva'" severity="secondary" [text]="true" (onClick)="toggle(a)" />
                  <p-button label="Anteprima" icon="pi pi-eye" severity="secondary" [outlined]="true" (onClick)="preview(a)" />
                  <p-button label="Modifica" icon="pi pi-pencil" (onClick)="edit(a)" />
                </div>
              </section>
            } @empty {
              <div class="panel empty">
                <p>Nessuna automazione. Esempio: <em>quando il contratto entra in Onboarding, scrivi ai creditori delle posizioni con il testo di comunicazione del mandato e ai sistemi di informazione creditizia con la richiesta di visura.</em></p>
                <p-button label="Crea la prima automazione" icon="pi pi-plus" (onClick)="edit(null)" />
              </div>
            }
          </div>
        </p-tabpanel>
        <p-tabpanel value="esiti">
          <div class="head">
            <p-select [options]="runFilters" optionLabel="label" optionValue="value" [ngModel]="runStatus()" (ngModelChange)="runStatus.set($event); loadRuns()" [showClear]="true" placeholder="Tutti gli esiti" />
          </div>
          <p-table [value]="runs()" [lazy]="true" [paginator]="true" [rows]="20" [totalRecords]="runsTotal()" (onLazyLoad)="loadRuns($event)" size="small" [rowHover]="true">
            <ng-template #header>
              <tr>
                <th>Data</th>
                <th>Automazione</th>
                <th>Contratto</th>
                <th>Destinatario</th>
                <th>Esito</th>
                <th>PEC</th>
              </tr>
            </ng-template>
            <ng-template #body let-r>
              <tr>
                <td class="nowrap">{{ r.createdAt | date: 'dd/MM/yyyy HH:mm' }}@if (r.manual) {<small class="muted"> · manuale</small>}</td>
                <td>{{ r.automation.name }}</td>
                <td><a [routerLink]="['/contratti', r.contract.id]">{{ r.contract.number }}</a> <small class="muted client">{{ r.client.name }}</small></td>
                <td>{{ r.lender?.name ?? '—' }}</td>
                <td>
                  <p-tag [value]="runLabels[r.status]" [severity]="runSeverity[r.status]" />
                  @if (r.reason) {
                    <small class="muted"> {{ r.reason }}</small>
                  }
                </td>
                <td>
                  @if (r.pec) {
                    <a [routerLink]="['/pec']" [queryParams]="{ vista: 'inviate', apri: r.pec.id }">{{ pecLabels[r.pec.status] ?? r.pec.status }}</a>
                  }
                </td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="6" class="muted">Nessun esito</td></tr></ng-template>
          </p-table>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <app-automation-dialog [(visible)]="editing" [automation]="current()" (saved)="load()" />
    <app-automation-preview-dialog [(visible)]="previewing" [automation]="current()" (executed)="load()" />
  `,
  styles: `
    .client { margin-left: 0.4rem; }
    .cards { display: grid; gap: 1rem; }
    .card.off { opacity: 0.7; }
    .top { display: flex; gap: 0.75rem; align-items: flex-start; }
    .top h2 { margin: 0 0 0.25rem; font-size: 1.15rem; }
    .when { color: var(--p-text-color); }
    .when .pi { color: var(--rd-gold); margin-right: 0.25rem; }
    .grow { flex: 1; }
    .desc { margin: 0.5rem 0 0; }
    .targets { list-style: none; margin: 0.9rem 0 0; padding: 0; display: flex; flex-direction: column; gap: 0.35rem; }
    .targets li { display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap; }
    .targets .pi { color: var(--p-primary-color); }
    .facts { display: flex; gap: 0.5rem 1.5rem; flex-wrap: wrap; margin-top: 0.9rem; font-size: 0.9rem; }
    .facts .muted { margin-right: 0.3rem; }
    .bottom { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-top: 1rem; padding-top: 0.75rem; border-top: 1px solid var(--p-surface-200); }
    .stats { font-size: 0.9rem; }
    .empty { text-align: center; }
    .head { display: flex; gap: 0.75rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
  `,
})
export class PecAutomationsPage {
  private readonly api = inject(PecAutomationsApi);
  private readonly lendersApi = inject(LendersApi);
  private readonly typesApi = inject(DocumentTypesApi);
  private readonly messages = inject(MessageService);

  protected readonly automations = signal<PecAutomation[]>([]);
  protected readonly current = signal<PecAutomation | null>(null);
  protected readonly editing = signal(false);
  protected readonly previewing = signal(false);
  protected readonly runs = signal<PecAutomationRun[]>([]);
  protected readonly runsTotal = signal(0);
  protected readonly runStatus = signal<PecAutomationRunStatus | null>(null);
  private runsPage = 1;
  private readonly texts = signal(new Map<string, string>());
  private readonly types = signal(new Map<string, string>());

  protected readonly deptLabels = DEPARTMENT_LABELS as Record<string, string>;
  protected readonly runLabels = PEC_AUTOMATION_RUN_LABELS as Record<string, string>;
  protected readonly runSeverity = PEC_AUTOMATION_RUN_SEVERITY as Record<string, "success" | "warn" | "danger">;
  protected readonly pecLabels = PEC_STATUS_LABELS as Record<string, string>;
  protected readonly runFilters = Object.entries(PEC_AUTOMATION_RUN_LABELS).map(([value, label]) => ({ value, label }));

  constructor() {
    this.load();
    this.lendersApi.pecTemplates().subscribe((t) => this.texts.set(new Map(t.map((x) => [x.code, x.name]))));
    this.typesApi.types(true).subscribe((t) => this.types.set(new Map(t.map((x) => [x.id, x.name]))));
  }

  protected load() {
    this.api.list().subscribe((a) => this.automations.set(a));
  }

  protected loadRuns(e?: TableLazyLoadEvent) {
    if (e) this.runsPage = Math.floor((e.first ?? 0) / (e.rows ?? 20)) + 1;
    this.api.runs({ page: this.runsPage, pageSize: 20, ...(this.runStatus() ? { status: this.runStatus()! } : {}) }).subscribe((p) => {
      this.runs.set(p.items);
      this.runsTotal.set(p.total);
    });
  }

  protected edit(a: PecAutomation | null) {
    this.current.set(a);
    this.editing.set(true);
  }

  protected preview(a: PecAutomation) {
    this.current.set(a);
    this.previewing.set(true);
  }

  protected toggle(a: PecAutomation) {
    this.api.update(a.id, { active: !a.active }).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: a.active ? 'Automazione disattivata' : 'Automazione attivata' });
        this.load();
      },
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Modifica non riuscita', detail: apiErrorMessage(e) }),
    });
  }

  protected triggerLabel(a: PecAutomation) {
    const labels = (a.triggerKind === 'FASE' ? CONTRACT_PHASE_LABELS : CONTRACT_STATUS_LABELS) as Record<string, string>;
    return labels[a.triggerValue] ?? a.triggerValue;
  }

  protected targetLabel(t: PecAutomationTarget) {
    if (t.kind === 'CREDITORI_POSIZIONI') return 'Creditori delle posizioni del contratto';
    if (t.kind === 'TIPO_CREDITORE') return `Tutti i creditori di tipo «${(LENDER_KIND_LABELS as Record<string, string>)[t.lenderKind ?? ''] ?? t.lenderKind}»`;
    return t.lender?.name ?? 'Creditore';
  }

  protected targetIcon(t: PecAutomationTarget) {
    return t.kind === 'CREDITORI_POSIZIONI' ? 'pi pi-briefcase' : t.kind === 'TIPO_CREDITORE' ? 'pi pi-sitemap' : 'pi pi-building-columns';
  }

  protected textName(code: string) {
    return this.texts().get(code) ?? code;
  }

  protected typeNames(ids: string[]) {
    return ids.map((id) => this.types().get(id) ?? '?').join(', ');
  }
}
