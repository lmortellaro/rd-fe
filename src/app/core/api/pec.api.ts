import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { DocumentPlacement, Page, PecAttachmentItem, PecDetail, PecItem, PecQuery, PecSummary, PollResult, SendPecPayload } from './models';

/** PEC delle pratiche: invio, posta ricevuta, smistamento. */
@Injectable({ providedIn: 'root' })
export class PecApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/pec';

  list(query: PecQuery) {
    return this.http.get<Page<PecItem>>(this.base, { params: toParams(query) });
  }
  summary() {
    return this.http.get<PecSummary>(`${this.base}/summary`);
  }
  get(id: string) {
    return this.http.get<PecDetail>(`${this.base}/${id}`);
  }
  raw(id: string) {
    return this.http.get(`${this.base}/${id}/raw`, { responseType: 'blob' });
  }
  send(body: SendPecPayload) {
    return this.http.post<PecDetail>(this.base, body);
  }
  resend(id: string) {
    return this.http.post<PecDetail>(`${this.base}/${id}/resend`, {});
  }
  classify(id: string, body: { clientId: string; contractId: string | null; positionId: string | null }) {
    return this.http.post<PecDetail>(`${this.base}/${id}/classify`, body);
  }
  /** Contenuto di un allegato per l'anteprima (anche prima dell'abbinamento). */
  attachmentContent(id: string, attachmentId: string) {
    return this.http.get(`${this.base}/${id}/attachments/${attachmentId}/content`, { responseType: 'blob' });
  }
  catalogAttachment(id: string, attachmentId: string, body: DocumentPlacement) {
    return this.http.post<PecAttachmentItem>(`${this.base}/${id}/attachments/${attachmentId}/catalog`, body);
  }
  poll() {
    return this.http.post<PollResult>(`${this.base}/poll`, {});
  }
  /** Solo in modalità di prova (PEC_FAKE). */
  fakeInbound(body: { from: string; subject: string; text: string; inReplyToId?: string }) {
    return this.http.post<PollResult>(`${this.base}/fake/inbound`, body);
  }
}
