import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { Page, PageQuery, PecAutomation, PecAutomationPayload, PecAutomationRun, PecAutomationRunStatus, PlannedPec } from './models';

@Injectable({ providedIn: 'root' })
export class PecAutomationsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/pec-automations';

  list() {
    return this.http.get<PecAutomation[]>(this.base);
  }
  create(body: PecAutomationPayload) {
    return this.http.post<PecAutomation>(this.base, body);
  }
  update(id: string, body: Partial<PecAutomationPayload>) {
    return this.http.patch<PecAutomation>(`${this.base}/${id}`, body);
  }
  /** Destinatari e testi compilati per un contratto, senza inviare. */
  preview(id: string, contractId: string) {
    return this.http.post<PlannedPec[]>(`${this.base}/${id}/preview`, { contractId });
  }
  run(id: string, contractId: string) {
    return this.http.post<PlannedPec[]>(`${this.base}/${id}/run`, { contractId });
  }
  runs(query: PageQuery & { automationId?: string; contractId?: string; status?: PecAutomationRunStatus }) {
    return this.http.get<Page<PecAutomationRun>>(`${this.base}/runs`, { params: toParams(query) });
  }
}
