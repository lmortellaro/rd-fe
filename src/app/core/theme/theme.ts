import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { PALETTE, primaryScale, surfaceScale } from './palette';

/** Tema PrimeNG: Aura con i colori di `palette.ts`. */
export const RdPreset = definePreset(Aura, {
  semantic: {
    primary: primaryScale(),
    colorScheme: {
      light: {
        surface: { 0: '#ffffff', ...surfaceScale() },
        text: {
          color: PALETTE.slate.hex,
          hoverColor: PALETTE.night.hex,
          mutedColor: '{surface.500}',
          hoverMutedColor: '{surface.600}',
        },
      },
    },
  },
});
