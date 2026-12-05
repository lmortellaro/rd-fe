import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Tag } from 'primeng/tag';
import { PublicUploadApi } from '../../core/api/documents.api';
import type { PublicUploadInfo, PublicUploadItem } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { UPLOAD_ACCEPT } from '../contracts/documents-panel';
import { PhotoPagesDialog } from '../../shared/photo-pages/photo-pages-dialog';
import { BRAND } from '../../core/theme/brand';

/**
 * Pagina pubblica dove il cliente carica i documenti richiesti, dal telefono o dal computer.
 * Il token del link è la credenziale: mostra solo nome, numero della pratica e documenti.
 */
@Component({
  selector: 'app-public-upload',
  imports: [DatePipe, Button, Message, ProgressBar, ProgressSpinner, Tag, PhotoPagesDialog],
  template: `
    <input #fileInput type="file" hidden [accept]="accept" (change)="fileChosen($event)" />
    <div class="page">
      <header class="top">
        <div class="brand"><img class="mark" [src]="brand.logo.mark" alt="" /> {{ info()?.companyName ?? 'Documenti' }}</div>
      </header>

      <main class="card">
        @if (loading()) {
          <div class="center"><p-progressspinner strokeWidth="4" [style]="{ width: '3rem', height: '3rem' }" /></div>
        } @else if (fatal(); as f) {
          <div class="state">
            <i class="pi state-icon" [class]="f.gone ? 'pi-clock warn' : 'pi-link warn'"></i>
            <h2>{{ f.gone ? 'Link non più valido' : 'Link non valido' }}</h2>
            <p>{{ f.message }}</p>
          </div>
        } @else if (info(); as i) {
          <h1>Documenti per la pratica {{ i.contractNumber }}</h1>
          <p class="muted">Intestata a <strong>{{ i.clientName }}</strong> · link valido fino al {{ i.expiresAt | date: 'dd/MM/yyyy' }}</p>

          <div class="progress">
            <p-progressbar [value]="percent()" [showValue]="false" class="bar" />
            <span class="muted">{{ sent() }} di {{ i.items.length }} inviati</span>
          </div>

          @if (allSent()) {
            <p-message severity="success" icon="pi pi-check-circle" class="mb-3">
              Grazie, abbiamo ricevuto tutti i documenti richiesti. Li verificheremo e la contatteremo se serve altro.
            </p-message>
          } @else {
            <p class="hint">Per ogni documento premi «Carica»: puoi fotografarlo (anche fronte e retro, ritagliando solo il documento) oppure scegliere un PDF.</p>
          }
          @if (error()) {
            <p-message severity="error" class="mb-3">{{ error() }}</p-message>
          }

          <ul class="items">
            @for (it of i.items; track it.id) {
              <li class="item" [class.done]="it.status !== 'RICHIESTO'">
                <div class="what">
                  <div class="name">
                    {{ it.name }}
                    @if (!it.required) {
                      <span class="muted small">(facoltativo)</span>
                    }
                  </div>
                  @if (it.description) {
                    <div class="muted small">{{ it.description }}</div>
                  }
                  @if (it.rejectionReason) {
                    <div class="rejected small"><i class="pi pi-exclamation-triangle"></i> Da caricare di nuovo: {{ it.rejectionReason }}</div>
                  }
                  @if (it.filename) {
                    <div class="muted small"><i class="pi pi-file"></i> {{ it.filename }}</div>
                  }
                </div>
                <div class="act">
                  @switch (it.status) {
                    @case ('RICHIESTO') {
                      <p-button label="Carica" icon="pi pi-upload" (onClick)="choose(it)" [loading]="busy() === it.id" [disabled]="!!busy()" />
                    }
                    @case ('RICEVUTO') {
                      <p-tag value="Ricevuto" severity="info" icon="pi pi-clock" />
                    }
                    @default {
                      <p-tag value="Verificato" severity="success" icon="pi pi-check" />
                    }
                  }
                </div>
              </li>
            }
          </ul>
        }
      </main>
      <app-photo-pages-dialog
        [(visible)]="photos"
        [title]="target()?.name ?? 'Carica il documento'"
        [busy]="!!busy()"
        (done)="sendPages($event)"
        (pdf)="choosePdf()"
      />
      <footer class="muted">I file viaggiano su connessione cifrata e sono visibili solo allo studio che segue la pratica.</footer>
    </div>
  `,
  styles: `
    :host { display: block; min-height: 100vh; background: var(--p-surface-100); }
    .page { max-width: 760px; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; }
    .top { padding: 0.5rem 0; }
    .brand { font-family: var(--rd-font-display); letter-spacing: var(--rd-font-display-tracking); color: var(--rd-night); font-size: 1.2rem; font-weight: 700; display: flex; gap: 0.5rem; align-items: center; }
    .brand .mark { width: 32px; height: 32px; }
    .card { background: var(--p-surface-0); border-radius: 14px; padding: 1.5rem; box-shadow: 0 6px 24px rgb(0 0 0 / 0.06); }
    h1 { font-size: 1.3rem; margin: 0 0 0.25rem; }
    .progress { display: flex; align-items: center; gap: 0.75rem; margin: 1rem 0; }
    .bar { flex: 1; height: 0.5rem; }
    .hint { margin: 0 0 1rem; }
    .items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .item { display: flex; gap: 1rem; align-items: center; justify-content: space-between; border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.85rem 1rem; }
    .item.done { background: var(--p-surface-50); }
    .name { font-weight: 600; }
    .small { font-size: 0.85rem; margin-top: 0.15rem; }
    .rejected { color: var(--p-orange-700); }
    .act { flex-shrink: 0; }
    .center { display: grid; place-items: center; padding: 3rem 0; }
    .state { text-align: center; padding: 1.5rem 0; }
    .state-icon { font-size: 2.5rem; }
    .state-icon.warn { color: var(--p-orange-500); }
    footer { text-align: center; font-size: 0.8rem; }
    @media (max-width: 560px) {
      .card { padding: 1rem; }
      .item { flex-direction: column; align-items: stretch; }
      .act :is(p-button, p-tag) { align-self: flex-start; }
    }
  `,
})
export class PublicUploadPage {
  protected readonly brand = BRAND;
  private readonly api = inject(PublicUploadApi);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  readonly token = input.required<string>();
  protected readonly accept = UPLOAD_ACCEPT;
  protected readonly info = signal<PublicUploadInfo | null>(null);
  protected readonly loading = signal(true);
  protected readonly fatal = signal<{ gone: boolean; message: string } | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly target = signal<PublicUploadItem | null>(null);
  protected readonly photos = signal(false);

