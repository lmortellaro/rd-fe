import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { TableModule, type TableLazyLoadEvent } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { AuthService } from '../core/auth/auth.service';
import type { WorkLog, WorkScope } from '../core/api/models';
import { WorkLogsApi } from '../core/api/work-logs.api';
import { WorkTimerService, clock, duration } from '../core/api/work-timer.service';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { WorkLogDialog, type WorkLogDialogMode } from './work-log-dialog';
import { PositionRef } from './position-ref';

/** Scheda "Lavorazioni" di cliente, contratto o posizione: tempo totale, elenco, timer e inserimento. */
@Component({
  selector: 'app-work-logs-panel',
  imports: [PositionRef, DatePipe, RouterLink, Button, TableModule, Tag, Tooltip, WorkLogDialog],
  template: `
    <div class="head">
      <div class="total">
        <span class="muted">Tempo lavorato</span>
        <strong class="rd-display">{{ fmt(totalMinutes()) }}</strong>
        <span class="muted"
          >· {{ total() }} {{ total() === 1 ? 'lavorazione' : 'lavorazioni' }}</span
        >
      </div>
      @if (canWrite()) {
        <div class="actions">
          @if (runningHere(); as r) {
            <p-button
              [label]="'Ferma · ' + clockOf(timer.elapsed())"
              icon="pi pi-stop-circle"
              severity="danger"
              (onClick)="stop()"
              [loading]="stopping()"
            />
          } @else {
            <span [pTooltip]="startBlocked() ?? undefined" tooltipPosition="top">
              <p-button
                label="Avvia timer"
                icon="pi pi-play"
                [outlined]="true"
                [disabled]="!!startBlocked()"
                (onClick)="openDialog('start')"
              />
            </span>
          }
          <span [pTooltip]="readonlyReason() ?? undefined" tooltipPosition="top">
            <p-button
              label="Registra lavorazione"
              icon="pi pi-plus"
              [disabled]="!!readonlyReason()"
              (onClick)="openDialog('create')"
            />
          </span>
        </div>
      }
    </div>

    <p-table
      [value]="items()"
      [lazy]="true"
      [paginator]="total() > rows"
      [rows]="rows"
      [totalRecords]="total()"
      (onLazyLoad)="load($event)"
      size="small"
      [rowHover]="true"
      [loading]="loading()"
    >
      <ng-template #header>
        <tr>
          <th style="width: 9rem">Quando</th>
          <th>Attività</th>
          @if (showWhere()) {
            <th>Su</th>
          }
          <th>Operatore</th>
          <th class="right" style="width: 8rem">Durata</th>
          <th style="width: 6rem"></th>
        </tr>
      </ng-template>
      <ng-template #body let-l>
        <tr>
          <td class="nowrap">{{ l.startedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td>
            {{ l.activityType.name }}
            @if (l.description) {
              <div class="muted desc">{{ l.description }}</div>
            }
          </td>
          @if (showWhere()) {
            <td>
              @if (l.legalWork && !scope().legalCaseId) {
                <a [routerLink]="['/legale/pratiche', l.legalCase.id]">{{ l.legalCase.code }}</a>
                <div class="muted desc">{{ l.legalWork.title }}</div>
              } @else if (l.legalWork) {
                {{ l.legalWork.title }}
                @if (l.position) {
                  <div class="muted desc">{{ l.position.code }} · {{ l.position.positionNumber }}</div>
                }
              } @else if (l.legalCase && !scope().legalCaseId) {
                <a [routerLink]="['/legale/pratiche', l.legalCase.id]">{{ l.legalCase.code }}</a>
              } @else if (l.legalCase) {
                <span class="muted">Pratica</span>
              } @else if (l.position) {
                <app-position-ref [position]="l.position" />
              } @else if (l.contract) {
                <a [routerLink]="['/contratti', l.contract.id]">{{ l.contract.number }}</a>
              } @else {
                <span class="muted">Cliente</span>
              }
            </td>
          }
          <td>{{ l.user.name }}</td>
          <td class="right nowrap">
            @if (l.running) {
              <p-tag value="In corso" severity="warn" />
            } @else {
              {{ fmt(l.minutes) }}
            }
          </td>
          <td class="right nowrap">
            @if (l.canEdit) {
              <p-button
                icon="pi pi-pencil"
                [text]="true"
                size="small"
                severity="secondary"
                ariaLabel="Modifica"
                pTooltip="Modifica"
                (onClick)="openDialog('edit', l)"
              />
              @if (!l.running) {
                <p-button
                  icon="pi pi-trash"
                  [text]="true"
                  size="small"
                  severity="danger"
                  ariaLabel="Elimina"
                  pTooltip="Elimina"
                  (onClick)="remove(l)"
                />
              }
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr>
          <td colspan="6" class="muted empty">Nessuna lavorazione registrata.</td>
        </tr>
      </ng-template>
    </p-table>

    <app-work-log-dialog
      [(visible)]="dialogOpen"
      [mode]="dialogMode()"
      [scope]="scope()"
      [target]="target()"
      [log]="editing()"
      (saved)="reload()"
    />
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.75rem;
    }
    .total {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
    }
    .total strong {
      font-size: 1.5rem;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .desc {
      font-size: 0.85rem;
      white-space: pre-wrap;
    }
    .right {
      text-align: right;
    }
    .nowrap {
      white-space: nowrap;
    }
    .empty {
      padding: 1.5rem 0;
      text-align: center;
    }
  `,
})
export class WorkLogsPanel {
  private readonly api = inject(WorkLogsApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  protected readonly timer = inject(WorkTimerService);

  readonly scope = input.required<WorkScope>();
  readonly target = input<string | null>(null);
  /** Motivo per cui non si registrano lavorazioni (es. contratto sospeso); null = si può. */
  readonly readonlyReason = input<string | null>(null);

  protected readonly rows = 20;
  protected readonly items = signal<WorkLog[]>([]);
  protected readonly total = signal(0);
  protected readonly totalMinutes = signal(0);
  protected readonly loading = signal(false);
  protected readonly stopping = signal(false);
  protected readonly dialogOpen = signal(false);
  protected readonly dialogMode = signal<WorkLogDialogMode>('create');
  protected readonly editing = signal<WorkLog | null>(null);
  private first = 0;

  protected readonly canWrite = computed(() => this.auth.can('worklogs.write'));
  /** La colonna "Su" serve solo quando l'elenco mescola cliente, contratti e posizioni. */
  protected readonly showWhere = computed(
    () => !this.scope().positionId && !this.scope().legalWorkId,
  );
  protected readonly runningHere = computed(() => {
    const r = this.timer.running();
    const s = this.scope();
    if (!r) return null;
    const same = s.legalWorkId
      ? r.legalWork?.id === s.legalWorkId
      : s.legalCaseId
        ? r.legalCase?.id === s.legalCaseId && !r.legalWork
        : s.positionId
          ? r.position?.id === s.positionId
          : s.contractId
            ? r.contract?.id === s.contractId && !r.position
            : r.client.id === s.clientId && !r.contract;
    return same ? r : null;
  });
  protected readonly startBlocked = computed(() => {
    if (this.readonlyReason()) return this.readonlyReason();
    const r = this.timer.running();
    return r
      ? `Hai già un timer avviato su ${r.position?.code ?? r.contract?.number ?? r.client.name}: fermalo dalla barra in alto`
      : null;
  });

  constructor() {
    effect(() => {
      this.timer.version();
      this.scope();
      untracked(() => this.reload());
    });
  }

  protected load(e: TableLazyLoadEvent) {
    this.first = e.first ?? 0;
    this.fetch();
  }

  protected reload() {
    this.fetch();
  }

  private fetch() {
    this.loading.set(true);
    this.api
      .list({ ...this.scope(), page: Math.floor(this.first / this.rows) + 1, pageSize: this.rows })
      .subscribe({
        next: (p) => {
          this.items.set(p.items);
          this.total.set(p.total);
          this.totalMinutes.set(p.totalMinutes);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected openDialog(mode: WorkLogDialogMode, log: WorkLog | null = null) {
    this.dialogMode.set(mode);
    this.editing.set(log);
    this.dialogOpen.set(true);
  }

  protected stop() {
    this.stopping.set(true);
    this.timer.stop().subscribe({
      next: (l) => {
        this.stopping.set(false);
        this.messages.add({
          severity: 'success',
          summary: 'Timer fermato',
          detail: `${l.activityType.name}: ${duration(l.minutes)}`,
        });
      },
      error: (e) => {
        this.stopping.set(false);
        this.messages.add({
          severity: 'warn',
          summary: 'Timer non fermato',
          detail: apiErrorMessage(e),
        });
      },
    });
  }

  protected remove(l: WorkLog) {
    this.confirm.confirm({
      header: 'Eliminare la lavorazione?',
      message: `${l.activityType.name} del ${new Date(l.startedAt).toLocaleDateString('it-IT')} (${duration(l.minutes)}).`,
      acceptLabel: 'Elimina',
      rejectLabel: 'Annulla',
      acceptButtonProps: { severity: 'danger' },
      accept: () =>
        this.api.remove(l.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Lavorazione eliminata' });
            this.timer.touched();
          },
          error: (e) =>
            this.messages.add({
              severity: 'warn',
              summary: 'Non eliminata',
              detail: apiErrorMessage(e),
            }),
        }),
    });
  }

  protected fmt(m: number | null) {
    return duration(m);
  }

  protected clockOf(s: number) {
    return clock(s);
  }
}
