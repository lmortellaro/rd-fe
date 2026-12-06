import { Injectable, computed, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { firstValueFrom } from 'rxjs';
import type { Department, TelephonyStatus } from '../api/models';
import { TelephonyApi } from '../api/telephony.api';
import { AuthService } from '../auth/auth.service';
import { apiErrorMessage } from '../http/api.interceptor';
import { createFakeDriver, createTwilioDriver, type DriverHandlers, type SoftphoneDriver } from './softphone-driver';

export interface PhoneCallView {
  key: string;
  callId: string | null;
  direction: 'INBOUND' | 'OUTBOUND';
  number: string;
  client: { id: string; name: string; code: string } | null;
  department: Department | null;
  /** Inizio della conversazione (null mentre squilla). */
  connectedAt: number | null;
  muted: boolean;
}

/** Chiamata appena finita, da registrare come lavorazione. */
export interface CallWrapUp {
  callId: string | null;
  direction: 'INBOUND' | 'OUTBOUND';
  number: string;
  client: { id: string; name: string; code: string } | null;
  startedAt: Date;
  seconds: number;
}

const HEARTBEAT_MS = 60_000;

/**
 * Telefono dell'operatore (D37): resta collegato per tutta la sessione, così la chiamata continua mentre
 * si naviga. Segnala la presenza ogni minuto (il centralino fa squillare solo chi è collegato e
 * disponibile), gestisce squillo, risposta, chiamate in uscita e, a fine conversazione, propone la
 * lavorazione. Il driver è il Voice SDK di Twilio o, in sviluppo, il centralino simulato.
 */
@Injectable({ providedIn: 'root' })
export class SoftphoneService {
  private readonly api = inject(TelephonyApi);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);
  private driver: SoftphoneDriver | null = null;
  private heartbeat?: ReturnType<typeof setInterval>;
  private starting = false;

  readonly status = signal<TelephonyStatus | null>(null);
  readonly state = signal<'off' | 'starting' | 'ready' | 'error'>('off');
  readonly error = signal<string | null>(null);
  readonly incoming = signal<PhoneCallView | null>(null);
  readonly active = signal<PhoneCallView | null>(null);
  readonly wrapUp = signal<CallWrapUp | null>(null);
  readonly ready = computed(() => this.state() === 'ready');
  readonly available = computed(() => this.status()?.available ?? true);

  private readonly onUnload = () => {
    // La pagina si chiude: il centralino smette subito di far squillare qui.
    void fetch('/api/v1/telephony/presence', { method: 'DELETE', keepalive: true, credentials: 'include' });
  };

  async start() {
    if (this.driver || this.starting || !this.auth.can('telephony.use')) return;
    this.starting = true;
    this.state.set('starting');
    try {
      const status = await firstValueFrom(this.api.status());
      this.status.set(status);
      if (!status.ready) {
        this.state.set('off');
        return;
      }
      const handlers = this.handlers();
      this.driver =
        status.mode === 'fake'
          ? createFakeDriver(this.api, handlers)
          : await createTwilioDriver((await firstValueFrom(this.api.token())).token, handlers, async () => (await firstValueFrom(this.api.token())).token);
      this.beat();
      this.heartbeat = setInterval(() => this.beat(), HEARTBEAT_MS);
      window.addEventListener('pagehide', this.onUnload);
      this.state.set('ready');
      this.error.set(null);
    } catch (e) {
      this.state.set('error');
      this.error.set(e instanceof Error ? e.message : apiErrorMessage(e));
    } finally {
      this.starting = false;
    }
  }

  /** Prima dell'uscita: smette di ricevere chiamate finché la sessione è ancora valida. */
  async stop() {
    clearInterval(this.heartbeat);
    window.removeEventListener('pagehide', this.onUnload);
    const wasOn = !!this.driver;
    this.driver?.destroy();
    this.driver = null;
    if (wasOn) await firstValueFrom(this.api.offline()).catch(() => undefined);
    this.driver = null;
    this.incoming.set(null);
    this.active.set(null);
    this.state.set('off');
  }

  setAvailable(available: boolean) {
    this.api.presence(available).subscribe(() => this.status.update((s) => (s ? { ...s, available } : s)));
  }

  accept() {
    const call = this.incoming();
    if (!call || !this.driver) return;
    this.incoming.set(null);
    this.active.set({ ...call, connectedAt: null });
    this.driver.accept(call.key);
  }

  reject() {
    const call = this.incoming();
    if (!call) return;
    this.incoming.set(null);
    this.driver?.reject(call.key);
  }

  hangup() {
    const call = this.active();
    if (call) this.driver?.hangup(call.key);
  }

  toggleMute() {
    const call = this.active();
    if (!call) return;
    this.driver?.mute(call.key, !call.muted);
    this.active.set({ ...call, muted: !call.muted });
  }

  /** Chiama un numero (dalla scheda del cliente, se lo si conosce). */
  async dial(number: string, client: PhoneCallView['client'] = null) {
    if (!this.driver) {
      this.messages.add({ severity: 'warn', summary: 'Telefono non collegato', detail: this.error() ?? 'Il centralino non è attivo' });
      return;
    }
    if (this.active() || this.incoming()) {
      this.messages.add({ severity: 'warn', summary: 'Sei già al telefono' });
      return;
    }
    const view: PhoneCallView = { key: '', callId: null, direction: 'OUTBOUND', number, client, department: null, connectedAt: null, muted: false };
    this.active.set(view);
    try {
      const key = await this.driver.call(number, client ? { clientId: client.id } : {});
      this.active.update((a) => (a === view ? { ...a, key, callId: this.status()?.mode === 'fake' ? key : null } : a));
    } catch (e) {
      this.active.set(null);
      this.messages.add({ severity: 'error', summary: 'Chiamata non partita', detail: e instanceof Error ? e.message : apiErrorMessage(e) });
    }
  }

  closeWrapUp() {
    this.wrapUp.set(null);
  }

  private beat() {
    this.api.presence(this.available()).subscribe({ error: () => undefined });
  }

  private handlers(): DriverHandlers {
    return {
      incoming: (key, from, params) => {
        if (this.active() || this.incoming()) {
          this.driver?.reject(key);
          return;
        }
        const callId = params['callId'] || null;
        this.incoming.set({ key, callId, direction: 'INBOUND', number: from, client: null, department: (params['department'] as Department) || null, connectedAt: null, muted: false });
        if (callId) {
          this.api.call(callId).subscribe((s) => {
            this.incoming.update((c) => (c?.key === key ? { ...c, client: s.client } : c));
            // Se si è già risposto prima che arrivasse il riepilogo.
            this.active.update((c) => (c?.key === key && !c.client ? { ...c, client: s.client } : c));
          });
        }
      },
      cancel: (key) => {
        if (this.incoming()?.key === key) this.incoming.set(null);
        const a = this.active();
        if (a?.key === key && !a.connectedAt) this.active.set(null);
      },
      connected: (key, callSid) => {
        this.active.update((a) => (a?.key === key ? { ...a, connectedAt: Date.now() } : a));
        const a = this.active();
        // In uscita il server conosce la chiamata dal CallSid: id e cliente riconosciuto dal numero.
        if (a?.key === key && callSid && (!a.callId || !a.client)) {
          this.api.callBySid(callSid).subscribe({
            next: (s) => this.active.update((c) => (c?.key === key ? { ...c, callId: s.id, client: c.client ?? s.client } : c)),
            error: () => undefined,
          });
        }
      },
      ended: (key) => {
        const a = this.active();
        if (a?.key !== key) {
          if (this.incoming()?.key === key) this.incoming.set(null);
          return;
        }
        this.active.set(null);
        if (a.connectedAt) {
          this.wrapUp.set({
            callId: a.callId,
            direction: a.direction,
            number: a.number,
            client: a.client,
            startedAt: new Date(a.connectedAt),
            seconds: Math.max(1, Math.round((Date.now() - a.connectedAt) / 1000)),
          });
        }
      },
      error: (message) => this.messages.add({ severity: 'error', summary: 'Telefono', detail: message }),
    };
  }
}
