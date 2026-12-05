import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { ClientDetail, ClientKind, ClientListItem, Page, PageQuery, ClientSituation } from './models';

export interface ClientsQuery extends PageQuery {
  kind?: ClientKind;
  archived?: boolean;
  ownerUserId?: string;
  sort?: 'name' | 'code' | 'createdAt';
}

export type ClientPayload = Partial<Omit<ClientDetail, 'id' | 'code' | 'displayName' | 'owner' | 'legalRepresentative' | 'archivedAt' | 'createdAt' | 'updatedAt'>> & {
  ownerUserId?: string | null;
  legalRepresentativeId?: string | null;
};

@Injectable({ providedIn: 'root' })
export class ClientsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/clients';

  list(query: ClientsQuery) {
    return this.http.get<Page<ClientListItem>>(this.base, { params: toParams(query) });
  }
  get(id: string) {
    return this.http.get<ClientDetail>(`${this.base}/${id}`);
  }

  /** Scheda "Situazione": le sezioni senza permesso arrivano null. */
  situation(id: string) {
    return this.http.get<ClientSituation>(`${this.base}/${id}/situation`);
  }
  create(body: ClientPayload & { kind: ClientKind }) {
    return this.http.post<ClientDetail>(this.base, body);
  }
  update(id: string, body: ClientPayload) {
    return this.http.patch<ClientDetail>(`${this.base}/${id}`, body);
  }
  archive(id: string) {
    return this.http.post<ClientDetail>(`${this.base}/${id}/archive`, {});
  }
  restore(id: string) {
    return this.http.post<ClientDetail>(`${this.base}/${id}/restore`, {});
  }
}
