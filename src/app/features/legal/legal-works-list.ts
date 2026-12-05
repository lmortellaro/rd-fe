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
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { TableModule, type TableLazyLoadEvent } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import { LEGAL_WORK_STATUS_LABELS, LEGAL_WORK_STATUS_SEVERITY } from '../../core/api/labels';
import { LegalApi, type LegalWorksQuery } from '../../core/api/legal.api';
import type { LegalWorkItem } from '../../core/api/models';
import { WorkTimerService, duration } from '../../core/api/work-timer.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { WorkLogDialog } from '../../shared/work-log-dialog';
import { LegalWorkDialog } from './legal-work-dialog';

type Conclude = { work: LegalWorkItem; kind: 'complete' | 'cancel' };

/** Elenco di lavorazioni legali con le azioni: tempo, modifica, completamento con esito, annullamento. */
@Component({
  selector: 'app-legal-works-list',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    Button,
    Dialog,
    Message,
    TableModule,
    Tag,
    Textarea,
    Tooltip,
    DashPipe,
    LegalWorkDialog,
    WorkLogDialog,
  ],
  template: `
    <p-table
      [value]="items()"
      [lazy]="true"
      (onLazyLoad)="onLazy($event)"
      [paginator]="total() > rows"
      [rows]="rows"
      [totalRecords]="total()"
      [loading]="loading()"
      size="small"
      [rowHover]="true"
    >
      <ng-template #header>
        <tr>
          <th style="width: 7.5rem">Scadenza</th>
          <th>Lavorazione</th>
          @if (showCase()) {
            <th>Pratica</th>
          }
          <th>Assegnata a</th>
          <th class="right" style="width: 6rem">Tempo</th>
          <th style="width: 7rem">Stato</th>
          <th style="width: 8.5rem"></th>
        </tr>
      </ng-template>
      <ng-template #body let-w>
        <tr [class.closed]="w.status === 'COMPLETATA' || w.status === 'ANNULLATA'">
          <td class="nowrap" [class.late]="w.overdue">
            @if (w.overdue) {
              <i class="pi pi-exclamation-triangle" pTooltip="Scaduta"></i>
            }
            {{ w.dueDate | date: 'dd/MM/yyyy' | dash }}
          </td>
          <td>
            <strong>{{ w.title }}</strong>
            @if (w.title !== w.type.name || w.position) {
              <div class="muted small">
                @if (w.title !== w.type.name) {
                  <span>{{ w.type.name }}</span>
                }
                @if (w.position) {
                  <span [class.dot]="w.title !== w.type.name"
                    ><a [routerLink]="['/posizioni', w.position.id]">{{
                      w.position.positionNumber
                    }}</a></span
                  >
                }
              </div>
            }
            @if (w.description) {
              <div class="small pre">{{ w.description }}</div>
            }
            @if (w.outcome) {
              <div class="small pre outcome">
                <span class="muted">{{ w.status === 'ANNULLATA' ? 'Motivo:' : 'Esito:' }}</span>
                {{ w.outcome }}
              </div>
            }
          </td>
          @if (showCase()) {
            <td>
              <a class="mono" [routerLink]="['/legale/pratiche', w.legalCase.id]">{{
                w.legalCase.code
              }}</a>
              <div class="muted small">{{ w.client.name }}</div>
            </td>
          }
          <td>{{ w.assignee?.name | dash }}</td>
          <td class="right nowrap">{{ w.minutes ? fmt(w.minutes) : '—' }}</td>
          <td>
            <p-tag [value]="statusLabels[w.status]" [severity]="$any(statusSeverity[w.status])" />
          </td>
          <td class="right nowrap">
            @if (canWrite && w.legalCase.status !== 'CHIUSA') {
              @if (w.status === 'DA_FARE' || w.status === 'IN_CORSO') {
                @if (canLog) {
                  <p-button
                    icon="pi pi-stopwatch"
                    [text]="true"
                    size="small"
                    severity="secondary"
                    ariaLabel="Registra tempo"
                    pTooltip="Registra tempo"
                    (onClick)="logTime(w)"
                  />
                }
                <p-button
                  icon="pi pi-pencil"
                  [text]="true"
                  size="small"
                  severity="secondary"
                  ariaLabel="Modifica"
                  pTooltip="Modifica"
                  (onClick)="edit(w)"
                />
                <p-button
                  icon="pi pi-check"
                  [text]="true"
                  size="small"
                  severity="success"
                  ariaLabel="Completa"
                  pTooltip="Completa con esito"
                  (onClick)="ask(w, 'complete')"
                />
                <p-button
                  icon="pi pi-times"
                  [text]="true"
                  size="small"
                  severity="danger"
                  ariaLabel="Annulla"
                  pTooltip="Annulla"
                  (onClick)="ask(w, 'cancel')"
                />
              } @else {
                <p-button
                  icon="pi pi-replay"
                  [text]="true"
                  size="small"
                  severity="secondary"
                  ariaLabel="Riapri"
                  pTooltip="Riapri"
                  (onClick)="reopen(w)"
                />
              }
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr>
          <td [attr.colspan]="showCase() ? 7 : 6" class="muted empty">{{ emptyText() }}</td>
        </tr>
      </ng-template>
    </p-table>

    <p-dialog
      [header]="
        conclude()?.kind === 'cancel' ? 'Annulla la lavorazione' : 'Completa la lavorazione'
      "
      [visible]="!!conclude()"
      (visibleChange)="!$event && conclude.set(null)"
      [modal]="true"
      [style]="{ width: '34rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <p class="mt-0">
        <strong>{{ conclude()?.work?.title }}</strong>
        <span class="muted">· {{ conclude()?.work?.legalCase?.code }}</span>
      </p>
      <div class="field">
        <label for="lw-outcome">{{ conclude()?.kind === 'cancel' ? 'Motivo *' : 'Esito *' }}</label>
        <textarea
          pTextarea
          id="lw-outcome"
          rows="4"
          [(ngModel)]="text"
          [fluid]="true"
          [placeholder]="
            conclude()?.kind === 'cancel'
              ? 'Perché non va più fatta'
              : 'Es. diffida notificata via PEC il…, il creditore ha risposto…'
          "
        ></textarea>
      </div>
      <ng-template #footer>
        <p-button
          label="Indietro"
          severity="secondary"
          [text]="true"
          (onClick)="conclude.set(null)"
        />
        <p-button
          [label]="conclude()?.kind === 'cancel' ? 'Annulla lavorazione' : 'Completa'"
          icon="pi pi-check"
          [severity]="conclude()?.kind === 'cancel' ? 'danger' : undefined"
          [disabled]="!text.trim()"
          [loading]="busy()"
          (onClick)="submitConclude()"
        />
      </ng-template>
    </p-dialog>

    @if (editing(); as w) {
      <app-legal-work-dialog
        [(visible)]="editOpen"
        [legalCaseId]="w.legalCase.id"
        [work]="w"
        (saved)="changed()"
      />
    }
    <app-work-log-dialog
      [(visible)]="logOpen"
      mode="create"
      [scope]="logScope()"
      [target]="logTarget()"
    />
  `,
  styles: `
    .right {
      text-align: right;
    }
    .nowrap {
      white-space: nowrap;
    }
    .small {
      font-size: 0.85rem;
    }
    .pre {
      white-space: pre-line;
      margin-top: 0.2rem;
    }
    .dot::before {
      content: '·';
      margin: 0 0.35rem;
    }
    .late {
      color: var(--p-red-600);
      font-weight: 600;
    }
    .late i {
      margin-right: 0.2rem;
    }
    .closed td {
      opacity: 0.75;
    }
    .outcome {
      border-left: 3px solid var(--p-surface-300);
      padding-left: 0.5rem;
    }
    .empty {
      padding: 1.5rem 0;
      text-align: center;
    }
    .mt-0 {
      margin-top: 0;
    }
  `,
})
export class LegalWorksList {
  private readonly api = inject(LegalApi);
  private readonly messages = inject(MessageService);
  private readonly timer = inject(WorkTimerService);
  private readonly auth = inject(AuthService);
  protected readonly canWrite = this.auth.can('legal.write');
  protected readonly canLog = this.auth.can('worklogs.write');

