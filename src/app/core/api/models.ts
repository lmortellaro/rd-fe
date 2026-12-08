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
  | 'reports.view'
  // Fase 2
  | 'catalog.manage'
  | 'contracts.read'
  | 'contracts.write'
  | 'positions.read'
  | 'positions.write'
  | 'payments.read'
  // Fase 3
  | 'templates.manage'
  | 'contracts.withdraw'
  // Fase 10
  | 'contracts.close'
  | 'reports.view.pipeline'
  | 'reports.view.pec_sla'
  | 'reports.view.proposals'
  | 'reports.view.savings'
  | 'reports.view.productivity'
  | 'reports.view.payments'
  // Anagrafiche: posizioni per creditore / società di recupero
  | 'positions.export'
  // Fase 4
  | 'settings.manage'
  // Fase 11: conservazione dei dati (D36)
  | 'gdpr.manage'
  // Fase 12: telefonia (D37)
  | 'telephony.use'
  | 'telephony.view_all'
  | 'telephony.manage'
  // Fase 13: WhatsApp (D38)
  | 'whatsapp.use'
  | 'whatsapp.view_all'
  | 'whatsapp.manage'
  | 'documents.write'
  | 'emails.send'
  | 'contracts.process'
  | 'payments.write'
  | 'payment_plans.manage'
  | 'contracts.suspend'
  | 'jobs.run'
  // Fase 6
  | 'pec.read'
  | 'pec.send'
  | 'pec.classify'
  | 'pec.automations'
  | 'worklogs.read'
  | 'worklogs.write'
  | 'worklogs.manage'
  | 'positions.acceleration'
  | 'legal.read'
  | 'legal.write'
  | 'proposals.read'
  | 'proposals.write'
  | 'agenda.read'
  | 'agenda.write'
  | 'agenda.manage';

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
  /** Fase 11a (D34): accesso a due fattori attivo. */
  mfaEnabled?: boolean;
  /** Il ruolo richiede i due fattori e l'utente non li ha ancora configurati. */
  mfaSetupRequired?: boolean;
}

/** Stato dell'accesso a due fattori dell'utente collegato. */
export interface MfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesLeft: number;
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
  mfaEnabled?: boolean;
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
  /** Accesso a due fattori obbligatorio per gli utenti del ruolo. */
  mfaRequired?: boolean;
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
  /** Dati personali cancellati (D36). */
  anonymizedAt?: string | null;
  createdAt: string;
  /** Stato pagamenti peggiore dei contratti firmati (null se nessuno). */
  paymentStatus: PaymentStatus | null;
  daysPastDue: number;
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
  /** Consenso a ricevere messaggi WhatsApp da noi (13c). */
  whatsappConsent: boolean;
  whatsappConsentAt: string | null;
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
  /** Testo delle PEC automatiche per questo creditore (codice del modello PEC). */
  pecTemplateCode?: string | null;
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

// ─── Fase 2: catalogo, contratti, piano rate, posizioni, cronologia ─────────
// Importi: stringhe con 2 decimali ("1200.00"), come le restituisce il BE.

export type Money = string;
export type ContractPhase = 'BOZZA' | 'IN_FIRMA' | 'ONBOARDING' | 'LAVORAZIONE' | 'CHIUSA';
export type ContractStatus = 'ATTIVO' | 'SOSPESO' | 'RECEDUTO' | 'ANNULLATO';
export type PaymentStatus = 'NESSUNA_SCADENZA' | 'REGOLARE' | 'IN_RITARDO' | 'MAI_PAGATO' | 'INSOLVENTE';
export type PlanMode = 'PER_SERVIZIO' | 'COSTANTE' | 'PERSONALIZZATO';
export type PlanStatus = 'BOZZA' | 'ATTIVO' | 'SOSTITUITO' | 'ANNULLATO';
export type PlanReason = 'ORIGINALE' | 'INTEGRAZIONE' | 'RIPIANIFICAZIONE';
export type InstallmentStatus = 'DA_PAGARE' | 'PARZIALE' | 'PAGATA' | 'SCADUTA' | 'SOSTITUITA' | 'ANNULLATA';
export type AmendmentStatus = 'BOZZA' | 'IN_FIRMA' | 'FIRMATA' | 'ANNULLATA';
export type PositionStatus = 'APERTA' | 'IN_LAVORAZIONE' | 'DECADUTA' | 'AL_LEGALE' | 'IN_TRATTATIVA' | 'ACCORDO' | 'CHIUSA';
export type ClosureOutcome = 'SALDATA' | 'STRALCIATA' | 'RISTRUTTURATA' | 'NON_RISOLTA' | 'ESCLUSA';
export type ProductType = 'PRESTITO' | 'CESSIONE_QUINTO' | 'DELEGAZIONE' | 'MUTUO' | 'CARTA_REVOLVING' | 'FIDO' | 'LEASING' | 'ALTRO';
export type GuaranteeType = 'FIDEIUSSIONE' | 'COOBBLIGATO' | 'GARANZIA_REALE' | 'ALTRO';

export interface Ref {
  id: string;
  name: string;
}

export interface CatalogItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  defaultPrice: Money;
  defaultInstallments: number;
  active: boolean;
}

export interface ContractListItem {
  id: string;
  number: string;
  client: { id: string; code: string; displayName: string };
  consultant: Ref | null;
  phase: ContractPhase;
  status: ContractStatus;
  paymentStatus: PaymentStatus;
  planMode: PlanMode;
  totalAmount: Money;
  firstDueDate: string;
  signedAt: string | null;
  positionsCount: number;
  openPositionsCount: number;
  createdAt: string;
}

export interface ContractServiceItem {
  id: string;
  serviceId: string | null;
  description: string;
  price: Money;
  installments: number;
  startOffset: number;
  amendmentId: string | null;
}

export interface AmendmentItem {
  id: string;
  /** C3-K1-I2 */
  code: string;
  seq: number;
  reason: string;
  status: AmendmentStatus;
  firstDueDate: string | null;
  planMode: PlanMode | null;
  planDurationMonths: number | null;
  planCustomAmounts: Money[] | null;
  signedAt: string | null;
  createdAt: string;
  services: ContractServiceItem[];
  positionsCount: number;
  // Fase 3
  signatureMethod: 'MANUALE' | 'OTP' | null;
  /** Documento firmato (PDF con pagina di evidenze) se firmata con OTP. */
  documentId: string | null;
}

