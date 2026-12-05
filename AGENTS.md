# AGENTS.md — rd-fe

Frontend del gestionale ristrutturazione debito. Architettura, modello dati e roadmap a fasi
stanno nel repository backend: `rd-be/docs/ARCHITETTURA.md`, `MODELLO-DATI.md`, `ROADMAP.md`.

- Angular 22 (standalone, signals, controllo di flusso `@if/@for`, zoneless) + PrimeNG 22.
  PrimeNG 22 è più recente di quanto un modello possa conoscere: verifica selettori e input in
  `node_modules/primeng/types/primeng-<componente>.d.ts` (es. niente `styleClass`: si usa `class`;
  larghezza piena con `[fluid]="true"`; `p-message` col testo come contenuto).
- Struttura: `core/` (auth, interceptor HTTP, client API tipizzati in `core/api`), `layout/` (shell,
  menu in `layout/nav.ts`), `features/<feature>/` (pagine lazy), `shared/` (componenti puri).
- I tipi in `core/api/models.ts` rispecchiano le risposte del BE: si aggiungono campi, non si
  cambiano quelli esistenti.
- Permessi: la UI nasconde ciò che il ruolo non può fare (`AuthService.can()`, `permissionGuard`),
  ma la sicurezza vera è nel BE. Le nuove voci di menu vanno in `layout/nav.ts` con il permesso.
- Brand: colori solo da `core/theme/palette.ts` (tema PrimeNG in `core/theme/theme.ts`, variabili CSS
  `--rd-*`); nome, logo (`public/brand/`) e caratteri in `core/theme/brand.ts`. Titoli (`h1`, `h2`,
  finestre, `.rd-display`) nel carattere primario serif, il resto in Inter. Niente colori esadecimali
  né font sparsi negli stili.
- Testi UI in italiano; identificatori in inglese.
- Sviluppo: `npm start` (proxy `/api` → `localhost:3000`, vedi `proxy.conf.json`); test `npm test`;
  build `npm run build`.
- Licenza PrimeUI: chiave in `src/app/core/primeui-license.ts` (sostituita in Docker da build-arg
  `PRIMEUI_LICENSE`). Non committare chiavi reali.