  protected readonly sent = computed(() => this.info()?.items.filter((i) => i.status !== 'RICHIESTO').length ?? 0);
  protected readonly allSent = computed(() => {
    const i = this.info();
    return !!i && i.items.every((x) => x.status !== 'RICHIESTO' || !x.required);
  });
  protected readonly percent = computed(() => {
    const n = this.info()?.items.length ?? 0;
    return n ? Math.round((this.sent() / n) * 100) : 0;
  });

  constructor() {
    effect(() => {
      const token = this.token();
      this.loading.set(true);
      this.api.info(token).subscribe({
        next: (info) => {
          this.info.set(info);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.loading.set(false);
          const status = e instanceof HttpErrorResponse ? e.status : 0;
          this.fatal.set({
            gone: status === 410,
            message:
              status === 410
                ? apiErrorMessage(e)
                : 'Il link non esiste o è stato sostituito da uno più recente. Controlla l\'ultimo messaggio ricevuto o contatta il tuo consulente.',
          });
        },
      });
    });
  }

  protected choose(item: PublicUploadItem) {
    this.target.set(item);
    this.error.set(null);
    this.photos.set(true);
  }

  /** "Ho già un PDF": scelta di un file come prima. */
  protected choosePdf() {
    this.photos.set(false);
    const el = this.fileInput().nativeElement;
    el.value = '';
    el.click();
  }

  protected sendPages(pages: Blob[]) {
    const item = this.target();
    if (!item) return;
    this.busy.set(item.id);
    this.api.uploadPages(this.token(), item.id, pages).subscribe({
      next: (info) => {
        this.busy.set(null);
        this.photos.set(false);
        this.info.set(info);
      },
      error: (e) => {
        this.busy.set(null);
        this.photos.set(false);
        this.error.set(`${item.name}: ${apiErrorMessage(e)}`);
      },
    });
  }

  protected fileChosen(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    const item = this.target();
    if (!file || !item) return;
    this.busy.set(item.id);
    this.api.upload(this.token(), item.id, file).subscribe({
      next: (info) => {
        this.busy.set(null);
        this.info.set(info);
      },
      error: (e) => {
        this.busy.set(null);
        this.error.set(`${item.name}: ${apiErrorMessage(e)}`);
      },
    });
  }
}