export interface ContractDetail extends ContractListItem {
  planDurationMonths: number | null;
  planCustomAmounts: Money[] | null;
  notes: string | null;
  assignedUser: Ref | null;
  signatureMethod: 'MANUALE' | 'OTP' | null;
  withdrawalDeadline: string | null;
  withdrawnAt: string | null;
  suspendedAt: string | null;
  suspensionReason: SuspensionReason | null;
  /** Sospeso dal lavoro giornaliero: si riprende da solo al rientro in regola. */
  suspensionAuto: boolean;
  daysPastDue: number;
  cancelledAt: string | null;
  closedAt: string | null;
  updatedAt: string;
  services: ContractServiceItem[];
  amendments: AmendmentItem[];
  statusHistory: {
    id: string;
    fromStatus: ContractStatus | null;
    toStatus: ContractStatus;
    reason: string | null;
    notes: string | null;
    automatic: boolean;
    user: Ref | null;
    createdAt: string;
  }[];
  can: { edit: boolean; sign: boolean; cancel: boolean; amend: boolean; withdraw: boolean; suspend: boolean; resume: boolean };
  // Fase 3
  /** Documento firmato (PDF con pagina di evidenze) se firmato con OTP. */
  documentId: string | null;
}

export interface PlanPreviewInstallment {
  seq: number;
  dueDate: string;
  amount: Money;
  allocations: { serviceKey: string; amount: Money }[];
}

export interface PlanPreview {
  mode: PlanMode;
  totalAmount: Money;
  installments: PlanPreviewInstallment[];
}

export interface PlanInstallment {
  id: string;
  seq: number;
  dueDate: string;
  amount: Money;
  paidAmount: Money;
  status: InstallmentStatus;
  allocations: { contractServiceId: string; description: string; amount: Money }[];
}

export interface PlanSummary {
  id: string;
  version: number;
  status: PlanStatus;
  mode: PlanMode;
  durationMonths: number | null;
  firstDueDate: string;
  totalAmount: Money;
  reason: PlanReason;
  amendmentId: string | null;
  notes: string | null;
  installmentsCount: number;
  createdAt: string;
  activatedAt: string | null;
}

export interface PaymentPlan extends PlanSummary {
  installments: PlanInstallment[];
  services: { contractServiceId: string; description: string; amount: Money; paidAmount: Money }[];
}

export interface PositionListItem {
  id: string;
  /** Nostro codice gerarchico: C3-K1-P2. */
  code: string;
  /** Numero della pratica presso il creditore. */
  positionNumber: string;
  productType: ProductType;
  status: PositionStatus;
  lender: Ref;
  collectionAgency: Ref | null;
  client: { id: string; code: string; displayName: string };
  contract: { id: string; number: string; phase: ContractPhase; status: ContractStatus };
  amendmentId: string | null;
  initialAmount: Money;
  residualDebt: Money | null;
  currentInstallment: Money | null;
  remainingInstallments: number | null;
  assignedDepartment: Department | null;
  closureOutcome: ClosureOutcome | null;
  finalAmount: Money | null;
  createdAt: string;
  /** Decadenza dal beneficio del termine (Fase 7). */
  accelerationDate: string | null;
}

export interface PositionDetail extends PositionListItem {
  notes: string | null;
  /** Pratica legale in cui si trova oggi la posizione. */
  legalCase: { id: string; code: string; status: LegalCaseStatus } | null;
  accelerationDate: string | null;
  closedAt: string | null;
  assignedUser: Ref | null;
  originEditable: boolean;
  allowedTransitions: PositionStatus[];
  guarantors: {
    id: string;
    guaranteeType: GuaranteeType;
    notes: string | null;
    client: { id: string; code: string; displayName: string; kind: ClientKind };
  }[];
  collectionAgencies: {
    id: string;
    agency: Ref;
    externalReference: string | null;
    fromDate: string;
    toDate: string | null;
    notes: string | null;
  }[];
  statusHistory: {
    id: string;
    fromStatus: PositionStatus | null;
    toStatus: PositionStatus;
    notes: string | null;
    user: Ref | null;
    createdAt: string;
  }[];
}

export interface GuaranteeItem {
  id: string;
  guaranteeType: GuaranteeType;
  position: PositionListItem;
}

export interface TimelineItem {
  id: string;
  type: string;
  title: string;
  contractId: string | null;
  positionId: string | null;
  payload: Record<string, unknown> | null;
  actor: Ref | null;
  occurredAt: string;
}

export interface SearchResult {
  clients: { id: string; code: string; displayName: string; kind: ClientKind; taxCode: string | null }[];
  contracts: { id: string; number: string; clientName: string; phase: ContractPhase; status: ContractStatus }[];
  positions: { id: string; code: string; positionNumber: string; lenderName: string; clientName: string; status: PositionStatus }[];
}

// ── Fase 3: modelli, documenti, firma OTP ───────────────────────────────────

export type DocumentTemplateKind = 'CONTRATTO' | 'INTEGRAZIONE' | 'PROPOSTA' | 'PIANO_RATEALE' | 'EMAIL' | 'PEC' | 'RIEPILOGO_CHIUSURA';

export interface TemplateItem {
  id: string;
  kind: DocumentTemplateKind;
  code: string;
  name: string;
  subject: string | null;
  version: number;
  active: boolean;
  createdAt: string;
  createdBy: string | null;
}

export interface TemplateDetail extends TemplateItem {
  html: string;
  versions: { id: string; version: number; createdAt: string; createdBy: string | null }[];
}

export interface Placeholder {
  token: string;
  label: string;
  group: string;
}

export type DocumentSource = 'UPLOAD' | 'EMAIL' | 'PEC' | 'GENERATO' | 'FIRMA' | 'WHATSAPP';

export interface DocumentItem {
  id: string;
  filename: string;
  mime: string;
  size: number;
  sha256: string;
  source: DocumentSource;
  createdAt: string;
  // Fase 4
  type?: { id: string; code: string; name: string } | null;
  status?: DocumentStatus;
  positionId?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  /** Versione precedente (sostituita da questa modificando le pagine). */
  previousVersionId?: string | null;
  /** Valorizzata se questa versione è stata sostituita. */
  replacedAt?: string | null;
}

