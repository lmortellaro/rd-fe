import { Injectable, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AgendaCountersService } from '../api/agenda-counters.service';
import type { NotificationItem } from '../api/models';
import { NOTIFICATIONS_STREAM_URL, NotificationsApi } from '../api/notifications.api';
import { PecSummaryService } from '../api/pec-summary.service';
import { PositionCountersService } from '../api/position-counters.service';

/** Notifiche mostrate nel pannello della campanella. */
const LATEST = 20;

/**
 * Notifiche in-app: contatore delle non lette e ultime notifiche, aggiornati in tempo reale da uno
 * stream SSE (`EventSource`). A ogni notifica mostra un avviso e aggiorna i badge del menu che
 * riguarda. Se lo stream cade il browser si ricollega da solo; se viene chiuso (es. sessione
 * scaduta) si riprova dopo 30 secondi.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly api = inject(NotificationsApi);
  private readonly messages = inject(MessageService);
  private readonly agenda = inject(AgendaCountersService);
  private readonly pec = inject(PecSummaryService);
  private readonly positions = inject(PositionCountersService);
  private source: EventSource | null = null;
  private retry?: ReturnType<typeof setTimeout>;

  readonly unread = signal(0);
  readonly latest = signal<NotificationItem[]>([]);
  readonly loading = signal(false);
  /** Stream collegato (per mostrare se gli aggiornamenti arrivano in diretta). */
  readonly live = signal(false);

  start() {
    if (this.source || typeof EventSource === 'undefined') return;
    const es = new EventSource(NOTIFICATIONS_STREAM_URL, { withCredentials: true });
    this.source = es;
    es.addEventListener('open', () => this.live.set(true));
    es.addEventListener('unread', (e) => this.unread.set((JSON.parse((e as MessageEvent).data) as { unread: number }).unread));
    es.addEventListener('notification', (e) => this.received(JSON.parse((e as MessageEvent).data) as NotificationItem));
    es.addEventListener('error', () => {
      this.live.set(false);
      if (es.readyState !== EventSource.CLOSED) return;
      this.source = null;
      this.retry = setTimeout(() => this.start(), 30_000);
    });
  }

  stop() {
    clearTimeout(this.retry);
    this.source?.close();
    this.source = null;
    this.live.set(false);
    this.unread.set(0);
    this.latest.set([]);
  }

  load() {
    this.loading.set(true);
    this.api.list({ pageSize: LATEST }).subscribe({
      next: (p) => {
        this.loading.set(false);
        this.latest.set(p.items);
        this.api.unreadCount().subscribe((r) => this.unread.set(r.unread));
      },
      error: () => this.loading.set(false),
    });
  }

  markRead(n: NotificationItem) {
    if (n.readAt) return;
    const now = new Date().toISOString();
    this.latest.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: now } : x)));
    this.api.read(n.id).subscribe((r) => this.unread.set(r.unread));
  }

  markAllRead() {
    const now = new Date().toISOString();
    this.latest.update((list) => list.map((x) => (x.readAt ? x : { ...x, readAt: now })));
    this.api.readAll().subscribe((r) => this.unread.set(r.unread));
  }

  private received(n: NotificationItem) {
    this.unread.update((u) => u + 1);
    this.latest.update((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, LATEST));
    this.messages.add({ severity: 'info', summary: n.title, detail: n.body ?? undefined, life: 6000 });
    if (n.type.startsWith('agenda.')) this.agenda.refresh();
    if (n.type === 'pec.received') this.pec.refresh();
    if (n.type === 'position.accelerated') this.positions.refresh();
  }
}
