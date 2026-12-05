import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { DocumentsApi, openBlob } from '../../core/api/documents.api';
import { DOCUMENT_SOURCE_LABELS, DOCUMENT_STATUS_LABELS, DOCUMENT_STATUS_SEVERITY } from '../../core/api/labels';
import type { ClientDocumentItem, DocumentPlacement } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { DocumentPlacementForm } from '../../shared/document-placement-form';
import { FilePreview } from '../../shared/file-preview';
import { fileSize } from '../pec/pec-utils';

/** Tutti i documenti del cliente: del cliente, dei contratti e delle posizioni. Anteprima e catalogazione. */
@Component({
  selector: 'app-client-documents',
  imports: [DatePipe, FormsModule, RouterLink, Button, Dialog, Select, TableModule, Tag, DocumentPlacementForm, FilePreview],
  template: `
    <div class="head">
      <p-select [options]="filters()" optionLabel="label" optionValue="value" [ngModel]="filter()" (ngModelChange)="filter.set($event)" class="filter" />
      <span class="muted">{{ shown().length }} documenti</span>
      <span class="grow"></span>
      @if (uncatalogued()) {
        <p-tag severity="warn" [value]="uncatalogued() + ' da catalogare'" />
      }
    </div>
    <p-table [value]="shown()" [rows]="20" [paginator]="shown().length > 20" size="small" [rowHover]="true">
      <ng-template #header>
        <tr>
          <th>Documento</th>
          <th>Tipo</th>
          <th>Collegato a</th>
          <th>Origine</th>
          <th>Stato</th>
          <th>Data</th>
          <th></th>
        </tr>
      </ng-template>
      <ng-template #body let-d>
        <tr>
          <td>
            <a class="link" (click)="open(d)"><i class="pi pi-file"></i> {{ d.filename }}</a>
            <small class="muted"> · {{ size(d.size) }}</small>
          </td>
          <td>
            @if (d.type) {
              {{ d.type.name }}
            } @else {
              <p-tag value="Da catalogare" severity="warn" />
            }
          </td>
          <td>
            @if (d.position) {
              <a [routerLink]="['/posizioni', d.position.id]">{{ d.position.lenderName }} · {{ d.position.positionNumber }}</a>
              <small class="muted"> ({{ d.contract?.number }})</small>
            } @else if (d.contract) {
              <a [routerLink]="['/contratti', d.contract.id]">{{ d.contract.number }}</a>
            } @else {
              <span class="muted">Solo cliente</span>
            }
          </td>
          <td>{{ sourceLabels[d.source] }}</td>
          <td>
            @if (d.status) {
              <p-tag [value]="statusLabels[d.status]" [severity]="statusSeverity[d.status]" />
            }
          </td>
          <td class="nowrap">{{ d.createdAt | date: 'dd/MM/yyyy' }}</td>
          <td class="actions">
            <p-button icon="pi pi-eye" [text]="true" [rounded]="true" severity="secondary" (onClick)="open(d)" ariaLabel="Apri" />
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage><tr><td colspan="7" class="muted">Nessun documento</td></tr></ng-template>
    </p-table>

    <p-dialog [header]="current()?.filename ?? ''" [visible]="!!current()" (visibleChange)="!$event && close()" [modal]="true" [style]="{ width: 'min(84rem, 94vw)' }" [maximizable]="true" [draggable]="false">
      @if (current(); as d) {
        <div class="doc">
          <div class="viewer"><app-file-preview [blob]="blob()" [name]="d.filename" placeholder="Caricamento…" /></div>
          <div class="side">
            <dl class="kv one">
              <div><dt>Origine</dt><dd>{{ sourceLabels[d.source] }} · {{ d.createdAt | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
              <div><dt>Dimensione</dt><dd>{{ size(d.size) }}</dd></div>
            </dl>
            <h3 class="rd-display">Catalogazione</h3>
            @if (canWrite) {
              <app-document-placement-form [stacked]="true" [clientId]="clientId()" [value]="placementOf(d)" [busy]="busy()" (save)="save(d, $event)" (cancel)="close()" />
            } @else {
              <p>{{ d.type?.name ?? 'Non catalogato' }} · {{ d.position ? 'Posizione ' + d.position.positionNumber : d.contract?.number ?? 'Solo cliente' }}</p>
            }
          </div>
        </div>
      }
      <ng-template #footer>
        @if (current(); as d) {
          <p-button label="Scarica" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="download(d)" />
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .head { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.75rem; }
    .filter { min-width: 16rem; }
    .grow { flex: 1; }
    .link { cursor: pointer; color: var(--p-primary-color); }
    .actions { text-align: right; width: 3rem; }
    .doc { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1.25rem; min-height: 60vh; }
    @media (max-width: 1000px) { .doc { grid-template-columns: minmax(0, 1fr); } }
    .viewer { height: min(70vh, 50rem); }
    .side h3 { font-size: 1.05rem; margin: 1.25rem 0 0.75rem; }
    .kv.one { grid-template-columns: 1fr; gap: 0.6rem; }
  `,
})
export class ClientDocuments {
  private readonly api = inject(DocumentsApi);
  private readonly messages = inject(MessageService);
  private readonly auth = inject(AuthService);