/** Pagina della nuova versione di un documento: dall'originale (indice da 0) o da un'immagine inviata. */
export type PageSpec = { keep: number; rotate: 0 | 90 | 180 | 270 } | { image: number };

export type SignatureStatus = 'ATTIVA' | 'FIRMATA' | 'ANNULLATA' | 'SCADUTA' | 'BLOCCATA';

export interface SignatureRequestItem {
  id: string;
  kind: 'CONTRATTO' | 'INTEGRAZIONE';
  amendmentId: string | null;
  status: SignatureStatus;
  phoneMasked: string;
  expiresAt: string;
  otpSends: number;
  attempts: number;
  signedAt: string | null;
  ip: string | null;
  documentId: string;
  documentSha256: string;
  signedDocumentId: string | null;
  createdBy: string | null;
  createdAt: string;
  cancelledAt: string | null;
}

export interface SignatureLink {
  request: SignatureRequestItem;
  link: string;
  /** Email con il link al cliente; null se il modello EMAIL_LINK_FIRMA è disattivato. */
  email?: { to: string | null; status: EmailStatus; error: string | null } | null;
}

export type EmailStatus = 'IN_CODA' | 'INVIATA' | 'ERRORE';

export interface EmailItem {
  id: string;
  templateCode: string | null;
  to: string | null;
  from: string | null;
  subject: string;
  status: EmailStatus;
  attempts: number;
  lastError: string | null;
  hasPrivateLink: boolean;
  /** Fase 5: documenti allegati (es. piano rate). */
  attachmentsCount?: number;
  sentAt: string | null;
  createdAt: string;
}

export interface EmailDetail extends EmailItem {
  html: string;
}

export interface PublicSignatureInfo {
  status: SignatureStatus;
  kind: 'CONTRATTO' | 'INTEGRAZIONE';
  title: string;
  companyName: string;
  clientName: string;
  phoneMasked: string;
  expiresAt: string;
  otpSentAt: string | null;
  resendAvailableAt: string | null;
  sendsLeft: number;
  attemptsLeft: number;
  signedAt: string | null;
}

/** Totali delle posizioni che rispondono ai filtri (GET /positions/summary). */
export interface PositionsSummary {
  total: number;
  open: number;
  byStatus: Record<PositionStatus, number>;
  initialAmount: Money;
  residualDebt: Money;
}

// ── Fase 4: impostazioni e caselle email ──

export interface DunningStep {
  days: number;
  template: string;
  channel: 'EMAIL' | 'PEC';
}

export interface SettingValues {
  'contracts.withdrawal_days': number;
  'documents.upload_link_days': number;
  'payments.grace_days': number;
  'payments.dunning_schedule': DunningStep[];
  'payments.auto_suspend_enabled': boolean;
  'payments.auto_suspend_after_days': number;
  'payments.auto_resume_on_payment': boolean;
  'payments.daily_job_time': string;
  'pec.default_sla_days': number;
  'retention.client_years': number;
  'retention.prospect_months': number;
  'retention.technical_days': number;
  'telephony.enabled': boolean;
  'telephony.phone_number': string;
  'telephony.greeting': string;
  'telephony.menu': TelephonyMenuItem[];
  'telephony.department_ring_seconds': number;
  'telephony.all_ring_seconds': number;
  'telephony.no_answer_message': string;
  'telephony.activity_type_code': string;
  'whatsapp.enabled': boolean;
  'whatsapp.sender_number': string;
  'whatsapp.greeting': string;
  'whatsapp.menu_prompt': string;
  'whatsapp.menu': WhatsappMenuItem[];
  'whatsapp.menu_button': string;
  'whatsapp.routed_message': string;
  'whatsapp.invalid_choice_message': string;
  'whatsapp.reply_routing_days': number;
  'whatsapp.reminder_time': string;
  'company.name': string;
  'company.vat_number': string;
  'company.address': string;
  'company.email': string;
  'company.phone': string;
  'company.iban': string;
  'company.email_signature': string;
}
export type SettingKey = keyof SettingValues;

export interface SettingsResponse {
  values: SettingValues;
  customized: SettingKey[];
}

export type MailAccountKind = 'SMTP' | 'PEC';
export type MailAccountPurpose = 'DEFAULT' | 'LEGALE' | 'AMMINISTRAZIONE';

export interface MailAccount {
  id: string;
  kind: MailAccountKind;
  name: string;
  address: string;
  fromName: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpAllowPlain: boolean;
  imapHost: string | null;
  imapPort: number | null;
  imapSecure: boolean;
  username: string | null;
  passwordSet: boolean;
  purpose: MailAccountPurpose;
  active: boolean;
  lastCheckAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MailAccountTestResult {
  ok: boolean;
  error: string | null;
  checkedAt: string;
  sent: boolean;
}

// ── Fase 4: documentale ──

export type DocumentStatus = 'RICEVUTO' | 'VALIDATO' | 'RIFIUTATO';
export type DocumentRequestStatus = 'RICHIESTO' | 'RICEVUTO' | 'VALIDATO';

export interface DocumentType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  requiresSignature: boolean;
  active: boolean;
  sortOrder: number;
  /** Parole chiave nel nome del file che fanno proporre questo tipo (allegati PEC). */
  filenameKeywords?: string[];
}

export interface DocumentKit {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  active: boolean;
  items: { typeId: string; code: string; name: string; required: boolean }[];
}

export interface DocumentRequestItem {
  id: string;
  type: { id: string; code: string; name: string };
  status: DocumentRequestStatus;
  required: boolean;
  requestedAt: string;
  document: { id: string; filename: string; status: DocumentStatus; createdAt: string } | null;
}

export interface DocumentRequestsSummary {
  items: DocumentRequestItem[];
  complete: boolean;
  requiredTotal: number;
  requiredValidated: number;
}

export interface UploadLinkInfo {
  id: string;
  expiresAt: string;
  createdAt: string;
  lastUsedAt: string | null;
  uploads: number;
  active: boolean;
}

