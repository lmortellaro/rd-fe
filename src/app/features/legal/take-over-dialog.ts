import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Textarea } from 'primeng/textarea';
import { AdminApi } from '../../core/api/admin.api';
import { LegalApi } from '../../core/api/legal.api';
import type { LegalCaseDetail, LegalCaseListItem, PositionListItem } from '../../core/api/models';
import { PositionCountersService } from '../../core/api/position-counters.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { EurPipe } from '../../shared/money';

/** Presa in carico: le posizioni scelte (stesso cliente) vanno in una nuova pratica o in una aperta. */
@Component({
  selector: 'app-take-over-dialog',
  imports: [
    FormsModule,
    Button,
    Dialog,
    InputText,
    Message,
    Select,
    SelectButton,
    Textarea,
    EurPipe,
  ],
  template: `
    <p-dialog
      header="Presa in carico"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: '38rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <p class="muted intro">
        {{ positions().length === 1 ? '1 posizione' : positions().length + ' posizioni' }} di
        <strong>{{ positions()[0]?.client?.displayName }}</strong>: {{ numbers() }}
      </p>
      @if (cases().length) {
        <p-selectbutton
          [options]="modes"
          optionLabel="label"
          optionValue="value"
          [ngModel]="mode()"
          (ngModelChange)="mode.set($event ?? mode())"
          [allowEmpty]="false"
          class="mb-3"
        />
      }
      @if (mode() === 'new') {
        <div class="form-grid">
          <div class="field">
            <label for="to-title">Titolo della pratica</label>
            <input
              pInputText
              id="to-title"
              [ngModel]="title()"
              (ngModelChange)="title.set($event)"
            />
          </div>
          <div class="field">
            <label for="to-user">Avvocato / operatore assegnato</label>
            <p-select
              inputId="to-user"
              [options]="users()"
              optionLabel="label"
              optionValue="value"
              [ngModel]="assignee()"
              (ngModelChange)="assignee.set($event)"
              [showClear]="true"
              placeholder="Nessuno"
              [fluid]="true"
              appendTo="body"
            />
          </div>
          <div class="field">
            <label for="to-notes">Note</label>
            <textarea
              pTextarea
              id="to-notes"
              rows="3"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            ></textarea>
          </div>
        </div>
      } @else {
        <div class="field">
          <label for="to-case">Pratica</label>
          <p-select
            inputId="to-case"
            [options]="cases()"
            optionValue="id"
            [ngModel]="caseId()"
            (ngModelChange)="caseId.set($event)"
            [fluid]="true"
            appendTo="body"
            placeholder="Scegli la pratica"
          >
            <ng-template #selectedItem let-c
              ><span>{{ c.code }} · {{ c.title }}</span></ng-template
            >
            <ng-template #item let-c
              ><span
                >{{ c.code }} · {{ c.title }}
                <small class="muted"
                  >({{ c.positionCount }} posizioni, {{ c.totalDebt | eur }})</small
                ></span
              ></ng-template
            >
          </p-select>
        </div>
      }
      <p class="muted hint">
        Le posizioni passano allo stato <strong>Al legale</strong> ed escono dalla coda.
      </p>
      <ng-template #footer>
        <p-button
          label="Annulla"
          severity="secondary"
          [text]="true"
          (onClick)="visible.set(false)"
        />
        <p-button
          label="Prendi in carico"
          icon="pi pi-check"
          [disabled]="mode() === 'existing' && !caseId()"
          [loading]="busy()"
          (onClick)="save()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .intro {
      margin-top: 0;
    }
    .hint {
      font-size: 0.85rem;
      margin-bottom: 0;
    }
  `,
})
export class TakeOverDialog {
  private readonly api = inject(LegalApi);
  private readonly admin = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly counters = inject(PositionCountersService);

  readonly visible = model(false);
  readonly positions = input<PositionListItem[]>([]);
  /** Pratiche aperte dello stesso cliente. */
  readonly cases = input<LegalCaseListItem[]>([]);
  readonly saved = output<LegalCaseDetail>();

  protected readonly modes = [
    { label: 'Nuova pratica', value: 'new' },
    { label: 'Pratica esistente', value: 'existing' },
  ];
  protected readonly mode = signal<'new' | 'existing'>('new');
  protected readonly title = signal('');
  protected readonly assignee = signal<string | null>(null);
  protected readonly notes = signal('');
  protected readonly caseId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly users = signal<{ label: string; value: string }[]>([]);
  protected readonly numbers = computed(() =>
    this.positions()
      .map((p) => p.positionNumber)
      .join(', '),
  );

  constructor() {
    this.admin
      .userOptions()
      .subscribe((list) =>
        this.users.set(
          list
            .filter((u) => u.department === 'LEGALE' || u.id === this.auth.user()?.id)
            .map((u) => ({ label: `${u.firstName} ${u.lastName}`, value: u.id })),
        ),
      );
    effect(() => {
      if (!this.visible()) return;
      const first = this.positions()[0];
      this.mode.set('new');
      this.title.set(first ? `Pratica legale ${first.client.displayName}` : '');
      this.assignee.set(this.auth.user()?.id ?? null);
      this.notes.set('');
      this.caseId.set(this.cases()[0]?.id ?? null);
      this.error.set(null);
    });
  }

  protected save() {
    const ids = this.positions().map((p) => p.id);
    this.busy.set(true);
    this.error.set(null);
    const req =
      this.mode() === 'new'
        ? this.api.create({
            positionIds: ids,
            title: this.title().trim() || undefined,
            assignedUserId: this.assignee(),
            notes: this.notes().trim() || null,
          })
        : this.api.addPositions(this.caseId()!, ids);
    req.subscribe({
      next: (c) => {
        this.busy.set(false);
        this.visible.set(false);
        this.counters.refresh();
        this.saved.emit(c);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
