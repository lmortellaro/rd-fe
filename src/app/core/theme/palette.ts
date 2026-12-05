/**
 * Palette del gestionale: UNICO punto da modificare per cambiare i colori.
 *
 * Da qui derivano:
 * - il tema PrimeNG (scala `primary` e `surface`, testi) → `theme.ts`;
 * - le variabili CSS `--rd-*` per gli elementi del brand (barra laterale, accento oro) → `applyPaletteCssVars()`,
 *   che scrive anche quelle dei caratteri definiti in `brand.ts`.
 *
 * I valori RGB e CMYK sono documentali (stampa, materiale grafico): il codice usa solo `hex`.
 * Per cambiare un colore basta il `hex`; tenere allineati RGB e CMYK se il colore va anche in stampa.
 */
import { TYPOGRAPHY } from './brand';

export interface BrandColor {
  /** Ruolo cromatico. */
  role: string;
  name: string;
  hex: `#${string}`;
  rgb: readonly [number, number, number];
  /** Per la stampa, in percentuale. */
  cmyk: readonly [number, number, number, number];
}

export const PALETTE = {
  /** Primario istituzionale: barra laterale, intestazioni, toni più scuri della scala primaria. */
  night: { role: 'Primario istituzionale', name: 'Blu Notte ReSolve', hex: '#0B1F3A', rgb: [11, 31, 58], cmyk: [95, 78, 38, 52] },
  /** Primario dinamico: pulsanti, link, selezioni, focus (colore primario di PrimeNG). */
  sapphire: { role: 'Primario dinamico', name: 'Blu Zaffiro Profondo', hex: '#163A6B', rgb: [22, 58, 107], cmyk: [92, 68, 18, 22] },
  /** Accento distintivo: logo, voce di menu attiva, dettagli di pregio. Con parsimonia. */
  gold: { role: 'Accento distintivo', name: 'Oro Satinato', hex: '#C59B38', rgb: [197, 155, 56], cmyk: [22, 36, 86, 6] },
  /** Accento luminoso: sfumature e accento su fondo scuro. */
  goldLight: { role: 'Accento luminoso', name: 'Oro Chiaro (sfumatura)', hex: '#E2BE6B', rgb: [226, 190, 107], cmyk: [12, 22, 64, 0] },
  /** Neutro testi. */
  slate: { role: 'Neutro testi', name: 'Grigio Ardesia', hex: '#475569', rgb: [71, 85, 105], cmyk: [68, 52, 35, 18] },
  /** Neutro superfici: sfondo dell'applicazione. */
  ice: { role: 'Neutro superfici', name: 'Bianco Ghiaccio', hex: '#F8FAFC', rgb: [248, 250, 252], cmyk: [3, 1, 1, 0] },
} as const satisfies Record<string, BrandColor>;

export type PaletteKey = keyof typeof PALETTE;

// ── Calcolo delle scale (non serve modificarlo per cambiare i colori) ──

const toRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** Miscela `a` verso `b` (t = 0 → a, t = 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

export type Scale = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>;

/** Scala primaria: 500 = zaffiro, schiarita verso il bianco ghiaccio, scurita verso il blu notte. */
export function primaryScale(p = PALETTE): Scale {
  const base = p.sapphire.hex;
  const light = p.ice.hex;
  const dark = p.night.hex;
  return {
    50: mix(base, light, 0.93),
    100: mix(base, light, 0.85),
    200: mix(base, light, 0.7),
    300: mix(base, light, 0.5),
    400: mix(base, light, 0.25),
    500: base,
    600: mix(base, dark, 0.35),
    700: mix(base, dark, 0.65),
    800: dark,
    900: mix(dark, '#000000', 0.2),
    950: mix(dark, '#000000', 0.4),
  };
}

/**
 * Scala delle superfici e dei neutri: dal bianco ghiaccio (50) al blu notte (950), passando per il
 * grigio ardesia (600, colore dei testi).
 */
export function surfaceScale(p = PALETTE): Scale {
  const ice = p.ice.hex;
  const slate = p.slate.hex;
  const night = p.night.hex;
  return {
    50: ice,
    100: mix(ice, slate, 0.08),
    200: mix(ice, slate, 0.17),
    300: mix(ice, slate, 0.3),
    400: mix(ice, slate, 0.5),
    500: mix(ice, slate, 0.75),
    600: slate,
    700: mix(slate, night, 0.4),
    800: mix(slate, night, 0.7),
    900: night,
    950: mix(night, '#000000', 0.3),
  };
}

/** Variabili CSS del brand, per gli stili che non passano dai token di PrimeNG. */
export function paletteCssVars(p = PALETTE): Record<string, string> {
  return {
    '--rd-night': p.night.hex,
    '--rd-sapphire': p.sapphire.hex,
    '--rd-gold': p.gold.hex,
    '--rd-gold-light': p.goldLight.hex,
    '--rd-slate': p.slate.hex,
    '--rd-ice': p.ice.hex,
    /** Voce di menu al passaggio del mouse, sulla barra laterale scura. */
    '--rd-night-hover': mix(p.night.hex, p.sapphire.hex, 0.55),
    '--rd-gold-gradient': `linear-gradient(135deg, ${p.gold.hex}, ${p.goldLight.hex})`,
  };
}

/** Variabili CSS dei caratteri (vedi `brand.ts`). */
export function typographyCssVars(t = TYPOGRAPHY): Record<string, string> {
  return {
    '--rd-font-display': t.display.family,
    '--rd-font-display-weight': String(t.display.weight),
    '--rd-font-display-tracking': t.display.tracking,
    '--rd-font-body': t.body.family,
  };
}

/** Scrive le variabili `--rd-*` (colori e caratteri) su `:root`, all'avvio dell'app. */
export function applyPaletteCssVars(root: HTMLElement = document.documentElement, p = PALETTE) {
  for (const [k, v] of Object.entries({ ...paletteCssVars(p), ...typographyCssVars() })) root.style.setProperty(k, v);
}
