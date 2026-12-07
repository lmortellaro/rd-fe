import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Password } from 'primeng/password';
import { Tag } from 'primeng/tag';
import type { WhatsappConfig, WhatsappConfigUpdate } from '../../core/api/models';
import { WhatsappApi } from '../../core/api/whatsapp.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/**
 * Account WhatsApp Business sulla Cloud API di Meta (13d). I segreti (token di accesso, app secret) non tornano mai
 * dal server: si vede solo "impostato" e si riscrivono per cambiarli. Mostra URL di callback e token di verifica da
 * copiare su Meta.
 */
@Component({
  selector: 'app-whatsapp-meta-credentials',
  imports: [FormsModule, Button, InputText, Password, Tag],
  template: `
    @if (config(); as c) {
      <div class="head">
        <h3 class="cat-title">Collegamento con Meta (WhatsApp Cloud API)</h3>
        @if (c.complete) {
          <p-tag severity="success" value="Configurato" icon="pi pi-check" />
        } @else {
          <p-tag severity="warn" value="Da completare" icon="pi pi-exclamation-circle" />
        }
      </div>
      <div class="form-grid">
        <div class="field span-6">
          <label for="m-phone">Phone number ID</label>
          <input pInputText id="m-phone" [(ngModel)]="form.phoneNumberId" placeholder="106540352242922" class="mono" autocomplete="off" inputmode="numeric" />
        </div>
        <div class="field span-6">
          <label for="m-waba">WhatsApp Business Account ID</label>
          <input pInputText id="m-waba" [(ngModel)]="form.wabaId" placeholder="102290129340398" class="mono" autocomplete="off" inputmode="numeric" />
        </div>
        <div class="field span-6">
          <label for="m-token">Token di accesso (utente di sistema)</label>
          <p-password inputId="m-token" [(ngModel)]="accessToken" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password"
            [placeholder]="c.accessTokenSet ? 'Impostato: scrivi per cambiarlo' : 'EAAG…, permanente'" />
        </div>
        <div class="field span-6">
          <label for="m-secret">App secret</label>
          <p-password inputId="m-secret" [(ngModel)]="appSecret" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password"
            [placeholder]="c.appSecretSet ? 'Impostato: scrivi per cambiarlo' : 'Verifica che le notifiche arrivino da Meta'" />
        </div>
        <div class="field span-6">
          <label for="m-verify">Token di verifica del webhook</label>
          <input pInputText id="m-verify" [(ngModel)]="form.verifyToken" class="mono" autocomplete="off" />
        </div>
        <div class="field span-6">
          <label for="m-version">Versione della Graph API</label>
          <input pInputText id="m-version" [(ngModel)]="form.apiVersion" class="mono" placeholder="v27.0" maxlength="6" />
        </div>
      </div>
      <div class="actions">
        <p-button label="Salva collegamento" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </div>

      <div class="howto">
        <h3>Da impostare su Meta</h3>
        <ol>
          <li>Nell’app Meta (tipo Business) aggiungi il prodotto WhatsApp e il numero aziendale; copia qui Phone number ID e WhatsApp Business Account ID.</li>
          <li>
            In Business Manager crea un utente di sistema con un token permanente con i permessi <span class="mono">whatsapp_business_messaging</span> e
            <span class="mono">whatsapp_business_management</span>. L’app secret è in Impostazioni app → Di base.
          </li>
          <li>
            WhatsApp → Configurazione → Webhook: URL di callback
            <span class="url mono">{{ c.callbackUrl }}</span>
            <p-button icon="pi pi-copy" [text]="true" size="small" (onClick)="copy(c.callbackUrl)" ariaLabel="Copia l’URL" />
            e token di verifica
            <span class="url mono">{{ c.verifyToken ?? '—' }}</span>
            @if (c.verifyToken) {
              <p-button icon="pi pi-copy" [text]="true" size="small" (onClick)="copy(c.verifyToken)" ariaLabel="Copia il token" />
            }
          </li>
          <li>Iscrivi il webhook ai campi <span class="mono">messages</span> e <span class="mono">message_template_status_update</span>.</li>
        </ol>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; }
    .head { display: flex; align-items: center; gap: 0.75rem; }
    .head .cat-title { margin: 0; }
    h3 { font-size: 1rem; margin: 0; }
    .actions { display: flex; justify-content: flex-end; }
    .actions ::ng-deep .p-button { white-space: nowrap; }
    .howto ol { margin: 0.5rem 0 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.35rem; color: var(--p-text-muted-color); font-size: 0.9rem; }
    .url { font-size: 0.82rem; background: var(--p-surface-100); padding: 0.05rem 0.35rem; border-radius: 4px; word-break: break-all; color: var(--p-text-color); }
  `,
})
export class WhatsappMetaCredentials {
  private readonly api = inject(WhatsappApi);
  private readonly messages = inject(MessageService);
  protected readonly config = signal<WhatsappConfig | null>(null);
  protected readonly saving = signal(false);
  readonly saved = output<WhatsappConfig>();
  protected form = { phoneNumberId: '', wabaId: '', verifyToken: '', apiVersion: '' };
  protected accessToken = '';
  protected appSecret = '';

  constructor() {
    this.api.config().subscribe((c) => this.set(c));
  }

  private set(c: WhatsappConfig) {
    this.config.set(c);
    this.form = { phoneNumberId: c.phoneNumberId ?? '', wabaId: c.wabaId ?? '', verifyToken: c.verifyToken ?? '', apiVersion: c.apiVersion };
    this.accessToken = '';
    this.appSecret = '';
  }

  protected copy(text: string) {
    void navigator.clipboard?.writeText(text);
    this.messages.add({ severity: 'info', summary: 'Copiato' });
  }

  protected save() {
    const c = this.config();
    const body: WhatsappConfigUpdate = {
      phoneNumberId: this.form.phoneNumberId.trim() || null,
      wabaId: this.form.wabaId.trim() || null,
      ...(this.form.verifyToken.trim() && this.form.verifyToken.trim() !== c?.verifyToken ? { verifyToken: this.form.verifyToken.trim() } : {}),
      ...(this.form.apiVersion.trim() && this.form.apiVersion.trim() !== c?.apiVersion ? { apiVersion: this.form.apiVersion.trim() } : {}),
      ...(this.accessToken.trim() ? { accessToken: this.accessToken.trim() } : {}),
      ...(this.appSecret.trim() ? { appSecret: this.appSecret.trim() } : {}),
    };
    this.saving.set(true);
    this.api.updateConfig(body).subscribe({
      next: (cfg) => {
        this.saving.set(false);
        this.set(cfg);
        this.saved.emit(cfg);
        this.messages.add({ severity: 'success', summary: 'Collegamento salvato' });
      },
      error: (e) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }
}
