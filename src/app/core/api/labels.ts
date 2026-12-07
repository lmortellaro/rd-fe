import type {
  CallStatus,
  AgendaPriority,
  AgendaRule,
  AgendaStatus,
  AmendmentStatus,
  SuspensionReason,
  ClosureOutcome,
  ContractPhase,
  ContractStatus,
  Department,
  DocumentSource,
  DocumentTemplateKind,
  GuaranteeType,
  InstallmentStatus,
  LenderKind,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  PecCorrelation,
  PecStatus,
  Permission,
  PlanMode,
  PlanReason,
  PlanStatus,
  PositionStatus,
  ProductType,
  SignatureStatus,
  LegalCaseStatus,
  LegalWorkStatus,
  ProposalKind,
  ProposalStatus,
} from './models';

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
  sign: 'Firma',
  cancel: 'Annullamento',
  status: 'Cambio stato',
  'replace-services': 'Modifica servizi',
  'add-guarantor': 'Aggiunta garante',
  'remove-guarantor': 'Rimozione garante',
  'assign-agency': 'Affidamento a recupero',
  'end-agency': 'Fine affidamento',
  'grant-defaults': 'Permessi di default',
  'edit-pages': 'Modifica pagine',
  send: 'Invio',
  resend: 'Reinvio',
  classify: 'Smistamento',
  catalog: 'Catalogazione',
  run: 'Esecuzione manuale',
  'mfa-enable': 'Attivazione due fattori',
  'mfa-disable': 'Disattivazione due fattori',
  'mfa-recovery-codes': 'Nuovi codici di recupero',
  'reset-mfa': 'Azzeramento due fattori',
  'rotate-keys': 'Rotazione chiave di cifratura',
  anonymize: 'Anonimizzazione',
  cleanup: 'Pulizia dati tecnici',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  client: 'Cliente',
  lender: 'Finanziaria',
  user: 'Utente',
  role: 'Ruolo',
  auth: 'Autenticazione',
  contract: 'Contratto',
  contract_amendment: 'Integrazione',
  position: 'Posizione',
  service_catalog: 'Catalogo servizi',
  pec: 'PEC',
  pec_automation: 'Automazione PEC',
  document: 'Documento',
  settings: 'Impostazioni',
  retention: 'Conservazione dati',
  telephony: 'Centralino',
};

export const PEC_AUTOMATION_TARGET_LABELS: Record<'CREDITORI_POSIZIONI' | 'TIPO_CREDITORE' | 'CREDITORE', string> = {
  CREDITORI_POSIZIONI: 'Creditori delle posizioni del contratto',
  TIPO_CREDITORE: 'Tutti i creditori di un tipo',
  CREDITORE: 'Un creditore preciso',
};
export const PEC_AUTOMATION_RUN_LABELS: Record<'IN_CODA' | 'SALTATA' | 'ERRORE', string> = { IN_CODA: 'Inviata', SALTATA: 'Saltata', ERRORE: 'Errore' };
export const PEC_AUTOMATION_RUN_SEVERITY: Record<'IN_CODA' | 'SALTATA' | 'ERRORE', 'success' | 'warn' | 'danger'> = { IN_CODA: 'success', SALTATA: 'warn', ERRORE: 'danger' };
export const PEC_TEXT_SOURCE_LABELS: Record<'DESTINATARIO' | 'CREDITORE' | 'PREDEFINITO', string> = {
  DESTINATARIO: 'Testo del destinatario',
  CREDITORE: 'Testo del creditore',
  PREDEFINITO: 'Testo predefinito',
};

export type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

export const CONTRACT_PHASE_LABELS: Record<ContractPhase, string> = {
  BOZZA: 'Bozza',
  IN_FIRMA: 'In firma',
  ONBOARDING: 'Onboarding',
  LAVORAZIONE: 'Lavorazione',
  CHIUSA: 'Chiusa',
};
export const CONTRACT_PHASE_SEVERITY: Record<ContractPhase, Severity> = {
  BOZZA: 'secondary',
  IN_FIRMA: 'warn',
  ONBOARDING: 'info',
  LAVORAZIONE: 'info',
  CHIUSA: 'success',
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  ATTIVO: 'Attivo',
  SOSPESO: 'Sospeso',
  RECEDUTO: 'Receduto',
  ANNULLATO: 'Annullato',
};
export const CONTRACT_STATUS_SEVERITY: Record<ContractStatus, Severity> = {
  ATTIVO: 'success',
  SOSPESO: 'danger',
  RECEDUTO: 'contrast',
  ANNULLATO: 'secondary',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  NESSUNA_SCADENZA: 'Nessuna scadenza',
  REGOLARE: 'In regola',
  IN_RITARDO: 'In ritardo',
  MAI_PAGATO: 'Mai pagato',
  INSOLVENTE: 'Non sta pagando',
};
export const PAYMENT_STATUS_SEVERITY: Record<PaymentStatus, Severity> = {
  NESSUNA_SCADENZA: 'secondary',
  REGOLARE: 'success',
  IN_RITARDO: 'warn',
  MAI_PAGATO: 'danger',
  INSOLVENTE: 'danger',
};

