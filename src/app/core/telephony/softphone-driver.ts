import { firstValueFrom } from 'rxjs';
import { FAKE_EVENTS_URL, type TelephonyApi } from '../api/telephony.api';

/** Eventi del telefono verso il servizio. `key` identifica la chiamata nel driver. */
export interface DriverHandlers {
  incoming(key: string, from: string, params: Record<string, string>): void;
  /** Squillo finito senza risposta da qui (risposto altrove, chiamante che chiude, rifiutata). */
  cancel(key: string): void;
  /** Conversazione iniziata; `callSid` della chiamata registrata dal server, se il driver lo conosce. */
  connected(key: string, callSid?: string): void;
  ended(key: string): void;
  error(message: string): void;
}

export interface SoftphoneDriver {
  accept(key: string): void;
  reject(key: string): void;
  hangup(key: string): void;
  mute(key: string, on: boolean): void;
  /** Chiamata in uscita: la chiave della chiamata. */
  call(to: string, params: Record<string, string>): Promise<string>;
  destroy(): void;
}

/**
 * Twilio Voice SDK (caricato solo quando serve, è grande). Il token si rinnova prima della scadenza;
 * chiudere la pagina durante una chiamata chiede conferma.
 */
export async function createTwilioDriver(token: string, h: DriverHandlers, refreshToken: () => Promise<string>): Promise<SoftphoneDriver> {
  const { Device } = await import('@twilio/voice-sdk');
  type TwCall = Awaited<ReturnType<InstanceType<typeof Device>['connect']>>;
  const device = new Device(token, { closeProtection: 'Sei al telefono: chiudendo la pagina la chiamata cade.', logLevel: 'error' });
  const calls = new Map<string, TwCall>();
  let seq = 0;
  const track = (call: TwCall, key: string) => {
    calls.set(key, call);
    call.on('accept', () => h.connected(key, call.parameters?.['CallSid']));
    call.on('disconnect', () => {
      calls.delete(key);
      h.ended(key);
    });
    const gone = () => {
      calls.delete(key);
      h.cancel(key);
    };
    call.on('cancel', gone);
    call.on('reject', gone);
    call.on('error', (e: { message?: string }) => h.error(e.message ?? 'Errore della chiamata'));
  };
  device.on('incoming', (call: TwCall) => {
    const key = `in-${++seq}`;
    track(call, key);
    h.incoming(key, call.parameters?.['From'] ?? '', Object.fromEntries(call.customParameters ?? new Map()));
  });
  device.on('tokenWillExpire', () => void refreshToken().then((t) => device.updateToken(t)));
  device.on('error', (e: { message?: string }) => h.error(e.message ?? 'Errore del telefono'));
  await device.register();
  return {
    accept: (key) => calls.get(key)?.accept(),
    reject: (key) => calls.get(key)?.reject(),
    hangup: (key) => calls.get(key)?.disconnect(),
    mute: (key, on) => calls.get(key)?.mute(on),
    call: async (to, params) => {
      const call = await device.connect({ params: { To: to, ...params } });
      const key = `out-${++seq}`;
      track(call, key);
      return key;
    },
    destroy: () => device.destroy(),
  };
}

/** Centralino simulato (sviluppo): squilli dal server via SSE, azioni via HTTP. La chiave è l'id della chiamata. */
export function createFakeDriver(api: TelephonyApi, h: DriverHandlers): SoftphoneDriver {
  const es = new EventSource(FAKE_EVENTS_URL, { withCredentials: true });
  type E = { callId: string; callSid: string; params?: Record<string, string>; from?: string };
  const on = (type: string, fn: (e: E) => void) => es.addEventListener(type, (m) => fn(JSON.parse((m as MessageEvent).data) as E));
  on('incoming', (e) => h.incoming(e.callId, e.from ?? '', { ...e.params, callId: e.callId }));
  on('cancel', (e) => h.cancel(e.callId));
  on('connected', (e) => h.connected(e.callId, e.callSid));
  on('ended', (e) => h.ended(e.callId));
  const fail = (key: string) => ({
    error: () => {
      h.cancel(key);
      h.error('La chiamata non è più disponibile');
    },
  });
  return {
    accept: (key) => api.fakeAnswer(key).subscribe(fail(key)),
    reject: (key) => api.fakeReject(key).subscribe(),
    hangup: (key) => api.fakeHangup(key).subscribe(),
    mute: () => undefined,
    call: async (to, params) => (await firstValueFrom(api.fakeOutgoing(to, params['clientId']))).callId,
    destroy: () => es.close(),
  };
}
