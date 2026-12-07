import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { WhatsappApi } from '../../core/api/whatsapp.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

const MAX_BYTES = 5 * 1024 * 1024;

/** Simulatore WhatsApp (solo con WHATSAPP_FAKE): fa scrivere un cliente finto, anche con allegati. */
@Component({
  selector: 'app-whatsapp-simulator',
  imports: [FormsModule, RouterLink, Button, InputText, Tag, Textarea],
  template: `
    <div class="head">
      <h3>Simulatore</h3>
      <p-tag severity="warn" value="WhatsApp simulato" icon="pi pi-wrench" />
    </div>
    <p class="muted hint">
      Il server è in modalità simulata (WHATSAPP_FAKE): nessun messaggio reale. Scrivi come se fossi il cliente; le risposte (menu, operatori)
      si vedono nella pagina <a routerLink="/whatsapp">WhatsApp</a>.
    </p>
    <div class="grid">
      <span class="field">
        <label for="wsim-from">Numero del cliente</label>
        <input pInputText id="wsim-from" [(ngModel)]="from" class="mono" />
      </span>
      <span class="field">
        <label for="wsim-name">Nome su WhatsApp</label>
        <input pInputText id="wsim-name" [(ngModel)]="profileName" />
      </span>
      <span class="field wide">
        <label for="wsim-body">Messaggio</label>
        <textarea pTextarea id="wsim-body" [(ngModel)]="body" rows="2" placeholder="es. Buongiorno, oppure 2 per scegliere dal menu"></textarea>
      </span>
      <span class="field wide">
        <label for="wsim-files">Allegati (immagini, PDF; al più 5 MB ciascuno)</label>
        <input id="wsim-files" type="file" multiple accept="image/*,application/pdf" (change)="pick($event)" />
      </span>
    </div>
    <div class="actions">
      <p-button label="Simula messaggio" icon="pi pi-send" [loading]="busy()" [disabled]="!body.trim() && !files.length" (onClick)="send()" />
    </div>
  `,
  styles: `
    .head { display: flex; align-items: center; gap: 0.75rem; }
    .head h3 { margin: 0; }
    .hint { font-size: 0.85rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    .wide { grid-column: 1 / -1; }
    .actions { display: flex; justify-content: flex-end; margin-top: 0.75rem; }
  `,
})
export class WhatsappSimulator {
  private readonly api = inject(WhatsappApi);
  private readonly messages = inject(MessageService);

  protected from = '+393401234567';
  protected profileName = 'Cliente di prova';
  protected body = '';
  protected files: File[] = [];
  protected readonly busy = signal(false);

  protected pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const all = Array.from(input.files ?? []);
    this.files = all.filter((f) => f.size <= MAX_BYTES).slice(0, 5);
    if (this.files.length < all.length) this.messages.add({ severity: 'warn', summary: 'Alcuni file sono stati scartati', detail: 'Al più 5 file da 5 MB' });
  }

  protected async send() {
    this.busy.set(true);
    const media = await Promise.all(this.files.map(async (f) => ({ filename: f.name, mime: f.type || 'application/octet-stream', base64: await toBase64(f) })));
    this.api
      .fakeInbound({ from: this.from.trim(), profileName: this.profileName.trim() || undefined, body: this.body.trim() || undefined, media: media.length ? media : undefined })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.body = '';
          this.messages.add({ severity: 'success', summary: 'Messaggio simulato ricevuto' });
        },
        error: (e) => {
          this.busy.set(false);
          this.messages.add({ severity: 'warn', summary: 'Simulazione non riuscita', detail: apiErrorMessage(e) });
        },
      });
  }
}

function toBase64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}
