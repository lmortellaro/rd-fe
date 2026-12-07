import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Tooltip } from 'primeng/tooltip';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import type { Department, WhatsappTemplate, WhatsappTemplateInput, WhatsappTemplatePurpose, WhatsappTemplateVariable } from '../../core/api/models';
import { WhatsappApi } from '../../core/api/whatsapp.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { WhatsappService } from '../../core/whatsapp/whatsapp.service';
import { fillTemplate } from '../../shared/whatsapp-template-dialog';

export const PURPOSE_LABELS: Record<WhatsappTemplatePurpose, string> = {
  MANUAL: 'Invio dell’operatore',
  APPOINTMENT: 'Avviso di appuntamento',
  APPOINTMENT_REMINDER: 'Promemoria del giorno prima',
  DUNNING: 'Sollecito di pagamento',
};

/** Numeri dei segnaposto {{n}} nel testo, in ordine. */
const placeholders = (body: string) => [...new Set([...body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);

/** Modelli WhatsApp approvati (13c): testo, dati per i segnaposto, Content SID di Twilio, reparto delle risposte. */
@Component({
  selector: 'app-whatsapp-templates-admin',
  imports: [FormsModule, Button, Dialog, InputText, Message, Select, TableModule, Tag, Textarea, ToggleSwitch, Tooltip],
  template: `
    <div class="head">
      <div>
        <h3 class="cat-title">Modelli dei messaggi</h3>
        <p class="muted hint">
          Fuori dalle 24 ore dall’ultimo messaggio del cliente si può scrivere solo con un modello approvato da WhatsApp. Crea il modello su Twilio (Content Template
          Builder) con lo stesso testo, invialo in approvazione e incolla qui il suo Content SID (HX…).
        </p>
      </div>
      <p-button label="Nuovo modello" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="edit(null)" />
    </div>
    <p-table [value]="templates()" [tableStyle]="{ 'min-width': '50rem' }" size="small">
      <ng-template #header>
        <tr>
          <th>Modello</th>
          <th>Uso</th>
          <th>Risposte</th>
          <th>Twilio</th>
          <th style="width: 6rem">Attivo</th>
          <th style="width: 3.5rem"></th>
        </tr>
      </ng-template>
      <ng-template #body let-t>
        <tr [class.off]="!t.active">
          <td>
            <div class="name">{{ t.name }}</div>
            <div class="muted small mono">{{ t.code }}</div>
          </td>
          <td><p-tag [value]="purposeLabel(t)" [severity]="t.purpose === 'MANUAL' ? 'secondary' : 'info'" /></td>
          <td class="small">{{ replyLabel(t) }}</td>
          <td>
            @if (t.contentSid) {
              <span class="ok small"><i class="pi pi-check-circle"></i> Approvato</span>
            } @else {
              <span class="warn small" [pTooltip]="fake() ? 'Nel simulatore parte lo stesso' : 'Senza Content SID il modello non parte'"><i class="pi pi-exclamation-triangle"></i> Manca il SID</span>
            }
          </td>
          <td><p-toggleswitch [ngModel]="t.active" (ngModelChange)="setActive(t, $event)" /></td>
          <td><p-button icon="pi pi-pencil" [text]="true" severity="secondary" (onClick)="edit(t)" ariaLabel="Modifica" /></td>
        </tr>
      </ng-template>
    </p-table>

    <p-dialog [header]="editing() ? 'Modifica modello' : 'Nuovo modello'" [(visible)]="open" [modal]="true" [style]="{ width: '52rem' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8">
          <label for="wt-name">Nome *</label>
          <input pInputText id="wt-name" [(ngModel)]="draft.name" maxlength="120" />
        </div>
        <div class="field span-4">
          <label for="wt-code">Codice *</label>
          <input pInputText id="wt-code" class="mono" [ngModel]="draft.code" (ngModelChange)="draft.code = $event.toUpperCase()" [disabled]="!!editing()" maxlength="60" placeholder="ES_CODICE" />
        </div>
        <div class="field span-6">
          <label for="wt-purpose">Uso</label>
          <p-select inputId="wt-purpose" [options]="purposeOptions" optionLabel="label" optionValue="value" [ngModel]="draft.purpose" (ngModelChange)="draft.purpose = $event; purpose.set($event)" [fluid]="true" appendTo="body" />
        </div>
        <div class="field span-6">
          <label for="wt-reply">Se il cliente risponde</label>
          <p-select inputId="wt-reply" [options]="replyOptions()" optionLabel="label" optionValue="value" [(ngModel)]="draft.replyDepartment" [fluid]="true" appendTo="body" />
        </div>
        <div class="field span-12">
          <label for="wt-body">Testo approvato *</label>
          <textarea pTextarea id="wt-body" rows="4" [ngModel]="draft.body" (ngModelChange)="setBody($event)" maxlength="1024" [fluid]="true"></textarea>
          <small class="muted">Scrivi {{ '{{1}}' }}, {{ '{{2}}' }}… dove vanno i dati del cliente: per ognuno scegli qui sotto cosa metterci.</small>
        </div>
        @for (n of slots(); track n; let i = $index) {
          <div class="field span-6">
            <label [for]="'wt-v-' + i">{{ '{{' + n + '}}' }}</label>
            <p-select
              [inputId]="'wt-v-' + i"
              [options]="variableOptions()"
              optionLabel="label"
              optionValue="key"
              [ngModel]="draft.variables[i]"
              (ngModelChange)="setVariable(i, $event)"
              [filter]="true"
              filterBy="label"
              placeholder="Scegli il dato"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        }
        <div class="field span-6">
          <label for="wt-sid">Content SID di Twilio</label>
          <input pInputText id="wt-sid" class="mono" [(ngModel)]="draft.contentSid" placeholder="HX…" maxlength="34" />
        </div>
        <div class="field span-6">
          <label for="wt-active">Attivo</label>
          <div class="toggle-row"><p-toggleswitch inputId="wt-active" [(ngModel)]="draft.active" /> {{ draft.active ? 'Sì' : 'No' }}</div>
        </div>
        <div class="field span-12">
          <label>Anteprima</label>
          <div class="phone"><div class="bubble">{{ preview() }}</div></div>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="open = false" />
        <p-button label="Salva" icon="pi pi-check" [loading]="busy()" [disabled]="!draft.name.trim() || !draft.code.trim() || !draft.body.trim()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
    .head .cat-title { margin-bottom: 0.25rem; }
    .hint { margin-top: 0; max-width: 48rem; }
    .name { font-weight: 500; }
    .small { font-size: 0.85rem; }
    .off td { opacity: 0.55; }
    .ok { color: var(--p-green-600); display: inline-flex; gap: 0.35rem; align-items: center; white-space: nowrap; }
    .warn { color: var(--p-orange-600); display: inline-flex; gap: 0.35rem; align-items: center; white-space: nowrap; }
    .toggle-row { display: flex; align-items: center; gap: 0.6rem; min-height: 2.5rem; }
    .phone { background: var(--p-surface-50); border: 1px solid var(--p-surface-200); border-radius: 0.75rem; padding: 0.9rem; }
    .bubble { background: var(--p-primary-50); border: 1px solid var(--p-primary-100); border-radius: 0.6rem; padding: 0.55rem 0.75rem; max-width: 85%; margin-left: auto; white-space: pre-wrap; font-size: 0.92rem; }
  `,
})
export class WhatsappTemplatesAdmin {
  private readonly api = inject(WhatsappApi);
  private readonly toast = inject(MessageService);
  private readonly wa = inject(WhatsappService);
  protected readonly fake = computed(() => this.wa.status()?.mode === 'fake');

  protected readonly purposeOptions = (Object.keys(PURPOSE_LABELS) as WhatsappTemplatePurpose[]).map((value) => ({ value, label: PURPOSE_LABELS[value] }));
  protected readonly templates = signal<WhatsappTemplate[]>([]);
  protected readonly variables = signal<WhatsappTemplateVariable[]>([]);
  protected readonly editing = signal<WhatsappTemplate | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected open = false;
  protected draft: WhatsappTemplateInput = this.empty();
  private readonly body = signal('');
  private readonly vars = signal<string[]>([]);
  protected readonly purpose = signal<WhatsappTemplatePurpose>('MANUAL');

  protected readonly slots = computed(() => placeholders(this.body()));
  protected readonly variableOptions = computed(() => this.variables());
  protected readonly preview = computed(() => {
    const labels = Object.fromEntries(this.variables().map((v) => [v.key, v.label]));
    const values = Object.fromEntries(this.vars().map((k) => [k, k ? `[${labels[k] ?? k}]` : '']));
    return fillTemplate({ body: this.body(), variables: this.vars() }, values);
  });
  protected readonly replyOptions = computed(() => [
    { value: null, label: this.purpose() === 'MANUAL' ? 'Torna a chi ha inviato' : this.purpose() === 'DUNNING' ? 'Menu dei reparti' : 'Reparto dell’appuntamento' },
    ...(Object.keys(DEPARTMENT_LABELS) as Department[]).map((d) => ({ value: d, label: `Direttamente al reparto ${DEPARTMENT_LABELS[d]}` })),
  ]);

  constructor() {
    this.reload();
    this.api.templateVariables().subscribe((v) => this.variables.set(v));
  }

  private empty(): WhatsappTemplateInput {
    return { code: '', name: '', purpose: 'MANUAL', contentSid: null, body: '', variables: [], replyDepartment: null, active: true };
  }

  protected purposeLabel(t: WhatsappTemplate) {
    return PURPOSE_LABELS[t.purpose];
  }

  protected replyLabel(t: WhatsappTemplate) {
    if (t.replyDepartment) return `Al reparto ${DEPARTMENT_LABELS[t.replyDepartment]}`;
    return t.purpose === 'MANUAL' ? 'A chi invia' : t.purpose === 'DUNNING' ? 'Menu dei reparti' : 'Al reparto dell’appuntamento';
  }

  protected reload() {
    this.api.templates().subscribe((t) => this.templates.set(t));
  }

  protected edit(t: WhatsappTemplate | null) {
    this.editing.set(t);
    this.error.set(null);
    this.draft = t ? { code: t.code, name: t.name, purpose: t.purpose, contentSid: t.contentSid, body: t.body, variables: [...t.variables], replyDepartment: t.replyDepartment, active: t.active } : this.empty();
    this.body.set(this.draft.body);
    this.vars.set(this.draft.variables);
    this.purpose.set(this.draft.purpose);
    this.open = true;
  }

  /** Un dato per segnaposto: la lista segue i {{n}} del testo. */
  protected setBody(body: string) {
    this.draft.body = body;
    this.body.set(body);
    const n = placeholders(body).length;
    this.draft.variables = Array.from({ length: n }, (_, i) => this.draft.variables[i] ?? '');
    this.vars.set([...this.draft.variables]);
  }

  protected setVariable(i: number, key: string) {
    this.draft.variables[i] = key;
    this.vars.set([...this.draft.variables]);
  }

  protected save() {
    const t = this.editing();
    if (this.draft.variables.some((v) => !v)) return this.error.set('Scegli il dato per ogni segnaposto');
    const body: WhatsappTemplateInput = { ...this.draft, contentSid: this.draft.contentSid?.trim() || null };
    this.busy.set(true);
    // Il codice non cambia dopo la creazione.
    const changes: Partial<WhatsappTemplateInput> = { ...body };
    delete changes.code;
    (t ? this.api.updateTemplate(t.id, changes) : this.api.createTemplate(body)).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.open = false;
        this.toast.add({ severity: 'success', summary: 'Modello salvato', detail: saved.name });
        this.reload();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected setActive(t: WhatsappTemplate, active: boolean) {
    this.api.updateTemplate(t.id, { active }).subscribe({
      next: () => this.reload(),
      error: (e) => {
        this.toast.add({ severity: 'warn', summary: 'Modello non aggiornato', detail: apiErrorMessage(e), life: 8000 });
        this.reload();
      },
    });
  }
}
