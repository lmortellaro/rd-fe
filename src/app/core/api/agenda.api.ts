import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { AgendaCounters, AgendaPriority, AgendaStatus, AgendaTaskItem, Department } from './models';

export interface AgendaQuery {
  scope?: 'mine' | 'department' | 'all';
  assigneeUserId?: string;
  department?: Department;
  clientId?: string;
  status?: AgendaStatus;
  from?: string;
  to?: string;
  pending?: boolean;
}

export interface AgendaTaskInput {
  title: string;
  description?: string | null;
  dueDate: string;
  dueTime?: string | null;
  priority?: AgendaPriority;
  assigneeUserId?: string | null;
  assigneeDepartment?: Department | null;
  clientId?: string | null;
  contractId?: string | null;
  positionId?: string | null;
  legalCaseId?: string | null;
  /** Appuntamento col cliente: avviso su WhatsApp subito e promemoria il giorno prima. */
  whatsappNotify?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AgendaApi {
  private readonly http = inject(HttpClient);

  list(q: AgendaQuery) {
    return this.http.get<AgendaTaskItem[]>('/api/v1/agenda', { params: toParams(q) });
  }

  counters() {
    return this.http.get<AgendaCounters>('/api/v1/agenda/counters');
  }

  create(body: AgendaTaskInput) {
    return this.http.post<AgendaTaskItem>('/api/v1/agenda', body);
  }

  update(id: string, body: Partial<Omit<AgendaTaskInput, 'clientId' | 'contractId' | 'positionId' | 'legalCaseId'>>) {
    return this.http.patch<AgendaTaskItem>(`/api/v1/agenda/${id}`, body);
  }

  complete(id: string, outcome: string | null) {
    return this.http.post<AgendaTaskItem>(`/api/v1/agenda/${id}/complete`, { outcome });
  }

  cancel(id: string, reason: string) {
    return this.http.post<AgendaTaskItem>(`/api/v1/agenda/${id}/cancel`, { reason });
  }

  reopen(id: string) {
    return this.http.post<AgendaTaskItem>(`/api/v1/agenda/${id}/reopen`, {});
  }

  runRules() {
    return this.http.post<{ created: number; updated: number; closed: number }>('/api/v1/agenda/rules/run', {});
  }
}
