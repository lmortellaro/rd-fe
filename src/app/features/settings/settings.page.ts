import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputMask } from 'primeng/inputmask';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tabs, Tab, TabList, TabPanel, TabPanels } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { MAIL_ACCOUNT_KIND_LABELS, MAIL_ACCOUNT_PURPOSE_LABELS } from '../../core/api/labels';
import type { ActivityType, Department, MailAccount, MailAccountKind, SettingKey, SettingValues } from '../../core/api/models';
import { SettingsApi } from '../../core/api/settings.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';
import { DocumentCatalog } from './document-catalog';
import { ActivityCatalog } from './activity-catalog';
import { LegalWorkTypeCatalog } from './legal-work-type-catalog';
import { MailAccountDialog } from './mail-account-dialog';
import { VatRates } from './vat-rates';
import { EncryptionStatusPanel } from './encryption-status';
import { TelephonyCredentials } from './telephony-credentials';
import { TelephonySimulator } from './telephony-simulator';
import { WhatsappSimulator } from './whatsapp-simulator';
import { WhatsappTemplatesAdmin } from './whatsapp-templates-admin';
import { WhatsappApi } from '../../core/api/whatsapp.api';
import { WhatsappService } from '../../core/whatsapp/whatsapp.service';
import type { WhatsappConfig, WhatsappOption } from '../../core/api/models';
import { WhatsappOptions } from '../../shared/whatsapp-options';
import { SoftphoneService } from '../../core/telephony/softphone.service';
import { AuthService } from '../../core/auth/auth.service';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import { WorkLogsApi } from '../../core/api/work-logs.api';

export type SettingsTab = 'caselle' | 'contratti' | 'documenti' | 'pagamenti' | 'pec' | 'azienda' | 'lavorazioni' | 'iva' | 'cifratura' | 'conservazione' | 'telefonia' | 'whatsapp';

/** Chiavi salvate da ciascuna sezione (ogni sezione ha il suo "Salva"). */
const SECTION_KEYS: Record<Exclude<SettingsTab, 'caselle' | 'documenti' | 'lavorazioni' | 'iva' | 'cifratura'>, SettingKey[]> = {
  contratti: ['contracts.withdrawal_days', 'documents.upload_link_days'],
  pagamenti: [
    'payments.grace_days',
    'payments.dunning_schedule',
    'payments.auto_suspend_enabled',
    'payments.auto_suspend_after_days',
    'payments.auto_resume_on_payment',
    'payments.daily_job_time',
  ],
  pec: ['pec.default_sla_days'],
  conservazione: ['retention.client_years', 'retention.prospect_months', 'retention.technical_days'],
  telefonia: [
    'telephony.enabled',
    'telephony.phone_number',
    'telephony.greeting',
    'telephony.menu',
    'telephony.department_ring_seconds',
    'telephony.all_ring_seconds',
    'telephony.no_answer_message',
    'telephony.activity_type_code',
  ],
  whatsapp: [
    'whatsapp.enabled',
    'whatsapp.sender_number',
    'whatsapp.greeting',
    'whatsapp.menu_prompt',
    'whatsapp.menu',
    'whatsapp.menu_button',
    'whatsapp.routed_message',
    'whatsapp.invalid_choice_message',
    'whatsapp.reply_routing_days',
    'whatsapp.reminder_time',
  ],
  azienda: ['company.name', 'company.vat_number', 'company.address', 'company.email', 'company.phone', 'company.iban', 'company.email_signature'],
};

