import { Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import type { WhatsappTemplate, WhatsappTemplateSent } from '../core/api/models';
import { WhatsappApi } from '../core/api/whatsapp.api';
import { apiErrorMessage } from '../core/http/api.interceptor';

/** Testo del modello con i valori al posto di {{1}}, {{2}}… (come lo compone il BE). */
export function fillTemplate(t: Pick<WhatsappTemplate, 'body' | 'variables'>, values: Record<string, string>): string {
  return t.body.replace(/\{\{\s*(\d+)\s*\}\}/g, (all, n: string) => {
    const key = t.variables[Number(n) - 1];
    if (key === undefined) return all;
    return (values[key] ?? '').replace(/\s+/g, ' ').trim() || '-';
  });
}

/**
 * Invio di un modello WhatsApp approvato (13c), a una conversazione o a un cliente: si sceglie il modello,
 * il gestionale propone i dati che conosce, l'operatore completa o corregge e vede il messaggio finale.
 */
@Component({
  selector: 'app-whatsapp-template-dialog',
  imports: [FormsModule, Button, Dialog, InputText, Message, Select],
  template: `
    <p-dialog header="Invia un modello WhatsApp" [(visible)]="visible" [modal]="true" [style]="{ width: '40rem' }" [draggable]="false" (onShow)="load()">
      <div class="body">
        <div class="field">
          <label for="wa-tpl">Modello</label>
          <p-select inputId="wa-tpl" [options]="templates()" optionLabel="name" [ngModel]="template()" (ngModelChange)="pick($event)" placeholder="Scegli il modello" [fluid]="true" [filter]="templates().length > 8" filterBy="name" appendTo="body" />
        </div>
        @if (template(); as t) {
          @if (t.variables.length) {
            <div class="vars">
              @for (key of t.variables; track $index) {
                <div class="field">
                  <label [for]="'wa-v-' + $index">{{ '{{' + ($index + 1) + '}}' }} · {{ labelOf(key) }}</label>
                  <input pInputText [id]="'wa-v-' + $index" [ngModel]="values()[key] ?? ''" (ngModelChange)="setValue(key, $event)" maxlength="300" [placeholder]="known(key) ? '' : 'Da scrivere'" />
                </div>
              }
            </div>
          }
          <div class="phone">
            <div class="bubble">{{ text() }}</div>
          </div>
          @if (problem(); as p) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ p }}</p-message>
          } @else if (t.replyDepartment) {
            <div class="muted hint"><i class="pi pi-directions"></i> Se il cliente risponde, la chat va direttamente al reparto del modello.</div>
          }
        }
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Invia" icon="pi pi-send" [loading]="sending()" [disabled]="!template() || !!problem() || loading()" (onClick)="send()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .body { display: flex; flex-direction: column; gap: 0.9rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    .field label { font-size: 0.85rem; font-weight: 500; }
    .vars { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem 0.9rem; }
    .phone { background: var(--p-surface-50); border: 1px solid var(--p-surface-200); border-radius: 0.75rem; padding: 0.9rem; }
    .bubble { background: var(--p-primary-50); border: 1px solid var(--p-primary-100); border-radius: 0.6rem; padding: 0.55rem 0.75rem; max-width: 85%; margin-left: auto; white-space: pre-wrap; box-shadow: 0 1px 1px rgb(0 0 0 / 0.08); font-size: 0.92rem; }
    .hint { font-size: 0.85rem; display: flex; gap: 0.4rem; align-items: center; }
  `,
})
export class WhatsappTemplateDialog {
  private readonly api = inject(WhatsappApi);
  private readonly toast = inject(MessageService);

  readonly visible = model(false);
  readonly conversationId = input<string | null>(null);
  readonly clientId = input<string | null>(null);
  readonly sent = output<WhatsappTemplateSent>();

  protected readonly templates = signal<WhatsappTemplate[]>([]);
  private readonly labels = signal<Record<string, string>>({});
  protected readonly template = signal<WhatsappTemplate | null>(null);
  protected readonly values = signal<Record<string, string>>({});
  private readonly proposed = signal<Record<string, string>>({});
  protected readonly serverProblem = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly sending = signal(false);
  protected readonly text = computed(() => {
    const t = this.template();
    return t ? fillTemplate(t, this.values()) : '';
  });
  protected readonly problem = computed(() => {
    if (this.serverProblem()) return this.serverProblem();
    const t = this.template();
    const missing = t?.variables.filter((k) => !(this.values()[k] ?? '').trim()) ?? [];
    return missing.length ? `Completa: ${missing.map((k) => this.labelOf(k)).join(', ')}` : null;
  });

  constructor() {
    // Cambiando destinatario si riparte da capo.
    effect(() => {
      this.conversationId();
      this.clientId();
      untracked(() => this.template.set(null));
    });
  }

  protected load() {
    this.api.templates().subscribe((list) => this.templates.set(list.filter((t) => t.active)));
    if (!Object.keys(this.labels()).length) this.api.templateVariables().subscribe((vs) => this.labels.set(Object.fromEntries(vs.map((v) => [v.key, v.label]))));
    const t = this.template();
    if (t) this.pick(t);
  }

  protected labelOf(key: string) {
    return this.labels()[key] ?? key;
  }

  protected known(key: string) {
    return key in this.labels();
  }

  protected setValue(key: string, value: string) {
    this.values.update((v) => ({ ...v, [key]: value }));
  }

  protected pick(t: WhatsappTemplate | null) {
    this.template.set(t);
    this.serverProblem.set(null);
    this.values.set({});
    if (!t) return;
    this.loading.set(true);
    this.api.previewTemplate(t.id, this.target()).subscribe({
      next: (p) => {
        this.loading.set(false);
        this.proposed.set(p.values);
        this.values.set({ ...p.values });
        this.serverProblem.set(p.problem);
      },
      error: (e) => {
        this.loading.set(false);
        this.serverProblem.set(apiErrorMessage(e));
      },
    });
  }

  protected send() {
    const t = this.template();
    if (!t) return;
    // Al BE solo i valori cambiati o scritti dall'operatore.
    const values = Object.fromEntries(Object.entries(this.values()).filter(([k, v]) => v !== this.proposed()[k]));
    this.sending.set(true);
    this.api.sendTemplate({ templateId: t.id, ...this.target(), values }).subscribe({
      next: (r) => {
        this.sending.set(false);
        this.visible.set(false);
        this.template.set(null);
        this.toast.add({ severity: 'success', summary: 'Modello inviato', detail: t.name });
        this.sent.emit(r);
      },
      error: (e) => {
        this.sending.set(false);
        this.toast.add({ severity: 'error', summary: 'Modello non inviato', detail: apiErrorMessage(e) });
      },
    });
  }

  private target() {
    const conversationId = this.conversationId();
    return conversationId ? { conversationId } : { clientId: this.clientId()! };
  }
}
