import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { LENDER_KIND_LABELS, toOptions } from '../../core/api/labels';
import { LendersApi } from '../../core/api/lenders.api';
import type { Lender, LenderKind, PecTemplateOption } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/** Nome del tipo per i messaggi: "finanziaria" o "società di recupero". */
export const lenderNoun = (kind: LenderKind | undefined) => (kind === 'RECUPERO_CREDITI' ? 'società di recupero' : 'finanziaria');

/** Creazione e modifica di finanziarie, banche, società di recupero, SIC (anagrafica `lenders`). */
@Component({
  selector: 'app-lender-dialog',
  imports: [ReactiveFormsModule, Button, Dialog, InputNumber, InputText, Message, Select, Textarea],
  template: `
    <p-dialog
      [header]="lender() ? lender()!.name : 'Nuova ' + noun(defaultKind())"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: 'min(820px, 95vw)' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <form [formGroup]="form" class="form-grid" (ngSubmit)="save()">
        <div class="field span-8"><label>Nome *</label><input pInputText formControlName="name" /></div>
        <div class="field span-4">
          <label>Tipo *</label>
          <p-select formControlName="kind" [options]="kindOptions" optionLabel="label" optionValue="value" appendTo="body" />
        </div>
        <div class="field span-4"><label>Partita IVA</label><input pInputText formControlName="vatNumber" class="mono" maxlength="11" /></div>
        <div class="field span-4"><label>Codice fiscale</label><input pInputText formControlName="taxCode" class="mono" /></div>
        <div class="field span-4">
          <label>Giorni attesi per risposta PEC</label>
          <p-inputnumber formControlName="slaDays" [min]="1" [max]="365" [showButtons]="true" suffix=" gg" [fluid]="true" placeholder="Predefinito" />
        </div>
        <div class="field span-8">
          <label for="ld-pec-text">Testo delle PEC automatiche</label>
          <p-select inputId="ld-pec-text" formControlName="pecTemplateCode" [options]="pecTexts()" optionLabel="name" optionValue="code" [showClear]="true" appendTo="body" placeholder="Quello indicato dall'automazione" />
          <small class="muted">Usato dalle automazioni PEC quando non indicano un testo per questo destinatario. Lo SLA qui accanto fissa la risposta attesa.</small>
        </div>
        <div class="field span-4"><label>PEC</label><input pInputText formControlName="pec" type="email" /></div>
        <div class="field span-4"><label>Email</label><input pInputText formControlName="email" type="email" /></div>
        <div class="field span-4"><label>Telefono</label><input pInputText formControlName="phone" /></div>
        <div class="field span-6"><label>Indirizzo</label><input pInputText formControlName="address" /></div>
        <div class="field span-2"><label>CAP</label><input pInputText formControlName="zip" /></div>
        <div class="field span-2"><label>Città</label><input pInputText formControlName="city" /></div>
        <div class="field span-2"><label>Prov.</label><input pInputText formControlName="province" maxlength="2" /></div>
        <div class="field"><label>Note</label><textarea pTextarea formControlName="notes" rows="3"></textarea></div>
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        @if (lender() && auth.can('lenders.write')) {
          <p-button [label]="lender()!.archivedAt ? 'Ripristina' : 'Archivia'" severity="secondary" [text]="true" (onClick)="toggleArchive(lender()!)" />
        }
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        @if (auth.can('lenders.write')) {
          <p-button label="Salva" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
        }
      </ng-template>
    </p-dialog>
  `,
})
export class LenderDialog {
  readonly visible = model(false);
  /** Anagrafica da modificare; null = nuova. */
  readonly lender = input<Lender | null>(null);
  /** Tipo proposto per una nuova anagrafica. */
  readonly defaultKind = input<LenderKind>('FINANZIARIA');
  readonly saved = output<Lender>();

  protected readonly auth = inject(AuthService);
  private readonly api = inject(LendersApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  protected readonly kindOptions = toOptions(LENDER_KIND_LABELS);
  protected readonly noun = lenderNoun;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pecTexts = signal<PecTemplateOption[]>([]);

  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.nonNullable.group({
    kind: this.fb.nonNullable.control<LenderKind>('FINANZIARIA', Validators.required),
    name: ['', Validators.required],
    vatNumber: ['', Validators.pattern(/^[0-9]{11}$/)],
    taxCode: [''],
    pec: ['', Validators.email],
    email: ['', Validators.email],
    phone: [''],
    address: [''],
    zip: [''],
    city: [''],
    province: [''],
    // Vuoto in creazione: il BE usa il tempo predefinito delle impostazioni.
    slaDays: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(365)]),
    pecTemplateCode: this.fb.control<string | null>(null),
    notes: [''],
  });

  constructor() {
    // Ogni apertura riparte dai dati dell'anagrafica (o dal modulo vuoto).
    effect(() => {
      if (!this.visible()) return;
      if (!this.pecTexts().length) this.api.pecTemplates().subscribe((t) => this.pecTexts.set(t));
      const l = this.lender();
      this.error.set(null);
      if (l) {
        this.form.reset({
          kind: l.kind, name: l.name, vatNumber: l.vatNumber ?? '', taxCode: l.taxCode ?? '', pec: l.pec ?? '',
          email: l.email ?? '', phone: l.phone ?? '', address: l.address ?? '', zip: l.zip ?? '', city: l.city ?? '',
          province: l.province ?? '', slaDays: l.slaDays, pecTemplateCode: l.pecTemplateCode ?? null, notes: l.notes ?? '',
        });
      } else {
        this.form.reset({ kind: this.defaultKind() });
      }
      if (this.auth.can('lenders.write')) this.form.enable();
      else this.form.disable();
    });
  }

  protected save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const e = (s: string) => (s.trim() ? s.trim() : null);
    const body = {
      kind: v.kind, name: v.name.trim(), vatNumber: e(v.vatNumber), taxCode: e(v.taxCode)?.toUpperCase() ?? null,
      pec: e(v.pec), email: e(v.email), phone: e(v.phone), address: e(v.address), zip: e(v.zip), city: e(v.city),
      province: e(v.province)?.toUpperCase() ?? null, notes: e(v.notes), pecTemplateCode: v.pecTemplateCode ?? null, ...(v.slaDays ? { slaDays: v.slaDays } : {}),
    };
    const current = this.lender();
    this.saving.set(true);
    (current ? this.api.update(current.id, body) : this.api.create(body)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.visible.set(false);
        const noun = lenderNoun(saved.kind);
        this.messages.add({ severity: 'success', summary: current ? `Anagrafica aggiornata` : `${noun[0].toUpperCase()}${noun.slice(1)} creata` });
        this.saved.emit(saved);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected toggleArchive(l: Lender) {
    const archiving = !l.archivedAt;
    const noun = lenderNoun(l.kind);
    this.confirm.confirm({
      header: archiving ? `Archiviare la ${noun}?` : `Ripristinare la ${noun}?`,
      message: archiving ? 'Non sarà più selezionabile per nuove posizioni.' : 'Tornerà selezionabile.',
      acceptLabel: archiving ? 'Archivia' : 'Ripristina',
      rejectLabel: 'Annulla',
      accept: () =>
        (archiving ? this.api.archive(l.id) : this.api.restore(l.id)).subscribe((updated) => {
          this.visible.set(false);
          this.saved.emit(updated);
        }),
    });
  }
}
