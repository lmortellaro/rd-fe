import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AdminApi } from '../core/api/admin.api';
import { AgendaApi } from '../core/api/agenda.api';
import { AgendaCountersService } from '../core/api/agenda-counters.service';
import { AGENDA_PRIORITY_LABELS, DEPARTMENT_LABELS } from '../core/api/labels';
import type { AgendaPriority, AgendaTaskItem, Department } from '../core/api/models';
import { AuthService } from '../core/auth/auth.service';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { fromIsoDate, toIsoDate } from './dates';

/** Oggetto a cui legare una nuova attività (dalla scheda cliente, contratto, posizione o pratica). */
export interface AgendaLinks {
  clientId?: string | null;
  contractId?: string | null;
  positionId?: string | null;
  legalCaseId?: string | null;
  /** Mostrato nel dialogo: "Ferrari Anna · C3-K1-P1". */
  label?: string;
}

type Option = { label: string; value: string };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Nuova attività in agenda, o modifica di una aperta. */
@Component({
  selector: 'app-agenda-task-dialog',
  imports: [DatePipe, FormsModule, Button, DatePicker, Dialog, InputText, Message, Select, SelectButton, Textarea, ToggleSwitch],
  template: `
    <p-dialog
      [header]="task() ? 'Modifica attività' : 'Nuova attività'"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: '36rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      @if (linkLabel()) {
        <p class="muted mt-0"><i class="pi pi-link"></i> {{ linkLabel() }}</p>
      }
      <div class="form-grid">
        <div class="field">
          <label for="ag-title">Cosa fare *</label>
          <input pInputText id="ag-title" [(ngModel)]="title" placeholder="Es. Richiamare il cliente per le buste paga" />
        </div>
        <div class="field span-6">
          <label for="ag-date">Giorno *</label>
          <p-datepicker inputId="ag-date" [(ngModel)]="date" dateFormat="dd/mm/yy" [showIcon]="true" [fluid]="true" appendTo="body" />
        </div>
        <div class="field span-6">
          <label for="ag-time">Ora</label>
          <input pInputText id="ag-time" [(ngModel)]="time" placeholder="HH:MM (facoltativa)" maxlength="5" />
        </div>
        <div class="field span-6">
          <label for="ag-who">Per chi</label>
          <p-select
            inputId="ag-who"
            [options]="who()"
            optionLabel="label"
            optionValue="value"
            [(ngModel)]="assignee"
            [filter]="true"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field span-6">
          <label>Priorità</label>
          <p-selectbutton [options]="priorities" optionLabel="label" optionValue="value" [(ngModel)]="priority" [allowEmpty]="false" />
        </div>
        @if (hasClient() && canWhatsapp) {
          <div class="field wa">
            <div class="toggle-row">
              <p-toggleswitch inputId="ag-wa" [(ngModel)]="whatsappNotify" />
              <label for="ag-wa"><i class="pi pi-whatsapp"></i> Avvisa il cliente su WhatsApp</label>
            </div>
            <small class="muted">
              Appuntamento col cliente: conferma subito (e di nuovo se cambi giorno o ora) e promemoria il giorno prima.
              @if (task()?.whatsapp?.noticeSentAt; as at) {
                Ultimo avviso {{ at | date: 'dd/MM HH:mm' }}.
              }
              @if (task()?.whatsapp?.reminderSentAt; as at) {
                Promemoria inviato {{ at | date: 'dd/MM HH:mm' }}.
              }
            </small>
          </div>
        }
        <div class="field">
          <label for="ag-desc">Note</label>
          <textarea pTextarea id="ag-desc" rows="3" [(ngModel)]="description" [fluid]="true"></textarea>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="task() ? 'Salva' : 'Aggiungi'" icon="pi pi-check" [disabled]="!title.trim() || !date" [loading]="busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .toggle-row { display: flex; align-items: center; gap: 0.6rem; }
    .toggle-row label { font-weight: 500; }
    .wa .pi-whatsapp { color: var(--p-green-600); }
  `,
})
export class AgendaTaskDialog {
  private readonly api = inject(AgendaApi);
  private readonly admin = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly counters = inject(AgendaCountersService);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  /** null = nuova attività. */
  readonly task = input<AgendaTaskItem | null>(null);
  readonly links = input<AgendaLinks | null>(null);
  /** Giorno proposto per una nuova attività (dal calendario). */
  readonly defaultDate = input<string | null>(null);
  readonly saved = output<AgendaTaskItem>();

