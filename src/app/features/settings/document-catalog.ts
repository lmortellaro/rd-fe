import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { DocumentTypesApi } from '../../core/api/documents.api';
import type { DocumentKit, DocumentType } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface TypeForm {
  code: string;
  name: string;
  description: string;
  requiresSignature: boolean;
  sortOrder: number | null;
  active: boolean;
  keywords: string;
}

interface KitForm {
  code: string;
  name: string;
  description: string;
  isDefault: boolean;
  active: boolean;
  /** typeId → incluso / obbligatorio */
  items: Record<string, { included: boolean; required: boolean }>;
}

/** Tipi di documento e kit richiesti alla firma (scheda delle Impostazioni). */
@Component({
  selector: 'app-document-catalog',
  imports: [FormsModule, Button, Checkbox, Dialog, InputNumber, InputText, Message, TableModule, Tag, ToggleSwitch],
  template: `
    <div class="cols">
      <section>
        <div class="head">
          <h3>Kit di documenti</h3>
          <p-button label="Nuovo kit" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="editKit(null)" />
        </div>
        <p class="muted hint">Alla firma il gestionale chiede al cliente i documenti del kit del contratto, o di quello predefinito.</p>
        @for (k of kits(); track k.id) {
          <div class="kit" (click)="editKit(k)">
            <div class="kit-head">
              <span class="font-medium">{{ k.name }}</span>
              @if (k.isDefault) {
                <p-tag value="Predefinito" severity="info" />
              }
              @if (!k.active) {
                <p-tag value="Disattivato" severity="secondary" />
              }
            </div>
            <ul>
              @for (i of k.items; track i.typeId) {
                <li>{{ i.name }}@if (!i.required) {<small class="muted"> · facoltativo</small>}</li>
              }
            </ul>
          </div>
        }
      </section>

      <section>
        <div class="head">
          <h3>Tipi di documento</h3>
          <p-button label="Nuovo tipo" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="editType(null)" />
        </div>
        <p-table [value]="types()" size="small" [rowHover]="true">
          <ng-template #header>
            <tr><th>Tipo</th><th>Codice</th><th></th></tr>
          </ng-template>
          <ng-template #body let-t>
            <tr class="clickable" (click)="editType(t)">
              <td>
                {{ t.name }}
                @if (t.requiresSignature) {
                  <small class="muted"> · da firmare</small>
                }
                @if (t.filenameKeywords?.length) {
                  <div class="keywords muted"><i class="pi pi-tag"></i> {{ t.filenameKeywords.join(', ') }}</div>
                }
              </td>
              <td class="mono muted">{{ t.code }}</td>
              <td>
                @if (!t.active) {
                  <p-tag value="Disattivato" severity="secondary" />
                }
              </td>
            </tr>
          </ng-template>
        </p-table>
      </section>
    </div>

    <p-dialog [header]="typeEditing() ? 'Modifica tipo di documento' : 'Nuovo tipo di documento'" [(visible)]="typeOpen" [modal]="true" [style]="{ width: '34rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8"><label for="dt-name">Nome</label><input pInputText id="dt-name" [(ngModel)]="typeForm.name" /></div>
        <div class="field span-4"><label for="dt-code">Codice</label><input pInputText id="dt-code" class="mono" [(ngModel)]="typeForm.code" [disabled]="!!typeEditing()" /></div>
        <div class="field"><label for="dt-desc">Descrizione</label><input pInputText id="dt-desc" [(ngModel)]="typeForm.description" /></div>
        <div class="field">
          <label for="dt-kw">Parole chiave nel nome del file</label>
          <input pInputText id="dt-kw" [(ngModel)]="typeForm.keywords" placeholder="es. contratto, finanziamento" />
          <small class="muted">Separate da virgola. Un allegato PEC il cui nome contiene una di queste parole viene proposto con questo tipo, ma resta da verificare.</small>
        </div>
        <div class="field span-4"><label for="dt-order">Ordine</label><p-inputnumber inputId="dt-order" [(ngModel)]="typeForm.sortOrder" [min]="0" [max]="9999" [fluid]="true" /></div>
        <div class="field span-8 toggles">
          <label class="row"><p-toggleswitch [(ngModel)]="typeForm.requiresSignature" /> Va firmato dal cliente</label>
          @if (typeEditing()) {
            <label class="row"><p-toggleswitch [(ngModel)]="typeForm.active" /> Attivo</label>
          }
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="typeOpen = false" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="saveType()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="kitEditing() ? 'Modifica kit' : 'Nuovo kit'" [(visible)]="kitOpen" [modal]="true" [style]="{ width: '40rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8"><label for="dk-name">Nome</label><input pInputText id="dk-name" [(ngModel)]="kitForm.name" /></div>
        <div class="field span-4"><label for="dk-code">Codice</label><input pInputText id="dk-code" class="mono" [(ngModel)]="kitForm.code" [disabled]="!!kitEditing()" /></div>
        <div class="field"><label for="dk-desc">Descrizione</label><input pInputText id="dk-desc" [(ngModel)]="kitForm.description" /></div>
        <div class="field toggles">
          <label class="row"><p-toggleswitch [(ngModel)]="kitForm.isDefault" [disabled]="!!kitEditing()?.isDefault" /> Kit predefinito</label>
          @if (kitEditing() && !kitEditing()!.isDefault) {
            <label class="row"><p-toggleswitch [(ngModel)]="kitForm.active" /> Attivo</label>
          }
        </div>
      </div>
      <p-table [value]="activeTypes()" size="small" class="mt-2">
        <ng-template #header><tr><th style="width: 3rem"></th><th>Documento</th><th style="width: 8rem">Obbligatorio</th></tr></ng-template>
        <ng-template #body let-t>
          <tr>
            <td><p-checkbox [binary]="true" [(ngModel)]="kitForm.items[t.id].included" /></td>
            <td>{{ t.name }}</td>
            <td><p-checkbox [binary]="true" [(ngModel)]="kitForm.items[t.id].required" [disabled]="!kitForm.items[t.id].included" /></td>
          </tr>
        </ng-template>
      </p-table>
      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="kitOpen = false" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="saveKit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; }
    @media (max-width: 1100px) { .cols { grid-template-columns: 1fr; } }
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
    .keywords { font-size: 0.8rem; margin-top: 0.15rem; }
    h3 { margin: 0; font-size: 1.05rem; }
    .hint { font-size: 0.85rem; }
    .kit { border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.75rem 1rem; margin-bottom: 0.75rem; cursor: pointer; }
    .kit:hover { border-color: var(--p-primary-color); }
    .kit-head { display: flex; gap: 0.5rem; align-items: center; }
    .kit ul { margin: 0.4rem 0 0; padding-left: 1.2rem; }
    .toggles { flex-direction: row !important; gap: 1.5rem !important; align-items: center; }
    .row { display: flex; align-items: center; gap: 0.5rem; font-weight: 400; cursor: pointer; }
  `,
})
export class DocumentCatalog {
  private readonly api = inject(DocumentTypesApi);
  private readonly messages = inject(MessageService);

