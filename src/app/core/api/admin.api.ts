import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toParams } from './http-params';
import type { AuditItem, Department, Page, PageQuery, Permission, Role, User, UserOption } from './models';

export interface UserPayload {
  username?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  email?: string | null;
  department?: Department;
  roleId?: string;
  active?: boolean;
}

export interface RolePayload {
  code?: string;
  name?: string;
  description?: string | null;
  permissions?: Permission[];
}

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  users(query: PageQuery & { department?: Department; active?: boolean }) {
    return this.http.get<Page<User>>('/api/v1/users', { params: toParams(query) });
  }
  userOptions() {
    return this.http.get<UserOption[]>('/api/v1/users/options');
  }
  createUser(body: UserPayload) {
    return this.http.post<User>('/api/v1/users', body);
  }
  updateUser(id: string, body: UserPayload) {
    return this.http.patch<User>(`/api/v1/users/${id}`, body);
  }
  resetPassword(id: string, password: string) {
    return this.http.put<void>(`/api/v1/users/${id}/password`, { password });
  }

  roles() {
    return this.http.get<Role[]>('/api/v1/roles');
  }
  permissions() {
    return this.http.get<{ code: Permission; label: string }[]>('/api/v1/roles/permissions');
  }
  createRole(body: RolePayload) {
    return this.http.post<Role>('/api/v1/roles', body);
  }
  updateRole(id: string, body: RolePayload) {
    return this.http.patch<Role>(`/api/v1/roles/${id}`, body);
  }
  deleteRole(id: string) {
    return this.http.delete<void>(`/api/v1/roles/${id}`);
  }

  audit(query: PageQuery & { entity?: string; entityId?: string; userId?: string }) {
    return this.http.get<Page<AuditItem>>('/api/v1/audit', { params: toParams(query) });
  }
}
