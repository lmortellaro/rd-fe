import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { MailAccount, MailAccountTestResult, SettingsResponse, SettingValues } from './models';

export type MailAccountPayload = Partial<
  Omit<MailAccount, 'id' | 'passwordSet' | 'lastCheckAt' | 'lastError' | 'createdAt' | 'updatedAt'>
> & {
  /** Solo in scrittura: assente = invariata. */
  password?: string;
  clearPassword?: boolean;
};

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);

  get() {
    return this.http.get<SettingsResponse>('/api/v1/settings');
  }
  update(values: Partial<SettingValues>) {
    return this.http.patch<SettingsResponse>('/api/v1/settings', values);
  }

  mailAccounts() {
    return this.http.get<MailAccount[]>('/api/v1/mail-accounts');
  }
  createMailAccount(body: MailAccountPayload) {
    return this.http.post<MailAccount>('/api/v1/mail-accounts', body);
  }
  updateMailAccount(id: string, body: MailAccountPayload) {
    return this.http.patch<MailAccount>(`/api/v1/mail-accounts/${id}`, body);
  }
  deleteMailAccount(id: string) {
    return this.http.delete<void>(`/api/v1/mail-accounts/${id}`);
  }
  testMailAccount(id: string, sendTo?: string) {
    return this.http.post<MailAccountTestResult>(`/api/v1/mail-accounts/${id}/test`, sendTo ? { sendTo } : {});
  }
}
