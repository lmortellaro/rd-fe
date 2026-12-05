/**
 * Identità del gestionale: nome, logo e caratteri. Con `palette.ts` è l'unico punto da modificare
 * per il brand. I file del logo stanno in `public/brand/` (versione "chiaro" per i fondi scuri:
 * la parte blu diventa bianca).
 */
export const BRAND = {
  name: 'ReSolve',
  /** Sottotitolo sotto il logotipo (barra laterale, accesso). */
  tagline: 'Gestionale ristrutturazione del debito',
  logo: {
    /** Logotipo completo, per fondi chiari. */
    full: 'brand/logo.png',
    fullOnDark: 'brand/logo-chiaro.png',
    /** Solo pittogramma ("R" con freccia). */
    mark: 'brand/pittogramma.png',
    markOnDark: 'brand/pittogramma-chiaro.png',
  },
} as const;

/**
 * Caratteri (file serviti dall'app con @fontsource, nessuna richiesta a Google Fonts).
 * - Primario (logotipo e titoli): serif contemporanea ad alto contrasto, Bold, spaziatura +25
 *   (= 0.025em). Palatino / Book Antiqua restano come ripiego se il file non si carica.
 * - Secondario (testi, contratti, interfacce): sans-serif, pesi 400 / 500 / 700.
 * Per cambiarli: installare il pacchetto @fontsource, importarlo in `styles.scss`, aggiornare qui.
 */
export const TYPOGRAPHY = {
  display: {
    family: "'Libre Baskerville', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
    weight: 700,
    tracking: '0.025em',
  },
  body: {
    family: "'Inter Variable', Inter, 'Helvetica Neue', Helvetica, Arial, system-ui, sans-serif",
    weights: { regular: 400, medium: 500, bold: 700 },
  },
} as const;