export const PLAN_MODE_LABELS: Record<PlanMode, string> = {
  PER_SERVIZIO: 'Per servizio (rate decrescenti)',
  COSTANTE: 'Rata costante',
  PERSONALIZZATO: 'Personalizzato',
};
export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  BOZZA: 'Bozza',
  ATTIVO: 'Attivo',
  SOSTITUITO: 'Sostituito',
  ANNULLATO: 'Annullato',
};
export const PLAN_REASON_LABELS: Record<PlanReason, string> = {
  ORIGINALE: 'Piano originale',
  INTEGRAZIONE: 'Integrazione',
  RIPIANIFICAZIONE: 'Ripianificazione',
};
export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  DA_PAGARE: 'Da pagare',
  PARZIALE: 'Parziale',
  PAGATA: 'Pagata',
  SCADUTA: 'Scaduta',
  SOSTITUITA: 'Sostituita',
  ANNULLATA: 'Annullata',
};
export const INSTALLMENT_STATUS_SEVERITY: Record<InstallmentStatus, Severity> = {
  DA_PAGARE: 'secondary',
  PARZIALE: 'warn',
  PAGATA: 'success',
  SCADUTA: 'danger',
  SOSTITUITA: 'contrast',
  ANNULLATA: 'contrast',
};
export const AMENDMENT_STATUS_LABELS: Record<AmendmentStatus, string> = {
  BOZZA: 'Bozza',
  IN_FIRMA: 'In firma',
  FIRMATA: 'Firmata',
  ANNULLATA: 'Annullata',
};

export const POSITION_STATUS_LABELS: Record<PositionStatus, string> = {
  APERTA: 'Aperta',
  IN_LAVORAZIONE: 'In lavorazione',
  DECADUTA: 'Decaduta',
  AL_LEGALE: 'Al legale',
  IN_TRATTATIVA: 'In trattativa',
  ACCORDO: 'Accordo',
  CHIUSA: 'Chiusa',
};
export const POSITION_STATUS_SEVERITY: Record<PositionStatus, Severity> = {
  APERTA: 'secondary',
  IN_LAVORAZIONE: 'info',
  DECADUTA: 'danger',
  AL_LEGALE: 'warn',
  IN_TRATTATIVA: 'warn',
  ACCORDO: 'info',
  CHIUSA: 'success',
};
export const CLOSURE_OUTCOME_LABELS: Record<ClosureOutcome, string> = {
  SALDATA: 'Saldata',
  STRALCIATA: 'Saldo e stralcio',
  RISTRUTTURATA: 'Ristrutturata',
  NON_RISOLTA: 'Non risolta',
  ESCLUSA: 'Esclusa dalla pratica',
};
export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  PRESTITO: 'Prestito personale',
  CESSIONE_QUINTO: 'Cessione del quinto',
  DELEGAZIONE: 'Delegazione di pagamento',
  MUTUO: 'Mutuo',
  CARTA_REVOLVING: 'Carta revolving',
  FIDO: 'Fido / scoperto',
  LEASING: 'Leasing',
  ALTRO: 'Altro',
};
export const GUARANTEE_TYPE_LABELS: Record<GuaranteeType, string> = {
  FIDEIUSSIONE: 'Fideiussione',
  COOBBLIGATO: 'Coobbligato',
  GARANZIA_REALE: 'Garanzia reale',
  ALTRO: 'Altro',
};

export const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));

export type PermissionLabelMap = Record<Permission, string>;

// Fase 3
export const TEMPLATE_KIND_LABELS: Record<DocumentTemplateKind, string> = {
  CONTRATTO: 'Contratto',
  INTEGRAZIONE: 'Integrazione',
  PROPOSTA: 'Proposta',
  PIANO_RATEALE: 'Piano rateale',
  EMAIL: 'Email',
  PEC: 'PEC',
  RIEPILOGO_CHIUSURA: 'Riepilogo chiusura',
};

export const SIGNATURE_STATUS_LABELS: Record<SignatureStatus, string> = {
  ATTIVA: 'In attesa di firma',
  FIRMATA: 'Firmata',
  ANNULLATA: 'Annullata',
  SCADUTA: 'Scaduta',
  BLOCCATA: 'Bloccata (tentativi esauriti)',
};

