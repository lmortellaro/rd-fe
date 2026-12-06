import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Avatar } from 'primeng/avatar';
import { Badge } from 'primeng/badge';
import { Button } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { Tooltip } from 'primeng/tooltip';
import type { MenuItem } from 'primeng/api';
import { DEPARTMENT_LABELS } from '../core/api/labels';
import { AuthService } from '../core/auth/auth.service';
import { PositionCountersService } from '../core/api/position-counters.service';
import { PecSummaryService } from '../core/api/pec-summary.service';
import { AgendaCountersService } from '../core/api/agenda-counters.service';
import { GlobalSearch } from './global-search';
import { WorkTimer } from './work-timer';
import { NotificationBell } from './notification-bell';
import { NotificationsService } from '../core/notifications/notifications.service';
import { NAV } from './nav';
import { BRAND } from '../core/theme/brand';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Avatar, Badge, Button, Menu, Tooltip, GlobalSearch, WorkTimer, NotificationBell],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly brand = BRAND;
  protected readonly collapsed = signal(false);
  private readonly pec = inject(PecSummaryService);
  /** PEC da guardare: da smistare + non lette. */
  protected readonly pecCount = computed(() => {
    const s = this.pec.summary();
    return s ? s.toClassify + s.unread : 0;
  });

  private readonly positionCounters = inject(PositionCountersService);
  /** Posizioni decadute da prendere in carico (solo per il reparto legale). */
  protected readonly toLegal = this.positionCounters.toLegal;

  private readonly agendaCounters = inject(AgendaCountersService);
  /** Attività di oggi e scadute (rosso se ce ne sono di scadute). */
  protected readonly agenda = this.agendaCounters.counters;
  protected readonly agendaTotal = this.agendaCounters.total;

  constructor() {
    this.pec.start();
    this.positionCounters.start();
    this.agendaCounters.start();
    const notifications = inject(NotificationsService);
    notifications.start();
    inject(DestroyRef).onDestroy(() => notifications.stop());
  }

  protected readonly nav = computed(() => {
    this.auth.user(); // ricalcola al cambio utente
    return NAV.map((s) => ({
      ...s,
      items: s.items.filter((i) => !i.permission || this.auth.can(i.permission)),
    })).filter((s) => s.items.length > 0);
  });

  protected readonly initials = computed(() => {
    const u = this.auth.user();
    return u ? `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase() : '';
  });

  protected readonly department = computed(() => {
    const u = this.auth.user();
    return u ? DEPARTMENT_LABELS[u.department] : '';
  });

  protected readonly userMenu: MenuItem[] = [
    { label: 'Sicurezza dell’accesso', icon: 'pi pi-shield', routerLink: '/sicurezza' },
    { separator: true },
    { label: 'Esci', icon: 'pi pi-sign-out', command: () => void this.auth.signOut() },
  ];
}