  readonly query = input.required<LegalWorksQuery>();
  readonly showCase = input(false);
  readonly emptyText = input('Nessuna lavorazione.');
  /** Dopo ogni modifica (lo stato della pratica può cambiare). */
  readonly updated = output<void>();

  protected readonly rows = 25;
  protected readonly statusLabels = LEGAL_WORK_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = LEGAL_WORK_STATUS_SEVERITY as Record<string, string>;
  protected readonly items = signal<LegalWorkItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly conclude = signal<Conclude | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly editing = signal<LegalWorkItem | null>(null);
  protected readonly logging = signal<LegalWorkItem | null>(null);
  protected readonly logScope = computed(() =>
    this.logging() ? { legalWorkId: this.logging()!.id } : {},
  );
  protected readonly logTarget = computed(() => {
    const w = this.logging();
    return w ? `${w.legalCase.code} · ${w.title}` : null;
  });
  protected editOpen = false;
  protected logOpen = false;
  protected text = '';
  private first = 0;

  constructor() {
    effect(() => {
      this.query();
      this.timer.version();
      untracked(() => this.reload());
    });
  }

  protected onLazy(e: TableLazyLoadEvent) {
    this.first = e.first ?? 0;
    this.fetch();
  }

  /** Ricarica la pagina corrente. */
  reload() {
    this.fetch();
  }

  private fetch() {
    this.loading.set(true);
    this.api
      .works({ ...this.query(), page: Math.floor(this.first / this.rows) + 1, pageSize: this.rows })
      .subscribe({
        next: (p) => {
          this.items.set(p.items);
          this.total.set(p.total);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected changed() {
    this.reload();
    this.updated.emit();
  }

  protected edit(w: LegalWorkItem) {
    this.editing.set(w);
    this.editOpen = true;
  }

  protected logTime(w: LegalWorkItem) {
    this.logging.set(w);
    this.logOpen = true;
  }

  protected ask(work: LegalWorkItem, kind: Conclude['kind']) {
    this.text = '';
    this.error.set(null);
    this.conclude.set({ work, kind });
  }

  protected submitConclude() {
    const c = this.conclude()!;
    const req =
      c.kind === 'complete'
        ? this.api.completeWork(c.work.id, this.text.trim())
        : this.api.cancelWork(c.work.id, this.text.trim());
    this.busy.set(true);
    req.subscribe({
      next: () => {
        this.busy.set(false);
        this.conclude.set(null);
        this.messages.add({
          severity: 'success',
          summary: c.kind === 'complete' ? 'Lavorazione completata' : 'Lavorazione annullata',
          detail: c.work.title,
        });
        this.changed();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected reopen(w: LegalWorkItem) {
    this.api.reopenWork(w.id).subscribe({
      next: () => {
        this.messages.add({
          severity: 'success',
          summary: 'Lavorazione riaperta',
          detail: w.title,
        });
        this.changed();
      },
      error: (e) =>
        this.messages.add({
          severity: 'warn',
          summary: 'Non riaperta',
          detail: apiErrorMessage(e),
        }),
    });
  }

  protected fmt(m: number) {
    return duration(m);
  }
}
