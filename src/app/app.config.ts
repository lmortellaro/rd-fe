import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeIt from '@angular/common/locales/it';
import {
  type ApplicationConfig,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { apiInterceptor } from './core/http/api.interceptor';
import { PRIMENG_IT } from './core/primeng-it';
import { PRIMEUI_LICENSE } from './core/primeui-license';
import { RdPreset } from './core/theme/theme';
import { BrandTitleStrategy } from './core/theme/title-strategy';

registerLocaleData(localeIt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    { provide: TitleStrategy, useClass: BrandTitleStrategy },
    provideHttpClient(withInterceptors([apiInterceptor])),
    { provide: LOCALE_ID, useValue: 'it-IT' },
    providePrimeNG({
      theme: { preset: RdPreset, options: { darkModeSelector: '.app-dark' } },
      translation: PRIMENG_IT,
      ...(PRIMEUI_LICENSE ? { license: PRIMEUI_LICENSE } : {}),
    }),
    MessageService,
    ConfirmationService,
  ],
};