export const SIGNATURE_STATUS_SEVERITY: Record<SignatureStatus, Severity> = {
  ATTIVA: 'info',
  FIRMATA: 'success',
  ANNULLATA: 'secondary',
  SCADUTA: 'warn',
  BLOCCATA: 'danger',
};

export const DOCUMENT_SOURCE_LABELS: Record<DocumentSource, string> = {
  UPLOAD: 'Caricato',
  EMAIL: 'Email',
  PEC: 'PEC',
  GENERATO: 'Generato',
  FIRMA: 'Firmato (OTP)',
  WHATSAPP: 'WhatsApp',
};

export const MAIL_ACCOUNT_KIND_LABELS: Record<'SMTP' | 'PEC', string> = { SMTP: 'Email', PEC: 'PEC' };
export const MAIL_ACCOUNT_PURPOSE_LABELS: Record<'DEFAULT' | 'LEGALE' | 'AMMINISTRAZIONE', string> = {
  DEFAULT: 'Generale',
  LEGALE: 'Reparto legale',
  AMMINISTRAZIONE: 'Amministrazione',
};

export const DOCUMENT_STATUS_LABELS: Record<'RICEVUTO' | 'VALIDATO' | 'RIFIUTATO', string> = {
  RICEVUTO: 'Da verificare',
  VALIDATO: 'Validato',
  RIFIUTATO: 'Rifiutato',
};
export const DOCUMENT_STATUS_SEVERITY: Record<'RICEVUTO' | 'VALIDATO' | 'RIFIUTATO', 'warn' | 'success' | 'danger'> = {
  RICEVUTO: 'warn',
  VALIDATO: 'success',
  RIFIUTATO: 'danger',
};
export const DOCUMENT_REQUEST_STATUS_LABELS: Record<'RICHIESTO' | 'RICEVUTO' | 'VALIDATO', string> = {
  RICHIESTO: 'Da ricevere',
  RICEVUTO: 'Da verificare',
  VALIDATO: 'Validato',
};
export const DOCUMENT_REQUEST_STATUS_SEVERITY: Record<'RICHIESTO' | 'RICEVUTO' | 'VALIDATO', 'secondary' | 'warn' | 'success'> = {
  RICHIESTO: 'secondary',
  RICEVUTO: 'warn',
  VALIDATO: 'success',
};

export const EMAIL_STATUS_LABELS: Record<'IN_CODA' | 'INVIATA' | 'ERRORE', string> = {
  IN_CODA: 'In invio',
  INVIATA: 'Inviata',
  ERRORE: 'Non inviata',
};

export const EMAIL_STATUS_SEVERITY: Record<'IN_CODA' | 'INVIATA' | 'ERRORE', 'info' | 'success' | 'danger'> = {
  IN_CODA: 'info',
  INVIATA: 'success',
  ERRORE: 'danger',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BONIFICO: 'Bonifico',
  SDD: 'Addebito SDD',
  CARTA: 'Carta',
  CONTANTI: 'Contanti',
  ALTRO: 'Altro',
};
export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  PAGAMENTO: 'Incasso',
  RIMBORSO: 'Rimborso',
};

export const SUSPENSION_REASON_LABELS: Record<SuspensionReason, string> = {
  MOROSITA: 'Mancati pagamenti',
  RICHIESTA_CLIENTE: 'Richiesta del cliente',
  ALTRO: 'Altro motivo',
};

export const PEC_STATUS_LABELS: Record<PecStatus, string> = {
  IN_CODA: 'In coda',
  INVIATA: 'Inviata',
  ACCETTATA: 'Accettata',
  CONSEGNATA: 'Consegnata',
  ERRORE: 'Errore',
  RICEVUTA: 'Ricevuta',
  DA_CLASSIFICARE: 'Da smistare',
};
export const PEC_STATUS_SEVERITY: Record<PecStatus, Severity> = {
  IN_CODA: 'secondary',
  INVIATA: 'info',
  ACCETTATA: 'info',
  CONSEGNATA: 'success',
  ERRORE: 'danger',
  RICEVUTA: 'success',
  DA_CLASSIFICARE: 'warn',
};
export const PEC_CORRELATION_LABELS: Record<PecCorrelation, string> = {
  RISPOSTA: 'Risposta a una nostra PEC',
  CODICE: 'Codice pratica nell\'oggetto',
  MITTENTE: 'Mittente (creditore con una sola pratica aperta)',
  CODICE_FISCALE: 'Codice fiscale nel testo',
  MANUALE: 'Smistata a mano',
  NUMERO_PRATICA: 'Numero di contratto o di pratica nel testo',
  MITTENTE_CLIENTE: 'Mittente (PEC o email del cliente)',
};
export const PEC_RECEIPT_LABELS: Record<string, string> = {
  ACCETTAZIONE: 'Accettazione',
  NON_ACCETTAZIONE: 'Non accettazione',
  PRESA_IN_CARICO: 'Presa in carico',
  CONSEGNA: 'Avvenuta consegna',
  MANCATA_CONSEGNA: 'Mancata consegna',
  PREAVVISO_MANCATA_CONSEGNA: 'Preavviso di mancata consegna',
  ALTRO: 'Altra ricevuta',
};

