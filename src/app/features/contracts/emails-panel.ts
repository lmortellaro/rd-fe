import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { EmailsApi } from '../../core/api/emails.api';
import { EMAIL_STATUS_LABELS, EMAIL_STATUS_SEVERITY } from '../../core/api/labels';
import type { EmailDetail, EmailItem } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';

const TEMPLATE_LABELS: Record<string, string> = {
  EMAIL_BENVENUTO: 'Benvenuto',
  EMAIL_LINK_FIRMA: 'Link di firma',
  EMAIL_RICHIESTA_DOCUMENTI: 'Richiesta documenti',
};

/** Email inviate al cliente per il contratto: stato, anteprima e reinvio di quelle non partite. */
@Component({
  selector: 'app-emails-panel',
  imports: [DatePipe, Button, Dialog, Message, TableModule, Tag, Tooltip],
  template: `
    <div class="head">
      <p class="muted">
        Le email partono in automatico (link di firma, benvenuto e richiesta documenti alla firma) dalla casella configurata in Impostazioni. I testi sono
        modelli di tipo Email.
      </p>
      <p-button icon="pi pi-refresh" [text]="true" [rounded]="true" pTooltip="Aggiorna" (onClick)="load()" />
    </div>
    <p-table [value]="items()" size="small" [rowHover]="true">
      <ng-template #header>
        <tr>
          <th>Email</th>
          <th>Destinatario</th>
          <th>Stato</th>
          <th>Data</th>
          <th></th>
        </tr>
      </ng-template>
      <ng-template #body let-e>
        <tr>
          <td>
            <a class="link" (click)="open(e)">{{ e.subject }}</a>
            @if (e.attachmentsCount) {
              <i class="pi pi-paperclip muted ml-1" [title]="e.attachmentsCount === 1 ? '1 allegato' : e.attachmentsCount + ' allegati'"></i>
            }
            <div class="muted small">{{ templateLabel(e.templateCode) }}</div>
          </td>
          <td>{{ e.to ?? '—' }}</td>
          <td>
            <p-tag [value]="statusLabels[e.status]" [severity]="statusSeverity[e.status]" />
            @if (e.lastError) {
              <div class="error small">{{ e.lastError }}</div>
            }
          </td>
          <td class="nowrap">{{ (e.sentAt ?? e.createdAt) | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td class="actions">
            @if (e.status === 'ERRORE' && !e.hasPrivateLink && canSend) {
              <p-button label="Reinvia" icon="pi pi-send" size="small" [outlined]="true" [loading]="busy() === e.id" (onClick)="resend(e)" />
            }
            <p-button icon="pi pi-eye" [text]="true" [rounded]="true" pTooltip="Vedi l'email" (onClick)="open(e)" />
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="5" class="muted">Nessuna email inviata per questo contratto</td></tr>
      </ng-template>
    </p-table>

    <p-dialog [header]="detail()?.subject ?? 'Email'" [visible]="!!detail()" (visibleChange)="!$event && detail.set(null)" [modal]="true" [style]="{ width: '46rem' }" [draggable]="false">
      @if (detail(); as d) {
        <div class="meta">
          <span><span class="muted">Da:</span> {{ d.from ?? '—' }}</span>
          <span><span class="muted">A:</span> {{ d.to ?? '—' }}</span>
          <p-tag [value]="statusLabels[d.status]" [severity]="statusSeverity[d.status]" />
        </div>
        @if (d.hasPrivateLink) {
          <p-message severity="secondary" class="mb-2">Il link personale del cliente non viene conservato: qui è oscurato.</p-message>
        }
        @if (html(); as h) {
          <iframe sandbox="" [srcdoc]="h" title="Contenuto dell'email"></iframe>
        }
      }
    </p-dialog>
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem 1rem; flex-wrap: wrap; }
    .head p { flex: 1 1 24rem; }
    .head p { margin: 0 0 0.75rem; }
    .small { font-size: 0.85rem; }
    .error { color: var(--p-red-600); max-width: 28rem; }
    .nowrap { white-space: nowrap; }
    .actions { text-align: right; white-space: nowrap; }
    .link { cursor: pointer; color: var(--p-primary-color); }
    .meta { display: flex; gap: 1.5rem; align-items: center; margin-bottom: 0.75rem; flex-wrap: wrap; }
    iframe { width: 100%; height: 30rem; border: 1px solid var(--p-surface-200); border-radius: 8px; }
  `,
})
export class EmailsPanel {
  private readonly api = inject(EmailsApi);
  private readonly messages = inject(MessageService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly contractId = input.required<string>();
  /** Cambia quando altre azioni della pagina possono aver messo email in coda. */
  readonly reload = input(0);

  protected readonly items = signal<EmailItem[]>([]);
  protected readonly detail = signal<EmailDetail | null>(null);
  protected readonly html = signal<SafeHtml | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly statusLabels = EMAIL_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = EMAIL_STATUS_SEVERITY as Record<string, 'info' | 'success' | 'danger'>;
  protected readonly canSend = inject(AuthService).can('emails.send');

  constructor() {
    effect(() => {
      this.reload();
      this.load(this.contractId());
    });
  }

  load(contractId = this.contractId()) {
    this.api.forContract(contractId).subscribe((items) => {
      this.items.set(items);
      // Le email in coda partono entro pochi secondi: si ricontrolla finché ce ne sono.
      if (items.some((e) => e.status === 'IN_CODA')) setTimeout(() => contractId === this.contractId() && this.load(contractId), 3000);
    });
  }

  protected templateLabel(code: string | null) {
    return (code && TEMPLATE_LABELS[code]) ?? code ?? '';
  }

  protected open(e: EmailItem) {
    this.api.get(e.id).subscribe((d) => {
      // Contenuto in un iframe senza script né accesso alla pagina (sandbox vuoto).
      this.html.set(this.sanitizer.bypassSecurityTrustHtml(d.html));
      this.detail.set(d);
    });
  }

  protected resend(e: EmailItem) {
    this.busy.set(e.id);
    this.api.resend(e.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.messages.add({ severity: 'success', summary: 'Email rimessa in coda' });
        this.load();
      },
      error: (err) => {
        this.busy.set(null);
        this.messages.add({ severity: 'warn', summary: 'Reinvio non possibile', detail: apiErrorMessage(err), life: 8000 });
      },
    });
  }
}
