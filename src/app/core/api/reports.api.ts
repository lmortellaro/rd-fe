import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { toParams } from './http-params';
import type { ReportInfo, ReportKey, ReportResult } from './models';
import { filenameFrom } from './positions.api';

export interface ReportPeriod {
  from?: string;
  to?: string;
}

/** Fase 10b: report con permesso `reports.view.<nome>` ed export Excel/CSV. */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/reports';

  list() {
    return this.http.get<ReportInfo[]>(this.base);
  }
  run(key: ReportKey, period: ReportPeriod) {
    return this.http.get<ReportResult>(`${this.base}/${key}`, { params: toParams(period) });
  }
  export(key: ReportKey, period: ReportPeriod, format: 'xlsx' | 'csv') {
    return this.http
      .get(`${this.base}/${key}/export`, { params: toParams({ ...period, format }), responseType: 'blob', observe: 'response' })
      .pipe(map((res) => ({ blob: res.body!, filename: filenameFrom(res.headers.get('Content-Disposition')) ?? `report.${format}` })));
  }
}
