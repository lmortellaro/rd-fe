import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import type { CatalogItem } from '../../core/api/models';
import type { ServiceLinePayload } from '../../core/api/contracts.api';
import { EurPipe, fromCents, toCents } from '../../shared/money';

export interface ServiceRow {
  /** Chiave locale (anche chiave dei servizi nell'anteprima del piano). */
  key: string;
  serviceId: string | null;
  description: string;
  price: number | null;
  installments: number | null;
  /** Mese di partenza, 1 = dalla prima rata. */
  startMonth: number | null;
}

let seq = 0;
export const newServiceRow = (partial: Partial<ServiceRow> = {}): ServiceRow => ({
  key: `s${++seq}`,
  serviceId: null,
  description: '',
  price: null,
  installments: 1,
  startMonth: 1,
  ...partial,
});

export function isRowValid(r: ServiceRow): boolean {
  return !!(r.serviceId || r.description.trim()) && (r.price ?? 0) > 0 && (r.installments ?? 0) >= 1 && (r.startMonth ?? 0) >= 1;
}

export function toServicePayload(r: ServiceRow): ServiceLinePayload & { key: string } {
  return {
    key: r.key,
    serviceId: r.serviceId,
    description: r.description.trim() || null,
    price: fromCents(toCents(r.price)),
    installments: r.installments ?? 1,
    startOffset: (r.startMonth ?? 1) - 1,
  };
}

/** Editor dei servizi di un contratto o di un'integrazione: importo e numero di mensilità. */
@Component({
  selector: 'app-services-editor',
  imports: [FormsModule, Button, InputNumber, InputText, Select, EurPipe],
  template: `
    <div class="rows">
      <div class="row head muted">
        <span>Servizio di catalogo</span><span>Descrizione</span><span>Importo</span><span>Mensilità</span><span>Dal mese</span><span></span>
      </div>
      @for (r of rows(); track r.key; let i = $index) {
        <div class="row">
          <p-select
            [options]="catalog()"
            optionLabel="name"
            optionValue="id"
            [ngModel]="r.serviceId"
            (ngModelChange)="pick(i, $event)"
            placeholder="Servizio libero"
            [showClear]="true"
            [filter]="true"
            appendTo="body"
            [fluid]="true"
          />
          <input pInputText [ngModel]="r.description" (ngModelChange)="set(i, { description: $event })" placeholder="Descrizione" />
          <p-inputnumber [ngModel]="r.price" (ngModelChange)="set(i, { price: $event })" mode="currency" currency="EUR" locale="it-IT" [min]="0" [fluid]="true" />
          <p-inputnumber [ngModel]="r.installments" (ngModelChange)="set(i, { installments: $event })" [min]="1" [max]="600" [showButtons]="true" [fluid]="true" />
          <p-inputnumber [ngModel]="r.startMonth" (ngModelChange)="set(i, { startMonth: $event })" [min]="1" [max]="600" [showButtons]="true" [fluid]="true" />
          <p-button icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove(i)" [disabled]="rows().length <= minRows()" ariaLabel="Rimuovi servizio" />
        </div>
        @if (r.price && r.installments) {
          <small class="muted hint">{{ monthly(r) | eur }} al mese per {{ r.installments }} {{ r.installments === 1 ? 'mese' : 'mesi' }}{{ (r.startMonth ?? 1) > 1 ? ', dal mese ' + r.startMonth : '' }}</small>
        }
      }
    </div>
    <div class="flex justify-between items-center mt-2">
      <p-button label="Aggiungi servizio" icon="pi pi-plus" [text]="true" (onClick)="add()" />
      <span>Totale servizi: <strong>{{ total() | eur }}</strong></span>
    </div>
  `,
  styles: `
    .rows { display: flex; flex-direction: column; gap: 0.35rem; }
    .row { display: grid; grid-template-columns: 2fr 2fr 1.3fr 1fr 1fr 2.5rem; gap: 0.5rem; align-items: center; }
    .row.head { font-size: 0.8rem; }
    .hint { margin: -0.15rem 0 0.35rem; }
    @media (max-width: 900px) { .row { grid-template-columns: 1fr 1fr; } .row.head { display: none; } }
  `,
})
export class ServicesEditor {
  readonly catalog = input<CatalogItem[]>([]);
  readonly rows = model.required<ServiceRow[]>();
  readonly minRows = input(1);

  protected readonly total = computed(() => fromCents(this.rows().reduce((s, r) => s + toCents(r.price), 0)));

  protected pick(i: number, serviceId: string | null) {
    const item = this.catalog().find((c) => c.id === serviceId);
    this.set(
      i,
      item
        ? { serviceId, description: item.name, price: Number(item.defaultPrice), installments: item.defaultInstallments }
        : { serviceId: null },
    );
  }

  protected set(i: number, change: Partial<ServiceRow>) {
    this.rows.update((rows) => rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }

  protected add() {
    this.rows.update((rows) => [...rows, newServiceRow()]);
  }

  protected remove(i: number) {
    this.rows.update((rows) => rows.filter((_, j) => j !== i));
  }

  protected monthly(r: ServiceRow): string {
    return fromCents(Math.floor(toCents(r.price) / (r.installments ?? 1)));
  }
}