export interface UploadLinkResult {
  link: string;
  info: UploadLinkInfo;
  email: { to: string | null; status: EmailStatus; error: string | null } | null;
}

export interface PublicUploadItem {
  id: string;
  name: string;
  description: string | null;
  required: boolean;
  status: DocumentRequestStatus;
  filename: string | null;
  rejectionReason: string | null;
}

export interface PublicUploadInfo {
  companyName: string;
  clientName: string;
  contractNumber: string;
  expiresAt: string;
  complete: boolean;
  items: PublicUploadItem[];
}

export interface OnboardingItem {
  contractId: string;
  contractNumber: string;
  signedAt: string | null;
  client: { id: string; name: string };
  requiredTotal: number;
  requiredValidated: number;
  toReview: number;
  missing: number;
  complete: boolean;
}

// ─── Fase 5: incassi ─────────────────────────────────────────────────────────

export type PaymentKind = 'PAGAMENTO' | 'RIMBORSO';
export type PaymentMethod = 'BONIFICO' | 'SDD' | 'CARTA' | 'CONTANTI' | 'ALTRO';

export interface PaymentItem {
  id: string;
  contractId: string;
  contractNumber: string;
  client: { id: string; displayName: string };
  kind: PaymentKind;
  amount: Money;
  receivedOn: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  recordedBy: { id: string; name: string } | null;
  createdAt: string;
  reversedAt: string | null;
  reversalReason: string | null;
  allocations: { installmentId: string; seq: number; dueDate: string; planVersion: number; amount: Money }[];
}

export interface PaymentsPage extends Page<PaymentItem> {
  netAmount: Money;
}

export interface ScheduleItem {
  installmentId: string;
  contractId: string;
  contractNumber: string;
  contractStatus: ContractStatus;
  paymentStatus: PaymentStatus;
  client: { id: string; displayName: string };
  seq: number;
  dueDate: string;
  amount: Money;
  paidAmount: Money;
  residual: Money;
  status: InstallmentStatus;
  daysLate: number;
}

export interface SchedulePage extends Page<ScheduleItem> {
  totals: { amount: Money; residual: Money };
}

export interface ContractPaymentSummary {
  paymentStatus: PaymentStatus;
  daysPastDue: number;
  overdueAmount: Money;
  paidAmount: Money;
  residualAmount: Money;
  nextDue: { dueDate: string; amount: Money } | null;
  canRecord: boolean;
}

export type SuspensionReason = 'MOROSITA' | 'RICHIESTA_CLIENTE' | 'ALTRO';

export interface DunningNoticeItem {
  id: string;
  level: number;
  /** Canale previsto; `sentVia` è quello usato (la PEC arriva in Fase 6). */
  channel: 'EMAIL' | 'PEC';
  sentVia: 'EMAIL' | 'PEC';
  templateCode: string;
  installment: { id: string; seq: number; dueDate: string };
  daysPastDue: number;
  overdueAmount: Money;
  email: { id: string; status: string; to: string | null; error: string | null } | null;
  /** Fase 6: la PEC del sollecito, se inviato via PEC. */
  pec?: { id: string; status: PecStatus; to: string[]; error: string | null } | null;
  /** 13c: il messaggio WhatsApp mandato insieme, se il cliente ha dato il consenso. */
  whatsapp?: { id: string; conversationId: string; status: WhatsappMessageStatus; error: string | null } | null;
  createdAt: string;
}

export interface JobRunItem {
  id: string;
  job: string;
  runDate: string;
  trigger: 'AUTOMATICO' | 'MANUALE';
  status: 'IN_CORSO' | 'COMPLETATO' | 'ERRORE';
  startedAt: string;
  finishedAt: string | null;
  summary: { contracts: number; statusChanged: number; suspended: number; resumed: number; reminders: number; errors: number } | null;
  error: string | null;
  triggeredBy: Ref | null;
}

export interface ReschedulePayload {
  planMode: PlanMode;
  planDurationMonths?: number | null;
  planCustomAmounts?: Money[] | null;
  firstDueDate: string;
}

export interface ReschedulePreviewResponse {
  residualAmount: Money;
  residual: { contractServiceId: string; description: string; residualAmount: Money; openInstallments: number }[];
  replacedInstallments: number;
  preview: PlanPreview;
}

export interface RescheduleResult {
  planId: string;
  version: number;
  documentId: string;
  email: { id: string; status: EmailStatus; to: string | null; error: string | null } | null;
}

// ── Fase 6: PEC ──

export type PecDirection = 'OUT' | 'IN';
export type PecStatus = 'IN_CODA' | 'INVIATA' | 'ACCETTATA' | 'CONSEGNATA' | 'ERRORE' | 'RICEVUTA' | 'DA_CLASSIFICARE';
export type PecCorrelation = 'RISPOSTA' | 'CODICE' | 'MITTENTE' | 'CODICE_FISCALE' | 'MANUALE' | 'NUMERO_PRATICA' | 'MITTENTE_CLIENTE';

