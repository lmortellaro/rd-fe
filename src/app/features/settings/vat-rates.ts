import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import type { VatRate } from '../../core/api/models';
import { VatApi } from '../../core/api/vat.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate, todayIso } from '../../shared/dates';

/** Aliquote IVA storicizzate: il netto dei report usa l'aliquota in vigore alla data di ogni importo. */
@Component({
  selector: 'app-vat-rates',
  imports: [DatePipe, FormsModule, Button, DatePicker, Dialog, InputNumber, InputText, Message, TableModule, Tag],
  template: `
    <div class="head">
      <p class="muted hint">
        Ogni aliquota vale dalla sua data fino alla successiva. Il netto di fatturato e incassi usa l'aliquota in vigore alla data di
        ciascun importo, quindi i mesi passati non cambiano: una nuova aliquota vale solo da oggi in avanti.
      </p>
      <p-button label="Nuova aliquota" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="openNew()" />
    </div>
    <p-table [value]="rates()" size="small" [rowHover]="true">
      <ng-template #header>
        <tr><th>Aliquota</th><th>In vigore dal</th><th>Note</th><th>Inserita</th><th></th></tr>
      </ng-template>
      <ng-template #body let-r>
        <tr>
          <td class="rate">{{ pct(r.rate) }}</td>
          <td>{{ r.validFrom === '1970-01-01' ? 'Sempre' : (r.validFrom | date: 'dd/MM/yyyy') }}</td>
          <td class="muted">{{ r.notes || '—' }}</td>
          <td class="muted">{{ r.createdBy ? r.createdBy + ', ' : '' }}{{ r.createdAt | date: 'dd/MM/yyyy' }}</td>
          <td class="actions">
            @if (r.current) {
              <p-tag value="In vigore" severity="success" />
            } @else if (r.deletable) {
              <p-tag value="Futura" severity="info" />
              <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" ariaLabel="Elimina" (onClick)="remove(r)" />
            } @else {
              <p-tag value="Passata" severity="secondary" />
            }
          </td>
        </tr>
      </ng-template>
    </p-table>

    <p-dialog header="Nuova aliquota IVA" [(visible)]="open" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-6">
          <label for="vat-rate">Aliquota (%)</label>
          <p-inputnumber inputId="vat-rate" [(ngModel)]="rate" [min]="0" [max]="99.99" [maxFractionDigits]="2" suffix=" %" locale="it-IT" [fluid]="true" />
        </div>
        <div class="field span-6">
          <label for="vat-from">In vigore dal</label>
          <p-datepicker inputId="vat-from" [(ngModel)]="validFrom" [minDate]="minDate" dateFormat="dd/mm/yy" [fluid]="true" appendTo="body" />
        </div>
        <div class="field"><label for="vat-notes">Note</label><input pInputText id="vat-notes" [(ngModel)]="notes" placeholder="Es. riferimento normativo" /></div>
      </div>
      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="open = false" />
        <p-button label="Salva" icon="pi pi-check" [disabled]="rate === null || !validFrom" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 0.75rem; }
    .hint { font-size: 0.85rem; margin: 0; max-width: 46rem; }
    .rate { font-weight: 600; font-variant-numeric: tabular-nums; }
    .actions { text-align: right; white-space: nowrap; }
    .actions p-tag + p-button { margin-left: 0.25rem; }
  `,
})
export class VatRates {
  private readonly api = inject(VatApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  protected readonly rates = signal<VatRate[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly minDate = fromIsoDate(todayIso())!;
  protected open = false;
  protected rate: number | null = null;
  protected validFrom: Date | null = null;
  protected notes = '';

  constructor() {
    this.load();
  }

  private load() {
    this.api.list().subscribe((r) => this.rates.set(r));
  }

  /** "22.00" → "22%", "10.50" → "10,5%". */
  protected pct(rate: string) {
    return `${Number(rate).toLocaleString('it-IT', { maximumFractionDigits: 2 })}%`;
  }

  protected openNew() {
    this.error.set(null);
    this.rate = null;
    this.validFrom = fromIsoDate(todayIso());
    this.notes = '';
    this.open = true;
  }

  protected save() {
    this.api.create({ rate: String(this.rate), validFrom: toIsoDate(this.validFrom)!, notes: this.notes }).subscribe({
      next: () => {
        this.open = false;
        this.messages.add({ severity: 'success', summary: 'Aliquota salvata' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }

  protected remove(r: VatRate) {
    this.confirm.confirm({
      header: 'Eliminare l’aliquota?',
      message: `L'aliquota del ${this.pct(r.rate)} dal ${r.validFrom.split('-').reverse().join('/')} non è ancora in vigore e verrà eliminata.`,
      acceptLabel: 'Elimina',
      rejectLabel: 'Annulla',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () =>
        this.api.remove(r.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Aliquota eliminata' });
            this.load();
          },
          error: (e) => this.messages.add({ severity: 'error', summary: apiErrorMessage(e) }),
        }),
    });
  }
}
