import type { Department, LenderKind, Permission } from './models';

export const DEPARTMENT_LABELS: Record<Department, string> = {
  CONSULENZA: 'Consulenza',
  ASSISTENZA: 'Assistenza',
  LEGALE: 'Legale',
  AMMINISTRAZIONE: 'Amministrazione',
};

export const LENDER_KIND_LABELS: Record<LenderKind, string> = {
  FINANZIARIA: 'Finanziaria',
  BANCA: 'Banca',
  RECUPERO_CREDITI: 'Recupero crediti',
  SIC: 'Sistema informazioni creditizie',
  ALTRO: 'Altro',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: 'Creazione',
  update: 'Modifica',
  delete: 'Eliminazione',
  archive: 'Archiviazione',
  restore: 'Ripristino',
  'sign-in': 'Accesso',
  'reset-password': 'Reset password',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  client: 'Cliente',
  lender: 'Finanziaria',
  user: 'Utente',
  role: 'Ruolo',
  auth: 'Autenticazione',
};

export const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));

export type PermissionLabelMap = Record<Permission, string>;
