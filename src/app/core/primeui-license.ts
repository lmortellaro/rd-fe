/**
 * Chiave di licenza PrimeUI (PrimeNG ≥ 20 è distribuito con licenza PrimeUI: Community gratuita
 * per piccole organizzazioni, Commercial a pagamento). Verificata offline, senza telemetria.
 * Senza chiave valida PrimeNG mostra un avviso in basso a destra.
 *
 * La chiave NON è nel repository: `scripts/write-primeui-license.mjs` (eseguito prima di
 * start/build/test) genera `primeui-license.generated.ts` dalla variabile d'ambiente
 * PRIMEUI_LICENSE o dal file locale `.primeui-license` (entrambi fuori da git).
 */
import { PRIMEUI_LICENSE_KEY } from './primeui-license.generated';

export const PRIMEUI_LICENSE: string | undefined = PRIMEUI_LICENSE_KEY || undefined;
