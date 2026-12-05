import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import type { Permission } from '../api/models';
import { AuthService } from './auth.service';

/** Richiede un utente autenticato, altrimenti porta al login conservando la destinazione. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.ensureLoaded();
  return user ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Richiede un permesso: senza, torna alla home (il BE risponderebbe comunque 403). */
export const permissionGuard =
  (permission: Permission): CanActivateFn =>
  async () => {
    const auth = inject(AuthService);
    await auth.ensureLoaded();
    return auth.can(permission) ? true : inject(Router).createUrlTree(['/']);
  };

/** La pagina di login non serve a chi è già dentro. */
export const guestGuard: CanActivateFn = async () => {
  const user = await inject(AuthService).ensureLoaded();
  return user ? inject(Router).createUrlTree(['/']) : true;
};
