/** Ritaglio in coordinate normalizzate (0–1) rispetto all'immagine. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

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

export interface Point {
  x: number;
  y: number;
}

/**
 * Ritaglio a quadrilatero, in coordinate normalizzate (0–1): angoli in senso orario a partire da
 * quello in alto a sinistra. Alla conferma viene raddrizzato in un rettangolo (prospettiva).
 */
export type Quad = [Point, Point, Point, Point];

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** 'move' sposta tutto, `cN` l'angolo N, `eN` il lato tra l'angolo N e il successivo. */
export type QuadHandle = 'move' | 'c0' | 'c1' | 'c2' | 'c3' | 'e0' | 'e1' | 'e2' | 'e3';

/** Area minima (frazione dell'immagine) sotto cui un ritaglio non ha senso. */
const MIN_AREA = 0.002;

/** Sposta un angolo, un lato o tutto il ritaglio; rifiuta le forme storte (non convesse) o troppo piccole. */
export function moveQuad(start: Quad, handle: QuadHandle, dx: number, dy: number): Quad {
  const moved = new Set<number>();
  if (handle === 'move') [0, 1, 2, 3].forEach((i) => moved.add(i));
  else {
    const i = Number(handle[1]);
    moved.add(i);
    if (handle[0] === 'e') moved.add((i + 1) % 4);
  }
  // Lati e spostamento: tutti i punti mossi restano dentro l'immagine con lo stesso spostamento.
  if (handle === 'move' || handle[0] === 'e') {
    const pts = [...moved].map((i) => start[i]);
    dx = clamp(dx, -Math.min(...pts.map((p) => p.x)), 1 - Math.max(...pts.map((p) => p.x)));
    dy = clamp(dy, -Math.min(...pts.map((p) => p.y)), 1 - Math.max(...pts.map((p) => p.y)));
  }
  const next = start.map((p, i) => (moved.has(i) ? { x: clamp(p.x + dx, 0, 1), y: clamp(p.y + dy, 0, 1) } : p)) as Quad;
  return isConvex(next) && quadArea(next) >= MIN_AREA ? next : start;
}

export function isConvex(q: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}

export function quadArea(q: Quad): number {
  let a = 0;
  for (let i = 0; i < 4; i++) a += q[i].x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * q[i].y;
  return Math.abs(a) / 2;
}

/** Riordina gli angoli: il primo è quello in alto a sinistra, poi in senso orario sullo schermo. */
export function orderQuad(q: Quad): Quad {
  const cx = q.reduce((s, p) => s + p.x, 0) / 4;
  const cy = q.reduce((s, p) => s + p.y, 0) / 4;
  const byAngle = [...q].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  const first = byAngle.reduce((best, p, i) => (p.x + p.y < byAngle[best].x + byAngle[best].y ? i : best), 0);
  return [0, 1, 2, 3].map((k) => byAngle[(first + k) % 4]) as Quad;
}

/** Il ritaglio dopo una rotazione di 90° della foto. */
export function rotateQuad(q: Quad, clockwise: boolean): Quad {
  const r = (p: Point) => (clockwise ? { x: 1 - p.y, y: p.x } : { x: p.y, y: 1 - p.x });
  return clockwise ? [r(q[3]), r(q[0]), r(q[1]), r(q[2])] : [r(q[1]), r(q[2]), r(q[3]), r(q[0])];
}

const isAxisAligned = (q: Quad, eps = 1e-4) =>
  Math.abs(q[0].y - q[1].y) < eps && Math.abs(q[3].y - q[2].y) < eps && Math.abs(q[0].x - q[3].x) < eps && Math.abs(q[1].x - q[2].x) < eps;

/**
 * Omografia che porta i 4 punti `from` nei 4 punti `to`: restituisce [a,b,c,d,e,f,g,h] con
 * x' = (a·x + b·y + c) / (g·x + h·y + 1) e y' = (d·x + e·y + f) / (g·x + h·y + 1).
 */
export function homography(from: Point[], to: Point[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = from[i];
    const { x, y } = to[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  }
  // Eliminazione di Gauss con pivot parziale.
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c];
    }
  }
  return A.map((row, i) => row[8] / row[i]);
}

export function applyHomography(m: number[], p: Point): Point {
  const d = m[6] * p.x + m[7] * p.y + 1;
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / d, y: (m[3] * p.x + m[4] * p.y + m[5]) / d };
}

/**
 * La parte dentro il quadrilatero, raddrizzata in un rettangolo con lato lungo al massimo `maxSide`.
 * Un ritaglio rettangolare dritto passa dal semplice ritaglio, senza ricampionare.
 */
export function warpQuad(source: HTMLCanvasElement, quad: Quad, maxSide = MAX_SIDE): HTMLCanvasElement {
  if (isAxisAligned(quad)) {
    return cropCanvas(source, { x: quad[0].x, y: quad[0].y, w: quad[1].x - quad[0].x, h: quad[3].y - quad[0].y }, maxSide);
  }
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const size = (W: number, H: number) => {
    const p = quad.map((q) => ({ x: q.x * W, y: q.y * H }));
    return { p, w0: Math.max(dist(p[0], p[1]), dist(p[3], p[2])), h0: Math.max(dist(p[0], p[3]), dist(p[1], p[2])) };
  };
  let { p, w0, h0 } = size(source.width, source.height);
  // Forte riduzione (miniature): prima si rimpicciolisce la foto, così il campionamento non sgrana.
  const k = (2 * maxSide) / Math.max(w0, h0);
  if (k < 1) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(source.width * k));
    small.height = Math.max(1, Math.round(source.height * k));
    small.getContext('2d')!.drawImage(source, 0, 0, small.width, small.height);
    source = small;
    ({ p, w0, h0 } = size(source.width, source.height));
  }
  const W = source.width;
  const H = source.height;
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const m = homography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    p,
  );
  const src = source.getContext('2d')!.getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const dst = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x + 0.5;
      const v = y + 0.5;
      const d = m[6] * u + m[7] * v + 1;
      const sx = Math.min(W - 1, Math.max(0, (m[0] * u + m[1] * v + m[2]) / d - 0.5));
      const sy = Math.min(H - 1, Math.max(0, (m[3] * u + m[4] * v + m[5]) / d - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(W - 1, x0 + 1);
      const y1 = Math.min(H - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * W + x0) * 4, i10 = (y0 * W + x1) * 4, i01 = (y1 * W + x0) * 4, i11 = (y1 * W + x1) * 4;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
        const bottom = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
        dst[o + c] = top + (bottom - top) * fy;
      }
      dst[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
