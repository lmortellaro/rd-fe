import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import type { WorkLog, WorkScope } from './models';
import { WorkLogsApi } from './work-logs.api';

/**
 * Timer delle lavorazioni dell'utente (uno solo alla volta, lo garantisce il BE): mostrato nella
 * barra in alto e nelle schede Lavorazioni. `version` cambia a ogni avvio/arresto/modifica, così
 * gli elenchi aperti si aggiornano.
 */
@Injectable({ providedIn: 'root' })
export class WorkTimerService {
  private readonly api = inject(WorkLogsApi);
  private readonly auth = inject(AuthService);
  private ticker?: ReturnType<typeof setInterval>;
  private readonly now = signal(Date.now());

  readonly running = signal<WorkLog | null>(null);
  readonly version = signal(0);
  /** Secondi trascorsi dall'avvio del timer in corso. */
  readonly elapsed = computed(() => {
    const r = this.running();
    return r ? Math.max(0, Math.floor((this.now() - Date.parse(r.startedAt)) / 1000)) : 0;
  });

  load() {
    if (!this.auth.can('worklogs.write')) return;
    this.api.running().subscribe({ next: (r) => this.set(r.running), error: () => undefined });
  }

  start(scope: WorkScope, activityTypeId: string, description?: string | null): Observable<WorkLog> {
    return this.api.start({ ...scope, activityTypeId, description }).pipe(tap((log) => this.set(log, true)));
  }

  stop(description?: string | null): Observable<WorkLog> {
    const r = this.running()!;
    return this.api.stop(r.id, description).pipe(tap(() => this.set(null, true)));
  }

  /** Da chiamare dopo modifiche fatte altrove (inserimento manuale, eliminazione). */
  touched() {
    this.version.update((v) => v + 1);
  }

  private set(log: WorkLog | null, changed = false) {
    this.running.set(log);
    clearInterval(this.ticker);
    this.ticker = undefined;
    if (log) {
      this.now.set(Date.now());
      this.ticker = setInterval(() => this.now.set(Date.now()), 1000);
    }
    if (changed) this.touched();
  }
}

/** 3725 s → "1:02:05"; minuti → "1 h 05 min". */
export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function duration(minutes: number | null | undefined): string {
  if (minutes == null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')} min` : ''}` : `${m} min`;
}
