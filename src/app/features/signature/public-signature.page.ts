import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { InputOtp } from 'primeng/inputotp';
import { Message } from 'primeng/message';
import { ProgressSpinner } from 'primeng/progressspinner';
import { PublicSignatureApi } from '../../core/api/documents.api';
import type { PublicSignatureInfo } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PdfPages } from '../../shared/pdf-pages';
import { BRAND } from '../../core/theme/brand';

/**
 * Pagina pubblica di firma con OTP, raggiunta dal link inviato al cliente.
 * Il cliente legge il documento, accetta, riceve un codice via SMS e lo inserisce.
 * Le evidenze (impronta del documento, IP, browser, ora, identificativo SMS) le registra il BE.
 */
@Component({
  selector: 'app-public-signature',
  imports: [DatePipe, FormsModule, Button, Checkbox, InputOtp, Message, ProgressSpinner, PdfPages],
  template: `
    <div class="page">
      <header class="top">
        <div class="brand"><img class="mark" [src]="brand.logo.mark" alt="" /> {{ info()?.companyName ?? 'Firma elettronica' }}</div>
      </header>

      <main class="card">
        @if (loading()) {
          <div class="center"><p-progressspinner strokeWidth="4" [style]="{ width: '3rem', height: '3rem' }" /></div>
        } @else if (notFound()) {
          <div class="state">
            <i class="pi pi-link state-icon warn"></i>
            <h2>Link non valido</h2>
            <p>Il link di firma non esiste o è stato sostituito da uno più recente. Controlla l'ultimo messaggio ricevuto o contatta il tuo consulente.</p>
          </div>
        } @else if (info(); as i) {
          @switch (i.status) {
            @case ('FIRMATA') {
              <div class="state">
                <i class="pi pi-check-circle state-icon ok"></i>
                <h2>Documento firmato</h2>
                <p>
                  {{ i.title }} firmato il {{ i.signedAt | date: 'dd/MM/yyyy' }} alle {{ i.signedAt | date: 'HH:mm' }}.
                  Conserva una copia del documento: contiene in ultima pagina le evidenze della firma.
                </p>
                <p-button label="Scarica il documento firmato" icon="pi pi-download" (onClick)="download(true)" [loading]="downloading()" />
              </div>
            }
            @case ('ATTIVA') {
              <h1>{{ i.title }}</h1>
              <p class="muted">
                Intestato a <strong>{{ i.clientName }}</strong> · link valido fino al {{ i.expiresAt | date: 'dd/MM/yyyy HH:mm' }}
              </p>

              <section class="step">
                <div class="step-title"><span class="n">1</span> Leggi il documento</div>
                @if (pdfError()) {
                  <p-message severity="warn">Non è stato possibile mostrare il documento qui: aprilo con il pulsante.</p-message>
                } @else {
                  <app-pdf-pages class="pdf" [data]="pdf()" />
                }
                <p-button label="Apri o scarica il PDF" icon="pi pi-external-link" [text]="true" (onClick)="download(false)" [loading]="downloading()" />
              </section>

              <section class="step">
                <div class="step-title"><span class="n">2</span> Accetta</div>
                <label class="accept">
                  <p-checkbox [(ngModel)]="accepted" [binary]="true" inputId="accept" />
                  <span>
                    Ho letto il documento e intendo sottoscriverlo con firma elettronica mediante codice OTP inviato al mio
                    cellulare {{ i.phoneMasked }}.
                  </span>
                </label>
              </section>

              <section class="step">
                <div class="step-title"><span class="n">3</span> Firma con il codice SMS</div>
                @if (!i.otpSentAt) {
                  <p-button label="Invia il codice al {{ i.phoneMasked }}" icon="pi pi-send" (onClick)="sendOtp()" [disabled]="!accepted" [loading]="busy()" />
                } @else {
                  <p class="muted">Abbiamo inviato un codice di 6 cifre al {{ i.phoneMasked }}.</p>
                  <p-inputotp [(ngModel)]="code" [length]="6" [integerOnly]="true" />
                  <div class="row">
                    <p-button label="Firma il documento" icon="pi pi-pen-to-square" (onClick)="confirm()" [disabled]="!accepted || code.length !== 6" [loading]="busy()" />
                    <p-button
                      [label]="resendIn() > 0 ? 'Nuovo codice tra ' + resendIn() + ' s' : 'Invia un nuovo codice'"
                      [text]="true"
                      severity="secondary"
                      (onClick)="sendOtp()"
                      [disabled]="resendIn() > 0 || i.sendsLeft === 0 || busy()"
                    />
                  </div>
                  <small class="muted">Tentativi rimasti: {{ i.attemptsLeft }} · codici ancora richiedibili: {{ i.sendsLeft }}</small>
                }
                @if (error()) {
                  <p-message severity="error" class="mt-2">{{ error() }}</p-message>
                }
              </section>
            }
            @case ('BLOCCATA') {
              <div class="state">
                <i class="pi pi-lock state-icon danger"></i>
                <h2>Firma bloccata</h2>
                <p>Sono stati inseriti troppi codici errati. Per sicurezza il link è stato bloccato: contatta il tuo consulente per riceverne uno nuovo.</p>
              </div>
            }
            @case ('SCADUTA') {
              <div class="state">
                <i class="pi pi-clock state-icon warn"></i>
                <h2>Link scaduto</h2>
                <p>Il link era valido fino al {{ i.expiresAt | date: 'dd/MM/yyyy' }}. Contatta il tuo consulente per riceverne uno nuovo.</p>
              </div>
            }
            @default {
              <div class="state">
                <i class="pi pi-ban state-icon muted"></i>
                <h2>Richiesta annullata</h2>
                <p>Questa richiesta di firma non è più valida. Contatta il tuo consulente.</p>
              </div>
            }
          }
        }
      </main>
      <footer class="muted">La firma con codice OTP registra l'impronta del documento, la data e l'ora, l'indirizzo IP e il browser utilizzati.</footer>
    </div>
  `,
  styles: `
    :host { display: block; min-height: 100vh; background: var(--p-surface-100); }
    .page { max-width: 900px; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; }
    .top { padding: 0.5rem 0; }
    .brand { font-family: var(--rd-font-display); letter-spacing: var(--rd-font-display-tracking); color: var(--rd-night); font-size: 1.2rem; font-weight: 700; display: flex; gap: 0.5rem; align-items: center; }
    .brand .mark { width: 32px; height: 32px; }
    .card { background: var(--p-surface-0); border-radius: 14px; padding: 1.5rem; box-shadow: 0 6px 24px rgb(0 0 0 / 0.06); }
    h1 { font-size: 1.35rem; margin: 0 0 0.25rem; }
    .step { border-top: 1px solid var(--p-surface-200); padding-top: 1rem; margin-top: 1rem; display: flex; flex-direction: column; gap: 0.6rem; align-items: flex-start; }
    .step-title { font-weight: 600; display: flex; align-items: center; gap: 0.5rem; }
    .n { display: inline-grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--p-primary-color); color: var(--p-primary-contrast-color); font-size: 0.85rem; }
    .pdf { width: 100%; max-height: 70vh; }
    .accept { display: flex; gap: 0.6rem; align-items: flex-start; cursor: pointer; }
    .row { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .center { display: grid; place-items: center; min-height: 8rem; }
    .state { text-align: center; padding: 1.5rem 0.5rem; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
    .state p { max-width: 36rem; }
    .state-icon { font-size: 3rem; }
    .ok { color: var(--p-green-500); }
    .warn { color: var(--p-orange-500); }
    .danger { color: var(--p-red-500); }
    footer { font-size: 0.8rem; text-align: center; }
    @media (max-width: 600px) { .card { padding: 1rem; } .pdf { max-height: 60vh; } }
  `,
})
export class PublicSignaturePage {
  protected readonly brand = BRAND;
  readonly token = input.required<string>();

