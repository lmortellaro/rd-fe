import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AdminApi } from '../../core/api/admin.api';
import { ClientsApi, type ClientPayload } from '../../core/api/clients.api';
import type { ClientDetail, ClientKind, ClientListItem, UserOption } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';

const TAX_CODE = /^([A-Za-z0-9]{16}|[0-9]{11})$/;
const VAT = /^[0-9]{11}$/;

/** Data locale → 'YYYY-MM-DD' (senza conversioni di fuso). */
function toIsoDate(d: Date | null): string | null {
  if (!d) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

@Component({
  selector: 'app-client-form',
  imports: [ReactiveFormsModule, PageHeader, Button, InputText, Select, SelectButton, DatePicker, Textarea, AutoComplete, Message, ToggleSwitch],
  styles: `.toggle-row { display: flex; align-items: center; gap: 0.6rem; min-height: 2.5rem; }`,
  templateUrl: './client-form.page.html',
})
export class ClientFormPage {
  /** Presente in modifica (route `:id/modifica`). */
  readonly id = input<string>();

  private readonly api = inject(ClientsApi);
  private readonly adminApi = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly owners = signal<(UserOption & { label: string })[]>([]);
  protected readonly repSuggestions = signal<ClientListItem[]>([]);

  protected readonly kindOptions = [
    { label: 'Persona fisica', value: 'PF' as ClientKind },
    { label: 'Persona giuridica', value: 'PG' as ClientKind },
  ];
  protected readonly genderOptions = [
    { label: 'Maschio', value: 'M' },
    { label: 'Femmina', value: 'F' },
    { label: 'Non specificato', value: 'X' },
  ];

  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.group({
    kind: this.fb.nonNullable.control<ClientKind>('PF'),
    firstName: [''],
    lastName: [''],
    birthDate: this.fb.control<Date | null>(null),
    birthPlace: [''],
    gender: this.fb.control<'M' | 'F' | 'X' | null>(null),
    companyName: [''],
    vatNumber: ['', Validators.pattern(VAT)],
    legalForm: [''],
    legalRepresentative: this.fb.control<ClientListItem | { id: string; displayName: string } | null>(null),
    taxCode: ['', Validators.pattern(TAX_CODE)],
    mobile: [''],
    phone: [''],
    email: ['', Validators.email],
    pec: ['', Validators.email],
    address: [''],
    zip: [''],
    city: [''],
    province: ['', Validators.maxLength(2)],
    country: ['IT'],
    ownerUserId: this.fb.control<string | null>(null),
    notes: [''],
    whatsappConsent: this.fb.nonNullable.control(false),
  });

  protected readonly kind = signal<ClientKind>('PF');
  protected readonly today = new Date();

  constructor() {
    this.form.controls.kind.valueChanges.subscribe((k) => this.applyKind(k));
    this.applyKind('PF');
    this.adminApi.userOptions().subscribe((users) =>
      this.owners.set(users.map((u) => ({ ...u, label: `${u.lastName} ${u.firstName}` }))),
    );
    effect(() => {
      const id = this.id();
      if (id) this.api.get(id).subscribe((c) => this.fill(c));
    });
  }

  /** Validatori obbligatori diversi per persona fisica e giuridica. */
  private applyKind(kind: ClientKind) {
    this.kind.set(kind);
    const c = this.form.controls;
    const required = kind === 'PF' ? [c.firstName, c.lastName] : [c.companyName];
    const optional = kind === 'PF' ? [c.companyName] : [c.firstName, c.lastName];
    required.forEach((ctrl) => ctrl.addValidators(Validators.required));
    optional.forEach((ctrl) => ctrl.removeValidators(Validators.required));
    [...required, ...optional].forEach((ctrl) => ctrl.updateValueAndValidity({ emitEvent: false }));
  }

  private fill(c: ClientDetail) {
    this.form.controls.kind.disable({ emitEvent: false });
    this.applyKind(c.kind);
    this.form.patchValue({
      kind: c.kind,
      firstName: c.firstName ?? '',
      lastName: c.lastName ?? '',
      birthDate: c.birthDate ? new Date(`${c.birthDate}T00:00:00`) : null,
      birthPlace: c.birthPlace ?? '',
      gender: c.gender,
      companyName: c.companyName ?? '',
      vatNumber: c.vatNumber ?? '',
      legalForm: c.legalForm ?? '',
      legalRepresentative: c.legalRepresentative,
      taxCode: c.taxCode ?? '',
      mobile: c.mobile ?? '',
      phone: c.phone ?? '',
      email: c.email ?? '',
      pec: c.pec ?? '',
      address: c.address ?? '',
      zip: c.zip ?? '',
      city: c.city ?? '',
      province: c.province ?? '',
      country: c.country,
      ownerUserId: c.owner?.id ?? null,
      notes: c.notes ?? '',
      whatsappConsent: c.whatsappConsent,
    });
  }

  protected searchRep(e: AutoCompleteCompleteEvent) {
    this.api.list({ q: e.query, kind: 'PF', pageSize: 10 }).subscribe((p) => this.repSuggestions.set(p.items));
  }

  protected invalid(name: keyof typeof this.form.controls) {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const empty = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

    const common: ClientPayload = {
      taxCode: empty(v.taxCode)?.toUpperCase() ?? null,
      mobile: empty(v.mobile),
      phone: empty(v.phone),
      email: empty(v.email),
      pec: empty(v.pec),
      address: empty(v.address),
      zip: empty(v.zip),
      city: empty(v.city),
      province: empty(v.province)?.toUpperCase() ?? null,
      country: (empty(v.country) ?? 'IT').toUpperCase(),
      ownerUserId: v.ownerUserId,
      notes: empty(v.notes),
      whatsappConsent: v.whatsappConsent,
    };
    const specific: ClientPayload =
      v.kind === 'PF'
        ? {
            firstName: v.firstName!.trim(),
            lastName: v.lastName!.trim(),
            birthDate: toIsoDate(v.birthDate),
            birthPlace: empty(v.birthPlace),
            gender: v.gender,
          }
        : {
            companyName: v.companyName!.trim(),
            vatNumber: empty(v.vatNumber),
            legalForm: empty(v.legalForm),
            legalRepresentativeId: v.legalRepresentative?.id ?? null,
          };
    const body = { ...common, ...specific };

    this.saving.set(true);
    this.error.set(null);
    const id = this.id();
    const req = id ? this.api.update(id, body) : this.api.create({ ...body, kind: v.kind });
    req.subscribe({
      next: (c) => {
        this.messages.add({ severity: 'success', summary: id ? 'Cliente aggiornato' : `Cliente ${c.code} creato` });
        void this.router.navigate(['/clienti', c.id]);
      },
      error: (e) => {
        this.error.set(apiErrorMessage(e));
        this.saving.set(false);
      },
    });
  }

  protected cancel() {
    const id = this.id();
    void this.router.navigate(id ? ['/clienti', id] : ['/clienti']);
  }
}
