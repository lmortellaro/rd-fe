import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AdminApi, type UserPayload } from '../../core/api/admin.api';
import { DEPARTMENT_LABELS, toOptions } from '../../core/api/labels';
import type { Department, Role, User } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';

const PASSWORD = [Validators.required, Validators.minLength(10), Validators.pattern(/^(?=.*[A-Za-z])(?=.*[0-9]).+$/)];

@Component({
  selector: 'app-users',
  imports: [FormsModule, ReactiveFormsModule, DatePipe, PageHeader, TableModule, Button, Dialog, InputText, Password, Select, Tag, ToggleSwitch, Message],
  templateUrl: './users.page.html',
  styles: `.mfa-on { color: var(--p-green-600); margin-right: 0.25rem; }`,
})
export class UsersPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(AdminApi);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);

  protected readonly deptLabels: Record<string, string> = DEPARTMENT_LABELS;
  protected readonly deptOptions = toOptions(DEPARTMENT_LABELS);
  protected readonly users = signal<User[]>([]);
  protected readonly roles = signal<Role[]>([]);
  protected readonly loading = signal(false);
  protected q = '';

  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<User | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly pwdOpen = signal(false);
  protected newPassword = '';

  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{3,50}$/)]],
    password: ['', PASSWORD],
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', Validators.email],
    department: this.fb.nonNullable.control<Department>('CONSULENZA'),
    roleId: ['', Validators.required],
    active: [true],
  });

  constructor() {
    this.api.roles().subscribe((r) => this.roles.set(r));
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.api.users({ q: this.q || undefined, pageSize: 100 }).subscribe({
      next: (p) => {
        this.users.set(p.items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected openNew() {
    this.editing.set(null);
    this.error.set(null);
    this.form.reset();
    this.form.controls.username.enable();
    this.form.controls.password.enable();
    this.dialogOpen.set(true);
  }

  protected openEdit(u: User) {
    this.editing.set(u);
    this.error.set(null);
    this.form.reset({
      username: u.username, password: '', firstName: u.firstName, lastName: u.lastName, email: u.email ?? '',
      department: u.department, roleId: u.role.id, active: u.active,
    });
    this.form.controls.username.disable();
    this.form.controls.password.disable();
    this.dialogOpen.set(true);
  }

  protected save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const current = this.editing();
    const body: UserPayload = {
      firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim() || null,
      department: v.department, roleId: v.roleId,
    };
    this.saving.set(true);
    const req = current
      ? this.api.updateUser(current.id, { ...body, active: v.active })
      : this.api.createUser({ ...body, username: v.username, password: v.password });
    req.subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogOpen.set(false);
        this.messages.add({ severity: 'success', summary: current ? 'Utente aggiornato' : 'Utente creato' });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected openPassword() {
    this.newPassword = '';
    this.pwdOpen.set(true);
  }

  protected resetPassword() {
    const u = this.editing();
    if (!u) return;
    this.api.resetPassword(u.id, this.newPassword).subscribe({
      next: () => {
        this.pwdOpen.set(false);
        this.messages.add({ severity: 'success', summary: 'Password reimpostata', detail: 'Le sessioni attive dell’utente sono state chiuse' });
      },
      error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
    });
  }

  /** Telefono perso: toglie i due fattori all'utente e chiude le sue sessioni. */
  protected resetMfa() {
    const u = this.editing();
    if (!u) return;
    this.confirmation.confirm({
      header: 'Azzerare l’accesso a due fattori?',
      message: `${u.firstName} ${u.lastName} potrà accedere con la sola password e, se il ruolo lo richiede, dovrà configurare di nuovo l’app. Le sue sessioni attive vengono chiuse.`,
      acceptLabel: 'Azzera',
      rejectLabel: 'Annulla',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () =>
        this.api.resetUserMfa(u.id).subscribe({
          next: () => {
            this.dialogOpen.set(false);
            this.messages.add({ severity: 'success', summary: 'Due fattori azzerati', detail: 'Le sessioni attive dell’utente sono state chiuse' });
            this.load();
          },
          error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
        }),
    });
  }
}
