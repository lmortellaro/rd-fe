import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type {
  DocumentPlacement,
  Page,
  WhatsappConfig,
  WhatsappConfigUpdate,
  WhatsappConversation,
  WhatsappConversationsQuery,
  WhatsappFakeInbound,
  WhatsappMedia,
  WhatsappMessage,
  WhatsappStatus,
  WhatsappTemplate,
  WhatsappTemplateInput,
  WhatsappTemplatePreview,
  WhatsappTemplateSent,
  WhatsappTemplateVariable,
  WhatsappTransfer,
} from './models';

const BASE = '/api/v1/whatsapp';
export const WHATSAPP_EVENTS_URL = `${BASE}/events`;
/** Anteprima e download di un allegato (sessione via cookie: va bene anche in un <img>). */
export const whatsappMediaUrl = (id: string, download = false) => `${BASE}/media/${id}${download ? '?download=1' : ''}`;

@Injectable({ providedIn: 'root' })
export class WhatsappApi {
  private readonly http = inject(HttpClient);

  status() {
    return this.http.get<WhatsappStatus>(`${BASE}/status`);
  }
  config() {
    return this.http.get<WhatsappConfig>(`${BASE}/config`);
  }
  updateConfig(body: WhatsappConfigUpdate) {
    return this.http.put<WhatsappConfig>(`${BASE}/config`, body);
  }
  /** Invia il modello a Meta per l'approvazione. */
  submitTemplate(id: string) {
    return this.http.post<WhatsappTemplate>(`${BASE}/templates/${id}/submit`, {});
  }
  /** Rilegge da Meta lo stato di approvazione dei modelli. */
  syncTemplates() {
    return this.http.post<WhatsappTemplate[]>(`${BASE}/templates/sync`, {});
  }
  conversations(query: WhatsappConversationsQuery) {
    return this.http.get<Page<WhatsappConversation>>(`${BASE}/conversations`, { params: toParams(query) });
  }
  conversation(id: string) {
    return this.http.get<WhatsappConversation>(`${BASE}/conversations/${id}`);
  }
  messages(id: string, before?: string) {
    return this.http.get<WhatsappMessage[]>(`${BASE}/conversations/${id}/messages`, { params: toParams({ before, limit: 100 }) });
  }
  send(id: string, body: string) {
    return this.http.post<WhatsappMessage>(`${BASE}/conversations/${id}/messages`, { body });
  }
  read(id: string) {
    return this.http.post<WhatsappConversation>(`${BASE}/conversations/${id}/read`, {});
  }
  take(id: string) {
    return this.http.post<WhatsappConversation>(`${BASE}/conversations/${id}/take`, {});
  }
  release(id: string) {
    return this.http.post<WhatsappConversation>(`${BASE}/conversations/${id}/release`, {});
  }
  transfer(id: string, body: WhatsappTransfer) {
    return this.http.post<WhatsappConversation>(`${BASE}/conversations/${id}/transfer`, body);
  }
  close(id: string) {
    return this.http.post<WhatsappConversation>(`${BASE}/conversations/${id}/close`, {});
  }
  linkClient(id: string, clientId: string | null) {
    return this.http.put<WhatsappConversation>(`${BASE}/conversations/${id}/client`, { clientId });
  }
  media(id: string) {
    return this.http.get(whatsappMediaUrl(id), { responseType: 'blob' });
  }
  catalog(mediaId: string, body: DocumentPlacement) {
    return this.http.post<WhatsappMedia>(`${BASE}/media/${mediaId}/catalog`, body);
  }
  templates() {
    return this.http.get<WhatsappTemplate[]>(`${BASE}/templates`);
  }
  templateVariables() {
    return this.http.get<WhatsappTemplateVariable[]>(`${BASE}/template-variables`);
  }
  createTemplate(body: WhatsappTemplateInput) {
    return this.http.post<WhatsappTemplate>(`${BASE}/templates`, body);
  }
  updateTemplate(id: string, body: Partial<WhatsappTemplateInput>) {
    return this.http.put<WhatsappTemplate>(`${BASE}/templates/${id}`, body);
  }
  previewTemplate(id: string, target: { conversationId?: string; clientId?: string }) {
    return this.http.post<WhatsappTemplatePreview>(`${BASE}/templates/${id}/preview`, target);
  }
  sendTemplate(body: { templateId: string; conversationId?: string; clientId?: string; values: Record<string, string> }) {
    return this.http.post<WhatsappTemplateSent>(`${BASE}/send-template`, body);
  }
  fakeInbound(body: WhatsappFakeInbound) {
    return this.http.post<void>(`${BASE}/fake/inbound`, body);
  }
}