export const LEGAL_CASE_STATUS_LABELS: Record<LegalCaseStatus, string> = {
  APERTA: 'Aperta',
  IN_CORSO: 'In corso',
  CHIUSA: 'Chiusa',
};

export const LEGAL_CASE_STATUS_SEVERITY: Record<LegalCaseStatus, Severity> = {
  APERTA: 'info',
  IN_CORSO: 'warn',
  CHIUSA: 'secondary',
};

export const LEGAL_WORK_STATUS_LABELS: Record<LegalWorkStatus, string> = {
  DA_FARE: 'Da fare',
  IN_CORSO: 'In corso',
  COMPLETATA: 'Completata',
  ANNULLATA: 'Annullata',
};

export const LEGAL_WORK_STATUS_SEVERITY: Record<LegalWorkStatus, Severity> = {
  DA_FARE: 'info',
  IN_CORSO: 'warn',
  COMPLETATA: 'success',
  ANNULLATA: 'secondary',
};

export const PROPOSAL_KIND_LABELS: Record<ProposalKind, string> = {
  SALDO_STRALCIO: 'Saldo e stralcio',
  PIANO_RIENTRO: 'Piano di rientro',
  RINEGOZIAZIONE: 'Rinegoziazione',
  SOSPENSIONE: 'Sospensione dei pagamenti',
  ALTRO: 'Altro',
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  BOZZA: 'Bozza',
  INVIATA: 'In attesa di risposta',
  RICEVUTA: 'Da valutare',
  CONTROPROPOSTA: 'Controproposta',
  ACCETTATA: 'Accettata',
  RIFIUTATA: 'Rifiutata',
  SCADUTA: 'Scaduta',
  RITIRATA: 'Ritirata',
};

export const PROPOSAL_STATUS_SEVERITY: Record<ProposalStatus, Severity> = {
  BOZZA: 'secondary',
  INVIATA: 'info',
  RICEVUTA: 'warn',
  CONTROPROPOSTA: 'contrast',
  ACCETTATA: 'success',
  RIFIUTATA: 'danger',
  SCADUTA: 'secondary',
  RITIRATA: 'secondary',
};

// ── Agenda (Fase 9) ──

export const AGENDA_STATUS_LABELS: Record<AgendaStatus, string> = {
  APERTA: 'Da fare',
  COMPLETATA: 'Fatta',
  ANNULLATA: 'Annullata',
};

export const AGENDA_PRIORITY_LABELS: Record<AgendaPriority, string> = {
  ALTA: 'Alta',
  NORMALE: 'Normale',
  BASSA: 'Bassa',
};

export const AGENDA_RULE_LABELS: Record<AgendaRule, string> = {
  PEC_SENZA_RISPOSTA: 'PEC senza risposta',
  DOCUMENTO_MANCANTE: 'Documenti mancanti',
  RATA_ACCORDO: "Rata dell'accordo",
  LAVORAZIONE_LEGALE: 'Lavorazione legale in scadenza',
};

// Fase 12
export const CALL_STATUS_LABELS: Record<CallStatus, string> = {
  IVR: 'Al menu',
  RINGING: 'Squilla',
  IN_PROGRESS: 'In corso',
  COMPLETED: 'Risposta',
  NO_ANSWER: 'Senza risposta',
  ABANDONED: 'Riagganciata',
  BUSY: 'Occupato',
  FAILED: 'Non riuscita',
};
export const CALL_STATUS_SEVERITY: Record<CallStatus, 'success' | 'info' | 'warn' | 'danger' | 'secondary'> = {
  IVR: 'info',
  RINGING: 'info',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  NO_ANSWER: 'danger',
  ABANDONED: 'danger',
  BUSY: 'warn',
  FAILED: 'secondary',
};
/** Filtro per esito: raggruppa gli stati come li pensa chi lavora. */
export const CALL_OUTCOME_OPTIONS = [
  { label: 'Risposte', value: 'COMPLETED' },
  { label: 'Perse', value: 'NO_ANSWER,ABANDONED' },
  { label: 'Occupato o non riuscite', value: 'BUSY,FAILED' },
  { label: 'In corso', value: 'IVR,RINGING,IN_PROGRESS' },
];
