import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { PecTemplateOption, Lender, LenderKind, Page, PageQuery } from './models';

export interface LendersQuery extends PageQuery {
  kind?: LenderKind;
  /** Tutti i tipi tranne questo. */
  excludeKind?: LenderKind;
  archived?: boolean;
}

export type LenderPayload = Partial<Omit<Lender, 'id' | 'archivedAt' | 'createdAt' | 'updatedAt'>>;

@Injectable({ providedIn: 'root' })
export class LendersApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/lenders';

  /** Testi PEC proponibili (modelli PEC attivi). */
  pecTemplates() {
    return this.http.get<PecTemplateOption[]>(`${this.base}/pec-templates`);
  }
  list(query: LendersQuery) {
    return this.http.get<Page<Lender>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<Lender>(`${this.base}/${id}`);
  }
  create(body: LenderPayload) {
    return this.http.post<Lender>(this.base, body);
  }
  update(id: string, body: LenderPayload) {
    return this.http.patch<Lender>(`${this.base}/${id}`, body);
  }
  archive(id: string) {
    return this.http.post<Lender>(`${this.base}/${id}/archive`, {});
  }
  restore(id: string) {
    return this.http.post<Lender>(`${this.base}/${id}/restore`, {});
  }
}
