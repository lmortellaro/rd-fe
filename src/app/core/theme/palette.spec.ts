import { mix, PALETTE, paletteCssVars, primaryScale, surfaceScale } from './palette';

describe('palette', () => {
  it('mix interpola in RGB', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('le scale partono dai colori della palette', () => {
    expect(primaryScale()[500]).toBe(PALETTE.sapphire.hex);
    expect(primaryScale()[800]).toBe(PALETTE.night.hex);
    expect(surfaceScale()[50]).toBe(PALETTE.ice.hex);
    expect(surfaceScale()[600]).toBe(PALETTE.slate.hex);
    expect(surfaceScale()[900]).toBe(PALETTE.night.hex);
  });

  it('RGB documentati coerenti con gli HEX', () => {
    for (const c of Object.values(PALETTE)) {
      const n = parseInt(c.hex.slice(1), 16);
      expect([(n >> 16) & 255, (n >> 8) & 255, n & 255]).toEqual([...c.rgb]);
    }
  });

  it('variabili CSS del brand', () => {
    expect(paletteCssVars()['--rd-gold']).toBe('#C59B38');
  });
});
