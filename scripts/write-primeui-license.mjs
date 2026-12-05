// Genera src/app/core/primeui-license.generated.ts (non versionato) con la chiave PrimeUI.
// Fonte, in ordine: variabile d'ambiente PRIMEUI_LICENSE, poi il file locale `.primeui-license`.
// Senza chiave il file viene generato vuoto e PrimeNG mostra l'avviso di licenza.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const localFile = join(root, '.primeui-license');
const key = (process.env.PRIMEUI_LICENSE || (existsSync(localFile) ? readFileSync(localFile, 'utf8') : '')).trim();

if (key && !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?$/.test(key)) {
  console.error('PRIMEUI_LICENSE non ha il formato atteso (token a.b[.c]): ignorata.');
  process.exit(1);
}

const out = join(root, 'src/app/core/primeui-license.generated.ts');
writeFileSync(
  out,
  `// Generato da scripts/write-primeui-license.mjs: non modificare e non committare.\nexport const PRIMEUI_LICENSE_KEY = ${JSON.stringify(key)};\n`,
);
console.log(key ? 'Licenza PrimeUI impostata.' : 'Licenza PrimeUI assente: PrimeNG mostrerà un avviso.');
