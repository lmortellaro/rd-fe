import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import type { FakeCallState, TelephonyMenuItem } from '../../core/api/models';
import { TelephonyApi } from '../../core/api/telephony.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/** Simulatore del centralino (solo con TELEPHONY_FAKE): fa chiamare un cliente finto per provare tutto senza Twilio. */
@Component({
  selector: 'app-telephony-simulator',
  imports: [FormsModule, Button, InputText, Select, Tag],
  template: `
    <div class="head">
      <h3>Simulatore</h3>
      <p-tag severity="warn" value="Centralino simulato" icon="pi pi-wrench" />
    </div>
    <p class="muted hint">Il server è in modalità simulata (TELEPHONY_FAKE): nessuna chiamata reale. Fai “chiamare” un numero e rispondi dalla barra in alto.</p>
    <div class="row">
      <span class="field">
        <label for="sim-from">Chi chiama</label>
        <input pInputText id="sim-from" [(ngModel)]="from" class="mono" />
      </span>
      <span class="field">
        <label for="sim-digit">Tasto premuto</label>
        <p-select inputId="sim-digit" [options]="digits()" [(ngModel)]="digit" optionLabel="label" optionValue="value" [style]="{ width: '16rem' }" />
      </span>
      <p-button label="Simula chiamata" icon="pi pi-phone" [loading]="busy()" (onClick)="call()" />
    </div>
    @if (said()) {
      <p class="said"><i class="pi pi-volume-up"></i> {{ said() }}</p>
    }
    @if (calls().length) {
      <table class="calls">
        <tbody>
          @for (c of calls(); track c.callId) {
            <tr>
              <td class="mono">{{ c.from }}</td>
              <td>{{ c.direction === 'INBOUND' ? 'In arrivo' : 'In uscita' }}</td>
              <td>
                @if (c.state === 'ringing') {
                  <p-tag severity="warn" [value]="c.ringing ? 'Squilla a ' + c.ringing + (c.ringing === 1 ? ' operatore' : ' operatori') : 'Squilla'" />
                } @else {
                  <p-tag severity="success" value="In conversazione" />
                }
              </td>
              <td class="end">
                @if (c.direction === 'INBOUND') {
                  <p-button label="Il cliente riaggancia" icon="pi pi-phone" severity="danger" [text]="true" size="small" (onClick)="callerHangup(c)" />
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.75rem; }
    .head { display: flex; align-items: center; gap: 0.75rem; }
    h3 { font-size: 1rem; margin: 0; }
    .hint { font-size: 0.85rem; margin: 0; }
    .row { display: flex; align-items: flex-end; gap: 0.75rem; flex-wrap: wrap; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    .field label { font-weight: 500; font-size: 0.9rem; }
    .said { margin: 0; padding: 0.6rem 0.8rem; background: var(--p-surface-50); border: 1px solid var(--p-content-border-color); border-radius: 6px; font-size: 0.9rem; }
    .said i { color: var(--p-primary-color); margin-right: 0.35rem; }
    .calls { border-collapse: collapse; }
    .calls td { padding: 0.35rem 1rem 0.35rem 0; border-bottom: 1px solid var(--p-content-border-color); }
    .end { text-align: right; }
  `,
})
export class TelephonySimulator {
  private readonly api = inject(TelephonyApi);
  private readonly messages = inject(MessageService);
  readonly menu = input<TelephonyMenuItem[]>([]);
  protected readonly calls = signal<FakeCallState[]>([]);
  protected readonly said = signal('');
  protected readonly busy = signal(false);
  protected from = '+39 333 123 4567';
  protected digit = '1';

  protected digits() {
    return [
      ...this.menu().map((m) => ({ value: m.digit, label: `${m.digit} · ${DEPARTMENT_LABELS[m.department]}` })),
      { value: '', label: 'Nessuno (non sceglie)' },
    ];
  }

  constructor() {
    const poll = setInterval(() => this.refresh(), 1500);
    inject(DestroyRef).onDestroy(() => clearInterval(poll));
    this.refresh();
  }

  private refresh() {
    this.api.fakeCalls().subscribe({ next: (c) => this.calls.set(c), error: () => undefined });
  }

  protected call() {
    this.busy.set(true);
    this.api.fakeIncoming(this.from.replace(/\s/g, ''), this.digit || undefined).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.said.set(r.said);
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }

  protected callerHangup(c: FakeCallState) {
    this.api.fakeCallerHangup(c.callId).subscribe(() => this.refresh());
  }
}