  readonly clientId = input.required<string>();

  protected readonly docs = signal<ClientDocumentItem[]>([]);
  protected readonly filter = signal<string>('all');
  protected readonly current = signal<ClientDocumentItem | null>(null);
  protected readonly blob = signal<Blob | null>(null);
  protected readonly busy = signal(false);
  protected readonly canWrite = this.auth.can('documents.write');
  protected readonly sourceLabels = DOCUMENT_SOURCE_LABELS as Record<string, string>;
  protected readonly statusLabels = DOCUMENT_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = DOCUMENT_STATUS_SEVERITY as Record<string, 'warn' | 'success' | 'danger'>;
  protected readonly size = fileSize;

  protected readonly filters = computed(() => {
    const contracts = new Map<string, string>();
    for (const d of this.docs()) if (d.contract) contracts.set(d.contract.id, d.contract.number);
    return [
      { value: 'all', label: 'Tutti i documenti' },
      { value: 'client', label: 'Solo del cliente' },
      { value: 'todo', label: 'Da catalogare' },
      ...[...contracts].map(([value, n]) => ({ value, label: `Contratto ${n}` })),
    ];
  });
  protected readonly shown = computed(() => {
    const f = this.filter();
    return this.docs().filter((d) => (f === 'all' ? true : f === 'client' ? !d.contract : f === 'todo' ? !d.type : d.contract?.id === f));
  });
  protected readonly uncatalogued = computed(() => this.docs().filter((d) => !d.type).length);

  constructor() {
    effect(() => this.load(this.clientId()));
  }

  private load(id: string) {
    this.api.listForClient(id).subscribe((d) => this.docs.set(d));
  }

  protected open(d: ClientDocumentItem) {
    this.current.set(d);
    this.blob.set(null);
    this.api.content(d.id).subscribe({
      next: (b) => this.blob.set(b.type && b.type !== 'application/octet-stream' ? b : new Blob([b], { type: d.mime })),
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Documento non disponibile', detail: apiErrorMessage(e) }),
    });
  }

  protected close() {
    this.current.set(null);
    this.blob.set(null);
  }

  protected placementOf(d: ClientDocumentItem): DocumentPlacement {
    return { typeId: d.type?.id ?? null, contractId: d.contract?.id ?? null, positionId: d.position?.id ?? null };
  }

  protected save(d: ClientDocumentItem, body: DocumentPlacement) {
    this.busy.set(true);
    this.api.catalog(d.id, body).subscribe({
      next: () => {
        this.busy.set(false);
        this.messages.add({ severity: 'success', summary: 'Documento catalogato' });
        this.close();
        this.load(this.clientId());
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Catalogazione non riuscita', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected download(d: ClientDocumentItem) {
    this.api.content(d.id).subscribe((b) => openBlob(b, d.filename));
  }
}
