import { Component, computed, input, output } from '@angular/core';
import type { WhatsappOption } from '../core/api/models';

/** Come sul telefono del cliente (stesse regole del backend): fino a 3 voci brevi sono pulsanti, altrimenti un elenco. */
export const isQuickReply = (options: WhatsappOption[]) => options.length <= 3 && options.every((o) => o.title.length <= 20);

/**
 * Le voci cliccabili di un messaggio WhatsApp del bot (menu dei reparti): pulsanti di risposta rapida o elenco
 * aperto dal pulsante. Nella chat dell'operatore sono solo da guardare; nel simulatore si toccano.
 */
@Component({
  selector: 'app-whatsapp-options',
  template: `
    @if (quick()) {
      <div class="buttons">
        @for (o of options(); track o.id) {
          <button type="button" class="btn" [disabled]="!clickable()" (click)="picked.emit(o)"><i class="pi pi-reply"></i> {{ o.title }}</button>
        }
      </div>
    } @else {
      <div class="list">
        <div class="list-head"><i class="pi pi-list"></i> {{ button() }}</div>
        @for (o of options(); track o.id) {
          <button type="button" class="row" [disabled]="!clickable()" (click)="picked.emit(o)">
            <span class="txt">
              <span class="title">{{ o.title }}</span>
              @if (o.description) {
                <span class="desc">{{ o.description }}</span>
              }
            </span>
            <span class="radio"></span>
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .buttons { display: flex; flex-direction: column; gap: 0.3rem; }
    .btn { display: flex; align-items: center; justify-content: center; gap: 0.4rem; border: 1px solid var(--p-surface-200); background: var(--p-surface-0); color: var(--p-primary-color); border-radius: 8px; padding: 0.45rem 0.75rem; font: inherit; font-size: 0.9rem; font-weight: 500; }
    .btn .pi { font-size: 0.75rem; }
    .list { border: 1px solid var(--p-surface-200); border-radius: 8px; background: var(--p-surface-0); overflow: hidden; }
    .list-head { display: flex; align-items: center; justify-content: center; gap: 0.4rem; padding: 0.45rem; color: var(--p-primary-color); font-weight: 500; font-size: 0.9rem; border-bottom: 1px solid var(--p-surface-200); }
    .row { width: 100%; display: flex; align-items: center; gap: 0.6rem; text-align: left; border: 0; border-bottom: 1px solid var(--p-surface-100); background: none; padding: 0.45rem 0.75rem; font: inherit; color: var(--p-text-color); }
    .row:last-child { border-bottom: 0; }
    .txt { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .title { font-size: 0.9rem; }
    .desc { font-size: 0.75rem; color: var(--p-text-muted-color); }
    .radio { width: 1rem; height: 1rem; border-radius: 50%; border: 2px solid var(--p-surface-400); flex: none; }
    button:not(:disabled) { cursor: pointer; }
    button:not(:disabled):hover { background: var(--p-primary-50); }
    button:disabled { cursor: default; }
    .btn:disabled, .row:disabled { opacity: 1; }
  `,
})
export class WhatsappOptions {
  readonly options = input.required<WhatsappOption[]>();
  /** Testo del pulsante che apre l'elenco. */
  readonly button = input('Scegli');
  readonly clickable = input(false);
  readonly picked = output<WhatsappOption>();
  protected readonly quick = computed(() => isQuickReply(this.options()));
}