export interface PecItem {
  id: string;
  direction: PecDirection;
  status: PecStatus;
  token: string | null;
  subject: string;
  from: string | null;
  to: string[];
  client: { id: string; name: string; code: string } | null;
  contract: { id: string; number: string } | null;
  positionId: string | null;
  lender: { id: string; name: string } | null;
  department: Department | null;
  correlation: PecCorrelation | null;
  expectsReplyBy: string | null;
  replied: boolean;
  replyToId: string | null;
  attachments: number;
  sentAt: string | null;
  acceptedAt: string | null;
  deliveredAt: string | null;
  receivedAt: string | null;
  readAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface PecAttachmentItem {
  id: string;
  filename: string;
  mime: string;
  size: number;
  documentId: string | null;
  /** Tipo riconosciuto dal nome del file, proposto allo smistamento. */
  suggestedTypeId?: string | null;
  /** Catalogazione del documento nato dall'allegato (null finché non è importato). */
  document?: {
    type: { id: string; name: string } | null;
    contract: { id: string; number: string } | null;
    position: { id: string; code: string; positionNumber: string } | null;
    status: DocumentStatus;
  } | null;
}

/** Tipo e collocazione di un documento del cliente (null = togli). */
export interface DocumentPlacement {
  typeId?: string | null;
  contractId?: string | null;
  positionId?: string | null;
}

/** Documento nella scheda cliente: con il contratto e la posizione a cui è collegato. */
export interface ClientDocumentItem extends DocumentItem {
  contract: { id: string; number: string } | null;
  position: { id: string; code: string; positionNumber: string; lenderName: string } | null;
}

export interface PecDetail extends PecItem {
  text: string | null;
  messageId: string | null;
  hasRaw: boolean;
  attachmentList: PecAttachmentItem[];
  /** Corpo HTML (se il mittente l'ha inviato). */
  html?: string | null;
  receipts: { id: string; kind: string; recipient: string | null; errorText: string | null; occurredAt: string }[];
  thread: { id: string; direction: PecDirection; subject: string; status: PecStatus; at: string }[];
}

export interface PecSummary {
  toClassify: number;
  unread: number;
  overdue: number;
  failed: number;
  lastCheckAt: string | null;
  lastError: string | null;
  fake: boolean;
}

export interface PecQuery extends PageQuery {
  direction?: PecDirection;
  status?: PecStatus;
  clientId?: string;
  contractId?: string;
  positionId?: string;
  unread?: boolean;
  overdue?: boolean;
}

export interface SendPecPayload {
  to?: string[];
  lenderId?: string;
  contractId?: string;
  positionId?: string;
  subject: string;
  text: string;
  attachmentDocumentIds?: string[];
  expectsReply?: boolean;
  replyToId?: string;
}

export interface PollResult {
  accounts: number;
  messages: number;
  receipts: number;
  ignored: number;
  errors: string[];
}

// ── Automazioni PEC ──

export type PecAutomationTrigger = 'FASE' | 'STATO';
export type PecAutomationTargetKind = 'CREDITORI_POSIZIONI' | 'TIPO_CREDITORE' | 'CREDITORE';
export type PecAutomationRunStatus = 'IN_CODA' | 'SALTATA' | 'ERRORE';

export interface PecTemplateOption {
  code: string;
  name: string;
  subject: string | null;
}

export interface PecAutomationTarget {
  id?: string;
  kind: PecAutomationTargetKind;
  lenderKind: LenderKind | null;
  lender?: { id: string; name: string } | null;
  lenderId?: string | null;
  templateCode: string | null;
}

export interface PecAutomation {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  triggerKind: PecAutomationTrigger;
  triggerValue: string;
  department: Department;
  templateCode: string | null;
  expectsReply: boolean;
  attachmentTypeIds: string[];
  targets: PecAutomationTarget[];
  stats: { queued: number; skipped: number; errors: number; lastRunAt: string | null };
  createdAt: string;
  updatedAt: string;
}

export interface PecAutomationPayload {
  name: string;
  description: string | null;
  active: boolean;
  triggerKind: PecAutomationTrigger;
  triggerValue: string;
  department: Department;
  templateCode: string | null;
  expectsReply: boolean;
  attachmentTypeIds: string[];
  targets: { kind: PecAutomationTargetKind; lenderKind?: LenderKind | null; lenderId?: string | null; templateCode?: string | null }[];
}

export interface PlannedPec {
  lender: { id: string; name: string; kind: LenderKind; pec: string | null; slaDays: number };
  positions: { id: string; code: string; positionNumber: string }[];
  textSource: 'DESTINATARIO' | 'CREDITORE' | 'PREDEFINITO' | null;
  templateCode: string | null;
  templateName: string | null;
  subject: string | null;
  html: string | null;
  attachments: { id: string; filename: string }[];
  status: 'DA_INVIARE' | 'SALTATA' | 'ERRORE';
  reason: string | null;
}

export interface PecAutomationRun {
  id: string;
  automation: { id: string; name: string };
  contract: { id: string; number: string };
  client: { id: string; name: string };
  lender: { id: string; name: string } | null;
  pec: { id: string; status: PecStatus } | null;
  status: PecAutomationRunStatus;
  templateCode: string | null;
  reason: string | null;
  manual: boolean;
  createdAt: string;
}

// ── Fase 7: lavorazioni con tempo ──

export interface ActivityType {
  id: string;
  code: string;
  name: string;
  /** null = vale per tutti i reparti. */
  department: Department | null;
  active: boolean;
  sortOrder: number;
}

export interface WorkLog {
  id: string;
  client: { id: string; name: string };
  contract: { id: string; number: string } | null;
  position: { id: string; code: string; positionNumber: string } | null;
  department: Department;
  activityType: { id: string; name: string };
  description: string | null;
  user: { id: string; name: string };
  startedAt: string;
  endedAt: string | null;
  /** null finché il timer è in corso. */
  minutes: number | null;
  running: boolean;
  canEdit: boolean;
  legalCase?: { id: string; code: string } | null;
  legalWork?: { id: string; title: string } | null;
}

export interface WorkLogPage extends Page<WorkLog> {
  totalMinutes: number;
}

/** Dove si lavora: posizione, contratto, solo cliente, pratica legale o sua lavorazione. */
export interface WorkScope {
  clientId?: string;
  contractId?: string;
  positionId?: string;
  legalCaseId?: string;
  legalWorkId?: string;
}

/** Contatori delle posizioni per il menu. */
export interface PositionCounters {
  /** Decadute in attesa che il legale le prenda in carico. */
  toLegal: number;
}

// ── Fase 8: legale ──

export type LegalCaseStatus = 'APERTA' | 'IN_CORSO' | 'CHIUSA';

export interface LegalCaseListItem {
  id: string;
  code: string;
  title: string;
  status: LegalCaseStatus;
  client: { id: string; code: string; displayName: string };
  assignedUser: Ref | null;
  positionCount: number;
  totalDebt: Money;
  openedAt: string;
  closedAt: string | null;
}

export interface LegalCaseDetail extends LegalCaseListItem {
  notes: string | null;
  createdBy: Ref | null;
  positions: PositionListItem[];
  history: {
    id: string;
    position: { id: string; code: string; positionNumber: string; lenderName: string };
    addedAt: string;
    addedBy: Ref | null;
    removedAt: string | null;
    removedBy: Ref | null;
    removalReason: string | null;
  }[];
}

export type LegalWorkStatus = 'DA_FARE' | 'IN_CORSO' | 'COMPLETATA' | 'ANNULLATA';

export interface LegalWorkItem {
  id: string;
  legalCase: { id: string; code: string; title: string; status: LegalCaseStatus };
  client: { id: string; name: string };
  position: { id: string; code: string; positionNumber: string } | null;
  type: { id: string; name: string };
  title: string;
  description: string | null;
  status: LegalWorkStatus;
  dueDate: string | null;
  /** Aperta e con scadenza passata. */
  overdue: boolean;
  assignee: Ref | null;
  completedAt: string | null;
  outcome: string | null;
  /** Tempo registrato sulla lavorazione. */
  minutes: number;
  createdBy: Ref | null;
  createdAt: string;
}

export interface LegalWorkType {
  id: string;
  code: string;
  name: string;
  /** Giorni proposti per la scadenza; null = nessuna. */
  defaultDueDays: number | null;
  active: boolean;
  sortOrder: number;
}

// ── Fase 8c: proposte ──

export type ProposalKind = 'SALDO_STRALCIO' | 'PIANO_RIENTRO' | 'RINEGOZIAZIONE' | 'SOSPENSIONE' | 'ALTRO';
export type ProposalStatus = 'BOZZA' | 'INVIATA' | 'RICEVUTA' | 'CONTROPROPOSTA' | 'ACCETTATA' | 'RIFIUTATA' | 'SCADUTA' | 'RITIRATA';

export interface ProposalItem {
  id: string;
  code: string;
  client: { id: string; name: string };
  legalCase: { id: string; code: string } | null;
  recipient: { id: string; name: string; kind: string; pec: string | null; slaDays: number };
  /** 1 = prima proposta della trattativa. */
  seq: number;
  parentId: string | null;
  /** Controproposta ricevuta dal creditore. */
  fromCreditor: boolean;
  kind: ProposalKind;
  totalDebt: Money;
  amount: Money;
  /** Stralcio % sul debito, es. "62.50". */
  writeOffPercent: string;
  installments: number | null;
  installmentAmount: Money | null;
  firstDueDate: string | null;
  validUntil: string | null;
  conditions: string | null;
  status: ProposalStatus;
  createdBy: Ref | null;
  createdAt: string;
  sentAt: string | null;
  answeredAt: string | null;
  agreedAmount: Money | null;
  outcomeNotes: string | null;
  document: { id: string; filename: string } | null;
  pec: { id: string; status: string } | null;
  positions: {
    id: string;
    code: string;
    positionNumber: string;
    status: PositionStatus;
    lenderName: string;
    debtAmount: Money;
    proposedAmount: Money | null;
    finalAmount: Money | null;
  }[];
}

// ── Agenda (Fase 9) ──

export type AgendaStatus = 'APERTA' | 'COMPLETATA' | 'ANNULLATA';
export type AgendaPriority = 'BASSA' | 'NORMALE' | 'ALTA';
export type AgendaRule = 'PEC_SENZA_RISPOSTA' | 'DOCUMENTO_MANCANTE' | 'RATA_ACCORDO' | 'LAVORAZIONE_LEGALE';

export interface AgendaTaskItem {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  dueTime: string | null;
  priority: AgendaPriority;
  status: AgendaStatus;
  overdue: boolean;
  assignee: { id: string; name: string } | null;
  department: Department | null;
  client: { id: string; code: string; name: string } | null;
  contract: { id: string; number: string } | null;
  position: { id: string; code: string; positionNumber: string } | null;
  legalCase: { id: string; code: string } | null;
  autoRule: AgendaRule | null;
  link: string | null;
  completedAt: string | null;
  completedBy: { id: string; name: string } | null;
  outcome: string | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  canEdit: boolean;
  /** Avvisi WhatsApp dell'appuntamento (13c). */
  whatsapp: { notify: boolean; noticeSentAt: string | null; reminderSentAt: string | null };
}

export interface AgendaCounters {
  today: number;
  overdue: number;
}

// ─── Notifiche in-app (fase 9b) ──────────────────────────────────────────────

export type NotificationType =
  | 'position.accelerated'
  | 'pec.received'
  | 'documents.uploaded'
  | 'contract.signed'
  | 'contract.withdrawn'
  | 'contract.suspended'
  | 'contract.resumed'
  | 'agenda.assigned'
  | 'agenda.auto'
  | 'contract.closable'
  | 'contract.closed';

export interface NotificationItem {
  id: string;
  type: NotificationType | string;
  title: string;
  body: string | null;
  link: string | null;
  clientId: string | null;
  readAt: string | null;
  createdAt: string;
}

// ─── Scheda "Situazione" del cliente (fase 9c) ───────────────────────────────

export type SituationLight = 'VERDE' | 'GIALLO' | 'ROSSO' | 'GRIGIO';

export interface SituationSignal {
  light: SituationLight;
  /** Motivi in ordine di gravità. */
  reasons: string[];
}

export interface SituationPayments {
  status: PaymentStatus;
  daysPastDue: number;
  total: Money;
  paid: Money;
  overdue: Money;
  installmentsPaid: number;
  installmentsTotal: number;
  nextInstallment: { dueDate: string; amount: Money } | null;
}

export interface SituationContract extends SituationSignal {
  id: string;
  number: string;
  phase: ContractPhase;
  status: ContractStatus;
  signedAt: string | null;
  payments: SituationPayments | null;
  documents: { required: number; received: number; missing: string[] };
}

export interface SituationPosition extends SituationSignal {
  id: string;
  code: string;
  positionNumber: string;
  contractId: string;
  lender: { id: string; name: string };
  status: PositionStatus;
  assignedDepartment: Department | null;
  initialAmount: Money;
  residualDebt: Money | null;
  finalAmount: Money | null;
  legalCase: { id: string; code: string } | null;
  lastActivity: string | null;
}

export interface ClientSituation extends SituationSignal {
  today: string;
  contracts: SituationContract[] | null;
  positions: SituationPosition[] | null;
  totals: { positions: number; open: number; closed: number; initialDebt: Money; residualDebt: Money; settled: Money } | null;
  pec: { awaitingReply: number; overdue: number } | null;
  legal: { openCases: number; openWorks: number; overdueWorks: number; nextWork: { title: string; dueDate: string; legalCaseId: string } | null } | null;
  time: { totalMinutes: number; last30DaysMinutes: number; byDepartment: { department: Department; minutes: number }[]; lastActivityAt: string | null } | null;
}

// Fase 10a: chiusura della pratica
export interface ClosurePosition {
  id: string;
  code: string;
  positionNumber: string;
  lender: string;
  status: PositionStatus;
  outcome: ClosureOutcome | null;
  initialAmount: Money;
  finalAmount: Money | null;
  saving: Money | null;
  savingPct: number | null;
  closedAt: string | null;
}

export interface ClosureSummary {
  contractId: string;
  number: string;
  client: { id: string; code: string; displayName: string };
  phase: ContractPhase;
  status: ContractStatus;
  signedAt: string | null;
  closedAt: string | null;
  closedBy: { id: string; name: string } | null;
  closureNotes: string | null;
  documentId: string | null;
  durationDays: number | null;
  durationLabel: string | null;
  canClose: boolean;
  blockers: string[];
  warnings: string[];
  positions: ClosurePosition[];
  totals: { positions: number; defined: number; initialDebt: Money; definedAmount: Money; saving: Money; savingPct: number };
  time: { totalMinutes: number; byDepartment: { department: Department; minutes: number }[] };
  activities: { name: string; count: number; minutes: number }[];
  legalWorks: { title: string; type: string; completedAt: string | null; outcome: string | null }[];
  fees: { total: Money; paid: Money; residual: Money };
}

// Fase 10b: reportistica
export type ReportKey =
  | 'pipeline'
  | 'pec_sla'
  | 'proposals'
  | 'savings'
  | 'productivity'
  | 'payments'
  | 'revenue'
  | 'collections'
  // Fase 10e
  | 'case_trend'
  | 'stalled'
  | 'case_departments'
  | 'position_states'
  | 'phase_times'
  | 'workload'
  | 'service_levels';
/** Filtri dei report (10e). */
export type ReportFilterKey = 'days' | 'department' | 'phase' | 'state';
export interface ReportFilter {
  key: ReportFilterKey;
  label: string;
  /** `''` = tutti. */
  default: string;
  options: { value: string; label: string }[];
}
export type ReportColumnKind = 'text' | 'int' | 'money' | 'percent' | 'date' | 'minutes';
export type ReportCell = string | number | null;

export interface ReportInfo {
  key: ReportKey;
  title: string;
  description: string;
  usesPeriod: boolean;
  area: string;
  /** Filtri del report (10e). */
  filters?: ReportFilter[];
}

/** Voce del catalogo dei report (10d): con il preferito dell'utente. */
export interface ReportCatalogItem extends ReportInfo {
  favorite: boolean;
}

export interface ReportResult extends ReportInfo {
  period: { from: string; to: string } | null;
  /** Filtri applicati (10e). */
  applied?: Partial<Record<ReportFilterKey, string>>;
  generatedAt: string;
  kpis: { label: string; value: ReportCell; kind: ReportColumnKind; hint?: string }[];
  columns: { key: string; label: string; kind: ReportColumnKind }[];
  rows: Record<string, ReportCell>[];
  totals: Record<string, ReportCell> | null;
  chart: { label: string; value: string } | null;
}

/** Aliquota IVA storicizzata (D32): vale da `validFrom` fino alla successiva. */
export interface VatRate {
  id: string;
  rate: string;
  validFrom: string;
  notes: string | null;
  createdAt: string;
  createdBy: string | null;
  current: boolean;
  deletable: boolean;
}

/** Fase 10d: risultati del consulente nella scrivania (solo contratti attivi, netti senza IVA). */
export interface PerformanceFigures {
  revenueNet: Money;
  revenueGross: Money;
  contracts: number;
  amendments: number;
  collectedNet: Money;
  collectedGross: Money;
  payments: number;
}

export interface ConsultantPerformance {
  month: string;
  current: PerformanceFigures;
  previous: PerformanceFigures & { month: string };
  ranking: { position: number; of: number } | null;
}

/** Stato della cifratura dei segreti (D35): `GET /settings/encryption`. */
export interface EncryptionStatus {
  keyId: string;
  developmentKey: boolean;
  previousKeys: number;
  pending: { mailAccounts: number; mfa: number; telephony?: number; whatsapp?: number };
  unreadable: { mailAccounts: number; mfa: number; telephony?: number; whatsapp?: number };
}

/** Conservazione dei dati (D36). */
export interface RetentionCandidate {
  id: string;
  code: string;
  name: string;
  everSigned: boolean;
  referenceDate: string;
  retainUntil: string;
  documents: number;
}

export interface RetentionCheck {
  clientId: string;
  anonymized: boolean;
  canAnonymize: boolean;
  blockers: string[];
  retainUntil: string | null;
  retentionExpired: boolean;
  documents: number;
}

export interface RetentionCleanup {
  notifications: number;
  emailBodies: number;
  expiredSessions: number;
  mfaFailures: number;
}

// ── Fase 12: telefonia (D37) ──

/** Voce del menu del centralino: "Per {label} premi {digit}". */
export interface TelephonyMenuItem {
  digit: string;
  department: Department;
  label: string;
}

export interface TelephonyConfig {
  accountSid: string | null;
  apiKeySid: string | null;
  apiKeySecretSet: boolean;
  authTokenSet: boolean;
  twimlAppSid: string | null;
  complete: boolean;
  webhooks: { incoming: string; status: string; outgoing: string };
}

export interface TelephonyConfigUpdate {
  accountSid?: string | null;
  apiKeySid?: string | null;
  apiKeySecret?: string;
  authToken?: string;
  twimlAppSid?: string | null;
}

export interface TelephonyStatus {
  ready: boolean;
  /** `fake`: centralino simulato (sviluppo). */
  mode?: 'twilio' | 'fake';
  activityTypeCode?: string;
  enabled: boolean;
  configured: boolean;
  phoneNumber: string;
  available: boolean;
  online: Record<Department, number>;
}

export interface VoiceToken {
  token: string;
  identity: string;
  expiresInSeconds: number;
}

export type CallDirection = 'INBOUND' | 'OUTBOUND';
export type CallStatus = 'IVR' | 'RINGING' | 'IN_PROGRESS' | 'COMPLETED' | 'NO_ANSWER' | 'ABANDONED' | 'BUSY' | 'FAILED';

export interface CallSummary {
  id: string;
  callSid: string;
  direction: CallDirection;
  status: CallStatus;
  externalNumber: string;
  client: { id: string; name: string; code: string } | null;
  department: Department | null;
  user: { id: string; name: string } | null;
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  agendaTaskId: string | null;
  workLogId: string | null;
  /** Nell'elenco: cosa si è registrato a fine chiamata. */
  workLog?: { description: string | null; minutes: number } | null;
}

export interface CallsQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  direction?: CallDirection;
  /** Più esiti separati da virgola. */
  status?: string;
  department?: Department;
  userId?: string;
  clientId?: string;
  from?: string;
  to?: string;
}

