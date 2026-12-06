import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Password } from 'primeng/password';
import { Tag } from 'primeng/tag';
import type { TelephonyConfig, TelephonyConfigUpdate } from '../../core/api/models';
import { TelephonyApi } from '../../core/api/telephony.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/**
 * Credenziali Twilio del centralino (D37). I segreti non tornano mai dal server: si vedono solo
 * "impostato" e si riscrivono per cambiarli. Mostra gli indirizzi da configurare su Twilio.
 */
@Component({
  selector: 'app-telephony-credentials',
  imports: [FormsModule, Button, InputText, Password, Tag],
  template: `
    @if (config(); as c) {
      <div class="head">
        <h3>Account Twilio</h3>
        @if (c.complete) {
          <p-tag severity="success" value="Configurato" icon="pi pi-check" />
        } @else {
          <p-tag severity="warn" value="Da completare" icon="pi pi-exclamation-circle" />
        }
      </div>
      <div class="form-grid">
        <div class="field span-6">
          <label for="t-account">Account SID</label>
          <input pInputText id="t-account" [(ngModel)]="form.accountSid" placeholder="AC…" class="mono" autocomplete="off" />
        </div>
        <div class="field span-6">
          <label for="t-token">Auth Token</label>
          <p-password inputId="t-token" [(ngModel)]="authToken" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password"
            [placeholder]="c.authTokenSet ? 'Impostato: scrivi per cambiarlo' : 'Serve a verificare le richieste di Twilio'" />
        </div>
        <div class="field span-6">
          <label for="t-key">API Key SID</label>
          <input pInputText id="t-key" [(ngModel)]="form.apiKeySid" placeholder="SK…" class="mono" autocomplete="off" />
        </div>
        <div class="field span-6">
          <label for="t-secret">API Key Secret</label>
          <p-password inputId="t-secret" [(ngModel)]="apiKeySecret" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password"
            [placeholder]="c.apiKeySecretSet ? 'Impostato: scrivi per cambiarlo' : 'Firma i collegamenti del telefono nel browser'" />
        </div>
        <div class="field span-6">
          <label for="t-app">App TwiML (SID)</label>
          <input pInputText id="t-app" [(ngModel)]="form.twimlAppSid" placeholder="AP…" class="mono" autocomplete="off" />
        </div>
      </div>
      <div class="actions">
        <p-button label="Salva credenziali" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </div>

      <div class="howto">
        <h3>Da impostare su Twilio</h3>
        <ol>
          <li>
            Numero → Voice: “A call comes in” <span class="url mono">{{ c.webhooks.incoming }}</span> e “Call status changes”
            <span class="url mono">{{ c.webhooks.status }}</span> (HTTP POST).
          </li>
          <li>
            App TwiML → Voice: Request URL <span class="url mono">{{ c.webhooks.outgoing }}</span> e Status Callback
            <span class="url mono">{{ c.webhooks.status }}</span>: è quella che usano le chiamate in uscita.
          </li>
          <li>API Key di tipo Standard (Account → API keys). Le chiamate non vengono registrate.</li>
        </ol>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; }
    .head { display: flex; align-items: center; gap: 0.75rem; }
    h3 { font-size: 1rem; margin: 0; }
    .actions { display: flex; justify-content: flex-end; }
    .howto ol { margin: 0.5rem 0 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.35rem; color: var(--p-text-muted-color); font-size: 0.9rem; }
    .url { font-size: 0.82rem; background: var(--p-surface-100); padding: 0.05rem 0.35rem; border-radius: 4px; word-break: break-all; color: var(--p-text-color); }
  `,
})
export class TelephonyCredentials {
  private readonly api = inject(TelephonyApi);
  private readonly messages = inject(MessageService);
  protected readonly config = signal<TelephonyConfig | null>(null);
  protected readonly saving = signal(false);
  protected form: { accountSid: string; apiKeySid: string; twimlAppSid: string } = { accountSid: '', apiKeySid: '', twimlAppSid: '' };
  protected authToken = '';
  protected apiKeySecret = '';

  constructor() {
    this.api.config().subscribe((c) => this.set(c));
  }

  private set(c: TelephonyConfig) {
    this.config.set(c);
    this.form = { accountSid: c.accountSid ?? '', apiKeySid: c.apiKeySid ?? '', twimlAppSid: c.twimlAppSid ?? '' };
    this.authToken = '';
    this.apiKeySecret = '';
  }

  protected save() {
    const body: TelephonyConfigUpdate = {
      accountSid: this.form.accountSid.trim() || null,
      apiKeySid: this.form.apiKeySid.trim() || null,
      twimlAppSid: this.form.twimlAppSid.trim() || null,
      ...(this.authToken.trim() ? { authToken: this.authToken.trim() } : {}),
      ...(this.apiKeySecret.trim() ? { apiKeySecret: this.apiKeySecret.trim() } : {}),
    };
    this.saving.set(true);
    this.api.updateConfig(body).subscribe({
      next: (c) => {
        this.saving.set(false);
        this.set(c);
        this.messages.add({ severity: 'success', summary: 'Credenziali salvate' });
      },
      error: (e) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }
}
