import { Component, ElementRef, OnDestroy, computed, effect, input, model, output, signal, viewChild } from '@angular/core';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Tooltip } from 'primeng/tooltip';
import { FULL_CROP, cropCanvas, loadImage, moveCrop, rotate, toJpeg, type CropHandle, type CropRect } from './image-utils';

interface Page {
  id: number;
  canvas: HTMLCanvasElement;
  /** Immagine intera per l'editor (object URL). */
  url: string;
  crop: CropRect;
  /** Anteprima piccola della parte ritagliata (data URL). */
  thumb: string;
}

/** Pagine al massimo per documento (come il BE). */
export const MAX_PAGES = 10;

/**
 * Composizione di un documento da foto: si scattano o si scelgono una o più foto, di ognuna si
 * ritaglia la parte utile (es. la carta d'identità senza il tavolo sotto) e si ruota se serve.
 * Alla conferma emette le pagine ritagliate in JPEG: il server le unisce in un unico PDF.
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
      @if (current(); as p) {
        <p class="hint">Trascina gli angoli per tenere solo il documento. Puoi aggiungere altre foto (es. il retro).</p>
        <div class="stage-wrap">
          <div class="stage" #stage>
            <img [src]="p.url" alt="Foto da ritagliare" draggable="false" />
            <div class="crop" [style.left.%]="p.crop.x * 100" [style.top.%]="p.crop.y * 100" [style.width.%]="p.crop.w * 100" [style.height.%]="p.crop.h * 100" (pointerdown)="start($event, 'move')">
              @for (h of handles; track h) {
                <span class="handle" [class]="'handle h-' + h" (pointerdown)="start($event, h)"></span>
              }
            </div>
          </div>
        </div>
        <div class="tools">
          <p-button icon="pi pi-replay" [text]="true" [rounded]="true" pTooltip="Ruota a sinistra" ariaLabel="Ruota a sinistra" (onClick)="turn(false)" />
          <p-button icon="pi pi-refresh" [text]="true" [rounded]="true" pTooltip="Ruota a destra" ariaLabel="Ruota a destra" (onClick)="turn(true)" />
          <p-button label="Tutta la foto" icon="pi pi-expand" [text]="true" size="small" (onClick)="setCrop(fullCrop)" />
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
          </button>
        }
        @if (pages().length < max) {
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
        @if (allowPdf()) {
          <p-button label="Un PDF" icon="pi pi-file-pdf" severity="secondary" [text]="true" (onClick)="pdf.emit()" class="pdf-btn" pTooltip="Carica un PDF che hai già" />
        }
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button
          [label]="pages().length > 1 ? 'Carica ' + pages().length + ' pagine' : 'Carica'"
          icon="pi pi-upload"
          [disabled]="!pages().length || preparing()"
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
    .crop { position: absolute; border: 2px solid #fff; box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.55); cursor: move; touch-action: none; }
    .handle { position: absolute; width: 26px; height: 26px; background: #fff; border-radius: 50%; border: 3px solid var(--p-primary-color); touch-action: none; }
    .h-nw { left: -13px; top: -13px; cursor: nwse-resize; }
    .h-ne { right: -13px; top: -13px; cursor: nesw-resize; }
    .h-sw { left: -13px; bottom: -13px; cursor: nesw-resize; }
    .h-se { right: -13px; bottom: -13px; cursor: nwse-resize; }
    .h-n, .h-s { left: calc(50% - 13px); cursor: ns-resize; width: 26px; height: 14px; border-radius: 7px; }
    .h-n { top: -8px; }
    .h-s { bottom: -8px; }
    .h-e, .h-w { top: calc(50% - 13px); cursor: ew-resize; width: 14px; height: 26px; border-radius: 7px; }
    .h-e { right: -8px; }
    .h-w { left: -8px; }
    .tools { display: flex; align-items: center; gap: 0.25rem; margin: 0.5rem 0; flex-wrap: wrap; }
    .spacer { flex: 1; }
    .empty { text-align: center; padding: 1.5rem 0 0.5rem; color: var(--p-text-muted-color); }
    .big { font-size: 2.5rem; color: var(--p-primary-color); }
    .strip { display: flex; gap: 0.6rem; overflow-x: auto; padding: 0.5rem 0.1rem; align-items: center; }
    .thumb { position: relative; flex: 0 0 auto; width: 4.5rem; height: 4.5rem; padding: 0; border: 2px solid var(--p-surface-200); border-radius: 8px; overflow: hidden; background: var(--p-surface-100); cursor: pointer; }
    .thumb.active { border-color: var(--p-primary-color); box-shadow: 0 0 0 2px var(--p-primary-200); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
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
  readonly pdf = output<void>();

  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  protected readonly max = MAX_PAGES;
  protected readonly fullCrop = FULL_CROP;
  protected readonly handles: CropHandle[] = ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'];
  protected readonly pages = signal<Page[]>([]);
  protected readonly selected = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly preparing = signal(false);
  protected readonly current = computed(() => this.pages().find((p) => p.id === this.selected()) ?? null);
  private nextId = 1;
  private drag: { handle: CropHandle; x: number; y: number; crop: CropRect; rect: DOMRect } | null = null;

  constructor() {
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
    for (const p of this.pages()) URL.revokeObjectURL(p.url);
    this.pages.set([]);
    this.selected.set(null);
    this.error.set(null);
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
        const page = await this.makePage(canvas, FULL_CROP);
        this.pages.update((list) => [...list, page]);
        this.selected.set(page.id);
      } catch (e) {
        this.error.set(`${file.name}: ${(e as Error).message}`);
      }
    }
  }

  protected start(e: PointerEvent, handle: CropHandle) {
    const p = this.current();
    const stage = this.stage()?.nativeElement;
    if (!p || !stage) return;
    e.preventDefault();
    e.stopPropagation();
    this.drag = { handle, x: e.clientX, y: e.clientY, crop: p.crop, rect: stage.getBoundingClientRect() };
  }

  private moveTo(e: PointerEvent) {
    const d = this.drag;
    if (!d) return;
    e.preventDefault();
    const crop = moveCrop(d.crop, d.handle, (e.clientX - d.x) / d.rect.width, (e.clientY - d.y) / d.rect.height);
    this.patchCurrent({ crop });
  }

  private end() {
    if (!this.drag) return;
    this.drag = null;
    void this.refreshThumb();
  }

  protected setCrop(crop: CropRect) {
    this.patchCurrent({ crop });
    void this.refreshThumb();
  }

  protected async turn(clockwise: boolean) {
    const p = this.current();
    if (!p) return;
    const canvas = rotate(p.canvas, clockwise);
    // Il ritaglio ruota con la foto.
    const c = p.crop;
    const crop = clockwise ? { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - c.x - c.w, w: c.h, h: c.w };
    const next = await this.makePage(canvas, crop, p.id);
    URL.revokeObjectURL(p.url);
    this.pages.update((list) => list.map((x) => (x.id === p.id ? next : x)));
  }

  protected remove(p: Page) {
    URL.revokeObjectURL(p.url);
    const list = this.pages().filter((x) => x.id !== p.id);
    this.pages.set(list);
    this.selected.set(list.at(-1)?.id ?? null);
  }

  protected async confirm() {
    this.preparing.set(true);
    try {
      const blobs = await Promise.all(this.pages().map((p) => toJpeg(cropCanvas(p.canvas, p.crop))));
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
    if (!p) return;
    const thumb = cropCanvas(p.canvas, p.crop, 200).toDataURL('image/jpeg', 0.7);
    this.patchCurrent({ thumb });
  }

  private async makePage(canvas: HTMLCanvasElement, crop: CropRect, id = this.nextId++): Promise<Page> {
    const blob = await toJpeg(canvas, 0.9);
    return { id, canvas, crop, url: URL.createObjectURL(blob), thumb: cropCanvas(canvas, crop, 200).toDataURL('image/jpeg', 0.7) };
  }
}
