import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { CatalogApi } from '../../core/api/contracts.api';
import type { CatalogItem } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';

interface CatalogForm {
  code: string;
  name: string;
  description: string;
  defaultPrice: number | null;
  defaultInstallments: number | null;
  active: boolean;
}

/** Catalogo dei servizi proposti nei contratti: prezzo e mensilità sono solo valori proposti. */
@Component({
  selector: 'app-catalog',
  imports: [FormsModule, Button, Dialog, InputNumber, InputText, Message, TableModule, Tag, Textarea, ToggleSwitch, PageHeader, EurPipe],
  template: `
    <app-page-header title="Catalogo servizi" subtitle="Servizi proposti nei contratti, con prezzo e mensilità suggeriti">
      <p-button label="Nuovo servizio" icon="pi pi-plus" (onClick)="edit(null)" />
    </app-page-header>

    <div class="panel">
      <p-table [value]="rows()" [rowHover]="true" size="small">
        <ng-template #header>
          <tr><th style="width: 8rem">Codice</th><th>Servizio</th><th class="num">Prezzo</th><th>Mensilità</th><th>Stato</th></tr>
        </ng-template>
        <ng-template #body let-s>
          <tr class="clickable" (click)="edit(s)">
            <td class="mono">{{ s.code }}</td>
            <td><span class="font-medium">{{ s.name }}</span><br /><small class="muted">{{ s.description }}</small></td>
            <td class="num">{{ s.defaultPrice | eur }}</td>
            <td>{{ s.defaultInstallments }}</td>
            <td><p-tag [value]="s.active ? 'Attivo' : 'Disattivato'" [severity]="s.active ? 'success' : 'secondary'" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="muted">Nessun servizio</td></tr></ng-template>
      </p-table>
    </div>

    <p-dialog [header]="editing() ? 'Modifica servizio' : 'Nuovo servizio'" [(visible)]="open" [modal]="true" [style]="{ width: '36rem' }" [draggable]="false">
      <div class="form-grid">
        <div class="field span-4">
          <label for="cat-code">Codice</label>
          <input pInputText id="cat-code" [(ngModel)]="form.code" [disabled]="!!editing()" />
        </div>
        <div class="field span-8">
          <label for="cat-name">Nome</label>
          <input pInputText id="cat-name" [(ngModel)]="form.name" />
        </div>
        <div class="field">
          <label for="cat-desc">Descrizione</label>
          <textarea pTextarea id="cat-desc" rows="2" [(ngModel)]="form.description"></textarea>
        </div>
        <div class="field span-6">
          <label for="cat-price">Prezzo proposto</label>
          <p-inputnumber inputId="cat-price" [(ngModel)]="form.defaultPrice" mode="currency" currency="EUR" locale="it-IT" [min]="0" />
        </div>
        <div class="field span-6">
          <label for="cat-inst">Mensilità proposte</label>
          <p-inputnumber inputId="cat-inst" [(ngModel)]="form.defaultInstallments" [min]="1" [max]="120" />
        </div>
        <label class="field flex items-center gap-2">
          <p-toggleswitch [(ngModel)]="form.active" /> Proponibile nei nuovi contratti
        </label>
      </div>
      @if (error()) {
        <p-message severity="error" class="mt-2">{{ error() }}</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="open = false" />
        <p-button label="Salva" (onClick)="save()" [loading]="saving()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.num { text-align: right; }`,
})
export class CatalogPage {
  private readonly api = inject(CatalogApi);
  private readonly messages = inject(MessageService);

  protected readonly rows = signal<CatalogItem[]>([]);
  protected readonly editing = signal<CatalogItem | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected open = false;
  protected form: CatalogForm = this.blank();

  constructor() {
    this.load();
  }

  private blank(): CatalogForm {
    return { code: '', name: '', description: '', defaultPrice: null, defaultInstallments: 12, active: true };
  }

  private load() {
    this.api.list(true).subscribe((r) => this.rows.set(r));
  }

  protected edit(item: CatalogItem | null) {
    this.editing.set(item);
    this.error.set(null);
    this.form = item
      ? {
          code: item.code,
          name: item.name,
          description: item.description ?? '',
          defaultPrice: Number(item.defaultPrice),
          defaultInstallments: item.defaultInstallments,
          active: item.active,
        }
      : this.blank();
    this.open = true;
  }

  protected save() {
    const f = this.form;
    if (!f.code.trim() || !f.name.trim() || f.defaultPrice === null || !f.defaultInstallments) {
      this.error.set('Codice, nome, prezzo e mensilità sono obbligatori.');
      return;
    }
    const body = {
      name: f.name.trim(),
      description: f.description.trim() || null,
      defaultPrice: fromCents(toCents(f.defaultPrice)),
      defaultInstallments: f.defaultInstallments,
      active: f.active,
    };
    const current = this.editing();
    const req = current ? this.api.update(current.id, body) : this.api.create({ ...body, code: f.code.trim().toUpperCase() });
    this.saving.set(true);
    req.subscribe({
      next: () => {
        this.saving.set(false);
        this.open = false;
        this.messages.add({ severity: 'success', summary: 'Servizio salvato' });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
