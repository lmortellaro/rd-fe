import { Component, ElementRef, OnDestroy, computed, effect, input, model, output, signal, viewChild } from '@angular/core';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Tooltip } from 'primeng/tooltip';
import type { PageSpec } from '../../core/api/models';
import { openPdf, type PdfSource } from './pdf-source';
import { FULL_QUAD, MAX_SIDE, loadImage, moveQuad, orderQuad, rotate, rotateQuad, toJpeg, warpQuad, type Point, type Quad, type QuadHandle } from './image-utils';

interface Page {
  id: number;
  /** Null per le pagine di un PDF non ancora aperte nell'editor (si disegnano quando servono). */
  canvas: HTMLCanvasElement | null;
  /** Immagine intera per l'editor (object URL). */
  url: string | null;
  quad: Quad;
  /** Anteprima piccola della parte ritagliata (data URL). */
  thumb: string;
  /** Pagina del PDF originale (da 0) da cui viene, nella modifica di un documento. */
  origin: number | null;
  /** Quarti di giro in senso orario rispetto all'originale. */
  turns: number;
}

/** Risultato della modifica di un documento: elenco ordinato delle pagine e immagini ritagliate. */
export interface EditedPages {
  layout: PageSpec[];
  images: Blob[];
}

/** Immagini al massimo in una modifica (come il BE); le pagine tenute dall'originale non contano. */
export const MAX_EDIT_IMAGES = 30;
const MAX_EDIT_PAGES = 300;
/** Lato lungo delle pagine PDF disegnate per il ritaglio. */
const PDF_PAGE_SIDE = 2000;

const isFull = (q: Quad) => q.every((p, i) => Math.abs(p.x - FULL_QUAD[i].x) < 1e-6 && Math.abs(p.y - FULL_QUAD[i].y) < 1e-6);

/** Pagine al massimo per documento (come il BE). */
export const MAX_PAGES = 10;

/**
 * Composizione di un documento da foto: si scattano o si scelgono una o più foto, di ognuna si
 * ritaglia la parte utile con un quadrilatero (es. la carta d'identità senza il tavolo sotto, anche
 * se fotografata di sbieco) e si ruota se serve. Trascinando un angolo compare una lente che lo
 * ingrandisce. Alla conferma emette le pagine raddrizzate in JPEG: il server le unisce in un PDF.
 *
 * Con `edit()` modifica un documento esistente (PDF o immagine) pagina per pagina: le pagine non
 * toccate, o solo ruotate, restano quelle originali (il server le copia senza perdere qualità).
 */
