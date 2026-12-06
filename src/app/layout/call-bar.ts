import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { DEPARTMENT_LABELS } from '../core/api/labels';
import { clock } from '../core/api/work-timer.service';
import { SoftphoneService } from '../core/telephony/softphone.service';

/**
 * Telefono nella barra in alto (D37): stato del collegamento, squillo con Rispondi/Rifiuta e chiamata in
 * corso con il cliente (un clic apre la scheda), durata, muto e riaggancia. Vive nella shell: la
 * chiamata resta mentre si naviga.
 */
@Component({
  selector: 'app-call-bar',
  imports: [RouterLink, Button, Tooltip],
  template: `
    @if (phone.incoming(); as c) {
      <div class="call ringing" role="alert">
        <i class="pi pi-phone shake"></i>
        <span class="who">
          <small>Chiamata in arrivo{{ c.department ? ' · ' + dept(c.department) : '' }}</small>
          @if (c.client) {
            <a [routerLink]="['/clienti', c.client.id]">{{ c.client.name }} <span class="code">{{ c.client.code }}</span></a>
          } @else {
            <strong class="mono">{{ c.number }}</strong>
          }
        </span>
        <p-button label="Rispondi" icon="pi pi-phone" severity="success" size="small" (onClick)="phone.accept()" />
        <p-button icon="pi pi-times" severity="secondary" size="small" [text]="true" (onClick)="phone.reject()" pTooltip="Rifiuta (squilla agli altri)" tooltipPosition="bottom" ariaLabel="Rifiuta" />
      </div>
    } @else if (phone.active(); as c) {
      <div class="call live" role="status">
        <i class="pi pi-phone" [class.pulse]="!c.connectedAt"></i>
        <strong class="clock">{{ c.connectedAt ? elapsed() : (c.direction === 'OUTBOUND' ? 'Squilla…' : 'Collego…') }}</strong>
        <span class="who">
          <small>{{ c.direction === 'OUTBOUND' ? 'Chiamata in uscita' : 'In chiamata' }}{{ c.client ? ' · ' + c.number : '' }}</small>
          @if (c.client) {
            <a [routerLink]="['/clienti', c.client.id]" title="Apri la scheda del cliente">{{ c.client.name }} <span class="code">{{ c.client.code }}</span></a>
          } @else {
            <strong class="mono">{{ c.number }}</strong>
          }
        </span>
        <p-button [icon]="c.muted ? 'pi pi-microphone-slash' : 'pi pi-microphone'" severity="secondary" size="small" [text]="true" [disabled]="!c.connectedAt"
          (onClick)="phone.toggleMute()" [pTooltip]="c.muted ? 'Riattiva il microfono' : 'Microfono muto'" tooltipPosition="bottom" ariaLabel="Muto" />
        <p-button label="Chiudi" icon="pi pi-phone" severity="danger" size="small" class="hang" (onClick)="phone.hangup()" />
      </div>
    } @else if (phone.state() === 'ready') {
      <button type="button" class="idle" [class.away]="!phone.available()" (click)="phone.setAvailable(!phone.available())"
        [pTooltip]="phone.available() ? 'Telefono collegato: ricevi le chiamate. Clic per non riceverle.' : 'Non ricevi chiamate. Clic per tornare disponibile.'" tooltipPosition="bottom">
        <i class="pi pi-phone"></i><span class="dot"></span>
        <span class="label">{{ phone.available() ? 'Disponibile' : 'Non disponibile' }}</span>
      </button>
    } @else if (phone.state() === 'error') {
      <button type="button" class="idle error" (click)="phone.start()" [pTooltip]="'Telefono non collegato: ' + (phone.error() ?? '') + '. Clic per riprovare.'" tooltipPosition="bottom">
        <i class="pi pi-phone"></i><span class="dot"></span>
      </button>
    }
  `,
  styles: `
    :host { display: contents; }
    .call { display: flex; align-items: center; gap: 0.6rem; padding: 0.25rem 0.35rem 0.25rem 0.8rem; border-radius: 999px; border: 1px solid; max-width: 34rem; }
    .call.ringing { border-color: var(--p-green-300); background: var(--p-green-50); animation: glow 1.4s ease-in-out infinite; }
    .call.live { border-color: var(--p-green-200); background: var(--p-green-50); }
    .call > i { color: var(--p-green-700); }
    @keyframes glow { 50% { box-shadow: 0 0 0 4px color-mix(in srgb, var(--p-green-300) 45%, transparent); } }
    .shake { animation: shake 0.9s ease-in-out infinite; }
    @keyframes shake { 0%, 50%, 100% { transform: rotate(0); } 10%, 30% { transform: rotate(-14deg); } 20%, 40% { transform: rotate(14deg); } }
    .pulse { animation: pulse 1.2s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: 0.35; } }
    .clock { font-variant-numeric: tabular-nums; min-width: 3.2rem; }
    .who { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
    .who small { color: var(--p-text-muted-color); white-space: nowrap; }
    .who a, .who strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
    .who a { color: var(--p-primary-color); text-decoration: none; }
    .who a:hover { text-decoration: underline; }
    .code { font-weight: 400; color: var(--p-text-muted-color); font-size: 0.85em; }
    .idle { display: flex; align-items: center; gap: 0.35rem; border: 1px solid var(--p-content-border-color); background: transparent; border-radius: 999px; padding: 0.3rem 0.7rem; cursor: pointer; color: var(--p-text-color); font: inherit; font-size: 0.85rem; position: relative; }
    .idle:hover { background: var(--p-surface-100); }
    .idle .dot { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--p-green-500); }
    .idle.away .dot { background: var(--p-surface-400); }
    .idle.error .dot { background: var(--p-red-500); }
    .label { white-space: nowrap; }
  `,
})
export class CallBar {
  protected readonly phone = inject(SoftphoneService);
  private readonly now = signal(Date.now());
  protected readonly elapsed = computed(() => {
    const a = this.phone.active();
    return a?.connectedAt ? clock(Math.max(0, Math.floor((this.now() - a.connectedAt) / 1000))) : '';
  });
  protected readonly dept = (d: keyof typeof DEPARTMENT_LABELS) => DEPARTMENT_LABELS[d];

  constructor() {
    let tick: ReturnType<typeof setInterval> | undefined;
    effect((onCleanup) => {
      if (!this.phone.active()?.connectedAt) return;
      tick = setInterval(() => this.now.set(Date.now()), 1000);
      onCleanup(() => clearInterval(tick));
    });
  }
}
