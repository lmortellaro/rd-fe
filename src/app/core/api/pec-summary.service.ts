import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import type { PecSummary } from './models';
import { PecApi } from './pec.api';

/** Contatori PEC per il menu (da smistare + non lette), aggiornati ogni minuto e dopo ogni azione. */
@Injectable({ providedIn: 'root' })
export class PecSummaryService {
  private readonly api = inject(PecApi);
  private readonly auth = inject(AuthService);
  private timer?: ReturnType<typeof setInterval>;

  readonly summary = signal<PecSummary | null>(null);

  start() {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 60_000);
  }

  refresh() {
    if (!this.auth.can('pec.read')) {
      this.summary.set(null);
      return;
    }
    this.api.summary().subscribe({ next: (s) => this.summary.set(s), error: () => undefined });
  }
}
