import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { MAIL_ACCOUNT_KIND_LABELS, MAIL_ACCOUNT_PURPOSE_LABELS, toOptions } from '../../core/api/labels';
import type { MailAccount, MailAccountKind, MailAccountPurpose } from '../../core/api/models';
import { SettingsApi, type MailAccountPayload } from '../../core/api/settings.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface MailAccountForm {
  kind: MailAccountKind;
  name: string;
  address: string;
  fromName: string;
  smtpHost: string;
  smtpPort: number | null;
  smtpSecure: boolean;
  smtpAllowPlain: boolean;
  username: string;
  password: string;
  clearPassword: boolean;
  purpose: MailAccountPurpose;
  active: boolean;
}

const empty = (kind: MailAccountKind): MailAccountForm => ({
  kind,
  name: '',
  address: '',
  fromName: '',
  smtpHost: '',
  smtpPort: 465,
  smtpSecure: true,
  smtpAllowPlain: false,
  username: '',
  password: '',
  clearPassword: false,
  purpose: 'DEFAULT',
  active: true,
});

/** Creazione e modifica di una casella email o PEC. La password si scrive soltanto. */
@Component({
  selector: 'app-mail-account-dialog',
  imports: [FormsModule, Button, Dialog, InputNumber, InputText, Message, Password, Select, SelectButton, ToggleSwitch],
  template: `
    <p-dialog
      [header]="account() ? account()!.name : 'Nuova casella'"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [style]="{ width: 'min(760px, 95vw)' }"
      [draggable]="false"
    >
      @if (error()) {
        <p-message severity="error" class="mb-3">{{ error() }}</p-message>
      }
      <div class="form-grid">
        <div class="field span-4">
          <label>Tipo</label>
          <p-selectbutton [options]="kindOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.kind" [allowEmpty]="false" [disabled]="!!account()" />
        </div>
        <div class="field span-4">
          <label for="ma-name">Nome *</label>
          <input pInputText id="ma-name" [(ngModel)]="form.name" placeholder="es. Email clienti" />
        </div>
        <div class="field span-4">
          <label>Uso</label>
          <p-select [options]="purposeOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.purpose" appendTo="body" />
        </div>
        <div class="field span-6">
          <label for="ma-address">Indirizzo mittente *</label>
          <input pInputText id="ma-address" type="email" [(ngModel)]="form.address" [placeholder]="form.kind === 'PEC' ? 'studio@pec.it' : 'info@studio.it'" />
        </div>
        <div class="field span-6">
          <label for="ma-from">Nome mittente</label>
          <input pInputText id="ma-from" [(ngModel)]="form.fromName" placeholder="es. ragione sociale" />
        </div>

        <div class="field section-title">Server di invio (SMTP)</div>
        <div class="field span-5">
          <label for="ma-host">Server *</label>
          <input pInputText id="ma-host" [(ngModel)]="form.smtpHost" [placeholder]="form.kind === 'PEC' ? 'smtps.pec.provider.it' : 'smtp.provider.it'" />
        </div>
        <div class="field span-3">
          <label for="ma-port">Porta *</label>
          <p-inputnumber inputId="ma-port" [(ngModel)]="form.smtpPort" [min]="1" [max]="65535" [useGrouping]="false" [fluid]="true" />
        </div>
        <div class="field span-4">
          <label>Sicurezza</label>
          <p-select [options]="securityOptions" optionLabel="label" optionValue="value" [ngModel]="security()" (ngModelChange)="setSecurity($event)" appendTo="body" />
        </div>
        <div class="field span-6">
          <label for="ma-user">Utente</label>
          <input pInputText id="ma-user" [(ngModel)]="form.username" [placeholder]="form.address || 'di solito è l\\'indirizzo'" autocomplete="off" />
        </div>
        <div class="field span-6">
          <label for="ma-pass">Password</label>
          <p-password
            inputId="ma-pass"
            [(ngModel)]="form.password"
            [feedback]="false"
            [toggleMask]="true"
            [fluid]="true"
            autocomplete="new-password"
            [placeholder]="account()?.passwordSet && !form.clearPassword ? 'Impostata: lascia vuoto per non cambiarla' : ''"
          />
          @if (account()?.passwordSet) {
            <label class="inline"><p-toggleswitch [(ngModel)]="form.clearPassword" /> Rimuovi la password salvata</label>
          }
        </div>
        <div class="field">
          <label class="inline">
            <p-toggleswitch [(ngModel)]="form.active" />
            Attiva: è la casella usata per l'invio ({{ kindLabel(form.kind) }}, uso "{{ purposeLabel(form.purpose) }}")
          </label>
        </div>
      </div>
      <p class="muted small">
        La password è conservata cifrata e non viene mai mostrata. Dopo il salvataggio usa "Prova connessione" per verificare i dati.
      </p>
      <ng-template #footer>
        @if (account()) {
          <p-button label="Elimina" severity="danger" [text]="true" icon="pi pi-trash" (onClick)="deleted.emit(account()!)" />
        }
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Salva" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .section-title { font-weight: 600; margin-top: 0.5rem; border-top: 1px solid var(--p-surface-200); padding-top: 0.75rem; }
    .inline { display: flex; flex-direction: row; align-items: center; gap: 0.5rem; margin-top: 0.4rem; font-weight: 400; cursor: pointer; }
    .small { font-size: 0.85rem; margin: 1rem 0 0; }
  `,
})
export class MailAccountDialog {
  readonly visible = model(false);
  readonly account = input<MailAccount | null>(null);
  readonly defaultKind = input<MailAccountKind>('SMTP');
  readonly saved = output<MailAccount>();
  readonly deleted = output<MailAccount>();

