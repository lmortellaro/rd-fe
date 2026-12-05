import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { toParams } from './http-params';
import type {
  SuspensionReason,
  CatalogItem,
  ClosureSummary,
  ContractDetail,
  ContractListItem,
  ContractPhase,
  ContractStatus,
  Money,
  Page,
  PageQuery,
  PaymentPlan,
  PlanMode,
  PlanPreview,
  PlanSummary,
} from './models';
import type { PositionPayload } from './positions.api';

export interface ContractsQuery extends PageQuery {
  clientId?: string;
  consultantId?: string;
  phase?: ContractPhase;
  status?: ContractStatus;
}

export interface ServiceLinePayload {
  serviceId?: string | null;
  description?: string | null;
  price: Money;
  installments: number;
  startOffset?: number;
}

export interface PlanParamsPayload {
  planMode: PlanMode;
  planDurationMonths?: number | null;
  planCustomAmounts?: Money[] | null;
}

export interface CreateContractPayload extends PlanParamsPayload {
  clientId: string;
  consultantId?: string | null;
  firstDueDate: string;
  notes?: string | null;
  services: ServiceLinePayload[];
  positions?: PositionPayload[];
}

export interface AmendmentPayload {
  reason?: string;
  firstDueDate?: string | null;
  planMode?: PlanMode | null;
  planDurationMonths?: number | null;
  planCustomAmounts?: Money[] | null;
  services?: ServiceLinePayload[];
}

@Injectable({ providedIn: 'root' })
export class ContractsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/contracts';

  list(query: ContractsQuery) {
    return this.http.get<Page<ContractListItem>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<ContractDetail>(`${this.base}/${id}`);
  }
  create(body: CreateContractPayload) {
    return this.http.post<ContractDetail>(this.base, body);
  }
  update(id: string, body: Partial<PlanParamsPayload> & { consultantId?: string | null; firstDueDate?: string; notes?: string | null }) {
    return this.http.patch<ContractDetail>(`${this.base}/${id}`, body);
  }
  /** Servizi della bozza e, facoltativi, i parametri del piano (un solo ricalcolo lato BE). */
  replaceServices(id: string, body: { services: ServiceLinePayload[]; firstDueDate?: string } & Partial<PlanParamsPayload>) {
    return this.http.put<ContractDetail>(`${this.base}/${id}/services`, body);
  }
  signManually(id: string, signedAt: string) {
    return this.http.post<ContractDetail>(`${this.base}/${id}/sign-manually`, { signedAt });
  }
  cancel(id: string, reason: string) {
    return this.http.post<ContractDetail>(`${this.base}/${id}/cancel`, { reason });
  }
  /** Fine dell'onboarding: la pratica passa in lavorazione (documenti obbligatori validati). */
  startProcessing(id: string) {
    return this.http.post<ContractDetail>(`${this.base}/${id}/start-processing`, {});
  }
  /** Recesso comunicato dal cliente entro il termine (14 giorni dalla firma). */
  suspend(id: string, body: { reason: SuspensionReason; notes?: string | null }) {
    return this.http.post<void>(`${this.base}/${id}/suspend`, body).pipe(switchMap(() => this.get(id)));
  }

  resume(id: string, notes: string | null) {
    return this.http.post<void>(`${this.base}/${id}/resume`, { notes }).pipe(switchMap(() => this.get(id)));
  }

  withdraw(id: string, body: { notifiedOn: string; notes?: string | null; documentId?: string }) {
    return this.http.post<ContractDetail>(`${this.base}/${id}/withdraw`, body);
  }

  // Piano rate
  previewPlan(body: PlanParamsPayload & { firstDueDate: string; services: (ServiceLinePayload & { key: string })[] }) {
    return this.http.post<PlanPreview>('/api/v1/payment-plans/preview', body);
  }
  currentPlan(id: string) {
    return this.http.get<PaymentPlan | null>(`${this.base}/${id}/plan`);
  }
  planVersions(id: string) {
    return this.http.get<PlanSummary[]>(`${this.base}/${id}/plans`);
  }
  plan(planId: string) {
    return this.http.get<PaymentPlan>(`/api/v1/payment-plans/${planId}`);
  }

  // Integrazioni
  createAmendment(contractId: string, body: AmendmentPayload & { reason: string }) {
    return this.http.post<ContractDetail>(`${this.base}/${contractId}/amendments`, body);
  }
  updateAmendment(id: string, body: AmendmentPayload) {
    return this.http.patch<ContractDetail>(`/api/v1/amendments/${id}`, body);
  }
  replaceAmendmentServices(id: string, services: ServiceLinePayload[]) {
    return this.http.put<ContractDetail>(`/api/v1/amendments/${id}/services`, { services });
  }
  amendmentPlanPreview(id: string) {
    return this.http.get<PlanPreview | null>(`/api/v1/amendments/${id}/plan-preview`);
  }
  signAmendment(id: string, signedAt: string) {
    return this.http.post<ContractDetail>(`/api/v1/amendments/${id}/sign-manually`, { signedAt });
  }
  cancelAmendment(id: string, reason: string) {
    return this.http.post<ContractDetail>(`/api/v1/amendments/${id}/cancel`, { reason });
  }
}

/** Fase 10a: chiusura della pratica con riepilogo PDF. */
@Injectable({ providedIn: 'root' })
export class ClosureApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/contracts';

  summary(contractId: string) {
    return this.http.get<ClosureSummary>(`${this.base}/${contractId}/closure`);
  }
  /** Riepilogo archiviato se la pratica è chiusa, altrimenti anteprima. */
  pdf(contractId: string) {
    return this.http.get(`${this.base}/${contractId}/closure/pdf`, { responseType: 'blob' });
  }
  close(contractId: string, body: { notes?: string | null; sendEmail: boolean }) {
    return this.http.post<ClosureSummary>(`${this.base}/${contractId}/close`, body);
  }
  reopen(contractId: string, reason: string) {
    return this.http.post<ClosureSummary>(`${this.base}/${contractId}/reopen`, { reason });
  }
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/service-catalog';

  list(includeInactive = false) {
    return this.http.get<CatalogItem[]>(this.base, { params: toParams({ includeInactive }) });
  }
  create(body: Omit<CatalogItem, 'id'>) {
    return this.http.post<CatalogItem>(this.base, body);
  }
  update(id: string, body: Partial<Omit<CatalogItem, 'id' | 'code'>>) {
    return this.http.patch<CatalogItem>(`${this.base}/${id}`, body);
  }
}
