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
import { ToggleSwitch } from 'primeng/toggleswitch';
import { LegalApi } from '../../core/api/legal.api';
import type { LegalWorkType } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface Form {
  code: string;
  name: string;
  defaultDueDays: number | null;
  sortOrder: number | null;
  active: boolean;
}

/** Tipi di lavorazione legale con la scadenza proposta (scheda Lavorazioni delle Impostazioni). */
@Component({
  selector: 'app-legal-work-type-catalog',
  imports: [
    FormsModule,
    Button,
    Dialog,
    InputNumber,
    InputText,
    Message,
    TableModule,
    Tag,
    ToggleSwitch,
  ],
  template: `
    <div class="head">
      <p class="muted hint">
        I tipi di lavorazione delle pratiche legali. La scadenza proposta si calcola da oggi e si
        può cambiare su ogni lavorazione.
      </p>
      <p-button
        label="Nuovo tipo"
        icon="pi pi-plus"
        size="small"
        [outlined]="true"
        (onClick)="edit(null)"
      />
    </div>
    <p-table [value]="types()" size="small" [rowHover]="true">
      <ng-template #header>
        <tr>
          <th>Tipo</th>
          <th>Scadenza proposta</th>
          <th>Codice</th>
          <th></th>
        </tr>
      </ng-template>
      <ng-template #body let-t>
        <tr class="clickable" (click)="edit(t)">
          <td>{{ t.name }}</td>
          <td>
            {{
              t.defaultDueDays === null
                ? 'Nessuna'
                : t.defaultDueDays === 1
                  ? '1 giorno'
                  : t.defaultDueDays + ' giorni'
            }}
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

    <p-dialog
      [header]="editing() ? 'Modifica tipo' : 'Nuovo tipo di lavorazione legale'"
      [(visible)]="open"
      [modal]="true"
      [style]="{ width: '32rem' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8">
          <label for="lt-name">Nome</label><input pInputText id="lt-name" [(ngModel)]="form.name" />
        </div>
        <div class="field span-4">
          <label for="lt-code">Codice</label
          ><input
            pInputText
            id="lt-code"
            class="mono"
            [(ngModel)]="form.code"
            [disabled]="!!editing()"
          />
        </div>
        <div class="field span-8">
          <label for="lt-days">Scadenza proposta (giorni)</label>
          <p-inputnumber
            inputId="lt-days"
            [(ngModel)]="form.defaultDueDays"
            [min]="0"
            [max]="3650"
            [fluid]="true"
            placeholder="Nessuna"
          />
        </div>
        <div class="field span-4">
          <label for="lt-order">Ordine</label
          ><p-inputnumber
            inputId="lt-order"
            [(ngModel)]="form.sortOrder"
            [min]="0"
            [max]="9999"
            [fluid]="true"
          />
        </div>
        @if (editing()) {
          <div class="field">
            <label class="row"><p-toggleswitch [(ngModel)]="form.active" /> Attivo</label>
          </div>
        }
      </div>
      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="open = false" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .hint {
      font-size: 0.85rem;
      margin: 0;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 400;
      cursor: pointer;
    }
  `,
})
export class LegalWorkTypeCatalog {
  private readonly api = inject(LegalApi);
  private readonly messages = inject(MessageService);

  protected readonly types = signal<LegalWorkType[]>([]);
  protected readonly editing = signal<LegalWorkType | null>(null);
  protected readonly error = signal<string | null>(null);
  protected open = false;
  protected form: Form = { code: '', name: '', defaultDueDays: null, sortOrder: 0, active: true };

  constructor() {
    this.load();
  }

  private load() {
    this.api.workTypes(true).subscribe((t) => this.types.set(t));
  }

  protected edit(t: LegalWorkType | null) {
    this.error.set(null);
    this.editing.set(t);
    this.form = t
      ? {
          code: t.code,
          name: t.name,
          defaultDueDays: t.defaultDueDays,
          sortOrder: t.sortOrder,
          active: t.active,
        }
      : {
          code: '',
          name: '',
          defaultDueDays: null,
          sortOrder: (this.types().at(-1)?.sortOrder ?? 0) + 10,
          active: true,
        };
    this.open = true;
  }

  protected save() {
    const f = this.form;
    const t = this.editing();
    const body = {
      name: f.name.trim(),
      defaultDueDays: f.defaultDueDays ?? null,
      sortOrder: f.sortOrder ?? 0,
    };
    (t
      ? this.api.updateWorkType(t.id, { ...body, active: f.active })
      : this.api.createWorkType({ ...body, code: f.code.trim() })
    ).subscribe({
      next: () => {
        this.open = false;
        this.messages.add({ severity: 'success', summary: 'Tipo salvato' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }
}
