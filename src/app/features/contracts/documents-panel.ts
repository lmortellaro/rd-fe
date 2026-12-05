import { DatePipe } from '@angular/common';
import { PhotoPagesDialog, type EditedPages } from '../../shared/photo-pages/photo-pages-dialog';
import { Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import { DocumentsApi, DocumentTypesApi, openBlob } from '../../core/api/documents.api';
import {
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_REQUEST_STATUS_SEVERITY,
  DOCUMENT_SOURCE_LABELS,
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_SEVERITY,
} from '../../core/api/labels';
import { ContractsApi } from '../../core/api/contracts.api';
import type { ContractDetail, DocumentItem, DocumentKit, DocumentRequestsSummary, DocumentType, UploadLinkInfo, UploadLinkResult } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/** Formati accettati dal BE (verificati dai byte del file). */
export const UPLOAD_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,application/pdf,image/jpeg,image/png,image/webp,image/heic';

/**
 * Documenti del contratto: richieste al cliente (dal kit, alla firma) con caricamento e verifica,
 * e l'elenco di tutti i file del contratto.
 */
@Component({
  selector: 'app-documents-panel',
  imports: [DatePipe, FormsModule, Button, Dialog, InputText, Message, ProgressBar, Select, TableModule, Tag, Textarea, Tooltip, PhotoPagesDialog],
  template: `
    <input #fileInput type="file" hidden [accept]="accept" (change)="fileChosen($event)" />
    <app-photo-pages-dialog [(visible)]="photos" [title]="photosTitle()" [busy]="uploadingType() !== null" [allowPdf]="false" (done)="sendPages($event)" />
    <app-photo-pages-dialog #editor [(visible)]="editorOpen" [title]="editTitle()" [busy]="savingEdit()" [allowPdf]="false" (edited)="saveEdit($event)" />

    @if (summary()?.complete && contract().phase === 'ONBOARDING' && contract().status === 'ATTIVO') {
      <div class="cta">
        <i class="pi pi-check-circle"></i>
        <div class="grow">
          <strong>Documentazione completa</strong>
          <div class="muted">Tutti i documenti obbligatori sono validati: la pratica può passare in lavorazione.</div>
        </div>
        @if (canProcess()) {
          <p-button label="Avvia lavorazione" icon="pi pi-play" (onClick)="startOpen = true" />
        }
      </div>
    }

    @if (contract().signedAt && summary()?.items?.length) {
      <section class="linkbox">
        <div class="grow">
          <div class="font-medium"><i class="pi pi-link"></i> Link per il cliente</div>
          @if (uploadLink(); as l) {
            @if (l.active) {
              <div class="muted small">
                Attivo fino al {{ l.expiresAt | date: 'dd/MM/yyyy' }} ·
                {{ l.uploads === 1 ? '1 file caricato' : l.uploads + ' file caricati' }} dal cliente
                @if (l.lastUsedAt) {
                  · ultimo il {{ l.lastUsedAt | date: 'dd/MM/yyyy HH:mm' }}
                }
              </div>
            } @else {
              <div class="muted small">Nessun link attivo (l'ultimo è {{ l.expiresAt < now ? 'scaduto' : 'stato disattivato' }}).</div>
            }
          } @else {
            <div class="muted small">Nessun link inviato.</div>
          }
        </div>
        @if (canWrite()) {
          <p-button label="Invia nuovo link per email" icon="pi pi-envelope" size="small" [outlined]="true" (onClick)="newLink(true)" [loading]="linkBusy()" />
          <p-button label="Crea link da copiare" icon="pi pi-copy" size="small" [text]="true" (onClick)="newLink(false)" [disabled]="linkBusy()" />
          @if (uploadLink()?.active) {
            <p-button label="Disattiva" icon="pi pi-ban" size="small" severity="danger" [text]="true" (onClick)="revokeLink()" />
          }
        }
      </section>
    }

    <section class="block">
      <div class="head">
        <div>
          <h3>Documenti richiesti al cliente</h3>
          @if (summary(); as s) {
            @if (s.items.length) {
              <div class="progress">
                <p-progressbar [value]="percent()" [showValue]="false" class="bar" />
                <span class="muted">Obbligatori validati: <strong>{{ s.requiredValidated }} / {{ s.requiredTotal }}</strong></span>
                @if (s.complete) {
                  <p-tag value="Documentazione completa" severity="success" icon="pi pi-check" />
                }
              </div>
            } @else {
              <p class="muted">
                @if (contract().signedAt) {
                  Nessun documento richiesto. Applica un kit o aggiungi i documenti uno per uno.
                } @else {
                  Alla firma verranno richiesti i documenti del kit {{ kitName() }}.
                }
              </p>
            }
          }
        </div>
        @if (canWrite()) {
          <div class="tools">
            <p-select [options]="kits()" optionLabel="name" optionValue="id" [(ngModel)]="kitToApply" placeholder="Applica un kit…" [showClear]="true" appendTo="body" class="w-14rem" />
            <p-button label="Applica" [text]="true" [disabled]="!kitToApply" (onClick)="applyKit()" />
            <p-select [options]="types()" optionLabel="name" optionValue="id" [(ngModel)]="typeToAdd" placeholder="Richiedi un documento…" [filter]="true" appendTo="body" class="w-16rem" />
            <p-button label="Richiedi" icon="pi pi-plus" [text]="true" [disabled]="!typeToAdd" (onClick)="addRequest()" />
          </div>
        }
      </div>

      @if (summary()?.items?.length) {
        <p-table [value]="summary()!.items" size="small">
          <ng-template #header>
            <tr><th>Documento</th><th style="width: 9rem">Stato</th><th>File ricevuto</th><th style="width: 19rem"></th></tr>
          </ng-template>
          <ng-template #body let-r>
            <tr>
              <td>
                <span class="font-medium">{{ r.type.name }}</span>
                @if (!r.required) {
                  <small class="muted"> · facoltativo</small>
                }
              </td>
              <td><p-tag [value]="reqLabel[r.status]" [severity]="reqSeverity[r.status]" /></td>
              <td>
                @if (r.document) {
                  <a class="link" (click)="open(r.document.id)">{{ r.document.filename }}</a>
                  <br /><small class="muted">{{ r.document.createdAt | date: 'dd/MM/yyyy HH:mm' }}</small>
                } @else if (rejectedFor(r.type.id); as rej) {
                  <small class="rejected">Ultimo file rifiutato: {{ rej.rejectionReason }}</small>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td class="actions">
                @if (canWrite()) {
                  @if (r.status === 'RICEVUTO' && r.document) {
                    <p-button label="Valida" icon="pi pi-check" size="small" severity="success" [outlined]="true" (onClick)="validate(r.document.id)" [loading]="busy() === r.document.id" />
                    <p-button label="Rifiuta" icon="pi pi-times" size="small" severity="danger" [text]="true" (onClick)="askReject(r.document.id, r.type.name)" />
                  }
                  @if (r.document && editable(docById(r.document.id)); as d) {
                    <p-button icon="pi pi-pencil" size="small" severity="secondary" [text]="true" pTooltip="Modifica pagine (ritaglia, ruota, elimina)" (onClick)="editPages(d)" />
                  } @else if (r.status === 'RICHIESTO') {
                    <p-button label="Carica" icon="pi pi-upload" size="small" [outlined]="true" (onClick)="pick(r.type.id)" [loading]="uploadingType() === r.type.id" />
                    <p-button icon="pi pi-camera" size="small" [text]="true" pTooltip="Da foto (ritaglio, più pagine)" (onClick)="pickPhotos(r.type.id, r.type.name)" />
                    <p-button icon="pi pi-trash" size="small" severity="secondary" [text]="true" pTooltip="Non richiedere più" (onClick)="removeRequest(r.id)" />
                  }
                }
              </td>
            </tr>
          </ng-template>
        </p-table>
      }
    </section>

    <section class="block">
      <div class="head">
        <h3>Tutti i documenti del contratto</h3>
        @if (canWrite()) {
          <div class="tools">
            <p-select [options]="types()" optionLabel="name" optionValue="id" [(ngModel)]="otherType" placeholder="Tipo (facoltativo)" [showClear]="true" [filter]="true" appendTo="body" class="w-16rem" />
            <p-button label="Carica documento" icon="pi pi-upload" [outlined]="true" (onClick)="pick(otherType ?? null)" [loading]="uploadingType() === (otherType ?? '')" />
            <p-button label="Da foto" icon="pi pi-camera" [text]="true" (onClick)="pickPhotos(otherType ?? null, null)" />
          </div>
        }
      </div>
      <p-table [value]="documents()" size="small">
        <ng-template #header>
          <tr><th>Documento</th><th>Origine</th><th>Stato</th><th>Data</th><th class="num">Dimensione</th><th style="width: 12rem"></th></tr>
        </ng-template>
        <ng-template #body let-d>
          <tr>
            <td>
              <a class="link" (click)="open(d.id)">{{ d.filename }}</a>
              @if (d.type) {
                <br /><small class="muted">{{ d.type.name }}</small>
              }
              @if (d.previousVersionId) {
                <br /><a class="link small" (click)="showVersions(d)"><i class="pi pi-history"></i> Versioni precedenti</a>
              }
            </td>
            <td>{{ sourceLabel[d.source] }}</td>
            <td>
              <p-tag [value]="docLabel[d.status]" [severity]="docSeverity[d.status]" />
              @if (d.rejectionReason) {
                <br /><small class="rejected">{{ d.rejectionReason }}</small>
              }
            </td>
            <td>{{ d.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td class="num">{{ size(d.size) }}</td>
            <td class="actions">
              @if (canWrite() && d.status === 'RICEVUTO') {
                <p-button icon="pi pi-check" size="small" severity="success" [text]="true" pTooltip="Valida" (onClick)="validate(d.id)" />
                <p-button icon="pi pi-times" size="small" severity="danger" [text]="true" pTooltip="Rifiuta" (onClick)="askReject(d.id, d.filename)" />
              }
              @if (editable(d)) {
                <p-button icon="pi pi-pencil" size="small" severity="secondary" [text]="true" pTooltip="Modifica pagine (ritaglia, ruota, elimina)" (onClick)="editPages(d)" />
              }
              <p-button icon="pi pi-external-link" size="small" severity="secondary" [text]="true" pTooltip="Apri" (onClick)="open(d.id)" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="muted">Nessun documento</td></tr></ng-template>
      </p-table>
      <p class="muted hint">Formati ammessi: PDF, JPEG, PNG, WebP, HEIC. Il tipo è verificato sul contenuto del file.</p>
    </section>

    <p-dialog header="Link per caricare i documenti" [visible]="!!createdLink()" (visibleChange)="!$event && createdLink.set(null)" [modal]="true" [style]="{ width: '40rem' }" [draggable]="false">
      @if (createdLink(); as c) {
        @if (c.email?.status === 'IN_CODA') {
          <p-message severity="success" icon="pi pi-envelope" class="mb-3">Inviato per email a <strong>{{ c.email?.to }}</strong>.</p-message>
        } @else if (c.email?.status === 'ERRORE') {
          <p-message severity="warn" class="mb-3">Email non inviata: {{ c.email?.error }}. Invia il link in un altro modo.</p-message>
        }
        <p>Il cliente apre il link e carica i documenti richiesti dal telefono o dal computer. Il link precedente non funziona più.</p>
        <div class="link-row">
          <input pInputText [value]="c.link" readonly (focus)="$any($event.target).select()" aria-label="Link per il caricamento" />
          <p-button icon="pi pi-copy" label="Copia" (onClick)="copy(c.link)" />
        </div>
        <p class="muted small mt-3">Valido fino al {{ c.info.expiresAt | date: 'dd/MM/yyyy' }}. Il link è mostrato solo ora.</p>
      }
    </p-dialog>

    <p-dialog [header]="'Versioni precedenti · ' + (versions()?.doc?.filename ?? '')" [visible]="!!versions()" (visibleChange)="!$event && versions.set(null)" [modal]="true" [style]="{ width: '40rem' }" [draggable]="false">
      @if (versions(); as v) {
        <p class="muted small">La versione attuale è quella in elenco; le precedenti restano archiviate con il loro file originale.</p>
        <p-table [value]="v.list" size="small">
          <ng-template #header>
            <tr><th>File</th><th>Caricata il</th><th>Sostituita il</th><th class="num">Dimensione</th><th></th></tr>
          </ng-template>
          <ng-template #body let-x>
            <tr>
              <td><a class="link" (click)="open(x.id)">{{ x.filename }}</a></td>
              <td>{{ x.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td>{{ x.replacedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td class="num">{{ size(x.size) }}</td>
              <td class="actions"><p-button icon="pi pi-external-link" size="small" severity="secondary" [text]="true" pTooltip="Apri" (onClick)="open(x.id)" /></td>
            </tr>
          </ng-template>
        </p-table>
      }
    </p-dialog>

    <p-dialog header="Avvia lavorazione" [(visible)]="startOpen" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
      <p>La pratica {{ contract().number }} passa dalla fase <strong>Onboarding</strong> a <strong>Lavorazione</strong>.</p>
      @if (contract().withdrawalDeadline && contract().withdrawalDeadline! >= today) {
        <p-message severity="warn">Il periodo di recesso è ancora in corso (fino al {{ contract().withdrawalDeadline | date: 'dd/MM/yyyy' }}).</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="startOpen = false" />
        <p-button label="Avvia lavorazione" icon="pi pi-play" (onClick)="startProcessing()" [loading]="starting()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Rifiuta documento" [(visible)]="rejectOpen" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
      <p>
        <strong>{{ rejecting?.label }}</strong>: il documento torna tra quelli da ricevere. Il motivo resta nello storico.
      </p>
      <label for="reject-reason" class="font-medium">Motivo</label>
      <textarea pTextarea id="reject-reason" rows="3" [(ngModel)]="rejectReason" [fluid]="true" placeholder="es. documento scaduto, pagine mancanti, illeggibile"></textarea>
      @if (rejectError()) {
        <p-message severity="error" class="mt-2">{{ rejectError() }}</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="rejectOpen = false" />
        <p-button label="Rifiuta" severity="danger" icon="pi pi-times" (onClick)="reject()" [disabled]="rejectReason.trim().length < 3" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1.5rem; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
    h3 { margin: 0 0 0.4rem; font-size: 1.05rem; }
    .progress { display: flex; align-items: center; gap: 0.75rem; }
    .bar { width: 12rem; height: 0.5rem; }
    .tools { display: flex; align-items: center; gap: 0.25rem; flex-wrap: wrap; }
    .actions { text-align: right; white-space: nowrap; }
    .num { text-align: right; }
    .link { cursor: pointer; color: var(--p-primary-color); }
    .rejected { color: var(--p-red-600); }
    .hint { font-size: 0.8rem; margin: 0.5rem 0 0; }
    .small { font-size: 0.85rem; }
    .grow { flex: 1; }
    .cta { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.25rem; border-radius: 10px; background: var(--p-green-50); border: 1px solid var(--p-green-200); }
    .cta > i { font-size: 1.6rem; color: var(--p-green-600); }
    .linkbox { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; padding: 0.75rem 1rem; border: 1px solid var(--p-surface-200); border-radius: 10px; }
    .linkbox i { color: var(--p-primary-color); }
    .link-row { display: flex; gap: 0.5rem; }
    .link-row input { flex: 1; font-family: var(--font-mono, monospace); font-size: 0.85rem; }
  `,
})
export class DocumentsPanel {
  readonly contract = input.required<ContractDetail>();
  /** Il contratto va ricaricato (es. documentazione completata). */
  readonly changed = output<void>();

  private readonly api = inject(DocumentsApi);
  private readonly catalog = inject(DocumentTypesApi);
  private readonly messages = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  private readonly editor = viewChild.required<PhotoPagesDialog>('editor');

  protected readonly accept = UPLOAD_ACCEPT;
  protected readonly reqLabel = DOCUMENT_REQUEST_STATUS_LABELS as Record<string, string>;
  protected readonly reqSeverity = DOCUMENT_REQUEST_STATUS_SEVERITY as Record<string, 'secondary' | 'warn' | 'success'>;
  protected readonly docLabel = DOCUMENT_STATUS_LABELS as Record<string, string>;
  protected readonly docSeverity = DOCUMENT_STATUS_SEVERITY as Record<string, 'warn' | 'success' | 'danger'>;
  protected readonly sourceLabel = DOCUMENT_SOURCE_LABELS as Record<string, string>;

  protected readonly summary = signal<DocumentRequestsSummary | null>(null);
  protected readonly documents = signal<DocumentItem[]>([]);
  protected readonly types = signal<DocumentType[]>([]);
  protected readonly kits = signal<DocumentKit[]>([]);
  protected readonly busy = signal<string | null>(null);
  protected readonly uploadingType = signal<string | null>(null);
  protected readonly canWrite = computed(() => this.auth.can('documents.write'));
  protected readonly canProcess = computed(() => this.auth.can('contracts.process'));
  private readonly contracts = inject(ContractsApi);
  protected readonly uploadLink = signal<UploadLinkInfo | null>(null);
  protected readonly createdLink = signal<UploadLinkResult | null>(null);
  protected readonly linkBusy = signal(false);
  protected readonly starting = signal(false);
  protected startOpen = false;
  protected readonly now = new Date().toISOString();
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly percent = computed(() => {
    const s = this.summary();
    return s && s.requiredTotal ? Math.round((s.requiredValidated / s.requiredTotal) * 100) : 0;
  });
  protected readonly kitName = computed(() => {
    const k = this.kits().find((x) => x.isDefault);
    return k ? `"${k.name}"` : 'predefinito';
  });

  protected kitToApply: string | null = null;
  protected typeToAdd: string | null = null;
  protected otherType: string | null = null;
  private pendingType: string | null = null;

  protected rejectOpen = false;
  protected rejecting: { id: string; label: string } | null = null;
  protected rejectReason = '';
  protected readonly rejectError = signal<string | null>(null);

  constructor() {
    this.catalog.types().subscribe((t) => this.types.set(t));
    this.catalog.kits().subscribe((k) => this.kits.set(k));
    effect(() => this.load(this.contract().id));
  }

  private load(contractId = this.contract().id) {
    this.api.requests(contractId).subscribe((s) => this.summary.set(s));
    this.api.uploadLink(contractId).subscribe((r) => this.uploadLink.set(r.link));
    this.api.listForContract(contractId).subscribe((d) => this.documents.set(d.slice().reverse()));
  }

  protected newLink(sendEmail: boolean) {
    this.linkBusy.set(true);
    this.api.createUploadLink(this.contract().id, sendEmail).subscribe({
      next: (r) => {
        this.linkBusy.set(false);
        this.uploadLink.set(r.info);
        this.createdLink.set(r);
      },
      error: (e) => {
        this.linkBusy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Link non creato', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected revokeLink() {
    this.api.revokeUploadLink(this.contract().id).subscribe((r) => {
      this.uploadLink.set(r.link);
      this.messages.add({ severity: 'info', summary: 'Link disattivato', detail: 'Il cliente non può più caricare documenti da quel link.' });
    });
  }

  protected async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.messages.add({ severity: 'success', summary: 'Link copiato' });
    } catch {
      this.messages.add({ severity: 'warn', summary: 'Copia non riuscita', detail: 'Seleziona il link e copialo a mano' });
    }
  }

  protected startProcessing() {
    this.starting.set(true);
    this.contracts.startProcessing(this.contract().id).subscribe({
      next: () => {
        this.starting.set(false);
        this.startOpen = false;
        this.messages.add({ severity: 'success', summary: 'Lavorazione avviata' });
        this.changed.emit();
      },
      error: (e) => {
        this.starting.set(false);
        this.startOpen = false;
        this.messages.add({ severity: 'warn', summary: 'Lavorazione non avviata', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  /** Ultimo documento rifiutato di un tipo (per mostrare il motivo accanto alla richiesta riaperta). */
  protected rejectedFor(typeId: string) {
    return this.documents().find((d) => d.type?.id === typeId && d.status === 'RIFIUTATO') ?? null;
  }

  protected size(bytes: number) {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  }

  protected pick(typeId: string | null) {
    this.pendingType = typeId;
    this.fileInput().nativeElement.value = '';
    this.fileInput().nativeElement.click();
  }

  protected readonly photos = signal(false);
  protected readonly photosTitle = signal('Documento da foto');

  protected pickPhotos(typeId: string | null, name: string | null) {
    this.pendingType = typeId;
    this.photosTitle.set(name ?? this.types().find((t) => t.id === typeId)?.name ?? 'Documento da foto');
    this.photos.set(true);
  }

  // Modifica delle pagine di un documento esistente (nuova versione).
  protected readonly editorOpen = signal(false);
  protected readonly editTitle = signal('');
  protected readonly savingEdit = signal(false);
  protected readonly versions = signal<{ doc: DocumentItem; list: DocumentItem[] } | null>(null);
  private editingDoc: DocumentItem | null = null;

  protected docById(id: string) {
    return this.documents().find((d) => d.id === id) ?? null;
  }

  /** Si modificano PDF e immagini arrivati da fuori; i documenti generati o firmati no. */
  protected editable(d: DocumentItem | null): DocumentItem | null {
    const ok =
      !!d && this.canWrite() && !d.replacedAt && ['UPLOAD', 'EMAIL', 'PEC'].includes(d.source) && ['application/pdf', 'image/jpeg', 'image/png'].includes(d.mime);
    return ok ? d : null;
  }

  protected editPages(d: DocumentItem) {
    this.editingDoc = d;
    this.editTitle.set(`Modifica pagine · ${d.type?.name ?? d.filename}`);
    this.api.content(d.id).subscribe({
      next: (blob) => void this.editor().edit(blob, d.mime),
      error: (e) => this.messages.add({ severity: 'error', summary: 'Documento non disponibile', detail: apiErrorMessage(e) }),
    });
  }

  protected saveEdit(out: EditedPages) {
    const d = this.editingDoc;
    if (!d) return;
    this.savingEdit.set(true);
    this.api.editPages(d.id, out.layout, out.images).subscribe({
      next: (nd) => {
        this.savingEdit.set(false);
        this.editorOpen.set(false);
        const n = out.layout.length;
        this.messages.add({
          severity: 'success',
          summary: 'Nuova versione salvata',
          detail: `${nd.filename}: ${n} ${n === 1 ? 'pagina' : 'pagine'}. La versione precedente resta archiviata.`,
        });
        this.load();
      },
      error: (e) => {
        this.savingEdit.set(false);
        this.messages.add({ severity: 'error', summary: 'Modifica non salvata', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected showVersions(d: DocumentItem) {
    this.api.versions(d.id).subscribe((list) => this.versions.set({ doc: d, list }));
  }

  protected sendPages(pages: Blob[]) {
    const typeId = this.pendingType ?? undefined;
    this.uploadingType.set(typeId ?? '');
    this.api.uploadPages(this.contract().id, pages, { typeId }).subscribe({
      next: (d) => {
        this.uploadingType.set(null);
        this.photos.set(false);
        this.otherType = null;
        this.messages.add({ severity: 'success', summary: 'Documento caricato', detail: `${d.filename} (${pages.length} ${pages.length === 1 ? 'pagina' : 'pagine'})` });
        this.load();
      },
      error: (e) => {
        this.uploadingType.set(null);
        this.messages.add({ severity: 'error', summary: 'Caricamento non riuscito', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected fileChosen(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const typeId = this.pendingType ?? undefined;
    this.uploadingType.set(typeId ?? '');
    this.api.upload(this.contract().id, file, { typeId }).subscribe({
      next: (d) => {
        this.uploadingType.set(null);
        this.otherType = null;
        this.messages.add({ severity: 'success', summary: 'Documento caricato', detail: d.type?.name ?? d.filename });
        this.load();
      },
      error: (e) => {
        this.uploadingType.set(null);
        this.messages.add({ severity: 'error', summary: 'Caricamento non riuscito', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected open(id: string) {
    // Con lo storage S3 si apre il link a tempo; con il disco locale il file passa dall'API.
    this.api.downloadUrl(id).subscribe((r) => {
      if (r.url) window.open(r.url, '_blank', 'noopener');
      else this.api.content(id).subscribe((blob) => openBlob(blob));
    });
  }

  protected validate(id: string) {
    this.busy.set(id);
    const wasComplete = this.summary()?.complete;
    this.api.review(id, 'VALIDATO').subscribe({
      next: () => {
        this.busy.set(null);
        this.api.requests(this.contract().id).subscribe((s) => {
          this.summary.set(s);
          if (s.complete && !wasComplete) {
            this.messages.add({ severity: 'success', summary: 'Documentazione completa', detail: 'Si può avviare la lavorazione.' });
            this.changed.emit();
          }
        });
        this.api.listForContract(this.contract().id).subscribe((d) => this.documents.set(d.slice().reverse()));
      },
      error: (e) => {
        this.busy.set(null);
        this.messages.add({ severity: 'error', summary: 'Operazione non riuscita', detail: apiErrorMessage(e) });
      },
    });
  }

  protected askReject(id: string, label: string) {
    this.rejecting = { id, label };
    this.rejectReason = '';
    this.rejectError.set(null);
    this.rejectOpen = true;
  }

  protected reject() {
    const r = this.rejecting;
    if (!r) return;
    this.api.review(r.id, 'RIFIUTATO', this.rejectReason.trim()).subscribe({
      next: () => {
        this.rejectOpen = false;
        this.messages.add({ severity: 'info', summary: 'Documento rifiutato', detail: 'Va richiesto di nuovo al cliente.' });
        this.load();
      },
      error: (e) => this.rejectError.set(apiErrorMessage(e)),
    });
  }

  protected addRequest() {
    if (!this.typeToAdd) return;
    this.api.addRequest(this.contract().id, this.typeToAdd).subscribe({
      next: (s) => {
        this.summary.set(s);
        this.typeToAdd = null;
      },
      error: (e) => this.messages.add({ severity: 'error', summary: 'Richiesta non aggiunta', detail: apiErrorMessage(e) }),
    });
  }

  protected applyKit() {
    if (!this.kitToApply) return;
    this.api.applyKit(this.contract().id, this.kitToApply).subscribe({
      next: (s) => {
        this.summary.set(s);
        this.kitToApply = null;
        this.messages.add({ severity: 'success', summary: 'Kit applicato' });
      },
      error: (e) => this.messages.add({ severity: 'error', summary: 'Kit non applicato', detail: apiErrorMessage(e) }),
    });
  }

  protected removeRequest(id: string) {
    this.api.removeRequest(id).subscribe({
      next: (s) => this.summary.set(s),
      error: (e) => this.messages.add({ severity: 'error', summary: 'Operazione non riuscita', detail: apiErrorMessage(e) }),
    });
  }
}
