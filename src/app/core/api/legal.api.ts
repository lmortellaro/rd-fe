import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { LegalCaseDetail, LegalCaseListItem, LegalCaseStatus, Page, PageQuery } from './models';

export interface LegalCasesQuery extends PageQuery {
  status?: LegalCaseStatus;
  open?: boolean;
  clientId?: string;
  assignedUserId?: string;
  mine?: boolean;
}

@Injectable({ providedIn: 'root' })
export class LegalApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/legal-cases';

  list(query: LegalCasesQuery) {
    return this.http.get<Page<LegalCaseListItem>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<LegalCaseDetail>(`${this.base}/${id}`);
  }
  /** Presa in carico in una nuova pratica. */
  create(body: { positionIds: string[]; title?: string; assignedUserId?: string | null; notes?: string | null }) {
    return this.http.post<LegalCaseDetail>(this.base, body);
  }
  update(id: string, body: { title?: string; assignedUserId?: string | null; notes?: string | null; status?: 'APERTA' | 'IN_CORSO' }) {
    return this.http.patch<LegalCaseDetail>(`${this.base}/${id}`, body);
  }
  addPositions(id: string, positionIds: string[]) {
    return this.http.post<LegalCaseDetail>(`${this.base}/${id}/positions`, { positionIds });
  }
  removePosition(id: string, positionId: string, reason: string) {
    return this.http.post<LegalCaseDetail>(`${this.base}/${id}/positions/${positionId}/remove`, { reason });
  }
  close(id: string, notes: string | null) {
    return this.http.post<LegalCaseDetail>(`${this.base}/${id}/close`, { notes });
  }
  reopen(id: string) {
    return this.http.post<LegalCaseDetail>(`${this.base}/${id}/reopen`, {});
  }
}
