import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import type { PositionDetail } from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { PositionCountersService } from '../../core/api/position-counters.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { UPLOAD_ACCEPT } from '../contracts/documents-panel';

/** Decadenza dal beneficio del termine: data e comunicazione del creditore; la posizione passa al legale. */
@Component({
  selector: 'app-acceleration-dialog',
  imports: [FormsModule, Button, DatePicker, Dialog, Message, Textarea],
  template: `
    <p-dialog header="Decadenza dal beneficio del termine" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [style]="{ width: '36rem' }" [draggable]="false">
      @if (position(); as p) {
        <p class="muted intro">
          Posizione <strong>{{ p.code }}</strong> · {{ p.lender.name }} n. {{ p.positionNumber }} · {{ p.client.displayName }}
        </p>
      }
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-6">
          <label for="acc-date">Data della decadenza *</label>
          <p-datepicker inputId="acc-date" [ngModel]="date()" (ngModelChange)="date.set($event)" dateFormat="dd/mm/yy" [maxDate]="today" [showIcon]="true" [fluid]="true" appendTo="body" />
        </div>
        <div class="field">
          <label for="acc-file">Comunicazione del creditore * <span class="muted">(PDF o immagine)</span></label>
          <input #picker id="acc-file" type="file" hidden [accept]="accept" (change)="file.set($any($event.target).files?.[0] ?? null)" />
          <div class="pick">
            <p-button [label]="file() ? 'Cambia file' : 'Scegli file'" icon="pi pi-paperclip" severity="secondary" [outlined]="true" size="small" (onClick)="picker.click()" />
            <span [class.muted]="!file()">{{ file()?.name ?? 'Nessun file scelto' }}</span>
          </div>
          <small class="muted">Archiviata tra i documenti del contratto, sulla posizione, come "Comunicazione di decadenza" (verificata).</small>
        </div>
        <div class="field">
          <label for="acc-notes">Note</label>
          <textarea pTextarea id="acc-notes" rows="3" [ngModel]="notes()" (ngModelChange)="notes.set($event)" placeholder="Es. lettera ricevuta via PEC, importo richiesto"></textarea>
        </div>
      </div>
      <p-message severity="warn" class="mt-2">
        La posizione diventa <strong>Decaduta</strong> e passa al reparto <strong>Legale</strong>, che la trova tra le posizioni da prendere in carico.
      </p-message>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Registra la decadenza" icon="pi pi-exclamation-triangle" severity="danger" [disabled]="!date() || !file()" [loading]="busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .intro { margin-top: 0; }
    .pick { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
    .pick span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class AccelerationDialog {
  private readonly api = inject(PositionsApi);
  private readonly counters = inject(PositionCountersService);

  readonly visible = model(false);
  readonly position = input<PositionDetail | null>(null);
  readonly saved = output<PositionDetail>();

  protected readonly accept = UPLOAD_ACCEPT;
  protected readonly today = new Date();
  protected readonly date = signal<Date | null>(new Date());
  protected readonly file = signal<File | null>(null);
  protected readonly notes = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.date.set(new Date());
      this.file.set(null);
      this.notes.set('');
      this.error.set(null);
    });
  }

  protected save() {
    const p = this.position();
    const date = toIsoDate(this.date());
    const file = this.file();
    if (!p || !date || !file) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.accelerate(p.id, { accelerationDate: date, notes: this.notes().trim() || null }, file).subscribe({
      next: (after) => {
        this.busy.set(false);
        this.visible.set(false);
        this.counters.refresh();
        this.saved.emit(after);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
