import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { TelephonyConfig, TelephonyConfigUpdate, TelephonyStatus, VoiceToken } from './models';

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
}
