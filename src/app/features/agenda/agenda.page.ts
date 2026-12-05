import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { SelectButton } from 'primeng/selectbutton';
import { AgendaApi, type AgendaQuery } from '../../core/api/agenda.api';
import type { AgendaTaskItem } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { AgendaList, todayIso } from '../../shared/agenda-list';
import { AgendaTaskDialog } from '../../shared/agenda-task-dialog';
import { PageHeader } from '../../shared/page-header';

type View = 'pending' | 'week' | 'month';
type Scope = 'mine' | 'department' | 'all';
type Cell = { iso: string; day: number; inMonth: boolean; today: boolean; tasks: AgendaTaskItem[] };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T12:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

/** Agenda dell'operatore: da fare oggi (e scadute), i prossimi 7 giorni, o il mese in calendario. */
@Component({
  selector: 'app-agenda',
  imports: [FormsModule, Button, SelectButton, PageHeader, AgendaList, AgendaTaskDialog],
  template: `
    <app-page-header title="Agenda" subtitle="Attività tue e del tuo reparto, comprese quelle create in automatico">
      @if (canRunRules) {
        <p-button label="Aggiorna automatiche" icon="pi pi-bolt" severity="secondary" [text]="true" [loading]="running()" (onClick)="runRules()" />
      }
      @if (canWrite) {
        <p-button label="Nuova attività" icon="pi pi-plus" (onClick)="create(null)" />
      }
    </app-page-header>

    <div class="panel">
      <div class="toolbar">
        <p-selectbutton [options]="viewOptions" optionLabel="label" optionValue="value" [ngModel]="view()" (ngModelChange)="view.set($event)" [allowEmpty]="false" />
        <p-selectbutton [options]="scopeOptions" optionLabel="label" optionValue="value" [ngModel]="scope()" (ngModelChange)="scope.set($event)" [allowEmpty]="false" />
        @if (view() === 'month') {
          <div class="month-nav">
            <p-button icon="pi pi-chevron-left" [text]="true" [rounded]="true" severity="secondary" (onClick)="shiftMonth(-1)" ariaLabel="Mese precedente" />
            <span class="month rd-display">{{ monthLabel() }}</span>
            <p-button icon="pi pi-chevron-right" [text]="true" [rounded]="true" severity="secondary" (onClick)="shiftMonth(1)" ariaLabel="Mese successivo" />
            <p-button label="Oggi" severity="secondary" [outlined]="true" size="small" (onClick)="goToday()" />
          </div>
        }
      </div>

      @if (view() === 'month') {
        <div class="calendar">
          @for (w of weekdays; track w) {
            <div class="wd">{{ w }}</div>
          }
          @for (c of cells(); track c.iso) {
            <button type="button" class="cell" [class.out]="!c.inMonth" [class.today]="c.today" [class.selected]="c.iso === selected()" (click)="selected.set(c.iso)">
              <span class="num">{{ c.day }}</span>
              @for (t of c.tasks.slice(0, 3); track t.id) {
                <span class="chip" [class.done]="t.status !== 'APERTA'" [class.high]="t.priority === 'ALTA'" [class.late]="t.overdue" [title]="t.title">
                  @if (t.dueTime) {
                    {{ t.dueTime }}
                  }
                  {{ t.title }}
                </span>
              }
              @if (c.tasks.length > 3) {
                <span class="more">+{{ c.tasks.length - 3 }} altre</span>
              }
            </button>
          }
        </div>
        <div class="day-head">
          <h3>{{ selectedLabel() }}</h3>
          @if (canWrite) {
            <p-button label="Aggiungi" icon="pi pi-plus" size="small" [text]="true" (onClick)="create(selected())" />
          }
        </div>
        <app-agenda-list [tasks]="selectedTasks()" [grouped]="false" [showDate]="false" emptyText="Niente in agenda per questo giorno." (changed)="load()" />
      } @else {
        <app-agenda-list
          class="mt-3 block"
          [tasks]="tasks()"
          [emptyText]="view() === 'pending' ? 'Niente da fare per oggi: nessuna attività scaduta o in scadenza.' : 'Nessuna attività nei prossimi 7 giorni.'"
          (changed)="load()"
        />
      }
    </div>

    <app-agenda-task-dialog [(visible)]="creating" [defaultDate]="newDate()" (saved)="load()" />
  `,
  styles: `
    .toolbar { display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center; }
    .month-nav { display: flex; align-items: center; gap: 0.25rem; margin-left: auto; }
    .month { min-width: 11rem; text-align: center; font-size: 1.1rem; text-transform: capitalize; }
    .block { display: block; }
    .calendar {
      display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); margin-top: 1rem;
      border-top: 1px solid var(--p-content-border-color); border-left: 1px solid var(--p-content-border-color);
    }
    .wd {
      padding: 0.4rem; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--p-text-muted-color);
      border-right: 1px solid var(--p-content-border-color); border-bottom: 1px solid var(--p-content-border-color);
    }
    .cell {
      all: unset; box-sizing: border-box; cursor: pointer; min-height: 6.5rem; padding: 0.3rem; display: flex; flex-direction: column; gap: 0.15rem;
      border-right: 1px solid var(--p-content-border-color); border-bottom: 1px solid var(--p-content-border-color); overflow: hidden;
    }
    .cell:hover { background: var(--p-content-hover-background); }
    .cell.out { color: var(--p-text-muted-color); background: var(--p-content-hover-background); opacity: 0.7; }
    .cell.selected { box-shadow: inset 0 0 0 2px var(--p-primary-color); }
    .num { font-size: 0.8rem; font-weight: 600; align-self: flex-end; width: 1.6rem; height: 1.6rem; display: grid; place-items: center; border-radius: 50%; }
    .cell.today .num { background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
    .chip {
      font-size: 0.72rem; line-height: 1.25; padding: 0.1rem 0.35rem; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      background: var(--p-primary-50); color: var(--p-primary-700); border-left: 3px solid var(--p-primary-400);
    }
    .chip.high { border-left-color: var(--p-red-500); }
    .chip.late { background: var(--p-red-50); color: var(--p-red-700); }
    .chip.done { background: transparent; color: var(--p-text-muted-color); text-decoration: line-through; border-left-color: var(--p-content-border-color); }
    .more { font-size: 0.7rem; color: var(--p-text-muted-color); }
    .day-head { display: flex; justify-content: space-between; align-items: center; margin: 1.25rem 0 0.25rem; }
    .day-head h3 { margin: 0; font-size: 1.05rem; }
  `,
})
export class AgendaPage {
  private readonly api = inject(AgendaApi);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  protected readonly canWrite = this.auth.can('agenda.write');
  protected readonly canRunRules = this.auth.can('jobs.run');
  protected readonly viewOptions = [
    { label: 'Oggi e scadute', value: 'pending' },
    { label: 'Prossimi 7 giorni', value: 'week' },
    { label: 'Calendario', value: 'month' },
  ];
  protected readonly scopeOptions = [
    { label: 'Mie', value: 'mine' },
    { label: 'Del reparto', value: 'department' },
    ...(this.auth.can('agenda.manage') ? [{ label: 'Tutti', value: 'all' }] : []),
  ];
  protected readonly weekdays = WEEKDAYS;

