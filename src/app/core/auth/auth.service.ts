import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { AuthUser, Permission } from '../api/models';

/**
 * Stato di autenticazione. La sessione è un cookie HttpOnly gestito dal BE:
 * il FE conosce solo l'utente corrente (GET /auth/me) e i suoi permessi.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _user = signal<AuthUser | null>(null);
  private loaded = false;

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly fullName = computed(() => {
    const u = this._user();
    return u ? `${u.firstName} ${u.lastName}` : '';
  });

  /** Carica l'utente una sola volta per sessione del browser (usato dai guard). */
  async ensureLoaded(): Promise<AuthUser | null> {
    if (this.loaded) return this._user();
    try {
      this._user.set(await firstValueFrom(this.http.get<AuthUser>('/api/v1/auth/me')));
    } catch {
      this._user.set(null);
    }
    this.loaded = true;
    return this._user();
  }

  /** Primo passo dell'accesso: l'utente, oppure `mfaPending` se serve il codice dell'app (D34). */
  async signIn(username: string, password: string): Promise<AuthUser | { mfaPending: true }> {
    const res = await firstValueFrom(
      this.http.post<AuthUser | { mfaPending: true }>('/api/v1/auth/sign-in', { username, password }),
    );
    if ('mfaPending' in res && res.mfaPending) return res;
    this._user.set(res as AuthUser);
    this.loaded = true;
    return res as AuthUser;
  }

  /** Secondo passo: codice a 6 cifre dell'app oppure un codice di recupero. */
  async verifyMfa(input: { code: string } | { recoveryCode: string }): Promise<AuthUser> {
    const user = await firstValueFrom(this.http.post<AuthUser>('/api/v1/auth/mfa/verify', input));
    this._user.set(user);
    this.loaded = true;
    return user;
  }

  /** Ricarica l'utente (dopo aver attivato o tolto i due fattori). */
  async refresh(): Promise<AuthUser | null> {
    this.loaded = false;
    return this.ensureLoaded();
  }

  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>('/api/v1/auth/sign-out', {}));
    } finally {
      this.clear();
      await this.router.navigate(['/login']);
    }
  }

  /** Sessione scaduta o revocata: chiamato dall'interceptor sui 401. */
  clear(): void {
    this._user.set(null);
    this.loaded = true;
  }

  can(permission: Permission): boolean {
    return this._user()?.permissions.includes(permission) ?? false;
  }
}
