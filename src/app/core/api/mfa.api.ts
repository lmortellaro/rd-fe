import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { MfaStatus } from './models';

/** Fase 11a (D34): accesso a due fattori dell'utente collegato. */
@Injectable({ providedIn: 'root' })
export class MfaApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/auth/mfa';

  status() {
    return this.http.get<MfaStatus>(this.base);
  }
  enroll() {
    return this.http.post<{ secret: string; uri: string }>(`${this.base}/enroll`, {});
  }
  confirm(code: string) {
    return this.http.post<{ recoveryCodes: string[] }>(`${this.base}/confirm`, { code });
  }
  regenerateRecoveryCodes() {
    return this.http.post<{ recoveryCodes: string[] }>(`${this.base}/recovery-codes`, {});
  }
  disable() {
    return this.http.delete<void>(this.base);
  }
}
