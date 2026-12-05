import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { toParams } from './http-params';
import type {
  PositionCounters,
  ClosureOutcome,
  GuaranteeItem,
  GuaranteeType,
  Money,
  Page,
  PageQuery,
  PositionDetail,
  PositionListItem,
  PositionStatus,
  PositionsSummary,
  ProductType,
  SearchResult,
  TimelineItem,
} from './models';

export interface PositionsQuery extends PageQuery {
  clientId?: string;
  contractId?: string;
  lenderId?: string;
  /** Società di recupero che ha in carico la posizione oggi. */
  agencyId?: string;
  status?: PositionStatus;
  productType?: ProductType;
  open?: boolean;
  /** Coda del legale: posizioni del reparto legale non ancora in una pratica. */
  legalQueue?: boolean;
  /** Posizioni attive di una pratica legale. */
  legalCaseId?: string;
}

export type PositionsFilter = Omit<PositionsQuery, 'page' | 'pageSize'>;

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

  /** Conteggi per stato e totali con gli stessi filtri dell'elenco. */
  summary(filter: PositionsFilter) {
    return this.http.get<PositionsSummary>('/api/v1/positions/summary', { params: toParams(filter) });
  }

  /** Excel o CSV con i filtri correnti; il nome del file arriva dal BE. */
  export(filter: PositionsFilter, format: 'xlsx' | 'csv') {
    const { page: _p, pageSize: _s, ...rest } = filter as PositionsQuery;
    return this.http
      .get('/api/v1/positions/export', { params: toParams({ ...rest, format }), responseType: 'blob', observe: 'response' })
      .pipe(map((res) => ({ blob: res.body!, filename: filenameFrom(res.headers.get('Content-Disposition')) ?? `posizioni.${format}` })));
  }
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
  /** Decadenza dal beneficio del termine: multipart con la comunicazione del creditore. */
  accelerate(id: string, body: { accelerationDate: string; notes: string | null }, file: File) {
    const form = new FormData();
    form.append('accelerationDate', body.accelerationDate);
    if (body.notes) form.append('notes', body.notes);
    form.append('file', file, file.name);
    return this.http.post<PositionDetail>(`${this.base}/${id}/acceleration`, form);
  }
  counters() {
    return this.http.get<PositionCounters>(`${this.base}/counters`);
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

/** Nome del file da Content-Disposition (preferisce filename* in UTF-8). */
export function filenameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) return decodeURIComponent(star[1]);
  return /filename="([^"]+)"/i.exec(header)?.[1] ?? null;
}
