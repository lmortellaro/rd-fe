import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { MultiSelect } from 'primeng/multiselect';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { DocumentTypesApi } from '../../core/api/documents.api';
import {
  CONTRACT_PHASE_LABELS,
  CONTRACT_STATUS_LABELS,
  DEPARTMENT_LABELS,
  LENDER_KIND_LABELS,
  PEC_AUTOMATION_TARGET_LABELS,
  toOptions,
} from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type {
  Department,
  DocumentType,
  Lender,
  LenderKind,
  PecAutomation,
  PecAutomationPayload,
  PecAutomationTargetKind,
  PecAutomationTrigger,
  PecTemplateOption,
} from '../../core/api/models';
import { PecAutomationsApi } from '../../core/api/pec-automations.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface TargetDraft {
  key: number;
  kind: PecAutomationTargetKind;
  lenderKind: LenderKind | null;
  lenderId: string | null;
  templateCode: string | null;
}

/** Creazione e modifica di un'automazione PEC: quando scatta, a chi scrive, con quale testo. */
@Component({
  selector: 'app-automation-dialog',
  imports: [FormsModule, Button, Dialog, InputText, Message, MultiSelect, Select, SelectButton, Textarea, ToggleSwitch],
  template: `
    <p-dialog [header]="automation() ? automation()!.name : 'Nuova automazione PEC'" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [style]="{ width: 'min(64rem, 95vw)' }" [draggable]="false">
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-8">
          <label for="au-name">Nome *</label>
          <input pInputText id="au-name" [ngModel]="name()" (ngModelChange)="name.set($event)" placeholder="Es. Comunicazione mandato ai creditori" />
        </div>
        <div class="field span-4 switch">
          <label for="au-active">Attiva</label>
          <p-toggleswitch inputId="au-active" [ngModel]="active()" (ngModelChange)="active.set($event)" />
        </div>
        <div class="field">
          <label for="au-desc">Descrizione</label>
          <textarea pTextarea id="au-desc" rows="2" [ngModel]="description()" (ngModelChange)="description.set($event)"></textarea>
        </div>

        <h3 class="form-section-title">Quando</h3>
        <div class="field span-4">
          <label>Il contratto entra in</label>
          <p-selectbutton [options]="triggerKinds" optionLabel="label" optionValue="value" [ngModel]="triggerKind()" (ngModelChange)="setTriggerKind($event)" [allowEmpty]="false" />
        </div>
        <div class="field span-4">
          <label for="au-value">{{ triggerKind() === 'FASE' ? 'Fase' : 'Stato' }} *</label>
          <p-select inputId="au-value" [options]="triggerValues()" optionLabel="label" optionValue="value" [ngModel]="triggerValue()" (ngModelChange)="triggerValue.set($event)" [fluid]="true" appendTo="body" />
        </div>
        <div class="field span-4">
          <label for="au-dept">Casella del reparto</label>
          <p-select inputId="au-dept" [options]="departments" optionLabel="label" optionValue="value" [ngModel]="department()" (ngModelChange)="department.set($event)" [fluid]="true" appendTo="body" />
        </div>

        <h3 class="form-section-title">Cosa</h3>
        <div class="field span-6">
          <label for="au-text">Testo predefinito</label>
          <p-select inputId="au-text" [options]="texts()" optionLabel="name" optionValue="code" [ngModel]="templateCode()" (ngModelChange)="templateCode.set($event)" [showClear]="true" [fluid]="true" appendTo="body" placeholder="Nessuno" />
          <small class="muted">Vale per i destinatari senza un testo proprio e per i creditori senza testo in anagrafica.</small>
        </div>
        <div class="field span-6">
          <label for="au-att">Allega i documenti del contratto di tipo</label>
          <p-multiselect inputId="au-att" [options]="types()" optionLabel="name" optionValue="id" [ngModel]="attachmentTypeIds()" (ngModelChange)="attachmentTypeIds.set($event)" [fluid]="true" appendTo="body" placeholder="Nessun allegato" display="chip" />
        </div>
        <div class="field span-12 switch">
          <p-toggleswitch inputId="au-reply" [ngModel]="expectsReply()" (ngModelChange)="expectsReply.set($event)" />
          <label for="au-reply">Si attende risposta entro lo SLA di ciascun creditore</label>
        </div>

        <h3 class="form-section-title">A chi</h3>
        <div class="field">
          <div class="targets">
            @for (t of targets(); track t.key; let i = $index) {
              <div class="target">
                <p-select [options]="targetKinds" optionLabel="label" optionValue="value" [ngModel]="t.kind" (ngModelChange)="patch(i, { kind: $event })" appendTo="body" class="kind" [attr.aria-label]="'Destinatari ' + (i + 1)" />
                @if (t.kind === 'TIPO_CREDITORE') {
                  <p-select [options]="lenderKinds" optionLabel="label" optionValue="value" [ngModel]="t.lenderKind" (ngModelChange)="patch(i, { lenderKind: $event })" appendTo="body" placeholder="Tipo" class="who" />
                } @else if (t.kind === 'CREDITORE') {
                  <p-select [options]="lenders()" optionLabel="name" optionValue="id" [ngModel]="t.lenderId" (ngModelChange)="patch(i, { lenderId: $event })" [filter]="true" appendTo="body" placeholder="Creditore" class="who" />
                } @else {
                  <span class="who muted small">Una PEC per creditore, con le sue posizioni (o alla società di recupero affidataria)</span>
                }
                <p-select [options]="texts()" optionLabel="name" optionValue="code" [ngModel]="t.templateCode" (ngModelChange)="patch(i, { templateCode: $event })" [showClear]="true" appendTo="body" placeholder="Testo del creditore o predefinito" class="text" />
                <p-button icon="pi pi-trash" severity="secondary" [text]="true" [rounded]="true" (onClick)="remove(i)" [disabled]="targets().length === 1" ariaLabel="Togli" />
              </div>
            }
          </div>
          <div class="add">
            <p-button label="Aggiungi destinatari" icon="pi pi-plus" size="small" [text]="true" (onClick)="add()" />
            <small class="muted">Se un creditore rientra in più righe vale il testo della riga più specifica: creditore preciso, poi creditori delle posizioni, poi tipo.</small>
          </div>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Salva" icon="pi pi-check" [loading]="saving()" [disabled]="!valid()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .switch { flex-direction: row !important; align-items: center; gap: 0.6rem !important; }
    .targets { display: flex; flex-direction: column; gap: 0.5rem; }
    .target { display: grid; grid-template-columns: 15rem minmax(0, 1fr) minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; padding: 0.5rem; border: 1px solid var(--p-surface-200); border-radius: 8px; background: var(--p-surface-50); }
    @media (max-width: 900px) { .target { grid-template-columns: minmax(0, 1fr); } }
    .target .p-select { width: 100%; }
    .small { font-size: 0.85rem; }
    .add { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 0.4rem; }
  `,
})
export class AutomationDialog {
  private readonly api = inject(PecAutomationsApi);
  private readonly lendersApi = inject(LendersApi);
  private readonly typesApi = inject(DocumentTypesApi);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly automation = input<PecAutomation | null>(null);
  readonly saved = output<PecAutomation>();