@Component({
  selector: 'app-photo-pages-dialog',
  imports: [Button, Dialog, Message, Tooltip],
  template: `
    <input #camera type="file" hidden accept="image/*" capture="environment" (change)="added($event)" />
    <input #gallery type="file" hidden accept="image/*" multiple (change)="added($event)" />

    <p-dialog
      [header]="title()"
      [(visible)]="visible"
      [modal]="true"
      [draggable]="false"
      [style]="{ width: '56rem' }"
      [breakpoints]="{ '640px': '100vw' }"
      [contentStyle]="{ padding: '0 1rem 0.5rem' }"
      [focusOnShow]="false"
      (onHide)="clear()"
    >
      @if (opening()) {
        <div class="empty"><i class="pi pi-spin pi-spinner big"></i><p>Apertura del documento…</p></div>
      } @else if (current(); as p) {
        @if (editing()) {
          <p class="hint">Scegli una pagina in basso e trascina gli angoli per ritagliarla, oppure ruotala o eliminala. Le pagine che non tocchi restano identiche.</p>
        } @else {
          <p class="hint">Trascina i quattro angoli sui bordi del documento: verrà raddrizzato. Puoi aggiungere altre foto (es. il retro).</p>
        }
        <div class="stage-wrap">
          @if (!p.url) {
            <div class="page-loading"><i class="pi pi-spin pi-spinner"></i> Pagina {{ pageNumber() }}…</div>
          } @else {
          <div class="stage" #stage>
            <img [src]="p.url" alt="Pagina da ritagliare" draggable="false" />
            <svg class="overlay" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
              <path class="shade" [attr.d]="shade()" fill-rule="evenodd" />
              <polygon class="quad" [attr.points]="points()" (pointerdown)="start($event, 'move')" />
            </svg>
            @for (c of p.quad; track $index) {
              <span class="handle corner" [class.active]="dragging() === 'c' + $index" [style.left.%]="c.x * 100" [style.top.%]="c.y * 100" (pointerdown)="start($event, corner($index))"></span>
            }
            @for (m of mids(); track $index) {
              <span class="handle edge" [style.left.%]="m.x * 100" [style.top.%]="m.y * 100" (pointerdown)="start($event, edge($index))"></span>
            }
            <canvas #lensEl class="lens" [class.show]="lens()" [class.right]="lens()?.right" width="1" height="1"></canvas>
          </div>
          }
        </div>
        <div class="tools">
          <p-button icon="pi pi-replay" [text]="true" [rounded]="true" pTooltip="Ruota a sinistra" ariaLabel="Ruota a sinistra" (onClick)="turn(false)" />
          <p-button icon="pi pi-refresh" [text]="true" [rounded]="true" pTooltip="Ruota a destra" ariaLabel="Ruota a destra" (onClick)="turn(true)" />
          <p-button [label]="editing() ? 'Pagina intera' : 'Tutta la foto'" icon="pi pi-expand" [text]="true" size="small" (onClick)="setQuad(fullQuad)" [disabled]="!p.canvas" />
          <span class="spacer"></span>
          <p-button label="Elimina pagina" icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="remove(p)" />
        </div>
      } @else {
        <div class="empty">
          <i class="pi pi-camera big"></i>
          <p>Fotografa il documento su un piano, con buona luce. Potrai ritagliarlo e aggiungere più pagine.</p>
        </div>
      }

      <div class="strip">
        @for (p of pages(); track p.id; let i = $index) {
          <button type="button" class="thumb" [class.active]="p.id === selected()" (click)="selected.set(p.id)" [attr.aria-label]="'Pagina ' + (i + 1)">
            <img [src]="p.thumb" alt="" />
            <span class="n">{{ i + 1 }}</span>
            @if (editing() && changedPage(p)) {
              <span class="mod" title="Modificata"><i class="pi pi-pencil"></i></span>
            }
          </button>
        }
        @if (pages().length < max()) {
          <div class="add">
            <p-button icon="pi pi-camera" [label]="pages().length ? 'Scatta' : 'Scatta una foto'" (onClick)="camera.click()" [outlined]="pages().length > 0" />
            <p-button icon="pi pi-images" [label]="pages().length ? 'Galleria' : 'Scegli dalla galleria'" severity="secondary" [outlined]="true" (onClick)="gallery.click()" />
          </div>
        }
      </div>

      @if (error()) {
        <p-message severity="error" class="mt-2">{{ error() }}</p-message>
      }

      <ng-template #footer>
        @if (allowPdf() && !editing()) {
          <p-button label="Un PDF" icon="pi pi-file-pdf" severity="secondary" [text]="true" (onClick)="pdf.emit()" class="pdf-btn" pTooltip="Carica un PDF che hai già" />
        }
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button
          [label]="editing() ? 'Salva nuova versione' : pages().length > 1 ? 'Carica ' + pages().length + ' pagine' : 'Carica'"
          [icon]="editing() ? 'pi pi-save' : 'pi pi-upload'"
          [disabled]="!pages().length || preparing() || opening()"
          [loading]="busy() || preparing()"
          (onClick)="confirm()"
        />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .hint { margin: 0 0 0.75rem; font-size: 0.9rem; color: var(--p-text-muted-color); }
    .stage-wrap { display: flex; justify-content: center; background: var(--p-surface-900); border-radius: 10px; padding: 0.75rem; }
    .stage { position: relative; display: inline-block; overflow: hidden; touch-action: none; user-select: none; }
    .stage img { display: block; max-width: 100%; max-height: 50vh; }
    .overlay { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .shade { fill: rgb(0 0 0 / 0.55); pointer-events: none; }
    .quad { fill: rgb(255 255 255 / 0.01); stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; cursor: move; touch-action: none; }
    /* Area di presa ampia (dita), punto visibile più piccolo. */
    .handle { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; touch-action: none; cursor: grab; display: grid; place-items: center; }
    .handle::after { content: ''; width: 22px; height: 22px; border-radius: 50%; background: rgb(255 255 255 / 0.9); border: 3px solid var(--p-primary-color); box-sizing: border-box; box-shadow: 0 1px 4px rgb(0 0 0 / 0.5); }
    .handle.edge::after { width: 14px; height: 14px; border-width: 2px; }
    .handle.corner.active::after { background: transparent; }
    .lens { position: absolute; top: 8px; left: 8px; width: 112px; height: 112px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 2px 10px rgb(0 0 0 / 0.6); pointer-events: none; visibility: hidden; background: #111; }
    .lens.right { left: auto; right: 8px; }
    .lens.show { visibility: visible; }
    .page-loading { color: #fff; padding: 3rem 1rem; text-align: center; }
    .mod { position: absolute; left: 3px; top: 3px; background: var(--p-primary-color); color: #fff; font-size: 0.6rem; border-radius: 4px; padding: 1px 3px; }
    .tools { display: flex; align-items: center; gap: 0.25rem; margin: 0.5rem 0; flex-wrap: wrap; }
    .spacer { flex: 1; }
    .empty { text-align: center; padding: 1.5rem 0 0.5rem; color: var(--p-text-muted-color); }
    .big { font-size: 2.5rem; color: var(--p-primary-color); }
    .strip { display: flex; gap: 0.6rem; overflow-x: auto; padding: 0.5rem 0.1rem; align-items: center; }
    .thumb { position: relative; flex: 0 0 auto; width: 4.5rem; height: 4.5rem; padding: 0; border: 2px solid var(--p-surface-200); border-radius: 8px; overflow: hidden; background: var(--p-surface-100); cursor: pointer; }
    .thumb.active { border-color: var(--p-primary-color); box-shadow: 0 0 0 2px var(--p-primary-200); }
    .thumb img { width: 100%; height: 100%; object-fit: contain; }
    .n { position: absolute; right: 3px; bottom: 3px; background: rgb(0 0 0 / 0.65); color: #fff; font-size: 0.7rem; border-radius: 4px; padding: 0 4px; }
    .add { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; flex: 1; min-width: 12rem; }
    .pdf-btn { margin-right: auto; }
    .strip { padding-bottom: 0.5rem; }
    @media (max-width: 640px) {
      .hint { font-size: 0.85rem; margin-bottom: 0.5rem; }
      .stage-wrap { padding: 0.5rem; }
      .stage img { max-height: 40vh; }
      .thumb { width: 3.75rem; height: 3.75rem; }
    }
  `,
})
export class PhotoPagesDialog implements OnDestroy {
  readonly visible = model(false);
  readonly title = input('Carica il documento');
  readonly busy = input(false);
  /** Mostra "Ho già un PDF" (il chiamante apre la scelta file normale). */
  readonly allowPdf = input(true);
  /** Pagine ritagliate, in ordine, pronte da inviare. */
  readonly done = output<Blob[]>();
  /** Modifica di un documento esistente (dopo `edit()`). */
  readonly edited = output<EditedPages>();
  readonly pdf = output<void>();

  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly lensCanvas = viewChild<ElementRef<HTMLCanvasElement>>('lensEl');
  protected readonly editing = signal(false);
  protected readonly opening = signal(false);
  protected readonly max = computed(() => (this.editing() ? MAX_EDIT_PAGES : MAX_PAGES));
  private source: PdfSource | null = null;
  private readonly rendering = new Map<number, Promise<void>>();
  protected readonly fullQuad = FULL_QUAD;
  /** Lente d'ingrandimento mentre si trascina un angolo: sta nell'angolo in alto opposto al dito. */
  protected readonly lens = signal<{ right: boolean } | null>(null);
  protected readonly dragging = signal<QuadHandle | null>(null);
  protected readonly pages = signal<Page[]>([]);
  protected readonly selected = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly preparing = signal(false);
  protected readonly current = computed(() => this.pages().find((p) => p.id === this.selected()) ?? null);
  protected readonly points = computed(() => this.current()?.quad.map((p) => `${p.x},${p.y}`).join(' ') ?? '');
  /** Tutta la foto scurita tranne il quadrilatero (regola evenodd). */
  protected readonly shade = computed(() => {
    const q = this.current()?.quad;
    return q ? `M0 0H1V1H0Z M${q.map((p) => `${p.x} ${p.y}`).join(' L')}Z` : '';
  });
  protected readonly mids = computed<Point[]>(() => {
    const q = this.current()?.quad ?? [];
    return q.map((p, i) => ({ x: (p.x + q[(i + 1) % 4].x) / 2, y: (p.y + q[(i + 1) % 4].y) / 2 }));
  });
  protected readonly pageNumber = computed(() => this.pages().findIndex((p) => p.id === this.selected()) + 1);
  protected readonly changedPage = (p: Page) => p.origin === null || p.turns !== 0 || !isFull(p.quad);
  protected readonly corner = (i: number) => `c${i}` as QuadHandle;
  protected readonly edge = (i: number) => `e${i}` as QuadHandle;
  private nextId = 1;
  private drag: { handle: QuadHandle; x: number; y: number; quad: Quad; rect: DOMRect } | null = null;

