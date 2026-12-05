import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import type { ActivityType, Department } from '../../core/api/models';
import { WorkLogsApi } from '../../core/api/work-logs.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface Form {
  code: string;
  name: string;
  department: Department | null;
  sortOrder: number | null;
  active: boolean;
}

/** Tipi di attività delle lavorazioni, per reparto (scheda delle Impostazioni). */
@Component({
  selector: 'app-activity-catalog',
  imports: [FormsModule, Button, Dialog, InputNumber, InputText, Message, Select, TableModule, Tag, ToggleSwitch],
  template: `
    <div class="head">
      <p class="muted hint">Le attività tra cui scegliere quando si registra una lavorazione. Ogni reparto vede le proprie e quelle comuni.</p>
      <p-button label="Nuova attività" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="edit(null)" />
    </div>
    <p-table [value]="types()" size="small" [rowHover]="true">
      <ng-template #header>
        <tr><th>Attività</th><th>Reparto</th><th>Codice</th><th></th></tr>
      </ng-template>
      <ng-template #body let-t>
        <tr class="clickable" (click)="edit(t)">
          <td>{{ t.name }}</td>
          <td>{{ t.department ? departments[t.department] : 'Tutti i reparti' }}</td>
          <td class="mono muted">{{ t.code }}</td>
          <td>
            @if (!t.active) {
              <p-tag value="Disattivata" severity="secondary" />
            }
          </td>
        </tr>
      </ng-template>
    </p-table>

    <p-dialog [header]="editing() ? 'Modifica attività' : 'Nuova attività'" [(visible)]="open" [modal]="true" [style]="{ width: '32rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8"><label for="at-name">Nome</label><input pInputText id="at-name" [(ngModel)]="form.name" /></div>
        <div class="field span-4"><label for="at-code">Codice</label><input pInputText id="at-code" class="mono" [(ngModel)]="form.code" [disabled]="!!editing()" /></div>
        <div class="field span-8">
          <label for="at-dep">Reparto</label>
          <p-select inputId="at-dep" [options]="departmentOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.department" [fluid]="true" appendTo="body" />
        </div>
        <div class="field span-4"><label for="at-order">Ordine</label><p-inputnumber inputId="at-order" [(ngModel)]="form.sortOrder" [min]="0" [max]="9999" [fluid]="true" /></div>
        @if (editing()) {
          <div class="field"><label class="row"><p-toggleswitch [(ngModel)]="form.active" /> Attiva</label></div>
        }
      </div>
      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="open = false" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .hint { font-size: 0.85rem; margin: 0; }
    .row { display: flex; align-items: center; gap: 0.5rem; font-weight: 400; cursor: pointer; }
  `,
})
export class ActivityCatalog {
  private readonly api = inject(WorkLogsApi);
  private readonly messages = inject(MessageService);

  protected readonly departments = DEPARTMENT_LABELS as Record<string, string>;
  protected readonly departmentOptions = [
    { label: 'Tutti i reparti', value: null },
    ...Object.entries(DEPARTMENT_LABELS).map(([value, label]) => ({ label, value })),
  ];
  protected readonly types = signal<ActivityType[]>([]);
  protected readonly editing = signal<ActivityType | null>(null);
  protected readonly error = signal<string | null>(null);
  protected open = false;
  protected form: Form = { code: '', name: '', department: null, sortOrder: 0, active: true };

  constructor() {
    this.load();
  }

  private load() {
    this.api.types(true).subscribe((t) => this.types.set(t));
  }

  protected edit(t: ActivityType | null) {
    this.error.set(null);
    this.editing.set(t);
    this.form = t
      ? { code: t.code, name: t.name, department: t.department, sortOrder: t.sortOrder, active: t.active }
      : { code: '', name: '', department: null, sortOrder: (this.types().at(-1)?.sortOrder ?? 0) + 10, active: true };
    this.open = true;
  }

  protected save() {
    const f = this.form;
    const t = this.editing();
    const body = { name: f.name.trim(), department: f.department, sortOrder: f.sortOrder ?? 0 };
    (t ? this.api.updateType(t.id, { ...body, active: f.active }) : this.api.createType({ ...body, code: f.code.trim() })).subscribe({
      next: () => {
        this.open = false;
        this.messages.add({ severity: 'success', summary: 'Attività salvata' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }
}
