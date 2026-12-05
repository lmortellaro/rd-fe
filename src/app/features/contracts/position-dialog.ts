import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { PRODUCT_TYPE_LABELS, toOptions } from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { Lender, PositionDetail, ProductType } from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromCents, toCents } from '../../shared/money';

const CREDITOR_KINDS = ['FINANZIARIA', 'BANCA', 'RECUPERO_CREDITI', 'ALTRO'];
const money = (v: number | null) => (v === null || v === undefined ? null : fromCents(toCents(v)));

/**
 * Aggiunta o modifica di una posizione. In aggiunta serve il contratto (e l'integrazione se il
 * contratto è firmato); in modifica creditore, numero e importo iniziale sono bloccati dopo la firma.
 */
@Component({
  selector: 'app-position-dialog',
  imports: [FormsModule, Button, Dialog, InputNumber, InputText, Message, Select, Textarea],
  template: `
    <p-dialog [header]="position() ? 'Modifica posizione' : 'Nuova posizione'" [(visible)]="visible" [modal]="true" [style]="{ width: '46rem' }" [draggable]="false">
      <div class="form-grid">
        @if (position() && !position()!.originEditable) {
          <p-message severity="info" class="field">Creditore, numero e importo iniziale sono quelli firmati: si correggono con un'integrazione.</p-message>
        }
        <div class="field span-6">
          <label for="pd-lender">Creditore</label>
          <p-select inputId="pd-lender" [options]="lenders()" optionLabel="name" optionValue="id" [(ngModel)]="form.lenderId" [filter]="true" appendTo="body" [disabled]="locked()" />
        </div>
        <div class="field span-6">
          <label for="pd-number">Numero posizione</label>
          <input pInputText id="pd-number" [(ngModel)]="form.positionNumber" [disabled]="locked()" />
        </div>
        <div class="field span-4">
          <label for="pd-type">Tipo</label>
          <p-select inputId="pd-type" [options]="productOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.productType" appendTo="body" />
        </div>
        <div class="field span-4">
          <label for="pd-initial">Importo iniziale</label>
          <p-inputnumber inputId="pd-initial" [(ngModel)]="form.initialAmount" mode="currency" currency="EUR" locale="it-IT" [min]="0" [disabled]="locked()" />
        </div>
        <div class="field span-4">
          <label for="pd-residual">Debito residuo</label>
          <p-inputnumber inputId="pd-residual" [(ngModel)]="form.residualDebt" mode="currency" currency="EUR" locale="it-IT" [min]="0" />
        </div>
        <div class="field span-4">
          <label for="pd-inst">Rata attuale</label>
          <p-inputnumber inputId="pd-inst" [(ngModel)]="form.currentInstallment" mode="currency" currency="EUR" locale="it-IT" [min]="0" />
        </div>
        <div class="field span-4">
          <label for="pd-rem">Rate residue</label>
          <p-inputnumber inputId="pd-rem" [(ngModel)]="form.remainingInstallments" [min]="0" [max]="1000" />
        </div>
        <div class="field">
          <label for="pd-notes">Note</label>
          <textarea pTextarea id="pd-notes" rows="2" [(ngModel)]="form.notes"></textarea>
        </div>
        @if (error()) {
          <p-message severity="error" class="field">{{ error() }}</p-message>
        }
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="save()" [loading]="saving()" [disabled]="!valid()" />
      </ng-template>
    </p-dialog>
  `,
})
export class PositionDialog {
  private readonly api = inject(PositionsApi);
  private readonly lendersApi = inject(LendersApi);

  readonly visible = model(false);
  /** In modifica. */
  readonly position = input<PositionDetail | null>(null);
  /** In aggiunta. */
  readonly contractId = input<string | null>(null);
  readonly amendmentId = input<string | null>(null);
  readonly saved = output<PositionDetail>();

  protected readonly productOptions = toOptions(PRODUCT_TYPE_LABELS);
  protected readonly lenders = signal<Lender[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected form = this.empty();

  constructor() {
    this.lendersApi.list({ pageSize: 100 }).subscribe((p) => this.lenders.set(p.items.filter((l) => CREDITOR_KINDS.includes(l.kind))));
    effect(() => {
      if (!this.visible()) return;
      const p = this.position();
      this.error.set(null);
      this.form = p
        ? {
            lenderId: p.lender.id,
            positionNumber: p.positionNumber,
            productType: p.productType,
            initialAmount: Number(p.initialAmount),
            residualDebt: p.residualDebt === null ? null : Number(p.residualDebt),
            currentInstallment: p.currentInstallment === null ? null : Number(p.currentInstallment),
            remainingInstallments: p.remainingInstallments,
            notes: p.notes ?? '',
          }
        : this.empty();
    });
  }

  protected locked() {
    const p = this.position();
    return !!p && !p.originEditable;
  }

  protected valid() {
    return !!this.form.lenderId && !!this.form.positionNumber.trim() && (this.form.initialAmount ?? 0) > 0;
  }

  protected save() {
    const f = this.form;
    const body = {
      productType: f.productType,
      residualDebt: money(f.residualDebt),
      currentInstallment: money(f.currentInstallment),
      remainingInstallments: f.remainingInstallments,
      notes: f.notes.trim() || null,
      ...(this.locked() ? {} : { lenderId: f.lenderId!, positionNumber: f.positionNumber.trim(), initialAmount: money(f.initialAmount)! }),
    };
    const p = this.position();
    const req = p
      ? this.api.update(p.id, body)
      : this.api.create(this.contractId()!, {
          ...body,
          lenderId: f.lenderId!,
          positionNumber: f.positionNumber.trim(),
          initialAmount: money(f.initialAmount)!,
          amendmentId: this.amendmentId(),
        });
    this.saving.set(true);
    req.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(r);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  private empty() {
    return {
      lenderId: null as string | null,
      positionNumber: '',
      productType: 'PRESTITO' as ProductType,
      initialAmount: null as number | null,
      residualDebt: null as number | null,
      currentInstallment: null as number | null,
      remainingInstallments: null as number | null,
      notes: '',
    };
  }
}
