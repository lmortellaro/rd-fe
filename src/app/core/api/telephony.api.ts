import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { CallSummary, CallsQuery, Page, FakeCallState, TelephonyConfig, TelephonyConfigUpdate, TelephonyStatus, VoiceToken } from './models';

export const FAKE_EVENTS_URL = '/api/v1/telephony/fake/events';

@Injectable({ providedIn: 'root' })
export class TelephonyApi {
  private readonly http = inject(HttpClient);

  status() {
    return this.http.get<TelephonyStatus>('/api/v1/telephony/status');
  }
  token() {
    return this.http.post<VoiceToken>('/api/v1/telephony/token', {});
  }
  presence(available: boolean) {
    return this.http.post<void>('/api/v1/telephony/presence', { available });
  }
  offline() {
    return this.http.delete<void>('/api/v1/telephony/presence');
  }
  config() {
    return this.http.get<TelephonyConfig>('/api/v1/telephony/config');
  }
  updateConfig(body: TelephonyConfigUpdate) {
    return this.http.put<TelephonyConfig>('/api/v1/telephony/config', body);
  }

  calls(query: CallsQuery) {
    return this.http.get<Page<CallSummary>>('/api/v1/telephony/calls', { params: toParams(query) });
  }
  call(id: string) {
    return this.http.get<CallSummary>(`/api/v1/telephony/calls/${id}`);
  }
  callBySid(sid: string) {
    return this.http.get<CallSummary>(`/api/v1/telephony/calls/by-sid/${encodeURIComponent(sid)}`);
  }
  linkWorkLog(callId: string, workLogId: string) {
    return this.http.post<CallSummary>(`/api/v1/telephony/calls/${callId}/work-log`, { workLogId });
  }

  // Centralino simulato (solo sviluppo)
  fakeCalls() {
    return this.http.get<FakeCallState[]>('/api/v1/telephony/fake/calls');
  }
  fakeIncoming(from: string, digit?: string) {
    return this.http.post<{ callId: string; callSid: string; said: string }>('/api/v1/telephony/fake/incoming', { from, ...(digit ? { digit } : {}) });
  }
  fakeCallerHangup(callId: string) {
    return this.http.post<void>(`/api/v1/telephony/fake/calls/${callId}/caller-hangup`, {});
  }
  fakeOutgoing(to: string, clientId?: string) {
    return this.http.post<{ callId: string; callSid: string }>('/api/v1/telephony/fake/outgoing', { to, ...(clientId ? { clientId } : {}) });
  }
  fakeAnswer(callId: string) {
    return this.http.post<{ callId: string; callSid: string }>(`/api/v1/telephony/fake/calls/${callId}/answer`, {});
  }
  fakeReject(callId: string) {
    return this.http.post<void>(`/api/v1/telephony/fake/calls/${callId}/reject`, {});
  }
  fakeHangup(callId: string) {
    return this.http.post<void>(`/api/v1/telephony/fake/calls/${callId}/hangup`, {});
  }
}