/** Impostazioni dell'amministratore: caselle email/PEC, contratti, pagamenti, PEC, dati societari. */
@Component({
  selector: 'app-settings',
  imports: [
    DatePipe,
    FormsModule,
    Button,
    Dialog,
    InputMask,
    InputNumber,
    InputText,
    Message,
    Select,
    TableModule,
    Tabs,
    Tab,
    TabList,
    TabPanel,
    TabPanels,
    Tag,
    Textarea,
    ToggleSwitch,
    PageHeader,
    MailAccountDialog,
    DocumentCatalog,
    ActivityCatalog,
    LegalWorkTypeCatalog,
    VatRates,
    EncryptionStatusPanel,
    TelephonyCredentials,
    TelephonySimulator,
    WhatsappSimulator, WhatsappTemplatesAdmin,
    WhatsappOptions,
  ],
  templateUrl: './settings.page.html',
  styles: `
    .cat-title { margin: 0 0 0.5rem; font-size: 1.05rem; }
    .cat-title + * { display: block; }
    app-activity-catalog { display: block; margin-bottom: 2rem; }
    .section { max-width: 860px; display: flex; flex-direction: column; gap: 1rem; }
    .hint { font-size: 0.85rem; }
    .row { display: flex; flex-direction: row; align-items: center; gap: 0.6rem; }
    label.row { font-weight: 400; cursor: pointer; padding-bottom: 0.6rem; }
    .actions { display: flex; justify-content: flex-end; gap: 0.5rem; flex-wrap: wrap; }
    .dunning td { vertical-align: middle; }
    .status { display: flex; flex-direction: column; gap: 0.15rem; }
    .err { color: var(--p-red-600); font-size: 0.8rem; max-width: 22rem; }
    .empty { text-align: center; padding: 2rem 1rem; }
    .empty i { font-size: 2rem; color: var(--p-surface-400); }
    .block-label { display: block; font-weight: 500; margin-bottom: 0.4rem; }
    .menu { width: 100%; border-collapse: collapse; }
    .menu th { text-align: left; font-size: 0.8rem; font-weight: 500; color: var(--p-text-muted-color); padding: 0 0.5rem 0.3rem 0; }
    .menu td { padding: 0.25rem 0.5rem 0.25rem 0; }
    .preview { margin: 0.75rem 0 0.25rem; padding: 0.6rem 0.8rem; background: var(--p-surface-50); border: 1px solid var(--p-content-border-color); border-radius: 6px; font-size: 0.9rem; }
    .preview i { color: var(--p-primary-color); margin-right: 0.35rem; }
    .section.wide { max-width: 1120px; }
    .wa-menu { display: grid; grid-template-columns: minmax(0, 1fr) 19rem; gap: 1.5rem; align-items: start; }
    @media (max-width: 1100px) { .wa-menu { grid-template-columns: minmax(0, 1fr); } }
    .phone { border: 1px solid var(--p-content-border-color); border-radius: 14px; overflow: hidden; }
    .phone-head { background: var(--p-primary-color); color: var(--p-primary-contrast-color); padding: 0.5rem 0.8rem; font-size: 0.85rem; font-weight: 500; }
    .phone-body { background: var(--p-surface-100); padding: 0.9rem; min-height: 10rem; }
    .wa-options { display: block; margin-top: 0.4rem; max-width: 92%; }
    .wa-bubble { background: var(--p-surface-0); border-radius: 10px; border-top-left-radius: 3px; padding: 0.55rem 0.75rem; white-space: pre-line; font-size: 0.9rem; line-height: 1.45; box-shadow: 0 1px 1px rgb(0 0 0 / 0.08); max-width: 92%; }
    .hooks td { padding: 0.25rem 0.75rem 0.25rem 0; vertical-align: middle; }
    .hooks td.mono { overflow-wrap: anywhere; }
    .sep { border: 0; border-top: 1px solid var(--p-content-border-color); margin: 0.5rem 0; width: 100%; }
  `,
})
export class SettingsPage {
  /** Scheda dall'URL (`/admin/impostazioni/:tab`). */
  readonly tab = input<SettingsTab | undefined>();

  private readonly api = inject(SettingsApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly phone = inject(SoftphoneService);
  private readonly workLogs = inject(WorkLogsApi);
  protected readonly departmentOptions = (Object.keys(DEPARTMENT_LABELS) as Department[]).map((value) => ({ value, label: DEPARTMENT_LABELS[value] }));
  protected readonly digitOptions = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => ({ value: d, label: d }));
  protected readonly activityTypes = signal<ActivityType[]>([]);
  protected readonly wa = inject(WhatsappService);
  protected readonly waConfig = signal<WhatsappConfig | null>(null);

  protected readonly kindLabels = MAIL_ACCOUNT_KIND_LABELS as Record<string, string>;
  protected readonly purposeLabels = MAIL_ACCOUNT_PURPOSE_LABELS as Record<string, string>;
  protected readonly channelOptions = [
    { label: 'Email', value: 'EMAIL' },
    { label: 'PEC', value: 'PEC' },
  ];

  protected readonly loaded = signal(false);
  protected readonly customized = signal<SettingKey[]>([]);
  protected form = {} as SettingValues;
  protected readonly saving = signal<SettingsTab | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly accounts = signal<MailAccount[]>([]);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<MailAccount | null>(null);
  protected readonly newKind = signal<MailAccountKind>('SMTP');
  protected readonly testing = signal<string | null>(null);
  protected testTarget: MailAccount | null = null;
  protected testOpen = false;
  protected testSendTo = '';

  constructor() {
    this.load();
    this.loadAccounts();
    if (this.auth.can('telephony.manage')) this.workLogs.types().subscribe((t) => this.activityTypes.set(t));
    if (this.auth.can('whatsapp.manage')) {
      inject(WhatsappApi).config().subscribe((c) => this.waConfig.set(c));
      this.wa.refresh();
    }
  }

  protected current(): SettingsTab {
    return this.tab() ?? 'caselle';
  }

  protected selectTab(tab: SettingsTab) {
    void this.router.navigate(['/admin/impostazioni', tab], { replaceUrl: true });
  }

  protected isCustom(key: SettingKey) {
    return this.customized().includes(key);
  }

  private load() {
    this.api.get().subscribe((s) => {
      this.form = structuredClone(s.values);
      this.customized.set(s.customized);
      this.loaded.set(true);
    });
  }

