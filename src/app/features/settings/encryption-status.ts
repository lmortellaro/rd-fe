import { Component, computed, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { EncryptionApi } from '../../core/api/encryption.api';
import type { EncryptionStatus } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/**
 * Stato della cifratura dei segreti (password delle caselle, due fattori) e rotazione della chiave (D35).
 * La chiave non si cambia da qui: sta nella configurazione del server; qui si vede quando le vecchie
 * chiavi non servono più.
 */
@Component({
  selector: 'app-encryption-status',
  imports: [Button, Message, Tag],
  template: `
    @if (status(); as s) {
      @if (s.developmentKey) {
        <p-message severity="error" class="block mb-3">
          Il server usa la chiave di sviluppo: imposta SETTINGS_ENCRYPTION_KEY prima di salvare dati reali.
        </p-message>
      }
      <div class="facts">
        <div><small>Chiave attuale</small><strong class="mono">{{ s.keyId }}</strong></div>
        <div><small>Chiavi precedenti configurate</small><strong>{{ s.previousKeys }}</strong></div>
        <div>
          <small>Stato</small>
          @if (unreadable() > 0) {
            <p-tag severity="danger" value="Segreti illeggibili" icon="pi pi-exclamation-triangle" />
          } @else if (pending() > 0) {
            <p-tag severity="warn" value="Da ricifrare" icon="pi pi-refresh" />
          } @else {
            <p-tag severity="success" value="Tutto con la chiave attuale" icon="pi pi-check" />
          }
        </div>
      </div>

      <table class="grid">
        <thead>
          <tr><th></th><th>Da ricifrare</th><th>Illeggibili</th></tr>
        </thead>
        <tbody>
          <tr><td>Password delle caselle email e PEC</td><td>{{ s.pending.mailAccounts }}</td><td [class.bad]="s.unreadable.mailAccounts">{{ s.unreadable.mailAccounts }}</td></tr>
          <tr><td>Accesso a due fattori degli utenti</td><td>{{ s.pending.mfa }}</td><td [class.bad]="s.unreadable.mfa">{{ s.unreadable.mfa }}</td></tr>
          <tr><td>Credenziali del centralino</td><td>{{ s.pending.telephony ?? 0 }}</td><td [class.bad]="s.unreadable.telephony">{{ s.unreadable.telephony ?? 0 }}</td></tr>
          <tr><td>Credenziali WhatsApp (Meta)</td><td>{{ s.pending.whatsapp ?? 0 }}</td><td [class.bad]="s.unreadable.whatsapp">{{ s.unreadable.whatsapp ?? 0 }}</td></tr>
        </tbody>
      </table>

      @if (unreadable() > 0) {
        <p-message severity="error" class="block mb-3">
          Alcuni segreti sono cifrati con una chiave che il server non ha più: reinserisci le password delle caselle e le credenziali del centralino, azzera i due
          fattori degli utenti interessati (Utenti → Azzera due fattori), oppure rimetti la vecchia chiave tra le precedenti.
        </p-message>
      } @else if (pending() === 0 && s.previousKeys > 0) {
        <p-message severity="success" class="block mb-3">
          Nessun segreto usa più le chiavi precedenti: puoi togliere SETTINGS_ENCRYPTION_KEY_PREVIOUS dalla configurazione.
        </p-message>
      }

      <div class="actions">
        <p-button label="Ricifra ora" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="busy()" [disabled]="pending() === 0" (onClick)="rotate()" />
      </div>

      <div class="howto">
        <h3>Come cambiare la chiave</h3>
        <ol>
          <li>Genera una nuova chiave sul server: <span class="mono">openssl rand -base64 32</span>.</li>
          <li>Nella configurazione metti la nuova in <span class="mono">SETTINGS_ENCRYPTION_KEY</span> e la vecchia in <span class="mono">SETTINGS_ENCRYPTION_KEY_PREVIOUS</span>.</li>
          <li>Riavvia il servizio: all’avvio password e due fattori vengono ricifrati con la nuova chiave.</li>
          <li>Quando qui non resta nulla da ricifrare, togli la chiave precedente e riavvia. Conserva la chiave attuale insieme ai backup: senza, i segreti del backup non si leggono.</li>
        </ol>
      </div>
    }
  `,
  styles: `
    .block { display: block; }
    .facts { display: flex; gap: 2.5rem; margin-bottom: 1rem; align-items: flex-start; }
    .facts small { display: block; color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 0.2rem; }
    .facts strong { font-size: 1.1rem; }
    .grid { border-collapse: collapse; margin-bottom: 1rem; min-width: 32rem; }
    .grid th, .grid td { text-align: left; padding: 0.45rem 1rem 0.45rem 0; border-bottom: 1px solid var(--p-content-border-color); }
    .grid th { font-size: 0.8rem; color: var(--p-text-muted-color); font-weight: 500; }
    .grid td:not(:first-child), .grid th:not(:first-child) { text-align: right; width: 8rem; font-variant-numeric: tabular-nums; }
    .bad { color: var(--p-red-600); font-weight: 600; }
    .actions { display: flex; gap: 0.5rem; margin-bottom: 1.5rem; }
    .howto { max-width: 52rem; }
    .howto h3 { font-size: 1rem; margin: 0 0 0.5rem; }
    .howto ol { margin: 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.3rem; color: var(--p-text-muted-color); }
  `,
})
export class EncryptionStatusPanel {
  private readonly api = inject(EncryptionApi);
  private readonly messages = inject(MessageService);
  protected readonly status = signal<EncryptionStatus | null>(null);
  protected readonly busy = signal(false);
  protected readonly pending = computed(() => (this.status()?.pending.mailAccounts ?? 0) + (this.status()?.pending.mfa ?? 0) + (this.status()?.pending.telephony ?? 0) + (this.status()?.pending.whatsapp ?? 0));
  protected readonly unreadable = computed(() => (this.status()?.unreadable.mailAccounts ?? 0) + (this.status()?.unreadable.mfa ?? 0) + (this.status()?.unreadable.telephony ?? 0) + (this.status()?.unreadable.whatsapp ?? 0));

  constructor() {
    this.api.status().subscribe((s) => this.status.set(s));
  }

  protected rotate() {
    this.busy.set(true);
    this.api.rotate().subscribe({
      next: (s) => {
        this.busy.set(false);
        this.status.set(s);
        this.messages.add({ severity: 'success', summary: 'Segreti ricifrati con la chiave attuale' });
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }
}
