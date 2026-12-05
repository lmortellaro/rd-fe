/**
 * Tipi delle risposte API (specchio di i file *.schemas.ts di rd-be).
 * Salvaguardia: si aggiungono campi, non si cambiano quelli esistenti (docs/ARCHITETTURA.md §4).
 */

export type Department = 'CONSULENZA' | 'ASSISTENZA' | 'LEGALE' | 'AMMINISTRAZIONE';

export type Permission =
  | 'users.manage'
  | 'roles.manage'
  | 'audit.read'
  | 'clients.read'
  | 'clients.write'
  | 'clients.archive'
  | 'lenders.read'
  | 'lenders.write'
  | 'reports.view';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
  q?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string | null;
  department: Department;
  role: { id: string; code: string; name: string };
  permissions: Permission[];
}

export interface User {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string | null;
  department: Department;
  role: { id: string; code: string; name: string };
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserOption {
  id: string;
  firstName: string;
  lastName: string;
  department: Department;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description: string | null;
  permissions: Permission[];
  system: boolean;
  usersCount: number;
}

export type ClientKind = 'PF' | 'PG';

export interface ClientListItem {
  id: string;
  code: string;
  kind: ClientKind;
  displayName: string;
  taxCode: string | null;
  vatNumber: string | null;
  email: string | null;
  mobile: string | null;
  phone: string | null;
  city: string | null;
  province: string | null;
  owner: { id: string; name: string } | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface ClientDetail extends ClientListItem {
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  gender: 'M' | 'F' | 'X' | null;
  companyName: string | null;
  legalForm: string | null;
  legalRepresentative: { id: string; code: string; displayName: string } | null;
  pec: string | null;
  address: string | null;
  zip: string | null;
  country: string;
  notes: string | null;
  updatedAt: string;
}

export type LenderKind = 'FINANZIARIA' | 'BANCA' | 'RECUPERO_CREDITI' | 'SIC' | 'ALTRO';

export interface Lender {
  id: string;
  kind: LenderKind;
  name: string;
  vatNumber: string | null;
  taxCode: string | null;
  pec: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  zip: string | null;
  city: string | null;
  province: string | null;
  notes: string | null;
  slaDays: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditItem {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  changes: Record<string, unknown> | null;
  createdAt: string;
  userId: string | null;
  username: string | null;
}
