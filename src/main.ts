import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { applyPaletteCssVars } from './app/core/theme/palette';

// Colori del brand come variabili CSS (--rd-*), prima del primo rendering.
applyPaletteCssVars();

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
