import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type {
  DocumentItem,
  DocumentTemplateKind,
  Placeholder,
  PublicSignatureInfo,
  SignatureLink,
  SignatureRequestItem,
  TemplateDetail,
  TemplateItem,
} from './models';

export interface TemplatePayload {
  kind: DocumentTemplateKind;
  code: string;
  name: string;
  subject?: string | null;
  html: string;
}

/** Modelli documento (Handlebars): ogni modifica al testo crea una nuova versione. */
@Injectable({ providedIn: 'root' })
export class TemplatesApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/document-templates';

  list(query: { kind?: DocumentTemplateKind; includeInactive?: boolean } = {}) {
    return this.http.get<TemplateItem[]>(this.base, { params: toParams(query) });
  }
  placeholders() {
    return this.http.get<Placeholder[]>(`${this.base}/placeholders`);
  }
  get(id: string) {
    return this.http.get<TemplateDetail>(`${this.base}/${id}`);
  }
  create(body: TemplatePayload) {
    return this.http.post<TemplateDetail>(this.base, body);
  }
  update(id: string, body: Partial<Omit<TemplatePayload, 'kind' | 'code'>> & { active?: boolean }) {
    return this.http.patch<TemplateDetail>(`${this.base}/${id}`, body);
  }
  /** Anteprima con dati di esempio o di un contratto/integrazione. */
  previewHtml(body: { html: string; contractId?: string; amendmentId?: string }) {
    return this.http.post<{ html: string }>(`${this.base}/preview`, { ...body, format: 'html' });
  }
  previewPdf(body: { html: string; contractId?: string; amendmentId?: string }) {
    return this.http.post(`${this.base}/preview`, { ...body, format: 'pdf' }, { responseType: 'blob' });
  }
}

/** Richieste di firma OTP (lato gestionale). */
@Injectable({ providedIn: 'root' })
export class SignaturesApi {
  private readonly http = inject(HttpClient);

  listForContract(contractId: string) {
    return this.http.get<SignatureRequestItem[]>(`/api/v1/contracts/${contractId}/signature-requests`);
  }
  requestForContract(contractId: string) {
    return this.http.post<SignatureLink>(`/api/v1/contracts/${contractId}/signature-requests`, {});
  }
  requestForAmendment(amendmentId: string) {
    return this.http.post<SignatureLink>(`/api/v1/amendments/${amendmentId}/signature-requests`, {});
  }
  renew(requestId: string) {
    return this.http.post<SignatureLink>(`/api/v1/signature-requests/${requestId}/renew`, {});
  }
  cancel(requestId: string) {
    return this.http.post<SignatureRequestItem>(`/api/v1/signature-requests/${requestId}/cancel`, {});
  }
  /** PDF del documento che verrebbe inviato in firma, con i dati attuali. */
  previewContract(contractId: string) {
    return this.http.get(`/api/v1/contracts/${contractId}/document-preview`, { responseType: 'blob' });
  }
  previewAmendment(amendmentId: string) {
    return this.http.get(`/api/v1/amendments/${amendmentId}/document-preview`, { responseType: 'blob' });
  }
}

@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly http = inject(HttpClient);

  listForContract(contractId: string) {
    return this.http.get<DocumentItem[]>(`/api/v1/contracts/${contractId}/documents`);
  }
  content(id: string) {
    return this.http.get(`/api/v1/documents/${id}/content`, { responseType: 'blob' });
  }
}

/** Pagina pubblica di firma: nessuna sessione, il token del link è l'unica credenziale. */
@Injectable({ providedIn: 'root' })
export class PublicSignatureApi {
  private readonly http = inject(HttpClient);
  private url(token: string) {
    return `/api/v1/public/signatures/${encodeURIComponent(token)}`;
  }

  info(token: string) {
    return this.http.get<PublicSignatureInfo>(this.url(token));
  }
  documentUrl(token: string) {
    return `${this.url(token)}/document`;
  }
  signedDocumentUrl(token: string) {
    return `${this.url(token)}/signed-document`;
  }
  sendOtp(token: string) {
    return this.http.post<PublicSignatureInfo>(`${this.url(token)}/otp`, {});
  }
  confirm(token: string, code: string) {
    return this.http.post<PublicSignatureInfo>(`${this.url(token)}/confirm`, { code, accepted: true });
  }
}

/** Apre un PDF (blob) in una nuova scheda o lo scarica. */
export function openBlob(blob: Blob, filename?: string) {
  const url = URL.createObjectURL(blob);
  if (filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
