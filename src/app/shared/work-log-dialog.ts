import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { AuthService } from '../core/auth/auth.service';
import type { ActivityType, Department, WorkLog, WorkScope } from '../core/api/models';
import { WorkLogsApi } from '../core/api/work-logs.api';
import { WorkTimerService } from '../core/api/work-timer.service';
import { apiErrorMessage } from '../core/http/api.interceptor';

export type WorkLogDialogMode = 'start' | 'create' | 'edit';

/** Avvio del timer, inserimento manuale o correzione di una lavorazione. */
@Component({
  selector: 'app-work-log-dialog',
  imports: [FormsModule, Button, DatePicker, Dialog, InputNumber, Message, Select, Textarea],
  template: `
    <p-dialog [header]="header()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [style]="{ width: '34rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      @if (target()) {
        <p class="muted target"><i class="pi pi-map-marker"></i> {{ target() }}</p>
      }
      <div class="form-grid">
        <div class="field">
          <label for="wl-type">Attività *</label>
          <p-select inputId="wl-type" [options]="options()" optionLabel="name" optionValue="id" [ngModel]="typeId()" (ngModelChange)="typeId.set($event)" [filter]="options().length > 8" [fluid]="true" appendTo="body" placeholder="Scegli l'attività" />
        </div>
        @if (mode() !== 'start') {
          <div class="field span-6">
            <label for="wl-when">Quando *</label>
            <p-datepicker inputId="wl-when" [ngModel]="when()" (ngModelChange)="when.set($event)" [showTime]="true" hourFormat="24" [stepMinute]="5" dateFormat="dd/mm/yy" [maxDate]="today" [showIcon]="true" [fluid]="true" appendTo="body" />
          </div>
          <div class="field span-3">
            <label for="wl-h">Ore</label>
            <p-inputnumber inputId="wl-h" [ngModel]="hours()" (ngModelChange)="hours.set($event ?? 0)" [min]="0" [max]="24" [fluid]="true" [disabled]="editingRunning()" />
          </div>
          <div class="field span-3">
            <label for="wl-m">Minuti</label>
            <p-inputnumber inputId="wl-m" [ngModel]="mins()" (ngModelChange)="mins.set($event ?? 0)" [min]="0" [max]="59" [fluid]="true" [disabled]="editingRunning()" />
          </div>
        }
        <div class="field">
          <label for="wl-desc">Cosa hai fatto</label>
          <textarea pTextarea id="wl-desc" rows="3" [ngModel]="description()" (ngModelChange)="description.set($event)" [fluid]="true" placeholder="Es. chiesto il saldo aggiornato, inviata la delega"></textarea>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="mode() === 'start' ? 'Avvia il timer' : 'Salva'" [icon]="mode() === 'start' ? 'pi pi-play' : 'pi pi-check'" [disabled]="!valid()" [loading]="busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .target { margin: 0 0 0.75rem; }
    .target i { margin-right: 0.3rem; }
  `,
})
export class WorkLogDialog {
  private readonly api = inject(WorkLogsApi);
  private readonly timer = inject(WorkTimerService);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly mode = input<WorkLogDialogMode>('create');
  readonly scope = input<WorkScope>({});
  /** Descrizione di dove si lavora (es. "Posizione FERRARI-1 · Ferrari Anna"). */
  readonly target = input<string | null>(null);
  readonly log = input<WorkLog | null>(null);
  readonly saved = output<void>();

  protected readonly today = new Date();
  protected readonly types = signal<ActivityType[]>([]);
  protected readonly typeId = signal<string | null>(null);
  protected readonly description = signal('');
  protected readonly when = signal<Date | null>(null);
  protected readonly hours = signal(0);
  protected readonly mins = signal(30);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly header = computed(() => ({ start: 'Avvia il timer', create: 'Registra una lavorazione', edit: 'Modifica la lavorazione' })[this.mode()]);
  protected readonly editingRunning = computed(() => this.mode() === 'edit' && !!this.log()?.running);
  private readonly department = computed<Department | undefined>(() => this.log()?.department ?? this.auth.user()?.department);
  /** Attività del reparto e quelle comuni (più quella già scelta, se nel frattempo disattivata). */
  protected readonly options = computed(() => {
    const dep = this.department();
    const current = this.log()?.activityType;
    const list = this.types().filter((t) => !t.department || t.department === dep);
    return current && !list.some((t) => t.id === current.id) ? [...list, { id: current.id, name: current.name } as ActivityType] : list;
  });
  protected readonly valid = computed(() => {
    if (!this.typeId()) return false;
    if (this.mode() === 'start' || this.editingRunning()) return true;
    const total = this.hours() * 60 + this.mins();
    return !!this.when() && total >= 1 && total <= 1440;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.error.set(null);
      if (!this.types().length) this.api.types().subscribe((t) => this.types.set(t));
      const l = this.log();
      if (this.mode() === 'edit' && l) {
        this.typeId.set(l.activityType.id);
        this.description.set(l.description ?? '');
        this.when.set(new Date(l.startedAt));
        this.hours.set(Math.floor((l.minutes ?? 0) / 60));
        this.mins.set((l.minutes ?? 0) % 60);
      } else {
        this.typeId.set(null);
        this.description.set('');
        // Inserimento a posteriori: proposta "mezz'ora fa, 30 minuti".
        const d = new Date(Date.now() - 30 * 60_000);
        d.setSeconds(0, 0);
        d.setMinutes(d.getMinutes() - (d.getMinutes() % 5));
        this.when.set(d);
        this.hours.set(0);
        this.mins.set(30);
      }
    });
  }

  protected save() {
    const description = this.description().trim() || null;
    const minutes = this.hours() * 60 + this.mins();
    const done = (summary: string) => ({
      next: () => {
        this.busy.set(false);
        this.visible.set(false);
        this.messages.add({ severity: 'success', summary });
        this.timer.touched();
        if (this.editingRunning()) this.timer.load();
        this.saved.emit();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
    this.busy.set(true);
    if (this.mode() === 'start') {
      this.timer.start(this.scope(), this.typeId()!, description).subscribe(done('Timer avviato'));
    } else if (this.mode() === 'create') {
      this.api.create({ ...this.scope(), activityTypeId: this.typeId()!, description, startedAt: this.when()!.toISOString(), minutes }).subscribe(done('Lavorazione registrata'));
    } else {
      const l = this.log()!;
      this.api
        .update(l.id, { activityTypeId: this.typeId()!, description, startedAt: this.when()!.toISOString(), ...(l.running ? {} : { minutes }) })
        .subscribe(done('Lavorazione aggiornata'));
    }
  }
}