  protected readonly view = signal<View>('pending');
  protected readonly scope = signal<Scope>('mine');
  /** Primo giorno del mese mostrato. */
  protected readonly month = signal(todayIso().slice(0, 8) + '01');
  protected readonly selected = signal(todayIso());
  protected readonly tasks = signal<AgendaTaskItem[]>([]);
  protected readonly running = signal(false);
  protected creating = false;
  protected readonly newDate = signal<string | null>(null);

  protected readonly monthLabel = computed(() => new Date(`${this.month()}T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }));

  /** Settimane intere (da lunedì) che coprono il mese. */
  private readonly range = computed(() => {
    const first = new Date(`${this.month()}T12:00:00`);
    const start = addDays(this.month(), -((first.getDay() + 6) % 7));
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const end = addDays(iso(last), 6 - ((last.getDay() + 6) % 7));
    return { start, end };
  });

  protected readonly cells = computed<Cell[]>(() => {
    const { start, end } = this.range();
    const today = todayIso();
    const m = this.month().slice(0, 7);
    const byDay = new Map<string, AgendaTaskItem[]>();
    for (const t of this.tasks()) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t]);
    const out: Cell[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      out.push({ iso: d, day: Number(d.slice(8)), inMonth: d.startsWith(m), today: d === today, tasks: byDay.get(d) ?? [] });
    }
    return out;
  });

  protected readonly selectedTasks = computed(() => this.tasks().filter((t) => t.dueDate === this.selected()));
  protected readonly selectedLabel = computed(() => {
    const s = new Date(`${this.selected()}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  });

  constructor() {
    effect(() => this.load());
  }

  load() {
    const view = this.view();
    const q: AgendaQuery = { scope: this.scope() };
    if (view === 'pending') q.pending = true;
    else if (view === 'week') Object.assign(q, { from: todayIso(), to: addDays(todayIso(), 7), status: 'APERTA' });
    else Object.assign(q, { from: this.range().start, to: this.range().end });
    this.api.list(q).subscribe({
      next: (list) => this.tasks.set(list),
      error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
    });
  }

  protected shiftMonth(n: number) {
    const d = new Date(`${this.month()}T12:00:00`);
    d.setMonth(d.getMonth() + n, 1);
    this.month.set(iso(d));
    this.selected.set(iso(d));
  }

  protected goToday() {
    this.month.set(todayIso().slice(0, 8) + '01');
    this.selected.set(todayIso());
  }

  protected create(day: string | null) {
    this.newDate.set(day);
    this.creating = true;
  }

  protected runRules() {
    this.running.set(true);
    this.api.runRules().subscribe({
      next: (s) => {
        this.running.set(false);
        this.messages.add({ severity: 'success', summary: 'Attività automatiche aggiornate', detail: `${s.created} nuove, ${s.closed} chiuse` });
        this.load();
      },
      error: (e) => {
        this.running.set(false);
        this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) });
      },
    });
  }
}