  private readonly api = inject(SettingsApi);
  private readonly messages = inject(MessageService);

  protected readonly kindOptions = toOptions(MAIL_ACCOUNT_KIND_LABELS);
  protected readonly purposeOptions = toOptions(MAIL_ACCOUNT_PURPOSE_LABELS);
  protected readonly securityOptions = [
    { label: 'TLS (porta 465)', value: 'TLS' },
    { label: 'STARTTLS (porta 587)', value: 'STARTTLS' },
    { label: 'Nessuna (solo server di prova)', value: 'NONE' },
  ];
  protected readonly kindLabel = (k: MailAccountKind) => MAIL_ACCOUNT_KIND_LABELS[k];
  protected readonly purposeLabel = (p: MailAccountPurpose) => MAIL_ACCOUNT_PURPOSE_LABELS[p];
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected form: MailAccountForm = empty('SMTP');
  protected readonly security = signal<'TLS' | 'STARTTLS' | 'NONE'>('TLS');

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const a = this.account();
      this.error.set(null);
      this.form = a
        ? {
            kind: a.kind,
            name: a.name,
            address: a.address,
            fromName: a.fromName ?? '',
            smtpHost: a.smtpHost,
            smtpPort: a.smtpPort,
            smtpSecure: a.smtpSecure,
            smtpAllowPlain: a.smtpAllowPlain,
            username: a.username ?? '',
            password: '',
            clearPassword: false,
            purpose: a.purpose,
            active: a.active,
          }
        : empty(this.defaultKind());
      this.security.set(this.form.smtpSecure ? 'TLS' : this.form.smtpAllowPlain ? 'NONE' : 'STARTTLS');
    });
  }

  /** Cambiando la sicurezza si propone la porta abituale, se era quella dell'altra modalità. */
  protected setSecurity(value: 'TLS' | 'STARTTLS' | 'NONE') {
    this.security.set(value);
    this.form.smtpSecure = value === 'TLS';
    this.form.smtpAllowPlain = value === 'NONE';
    if (value === 'TLS' && this.form.smtpPort === 587) this.form.smtpPort = 465;
    if (value === 'STARTTLS' && this.form.smtpPort === 465) this.form.smtpPort = 587;
  }

  protected save() {
    const f = this.form;
    if (!f.name.trim() || !f.address.trim() || !f.smtpHost.trim() || !f.smtpPort) {
      this.error.set('Compila nome, indirizzo, server e porta');
      return;
    }
    const current = this.account();
    const body: MailAccountPayload = {
      name: f.name.trim(),
      address: f.address.trim(),
      fromName: f.fromName.trim() || null,
      smtpHost: f.smtpHost.trim(),
      smtpPort: f.smtpPort,
      smtpSecure: f.smtpSecure,
      smtpAllowPlain: f.smtpAllowPlain,
      username: f.username.trim() || null,
      purpose: f.purpose,
      active: f.active,
      ...(f.password ? { password: f.password } : f.clearPassword ? { clearPassword: true } : {}),
    };
    this.saving.set(true);
    (current ? this.api.updateMailAccount(current.id, body) : this.api.createMailAccount({ ...body, kind: f.kind })).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.visible.set(false);
        this.messages.add({ severity: 'success', summary: current ? 'Casella aggiornata' : 'Casella creata' });
        this.saved.emit(saved);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
