import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * - invia il cookie di sessione;
 * - 401 su una chiamata autenticata → sessione scaduta: torna al login;
 * - 403/5xx/rete → toast; 400/404/409 sono lasciati alle pagine (messaggi contestuali).
 */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const messages = inject(MessageService);

  return next(req.clone({ withCredentials: true })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const isAuthCall = req.url.includes('/auth/me') || req.url.includes('/auth/sign-in') || req.url.includes('/auth/mfa/verify');
        const code = (error.error as { errorCode?: string } | null)?.errorCode;
        if (error.status === 401 && !isAuthCall) {
          auth.clear();
          messages.add({ severity: 'warn', summary: 'Sessione scaduta', detail: 'Accedi di nuovo' });
          void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
        } else if (error.status === 403 && code === 'mfa_setup_required') {
          // Il ruolo richiede i due fattori (D34): prima la configurazione.
          void router.navigate(['/sicurezza']);
        } else if (error.status === 401 && code === 'mfa_required') {
          // Accade solo per una sessione rimasta "in attesa": il resto lo gestisce il login.
        } else if (error.status === 403) {
          messages.add({ severity: 'error', summary: 'Operazione non consentita', detail: 'Il tuo ruolo non ha i permessi necessari' });
        } else if (error.status === 0 || error.status >= 500) {
          messages.add({ severity: 'error', summary: 'Errore del server', detail: 'Riprova tra poco; se persiste contatta l’amministratore' });
        }
      }
      return throwError(() => error);
    }),
  );
};

/** Messaggio leggibile da un errore API (array di validazione o stringa). */
export function apiErrorMessage(error: unknown, fallback = 'Operazione non riuscita'): string {
  if (error instanceof HttpErrorResponse) {
    const msg = (error.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(msg)) return msg.join('\n');
    if (typeof msg === 'string') return msg;
  }
  return fallback;
}
