# rd-fe — Frontend del gestionale ristrutturazione debito

Angular 22 · PrimeNG 22 (tema Aura) · sessione cookie gestita dal backend `rd-be`.

Documentazione di progetto: `rd-be/docs/` (architettura, modello dati, roadmap a fasi).

## Sviluppo

```bash
npx -y npm@11 install
npm start          # http://localhost:4200, /api inoltrato a http://localhost:3000 (rd-be)
npm test           # unit test (Vitest)
npm run build      # build di produzione in dist/rd-fe/browser
```

## Funzioni (Fase 1)

- Login con username e password; menu filtrato per permessi del ruolo
- Ricerca globale clienti (nome, ragione sociale, CF, P.IVA, codice, telefono, email, città)
- Clienti: elenco con filtri nell'URL, scheda a tab, creazione/modifica PF e PG, legale rappresentante, archiviazione, storico modifiche
- Finanziarie (banche, finanziarie, recupero crediti, SIC) con SLA di risposta PEC
- Amministrazione: utenti, ruoli e permessi, registro attività

## Licenza PrimeNG

PrimeNG ≥ 20 è distribuito con licenza **PrimeUI** (Community gratuita per piccole organizzazioni,
Commercial a pagamento). Senza chiave compare l'avviso "Invalid PrimeUI License".
La chiave non va mai nel repository. Prima di `start`, `build` e `test` lo script
`scripts/write-primeui-license.mjs` la legge, nell'ordine, da:

- variabile d'ambiente `PRIMEUI_LICENSE` (in Docker: `--build-arg PRIMEUI_LICENSE=...`, oppure
  `PRIMEUI_LICENSE=` in `rd-be/deploy/.env`, letto da docker compose);
- file locale `.primeui-license` nella radice del repo (sviluppo; escluso da git).
