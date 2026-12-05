import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { DocumentsApi, openBlob, SignaturesApi } from '../../core/api/documents.api';
import { DOCUMENT_SOURCE_LABELS, SIGNATURE_STATUS_LABELS, SIGNATURE_STATUS_SEVERITY } from '../../core/api/labels';
import type { ContractDetail, DocumentItem, SignatureLink, SignatureRequestItem } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/** Scheda "Firma e documenti" del contratto: richieste di firma OTP e documenti generati o firmati. */
@Component({
  selector: 'app-signature-panel',
  imports: [DatePipe, DecimalPipe, Button, TableModule, Tag],
  template: `
    <h4>Richieste di firma</h4>
    <p-table [value]="requests()" size="small">
      <ng-template #header>
        <tr><th>Documento</th><th>Stato</th><th>Cellulare</th><th>Creata</th><th>Scadenza</th><th>Codici / tentativi</th><th></th></tr>
      </ng-template>
      <ng-template #body let-r>
        <tr>
          <td>{{ r.kind === 'CONTRATTO' ? 'Contratto' : 'Integrazione n. ' + (seqOf(r.amendmentId) ?? '?') }}</td>
          <td>
            <p-tag [value]="statusLabel[r.status]" [severity]="$any(statusSev[r.status])" />
            @if (r.signedAt) {
              <div class="muted small">il {{ r.signedAt | date: 'dd/MM/yyyy HH:mm' }} · IP {{ r.ip }}</div>
            }
          </td>
          <td class="mono">{{ r.phoneMasked }}</td>
          <td>{{ r.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td>{{ r.expiresAt | date: 'dd/MM/yyyy' }}</td>
          <td>{{ r.otpSends }} / {{ r.attempts }}</td>
          <td class="actions">
            <p-button icon="pi pi-file-pdf" [text]="true" size="small" (onClick)="openDoc(r.documentId)" ariaLabel="Documento inviato" title="Documento inviato in firma" />
            @if (r.signedDocumentId) {
              <p-button icon="pi pi-verified" [text]="true" size="small" severity="success" (onClick)="openDoc(r.signedDocumentId)" ariaLabel="Documento firmato" title="Documento firmato con evidenze" />
            }
            @if (canWrite() && r.status !== 'FIRMATA' && r.status !== 'ANNULLATA' && contract().status === 'ATTIVO') {
              <p-button label="Nuovo link" icon="pi pi-refresh" [text]="true" size="small" (onClick)="renew(r)" title="Genera un nuovo link (il precedente smette di funzionare)" />
              <p-button label="Annulla" icon="pi pi-ban" [text]="true" size="small" severity="danger" (onClick)="cancel(r)" />
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage><tr><td colspan="7" class="muted">Nessuna richiesta di firma con OTP</td></tr></ng-template>
    </p-table>

    <h4>Documenti</h4>
    <p-table [value]="documents()" size="small">
      <ng-template #header>
        <tr><th>File</th><th>Origine</th><th>Data</th><th class="num">Dimensione</th><th>Impronta SHA-256</th><th></th></tr>
      </ng-template>
      <ng-template #body let-d>
        <tr>
          <td>{{ d.filename }}</td>
          <td>
            <p-tag [value]="sourceLabel[d.source]" [severity]="d.source === 'FIRMA' ? 'success' : 'secondary'" />
          </td>
          <td>{{ d.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
          <td class="num">{{ d.size / 1024 | number: '1.0-0' }} KB</td>
          <td class="mono small" [title]="d.sha256">{{ d.sha256.slice(0, 16) }}…</td>
          <td><p-button icon="pi pi-download" [text]="true" size="small" (onClick)="download(d)" ariaLabel="Scarica" /></td>
        </tr>
      </ng-template>
      <ng-template #emptymessage><tr><td colspan="6" class="muted">Nessun documento</td></tr></ng-template>
    </p-table>
  `,
  styles: `
    .small { font-size: 0.78rem; }
    .num { text-align: right; }
    .actions { white-space: nowrap; text-align: right; }
    h4:first-child { margin-top: 0; }
  `,
})
export class SignaturePanel {
  readonly contract = input.required<ContractDetail>();
  /** Incrementato dal padre per ricaricare (dopo un invio in firma). */
  readonly version = input(0);
  /** Nuovo link generato (rinnovo): il padre lo mostra nel dialogo del link. */
  readonly linkCreated = output<SignatureLink>();
  /** Lo stato del contratto è cambiato (annullamento di una richiesta). */
  readonly changed = output<void>();

  private readonly signatures = inject(SignaturesApi);
  private readonly docs = inject(DocumentsApi);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  protected readonly requests = signal<SignatureRequestItem[]>([]);
  protected readonly documents = signal<DocumentItem[]>([]);
  protected readonly statusLabel = SIGNATURE_STATUS_LABELS as Record<string, string>;
  protected readonly statusSev = SIGNATURE_STATUS_SEVERITY as Record<string, string>;
  protected readonly sourceLabel = DOCUMENT_SOURCE_LABELS as Record<string, string>;
  protected readonly canWrite = () => this.auth.can('contracts.write');

  constructor() {
    effect(() => {
      this.version();
      this.load(this.contract().id);
    });
  }

  private load(id: string) {
    this.signatures.listForContract(id).subscribe((r) => this.requests.set(r));
    this.docs.listForContract(id).subscribe((d) => this.documents.set(d));
  }

  protected seqOf(amendmentId: string | null) {
    return this.contract().amendments.find((a) => a.id === amendmentId)?.seq;
  }

  protected openDoc(id: string) {
    this.docs.content(id).subscribe((b) => openBlob(b));
  }

  protected download(d: DocumentItem) {
    this.docs.content(d.id).subscribe((b) => openBlob(b, d.filename));
  }

  protected renew(r: SignatureRequestItem) {
    this.signatures.renew(r.id).subscribe({
      next: (link) => {
        this.linkCreated.emit(link);
        this.load(this.contract().id);
      },
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Rinnovo non riuscito', detail: apiErrorMessage(e) }),
    });
  }

  protected cancel(r: SignatureRequestItem) {
    this.signatures.cancel(r.id).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Richiesta di firma annullata', detail: 'Il documento torna in bozza' });
        this.changed.emit();
      },
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Annullamento non riuscito', detail: apiErrorMessage(e) }),
    });
  }
}
