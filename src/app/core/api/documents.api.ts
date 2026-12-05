import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type {
  ClientDocumentItem,
  DocumentItem,
  DocumentPlacement,
  PageSpec,
  DocumentKit,
  DocumentRequestsSummary,
  DocumentType,
  DocumentTemplateKind,
  Placeholder,
  OnboardingItem,
  PublicSignatureInfo,
  PublicUploadInfo,
  UploadLinkInfo,
  UploadLinkResult,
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
  /** Tutti i documenti del cliente (anche quelli non legati a un contratto). */
  listForClient(clientId: string) {
    return this.http.get<ClientDocumentItem[]>(`/api/v1/clients/${clientId}/documents`);
  }
  /** Tipo e collocazione (cliente, contratto o posizione). */
  catalog(id: string, body: DocumentPlacement) {
    return this.http.patch<DocumentItem>(`/api/v1/documents/${id}`, body);
  }
  content(id: string) {
    return this.http.get(`/api/v1/documents/${id}/content`, { responseType: 'blob' });
  }
  /** Link a tempo dallo storage S3 (null con il disco locale). */
  downloadUrl(id: string) {
    return this.http.get<{ url: string | null; expiresAt: string | null }>(`/api/v1/documents/${id}/download-url`);
  }
  upload(contractId: string, file: File, fields: { typeId?: string; positionId?: string } = {}) {
    const body = new FormData();
    if (fields.typeId) body.append('typeId', fields.typeId);
    if (fields.positionId) body.append('positionId', fields.positionId);
    body.append('file', file, file.name);
    return this.http.post<DocumentItem>(`/api/v1/contracts/${contractId}/documents`, body);
  }
  /** Foto già ritagliate: il server le unisce in un PDF. */
  uploadPages(contractId: string, pages: Blob[], fields: { typeId?: string; positionId?: string } = {}) {
    const body = new FormData();
    if (fields.typeId) body.append('typeId', fields.typeId);
    if (fields.positionId) body.append('positionId', fields.positionId);
    pages.forEach((p, i) => body.append('pages', p, `pagina-${i + 1}.jpg`));
    return this.http.post<DocumentItem>(`/api/v1/contracts/${contractId}/documents/pages`, body);
  }
  /** Nuova versione con le pagine modificate (ritagliate, ruotate, eliminate); la vecchia resta archiviata. */
  editPages(id: string, layout: PageSpec[], images: Blob[]) {
    const body = new FormData();
    body.append('layout', JSON.stringify(layout));
    images.forEach((p, i) => body.append('pages', p, `pagina-${i + 1}.jpg`));
    return this.http.post<DocumentItem>(`/api/v1/documents/${id}/pages`, body);
  }
  /** Versioni precedenti, dalla più recente. */
  versions(id: string) {
    return this.http.get<DocumentItem[]>(`/api/v1/documents/${id}/versions`);
  }
  review(id: string, outcome: 'VALIDATO' | 'RIFIUTATO', reason?: string) {
    return this.http.post<DocumentItem>(`/api/v1/documents/${id}/review`, outcome === 'RIFIUTATO' ? { outcome, reason } : { outcome });
  }
  requests(contractId: string) {
    return this.http.get<DocumentRequestsSummary>(`/api/v1/contracts/${contractId}/document-requests`);
  }
  addRequest(contractId: string, typeId: string, required = true) {
    return this.http.post<DocumentRequestsSummary>(`/api/v1/contracts/${contractId}/document-requests`, { typeId, required });
  }
  applyKit(contractId: string, kitId: string) {
    return this.http.post<DocumentRequestsSummary>(`/api/v1/contracts/${contractId}/document-kit`, { kitId });
  }
  removeRequest(id: string) {
    return this.http.delete<DocumentRequestsSummary>(`/api/v1/document-requests/${id}`);
  }

  uploadLink(contractId: string) {
    return this.http.get<{ link: UploadLinkInfo | null }>(`/api/v1/contracts/${contractId}/upload-link`);
  }
  createUploadLink(contractId: string, sendEmail: boolean) {
    return this.http.post<UploadLinkResult>(`/api/v1/contracts/${contractId}/upload-link`, { sendEmail });
  }
  revokeUploadLink(contractId: string) {
    return this.http.delete<{ link: UploadLinkInfo | null }>(`/api/v1/contracts/${contractId}/upload-link`);
  }
  onboarding() {
    return this.http.get<OnboardingItem[]>('/api/v1/onboarding');
  }
}

export type DocumentTypePayload = Partial<Omit<DocumentType, 'id'>>;
export interface DocumentKitPayload {
  code?: string;
  name?: string;
  description?: string | null;
  isDefault?: boolean;
  active?: boolean;
  items?: { typeId: string; required: boolean }[];
}

/** Catalogo dei tipi di documento e dei kit. */
@Injectable({ providedIn: 'root' })
export class DocumentTypesApi {
  private readonly http = inject(HttpClient);

  types(includeInactive = false) {
    return this.http.get<DocumentType[]>('/api/v1/document-types', { params: toParams({ includeInactive }) });
  }
  createType(body: DocumentTypePayload) {
    return this.http.post<DocumentType>('/api/v1/document-types', body);
  }
  updateType(id: string, body: DocumentTypePayload) {
    return this.http.patch<DocumentType>(`/api/v1/document-types/${id}`, body);
  }
  kits(includeInactive = false) {
    return this.http.get<DocumentKit[]>('/api/v1/document-kits', { params: toParams({ includeInactive }) });
  }
  createKit(body: DocumentKitPayload) {
    return this.http.post<DocumentKit>('/api/v1/document-kits', body);
  }
  updateKit(id: string, body: DocumentKitPayload) {
    return this.http.patch<DocumentKit>(`/api/v1/document-kits/${id}`, body);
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

/** Pagina pubblica di caricamento dei documenti (senza sessione: il token del link è la credenziale). */
@Injectable({ providedIn: 'root' })
export class PublicUploadApi {
  private readonly http = inject(HttpClient);
  private url(token: string) {
    return `/api/v1/public/uploads/${encodeURIComponent(token)}`;
  }

  info(token: string) {
    return this.http.get<PublicUploadInfo>(this.url(token));
  }

  upload(token: string, requestId: string, file: File) {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<PublicUploadInfo>(`${this.url(token)}/requests/${encodeURIComponent(requestId)}`, form);
  }

  /** Foto già ritagliate: il server le unisce in un PDF. */
  uploadPages(token: string, requestId: string, pages: Blob[]) {
    const form = new FormData();
    pages.forEach((p, i) => form.append('pages', p, `pagina-${i + 1}.jpg`));
    return this.http.post<PublicUploadInfo>(`${this.url(token)}/requests/${encodeURIComponent(requestId)}/pages`, form);
  }
}