  protected readonly priorities = (['BASSA', 'NORMALE', 'ALTA'] as AgendaPriority[]).map((v) => ({ label: AGENDA_PRIORITY_LABELS[v], value: v }));
  protected readonly who = signal<Option[]>([]);
  protected readonly linkLabel = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected title = '';
  protected description = '';
  protected date: Date | null = null;
  protected time = '';
  protected priority: AgendaPriority = 'NORMALE';
  protected whatsappNotify = false;
  protected readonly hasClient = signal(false);
  protected readonly canWhatsapp = this.auth.can('whatsapp.use');
  /** `user:<id>` oppure `dep:<reparto>`. */
  protected assignee = '';

  constructor() {
    this.admin.userOptions().subscribe((list) => {
      const me = this.auth.user()?.id;
      const deps = (Object.keys(DEPARTMENT_LABELS) as Department[]).map((d) => ({ label: `Reparto ${DEPARTMENT_LABELS[d]} (chiunque)`, value: `dep:${d}` }));
      const users = list
        .map((u) => ({ label: u.id === me ? `${u.firstName} ${u.lastName} (io)` : `${u.firstName} ${u.lastName}`, value: `user:${u.id}`, mine: u.id === me }))
        .sort((a, b) => Number(b.mine) - Number(a.mine) || a.label.localeCompare(b.label))
        .map(({ label, value }) => ({ label, value }));
      this.who.set([...users, ...deps]);
    });
    effect(() => {
      if (!this.visible()) return;
      const t = this.task();
      const links = this.links();
      const day = this.defaultDate();
      untracked(() => this.reset(t, links, day));
    });
  }

  private reset(t: AgendaTaskItem | null, links: AgendaLinks | null, day: string | null) {
    this.error.set(null);
    this.title = t?.title ?? '';
    this.description = t?.description ?? '';
    this.date = fromIsoDate(t?.dueDate ?? day) ?? new Date();
    this.time = t?.dueTime ?? '';
    this.priority = t?.priority ?? 'NORMALE';
    this.whatsappNotify = t?.whatsapp?.notify ?? false;
    this.hasClient.set(t ? !!t.client : !!(links?.clientId || links?.contractId || links?.positionId || links?.legalCaseId));
    this.assignee = t ? (t.assignee ? `user:${t.assignee.id}` : `dep:${t.department}`) : `user:${this.auth.user()?.id}`;
    const linked = t ? [t.client?.name, t.position?.code ?? t.contract?.number ?? t.legalCase?.code].filter(Boolean).join(' · ') : (links?.label ?? '');
    this.linkLabel.set(linked || null);
  }

  protected save() {
    const time = this.time.trim();
    if (time && !TIME_RE.test(time)) return this.error.set("Ora nel formato HH:MM, es. 09:30");
    const [kind, value] = this.assignee.split(':');
    const body = {
      title: this.title.trim(),
      description: this.description.trim() || null,
      dueDate: toIsoDate(this.date)!,
      dueTime: time || null,
      priority: this.priority,
      assigneeUserId: kind === 'user' ? value : null,
      assigneeDepartment: kind === 'dep' ? (value as Department) : null,
      ...(this.hasClient() && this.canWhatsapp ? { whatsappNotify: this.whatsappNotify } : {}),
    };
    const t = this.task();
    const l = this.links();
    this.busy.set(true);
    this.error.set(null);
    (t
      ? this.api.update(t.id, body)
      : this.api.create({ ...body, clientId: l?.clientId ?? null, contractId: l?.contractId ?? null, positionId: l?.positionId ?? null, legalCaseId: l?.legalCaseId ?? null })
    ).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.visible.set(false);
        this.messages.add({ severity: 'success', summary: t ? 'Attività aggiornata' : 'Attività aggiunta', detail: saved.title });
        this.counters.refresh();
        this.saved.emit(saved);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
