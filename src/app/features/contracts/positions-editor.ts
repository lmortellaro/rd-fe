import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { PRODUCT_TYPE_LABELS, toOptions } from '../../core/api/labels';
import type { Lender, ProductType } from '../../core/api/models';
import type { PositionPayload } from '../../core/api/positions.api';
import { fromCents, toCents } from '../../shared/money';

export interface PositionRow {
  key: string;
  lenderId: string | null;
  positionNumber: string;
  productType: ProductType;
  initialAmount: number | null;
  residualDebt: number | null;
  currentInstallment: number | null;
}

let seq = 0;
export const newPositionRow = (): PositionRow => ({
  key: `p${++seq}`,
  lenderId: null,
  positionNumber: '',
  productType: 'PRESTITO',
  initialAmount: null,
  residualDebt: null,
  currentInstallment: null,
});

export const isPositionValid = (r: PositionRow) => !!r.lenderId && !!r.positionNumber.trim() && (r.initialAmount ?? 0) > 0;

const money = (v: number | null) => (v === null || v === undefined ? null : fromCents(toCents(v)));

export function toPositionPayload(r: PositionRow): PositionPayload {
  return {
    lenderId: r.lenderId!,
    positionNumber: r.positionNumber.trim(),
    productType: r.productType,
    initialAmount: money(r.initialAmount)!,
    residualDebt: money(r.residualDebt),
    currentInstallment: money(r.currentInstallment),
  };
}

/** Righe delle posizioni (debiti del cliente) nel wizard del contratto. */
@Component({
  selector: 'app-positions-editor',
  imports: [FormsModule, Button, InputNumber, InputText, Select],
  template: `
    <div class="rows">
      <div class="row head muted">
        <span>Creditore</span><span>N. posizione</span><span>Tipo</span><span>Importo iniziale</span><span>Debito residuo</span><span>Rata attuale</span><span></span>
      </div>
      @for (r of rows(); track r.key; let i = $index) {
        <div class="row">
          <p-select [options]="lenders()" optionLabel="name" optionValue="id" [ngModel]="r.lenderId" (ngModelChange)="set(i, { lenderId: $event })" placeholder="Seleziona" [filter]="true" appendTo="body" [fluid]="true" />
          <input pInputText [ngModel]="r.positionNumber" (ngModelChange)="set(i, { positionNumber: $event })" placeholder="Es. contratto finanziamento" />
          <p-select [options]="productOptions" optionLabel="label" optionValue="value" [ngModel]="r.productType" (ngModelChange)="set(i, { productType: $event })" appendTo="body" [fluid]="true" />
          <p-inputnumber [ngModel]="r.initialAmount" (ngModelChange)="set(i, { initialAmount: $event })" mode="currency" currency="EUR" locale="it-IT" [min]="0" [fluid]="true" />
          <p-inputnumber [ngModel]="r.residualDebt" (ngModelChange)="set(i, { residualDebt: $event })" mode="currency" currency="EUR" locale="it-IT" [min]="0" [fluid]="true" />
          <p-inputnumber [ngModel]="r.currentInstallment" (ngModelChange)="set(i, { currentInstallment: $event })" mode="currency" currency="EUR" locale="it-IT" [min]="0" [fluid]="true" />
          <p-button icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove(i)" ariaLabel="Rimuovi posizione" />
        </div>
      } @empty {
        <p class="muted">Nessuna posizione: si possono aggiungere anche dopo, finché il contratto è in bozza.</p>
      }
    </div>
    <p-button label="Aggiungi posizione" icon="pi pi-plus" [text]="true" class="mt-2" (onClick)="add()" />
  `,
  styles: `
    .rows { display: flex; flex-direction: column; gap: 0.5rem; }
    .row { display: grid; grid-template-columns: 1.6fr 1.3fr 1.3fr 1fr 1fr 1fr 2.5rem; gap: 0.5rem; align-items: center; }
    .row.head { font-size: 0.8rem; }
    @media (max-width: 1000px) { .row { grid-template-columns: 1fr 1fr; } .row.head { display: none; } }
  `,
})
export class PositionsEditor {
  readonly lenders = input<Lender[]>([]);
  readonly rows = model.required<PositionRow[]>();
  protected readonly productOptions = toOptions(PRODUCT_TYPE_LABELS);

  protected set(i: number, change: Partial<PositionRow>) {
    this.rows.update((rows) => rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }
  protected add() {
    this.rows.update((rows) => [...rows, newPositionRow()]);
  }
  protected remove(i: number) {
    this.rows.update((rows) => rows.filter((_, j) => j !== i));
  }
}
