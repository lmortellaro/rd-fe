import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { PositionsApi } from './positions.api';

/**
 * Posizioni nella coda del legale (decadute o tolte da una pratica): contatore nel menu per chi le
 * prende in carico (le notifiche in-app arrivano in Fase 9). Aggiornato ogni minuto e dopo ogni azione.
 */
@Injectable({ providedIn: 'root' })
export class PositionCountersService {
  private readonly api = inject(PositionsApi);
  private readonly auth = inject(AuthService);
  private timer?: ReturnType<typeof setInterval>;

  readonly toLegal = signal(0);

  start() {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 60_000);
  }

  refresh() {
    if (!this.auth.can('legal.write')) {
      this.toLegal.set(0);
      return;
    }
    this.api.counters().subscribe({ next: (c) => this.toLegal.set(c.toLegal), error: () => undefined });
  }
}
