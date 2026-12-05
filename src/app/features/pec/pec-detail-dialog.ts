import { DatePipe } from '@angular/common';
import { Component, effect, inject, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { ClientsApi } from '../../core/api/clients.api';
import { ContractsApi } from '../../core/api/contracts.api';
import { DocumentsApi, openBlob } from '../../core/api/documents.api';
import { PEC_CORRELATION_LABELS, PEC_RECEIPT_LABELS, PEC_STATUS_LABELS, PEC_STATUS_SEVERITY } from '../../core/api/labels';
import type { ClientListItem, ContractListItem, PecDetail, PositionListItem } from '../../core/api/models';
import { PecApi } from '../../core/api/pec.api';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fileSize } from './pec-utils';

/** Dettaglio di una PEC: testo, allegati, ricevute, conversazione; smistamento e risposta. */
@Component({
  selector: 'app-pec-detail-dialog',
  imports: [DatePipe, FormsModule, RouterLink, AutoComplete, Button, Dialog, Message, Select, Tag],
  template: `
    <p-dialog [header]="pec()?.subject ?? 'PEC'" [visible]="!!pecId()" (visibleChange)="!$event && pecId.set(null)" [modal]="true" [style]="{ width: '56rem' }" [draggable]="false">
      @if (pec(); as p) {
        <div class="meta">
          <div><span class="muted">Da</span> {{ p.from ?? '—' }}</div>
          <div><span class="muted">A</span> {{ p.to.join(', ') || '—' }}</div>
          <div>
            <span class="muted">{{ p.direction === 'IN' ? 'Ricevuta' : 'Inviata' }}</span>
            {{ (p.receivedAt ?? p.sentAt ?? p.createdAt) | date: 'dd/MM/yyyy HH:mm' }}
          </div>
          <div><p-tag [value]="statusLabels[p.status]" [severity]="statusSeverity[p.status]" /></div>
        </div>
        <div class="meta">
          @if (p.client) {
            <div>
              <span class="muted">Pratica</span>
              <a [routerLink]="['/clienti', p.client.id]" (click)="pecId.set(null)">{{ p.client.name }}</a>
              @if (p.contract) {
                · <a [routerLink]="['/contratti', p.contract.id]" (click)="pecId.set(null)">{{ p.contract.number }}</a>
              }
              @if (p.lender) {
                · {{ p.lender.name }}
              }
            </div>
          }
          @if (p.correlation) {
            <div><span class="muted">Collegata da</span> {{ correlationLabels[p.correlation] }}</div>
          }
          @if (p.direction === 'OUT' && p.expectsReplyBy) {
            <div>
              <span class="muted">Risposta</span>
              {{ p.replied ? 'ricevuta' : 'attesa entro ' + (p.expectsReplyBy | date: 'dd/MM/yyyy') }}
            </div>
          }
        </div>
        @if (p.lastError) {
          <p-message severity="error" class="block">{{ p.lastError }}</p-message>
        }

        @if (p.status === 'DA_CLASSIFICARE' || classifying()) {
          <div class="classify">
            <strong><i class="pi pi-inbox"></i> Collega alla pratica</strong>
            <p class="muted small">Non è stato possibile riconoscere la pratica in automatico. Scegli il cliente (e se serve contratto e posizione): gli allegati entrano nei suoi documenti.</p>
            @if (canClassify) {
              <div class="form-grid">
                <div class="field span-5">
                  <label for="pd-client">Cliente</label>
                  <p-autocomplete
                    inputId="pd-client"
                    [(ngModel)]="client"
                    [suggestions]="clientSuggestions()"
                    (completeMethod)="searchClients($event)"
                    (onSelect)="clientChosen()"
                    optionLabel="displayName"
                    [minQueryLength]="2"
                    [delay]="250"
                    [fluid]="true"
                    appendTo="body"
                    placeholder="Nome, CF, codice…"
                  >
                    <ng-template #item let-c><span>{{ c.displayName }}</span> <small class="muted">{{ c.code }} · {{ c.taxCode ?? c.vatNumber ?? '' }}</small></ng-template>
                  </p-autocomplete>
                </div>
                <div class="field span-3">
                  <label for="pd-contract">Contratto</label>
                  <p-select inputId="pd-contract" [options]="contracts()" optionLabel="number" optionValue="id" [ngModel]="contractId()" (ngModelChange)="contractId.set($event); contractChosen()" [showClear]="true" [fluid]="true" appendTo="body" placeholder="—" />
                </div>
                <div class="field span-4">
                  <label for="pd-position">Posizione</label>
                  <p-select inputId="pd-position" [options]="positionOptions()" optionLabel="label" optionValue="id" [ngModel]="positionId()" (ngModelChange)="positionId.set($event)" [showClear]="true" [fluid]="true" appendTo="body" placeholder="—" [disabled]="!contractId()" />
                </div>
              </div>
              <div class="right">
                @if (classifying()) {
                  <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="classifying.set(false)" />
                }
                <p-button label="Collega" icon="pi pi-link" [disabled]="!client?.id" [loading]="busy()" (onClick)="classify()" />
              </div>
            }
          </div>
        }

        <div class="body">{{ p.text || '(nessun testo)' }}</div>

        @if (p.attachmentList.length) {
          <h4>Allegati</h4>
          <ul class="files">
            @for (a of p.attachmentList; track a.id) {
              <li>
                <i class="pi pi-paperclip"></i>
                @if (a.documentId) {
                  <a class="link" (click)="openDocument(a.documentId, a.filename)">{{ a.filename }}</a>
                  <small class="muted">{{ size(a.size) }} · nei documenti della pratica</small>
                } @else {
                  <span>{{ a.filename }}</span>
                  <small class="muted">{{ size(a.size) }} · {{ p.direction === 'IN' ? 'si importa quando la PEC è collegata alla pratica' : '' }}</small>
                }
              </li>
            }
          </ul>
        }

        @if (p.receipts.length) {
          <h4>Ricevute del gestore</h4>
          <ul class="receipts">
            @for (r of p.receipts; track r.id) {
              <li [class.bad]="r.kind === 'MANCATA_CONSEGNA' || r.kind === 'NON_ACCETTAZIONE'">
                <span class="when">{{ r.occurredAt | date: 'dd/MM/yyyy HH:mm:ss' }}</span>
                <strong>{{ receiptLabels[r.kind] ?? r.kind }}</strong>
                @if (r.recipient) {
                  <span class="muted">· {{ r.recipient }}</span>
                }
                @if (r.errorText) {
                  <span class="error">· {{ r.errorText }}</span>
                }
              </li>
            }
          </ul>
        }

        @if (p.thread.length > 1) {
          <h4>Conversazione</h4>
          <ul class="thread">
            @for (t of p.thread; track t.id) {
              <li [class.current]="t.id === p.id">
                <i [class]="t.direction === 'IN' ? 'pi pi-arrow-down-left' : 'pi pi-arrow-up-right'"></i>
                <span class="when">{{ t.at | date: 'dd/MM/yyyy HH:mm' }}</span>
                @if (t.id === p.id) {
                  <span>{{ t.subject }}</span>
                } @else {
                  <a class="link" (click)="pecId.set(t.id)">{{ t.subject }}</a>
                }
              </li>
            }
          </ul>
        }
      }
      <ng-template #footer>
        @if (pec(); as p) {
          @if (p.hasRaw) {
            <p-button label="Originale (.eml)" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="downloadRaw(p)" />
          }
          @if (p.direction === 'IN' && p.status !== 'DA_CLASSIFICARE' && canClassify && !classifying()) {
            <p-button label="Cambia pratica" icon="pi pi-pencil" severity="secondary" [text]="true" (onClick)="startClassify(p)" />
          }
          @if (p.direction === 'OUT' && p.status === 'ERRORE' && !p.sentAt && canSend) {
            <p-button label="Reinvia" icon="pi pi-refresh" [outlined]="true" [loading]="busy()" (onClick)="resend(p)" />
          }
          @if (p.direction === 'IN' && p.client && canSend) {
            <p-button label="Rispondi" icon="pi pi-reply" (onClick)="reply.emit(p)" />
          }
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .meta { display: flex; gap: 1.5rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.6rem; }
    .meta .muted { margin-right: 0.3rem; }
    .block { display: block; margin-bottom: 0.75rem; }
    .body { white-space: pre-wrap; border: 1px solid var(--p-surface-200); border-radius: 8px; padding: 0.9rem 1rem; max-height: 22rem; overflow: auto; background: var(--p-surface-50); line-height: 1.5; }
    h4 { margin: 1rem 0 0.4rem; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.35rem; }
    .files li, .thread li, .receipts li { display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap; }
    .when { font-variant-numeric: tabular-nums; color: var(--p-text-muted-color); font-size: 0.85rem; }
    .receipts li.bad strong, .error { color: var(--p-red-600); }
    .thread li.current { font-weight: 600; }
    .link { cursor: pointer; color: var(--p-primary-color); }
    .small { font-size: 0.85rem; }
    .classify { border: 1px solid var(--p-orange-200); background: var(--p-orange-50); border-radius: 10px; padding: 0.75rem 1rem; margin-bottom: 0.9rem; }
    .classify p { margin: 0.25rem 0 0.5rem; }
    .right { display: flex; justify-content: flex-end; gap: 0.5rem; }
  `,
})
export class PecDetailDialog {
  private readonly api = inject(PecApi);
  private readonly clientsApi = inject(ClientsApi);
  private readonly contractsApi = inject(ContractsApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly documentsApi = inject(DocumentsApi);
  private readonly messages = inject(MessageService);
  private readonly auth = inject(AuthService);

  /** La PEC aperta (null = chiuso). */
  readonly pecId = model<string | null>(null);
  readonly changed = output<void>();
  readonly reply = output<PecDetail>();

  protected readonly pec = signal<PecDetail | null>(null);
  protected readonly busy = signal(false);
  protected readonly classifying = signal(false);
  protected readonly clientSuggestions = signal<ClientListItem[]>([]);
  protected readonly contracts = signal<ContractListItem[]>([]);
  protected readonly positions = signal<PositionListItem[]>([]);
  protected readonly positionOptions = signal<{ id: string; label: string }[]>([]);
  protected client: ClientListItem | null = null;
  protected readonly contractId = signal<string | null>(null);
  protected readonly positionId = signal<string | null>(null);

  protected readonly statusLabels = PEC_STATUS_LABELS;
  protected readonly statusSeverity = PEC_STATUS_SEVERITY;
  protected readonly correlationLabels = PEC_CORRELATION_LABELS;
  protected readonly receiptLabels = PEC_RECEIPT_LABELS;
  protected readonly canClassify = this.auth.can('pec.classify');
  protected readonly canSend = this.auth.can('pec.send');
  protected readonly size = fileSize;

  constructor() {
    effect(() => {
      const id = this.pecId();
      this.classifying.set(false);
      this.client = null;
      this.contractId.set(null);
      this.positionId.set(null);
      this.contracts.set([]);
      this.positionOptions.set([]);
      if (!id) {
        this.pec.set(null);
        return;
      }
      this.api.get(id).subscribe((p) => {
        this.pec.set(p);
        // Aprirla la segna come letta: si aggiornano elenco e contatori.
        if (p.direction === 'IN') this.changed.emit();
      });
    });
  }

  protected searchClients(e: AutoCompleteCompleteEvent) {
    this.clientsApi.list({ q: e.query, pageSize: 10 }).subscribe((p) => this.clientSuggestions.set(p.items));
  }

  protected clientChosen() {
    this.contractId.set(null);
    this.positionId.set(null);
    this.positionOptions.set([]);
    if (!this.client?.id) return;
    this.contractsApi.list({ clientId: this.client.id, pageSize: 50 }).subscribe((r) => {
      this.contracts.set(r.items);
      if (r.items.length === 1) {
        this.contractId.set(r.items[0].id);
        this.contractChosen();
      }
    });
  }

  protected contractChosen() {
    this.positionId.set(null);
    this.positionOptions.set([]);
    if (!this.contractId()) return;
    this.positionsApi.list({ contractId: this.contractId()!, pageSize: 100 }).subscribe((r) =>
      this.positionOptions.set(r.items.map((p) => ({ id: p.id, label: `${p.lender.name} · ${p.positionNumber}` }))),
    );
  }

  protected startClassify(p: PecDetail) {
    this.classifying.set(true);
    if (p.client) {
      this.client = { id: p.client.id, code: p.client.code, displayName: p.client.name } as ClientListItem;
      this.clientChosen();
    }
  }

  protected classify() {
    const p = this.pec();
    if (!p || !this.client?.id) return;
    this.busy.set(true);
    this.api.classify(p.id, { clientId: this.client.id, contractId: this.contractId(), positionId: this.positionId() }).subscribe({
      next: (d) => {
        this.busy.set(false);
        this.classifying.set(false);
        this.pec.set(d);
        this.messages.add({ severity: 'success', summary: 'PEC collegata alla pratica', detail: d.attachmentList.some((a) => a.documentId) ? 'Gli allegati sono nei documenti del contratto' : undefined });
        this.changed.emit();
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Collegamento non riuscito', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected resend(p: PecDetail) {
    this.busy.set(true);
    this.api.resend(p.id).subscribe({
      next: (d) => {
        this.busy.set(false);
        this.pec.set(d);
        this.messages.add({ severity: 'success', summary: 'PEC rimessa in coda' });
        this.changed.emit();
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Reinvio non possibile', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected openDocument(id: string, filename: string) {
    this.documentsApi.content(id).subscribe((blob) => openBlob(blob, blob.type === 'application/pdf' ? undefined : filename));
  }

  protected downloadRaw(p: PecDetail) {
    this.api.raw(p.id).subscribe((blob) => openBlob(blob, `PEC ${p.token ?? p.id}.eml`));
  }
}
