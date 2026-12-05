import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Button } from 'primeng/button';
import { OverlayBadge } from 'primeng/overlaybadge';
import { Popover } from 'primeng/popover';
import type { NotificationItem } from '../core/api/models';
import { NotificationsService } from '../core/notifications/notifications.service';

const ICONS: Record<string, string> = {
  'position.accelerated': 'pi pi-exclamation-triangle',
  'pec.received': 'pi pi-envelope',
  'documents.uploaded': 'pi pi-upload',
  'contract.signed': 'pi pi-pen-to-square',
  'contract.withdrawn': 'pi pi-undo',
  'contract.suspended': 'pi pi-pause-circle',
  'contract.resumed': 'pi pi-play-circle',
  'agenda.assigned': 'pi pi-calendar-plus',
  'agenda.auto': 'pi pi-bolt',
  'contract.closable': 'pi pi-flag',
  'contract.closed': 'pi pi-check-circle',
};

/** Tempo trascorso in parole: "adesso", "5 min fa", "3 h fa", "ieri", poi la data. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'adesso';
  if (s < 3600) return `${Math.floor(s / 60)} min fa`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h fa`;
  if (s < 172_800) return 'ieri';
  return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

/** Campanella nella barra in alto: contatore delle non lette e pannello con le ultime notifiche. */
@Component({
  selector: 'app-notification-bell',
  imports: [Button, OverlayBadge, Popover],
  template: `
    @if (svc.unread()) {
      <p-overlaybadge [value]="svc.unread() > 99 ? '99+' : svc.unread()" severity="danger">
        <p-button icon="pi pi-bell" [text]="true" [rounded]="true" severity="secondary" (onClick)="toggle($event, op)" ariaLabel="Notifiche" />
      </p-overlaybadge>
    } @else {
      <p-button icon="pi pi-bell" [text]="true" [rounded]="true" severity="secondary" (onClick)="toggle($event, op)" ariaLabel="Notifiche" />
    }
    <p-popover #op appendTo="body">
      <div class="panel-n">
        <div class="head">
          <h3 class="rd-display">Notifiche</h3>
          @if (svc.unread()) {
            <p-button label="Segna tutte come lette" size="small" [text]="true" (onClick)="svc.markAllRead()" />
          }
        </div>
        <div class="list">
          @for (n of svc.latest(); track n.id) {
            <button type="button" class="item" [class.unread]="!n.readAt" (click)="open(n, op)">
              <i [class]="icon(n)"></i>
              <span class="text">
                <strong>{{ n.title }}</strong>
                @if (n.body) {
                  <small class="body">{{ n.body }}</small>
                }
                <small class="when">{{ ago(n.createdAt) }}</small>
              </span>
              @if (!n.readAt) {
                <span class="dot" aria-label="Non letta"></span>
              }
            </button>
          } @empty {
            <p class="empty">{{ svc.loading() ? 'Caricamento…' : 'Nessuna notifica.' }}</p>
          }
        </div>
      </div>
    </p-popover>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; }
    .panel-n { width: 24rem; max-width: calc(100vw - 2rem); margin: -0.25rem; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0 0.25rem 0.5rem; border-bottom: 1px solid var(--p-content-border-color); }
    .head h3 { margin: 0; font-size: 1.05rem; }
    .head p-button { white-space: nowrap; }
    .list { max-height: 26rem; overflow-y: auto; }
    .item {
      all: unset; box-sizing: border-box; width: 100%; cursor: pointer; display: flex; gap: 0.75rem; align-items: flex-start;
      padding: 0.65rem 0.5rem; border-bottom: 1px solid var(--p-content-border-color);
    }
    .item:hover { background: var(--p-content-hover-background); }
    .item > i { margin-top: 0.15rem; color: var(--p-text-muted-color); width: 1.1rem; text-align: center; }
    .item.unread > i { color: var(--p-primary-color); }
    .text { display: flex; flex-direction: column; gap: 0.15rem; flex: 1; min-width: 0; }
    .text strong { font-weight: 500; font-size: 0.9rem; line-height: 1.3; }
    .item.unread .text strong { font-weight: 700; }
    .body { color: var(--p-text-color); font-size: 0.8rem; line-height: 1.3; }
    .when { color: var(--p-text-muted-color); font-size: 0.75rem; }
    .dot { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--p-primary-color); margin-top: 0.4rem; flex: none; }
    .empty { color: var(--p-text-muted-color); text-align: center; padding: 1.5rem 0; margin: 0; }
  `,
})
export class NotificationBell {
  protected readonly svc = inject(NotificationsService);
  private readonly router = inject(Router);

  protected toggle(event: Event, op: Popover) {
    this.svc.load();
    op.toggle(event);
  }

  protected open(n: NotificationItem, op: Popover) {
    this.svc.markRead(n);
    op.hide();
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  protected icon(n: NotificationItem) {
    return ICONS[n.type] ?? 'pi pi-info-circle';
  }

  protected ago(iso: string) {
    return timeAgo(iso);
  }
}
