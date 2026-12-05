import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import type { Observable } from 'rxjs';
import { AdminApi } from '../../core/api/admin.api';
import {
  LEGAL_CASE_STATUS_LABELS,
  LEGAL_CASE_STATUS_SEVERITY,
  POSITION_STATUS_LABELS,
  POSITION_STATUS_SEVERITY,
} from '../../core/api/labels';
import { LegalApi } from '../../core/api/legal.api';
import type { LegalCaseDetail, PositionListItem } from '../../core/api/models';
import { PositionCountersService } from '../../core/api/position-counters.service';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { AgendaTaskDialog } from '../../shared/agenda-task-dialog';
import { WorkLogsPanel } from '../../shared/work-logs-panel';
import { LegalWorkDialog } from './legal-work-dialog';
import { LegalWorksList } from './legal-works-list';
import { ProposalsPanel } from './proposals-panel';
import { PositionRef } from '../../shared/position-ref';

type DialogKind = 'edit' | 'add' | 'remove' | 'close';

/** Dettaglio della pratica legale: posizioni attive, storico di ingressi e uscite, chiusura. */
@Component({
  selector: 'app-legal-case-detail',
  imports: [AgendaTaskDialog, 
    PositionRef, DatePipe,
    FormsModule,
    RouterLink,
    Button,
    Checkbox,
    Dialog,
    InputText,
    Message,
    Select,
    TableModule,
    Tag,
    Textarea,
    DashPipe,
    EurPipe,
    PageHeader,
    LegalWorkDialog,
    LegalWorksList,
    ProposalsPanel,
    WorkLogsPanel,
  ],
  template: `
    @if (notFound()) {
      <div class="panel">
        <h3>Pratica non trovata</h3>
        <a routerLink="/legale/pratiche">Torna alle pratiche</a>
      </div>
    } @else if (legalCase(); as c) {
      <app-page-header [title]="'Pratica ' + c.code" [subtitle]="c.title">
        <p-button
          label="Cliente"
          icon="pi pi-user"
          severity="secondary"
          [text]="true"
          [routerLink]="['/clienti', c.client.id]"
        />
        @if (canAgenda) {
          <p-button label="Aggiungi in agenda" icon="pi pi-calendar-plus" severity="secondary" [text]="true" (onClick)="agendaOpen = true" />
        }
        @if (canWrite) {
          @if (c.status === 'CHIUSA') {
            <p-button label="Riapri" icon="pi pi-replay" (onClick)="reopen()" />
          } @else {
            <p-button
              label="Modifica"
              icon="pi pi-pencil"
              severity="secondary"
              [outlined]="true"
              (onClick)="open('edit')"
            />
            <p-button
              label="Aggiungi posizioni"
              icon="pi pi-plus"
              severity="secondary"
              [outlined]="true"
              (onClick)="open('add')"
            />
            <p-button label="Chiudi pratica" icon="pi pi-check-circle" (onClick)="open('close')" />
          }
        }
      </app-page-header>
      <app-agenda-task-dialog [(visible)]="agendaOpen" [links]="{ clientId: c.client.id, legalCaseId: c.id, label: c.client.displayName + ' · ' + c.code }" />

      <div class="badges">
        <p-tag [value]="statusLabels[c.status]" [severity]="$any(statusSeverity[c.status])" />
        <span class="muted">Assegnata a: {{ c.assignedUser?.name ?? 'nessuno' }}</span>
      </div>

      <div class="panel mb-3">
        <dl class="kv">
          <div>
            <dt>Cliente</dt>
            <dd>
              <a [routerLink]="['/clienti', c.client.id]">{{ c.client.displayName }}</a><small
                class="muted sep"
                >{{ c.client.code }}</small
              >
            </dd>
          </div>
          <div>
            <dt>Posizioni</dt>
            <dd>{{ c.positionCount }}</dd>
          </div>
          <div>
            <dt>Debito complessivo</dt>
            <dd>{{ c.totalDebt | eur }}</dd>
          </div>
          <div>
            <dt>Aperta il</dt>
            <dd>
              {{ c.openedAt | date: 'dd/MM/yyyy' }}
              @if (c.createdBy) {
                <small class="muted"> da {{ c.createdBy.name }}</small>
              }
            </dd>
          </div>
          @if (c.closedAt) {
            <div>
              <dt>Chiusa il</dt>
              <dd>{{ c.closedAt | date: 'dd/MM/yyyy' }}</dd>
            </div>
          }
          <div class="wide">
            <dt>Note</dt>
            <dd class="pre">{{ c.notes | dash }}</dd>
          </div>
        </dl>
      </div>

      <div class="panel mb-3">
        <h4>Posizioni</h4>
        <p-table [value]="c.positions" size="small" [rowHover]="true">
          <ng-template #header>
            <tr>
              <th>Posizione</th>
              <th>Creditore</th>
              <th>Contratto</th>
              <th>Decadenza</th>
              <th class="num">Debito</th>
              <th>Stato</th>
              <th></th>
            </tr>
          </ng-template>
          <ng-template #body let-p>
            <tr>
              <td>
                <app-position-ref [position]="p" />
              </td>
              <td>
                {{ p.lender.name }}
                @if (p.collectionAgency) {
                  <small class="muted"> · {{ p.collectionAgency.name }}</small>
                }
              </td>
              <td>
                <a class="mono" [routerLink]="['/contratti', p.contract.id]">{{
                  p.contract.number
                }}</a>
              </td>
              <td>{{ p.accelerationDate | date: 'dd/MM/yyyy' | dash }}</td>
              <td class="num">{{ p.residualDebt ?? p.initialAmount | eur }}</td>
              <td>
                <p-tag
                  [value]="positionLabels[p.status]"
                  [severity]="$any(positionSeverity[p.status])"
                />
              </td>
              <td class="actions">
                @if (canWrite && c.status !== 'CHIUSA') {
                  <p-button
                    icon="pi pi-sign-out"
                    severity="secondary"
                    [text]="true"
                    size="small"
                    title="Togli dalla pratica"
                    (onClick)="askRemove(p)"
                  />
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage
            ><tr>
              <td colspan="7" class="muted">Nessuna posizione attiva.</td>
            </tr></ng-template
          >
        </p-table>
      </div>

      @if (canReadProposals) {
        <div class="panel mb-3">
          <app-proposals-panel
            [legalCaseId]="c.id"
            [positions]="c.positions"
            [closed]="c.status === 'CHIUSA'"
            (updated)="refresh()"
          />
        </div>
      }

      <div class="panel mb-3">
        <div class="panel-head">
          <h4>Lavorazioni</h4>
          @if (canWrite && c.status !== 'CHIUSA') {
            <p-button
              label="Nuova lavorazione"
              icon="pi pi-plus"
              size="small"
              [outlined]="true"
              (onClick)="newWorkOpen = true"
            />
          }
        </div>
        <app-legal-works-list
          [query]="worksQuery()"
          emptyText="Nessuna lavorazione: aggiungi la prima (diffida, accesso agli atti, trattativa…)."
          (updated)="refresh()"
        />
      </div>

      <div class="panel mb-3">
        <h4>Tempo lavorato sulla pratica</h4>
        <app-work-logs-panel
          [scope]="{ legalCaseId: c.id }"
          [target]="'Pratica ' + c.code + ' · ' + c.client.displayName"
          [readonlyReason]="c.status === 'CHIUSA' ? 'La pratica è chiusa' : null"
        />
      </div>

      <app-legal-work-dialog
        [(visible)]="newWorkOpen"
        [legalCaseId]="c.id"
        (saved)="workCreated()"
      />

      <div class="panel">
        <h4>Storico delle posizioni</h4>
        <p-table [value]="c.history" size="small">
          <ng-template #header>
            <tr>
              <th>Posizione</th>
              <th>Entrata</th>
              <th>Uscita</th>
              <th>Motivo</th>
            </tr>
          </ng-template>
          <ng-template #body let-h>
            <tr>
              <td>
                <app-position-ref [position]="h.position" /><small class="muted sep">{{ h.position.lenderName }}</small>
              </td>
              <td>
                {{ h.addedAt | date: 'dd/MM/yyyy HH:mm' }}
                @if (h.addedBy) {
                  <small class="muted"> · {{ h.addedBy.name }}</small>
                }
              </td>
              <td>
                @if (h.removedAt) {
                  {{ h.removedAt | date: 'dd/MM/yyyy HH:mm' }}
                  @if (h.removedBy) {
                    <small class="muted"> · {{ h.removedBy.name }}</small>
                  }
                } @else {
                  <span class="muted">nella pratica</span>
                }
              </td>
              <td>{{ h.removalReason | dash }}</td>
            </tr>
          </ng-template>
        </p-table>
      </div>

      <p-dialog
        [header]="dialogTitle()"
        [visible]="!!dialog()"
        (visibleChange)="!$event && dialog.set(null)"
        [modal]="true"
        [style]="{ width: dialog() === 'add' ? '44rem' : '34rem' }"
        [draggable]="false"
      >
        @if (error()) {
          <p-message severity="error" class="mb-3">{{ error() }}</p-message>
        }
        @switch (dialog()) {
          @case ('edit') {
            <div class="form-grid">
              <div class="field">
                <label for="lc-title">Titolo</label
                ><input pInputText id="lc-title" [(ngModel)]="form.title" />
              </div>
              <div class="field span-6">
                <label for="lc-user">Assegnata a</label>
                <p-select
                  inputId="lc-user"
                  [options]="users()"
                  optionLabel="label"
                  optionValue="value"
                  [(ngModel)]="form.assignedUserId"
                  [showClear]="true"
                  placeholder="Nessuno"
                  [fluid]="true"
                  appendTo="body"
                />
              </div>
              <div class="field span-6">
                <label for="lc-status">Stato</label>
                <p-select
                  inputId="lc-status"
                  [options]="editStatuses"
                  optionLabel="label"
                  optionValue="value"
                  [(ngModel)]="form.status"
                  [fluid]="true"
                  appendTo="body"
                />
              </div>
              <div class="field">
                <label for="lc-notes">Note</label
                ><textarea pTextarea id="lc-notes" rows="4" [(ngModel)]="form.notes"></textarea>
              </div>
            </div>
          }
          @case ('add') {
            @if (!candidates().length) {
              <p class="muted">Il cliente non ha altre posizioni aperte da aggiungere.</p>
            } @else {
              <p class="muted mt-0">
                Posizioni aperte di {{ c.client.displayName }} non ancora nella pratica. Quelle non
                ancora al legale passano allo stato «Al legale».
              </p>
              <table class="pick">
                @for (p of candidates(); track p.id) {
                  <tr>
                    <td class="check">
                      <p-checkbox
                        [binary]="true"
                        [ngModel]="picked().has(p.id)"
                        (ngModelChange)="pick(p.id, $event)"
                        [inputId]="'pk-' + p.id"
                      />
                    </td>
                    <td>
                      <label [for]="'pk-' + p.id"><app-position-ref [position]="p" [link]="false" /></label>
                    </td>
                    <td>{{ p.lender.name }}</td>
                    <td>
                      <p-tag
                        [value]="positionLabels[p.status]"
                        [severity]="$any(positionSeverity[p.status])"
                      />
                    </td>
                    <td class="num">{{ p.residualDebt ?? p.initialAmount | eur }}</td>
                  </tr>
                }
              </table>
            }
          }
          @case ('remove') {
            <p class="mt-0">
              La posizione <strong>{{ removing()?.code }}</strong> ({{ removing()?.positionNumber }}) esce dalla pratica e
              torna nella coda del legale.
            </p>
            <div class="field">
              <label for="lc-reason">Motivo *</label
              ><textarea pTextarea id="lc-reason" rows="3" [(ngModel)]="form.reason"></textarea>
            </div>
          }
          @case ('close') {
            <p class="mt-0">
              Si chiude quando tutte le posizioni della pratica sono chiuse con il loro esito (o
              sono state tolte).
            </p>
            <div class="field">
              <label for="lc-close">Note di chiusura</label
              ><textarea pTextarea id="lc-close" rows="3" [(ngModel)]="form.closeNotes"></textarea>
            </div>
          }
        }
        <ng-template #footer>
          <p-button
            label="Annulla"
            severity="secondary"
            [text]="true"
            (onClick)="dialog.set(null)"
          />
          <p-button
            [label]="confirmLabel()"
            icon="pi pi-check"
            [loading]="busy()"
            [disabled]="
              (dialog() === 'add' && !picked().size) ||
              (dialog() === 'remove' && !form.reason.trim())
            "
            (onClick)="submit()"
          />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .badges {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }
    h4 {
      margin: 0 0 0.75rem;
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.5rem;
    }
    .panel-head h4 {
      margin: 0;
    }
    .num {
      text-align: right;
    }
    .actions {
      width: 3rem;
      text-align: right;
    }
    .pre {
      white-space: pre-line;
    }
    .sep {
      margin-left: 0.4rem;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .mt-0 {
      margin-top: 0;
    }
    .pick {
      width: 100%;
      border-collapse: collapse;
    }
    .pick td {
      padding: 0.4rem 0.5rem;
      border-bottom: 1px solid var(--p-surface-100);
    }
    .pick .check {
      width: 2.5rem;
    }
  `,
})
export class LegalCaseDetailPage {
  readonly id = input.required<string>();
  protected agendaOpen = false;
  protected readonly canAgenda = inject(AuthService).can('agenda.write');
  private readonly api = inject(LegalApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly admin = inject(AdminApi);
  private readonly messages = inject(MessageService);
  private readonly counters = inject(PositionCountersService);
  private readonly auth = inject(AuthService);
  protected readonly canWrite = this.auth.can('legal.write');
  protected readonly canReadProposals = this.auth.can('proposals.read');

  protected readonly statusLabels = LEGAL_CASE_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = LEGAL_CASE_STATUS_SEVERITY as Record<string, string>;
  protected readonly positionLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly positionSeverity = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly editStatuses = [
    { label: 'Aperta', value: 'APERTA' },
    { label: 'In corso', value: 'IN_CORSO' },
  ];

  protected readonly legalCase = signal<LegalCaseDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly users = signal<{ label: string; value: string }[]>([]);
  protected readonly dialog = signal<DialogKind | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly removing = signal<PositionListItem | null>(null);
  protected readonly candidates = signal<PositionListItem[]>([]);
  protected readonly picked = signal(new Set<string>());
  protected newWorkOpen = false;
  private readonly works = viewChild(LegalWorksList);
  protected readonly worksQuery = computed(() => ({ legalCaseId: this.id() }));
  protected form = {
    title: '',
    assignedUserId: null as string | null,
    status: 'APERTA' as 'APERTA' | 'IN_CORSO',
    notes: '',
    reason: '',
    closeNotes: '',
  };

  protected readonly dialogTitle = computed(() => {
    const titles: Record<DialogKind, string> = {
      edit: 'Modifica pratica',
      add: 'Aggiungi posizioni',
      remove: 'Togli dalla pratica',
      close: 'Chiudi la pratica',
    };
    const d = this.dialog();
    return d ? titles[d] : '';
  });
  protected readonly confirmLabel = computed(() => {
    const labels: Record<DialogKind, string> = {
      edit: 'Salva',
      add: 'Aggiungi',
      remove: 'Togli',
      close: 'Chiudi pratica',
    };
    const d = this.dialog();
    return d ? labels[d] : '';
  });

  constructor() {
    effect(() => this.load(this.id()));
    this.admin
      .userOptions()
      .subscribe((list) =>
        this.users.set(list.map((u) => ({ label: `${u.firstName} ${u.lastName}`, value: u.id }))),
      );
  }

  protected refresh() {
    this.api.get(this.id()).subscribe((c) => this.legalCase.set(c));
  }

  protected workCreated() {
    this.works()?.reload();
    this.refresh();
  }

  private load(id: string) {
    this.notFound.set(false);
    this.api
      .get(id)
      .subscribe({ next: (c) => this.legalCase.set(c), error: () => this.notFound.set(true) });
  }

  protected open(kind: DialogKind) {
    const c = this.legalCase()!;
    this.error.set(null);
    this.form = {
      title: c.title,
      assignedUserId: c.assignedUser?.id ?? null,
      status: c.status === 'IN_CORSO' ? 'IN_CORSO' : 'APERTA',
      notes: c.notes ?? '',
      reason: '',
      closeNotes: '',
    };
    if (kind === 'add') {
      this.picked.set(new Set());
      const inCase = new Set(c.positions.map((p) => p.id));
      this.positionsApi
        .list({ clientId: c.client.id, open: true, page: 1, pageSize: 100 })
        .subscribe((p) => this.candidates.set(p.items.filter((x) => !inCase.has(x.id))));
    }
    this.dialog.set(kind);
  }

  protected askRemove(p: PositionListItem) {
    this.removing.set(p);
    this.open('remove');
  }

  protected pick(id: string, on: boolean) {
    const next = new Set(this.picked());
    if (on) next.add(id);
    else next.delete(id);
    this.picked.set(next);
  }

  protected submit() {
    const c = this.legalCase()!;
    const f = this.form;
    let req: Observable<LegalCaseDetail>;
    switch (this.dialog()) {
      case 'edit':
        req = this.api.update(c.id, {
          title: f.title.trim(),
          assignedUserId: f.assignedUserId,
          status: f.status,
          notes: f.notes.trim() || null,
        });
        break;
      case 'add':
        req = this.api.addPositions(c.id, [...this.picked()]);
        break;
      case 'remove':
        req = this.api.removePosition(c.id, this.removing()!.id, f.reason.trim());
        break;
      case 'close':
        req = this.api.close(c.id, f.closeNotes.trim() || null);
        break;
      default:
        return;
    }
    this.busy.set(true);
    this.error.set(null);
    req.subscribe({
      next: (after) => {
        this.busy.set(false);
        this.dialog.set(null);
        this.legalCase.set(after);
        this.counters.refresh();
        this.messages.add({ severity: 'success', summary: 'Pratica aggiornata' });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected reopen() {
    this.api.reopen(this.legalCase()!.id).subscribe({
      next: (c) => {
        this.legalCase.set(c);
        this.messages.add({ severity: 'success', summary: 'Pratica riaperta' });
      },
      error: (e) =>
        this.messages.add({
          severity: 'warn',
          summary: 'Non riaperta',
          detail: apiErrorMessage(e),
        }),
    });
  }
}
