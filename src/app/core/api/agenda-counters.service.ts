import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { AgendaApi } from './agenda.api';
import type { AgendaCounters } from './models';

/** Attività mie o del mio reparto, di oggi e scadute: badge della voce "Agenda". Aggiornato ogni minuto e dopo ogni azione. */
@Injectable({ providedIn: 'root' })
export class AgendaCountersService {
  private readonly api = inject(AgendaApi);
  private readonly auth = inject(AuthService);
  private timer?: ReturnType<typeof setInterval>;

  readonly counters = signal<AgendaCounters>({ today: 0, overdue: 0 });
  readonly total = computed(() => this.counters().today + this.counters().overdue);

  start() {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 60_000);
  }

  refresh() {
    if (!this.auth.can('agenda.read')) return this.counters.set({ today: 0, overdue: 0 });
    this.api.counters().subscribe({ next: (c) => this.counters.set(c), error: () => undefined });
  }
}
