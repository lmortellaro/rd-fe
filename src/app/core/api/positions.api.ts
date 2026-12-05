import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type {
  ClosureOutcome,
  GuaranteeItem,
  GuaranteeType,
  Money,
  Page,
  PageQuery,
  PositionDetail,
  PositionListItem,
  PositionStatus,
  ProductType,
  SearchResult,
  TimelineItem,
} from './models';

export interface PositionsQuery extends PageQuery {
  clientId?: string;
  contractId?: string;
  lenderId?: string;
  status?: PositionStatus;
  open?: boolean;
}

export interface PositionPayload {
  lenderId: string;
  positionNumber: string;
  initialAmount: Money;
  productType?: ProductType;
  residualDebt?: Money | null;
  currentInstallment?: Money | null;
  remainingInstallments?: number | null;
  notes?: string | null;
}

@Injectable({ providedIn: 'root' })
export class PositionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/positions';

  list(query: PositionsQuery) {
    return this.http.get<Page<PositionListItem>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<PositionDetail>(`${this.base}/${id}`);
  }
  create(contractId: string, body: PositionPayload & { amendmentId?: string | null }) {
    return this.http.post<PositionDetail>(`/api/v1/contracts/${contractId}/positions`, body);
  }
  update(id: string, body: Partial<PositionPayload> & { assignedUserId?: string | null }) {
    return this.http.patch<PositionDetail>(`${this.base}/${id}`, body);
  }
  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
  close(id: string, body: { outcome: ClosureOutcome; finalAmount?: Money | null; notes?: string | null }) {
    return this.http.post<PositionDetail>(`${this.base}/${id}/close`, body);
  }
  reopen(id: string, notes: string) {
    return this.http.post<PositionDetail>(`${this.base}/${id}/reopen`, { notes });
  }
  addGuarantor(id: string, body: { guarantorClientId: string; guaranteeType: GuaranteeType; notes?: string | null }) {
    return this.http.post<PositionDetail>(`${this.base}/${id}/guarantors`, body);
  }
  removeGuarantor(id: string, guaranteeId: string) {
    return this.http.delete<PositionDetail>(`${this.base}/${id}/guarantors/${guaranteeId}`);
  }
  assignAgency(id: string, body: { agencyId: string; fromDate: string; externalReference?: string | null; notes?: string | null }) {
    return this.http.post<PositionDetail>(`${this.base}/${id}/collection-agency`, body);
  }
  endAgency(id: string, toDate: string) {
    return this.http.post<PositionDetail>(`${this.base}/${id}/collection-agency/end`, { toDate });
  }
  guaranteesOf(clientId: string) {
    return this.http.get<GuaranteeItem[]>(`/api/v1/clients/${clientId}/guarantees`);
  }
}

@Injectable({ providedIn: 'root' })
export class TimelineApi {
  private readonly http = inject(HttpClient);

  forClient(clientId: string, query: { page?: number; pageSize?: number; contractId?: string; positionId?: string } = {}) {
    return this.http.get<Page<TimelineItem>>(`/api/v1/clients/${clientId}/timeline`, { params: toParams(query) });
  }
}

@Injectable({ providedIn: 'root' })
export class SearchApi {
  private readonly http = inject(HttpClient);

  search(q: string) {
    return this.http.get<SearchResult>('/api/v1/search', { params: toParams({ q }) });
  }
}
