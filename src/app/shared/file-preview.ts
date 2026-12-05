import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { PdfPages } from './pdf-pages';

/**
 * Anteprima di un file già scaricato come Blob: PDF pagina per pagina (pdf.js), immagini, testo.
 * Per gli altri formati resta il download.
 */
@Component({
  selector: 'app-file-preview',
  imports: [PdfPages],
  template: `
    @switch (kind()) {
      @case ('pdf') {
        <app-pdf-pages class="frame" [data]="blob()" />
      }
      @case ('image') {
        <div class="img"><img [src]="safeUrl()" [alt]="name()" /></div>
      }
      @case ('text') {
        <pre class="text">{{ text() }}</pre>
      }
      @case ('none') {
        <div class="empty muted">
          <i class="pi pi-file"></i>
          <span>Anteprima non disponibile per questo formato.</span>
          @if (url()) {
            <a [href]="safeUrl()" [attr.download]="name()">Scarica {{ name() }}</a>
          }
        </div>
      }
      @default {
        <div class="empty muted"><i class="pi pi-eye"></i><span>{{ placeholder() }}</span></div>
      }
    }
  `,
  styles: `
    :host { display: block; height: 100%; min-height: 24rem; }
    .frame { height: 100%; min-height: 24rem; }
    .img { height: 100%; display: flex; align-items: flex-start; justify-content: center; overflow: auto; background: var(--p-surface-100); border-radius: 8px; padding: 0.75rem; }
    .img img { max-width: 100%; height: auto; box-shadow: 0 1px 4px rgb(0 0 0 / 0.12); }
    .text { margin: 0; height: 100%; overflow: auto; white-space: pre-wrap; padding: 1rem; border-radius: 8px; background: var(--p-surface-50); border: 1px solid var(--p-surface-200); }
    .empty { height: 100%; min-height: 24rem; display: flex; flex-direction: column; gap: 0.6rem; align-items: center; justify-content: center; text-align: center; border: 1px dashed var(--p-surface-300); border-radius: 8px; padding: 1rem; }
    .empty .pi { font-size: 2rem; }
  `,
})
export class FilePreview {
  private readonly sanitizer = inject(DomSanitizer);

  readonly blob = input<Blob | null>(null);
  readonly name = input('');
  readonly placeholder = input('Seleziona un allegato per vederne l\'anteprima');

  protected readonly url = signal<string | null>(null);
  protected readonly text = signal('');
  protected readonly safeUrl = computed<SafeResourceUrl | null>(() => {
    const u = this.url();
    // URL creato qui da un Blob ricevuto dall'API: sicuro da mostrare.
    return u ? this.sanitizer.bypassSecurityTrustResourceUrl(u) : null;
  });
  protected readonly kind = computed(() => {
    const b = this.blob();
    if (!b) return 'empty';
    const t = b.type.toLowerCase();
    if (t === 'application/pdf') return 'pdf';
    if (/^image\/(png|jpe?g|gif|webp)$/.test(t)) return 'image';
    if (t.startsWith('text/plain') || t === 'text/csv') return 'text';
    return 'none';
  });

  constructor() {
    effect((onCleanup) => {
      const b = this.blob();
      if (!b) {
        this.url.set(null);
        return;
      }
      const u = URL.createObjectURL(b);
      this.url.set(u);
      if (this.kind() === 'text') void b.text().then((t) => this.text.set(t));
      onCleanup(() => URL.revokeObjectURL(u));
    });
  }
}
