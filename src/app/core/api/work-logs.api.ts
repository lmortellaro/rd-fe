import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { ActivityType, Department, PageQuery, WorkLog, WorkLogPage, WorkScope } from './models';

export interface WorkLogEntry extends WorkScope {
  activityTypeId: string;
  description?: string | null;
  department?: Department;
  startedAt: string;
  minutes: number;
}

@Injectable({ providedIn: 'root' })
export class WorkLogsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/work-logs';

  list(query: PageQuery & WorkScope & { userId?: string; mine?: boolean; from?: string; to?: string }) {
    return this.http.get<WorkLogPage>(this.base, { params: toParams(query) });
  }
  running() {
    return this.http.get<{ running: WorkLog | null }>(`${this.base}/running`);
  }
  start(body: WorkScope & { activityTypeId: string; description?: string | null }) {
    return this.http.post<WorkLog>(`${this.base}/start`, body);
  }
  stop(id: string, description?: string | null) {
    return this.http.post<WorkLog>(`${this.base}/${id}/stop`, description === undefined ? {} : { description });
  }
  create(body: WorkLogEntry) {
    return this.http.post<WorkLog>(this.base, body);
  }
  update(id: string, body: Partial<Omit<WorkLogEntry, keyof WorkScope>>) {
    return this.http.patch<WorkLog>(`${this.base}/${id}`, body);
  }
  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
  types(all = false) {
    return this.http.get<ActivityType[]>('/api/v1/activity-types', { params: toParams({ all: all || undefined }) });
  }
  createType(body: { code: string; name: string; department: Department | null; sortOrder: number }) {
    return this.http.post<ActivityType>('/api/v1/activity-types', body);
  }
  updateType(id: string, body: Partial<Pick<ActivityType, 'name' | 'department' | 'sortOrder' | 'active'>>) {
    return this.http.patch<ActivityType>(`/api/v1/activity-types/${id}`, body);
  }
}
