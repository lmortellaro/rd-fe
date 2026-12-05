import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeIt from '@angular/common/locales/it';
import {
  type ApplicationConfig,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { apiInterceptor } from './core/http/api.interceptor';
import { PRIMENG_IT } from './core/primeng-it';
import { PRIMEUI_LICENSE } from './core/primeui-license';

registerLocaleData(localeIt);

/** Tema: Aura con primario blu istituzionale. */
const RdPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{blue.50}', 100: '{blue.100}', 200: '{blue.200}', 300: '{blue.300}', 400: '{blue.400}',
      500: '{blue.600}', 600: '{blue.700}', 700: '{blue.800}', 800: '{blue.900}', 900: '{blue.950}', 950: '{blue.950}',
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([apiInterceptor])),
    { provide: LOCALE_ID, useValue: 'it-IT' },
    providePrimeNG({
      theme: { preset: RdPreset, options: { darkModeSelector: '.app-dark' } },
      translation: PRIMENG_IT,
      ...(PRIMEUI_LICENSE.startsWith('__') ? {} : { license: PRIMEUI_LICENSE }),
    }),
    MessageService,
    ConfirmationService,
  ],
};
