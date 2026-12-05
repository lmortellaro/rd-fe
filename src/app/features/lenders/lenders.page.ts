import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { Subject, debounceTime } from 'rxjs';
import { LENDER_KIND_LABELS, toOptions } from '../../core/api/labels';
import { LendersApi, type LendersQuery } from '../../core/api/lenders.api';
import type { Lender, LenderKind } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';

const KIND_SEVERITY: Record<LenderKind, 'info' | 'success' | 'warn' | 'secondary' | 'contrast'> = {
  FINANZIARIA: 'info',
  BANCA: 'success',
  RECUPERO_CREDITI: 'warn',
  SIC: 'contrast',
  ALTRO: 'secondary',
};

@Component({
  selector: 'app-lenders',
  imports: [
    FormsModule, ReactiveFormsModule, PageHeader, TableModule, Button, Dialog, InputText, InputNumber,
    Select, Textarea, Tag, IconField, InputIcon, ToggleSwitch, Message,
  ],
  templateUrl: './lenders.page.html',
  styles: `.filters { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; } .search { flex: 1; min-width: 260px; }`,
})
export class LendersPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(LendersApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  protected readonly kindLabels: Record<string, string> = LENDER_KIND_LABELS;
  protected readonly kindSeverity: Record<string, string> = KIND_SEVERITY;
  protected readonly kindOptions = toOptions(LENDER_KIND_LABELS);

  protected readonly rows = signal<Lender[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly query = signal<LendersQuery>({ page: 1, pageSize: 25 });
  protected readonly search$ = new Subject<string>();

  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<Lender | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.nonNullable.group({
    kind: this.fb.nonNullable.control<LenderKind>('FINANZIARIA', Validators.required),
    name: ['', Validators.required],
    vatNumber: ['', Validators.pattern(/^[0-9]{11}$/)],
    taxCode: [''],
    pec: ['', Validators.email],
    email: ['', Validators.email],
    phone: [''],
    address: [''],
    zip: [''],
    city: [''],
    province: [''],
    slaDays: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
    notes: [''],
  });

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe((q) => this.patch({ q: q || undefined, page: 1 }));
  }

  protected patch(change: Partial<LendersQuery>) {
    this.query.update((q) => ({ ...q, ...change }));
    this.load();
  }

  protected onLazy(e: TableLazyLoadEvent) {
    const pageSize = e.rows ?? 25;
    this.patch({ page: Math.floor((e.first ?? 0) / pageSize) + 1, pageSize });
  }

  private load() {
    this.loading.set(true);
    this.api.list(this.query()).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected openNew() {
    this.editing.set(null);
    this.form.reset();
    this.error.set(null);
    this.dialogOpen.set(true);
  }

  protected openEdit(l: Lender) {
    this.editing.set(l);
    this.error.set(null);
    this.form.reset({
      kind: l.kind, name: l.name, vatNumber: l.vatNumber ?? '', taxCode: l.taxCode ?? '', pec: l.pec ?? '',
      email: l.email ?? '', phone: l.phone ?? '', address: l.address ?? '', zip: l.zip ?? '', city: l.city ?? '',
      province: l.province ?? '', slaDays: l.slaDays, notes: l.notes ?? '',
    });
    if (!this.auth.can('lenders.write')) this.form.disable();
    else this.form.enable();
    this.dialogOpen.set(true);
  }

  protected save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const e = (s: string) => (s.trim() ? s.trim() : null);
    const body = {
      kind: v.kind, name: v.name.trim(), vatNumber: e(v.vatNumber), taxCode: e(v.taxCode)?.toUpperCase() ?? null,
      pec: e(v.pec), email: e(v.email), phone: e(v.phone), address: e(v.address), zip: e(v.zip), city: e(v.city),
      province: e(v.province)?.toUpperCase() ?? null, slaDays: v.slaDays, notes: e(v.notes),
    };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.api.update(current.id, body) : this.api.create(body)).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogOpen.set(false);
        this.messages.add({ severity: 'success', summary: current ? 'Finanziaria aggiornata' : 'Finanziaria creata' });
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected toggleArchive(l: Lender) {
    const archiving = !l.archivedAt;
    this.confirm.confirm({
      header: archiving ? 'Archiviare la finanziaria?' : 'Ripristinare la finanziaria?',
      message: archiving ? 'Non sarà più selezionabile per nuove posizioni.' : 'Tornerà selezionabile.',
      acceptLabel: archiving ? 'Archivia' : 'Ripristina',
      rejectLabel: 'Annulla',
      accept: () =>
        (archiving ? this.api.archive(l.id) : this.api.restore(l.id)).subscribe(() => {
          this.dialogOpen.set(false);
          this.load();
        }),
    });
  }
}
