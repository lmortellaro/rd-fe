import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { NotificationItem, Page } from './models';

/** URL dello stream SSE (stesso origin: il cookie di sessione va da solo). */
export const NOTIFICATIONS_STREAM_URL = '/api/v1/notifications/stream';

@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);

  list(query: { unread?: boolean; page?: number; pageSize?: number } = {}) {
    return this.http.get<Page<NotificationItem>>('/api/v1/notifications', { params: toParams(query) });
  }

  unreadCount() {
    return this.http.get<{ unread: number }>('/api/v1/notifications/unread-count');
  }

  read(id: string) {
    return this.http.post<{ unread: number }>(`/api/v1/notifications/${id}/read`, {});
  }

  readAll() {
    return this.http.post<{ unread: number }>('/api/v1/notifications/read-all', {});
  }
}