  protected save(section: Exclude<SettingsTab, 'caselle' | 'documenti' | 'lavorazioni' | 'iva' | 'cifratura'>) {
    this.error.set(null);
    const body = Object.fromEntries(SECTION_KEYS[section].map((k) => [k, this.form[k]])) as Partial<SettingValues>;
    this.saving.set(section);
    this.api.update(body).subscribe({
      next: (s) => {
        this.saving.set(null);
        this.form = structuredClone(s.values);
        this.customized.set(s.customized);
        this.messages.add({ severity: 'success', summary: 'Impostazioni salvate' });
      },
      error: (e) => {
        this.saving.set(null);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected addDunningStep() {
    const steps = this.form['payments.dunning_schedule'];
    const last = steps.at(-1)?.days ?? 0;
    steps.push({ days: last + 15, template: `SOLLECITO_${steps.length + 1}`, channel: 'EMAIL' });
  }

  protected removeDunningStep(i: number) {
    this.form['payments.dunning_schedule'].splice(i, 1);
  }

  // ── Telefonia ──

  protected addMenuItem() {
    const menu = this.form['telephony.menu'];
    const used = new Set(menu.map((i) => i.digit));
    const digit = this.digitOptions.find((d) => !used.has(d.value))?.value ?? '9';
    menu.push({ digit, department: 'ASSISTENZA', label: '' });
  }

  protected removeMenuItem(i: number) {
    this.form['telephony.menu'].splice(i, 1);
  }

  /** Anteprima di quello che sente chi chiama. */
  protected menuPreview(): string {
    const items = (this.form['telephony.menu'] ?? []).filter((i) => i.label.trim());
    return [this.form['telephony.greeting'], ...items.map((i) => `Per ${i.label.trim()} premi ${i.digit}.`)].join(' ');
  }

  // ── WhatsApp ──

  protected addWaMenuItem() {
    const menu = this.form['whatsapp.menu'];
    const used = new Set(menu.map((i) => i.digit));
    const digit = this.digitOptions.find((d) => !used.has(d.value))?.value ?? '9';
    menu.push({ digit, department: 'ASSISTENZA', label: '', description: '' });
  }

  protected removeWaMenuItem(i: number) {
    this.form['whatsapp.menu'].splice(i, 1);
  }

  /** Il messaggio che riceve il cliente alla prima scrittura (le voci sono sotto, da toccare). */
  protected waMenuPreview(): string {
    return [this.form['whatsapp.greeting'], this.form['whatsapp.menu_prompt']].filter((x) => x?.trim()).join('\n\n');
  }

  protected waOptions(): WhatsappOption[] {
    return [...(this.form['whatsapp.menu'] ?? [])]
      .filter((i) => i.label.trim())
      .sort((a, b) => a.digit.localeCompare(b.digit))
      .map((i) => ({ id: `menu-${i.digit}`, title: i.label.trim(), description: i.description?.trim() || undefined }));
  }

  /** Reparti che il cliente non può scegliere dal menu. */
  protected waHiddenDepartments(): string {
    const shown = new Set((this.form['whatsapp.menu'] ?? []).map((i) => i.department));
    return this.departmentOptions.filter((d) => !shown.has(d.value)).map((d) => d.label).join(', ');
  }

  protected copy(text: string) {
    void navigator.clipboard.writeText(text).then(() => this.messages.add({ severity: 'success', summary: 'Copiato' }));
  }

  // ── Caselle ──

  private loadAccounts() {
    this.api.mailAccounts().subscribe((a) => this.accounts.set(a));
  }

  protected openAccount(account: MailAccount | null, kind: MailAccountKind = 'SMTP') {
    this.editing.set(account);
    this.newKind.set(kind);
    this.dialogOpen.set(true);
  }

  protected accountSaved() {
    this.loadAccounts();
  }

  protected deleteAccount(account: MailAccount) {
    this.confirm.confirm({
      header: `Eliminare la casella "${account.name}"?`,
      message: 'Il gestionale non potrà più inviare da questo indirizzo. Per sospenderla soltanto, disattivala.',
      acceptLabel: 'Elimina',
      rejectLabel: 'Annulla',
      acceptButtonProps: { severity: 'danger' },
      accept: () =>
        this.api.deleteMailAccount(account.id).subscribe(() => {
          this.dialogOpen.set(false);
          this.messages.add({ severity: 'success', summary: 'Casella eliminata' });
          this.loadAccounts();
        }),
    });
  }

  protected openTest(account: MailAccount) {
    this.testTarget = account;
    this.testSendTo = '';
    this.testOpen = true;
  }

  protected runTest() {
    const account = this.testTarget;
    if (!account) return;
    this.testOpen = false;
    this.testing.set(account.id);
    this.api.testMailAccount(account.id, this.testSendTo.trim() || undefined).subscribe({
      next: (r) => {
        this.testing.set(null);
        this.messages.add(
          r.ok
            ? { severity: 'success', summary: 'Connessione riuscita', detail: r.sent ? `Messaggio di prova inviato a ${this.testSendTo}` : account.address }
            : { severity: 'error', summary: 'Connessione non riuscita', detail: r.error ?? '', life: 8000 },
        );
        this.loadAccounts();
      },
      error: (e) => {
        this.testing.set(null);
        this.messages.add({ severity: 'error', summary: 'Prova non riuscita', detail: apiErrorMessage(e) });
      },
    });
  }
}
