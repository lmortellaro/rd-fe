import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { RetentionCandidate, RetentionCheck, RetentionCleanup } from './models';

@Injectable({ providedIn: 'root' })
export class RetentionApi {
  private readonly http = inject(HttpClient);

  candidates() {
    return this.http.get<RetentionCandidate[]>('/api/v1/retention/candidates');
  }
  check(clientId: string) {
    return this.http.get<RetentionCheck>(`/api/v1/retention/clients/${clientId}`);
  }
  anonymize(clientId: string, body: { confirmCode: string; reason?: string }) {
    return this.http.post<{ documents: number; pecFiles: number }>(`/api/v1/retention/clients/${clientId}/anonymize`, body);
  }
  cleanup() {
    return this.http.post<RetentionCleanup>('/api/v1/retention/cleanup', {});
  }
}