  constructor() {
    // Le pagine di un PDF si disegnano in grande solo quando si aprono.
    effect(() => {
      const p = this.current();
      if (p && !p.canvas) void this.ensureCanvas(p.id);
    });
    // Fine trascinamento anche fuori dall'immagine.
    effect((onCleanup) => {
      if (!this.visible()) return;
      const move = (e: PointerEvent) => this.moveTo(e);
      const up = () => this.end();
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      onCleanup(() => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      });
    });
  }

  ngOnDestroy() {
    this.clear();
  }

  /** Svuota (alla chiusura e dopo un caricamento riuscito). */
  clear() {
    for (const p of this.pages()) if (p.url) URL.revokeObjectURL(p.url);
    this.source?.destroy();
    this.source = null;
    this.rendering.clear();
    this.editing.set(false);
    this.pages.set([]);
    this.selected.set(null);
    this.error.set(null);
  }

  /**
   * Apre un documento esistente per modificarne le pagine. Un PDF mostra subito le miniature di
   * tutte le pagine; un'immagine diventa una pagina da ritagliare.
   */
  async edit(blob: Blob, mime: string) {
    this.clear();
    this.editing.set(true);
    this.opening.set(true);
    this.visible.set(true);
    try {
      if (mime === 'application/pdf') {
        const pdf = await openPdf(blob);
        this.source = pdf;
        const pages: Page[] = [];
        for (let i = 0; i < pdf.count; i++) {
          const thumb = (await pdf.render(i, 200)).toDataURL('image/jpeg', 0.7);
          if (this.source !== pdf) return; // chiuso nel frattempo
          pages.push({ id: this.nextId++, canvas: null, url: null, quad: FULL_QUAD, thumb, origin: i, turns: 0 });
          if (i === 0) this.opening.set(false);
          this.pages.set([...pages]);
          if (i === 0) this.selected.set(pages[0].id);
        }
      } else {
        const page = await this.makePage(await loadImage(blob), FULL_QUAD);
        this.pages.set([page]);
        this.selected.set(page.id);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.opening.set(false);
    }
  }

  /** Disegna in grande una pagina del PDF (una volta sola anche se richiesta più volte). */
  private ensureCanvas(id: number): Promise<void> {
    const running = this.rendering.get(id);
    if (running) return running;
    const task = (async () => {
      const p = this.pages().find((x) => x.id === id);
      if (!p || p.canvas || p.origin === null || !this.source) return;
      try {
        const canvas = await this.source.render(p.origin, Math.min(PDF_PAGE_SIDE, MAX_SIDE));
        const url = URL.createObjectURL(await toJpeg(canvas, 0.9));
        this.pages.update((list) => list.map((x) => (x.id === id ? { ...x, canvas, url } : x)));
      } catch (e) {
        this.error.set(`Pagina non leggibile: ${(e as Error).message}`);
      }
    })();
    this.rendering.set(id, task);
    return task;
  }

  protected async added(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.error.set(null);
    const room = MAX_PAGES - this.pages().length;
    if (files.length > room) this.error.set(`Massimo ${MAX_PAGES} pagine per documento: aggiunte solo le prime ${room}`);
    for (const file of files.slice(0, room)) {
      try {
        const canvas = await loadImage(file);
        const page = await this.makePage(canvas, FULL_QUAD);
        this.pages.update((list) => [...list, page]);
        this.selected.set(page.id);
      } catch (e) {
        this.error.set(`${file.name}: ${(e as Error).message}`);
      }
    }
  }

  protected start(e: PointerEvent, handle: QuadHandle) {
    const p = this.current();
    const stage = this.stage()?.nativeElement;
    if (!p || !stage) return;
    e.preventDefault();
    e.stopPropagation();
    this.drag = { handle, x: e.clientX, y: e.clientY, quad: p.quad, rect: stage.getBoundingClientRect() };
    this.dragging.set(handle);
    this.showLens(p, p.quad);
  }

  private moveTo(e: PointerEvent) {
    const d = this.drag;
    const p = this.current();
    if (!d || !p) return;
    e.preventDefault();
    const quad = moveQuad(d.quad, d.handle, (e.clientX - d.x) / d.rect.width, (e.clientY - d.y) / d.rect.height);
    this.patchCurrent({ quad });
    this.showLens(p, quad);
  }

  private end() {
    if (!this.drag) return;
    this.drag = null;
    this.dragging.set(null);
    this.lens.set(null);
    // Dopo trascinamenti "creativi" il primo angolo torna quello in alto a sinistra (verso del PDF).
    const p = this.current();
    if (p) this.patchCurrent({ quad: orderQuad(p.quad) });
    void this.refreshThumb();
  }

  protected setQuad(quad: Quad) {
    this.patchCurrent({ quad });
    void this.refreshThumb();
  }

  /** Disegna nella lente la zona attorno all'angolo trascinato, ingrandita, con i bordi del ritaglio. */
  private showLens(page: Page, quad: Quad) {
    const d = this.drag;
    const lens = this.lensCanvas()?.nativeElement;
    if (!d || !lens || d.handle[0] !== 'c') return;
    const at = quad[Number(d.handle[1])];
    this.lens.set({ right: at.x < 0.5 });
    const size = lens.clientWidth || 112;
    const dpr = window.devicePixelRatio || 1;
    if (lens.width !== Math.round(size * dpr)) {
      lens.width = lens.height = Math.round(size * dpr);
    }
    const zoom = 3;
    const { width: W, height: H } = d.rect;
    const src = page.canvas;
    if (!src) return;
    const k = src.width / W; // pixel della foto per pixel a schermo
    const ctx = lens.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, size, size);
    // Zona della foto da mostrare, ritagliata ai bordi (Safari non disegna sorgenti fuori immagine).
    const half = (size / 2 / zoom) * k;
    const sx0 = at.x * src.width - half;
    const sy0 = at.y * src.height - half;
    const sx = Math.max(0, sx0);
    const sy = Math.max(0, sy0);
    const sx1 = Math.min(src.width, sx0 + 2 * half);
    const sy1 = Math.min(src.height, sy0 + 2 * half);
    if (sx1 > sx && sy1 > sy) {
      const f = size / (2 * half);
      ctx.drawImage(src, sx, sy, sx1 - sx, sy1 - sy, (sx - sx0) * f, (sy - sy0) * f, (sx1 - sx) * f, (sy1 - sy) * f);
    }
    // Bordi del ritaglio e mirino.
    const map = (p: Point) => [(p.x - at.x) * W * zoom + size / 2, (p.y - at.y) * H * zoom + size / 2] as const;
    ctx.beginPath();
    quad.forEach((p, i) => (i ? ctx.lineTo(...map(p)) : ctx.moveTo(...map(p))));
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.5)';
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 6, 0, Math.PI * 2);
    ctx.moveTo(size / 2 - 12, size / 2);
    ctx.lineTo(size / 2 + 12, size / 2);
    ctx.moveTo(size / 2, size / 2 - 12);
    ctx.lineTo(size / 2, size / 2 + 12);
    ctx.strokeStyle = getComputedStyle(lens).getPropertyValue('--p-primary-color').trim() || '#10b981';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  protected async turn(clockwise: boolean) {
    const id = this.selected();
    if (id === null) return;
    await this.ensureCanvas(id);
    const p = this.pages().find((x) => x.id === id);
    if (!p?.canvas) return;
    const canvas = rotate(p.canvas, clockwise);
    // Il ritaglio ruota con la foto.
    const next = await this.makePage(canvas, rotateQuad(p.quad, clockwise), p.id, p.origin, (p.turns + (clockwise ? 1 : 3)) % 4);
    if (p.url) URL.revokeObjectURL(p.url);
    this.pages.update((list) => list.map((x) => (x.id === p.id ? next : x)));
  }

  protected remove(p: Page) {
    if (p.url) URL.revokeObjectURL(p.url);
    const list = this.pages().filter((x) => x.id !== p.id);
    this.pages.set(list);
    this.selected.set(list.at(-1)?.id ?? null);
  }

  protected async confirm() {
    this.preparing.set(true);
    try {
      if (this.editing()) {
        const out: EditedPages = { layout: [], images: [] };
        for (const p of this.pages()) {
          if (p.origin !== null && isFull(p.quad)) {
            // Non ritagliata: si tiene la pagina originale, al più ruotata.
            out.layout.push({ keep: p.origin, rotate: ((p.turns * 90) % 360) as 0 | 90 | 180 | 270 });
          } else {
            out.images.push(await toJpeg(warpQuad(p.canvas!, p.quad)));
            out.layout.push({ image: out.images.length - 1 });
          }
        }
        if (out.images.length > MAX_EDIT_IMAGES) {
          this.error.set(`Puoi ritagliare al massimo ${MAX_EDIT_IMAGES} pagine per volta: salva e continua con le altre`);
          return;
        }
        this.edited.emit(out);
        return;
      }
      const blobs = await Promise.all(this.pages().map((p) => toJpeg(warpQuad(p.canvas!, p.quad))));
      this.done.emit(blobs);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.preparing.set(false);
    }
  }

  private patchCurrent(change: Partial<Page>) {
    const id = this.selected();
    this.pages.update((list) => list.map((x) => (x.id === id ? { ...x, ...change } : x)));
  }

  private async refreshThumb() {
    const p = this.current();
    if (!p?.canvas) return;
    const thumb = warpQuad(p.canvas, p.quad, 200).toDataURL('image/jpeg', 0.7);
    this.patchCurrent({ thumb });
  }

  private async makePage(canvas: HTMLCanvasElement, quad: Quad, id = this.nextId++, origin: number | null = null, turns = 0): Promise<Page> {
    const blob = await toJpeg(canvas, 0.9);
    return { id, canvas, quad, url: URL.createObjectURL(blob), thumb: warpQuad(canvas, quad, 200).toDataURL('image/jpeg', 0.7), origin, turns };
  }
}
