import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { VatRate } from './models';

@Injectable({ providedIn: 'root' })
export class VatApi {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<VatRate[]>('/api/v1/vat-rates');
  }
  create(body: { rate: string; validFrom: string; notes?: string | null }) {
    return this.http.post<VatRate>('/api/v1/vat-rates', body);
  }
  remove(id: string) {
    return this.http.delete<void>(`/api/v1/vat-rates/${id}`);
  }
}