  protected readonly types = signal<DocumentType[]>([]);
  protected readonly activeTypes = signal<DocumentType[]>([]);
  protected readonly kits = signal<DocumentKit[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly typeEditing = signal<DocumentType | null>(null);
  protected typeOpen = false;
  protected typeForm: TypeForm = { code: '', name: '', description: '', requiresSignature: false, sortOrder: 0, active: true, keywords: '' };

  protected readonly kitEditing = signal<DocumentKit | null>(null);
  protected kitOpen = false;
  protected kitForm: KitForm = { code: '', name: '', description: '', isDefault: false, active: true, items: {} };

  constructor() {
    this.load();
  }

  private load() {
    this.api.types(true).subscribe((t) => {
      this.types.set(t);
      this.activeTypes.set(t.filter((x) => x.active));
    });
    this.api.kits(true).subscribe((k) => this.kits.set(k));
  }

  protected editType(t: DocumentType | null) {
    this.error.set(null);
    this.typeEditing.set(t);
    this.typeForm = t
      ? { code: t.code, name: t.name, description: t.description ?? '', requiresSignature: t.requiresSignature, sortOrder: t.sortOrder, active: t.active, keywords: (t.filenameKeywords ?? []).join(', ') }
      : { code: '', name: '', description: '', requiresSignature: false, sortOrder: (this.types().at(-1)?.sortOrder ?? 0) + 10, active: true, keywords: '' };
    this.typeOpen = true;
  }

  protected saveType() {
    const f = this.typeForm;
    const t = this.typeEditing();
    const filenameKeywords = f.keywords.split(',').map((k) => k.trim()).filter(Boolean);
    const body = { name: f.name.trim(), description: f.description.trim() || null, requiresSignature: f.requiresSignature, sortOrder: f.sortOrder ?? 0, filenameKeywords };
    (t ? this.api.updateType(t.id, { ...body, active: f.active }) : this.api.createType({ ...body, code: f.code.trim() })).subscribe({
      next: () => {
        this.typeOpen = false;
        this.messages.add({ severity: 'success', summary: 'Tipo di documento salvato' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }

  protected editKit(k: DocumentKit | null) {
    this.error.set(null);
    this.kitEditing.set(k);
    const items: KitForm['items'] = {};
    for (const t of this.activeTypes()) {
      const it = k?.items.find((i) => i.typeId === t.id);
      items[t.id] = { included: !!it, required: it?.required ?? true };
    }
    this.kitForm = k
      ? { code: k.code, name: k.name, description: k.description ?? '', isDefault: k.isDefault, active: k.active, items }
      : { code: '', name: '', description: '', isDefault: false, active: true, items };
    this.kitOpen = true;
  }

  protected saveKit() {
    const f = this.kitForm;
    const k = this.kitEditing();
    const items = this.activeTypes()
      .filter((t) => f.items[t.id]?.included)
      .map((t) => ({ typeId: t.id, required: f.items[t.id].required }));
    const body = { name: f.name.trim(), description: f.description.trim() || null, isDefault: f.isDefault, items };
    (k ? this.api.updateKit(k.id, { ...body, ...(k.isDefault ? {} : { active: f.active }) }) : this.api.createKit({ ...body, code: f.code.trim() })).subscribe({
      next: () => {
        this.kitOpen = false;
        this.messages.add({ severity: 'success', summary: 'Kit salvato' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }
}
