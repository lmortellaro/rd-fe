import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import type { WhatsappStatus } from '../api/models';
import { WHATSAPP_EVENTS_URL, WhatsappApi } from '../api/whatsapp.api';

/**
 * Stato di WhatsApp per tutta l'app: contatori del menu e stream SSE delle conversazioni cambiate
 * (D38). Lo stream manda solo l'id: chi mostra la conversazione la ricarica.
 */
@Injectable({ providedIn: 'root' })
export class WhatsappService {
  private readonly api = inject(WhatsappApi);
  private readonly auth = inject(AuthService);
  private source: EventSource | null = null;
  private retry?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setInterval>;
  private refreshQueued?: ReturnType<typeof setTimeout>;

  readonly status = signal<WhatsappStatus | null>(null);
  /** Conversazioni da guardare: mie + da assegnare con messaggi non letti. */
  readonly badge = computed(() => {
    const s = this.status();
    return s ? s.unread.mine + s.unread.unassigned : 0;
  });
  /** Id delle conversazioni cambiate (nuovo messaggio, passaggio, stato di consegna). */
  readonly changed = new Subject<string>();
  readonly live = signal(false);

  start() {
    if (!this.auth.can('whatsapp.use')) return;
    this.refresh();
    this.timer ??= setInterval(() => this.refresh(), 60_000);
    this.connect();
  }

  stop() {
    clearTimeout(this.retry);
    clearInterval(this.timer);
    this.timer = undefined;
    this.source?.close();
    this.source = null;
    this.live.set(false);
    this.status.set(null);
  }

  refresh() {
    if (!this.auth.can('whatsapp.use')) return;
    this.api.status().subscribe({ next: (s) => this.status.set(s), error: () => undefined });
  }

  private connect() {
    if (this.source || typeof EventSource === 'undefined') return;
    const es = new EventSource(WHATSAPP_EVENTS_URL, { withCredentials: true });
    this.source = es;
    es.addEventListener('open', () => this.live.set(true));
    es.addEventListener('conversation', (e) => {
      this.changed.next((JSON.parse((e as MessageEvent).data) as { id: string }).id);
      // Più eventi ravvicinati: un solo aggiornamento dei contatori.
      clearTimeout(this.refreshQueued);
      this.refreshQueued = setTimeout(() => this.refresh(), 400);
    });
    es.addEventListener('error', () => {
      this.live.set(false);
      if (es.readyState !== EventSource.CLOSED) return;
      this.source = null;
      this.retry = setTimeout(() => this.connect(), 30_000);
    });
  }
}
