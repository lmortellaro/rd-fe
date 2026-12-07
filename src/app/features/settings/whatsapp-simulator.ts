import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { WhatsappApi } from '../../core/api/whatsapp.api';
import type { WhatsappOption } from '../../core/api/models';
import { SettingsApi } from '../../core/api/settings.api';
import { WhatsappOptions } from '../../shared/whatsapp-options';
import { apiErrorMessage } from '../../core/http/api.interceptor';

const MAX_BYTES = 5 * 1024 * 1024;

/** Simulatore WhatsApp (solo con WHATSAPP_FAKE): fa scrivere un cliente finto, anche con allegati. */
@Component({
  selector: 'app-whatsapp-simulator',
  imports: [FormsModule, RouterLink, Button, InputText, Tag, Textarea, WhatsappOptions],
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
    @if (menu(); as m) {
      <div class="phone">
        <div class="phone-head"><i class="pi pi-whatsapp"></i> Il telefono del cliente: tocca una voce</div>
        <div class="phone-body">
          @if (m.body) {
            <div class="bubble">{{ m.body }}</div>
          }
          <app-whatsapp-options class="opts" [options]="m.options" [button]="button()" [clickable]="!busy()" (picked)="tap($event)" />
        </div>
      </div>
    }
  `,
  styles: `
    .head { display: flex; align-items: center; gap: 0.75rem; }
    .head h3 { margin: 0; }
    .hint { font-size: 0.85rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    .wide { grid-column: 1 / -1; }
    .actions { display: flex; justify-content: flex-end; margin-top: 0.75rem; }
    .phone { margin-top: 1rem; max-width: 24rem; border: 1px solid var(--p-content-border-color); border-radius: 14px; overflow: hidden; }
    .phone-head { background: var(--p-primary-color); color: var(--p-primary-contrast-color); padding: 0.5rem 0.8rem; font-size: 0.85rem; font-weight: 500; }
    .phone-body { background: var(--p-surface-100); padding: 0.9rem; display: flex; flex-direction: column; gap: 0.4rem; }
    .bubble { background: var(--p-surface-0); border-radius: 10px; border-top-left-radius: 3px; padding: 0.55rem 0.75rem; white-space: pre-line; font-size: 0.9rem; box-shadow: 0 1px 1px rgb(0 0 0 / 0.08); }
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
  /** Ultimo menu ricevuto dal cliente simulato, se non ha ancora scelto. */
  protected readonly menu = signal<{ body: string | null; options: WhatsappOption[] } | null>(null);
  protected readonly button = signal('Scegli');

  constructor() {
    inject(SettingsApi).get().subscribe((s) => this.button.set(s.values['whatsapp.menu_button']));
  }

  /** Il cliente tocca una voce: Twilio manda l'id della voce e il titolo come testo. */
  protected tap(o: WhatsappOption) {
    this.deliver({ from: this.from.trim(), profileName: this.profileName.trim() || undefined, body: o.title, choiceId: o.id }, `Toccato “${o.title}”`);
  }

  private deliver(body: Parameters<WhatsappApi['fakeInbound']>[0], summary: string) {
    this.busy.set(true);
    this.api.fakeInbound(body).subscribe({
      next: () => {
        this.busy.set(false);
        this.body = '';
        this.messages.add({ severity: 'success', summary });
        this.loadMenu();
      },
      error: (e) => {
        this.busy.set(false);
        this.messages.add({ severity: 'warn', summary: 'Simulazione non riuscita', detail: apiErrorMessage(e) });
      },
    });
  }

  /** Cerca la chat del numero simulato: se l'ultimo messaggio è il menu del bot, lo mostra da toccare. */
  private loadMenu() {
    const digits = this.from.replace(/\D/g, '');
    this.api.conversations({ queue: 'all', q: digits, pageSize: 1 }).subscribe((p) => {
      const c = p.items[0];
      if (!c) return this.menu.set(null);
      this.api.messages(c.id).subscribe((list) => {
        const last = [...list].reverse().find((m) => m.kind !== 'NOTE');
        this.menu.set(last?.kind === 'BOT' && last.options?.length ? { body: last.body, options: last.options } : null);
      });
    });
  }

  protected pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const all = Array.from(input.files ?? []);
    this.files = all.filter((f) => f.size <= MAX_BYTES).slice(0, 5);
    if (this.files.length < all.length) this.messages.add({ severity: 'warn', summary: 'Alcuni file sono stati scartati', detail: 'Al più 5 file da 5 MB' });
  }

  protected async send() {
    this.busy.set(true);
    const media = await Promise.all(this.files.map(async (f) => ({ filename: f.name, mime: f.type || 'application/octet-stream', base64: await toBase64(f) })));
    this.deliver(
      { from: this.from.trim(), profileName: this.profileName.trim() || undefined, body: this.body.trim() || undefined, media: media.length ? media : undefined },
      'Messaggio simulato ricevuto',
    );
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