export interface FakeCallState {
  callId: string;
  callSid: string;
  direction: CallDirection;
  state: 'ringing' | 'active';
  from: string;
  ringing: number;
}

// ── Fase 13: WhatsApp (D38) ──

/** Voce del menu WhatsApp: il cliente vede "{digit}. {label}", mai il nome interno del reparto. */
export interface WhatsappMenuItem {
  digit: string;
  department: Department;
  /** Titolo della voce che il cliente tocca (al più 24 caratteri). */
  label: string;
  /** Riga sotto il titolo nell'elenco (facoltativa). */
  description?: string;
}

/** Voce cliccabile mandata dal bot. */
export interface WhatsappOption {
  id: string;
  title: string;
  description?: string;
}

export interface WhatsappStatus {
  ready: boolean;
  /** meta: Cloud API ufficiale (13d); twilio: fino a 13c; fake: simulatore. */
  mode: 'meta' | 'twilio' | 'fake';
  enabled: boolean;
  senderNumber: string;
  /** Conversazioni aperte con messaggi non letti. */
  unread: { mine: number; department: number; unassigned: number };
}

export interface WhatsappConfig {
  accountConfigured: boolean;
  webhooks: { incoming: string; status: string };
  /** Cloud API di Meta (13d): i segreti non tornano mai, solo se sono impostati. */
  phoneNumberId: string | null;
  wabaId: string | null;
  accessTokenSet: boolean;
  appSecretSet: boolean;
  verifyToken: string | null;
  apiVersion: string;
  complete: boolean;
  callbackUrl: string;
}

