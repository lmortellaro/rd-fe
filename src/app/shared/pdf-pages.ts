import { Component, DestroyRef, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';

/**
 * Mostra un PDF pagina per pagina su canvas con pdf.js, caricato solo quando serve.
 * Un <iframe> col PDF non basta: Chrome per Android non visualizza PDF incorporati e iOS ne mostra
 * solo la prima pagina, mentre il cliente spesso firma dal telefono.
 */
@Component({
  selector: 'app-pdf-pages',
  template: `
    <div class="pages" #pages></div>
    @if (state() === 'loading') {
      <div class="info muted"><i class="pi pi-spin pi-spinner"></i> Caricamento del documento…</div>
    } @else if (state() === 'error') {
      <div class="info muted">Impossibile mostrare il documento qui: usa il pulsante per aprirlo.</div>
    }
  `,
  styles: `
    :host { display: block; overflow: auto; background: var(--p-surface-200); border-radius: 8px; padding: 0.75rem; }
    .pages { display: flex; flex-direction: column; gap: 0.75rem; align-items: center; }
    .pages ::ng-deep canvas { max-width: 100%; height: auto !important; background: white; box-shadow: 0 2px 8px rgb(0 0 0 / 0.15); }
    .info { padding: 2rem; text-align: center; }
  `,
})
export class PdfPages {
  readonly data = input<Blob | null>(null);
  protected readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly pagesRef = viewChild.required<ElementRef<HTMLDivElement>>('pages');
  private readonly host = inject(ElementRef<HTMLElement>);
  private run = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.run++);
    effect(() => {
      const blob = this.data();
      if (blob) void this.render(blob, ++this.run);
    });
  }

  private async render(blob: Blob, run: number) {
    const container = this.pagesRef().nativeElement;
    container.replaceChildren();
    this.state.set('loading');
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const width = Math.max(280, (this.host.nativeElement as HTMLElement).clientWidth - 24);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      for (let n = 1; n <= doc.numPages; n++) {
        if (run !== this.run) return;
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (width / base.width) * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
        canvas.setAttribute('aria-label', `Pagina ${n} di ${doc.numPages}`);
        container.appendChild(canvas);
        await page.render({ canvas, viewport }).promise;
        if (n === 1) this.state.set('ready');
      }
      await doc.cleanup();
    } catch {
      if (run === this.run) this.state.set('error');
    }
  }
}
