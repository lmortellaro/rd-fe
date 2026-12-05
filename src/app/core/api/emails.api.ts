import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { EmailDetail, EmailItem } from './models';

/** Email inviate ai clienti (registro per contratto). */
@Injectable({ providedIn: 'root' })
export class EmailsApi {
  private readonly http = inject(HttpClient);

  forContract(contractId: string) {
    return this.http.get<EmailItem[]>(`/api/v1/contracts/${contractId}/emails`);
  }

  get(id: string) {
    return this.http.get<EmailDetail>(`/api/v1/emails/${id}`);
  }

  resend(id: string) {
    return this.http.post<EmailDetail>(`/api/v1/emails/${id}/resend`, {});
  }
}
