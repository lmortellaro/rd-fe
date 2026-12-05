import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { LegalCaseDetail, LegalCaseListItem, LegalCaseStatus, LegalWorkItem, LegalWorkStatus, LegalWorkType, Page, PageQuery } from './models';

export interface LegalCasesQuery extends PageQuery {
  status?: LegalCaseStatus;
  open?: boolean;
  clientId?: string;
  assignedUserId?: string;
  mine?: boolean;
}

export interface LegalWorksQuery extends PageQuery {
  legalCaseId?: string;
  assigneeUserId?: string;
  mine?: boolean;
  status?: LegalWorkStatus;
  open?: boolean;
  /** Scadenza entro (inclusa). */
  dueTo?: string;
}

export interface LegalWorkInput {
  typeId: string;
  title?: string;
  description?: string | null;
  positionId?: string | null;
  dueDate?: string | null;
  assigneeUserId?: string | null;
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

  // ── Lavorazioni legali ──
  works(query: LegalWorksQuery) {
    return this.http.get<Page<LegalWorkItem>>('/api/v1/legal-works', { params: toParams(query) });
  }
  createWork(legalCaseId: string, body: LegalWorkInput) {
    return this.http.post<LegalWorkItem>(`${this.base}/${legalCaseId}/works`, body);
  }
  updateWork(id: string, body: Partial<LegalWorkInput> & { status?: 'DA_FARE' | 'IN_CORSO' }) {
    return this.http.patch<LegalWorkItem>(`/api/v1/legal-works/${id}`, body);
  }
  completeWork(id: string, outcome: string) {
    return this.http.post<LegalWorkItem>(`/api/v1/legal-works/${id}/complete`, { outcome });
  }
  cancelWork(id: string, reason: string) {
    return this.http.post<LegalWorkItem>(`/api/v1/legal-works/${id}/cancel`, { reason });
  }
  reopenWork(id: string) {
    return this.http.post<LegalWorkItem>(`/api/v1/legal-works/${id}/reopen`, {});
  }
  workTypes(all = false) {
    return this.http.get<LegalWorkType[]>('/api/v1/legal-work-types', { params: all ? { all: 'true' } : {} });
  }
  createWorkType(body: { code: string; name: string; defaultDueDays: number | null; sortOrder: number }) {
    return this.http.post<LegalWorkType>('/api/v1/legal-work-types', body);
  }
  updateWorkType(id: string, body: Partial<Omit<LegalWorkType, 'id' | 'code'>>) {
    return this.http.patch<LegalWorkType>(`/api/v1/legal-work-types/${id}`, body);
  }
}
