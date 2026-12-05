import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { AdminApi } from '../../core/api/admin.api';
import { ClientsApi } from '../../core/api/clients.api';
import type { AuditItem, ClientDetail } from '../../core/api/models';
import { AUDIT_ACTION_LABELS } from '../../core/api/labels';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DashPipe } from '../../shared/empty-dash.pipe';
import { PageHeader } from '../../shared/page-header';

/**
 * Scheda cliente. Le tab Contratti/Posizioni/Garanzie/Documenti/PEC/Situazione si attivano
 * nelle fasi successive: la struttura resta stabile per chi la usa ogni giorno.
 */
@Component({
  selector: 'app-client-detail',
  imports: [DatePipe, RouterLink, Button, Tag, Tabs, TabList, Tab, TabPanels, TabPanel, PageHeader, DashPipe],
  templateUrl: './client-detail.page.html',
  styles: `
    .badges { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }
    .placeholder { padding: 2rem; text-align: center; }
    .audit-row { display: flex; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--p-surface-100); }
    .audit-row small { min-width: 9rem; }
    pre { margin: 0.25rem 0 0; font-size: 0.8rem; white-space: pre-wrap; color: var(--p-text-muted-color); }
  `,
})
export class ClientDetailPage {
  readonly id = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly api = inject(ClientsApi);
  private readonly adminApi = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  protected readonly client = signal<ClientDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly history = signal<AuditItem[]>([]);
  protected readonly actionLabels = AUDIT_ACTION_LABELS;

  protected readonly upcomingTabs = [
    { value: 'contratti', label: 'Contratti', icon: 'pi pi-file-edit', phase: 2 },
    { value: 'posizioni', label: 'Posizioni', icon: 'pi pi-briefcase', phase: 2 },
    { value: 'garanzie', label: 'Garanzie', icon: 'pi pi-link', phase: 2 },
    { value: 'documenti', label: 'Documenti', icon: 'pi pi-folder', phase: 4 },
    { value: 'pec', label: 'PEC', icon: 'pi pi-envelope', phase: 5 },
    { value: 'lavorazioni', label: 'Lavorazioni', icon: 'pi pi-stopwatch', phase: 7 },
  ];

  constructor() {
    effect(() => this.load(this.id()));
  }

  private load(id: string) {
    this.notFound.set(false);
    this.api.get(id).subscribe({
      next: (c) => this.client.set(c),
      error: () => this.notFound.set(true),
    });
    if (this.auth.can('audit.read')) {
      this.adminApi
        .audit({ entity: 'client', entityId: id, pageSize: 50 })
        .subscribe((p) => this.history.set(p.items));
    }
  }

  protected toggleArchive() {
    const c = this.client();
    if (!c) return;
    const archiving = !c.archivedAt;
    this.confirm.confirm({
      header: archiving ? 'Archiviare il cliente?' : 'Ripristinare il cliente?',
      message: archiving
        ? 'Il cliente non comparirà più nelle ricerche ordinarie. Lo storico resta consultabile.'
        : 'Il cliente tornerà visibile nelle ricerche.',
      acceptLabel: archiving ? 'Archivia' : 'Ripristina',
      rejectLabel: 'Annulla',
      accept: () => {
        (archiving ? this.api.archive(c.id) : this.api.restore(c.id)).subscribe({
          next: (updated) => {
            this.client.set(updated);
            this.messages.add({ severity: 'success', summary: archiving ? 'Cliente archiviato' : 'Cliente ripristinato' });
          },
          error: (e) => this.messages.add({ severity: 'error', summary: 'Errore', detail: apiErrorMessage(e) }),
        });
      },
    });
  }

  protected json(v: unknown) {
    return JSON.stringify(v, null, 1);
  }

  protected back() {
    void this.router.navigate(['/clienti']);
  }
}
