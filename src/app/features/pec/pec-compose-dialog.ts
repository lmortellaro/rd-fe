import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { MultiSelect } from 'primeng/multiselect';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { DocumentsApi } from '../../core/api/documents.api';
import type { DocumentItem, PecDetail, PositionListItem, SendPecPayload } from '../../core/api/models';
import { PecApi } from '../../core/api/pec.api';
import { PositionsApi } from '../../core/api/positions.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

interface RecipientOption {
  label: string;
  /** Id della posizione (si scrive al creditore o alla società di recupero che l'ha in carico), o `OTHER`. */
  value: string;
}

const OTHER = 'other';

/**
 * Nuova PEC della pratica (o risposta a una PEC ricevuta). Il destinatario di norma è il creditore
 * di una posizione: il gestionale usa la sua PEC e aggiunge all'oggetto il codice che collega la
 * risposta alla pratica.
 */
@Component({
  selector: 'app-pec-compose-dialog',
  imports: [FormsModule, Button, Dialog, InputText, Message, MultiSelect, Select, Textarea, ToggleSwitch],
  template: `
    <p-dialog [header]="replyTo() ? 'Rispondi via PEC' : 'Nuova PEC'" [(visible)]="visible" [modal]="true" [style]="{ width: '46rem' }" [draggable]="false">
      <div class="form-grid">
        @if (!replyTo()) {
          <div class="field span-12">
            <label for="pc-to">Destinatario</label>
            <p-select inputId="pc-to" [options]="recipients()" optionLabel="label" optionValue="value" [ngModel]="recipient()" (ngModelChange)="recipient.set($event)" [fluid]="true" appendTo="body" />
          </div>
        }
        @if (recipient() === OTHER) {
          <div class="field span-12">
            <label for="pc-addr">{{ replyTo() ? 'A' : 'Indirizzi PEC' }}</label>
            <input pInputText id="pc-addr" [(ngModel)]="addresses" placeholder="ufficio@pec.esempio.it, altro@pec.esempio.it" />
            <small class="muted">Separati da virgola. Vuoto in risposta: al mittente della PEC ricevuta.</small>
          </div>
        }
        <div class="field span-12">
          <label for="pc-subject">Oggetto</label>
          <input pInputText id="pc-subject" [(ngModel)]="subject" maxlength="250" />
          <small class="muted">Il codice della pratica (es. [RD-7KQ2M9XA]) viene aggiunto all'oggetto per riconoscere la risposta.</small>
        </div>
        <div class="field span-12">
          <label for="pc-text">Testo</label>
          <textarea pTextarea id="pc-text" rows="9" [(ngModel)]="text"></textarea>
        </div>
        @if (documents().length) {
          <div class="field span-8">
            <label for="pc-att">Allegati dall'archivio della pratica</label>
            <p-multiselect inputId="pc-att" [options]="documents()" optionLabel="filename" optionValue="id" [(ngModel)]="attachments" [fluid]="true" appendTo="body" placeholder="Nessuno" display="chip" [showToggleAll]="false" />
          </div>
        }
        <div class="field span-4">
          <span class="label">Risposta</span>
          <label class="toggle"><p-toggleswitch [(ngModel)]="expectsReply" /> Attendo risposta (SLA)</label>
        </div>
      </div>
      @if (error()) {
        <p-message severity="error" class="mt-2">{{ error() }}</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Invia PEC" icon="pi pi-send" [loading]="busy()" [disabled]="!subject.trim() || !text.trim()" (onClick)="send()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .toggle { display: flex; gap: 0.5rem; align-items: center; min-height: 2.5rem; }
    .mt-2 { margin-top: 0.75rem; display: block; }
  `,
})
export class PecComposeDialog {
  private readonly api = inject(PecApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly documentsApi = inject(DocumentsApi);

  readonly visible = model(false);
  readonly contractId = input<string | null>(null);
  /** Posizione proposta come destinatario. */
  readonly positionId = input<string | null>(null);
  readonly replyTo = input<PecDetail | null>(null);
  readonly sent = output<PecDetail>();

  private readonly positions = signal<PositionListItem[]>([]);
  protected readonly documents = signal<DocumentItem[]>([]);
  protected readonly recipients = computed<RecipientOption[]>(() => [
    ...this.positions()
      .filter((p) => p.status !== 'CHIUSA')
      .map((p) => ({
        label: `${p.collectionAgency ? p.collectionAgency.name + ' (recupero per ' + p.lender.name + ')' : p.lender.name} · ${p.code} (n. ${p.positionNumber})`,
        value: p.id,
      })),
    { label: 'Altro indirizzo PEC…', value: OTHER },
  ]);
  protected readonly recipient = signal<string>(OTHER);
  protected readonly OTHER = OTHER;
  protected addresses = '';
  protected subject = '';
  protected text = '';
  protected attachments: string[] = [];
  protected expectsReply = true;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const reply = this.replyTo();
      const contractId = this.contractId() ?? reply?.contract?.id ?? null;
      this.error.set(null);
      this.addresses = '';
      this.attachments = [];
      this.expectsReply = true;
      this.subject = reply ? `Re: ${reply.subject.replace(/^(re:\s*)+/i, '')}` : '';
      this.text = '';
      this.recipient.set(OTHER);
      this.positions.set([]);
      this.documents.set([]);
      if (!contractId) {
        return;
      }
      this.documentsApi.listForContract(contractId).subscribe((d) => this.documents.set(d.filter((x) => !x.replacedAt)));
      if (reply) return;
      this.positionsApi.list({ contractId, pageSize: 100 }).subscribe((r) => {
        this.positions.set(r.items);
        const wanted = this.positionId();
        this.recipient.set((this.recipients().find((o) => o.value === wanted) ?? this.recipients()[0]).value);
      });
    });
  }

  protected send() {
    const reply = this.replyTo();
    const to = this.addresses
      .split(/[,;\s]+/)
      .map((a) => a.trim())
      .filter(Boolean);
    const body: SendPecPayload = {
      subject: this.subject.trim(),
      text: this.text.trim(),
      expectsReply: this.expectsReply,
      attachmentDocumentIds: this.attachments,
    };
    if (reply) {
      body.replyToId = reply.id;
      if (to.length) body.to = to;
    } else if (this.recipient() !== OTHER) {
      body.positionId = this.recipient();
    } else {
      if (!to.length) {
        this.error.set('Indica almeno un indirizzo PEC');
        return;
      }
      body.to = to;
      if (this.contractId()) body.contractId = this.contractId()!;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.send(body).subscribe({
      next: (p) => {
        this.busy.set(false);
        this.visible.set(false);
        this.sent.emit(p);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
