import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { PositionsApi } from './positions.api';

/**
 * Posizioni decadute che il legale deve prendere in carico: contatore nel menu per chi è nel
 * reparto legale (le notifiche in-app arrivano in Fase 9). Aggiornato ogni minuto e dopo una decadenza.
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
    if (this.auth.user()?.department !== 'LEGALE' || !this.auth.can('positions.read')) {
      this.toLegal.set(0);
      return;
    }
    this.api.counters().subscribe({ next: (c) => this.toLegal.set(c.toLegal), error: () => undefined });
  }
}