  private readonly api = inject(PublicSignatureApi);
  private readonly http = inject(HttpClient);

  protected readonly info = signal<PublicSignatureInfo | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly downloading = signal(false);
  protected readonly pdf = signal<Blob | null>(null);
  protected readonly pdfError = signal(false);
  protected accepted = false;
  protected code = '';

  private readonly now = signal(Date.now());
  protected readonly resendIn = computed(() => {
    const at = this.info()?.resendAvailableAt;
    return at ? Math.max(0, Math.ceil((new Date(at).getTime() - this.now()) / 1000)) : 0;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
    });
    effect(() => this.load(this.token()));
  }

  private load(token: string) {
    this.loading.set(true);
    this.api.info(token).subscribe({
      next: (info) => {
        this.info.set(info);
        this.loading.set(false);
        if (info.status === 'ATTIVA') this.loadPdf(token);
      },
      error: () => {
        this.notFound.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Il PDF si scarica una volta e si disegna in pagina con pdf.js (vedi PdfPages). */
  private loadPdf(token: string) {
    this.http.get(this.api.documentUrl(token), { responseType: 'blob' }).subscribe({
      next: (blob) => this.pdf.set(blob),
      error: () => this.pdfError.set(true),
    });
  }

  protected download(signed: boolean) {
    const token = this.token();
    this.downloading.set(true);
    const url = signed ? this.api.signedDocumentUrl(token) : this.api.documentUrl(token);
    this.http.get(url, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        this.downloading.set(false);
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = signed ? 'documento-firmato.pdf' : 'documento.pdf';
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
      },
      error: () => this.downloading.set(false),
    });
  }

  protected sendOtp() {
    this.error.set(null);
    this.busy.set(true);
    this.api.sendOtp(this.token()).subscribe({
      next: (info) => {
        this.busy.set(false);
        this.info.set(info);
        this.code = '';
      },
      error: (e) => this.failed(e),
    });
  }

  protected confirm() {
    this.error.set(null);
    this.busy.set(true);
    this.api.confirm(this.token(), this.code).subscribe({
      next: (info) => {
        this.busy.set(false);
        this.info.set(info);
      },
      error: (e) => {
        this.code = '';
        this.failed(e);
      },
    });
  }

  private failed(e: unknown) {
    this.busy.set(false);
    this.error.set(
      e instanceof HttpErrorResponse && e.status === 429 && !(e.error as { message?: unknown } | null)?.message
        ? 'Troppe richieste: attendi un minuto e riprova'
        : apiErrorMessage(e),
    );
    // Lo stato può essere cambiato (tentativi esauriti, link scaduto): si rilegge.
    this.api.info(this.token()).subscribe({ next: (info) => this.info.set(info), error: () => undefined });
  }
}