  protected readonly triggerKinds = [
    { value: 'FASE', label: 'Fase' },
    { value: 'STATO', label: 'Stato' },
  ];
  protected readonly departments = toOptions(DEPARTMENT_LABELS);
  protected readonly targetKinds = toOptions(PEC_AUTOMATION_TARGET_LABELS);
  protected readonly lenderKinds = toOptions(LENDER_KIND_LABELS);

  protected readonly texts = signal<PecTemplateOption[]>([]);
  protected readonly types = signal<DocumentType[]>([]);
  protected readonly lenders = signal<Lender[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly active = signal(true);
  protected readonly triggerKind = signal<PecAutomationTrigger>('FASE');
  protected readonly triggerValue = signal('ONBOARDING');
  protected readonly department = signal<Department>('ASSISTENZA');
  protected readonly templateCode = signal<string | null>(null);
  protected readonly expectsReply = signal(true);
  protected readonly attachmentTypeIds = signal<string[]>([]);
  protected readonly targets = signal<TargetDraft[]>([]);
  private seq = 0;

  protected readonly triggerValues = computed(() => toOptions((this.triggerKind() === 'FASE' ? CONTRACT_PHASE_LABELS : CONTRACT_STATUS_LABELS) as Record<string, string>));
  protected readonly valid = computed(
    () =>
      this.name().trim().length >= 3 &&
      !!this.triggerValue() &&
      this.targets().length > 0 &&
      this.targets().every((t) => (t.kind !== 'TIPO_CREDITORE' || t.lenderKind) && (t.kind !== 'CREDITORE' || t.lenderId)),
  );

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      if (!this.texts().length) this.lendersApi.pecTemplates().subscribe((t) => this.texts.set(t));
      if (!this.types().length) this.typesApi.types().subscribe((t) => this.types.set(t));
      if (!this.lenders().length) this.lendersApi.list({ pageSize: 100 }).subscribe((p) => this.lenders.set(p.items));
      const a = this.automation();
      this.error.set(null);
      this.name.set(a?.name ?? '');
      this.description.set(a?.description ?? '');
      this.active.set(a?.active ?? true);
      this.triggerKind.set(a?.triggerKind ?? 'FASE');
      this.triggerValue.set(a?.triggerValue ?? 'ONBOARDING');
      this.department.set(a?.department ?? 'ASSISTENZA');
      this.templateCode.set(a?.templateCode ?? null);
      this.expectsReply.set(a?.expectsReply ?? true);
      this.attachmentTypeIds.set(a?.attachmentTypeIds ?? []);
      this.targets.set(
        a?.targets.length
          ? a.targets.map((t) => ({ key: ++this.seq, kind: t.kind, lenderKind: t.lenderKind, lenderId: t.lender?.id ?? null, templateCode: t.templateCode }))
          : [{ key: ++this.seq, kind: 'CREDITORI_POSIZIONI', lenderKind: null, lenderId: null, templateCode: null }],
      );
    });
  }

  protected setTriggerKind(k: PecAutomationTrigger) {
    this.triggerKind.set(k);
    this.triggerValue.set(k === 'FASE' ? 'ONBOARDING' : 'SOSPESO');
  }

  protected patch(i: number, p: Partial<TargetDraft>) {
    this.targets.update((list) => list.map((t, j) => (j === i ? { ...t, ...p } : t)));
  }

  protected add() {
    this.targets.update((list) => [...list, { key: ++this.seq, kind: 'CREDITORE', lenderKind: null, lenderId: null, templateCode: null }]);
  }

  protected remove(i: number) {
    this.targets.update((list) => list.filter((_, j) => j !== i));
  }

  protected save() {
    if (!this.valid()) return;
    const body: PecAutomationPayload = {
      name: this.name().trim(),
      description: this.description().trim() || null,
      active: this.active(),
      triggerKind: this.triggerKind(),
      triggerValue: this.triggerValue(),
      department: this.department(),
      templateCode: this.templateCode(),
      expectsReply: this.expectsReply(),
      attachmentTypeIds: this.attachmentTypeIds(),
      targets: this.targets().map((t) => ({
        kind: t.kind,
        lenderKind: t.kind === 'TIPO_CREDITORE' ? t.lenderKind : null,
        lenderId: t.kind === 'CREDITORE' ? t.lenderId : null,
        templateCode: t.templateCode,
      })),
    };
    const current = this.automation();
    this.saving.set(true);
    (current ? this.api.update(current.id, body) : this.api.create(body)).subscribe({
      next: (a) => {
        this.saving.set(false);
        this.visible.set(false);
        this.messages.add({ severity: 'success', summary: current ? 'Automazione aggiornata' : 'Automazione creata' });
        this.saved.emit(a);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
