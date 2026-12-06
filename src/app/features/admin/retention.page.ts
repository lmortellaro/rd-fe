import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import type { RetentionCandidate } from '../../core/api/models';
import { RetentionApi } from '../../core/api/retention.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { AnonymizeDialog } from '../clients/anonymize-dialog';
import { PageHeader } from '../../shared/page-header';

/** Clienti oltre il termine di conservazione, da anonimizzare (D36). */
@Component({
  selector: 'app-retention-page',
  imports: [DatePipe, RouterLink, Button, TableModule, Tag, AnonymizeDialog, PageHeader],
  template: `
    <app-page-header title="Conservazione dei dati" subtitle="Clienti oltre il termine di conservazione: i loro dati personali vanno anonimizzati">
      @if (auth.can('settings.manage')) {
        <p-button label="Termini" icon="pi pi-cog" severity="secondary" [text]="true" routerLink="/admin/impostazioni/conservazione" />
      }
      <p-button label="Pulisci dati tecnici" icon="pi pi-eraser" severity="secondary" [outlined]="true" [loading]="cleaning()" (onClick)="cleanup()" />
    </app-page-header>

    <div class="panel">
      <p class="muted hint">
        Un cliente compare qui quando non ha contratti firmati in corso, pratiche legali aperte né garanzie su contratti in corso, e il
        termine è scaduto. Anonimizzare cancella anagrafica, contatti, note, testi di email e PEC e i file; restano codici, date e importi,
        così report e contabilità non cambiano. Per una richiesta di cancellazione prima della scadenza usa “Anonimizza” nella scheda del cliente.
      </p>
      <p-table [value]="list()" [rowHover]="true" size="small" [loading]="loading()">
        <ng-template #header>
          <tr>
            <th>Cliente</th>
            <th>Tipo</th>
            <th>Riferimento</th>
            <th>Conservare fino al</th>
            <th class="num">File</th>
            <th></th>
          </tr>
        </ng-template>
        <ng-template #body let-c>
          <tr>
            <td><a [routerLink]="['/clienti', c.id]">{{ c.name }}</a> <span class="muted mono">{{ c.code }}</span></td>
            <td>
              @if (c.everSigned) {
                <p-tag value="Ex cliente" severity="secondary" />
              } @else {
                <p-tag value="Contatto" severity="info" />
              }
            </td>
            <td>{{ c.referenceDate | date: 'dd/MM/yyyy' }} <span class="muted small">{{ c.everSigned ? 'fine ultimo contratto' : 'ultima attività' }}</span></td>
            <td>{{ c.retainUntil | date: 'dd/MM/yyyy' }}</td>
            <td class="num">{{ c.documents }}</td>
            <td class="actions"><p-button label="Anonimizza" icon="pi pi-eraser" severity="danger" [text]="true" size="small" (onClick)="selected.set(c)" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty">Nessun cliente oltre il termine di conservazione.</td></tr>
        </ng-template>
      </p-table>
    </div>

    @if (selected(); as s) {
      <app-anonymize-dialog [visible]="true" (visibleChange)="!$event && selected.set(null)" [clientId]="s.id" [clientCode]="s.code" [clientName]="s.name" (done)="load()" />
    }
  `,
  styles: `
    .hint { margin: 0 0 1rem; max-width: 60rem; }
    .num { text-align: right; }
    .actions { text-align: right; white-space: nowrap; }
    .small { font-size: 0.8rem; }
    .empty { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
  `,
})
export class RetentionPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(RetentionApi);
  private readonly messages = inject(MessageService);
  protected readonly list = signal<RetentionCandidate[]>([]);
  protected readonly loading = signal(true);
  protected readonly cleaning = signal(false);
  protected readonly selected = signal<RetentionCandidate | null>(null);

  constructor() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.api.candidates().subscribe({
      next: (l) => {
        this.list.set(l);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected cleanup() {
    this.cleaning.set(true);
    this.api.cleanup().subscribe({
      next: (r) => {
        this.cleaning.set(false);
        this.messages.add({
          severity: 'success',
          summary: 'Dati tecnici puliti',
          detail: `${r.notifications} notifiche, ${r.emailBodies} testi di email, ${r.expiredSessions} sessioni scadute, ${r.mfaFailures} tentativi di accesso`,
        });
      },
      error: (e) => {
        this.cleaning.set(false);
        this.messages.add({ severity: 'error', summary: apiErrorMessage(e) });
      },
    });
  }
}
