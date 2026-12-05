import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { Money, Page, PageQuery, ProposalItem, ProposalKind, ProposalStatus } from './models';

export interface ProposalsQuery extends PageQuery {
  legalCaseId?: string;
  clientId?: string;
  positionId?: string;
  status?: ProposalStatus;
  open?: boolean;
}

/** Condizioni economiche di una proposta (o della controproposta del creditore). */
export interface ProposalTerms {
  kind: ProposalKind;
  amount: Money;
  installments?: number | null;
  installmentAmount?: Money | null;
  firstDueDate?: string | null;
  validUntil?: string | null;
  conditions?: string | null;
}

export interface ProposalInput extends ProposalTerms {
  positionIds: string[];
  allocations?: { positionId: string; proposedAmount: Money }[] | null;
}

export type ProposalOutcomeKind = 'ACCETTATA' | 'RIFIUTATA' | 'CONTROPROPOSTA' | 'SCADUTA';

@Injectable({ providedIn: 'root' })
export class ProposalsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/proposals';

  list(query: ProposalsQuery) {
    return this.http.get<Page<ProposalItem>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<ProposalItem>(`${this.base}/${id}`);
  }
  /** URL del PDF (inviato, o anteprima della bozza). */
  pdfUrl(id: string) {
    return `${this.base}/${id}/pdf`;
  }
  create(legalCaseId: string, body: ProposalInput) {
    return this.http.post<ProposalItem>(`/api/v1/legal-cases/${legalCaseId}/proposals`, body);
  }
  update(id: string, body: Partial<ProposalInput>) {
    return this.http.patch<ProposalItem>(`${this.base}/${id}`, body);
  }
  send(id: string, byPec: boolean, notes?: string | null) {
    return this.http.post<ProposalItem>(`${this.base}/${id}/send`, { byPec, notes: notes || null });
  }
  outcome(
    id: string,
    body: {
      outcome: ProposalOutcomeKind;
      agreedAmount?: Money | null;
      notes?: string | null;
      counter?: ProposalTerms;
    },
  ) {
    return this.http.post<ProposalItem>(`${this.base}/${id}/outcome`, body);
  }
  counter(id: string) {
    return this.http.post<ProposalItem>(`${this.base}/${id}/counter`, {});
  }
  withdraw(id: string, reason: string) {
    return this.http.post<ProposalItem>(`${this.base}/${id}/withdraw`, { reason });
  }
}
