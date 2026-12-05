/** Un PDF aperto con pdf.js (caricato solo quando serve), di cui si disegnano le pagine su canvas. */
export interface PdfSource {
  readonly count: number;
  /** La pagina `index` (da 0) con il lato lungo di `maxSide` pixel. */
  render(index: number, maxSide: number): Promise<HTMLCanvasElement>;
  destroy(): void;
}

export async function openPdf(blob: Blob): Promise<PdfSource> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  } catch {
    throw new Error('PDF non leggibile (protetto da password o danneggiato)');
  }
  return {
    count: doc.numPages,
    async render(index, maxSide) {
      const page = await doc.getPage(index + 1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d')!;
      // Sfondo bianco: le pagine senza riempimento sarebbero trasparenti (nere nel JPEG).
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, viewport, background: 'rgb(255,255,255)' }).promise;
      page.cleanup();
      return canvas;
    },
    destroy: () => void doc.loadingTask.destroy(),
  };
}
