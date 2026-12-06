import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, model, output, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import type { RetentionCheck } from '../../core/api/models';
import { RetentionApi } from '../../core/api/retention.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/**
 * Conferma dell'anonimizzazione di un cliente (D36): controlla se è possibile, chiede il motivo se il
 * termine di conservazione non è scaduto e il codice del cliente riscritto (operazione irreversibile).
 */
@Component({
  selector: 'app-anonymize-dialog',
  imports: [DatePipe, FormsModule, Button, Dialog, InputText, Message, Textarea],
  template: `
    <p-dialog header="Anonimizzare il cliente?" [(visible)]="visible" [modal]="true" [style]="{ width: '36rem' }" [draggable]="false">
      @if (check(); as ch) {
        @if (!ch.canAnonymize) {
          <p-message severity="warn" class="block mb-3">Non si può anonimizzare: {{ ch.blockers.join('; ') }}.</p-message>
        } @else {
          <p class="lead">
            <strong>{{ clientName() }}</strong> ({{ clientCode() }}): verranno cancellati dati anagrafici e di contatto, note, testi di email e PEC,
            eventi della timeline e {{ ch.documents === 1 ? '1 file' : ch.documents + ' file' }} dall’archivio. Restano codici, date e importi.
            <strong>Non si può annullare.</strong>
          </p>
          @if (ch.retentionExpired) {
            <p-message severity="info" class="block mb-3">Termine di conservazione scaduto il {{ ch.retainUntil | date: 'dd/MM/yyyy' }}.</p-message>
          } @else {
            <p-message severity="warn" class="block mb-3">
              La conservazione è prevista fino al {{ ch.retainUntil | date: 'dd/MM/yyyy' }}. Anonimizza prima solo se non ci sono obblighi di legge
              che lo impediscono (es. richiesta di cancellazione del cliente valutata) e scrivi il motivo.
            </p-message>
            <label for="an-reason">Motivo</label>
            <textarea pTextarea id="an-reason" rows="2" [(ngModel)]="reason" class="w-full mb-3" placeholder="Es. richiesta di cancellazione del 05/12/2026, protocollo PEC n. …"></textarea>
          }
          <label for="an-code">Per confermare scrivi il codice del cliente: <strong class="mono">{{ clientCode() }}</strong></label>
          <input pInputText id="an-code" [(ngModel)]="code" class="w-full" autocomplete="off" />
          @if (error()) {
            <p-message severity="error" class="block mt-3">{{ error() }}</p-message>
          }
        }
      } @else {
        <p class="muted">Controllo in corso…</p>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Anonimizza" icon="pi pi-eraser" severity="danger" [loading]="busy()" [disabled]="!ready() || !code.trim()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .block { display: block; }
    .lead { margin: 0 0 1rem; line-height: 1.5; }
    label { display: block; font-size: 0.85rem; font-weight: 500; margin-bottom: 0.35rem; }
    .w-full { width: 100%; }
    .mb-3 { margin-bottom: 0.75rem; }
    .mt-3 { margin-top: 0.75rem; }
  `,
})
export class AnonymizeDialog {
  private readonly api = inject(RetentionApi);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly clientId = input.required<string>();
  readonly clientCode = input.required<string>();
  readonly clientName = input.required<string>();
  readonly done = output<void>();

  protected readonly check = signal<RetentionCheck | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected code = '';
  protected reason = '';
  protected readonly ready = computed(() => {
    const ch = this.check();
    return !!ch?.canAnonymize;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.check.set(null);
      this.error.set(null);
      this.code = '';
      this.reason = '';
      this.api.check(this.clientId()).subscribe({
        next: (c) => this.check.set(c),
        error: (e) => this.error.set(apiErrorMessage(e)),
      });
    });
  }

  protected confirm() {
    this.busy.set(true);
    this.error.set(null);
    this.api.anonymize(this.clientId(), { confirmCode: this.code, reason: this.reason }).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.visible.set(false);
        this.messages.add({ severity: 'success', summary: 'Cliente anonimizzato', detail: `${r.documents + r.pecFiles} file cancellati` });
        this.done.emit();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
