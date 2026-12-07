import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { openBlob } from '../core/api/documents.api';
import type { DocumentPlacement, WhatsappMedia } from '../core/api/models';
import { WhatsappApi } from '../core/api/whatsapp.api';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { DocumentPlacementForm } from './document-placement-form';
import { FilePreview } from './file-preview';

/**
 * Allegati di una chat WhatsApp ingranditi (D38): anteprima grande, frecce tra gli allegati della chat,
 * download e catalogazione nei documenti del cliente, del contratto o della posizione.
 */
@Component({
  selector: 'app-whatsapp-lightbox',
  imports: [Button, Dialog, Message, Tag, DocumentPlacementForm, FilePreview],
  template: `
    <p-dialog
      [header]="current()?.filename ?? 'Allegato'"
      [visible]="!!mediaId()"
      (visibleChange)="!$event && mediaId.set(null)"
      [modal]="true"
      [dismissableMask]="true"
      [style]="{ width: 'min(84rem, 96vw)' }"
      [maximizable]="true"
      [draggable]="false"
    >
      @if (current(); as m) {
        <div class="layout">
          <div class="stage">
            @if (index() > 0) {
              <button type="button" class="nav prev" (click)="go(-1)" aria-label="Allegato precedente"><i class="pi pi-chevron-left"></i></button>
            }
            @if (loading()) {
              <div class="muted loading"><i class="pi pi-spin pi-spinner"></i> Caricamento…</div>
            } @else {
              <app-file-preview class="viewer" [blob]="blob()" [name]="m.filename" />
            }
            @if (index() < all().length - 1) {
              <button type="button" class="nav next" (click)="go(1)" aria-label="Allegato successivo"><i class="pi pi-chevron-right"></i></button>
            }
          </div>
          <aside class="side">
            <div class="meta">
              <span class="muted">{{ index() + 1 }} di {{ all().length }}</span>
              <span class="muted">{{ m.mime }}{{ m.size ? ' · ' + size(m.size) : '' }}</span>
            </div>
            @if (m.document; as d) {
              <div class="tags">
                <p-tag value="Nei documenti" severity="success" icon="pi pi-check" />
                <p-tag [value]="d.typeName ?? 'Da catalogare'" [severity]="d.typeName ? 'info' : 'warn'" />
                <p-tag [value]="d.positionCode ? 'Posizione ' + d.positionCode : (d.contractNumber ?? 'Solo cliente')" severity="secondary" />
              </div>
            }
            <h4>{{ m.document ? 'Sposta o ricataloga' : 'Cataloga nei documenti' }}</h4>
            @if (clientId(); as cid) {
              <app-document-placement-form [clientId]="cid" [busy]="busy()" [stacked]="true" (save)="catalog(m, $event)" (cancel)="mediaId.set(null)" />
            } @else {
              <p-message severity="warn">Abbina prima la chat a un cliente: poi l’allegato si cataloga nei suoi documenti.</p-message>
            }
            <div class="grow"></div>
            <p-button label="Scarica" icon="pi pi-download" severity="secondary" [outlined]="true" (onClick)="download(m)" />
          </aside>
        </div>
      }
    </p-dialog>
  `,
  styles: `
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 20rem; gap: 1.25rem; height: min(74vh, 54rem); }
    @media (max-width: 900px) { .layout { grid-template-columns: minmax(0, 1fr); height: auto; } }
    .stage { position: relative; min-height: 0; display: flex; }
    .viewer { flex: 1; min-height: 0; }
    .loading { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.5rem; }
    .nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; width: 2.6rem; height: 2.6rem; border-radius: 50%; border: 0; cursor: pointer; background: var(--p-surface-900); color: var(--p-surface-0); opacity: 0.6; }
    .nav:hover { opacity: 0.9; }
    .prev { left: 0.5rem; }
    .next { right: 0.5rem; }
    .side { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
    .meta { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.85rem; }
    .tags { display: flex; gap: 0.35rem; flex-wrap: wrap; }
    h4 { margin: 0.25rem 0 0; }
    .grow { flex: 1; }
  `,
})
export class WhatsappLightbox {
  private readonly api = inject(WhatsappApi);
  private readonly messages = inject(MessageService);

  /** Allegato aperto (null = chiuso). */
  readonly mediaId = model<string | null>(null);
  /** Tutti gli allegati della chat, per scorrere con le frecce. */
  readonly all = input<WhatsappMedia[]>([]);
  readonly clientId = input<string | null>(null);
  readonly cataloged = output<WhatsappMedia>();

  protected readonly index = computed(() => this.all().findIndex((m) => m.id === this.mediaId()));
  protected readonly current = computed(() => this.all()[this.index()] ?? null);
  protected readonly blob = signal<Blob | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      const m = this.current();
      this.blob.set(null);
      if (!m) return;
      this.loading.set(true);
      this.api.media(m.id).subscribe({
        next: (b) => {
          this.blob.set(b.type && b.type !== 'application/octet-stream' ? b : new Blob([b], { type: m.mime }));
          this.loading.set(false);
        },
        error: (e) => {
          this.loading.set(false);
          this.messages.add({ severity: 'warn', summary: 'Allegato non disponibile', detail: apiErrorMessage(e) });
        },
      });
    });
  }

  protected go(step: number) {
    const next = this.all()[this.index() + step];
    if (next) this.mediaId.set(next.id);
  }

  protected catalog(m: WhatsappMedia, body: DocumentPlacement) {
    this.busy.set(true);
    this.api.catalog(m.id, body).subscribe({
      next: (item) => {
        this.busy.set(false);
        this.cataloged.emit(item);
        this.messages.add({ severity: 'success', summary: 'Allegato catalogato e verificato', detail: `${item.filename} è nei documenti del cliente` });
        // Si passa al prossimo allegato ancora da catalogare, se c'è.
        const next = this.all().slice(this.index() + 1).find((x) => !x.document);
        this.mediaId.set(next?.id ?? null);
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Catalogazione non riuscita', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected download(m: WhatsappMedia) {
    const b = this.blob();
    if (b) openBlob(b, m.filename);
    else this.api.media(m.id).subscribe((x) => openBlob(x, m.filename));
  }

  protected size(bytes: number) {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
}