export interface WhatsappConfigUpdate {
  phoneNumberId?: string | null;
  wabaId?: string | null;
  accessToken?: string;
  appSecret?: string;
  verifyToken?: string;
  apiVersion?: string;
}

export type WhatsappTemplateCategory = 'UTILITY' | 'MARKETING';

export type WhatsappQueue = 'mine' | 'department' | 'unassigned' | 'all';
export type WhatsappConversationStatus = 'OPEN' | 'CLOSED';
export type WhatsappMessageKind = 'INBOUND' | 'OUTBOUND' | 'BOT' | 'NOTE';
export type WhatsappMessageStatus = 'RECEIVED' | 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface WhatsappConversationsQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  queue?: WhatsappQueue;
  status?: WhatsappConversationStatus;
  department?: Department;
  clientId?: string;
}

export interface WhatsappConversation {
  id: string;
  number: string;
  profileName: string | null;
  client: { id: string; name: string; code: string } | null;
  status: WhatsappConversationStatus;
  department: Department | null;
  assignedUser: { id: string; name: string } | null;
  awaitingChoice: boolean;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: number;
  /** Fino a quando si può scrivere liberamente; null o passato: solo modelli. */
  windowOpenUntil: string | null;
}

export interface WhatsappMedia {
  id: string;
  mime: string;
  filename: string;
  size: number | null;
  available: boolean;
  document: { id: string; typeName: string | null; contractNumber: string | null; positionCode: string | null } | null;
}

