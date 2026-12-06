import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AdminApi } from '../../core/api/admin.api';
import type { Permission, Role } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';

@Component({
  selector: 'app-roles',
  imports: [FormsModule, PageHeader, TableModule, Button, Dialog, InputText, Checkbox, Tag, Message, ToggleSwitch],
  template: `
    <app-page-header title="Ruoli e permessi" subtitle="Cosa può vedere e fare ogni ruolo (inclusa la reportistica)">
      <p-button label="Nuovo ruolo" icon="pi pi-plus" (onClick)="openNew()" />
    </app-page-header>

    <div class="panel">
      <p-table [value]="roles()" dataKey="id" [rowHover]="true">
        <ng-template #header>
          <tr><th>Ruolo</th><th>Codice</th><th>Permessi</th><th style="width: 7rem">Utenti</th></tr>
        </ng-template>
        <ng-template #body let-r>
          <tr class="clickable" (click)="openEdit(r)">
            <td class="font-medium">
              {{ r.name }} @if (r.system) { <p-tag value="sistema" severity="secondary" /> }
              @if (r.mfaRequired) { <p-tag value="due fattori" severity="info" icon="pi pi-shield" /> }
            </td>
            <td class="mono">{{ r.code }}</td>
            <td>{{ r.permissions.length }} / {{ catalog().length }}</td>
            <td>{{ r.usersCount }}</td>
          </tr>
        </ng-template>
      </p-table>
    </div>

    <p-dialog [header]="editing() ? editing()!.name : 'Nuovo ruolo'" [visible]="open()" (visibleChange)="open.set($event)" [modal]="true" [style]="{ width: 'min(640px, 95vw)' }">
      @if (error()) { <p-message severity="error" class="mb-3">{{ error() }}</p-message> }
      <div class="form-grid">
        <div class="field span-4">
          <label>Codice *</label>
          <input pInputText [(ngModel)]="code" [disabled]="!!editing()" style="text-transform: uppercase" />
        </div>
        <div class="field span-8"><label>Nome *</label><input pInputText [(ngModel)]="name" /></div>
        <div class="field"><label>Descrizione</label><input pInputText [(ngModel)]="description" /></div>
        <div class="field">
          <label class="mfa-row">
            <p-toggleswitch [(ngModel)]="mfaRequired" />
            <span>
              <strong>Accesso a due fattori obbligatorio</strong>
              <small class="muted">Al prossimo accesso gli utenti del ruolo dovranno configurare un’app di autenticazione prima di usare il gestionale.</small>
            </span>
          </label>
        </div>
        <div class="form-section-title">Permessi</div>
        @for (p of catalog(); track p.code) {
          <label class="field span-6 perm">
            <p-checkbox [binary]="true" [ngModel]="selected().has(p.code)" (ngModelChange)="toggle(p.code, $event)" [disabled]="isAdmin()" />
            <span>{{ p.label }} <small class="muted mono">{{ p.code }}</small></span>
          </label>
        }
        @if (isAdmin()) { <small class="muted field">Il ruolo ADMIN ha sempre tutti i permessi.</small> }
      </div>
      <ng-template #footer>
        @if (editing() && !editing()!.system) {
          <p-button label="Elimina" severity="danger" [text]="true" (onClick)="remove()" />
        }
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="open.set(false)" />
        <p-button label="Salva" icon="pi pi-check" [disabled]="!name.trim() || (!editing() && !code.trim())" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .perm { flex-direction: row !important; align-items: center; gap: 0.6rem !important; font-weight: 400; }
    .mfa-row { display: flex; flex-direction: row !important; align-items: flex-start; gap: 0.75rem; cursor: pointer; font-weight: 400; }
    .mfa-row span { display: flex; flex-direction: column; gap: 0.15rem; }
    .mfa-row small { font-size: 0.8rem; }
  `,
})
export class RolesPage {
  private readonly api = inject(AdminApi);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  protected readonly roles = signal<Role[]>([]);
  protected readonly catalog = signal<{ code: Permission; label: string }[]>([]);
  protected readonly open = signal(false);
  protected readonly editing = signal<Role | null>(null);
  protected readonly selected = signal(new Set<Permission>());
  protected readonly error = signal<string | null>(null);
  protected code = '';
  protected name = '';
  protected description = '';
  protected mfaRequired = false;

  constructor() {
    this.api.permissions().subscribe((c) => this.catalog.set(c));
    this.load();
  }

  private load() {
    this.api.roles().subscribe((r) => this.roles.set(r));
  }

  protected isAdmin() {
    return this.editing()?.code === 'ADMIN';
  }

  protected openNew() {
    this.editing.set(null);
    this.code = this.name = this.description = '';
    this.mfaRequired = false;
    this.selected.set(new Set());
    this.error.set(null);
    this.open.set(true);
  }

  protected openEdit(r: Role) {
    this.editing.set(r);
    this.code = r.code;
    this.name = r.name;
    this.description = r.description ?? '';
    this.mfaRequired = !!r.mfaRequired;
    this.selected.set(new Set(r.permissions));
    this.error.set(null);
    this.open.set(true);
  }

  protected toggle(p: Permission, on: boolean) {
    const next = new Set(this.selected());
    if (on) next.add(p);
    else next.delete(p);
    this.selected.set(next);
  }

  protected save() {
    const current = this.editing();
    const body = {
      name: this.name.trim(),
      description: this.description.trim() || null,
      mfaRequired: this.mfaRequired,
      ...(this.isAdmin() ? {} : { permissions: [...this.selected()] }),
    };
    (current ? this.api.updateRole(current.id, body) : this.api.createRole({ ...body, code: this.code.trim().toUpperCase() })).subscribe({
      next: () => {
        this.open.set(false);
        this.messages.add({ severity: 'success', summary: 'Ruolo salvato' });
        this.load();
      },
      error: (e) => this.error.set(apiErrorMessage(e)),
    });
  }

  protected remove() {
    const r = this.editing();
    if (!r) return;
    this.confirm.confirm({
      header: 'Eliminare il ruolo?',
      message: `Il ruolo "${r.name}" verrà eliminato.`,
      acceptLabel: 'Elimina',
      rejectLabel: 'Annulla',
      accept: () =>
        this.api.deleteRole(r.id).subscribe({
          next: () => {
            this.open.set(false);
            this.load();
          },
          error: (e) => this.error.set(apiErrorMessage(e)),
        }),
    });
  }
}
