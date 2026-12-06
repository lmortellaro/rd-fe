import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { EncryptionStatus } from './models';

@Injectable({ providedIn: 'root' })
export class EncryptionApi {
  private readonly http = inject(HttpClient);

  status() {
    return this.http.get<EncryptionStatus>('/api/v1/settings/encryption');
  }
  rotate() {
    return this.http.post<EncryptionStatus>('/api/v1/settings/encryption/rotate', {});
  }
}
