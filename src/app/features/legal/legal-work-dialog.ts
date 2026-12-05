import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { AdminApi } from '../../core/api/admin.api';
import { LegalApi } from '../../core/api/legal.api';
import type { LegalWorkItem, LegalWorkType } from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate } from '../../shared/dates';

type Option = { label: string; value: string };

/** Nuova lavorazione su una pratica legale, o modifica di una aperta. */
@Component({
  selector: 'app-legal-work-dialog',
  imports: [FormsModule, Button, DatePicker, Dialog, InputText, Message, Select, Textarea],
  template: `
    <p-dialog
      [header]="work() ? 'Modifica lavorazione' : 'Nuova lavorazione'"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: '38rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-6">
          <label for="lw-type">Tipo *</label>
          <p-select
            inputId="lw-type"
            [options]="types()"
            optionLabel="name"
            optionValue="id"
            [ngModel]="typeId()"
            (ngModelChange)="pickType($event)"
            [filter]="types().length > 8"
            placeholder="Scegli il tipo"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field span-6">
          <label for="lw-due">Scadenza</label>
          <p-datepicker
            inputId="lw-due"
            [ngModel]="due()"
            (ngModelChange)="due.set($event); dueTouched = true"
            dateFormat="dd/mm/yy"
            [showIcon]="true"
            [showClear]="true"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field">
          <label for="lw-title">Titolo</label>
          <input
            pInputText
            id="lw-title"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
            [placeholder]="typeName() || 'Il nome del tipo'"
          />
        </div>
        <div class="field span-6">
          <label for="lw-pos">Posizione</label>
          <p-select
            inputId="lw-pos"
            [options]="positions()"
            optionLabel="label"
            optionValue="value"
            [ngModel]="positionId()"
            (ngModelChange)="positionId.set($event)"
            [showClear]="true"
            placeholder="Tutta la pratica"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        <div class="field span-6">
          <label for="lw-user">Assegnata a</label>
          <p-select
            inputId="lw-user"
            [options]="users()"
            optionLabel="label"
            optionValue="value"
            [ngModel]="assigneeId()"
            (ngModelChange)="assigneeId.set($event)"
            [showClear]="true"
            placeholder="Nessuno"
            [filter]="users().length > 8"
            [fluid]="true"
            appendTo="body"
          />
        </div>
        @if (work()) {
          <div class="field span-6">
            <label for="lw-status">Stato</label>
            <p-select
              inputId="lw-status"
              [options]="statuses"
              optionLabel="label"
              optionValue="value"
              [ngModel]="status()"
              (ngModelChange)="status.set($event)"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        }
        <div class="field">
          <label for="lw-desc">Descrizione</label>
          <textarea
            pTextarea
            id="lw-desc"
            rows="3"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
            [fluid]="true"
            placeholder="Cosa va fatto, riferimenti, atti da preparare"
          ></textarea>
        </div>
      </div>
      <ng-template #footer>
        <p-button
          label="Annulla"
          severity="secondary"
          [text]="true"
          (onClick)="visible.set(false)"
        />
        <p-button
          [label]="work() ? 'Salva' : 'Crea lavorazione'"
          icon="pi pi-check"
          [disabled]="!typeId()"
          [loading]="busy()"
          (onClick)="save()"
        />
      </ng-template>
    </p-dialog>
  `,
})
export class LegalWorkDialog {
  private readonly api = inject(LegalApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly admin = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly legalCaseId = input.required<string>();
  /** null = nuova lavorazione. */
  readonly work = input<LegalWorkItem | null>(null);
  readonly saved = output<LegalWorkItem>();

  protected readonly statuses = [
    { label: 'Da fare', value: 'DA_FARE' },
    { label: 'In corso', value: 'IN_CORSO' },
  ];
  protected readonly types = signal<LegalWorkType[]>([]);
  protected readonly positions = signal<Option[]>([]);
  protected readonly users = signal<Option[]>([]);
  protected readonly typeId = signal<string | null>(null);
  protected readonly title = signal('');
  protected readonly due = signal<Date | null>(null);
  protected readonly positionId = signal<string | null>(null);
  protected readonly assigneeId = signal<string | null>(null);
  protected readonly status = signal<'DA_FARE' | 'IN_CORSO'>('DA_FARE');
  protected readonly description = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly typeName = computed(
    () => this.types().find((t) => t.id === this.typeId())?.name ?? '',
  );
  protected dueTouched = false;

  constructor() {
    this.admin
      .userOptions()
      .subscribe((list) =>
        this.users.set(list.map((u) => ({ label: `${u.firstName} ${u.lastName}`, value: u.id }))),
      );
    effect(() => {
      if (!this.visible()) return;
      const w = this.work();
      const caseId = this.legalCaseId();
      untracked(() => this.reset(w, caseId));
    });
  }

  private reset(w: LegalWorkItem | null, caseId: string) {
    this.error.set(null);
    this.dueTouched = !!w;
    this.typeId.set(w?.type.id ?? null);
    this.title.set(w?.title ?? '');
    this.due.set(fromIsoDate(w?.dueDate));
    this.positionId.set(w?.position?.id ?? null);
    this.assigneeId.set(w ? (w.assignee?.id ?? null) : (this.auth.user()?.id ?? null));
    this.status.set(w?.status === 'IN_CORSO' ? 'IN_CORSO' : 'DA_FARE');
    this.description.set(w?.description ?? '');
    this.api.workTypes().subscribe((t) => this.types.set(t));
    this.positionsApi
      .list({ legalCaseId: caseId, page: 1, pageSize: 100 })
      .subscribe((p) =>
        this.positions.set(
          p.items.map((x) => ({ label: `${x.code} · ${x.positionNumber} · ${x.lender.name}`, value: x.id })),
        ),
      );
  }

  /** Il tipo propone la scadenza finché non la si sceglie a mano. */
  protected pickType(id: string | null) {
    const prevName = this.typeName();
    this.typeId.set(id);
    const t = this.types().find((x) => x.id === id);
    if (this.title() === prevName) this.title.set('');
    if (!t || this.dueTouched) return;
    if (t.defaultDueDays === null) this.due.set(null);
    else {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + t.defaultDueDays);
      this.due.set(d);
    }
  }

  protected save() {
    const w = this.work();
    const body = {
      typeId: this.typeId()!,
      title: this.title().trim() || this.typeName(),
      description: this.description().trim() || null,
      positionId: this.positionId(),
      dueDate: toIsoDate(this.due()),
      assigneeUserId: this.assigneeId(),
    };
    this.busy.set(true);
    this.error.set(null);
    (w
      ? this.api.updateWork(w.id, { ...body, status: this.status() })
      : this.api.createWork(this.legalCaseId(), body)
    ).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.visible.set(false);
        this.messages.add({
          severity: 'success',
          summary: w ? 'Lavorazione aggiornata' : 'Lavorazione creata',
          detail: saved.title,
        });
        this.saved.emit(saved);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
