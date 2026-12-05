import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import { AgendaApi } from '../core/api/agenda.api';
import { AgendaCountersService } from '../core/api/agenda-counters.service';
import { AGENDA_RULE_LABELS, AGENDA_STATUS_LABELS, DEPARTMENT_LABELS } from '../core/api/labels';
import type { AgendaTaskItem } from '../core/api/models';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { AgendaTaskDialog } from './agenda-task-dialog';
import { PositionRef } from './position-ref';

type Group = { day: string; label: string; late: boolean; items: AgendaTaskItem[] };

const dayLabel = (iso: string, today: string) => {
  const d = new Date(`${iso}T12:00:00`);
  const t = new Date(`${today}T12:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  const long = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  if (diff === 0) return `Oggi, ${long}`;
  if (diff === 1) return `Domani, ${long}`;
  if (diff === -1) return `Ieri, ${long}`;
  return long.charAt(0).toUpperCase() + long.slice(1);
};
export const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());

/** Attività raggruppate per giorno, con le azioni: fatta (con esito facoltativo), modifica, annulla, riapri. */
@Component({
  selector: 'app-agenda-list',
  imports: [DatePipe, FormsModule, RouterLink, Button, Dialog, Message, Tag, Textarea, Tooltip, AgendaTaskDialog, PositionRef],
  template: `
    @for (g of groups(); track g.day) {
      @if (grouped()) {
        <h4 class="day" [class.late]="g.late">
          @if (g.late) {
            <i class="pi pi-exclamation-circle"></i>
          }
          {{ g.label }}
        </h4>
      }
      <ul class="tasks">
        @for (t of g.items; track t.id) {
          <li class="task" [class.closed]="t.status !== 'APERTA'" [class.high]="t.priority === 'ALTA' && t.status === 'APERTA'">
            <p-button
              [icon]="t.status === 'COMPLETATA' ? 'pi pi-check-circle' : t.status === 'ANNULLATA' ? 'pi pi-ban' : 'pi pi-circle'"
              [rounded]="true"
              [text]="true"
              [severity]="t.status === 'COMPLETATA' ? 'success' : 'secondary'"
              [disabled]="!t.canEdit || t.status !== 'APERTA'"
              (onClick)="openConclude(t, 'complete')"
              [pTooltip]="t.status === 'APERTA' ? 'Segna come fatta' : statusLabels[t.status]"
              ariaLabel="Segna come fatta"
            />
            <div class="body">
              <div class="title">
                @if (t.dueTime) {
                  <span class="time">{{ t.dueTime }}</span>
                }
                <span>{{ t.title }}</span>
                @if (t.priority === 'ALTA') {
                  <p-tag value="Alta" severity="danger" class="sm" />
                }
                @if (t.autoRule) {
                  <p-tag [value]="ruleLabels[t.autoRule]" severity="secondary" icon="pi pi-bolt" class="sm" pTooltip="Creata in automatico: si chiude da sola quando non serve più" />
                }
                @if (!showDate()) {
                } @else if (!grouped() && t.overdue) {
                  <span class="late small">scaduta il {{ t.dueDate | date: 'dd/MM/yyyy' }}</span>
                } @else if (!grouped()) {
                  <span class="muted small">{{ t.dueDate | date: 'dd/MM/yyyy' }}</span>
                }
              </div>
              <div class="meta">
                <span><i class="pi pi-user"></i> {{ t.assignee?.name ?? 'Reparto ' + (t.department ? deps[t.department] : '') }}</span>
                @if (t.client && showClient()) {
                  <a [routerLink]="['/clienti', t.client.id]">{{ t.client.name }}</a>
                }
                @if (t.position) {
                  <app-position-ref [position]="t.position" />
                } @else if (t.contract) {
                  <a class="mono" [routerLink]="['/contratti', t.contract.id]">{{ t.contract.number }}</a>
                }
                @if (t.legalCase) {
                  <a class="mono" [routerLink]="['/legale/pratiche', t.legalCase.id]">{{ t.legalCase.code }}</a>
                }
                @if (t.link) {
                  <a [routerLink]="path(t.link)" [queryParams]="query(t.link)"><i class="pi pi-arrow-up-right"></i> Apri</a>
                }
              </div>
              @if (t.description) {
                <div class="desc muted">{{ t.description }}</div>
              }
              @if (t.status !== 'APERTA') {
                <div class="outcome small">
                  {{ statusLabels[t.status] }}
                  @if (t.completedAt) {
                    il {{ t.completedAt | date: 'dd/MM/yyyy HH:mm' }}
                  }
                  @if (t.completedBy) {
                    da {{ t.completedBy.name }}
                  }
                  @if (t.outcome) {
                    — {{ t.outcome }}
                  }
                </div>
              }
            </div>
            @if (t.canEdit) {
              <div class="actions">
                @if (t.status === 'APERTA') {
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary" (onClick)="edit(t)" pTooltip="Modifica" ariaLabel="Modifica" />
                  <p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" (onClick)="openConclude(t, 'cancel')" pTooltip="Annulla" ariaLabel="Annulla" />
                } @else {
                  <p-button icon="pi pi-replay" [text]="true" [rounded]="true" severity="secondary" (onClick)="reopen(t)" pTooltip="Riapri" ariaLabel="Riapri" />
                }
              </div>
            }
          </li>
        }
      </ul>
    } @empty {
      <p class="muted empty">{{ emptyText() }}</p>
    }

    <app-agenda-task-dialog [(visible)]="editing" [task]="current()" (saved)="changed.emit()" />

    <p-dialog
      [header]="conclude()?.kind === 'cancel' ? 'Annulla attività' : 'Attività fatta'"
      [visible]="!!conclude()"
      (visibleChange)="!$event && conclude.set(null)"
      [modal]="true"
      [style]="{ width: '30rem' }"
      [draggable]="false"
    >
      @if (concludeError()) {
        <p-message severity="error" class="mb-3">{{ concludeError() }}</p-message>
      }
      <p class="mt-0"><strong>{{ conclude()?.task?.title }}</strong></p>
      <label for="ag-out" class="block mb-2">{{ conclude()?.kind === 'cancel' ? 'Motivo *' : 'Esito (facoltativo)' }}</label>
      <textarea pTextarea id="ag-out" rows="3" [(ngModel)]="note" [fluid]="true"></textarea>
      <ng-template #footer>
        <p-button label="Indietro" severity="secondary" [text]="true" (onClick)="conclude.set(null)" />
        <p-button
          [label]="conclude()?.kind === 'cancel' ? 'Annulla attività' : 'Fatta'"
          [severity]="conclude()?.kind === 'cancel' ? 'danger' : undefined"
          icon="pi pi-check"
          [disabled]="conclude()?.kind === 'cancel' && !note.trim()"
          [loading]="busy()"
          (onClick)="submitConclude()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .day { margin: 1.25rem 0 0.5rem; font-size: 0.95rem; }
    .day:first-child { margin-top: 0; }
    .tasks { list-style: none; margin: 0; padding: 0; }
    .task {
      display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.5rem 0.25rem;
      border-bottom: 1px solid var(--p-content-border-color);
    }
    .task.high { box-shadow: inset 3px 0 0 var(--p-red-500); }
    .task.closed .title > span:not(.time) { text-decoration: line-through; color: var(--p-text-muted-color); }
    .body { flex: 1; min-width: 0; padding-top: 0.45rem; }
    .title { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; font-weight: 500; }
    .time { font-variant-numeric: tabular-nums; color: var(--p-primary-color); font-weight: 600; }
    .meta { display: flex; gap: 0.9rem; flex-wrap: wrap; margin-top: 0.2rem; font-size: 0.85rem; color: var(--p-text-muted-color); align-items: baseline; }
    .meta i { font-size: 0.75rem; }
    .desc { white-space: pre-line; font-size: 0.85rem; margin-top: 0.25rem; }
    .outcome { margin-top: 0.25rem; color: var(--p-text-muted-color); }
    .actions { display: flex; white-space: nowrap; }
    .late { color: var(--p-red-600); }
    .small { font-size: 0.8rem; }
    .empty { margin: 0.5rem 0; }
    :host ::ng-deep .sm .p-tag { font-size: 0.7rem; padding: 0.1rem 0.4rem; }
  `,
})
export class AgendaList {
  private readonly api = inject(AgendaApi);
  private readonly counters = inject(AgendaCountersService);
  private readonly messages = inject(MessageService);

  readonly tasks = input.required<AgendaTaskItem[]>();
  /** Raggruppa per giorno (agenda); altrimenti mostra la data su ogni riga (scheda cliente). */
  readonly grouped = input(true);
  readonly showClient = input(true);
  /** Senza raggruppamento: data su ogni riga (no nel calendario, dove il giorno è già scelto). */
  readonly showDate = input(true);
  readonly emptyText = input('Nessuna attività.');
  readonly changed = output<void>();

  protected readonly statusLabels = AGENDA_STATUS_LABELS;
  protected readonly ruleLabels = AGENDA_RULE_LABELS;
  protected readonly deps = DEPARTMENT_LABELS;

  protected readonly groups = computed<Group[]>(() => {
    const today = todayIso();
    const list = this.tasks();
    if (!this.grouped()) return list.length ? [{ day: 'all', label: '', late: false, items: list }] : [];
    const map = new Map<string, AgendaTaskItem[]>();
    for (const t of list) {
      // Le scadute aperte finiscono tutte in testa, sotto "Scadute".
      const key = t.overdue ? 'late' : t.dueDate;
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()].map(([day, items]) =>
      day === 'late'
        ? { day, label: `Scadute (${items.length})`, late: true, items }
        : { day, label: dayLabel(day, today), late: false, items },
    );
  });

  protected readonly current = signal<AgendaTaskItem | null>(null);
  protected editing = false;
  protected readonly conclude = signal<{ task: AgendaTaskItem; kind: 'complete' | 'cancel' } | null>(null);
  protected readonly concludeError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected note = '';

  protected path(link: string) {
    return link.split('?')[0];
  }

  protected query(link: string) {
    const q = link.split('?')[1];
    return q ? Object.fromEntries(new URLSearchParams(q)) : {};
  }

  protected edit(t: AgendaTaskItem) {
    this.current.set(t);
    this.editing = true;
  }

  protected openConclude(t: AgendaTaskItem, kind: 'complete' | 'cancel') {
    this.note = '';
    this.concludeError.set(null);
    this.conclude.set({ task: t, kind });
  }

  protected submitConclude() {
    const c = this.conclude();
    if (!c) return;
    const note = this.note.trim();
    this.busy.set(true);
    (c.kind === 'cancel' ? this.api.cancel(c.task.id, note) : this.api.complete(c.task.id, note || null)).subscribe({
      next: () => {
        this.busy.set(false);
        this.conclude.set(null);
        this.counters.refresh();
        this.changed.emit();
      },
      error: (e) => {
        this.busy.set(false);
        this.concludeError.set(apiErrorMessage(e));
      },
    });
  }

  protected reopen(t: AgendaTaskItem) {
    this.api.reopen(t.id).subscribe({
      next: () => {
        this.counters.refresh();
        this.changed.emit();
      },
      error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
    });
  }
}
