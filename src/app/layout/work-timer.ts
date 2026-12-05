import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { WorkTimerService, clock, duration } from '../core/api/work-timer.service';
import { apiErrorMessage } from '../core/http/api.interceptor';

/** Timer della lavorazione in corso, sempre visibile nella barra in alto. */
@Component({
  selector: 'app-work-timer',
  imports: [RouterLink, Button],
  template: `
    @if (timer.running(); as r) {
      <div class="timer" role="status" [attr.aria-label]="'Timer in corso: ' + r.activityType.name">
        <i class="pi pi-stopwatch pulse"></i>
        <strong class="clock">{{ elapsed() }}</strong>
        <a class="what" [routerLink]="link()" [title]="r.activityType.name + ' · ' + where()">
          <span>{{ r.activityType.name }}</span>
          <small class="muted">{{ where() }}</small>
        </a>
        <p-button icon="pi pi-stop-circle" label="Ferma" severity="danger" size="small" [text]="true" [loading]="busy()" (onClick)="stop()" />
      </div>
    }
  `,
  styles: `
    .timer { display: flex; align-items: center; gap: 0.6rem; padding: 0.25rem 0.25rem 0.25rem 0.75rem; border: 1px solid var(--p-orange-200); background: var(--p-orange-50); border-radius: 999px; max-width: 30rem; }
    .pulse { color: var(--p-orange-600); animation: pulse 1.6s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: 0.35; } }
    .clock { font-variant-numeric: tabular-nums; }
    .what { display: flex; flex-direction: column; min-width: 0; color: inherit; text-decoration: none; line-height: 1.15; }
    .what span, .what small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .what:hover span { text-decoration: underline; }
  `,
})
export class WorkTimer {
  protected readonly timer = inject(WorkTimerService);
  private readonly messages = inject(MessageService);
  protected readonly busy = signal(false);
  protected readonly elapsed = computed(() => clock(this.timer.elapsed()));
  protected readonly where = computed(() => {
    const r = this.timer.running();
    if (!r) return '';
    return [r.position ? `Posizione ${r.position.positionNumber}` : r.contract?.number, r.client.name].filter(Boolean).join(' · ');
  });
  protected readonly link = computed(() => {
    const r = this.timer.running();
    if (!r) return '/';
    return r.position ? ['/posizioni', r.position.id] : r.contract ? ['/contratti', r.contract.id] : ['/clienti', r.client.id];
  });

  constructor() {
    this.timer.load();
  }

  protected stop() {
    this.busy.set(true);
    this.timer.stop().subscribe({
      next: (l) => {
        this.busy.set(false);
        this.messages.add({ severity: 'success', summary: 'Timer fermato', detail: `${l.activityType.name}: ${duration(l.minutes)}` });
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Timer non fermato', detail: apiErrorMessage(e) });
      },
    });
  }
}