export interface WhatsappMessage {
  id: string;
  kind: WhatsappMessageKind;
  status: WhatsappMessageStatus;
  body: string | null;
  user: { id: string; name: string } | null;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  errorText: string | null;
  /** Voci cliccabili del menu (messaggi del bot). */
  options: WhatsappOption[] | null;
  /** Messaggio da modello (13c). */
  template?: { id: string; name: string } | null;
  media: WhatsappMedia[];
}

export interface WhatsappTransfer {
  department?: Department;
  userId?: string;
  note?: string;
}

export interface WhatsappFakeInbound {
  from: string;
  body?: string;
  profileName?: string;
  /** Come se il cliente toccasse una voce del menu. */
  choiceId?: string;
  media?: { filename: string; mime: string; base64: string }[];
}


// ── 13c: modelli WhatsApp ──

export type WhatsappTemplatePurpose = 'MANUAL' | 'APPOINTMENT' | 'APPOINTMENT_REMINDER' | 'DUNNING';

export interface WhatsappTemplate {
  id: string;
  code: string;
  name: string;
  purpose: WhatsappTemplatePurpose;
  /** HX… del contenuto approvato su Twilio (fino a 13c, non più usato). */
  contentSid: string | null;
  /** Testo con {{1}}, {{2}}…: ogni segnaposto prende il dato in `variables` alla stessa posizione. */
  body: string;
  variables: string[];
  replyDepartment: Department | null;
  active: boolean;
  updatedAt: string;
  /** Su Meta (13d): nome, lingua, categoria; stato di approvazione (APPROVED, PENDING, REJECTED, …). */
  metaName: string | null;
  language: string;
  category: WhatsappTemplateCategory;
  metaStatus: string | null;
  metaRejectedReason: string | null;
  metaCheckedAt: string | null;
}

export type WhatsappTemplateInput = Omit<WhatsappTemplate, 'id' | 'updatedAt' | 'metaStatus' | 'metaRejectedReason' | 'metaCheckedAt'>;

export interface WhatsappTemplateVariable {
  key: string;
  label: string;
}

export interface WhatsappTemplatePreview {
  values: Record<string, string>;
  text: string;
  problem: string | null;
}

export interface WhatsappTemplateSent {
  conversationId: string;
  messageId: string;
  /** Null se, dopo l'invio, la conversazione non è più visibile a chi ha inviato (es. va a un altro reparto). */
  conversation: WhatsappConversation | null;
}
