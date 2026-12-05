import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { ContractsApi } from '../core/api/contracts.api';
import { DocumentTypesApi } from '../core/api/documents.api';
import type { ContractListItem, DocumentPlacement, DocumentType, PositionListItem } from '../core/api/models';
import { PositionsApi } from '../core/api/positions.api';

/**
 * Catalogazione di un documento del cliente: tipo e collocazione (solo cliente, un contratto o
 * una posizione). Scegliere la posizione porta con sé il suo contratto.
 */
@Component({
  selector: 'app-document-placement-form',
  imports: [FormsModule, Button, Select],
  template: `
    <div class="form-grid">
      <div class="field" [class.span-4]="!stacked()">
        <label [for]="uid + '-type'">Tipo di documento</label>
        <p-select [inputId]="uid + '-type'" [options]="types()" optionLabel="name" optionValue="id" [ngModel]="typeId()" (ngModelChange)="typeId.set($event)" [filter]="types().length > 8" [showClear]="true" [fluid]="true" appendTo="body" placeholder="Non catalogato" />
      </div>
      <div class="field" [class.span-3]="!stacked()">
        <label [for]="uid + '-contract'">Contratto</label>
        <p-select [inputId]="uid + '-contract'" [options]="contracts()" optionLabel="number" optionValue="id" [ngModel]="contractId()" (ngModelChange)="setContract($event)" [showClear]="true" [fluid]="true" appendTo="body" placeholder="Solo cliente" />
      </div>
      <div class="field" [class.span-5]="!stacked()">
        <label [for]="uid + '-position'">Posizione</label>
        <p-select [inputId]="uid + '-position'" [options]="positionOptions()" optionLabel="label" optionValue="id" [ngModel]="positionId()" (ngModelChange)="setPosition($event)" [showClear]="true" [fluid]="true" appendTo="body" placeholder="Nessuna" [disabled]="!positionOptions().length" />
      </div>
    </div>
    <div class="actions">
      <span class="muted small">{{ hint() }}</span>
      <span class="grow"></span>
      <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="cancel.emit()" />
      <p-button label="Salva" icon="pi pi-check" [loading]="busy()" (onClick)="submit()" />
    </div>
  `,
  styles: `
    .actions { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-top: 0.75rem; }
    .grow { flex: 1; }
    .small { font-size: 0.85rem; }
  `,
})
export class DocumentPlacementForm {
  private static seq = 0;
  private readonly typesApi = inject(DocumentTypesApi);
  private readonly contractsApi = inject(ContractsApi);
  private readonly positionsApi = inject(PositionsApi);

  readonly clientId = input.required<string>();
  readonly value = input<DocumentPlacement>({});
  readonly busy = input(false);
  /** Campi uno sotto l'altro (pannelli stretti). */
  readonly stacked = input(false);
  readonly save = output<DocumentPlacement>();
  readonly cancel = output<void>();

  protected readonly uid = `dp${++DocumentPlacementForm.seq}`;
  protected readonly types = signal<DocumentType[]>([]);
  protected readonly contracts = signal<ContractListItem[]>([]);
  protected readonly positions = signal<PositionListItem[]>([]);
  protected readonly typeId = signal<string | null>(null);
  protected readonly contractId = signal<string | null>(null);
  protected readonly positionId = signal<string | null>(null);

  protected readonly positionOptions = computed(() =>
    this.positions()
      .filter((p) => !this.contractId() || p.contract.id === this.contractId())
      .map((p) => ({ id: p.id, label: `${p.lender.name} · ${p.positionNumber}${this.contractId() ? '' : ` (${p.contract.number})`}` })),
  );

  protected readonly hint = computed(() =>
    this.positionId() ? 'Documento della posizione (e del suo contratto)' : this.contractId() ? 'Documento del contratto' : 'Documento del cliente, non legato a un contratto',
  );

  constructor() {
    this.typesApi.types().subscribe((t) => this.types.set(t));
    effect(() => {
      const id = this.clientId();
      this.contractsApi.list({ clientId: id, pageSize: 100 }).subscribe((r) => this.contracts.set(r.items));
      this.positionsApi.list({ clientId: id, pageSize: 100 }).subscribe((r) => this.positions.set(r.items));
    });
    // Il valore iniziale arriva spesso come oggetto nuovo a ogni rendering: si riparte solo se
    // cambia davvero, altrimenti si perderebbero le scelte in corso.
    let last = '';
    effect(() => {
      const v = this.value();
      const key = JSON.stringify([v.typeId ?? null, v.contractId ?? null, v.positionId ?? null]);
      if (key === last) return;
      last = key;
      this.typeId.set(v.typeId ?? null);
      this.contractId.set(v.contractId ?? null);
      this.positionId.set(v.positionId ?? null);
    });
  }

  protected setContract(id: string | null) {
    this.contractId.set(id);
    const pos = this.positions().find((p) => p.id === this.positionId());
    if (pos && pos.contract.id !== id) this.positionId.set(null);
  }

  protected setPosition(id: string | null) {
    this.positionId.set(id);
    const pos = this.positions().find((p) => p.id === id);
    if (pos) this.contractId.set(pos.contract.id);
  }

  protected submit() {
    this.save.emit({ typeId: this.typeId(), contractId: this.contractId(), positionId: this.positionId() });
  }
}
