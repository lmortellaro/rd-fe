import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type {
  ContractPaymentSummary,
  DunningNoticeItem,
  JobRunItem,
  Money,
  PageQuery,
  PaymentItem,
  PaymentKind,
  PaymentMethod,
  PaymentsPage,
  PaymentStatus,
  ReschedulePayload,
  ReschedulePreviewResponse,
  RescheduleResult,
  SchedulePage,
} from './models';

export interface RecordPaymentPayload {
  kind: PaymentKind;
  amount: Money;
  receivedOn: string;
  method: PaymentMethod;
  reference?: string | null;
  notes?: string | null;
  /** Imputazione manuale; vuota = dalla rata non pagata più vecchia. */
  allocations?: { installmentId: string; amount: Money }[];
}

export interface PaymentsQuery extends PageQuery {
  from?: string;
  to?: string;
  method?: PaymentMethod;
  kind?: PaymentKind;
  includeReversed?: boolean;
}

export type ScheduleView = 'open' | 'overdue' | 'paid' | 'all';
export interface ScheduleQuery extends PageQuery {
  from?: string;
  to?: string;
  view?: ScheduleView;
  paymentStatus?: PaymentStatus;
}

@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private readonly http = inject(HttpClient);

  list(q: PaymentsQuery) {
    return this.http.get<PaymentsPage>('/api/v1/payments', { params: toParams(q) });
  }

  schedule(q: ScheduleQuery) {
    return this.http.get<SchedulePage>('/api/v1/installments', { params: toParams(q) });
  }

  forContract(contractId: string) {
    return this.http.get<PaymentItem[]>(`/api/v1/contracts/${contractId}/payments`);
  }

  summary(contractId: string) {
    return this.http.get<ContractPaymentSummary>(`/api/v1/contracts/${contractId}/payment-summary`);
  }

  record(contractId: string, body: RecordPaymentPayload) {
    return this.http.post<PaymentItem>(`/api/v1/contracts/${contractId}/payments`, body);
  }

  reverse(id: string, reason: string) {
    return this.http.post<PaymentItem>(`/api/v1/payments/${id}/reverse`, { reason });
  }

  dunningNotices(contractId: string) {
    return this.http.get<DunningNoticeItem[]>(`/api/v1/contracts/${contractId}/dunning-notices`);
  }

  jobRuns() {
    return this.http.get<JobRunItem[]>('/api/v1/jobs/payments-daily/runs');
  }

  runDailyJob() {
    return this.http.post<JobRunItem>('/api/v1/jobs/payments-daily/run', {});
  }

  reschedulePreview(contractId: string, body: ReschedulePayload) {
    return this.http.post<ReschedulePreviewResponse>(`/api/v1/contracts/${contractId}/reschedule/preview`, body);
  }

  reschedule(contractId: string, body: ReschedulePayload & { notes: string | null; sendEmail: boolean }) {
    return this.http.post<RescheduleResult>(`/api/v1/contracts/${contractId}/reschedule`, body);
  }
}
