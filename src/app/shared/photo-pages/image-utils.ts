/** Ritaglio in coordinate normalizzate (0–1) rispetto all'immagine. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

/** Lato lungo massimo delle immagini di lavoro e di quelle inviate: leggibile, ma leggero da caricare. */
export const MAX_SIDE = 2200;

/**
 * Legge una foto in un canvas, già orientata secondo l'EXIF e ridotta a `MAX_SIDE`.
 * Rifiuta i formati che il browser non sa aprire (es. HEIC fuori da Safari).
 */
export async function loadImage(file: Blob): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Formato della foto non supportato da questo browser: usa JPEG o PNG');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Ruota di 90° (in senso orario se `clockwise`). */
export function rotate(source: HTMLCanvasElement, clockwise: boolean): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.height;
  out.height = source.width;
  const ctx = out.getContext('2d')!;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(((clockwise ? 90 : -90) * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}

/** La parte ritagliata, eventualmente ridotta perché il lato lungo non superi `maxSide`. */
export function cropCanvas(source: HTMLCanvasElement, crop: CropRect, maxSide = MAX_SIDE): HTMLCanvasElement {
  const sx = Math.round(crop.x * source.width);
  const sy = Math.round(crop.y * source.height);
  const sw = Math.max(1, Math.round(crop.w * source.width));
  const sh = Math.max(1, Math.round(crop.h * source.height));
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext('2d')!;
  // Sfondo bianco: un PNG trasparente diventerebbe nero nel JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out;
}

export function toJpeg(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversione non riuscita'))), 'image/jpeg', quality));
}

/** Sposta o ridimensiona il ritaglio restando dentro l'immagine e sopra una dimensione minima. */
export function moveCrop(start: CropRect, handle: CropHandle, dx: number, dy: number, min = 0.05): CropRect {
  let { x, y, w, h } = start;
  if (handle === 'move') {
    x = clamp(start.x + dx, 0, 1 - start.w);
    y = clamp(start.y + dy, 0, 1 - start.h);
    return { x, y, w, h };
  }
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  if (handle.includes('w')) {
    x = clamp(start.x + dx, 0, right - min);
    w = right - x;
  }
  if (handle.includes('e')) w = clamp(start.w + dx, min, 1 - start.x);
  if (handle.includes('n')) {
    y = clamp(start.y + dy, 0, bottom - min);
    h = bottom - y;
  }
  if (handle.includes('s')) h = clamp(start.h + dy, min, 1 - start.y);
  return { x, y, w, h };
}

export type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
