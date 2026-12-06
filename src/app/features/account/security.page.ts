import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { toDataURL } from 'qrcode';
import { MfaApi } from '../../core/api/mfa.api';
import type { MfaStatus } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { BRAND } from '../../core/theme/brand';
import { PageHeader } from '../../shared/page-header';

/** Raggruppa il segreto base32 a gruppi di 4 per dettarlo all'app a mano. */
export const groupSecret = (secret: string) => secret.replace(/(.{4})/g, '$1 ').trim();

/** Sicurezza dell'accesso dell'utente collegato: accesso a due fattori con app di autenticazione (D34). */
@Component({
  selector: 'app-security',
  imports: [FormsModule, Button, InputText, Message, Tag, PageHeader],
  template: `
    <app-page-header title="Sicurezza dell’accesso" subtitle="Accesso a due fattori con un’app di autenticazione sul telefono" />

    @if (auth.user()?.mfaSetupRequired) {
      <p-message severity="warn" class="block mb-3">
        Il tuo ruolo richiede l’accesso a due fattori: configuralo qui sotto per usare il gestionale.
      </p-message>
    }

    <div class="panel section">
      <div class="head">
        <div>
          <h2>Accesso a due fattori</h2>
          <p class="muted m-0">
            Oltre alla password, all’accesso ti verrà chiesto un codice a 6 cifre generato dall’app (Google Authenticator,
            Microsoft Authenticator, 1Password o simili). Protegge i dati dei clienti anche se la password viene scoperta.
          </p>
        </div>
        @if (status(); as s) {
          @if (s.enabled) {
            <p-tag value="Attivo" severity="success" icon="pi pi-shield" />
          } @else {
            <p-tag value="Non attivo" severity="secondary" />
          }
        }
      </div>

      @if (recoveryCodes(); as codes) {
        <div class="codes-box">
          <h3><i class="pi pi-key"></i> Codici di recupero</h3>
          <p class="muted">
            Conservali in un posto sicuro (per esempio un gestore di password): servono per accedere se perdi il telefono.
            Ognuno vale una volta sola e non verranno più mostrati.
          </p>
          <ol class="codes">
            @for (c of codes; track c) {
              <li class="mono">{{ c }}</li>
            }
          </ol>
          <div class="actions">
            <p-button label="Scarica" icon="pi pi-download" severity="secondary" [outlined]="true" (onClick)="downloadCodes(codes)" />
            <p-button label="Copia" icon="pi pi-copy" severity="secondary" [text]="true" (onClick)="copyCodes(codes)" />
            <p-button label="Li ho salvati" icon="pi pi-check" (onClick)="recoveryCodes.set(null)" />
          </div>
        </div>
      } @else if (setup(); as st) {
        <div class="setup">
          <ol class="steps">
            <li>Apri l’app di autenticazione e aggiungi un account inquadrando il QR code.</li>
            <li>Se non puoi inquadrarlo, inserisci a mano la chiave: <span class="mono key">{{ group(st.secret) }}</span></li>
            <li>Scrivi qui il codice a 6 cifre che l’app mostra per {{ brand.name }}.</li>
          </ol>
          <div class="qr-row">
            <img class="qr" [src]="st.qr" alt="QR code da inquadrare con l’app di autenticazione" />
            <div class="confirm">
              @if (error()) {
                <p-message severity="error" class="block mb-2">{{ error() }}</p-message>
              }
              <label for="mfa-code">Codice dell’app</label>
              <input
                pInputText
                id="mfa-code"
                class="otp"
                [(ngModel)]="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                (keydown.enter)="confirm()"
              />
              <div class="actions">
                <p-button label="Attiva" icon="pi pi-shield" [loading]="busy()" [disabled]="!validCode()" (onClick)="confirm()" />
                <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="setup.set(null)" />
              </div>
            </div>
          </div>
        </div>
      } @else if (status(); as s) {
        @if (s.enabled) {
          <div class="facts">
            <div><small>Codici di recupero rimasti</small><strong>{{ s.recoveryCodesLeft }} su 10</strong></div>
            @if (s.required) {
              <div><small>Obbligatorio</small><strong>Richiesto dal tuo ruolo</strong></div>
            }
          </div>
          @if (s.recoveryCodesLeft <= 3) {
            <p-message severity="warn" class="block mb-3">Ti restano pochi codici di recupero: generane di nuovi.</p-message>
          }
          <div class="actions">
            <p-button label="Nuovi codici di recupero" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="busy()" (onClick)="regenerate()" />
            @if (!s.required) {
              <p-button label="Disattiva" icon="pi pi-times" severity="danger" [text]="true" (onClick)="disable()" />
            }
          </div>
          <p class="muted small">Hai cambiato telefono? Disattiva e configura di nuovo; se non puoi accedere, chiedi all’amministratore di azzerare i due fattori.</p>
        } @else {
          <p-button label="Attiva l’accesso a due fattori" icon="pi pi-shield" [loading]="busy()" (onClick)="start()" />
        }
      }
    </div>
  `,
  styles: `
    .section { max-width: 880px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1.25rem; }
    h2 { margin: 0 0 0.35rem; font-size: 1.25rem; }
    h3 { margin: 0 0 0.5rem; font-size: 1.05rem; display: flex; align-items: center; gap: 0.5rem; }
    h3 i { color: var(--rd-gold); }
    .m-0 { margin: 0; }
    .small { font-size: 0.85rem; margin: 1rem 0 0; }
    .block { display: block; }
    .steps { margin: 0 0 1rem; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .key { background: var(--p-content-hover-background); padding: 0.1rem 0.4rem; border-radius: 4px; user-select: all; }
    .qr-row { display: flex; gap: 2rem; align-items: center; flex-wrap: wrap; }
    .qr { width: 200px; height: 200px; border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.5rem; background: #fff; }
    .confirm { display: flex; flex-direction: column; gap: 0.4rem; min-width: 16rem; }
    .confirm label { font-size: 0.85rem; font-weight: 500; }
    .otp { font-size: 1.5rem; letter-spacing: 0.4em; text-align: center; max-width: 14rem; font-variant-numeric: tabular-nums; }
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
    .codes-box { border: 1px solid var(--rd-gold); border-radius: var(--p-content-border-radius); padding: 1rem 1.25rem; }
    .codes { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.4rem 1.5rem; padding-left: 1.5rem; margin: 0.75rem 0; }
    .codes li { font-size: 1.05rem; }
    .facts { display: flex; gap: 2.5rem; margin-bottom: 1rem; }
    .facts small { display: block; color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .facts strong { font-size: 1.1rem; }
  `,
})
export class SecurityPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(MfaApi);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);

  protected readonly brand = BRAND;
  protected readonly group = groupSecret;
  protected readonly status = signal<MfaStatus | null>(null);
  protected readonly setup = signal<{ secret: string; qr: string } | null>(null);
  protected readonly recoveryCodes = signal<string[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected code = '';

  constructor() {
    this.load();
  }

  protected validCode() {
    return /^\d{6}$/.test(this.code.trim());
  }

  private load() {
    this.api.status().subscribe((s) => this.status.set(s));
  }

  protected start() {
    this.busy.set(true);
    this.error.set(null);
    this.code = '';
    this.api.enroll().subscribe({
      next: async ({ secret, uri }) => {
        // Il QR si disegna nel browser: il segreto non passa da servizi esterni.
        const qr = await toDataURL(uri, { margin: 1, width: 400, errorCorrectionLevel: 'M' });
        this.setup.set({ secret, qr });
        this.busy.set(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }

  protected confirm() {
    if (!this.validCode()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.confirm(this.code.trim()).subscribe({
      next: async ({ recoveryCodes }) => {
        this.busy.set(false);
        this.setup.set(null);
        this.recoveryCodes.set(recoveryCodes);
        this.messages.add({ severity: 'success', summary: 'Accesso a due fattori attivo' });
        const wasRequired = this.auth.user()?.mfaSetupRequired;
        await this.auth.refresh();
        this.load();
        if (wasRequired) this.messages.add({ severity: 'info', summary: 'Ora puoi usare il gestionale', detail: 'Salva i codici di recupero prima di uscire da questa pagina' });
      },
      error: (e) => {
        this.busy.set(false);
        this.code = '';
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected regenerate() {
    this.confirmation.confirm({
      header: 'Generare nuovi codici di recupero?',
      message: 'I codici di recupero attuali smetteranno di funzionare.',
      acceptLabel: 'Genera',
      rejectLabel: 'Annulla',
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => {
        this.busy.set(true);
        this.api.regenerateRecoveryCodes().subscribe({
          next: ({ recoveryCodes }) => {
            this.busy.set(false);
            this.recoveryCodes.set(recoveryCodes);
            this.load();
          },
          error: (e) => {
            this.busy.set(false);
            this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
          },
        });
      },
    });
  }

  protected disable() {
    this.confirmation.confirm({
      header: 'Disattivare l’accesso a due fattori?',
      message: 'All’accesso basterà di nuovo la sola password. L’app e i codici di recupero non funzioneranno più.',
      acceptLabel: 'Disattiva',
      rejectLabel: 'Annulla',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () =>
        this.api.disable().subscribe({
          next: async () => {
            this.messages.add({ severity: 'success', summary: 'Accesso a due fattori disattivato' });
            await this.auth.refresh();
            this.load();
          },
          error: (e) => this.messages.add({ severity: 'error', summary: apiErrorMessage(e) }),
        }),
    });
  }

  protected downloadCodes(codes: string[]) {
    const text = `Codici di recupero ${this.brand.name} - ${this.auth.user()?.username}\n\n${codes.join('\n')}\n\nOgni codice vale una volta sola.\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `codici-recupero-${this.auth.user()?.username}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  protected copyCodes(codes: string[]) {
    void navigator.clipboard.writeText(codes.join('\n')).then(() => this.messages.add({ severity: 'success', summary: 'Codici copiati' }));
  }
}
