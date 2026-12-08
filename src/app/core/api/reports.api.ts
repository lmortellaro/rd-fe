import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { toParams } from './http-params';
import type { ConsultantPerformance, ReportCatalogItem, ReportFilterKey, ReportKey, ReportResult } from './models';
import { filenameFrom } from './positions.api';

export interface ReportPeriod {
  from?: string;
  to?: string;
}
/** Periodo e filtri del report (10e): `days`, `department`, `phase`, `state`. */
export type ReportQuery = ReportPeriod & Partial<Record<ReportFilterKey, string>>;

/** Fase 10b: report con permesso `reports.view.<nome>` ed export Excel/CSV. */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/reports';

  list() {
    return this.http.get<ReportCatalogItem[]>(this.base);
  }
  setFavorite(key: ReportKey, favorite: boolean) {
    const url = `${this.base}/${key}/favorite`;
    return favorite ? this.http.put<{ key: ReportKey; favorite: boolean }>(url, {}) : this.http.delete<{ key: ReportKey; favorite: boolean }>(url);
  }
  /** Risultati del consulente collegato (mese `AAAA-MM`, default il corrente). */
  performance(month?: string) {
    return this.http.get<ConsultantPerformance>('/api/v1/dashboard/consultant-performance', { params: toParams({ month }) });
  }
  run(key: ReportKey, period: ReportQuery) {
    return this.http.get<ReportResult>(`${this.base}/${key}`, { params: toParams(period) });
  }
  export(key: ReportKey, period: ReportQuery, format: 'xlsx' | 'csv') {
    return this.http
      .get(`${this.base}/${key}/export`, { params: toParams({ ...period, format }), responseType: 'blob', observe: 'response' })
      .pipe(map((res) => ({ blob: res.body!, filename: filenameFrom(res.headers.get('Content-Disposition')) ?? `report.${format}` })));
  }
}
