import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import { AdminApi } from '../core/api/admin.api';
import { ClientsApi } from '../core/api/clients.api';
import { DEPARTMENT_LABELS } from '../core/api/labels';
import type { ClientListItem, Department, UserOption, WhatsappConversation, WhatsappMedia, WhatsappMessage } from '../core/api/models';
import { WhatsappApi, whatsappMediaUrl } from '../core/api/whatsapp.api';
import { AuthService } from '../core/auth/auth.service';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { WhatsappService } from '../core/whatsapp/whatsapp.service';
import { WhatsappLightbox } from './whatsapp-lightbox';
import { WhatsappOptions } from './whatsapp-options';
import { WhatsappTemplateDialog } from './whatsapp-template-dialog';

/** Una chat WhatsApp: messaggi, allegati, risposta, presa in carico, passaggi, cliente abbinato (D38). */
@Component({
  selector: 'app-whatsapp-chat',
  imports: [DatePipe, FormsModule, RouterLink, AutoComplete, Button, Dialog, Message, Select, SelectButton, Tag, Textarea, Tooltip, WhatsappLightbox, WhatsappOptions, WhatsappTemplateDialog],
  template: `
    @if (conv(); as c) {
      <header class="head">
        <div class="avatar"><i class="pi pi-whatsapp"></i></div>
        <div class="who">
          <div class="name">
            @if (c.client) {
              <a [routerLink]="['/clienti', c.client.id]">{{ c.client.name }}</a>
              <span class="code muted">{{ c.client.code }}</span>
            } @else {
              <span>{{ c.profileName ?? c.number }}</span>
              <p-tag value="Cliente non riconosciuto" severity="warn" />
            }
          </div>
          <div class="sub muted">
            <span class="mono">{{ c.number }}</span>
            @if (c.profileName && c.client) {
              · su WhatsApp “{{ c.profileName }}”
            }
          </div>
        </div>
        <div class="state">
          @if (c.status === 'CLOSED') {
            <p-tag value="Chiusa" severity="secondary" />
          } @else if (c.awaitingChoice) {
            <p-tag value="Sta scegliendo dal menu" severity="warn" icon="pi pi-list" />
          }
          @if (c.department) {
            <p-tag [value]="departments[c.department]" severity="info" />
          }
          @if (c.assignedUser) {
            <p-tag [value]="c.assignedUser.id === me ? 'In carico a te' : 'In carico a ' + c.assignedUser.name" [severity]="c.assignedUser.id === me ? 'success' : 'secondary'" icon="pi pi-user" />
          } @else if (c.department && c.status === 'OPEN') {
            <p-tag value="Da assegnare" severity="warn" />
          }
        </div>
      </header>
      <div class="toolbar">
        @if (c.assignedUser?.id !== me) {
          <p-button label="Prendi in carico" icon="pi pi-user-plus" size="small" [loading]="busy() === 'take'" (onClick)="act('take')" />
        }
        @if (c.assignedUser && (c.assignedUser.id === me || viewAll)) {
          <p-button label="Rilascia" icon="pi pi-user-minus" size="small" severity="secondary" [outlined]="true" [loading]="busy() === 'release'" (onClick)="act('release')" />
        }
        <p-button label="Gira" icon="pi pi-share-alt" size="small" severity="secondary" [outlined]="true" (onClick)="openTransfer()" />
        <p-button [label]="c.client ? 'Cambia cliente' : 'Abbina cliente'" icon="pi pi-link" size="small" severity="secondary" [text]="true" (onClick)="openLink(c)" />
        <span class="grow"></span>
        @if (c.status === 'OPEN') {
          <p-button label="Chiudi" icon="pi pi-check-circle" size="small" severity="secondary" [text]="true" [loading]="busy() === 'close'" (onClick)="act('close')" pTooltip="Se il cliente riscrive la chat si riapre e riceve di nuovo il menu" tooltipPosition="left" />
        }
      </div>

      <div class="messages" #scroller>
        @if (hasOlder()) {
          <div class="older"><p-button label="Messaggi precedenti" icon="pi pi-angle-up" size="small" [text]="true" [loading]="loadingOlder()" (onClick)="older()" /></div>
        }
        @for (m of messages(); track m.id; let i = $index) {
          @if (i === 0 || !sameDay(messages()[i - 1].createdAt, m.createdAt)) {
            <div class="day"><span>{{ m.createdAt | date: 'EEEE d MMMM y' }}</span></div>
          }
          @if (m.kind === 'NOTE') {
            <div class="note"><i class="pi pi-info-circle"></i> {{ m.body }} <span class="t">{{ m.createdAt | date: 'HH:mm' }}</span></div>
          } @else {
            <div class="bubble" [class.in]="m.kind === 'INBOUND'" [class.out]="m.kind === 'OUTBOUND'" [class.bot]="m.kind === 'BOT'" [class.failed]="m.status === 'FAILED'">
              @if (m.kind === 'BOT') {
                <div class="by"><i class="pi pi-sparkles"></i> {{ m.template ? 'Messaggio automatico · ' + m.template.name : 'Risposta automatica' }}</div>
              } @else if (m.kind === 'OUTBOUND' && m.user) {
                <div class="by">{{ m.user.name }}@if (m.template) {<span class="tpl"> · modello “{{ m.template.name }}”</span>}</div>
              }
              @if (m.media.length) {
                <div class="media">
                  @for (f of m.media; track f.id) {
                    @if (isImage(f) && f.available) {
                      <button type="button" class="thumb" (click)="lightbox.set(f.id)" [title]="'Apri ' + f.filename">
                        <img [src]="url(f.id)" [alt]="f.filename" loading="lazy" />
                        @if (f.document) {
                          <span class="ok" title="Nei documenti del cliente"><i class="pi pi-check"></i></span>
                        }
                      </button>
                    } @else {
                      <button type="button" class="file" (click)="lightbox.set(f.id)" [title]="'Apri ' + f.filename">
                        <i [class]="fileIcon(f.mime)"></i>
                        <span class="fname">{{ f.filename }}</span>
                        @if (f.document) {
                          <i class="pi pi-check-circle okc" title="Nei documenti del cliente"></i>
                        } @else if (!f.available) {
                          <i class="pi pi-cloud-download muted" title="Da scaricare: si scarica all'apertura"></i>
                        }
                      </button>
                    }
                  }
                </div>
              }
              @if (m.body) {
                <div class="text">{{ m.body }}</div>
              }
              @if (m.options?.length) {
                <app-whatsapp-options class="opts" [options]="m.options!" button="Elenco delle voci" />
              }
              <div class="foot">
                <span>{{ m.createdAt | date: 'HH:mm' }}</span>
                @if (m.kind !== 'INBOUND') {
                  @switch (m.status) {
                    @case ('QUEUED') { <i class="pi pi-clock" title="In invio"></i> }
                    @case ('SENT') { <i class="pi pi-check" title="Inviato"></i> }
                    @case ('DELIVERED') { <span class="ticks" title="Consegnato"><i class="pi pi-check"></i><i class="pi pi-check"></i></span> }
                    @case ('READ') { <span class="ticks read" title="Letto"><i class="pi pi-check"></i><i class="pi pi-check"></i></span> }
                    @case ('FAILED') { <i class="pi pi-exclamation-circle err" [title]="m.errorText ?? 'Non inviato'"></i> }
                  }
                }
              </div>
              @if (m.status === 'FAILED' && m.errorText) {
                <div class="errtext">Non inviato: {{ m.errorText }}</div>
              }
            </div>
          }
        } @empty {
          <div class="muted empty">Nessun messaggio.</div>
        }
      </div>

      <footer class="composer">
        @if (windowOpen()) {
          <div class="window muted"><i class="pi pi-clock"></i> Puoi scrivere liberamente fino alle {{ c.windowOpenUntil | date: 'HH:mm' }}{{ windowDay() }}</div>
          <div class="row">
            <textarea pTextarea [(ngModel)]="draft" [autoResize]="true" rows="1" placeholder="Scrivi un messaggio… (Invio per mandare, Maiusc+Invio per andare a capo)" (keydown.enter)="enter($event)" [disabled]="sending()"></textarea>
            <p-button icon="pi pi-file-edit" severity="secondary" [outlined]="true" (onClick)="templateOpen.set(true)" ariaLabel="Invia un modello" pTooltip="Invia un modello" tooltipPosition="top" />
            <p-button icon="pi pi-send" [loading]="sending()" [disabled]="!draft.trim()" (onClick)="send()" ariaLabel="Invia" />
          </div>
          @if (!c.assignedUser) {
            <div class="hint muted">Rispondendo la prendi in carico.</div>
          }
        } @else {
          <div class="closed">
            <p-message severity="secondary" icon="pi pi-lock">
              {{ c.windowOpenUntil ? 'Sono passate più di 24 ore dall’ultimo messaggio del cliente' : 'Il cliente non ci ha ancora scritto' }}: WhatsApp permette solo l’invio di un modello approvato.
            </p-message>
            <p-button label="Invia un modello" icon="pi pi-file-edit" (onClick)="templateOpen.set(true)" />
          </div>
        }
      </footer>

      <app-whatsapp-template-dialog [(visible)]="templateOpen" [conversationId]="c.id" (sent)="reload()" />

      <app-whatsapp-lightbox [(mediaId)]="lightbox" [all]="allMedia()" [clientId]="c.client?.id ?? null" (cataloged)="mediaCataloged($event)" />

      <p-dialog header="Gira la chat" [(visible)]="transferOpen" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
        <div class="dlg">
          <p-selectbutton [options]="transferModes" [(ngModel)]="transferMode" optionLabel="label" optionValue="value" [allowEmpty]="false" />
          @if (transferMode === 'department') {
            <div class="field">
              <label for="wa-tr-dept">Reparto</label>
              <p-select inputId="wa-tr-dept" [options]="departmentOptions" [(ngModel)]="transferDepartment" optionLabel="label" optionValue="value" [fluid]="true" appendTo="body" placeholder="Scegli il reparto" />
            </div>
          } @else {
            <div class="field">
              <label for="wa-tr-user">Persona</label>
              <p-select inputId="wa-tr-user" [options]="people()" [(ngModel)]="transferUserId" optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items" [group]="true" [filter]="true" [fluid]="true" appendTo="body" placeholder="Scegli il collega" />
            </div>
          }
          <div class="field">
            <label for="wa-tr-note">Nota per chi la riceve</label>
            <textarea pTextarea id="wa-tr-note" [(ngModel)]="transferNote" rows="2" maxlength="500" placeholder="Facoltativa"></textarea>
          </div>
        </div>
        <ng-template #footer>
          <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="transferOpen = false" />
          <p-button label="Gira" icon="pi pi-share-alt" [disabled]="transferMode === 'department' ? !transferDepartment : !transferUserId" [loading]="busy() === 'transfer'" (onClick)="transfer()" />
        </ng-template>
      </p-dialog>

      <p-dialog header="Abbina il cliente" [(visible)]="linkOpen" [modal]="true" [style]="{ width: '30rem' }" [draggable]="false">
        <div class="dlg">
          <p class="muted hint">Gli allegati della chat si catalogano nei documenti di questo cliente.</p>
          <p-autocomplete
            [(ngModel)]="linkClient"
            [suggestions]="clientSuggestions()"
            (completeMethod)="searchClients($event)"
            optionLabel="displayName"
            [minQueryLength]="2"
            [delay]="250"
            [fluid]="true"
            appendTo="body"
            placeholder="Nome, CF, codice…"
          >
            <ng-template #item let-cl><span>{{ cl.displayName }}</span> <small class="muted">{{ cl.code }}</small></ng-template>
          </p-autocomplete>
        </div>
        <ng-template #footer>
          @if (c.client) {
            <p-button label="Stacca" severity="danger" [text]="true" [loading]="busy() === 'link'" (onClick)="link(null)" />
          }
          <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="linkOpen = false" />
          <p-button label="Abbina" icon="pi pi-link" [disabled]="!linkClient?.id" [loading]="busy() === 'link'" (onClick)="link(linkClient!.id)" />
        </ng-template>
      </p-dialog>
    } @else {
      <div class="placeholder muted"><i class="pi pi-whatsapp"></i><span>Scegli una chat dall’elenco</span></div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--p-surface-0); }
    .head { display: flex; gap: 0.75rem; align-items: center; padding: 0.75rem 1rem; border-bottom: 1px solid var(--p-surface-200); flex-wrap: wrap; }
    .avatar { width: 2.4rem; height: 2.4rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--p-primary-50); color: var(--p-primary-color); flex: none; }
    .avatar i { font-size: 1.2rem; }
    .who { min-width: 0; flex: 1; }
    .name { display: flex; gap: 0.5rem; align-items: center; font-weight: 600; flex-wrap: wrap; }
    .code { font-weight: 400; font-size: 0.85rem; }
    .sub { font-size: 0.85rem; }
    .state { display: flex; gap: 0.35rem; flex-wrap: wrap; }
    .toolbar { display: flex; gap: 0.4rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid var(--p-surface-200); flex-wrap: wrap; }
    .toolbar :is(p-button) { white-space: nowrap; }
    .grow { flex: 1; }
    .messages { flex: 1; min-height: 0; overflow-y: auto; padding: 1rem; display: flex; flex-direction: column; gap: 0.45rem; background: var(--p-surface-50); }
    .older { text-align: center; }
    .day { text-align: center; margin: 0.5rem 0; }
    .day span { background: var(--p-surface-200); color: var(--p-text-muted-color); font-size: 0.75rem; padding: 0.2rem 0.7rem; border-radius: 999px; text-transform: capitalize; }
    .note { align-self: center; max-width: 85%; text-align: center; font-size: 0.8rem; color: var(--p-text-muted-color); background: var(--p-surface-100); border: 1px dashed var(--p-surface-300); border-radius: 8px; padding: 0.3rem 0.7rem; }
    .note .t { margin-left: 0.4rem; font-size: 0.7rem; }
    .bubble { max-width: min(36rem, 78%); padding: 0.45rem 0.7rem 0.3rem; border-radius: 12px; box-shadow: 0 1px 1px rgb(0 0 0 / 0.06); display: flex; flex-direction: column; gap: 0.3rem; }
    .bubble.in { align-self: flex-start; background: var(--p-surface-0); border: 1px solid var(--p-surface-200); border-top-left-radius: 4px; }
    .bubble.out { align-self: flex-end; background: var(--p-primary-50); border: 1px solid var(--p-primary-100); border-top-right-radius: 4px; }
    .bubble.bot { align-self: flex-end; background: var(--p-surface-100); border: 1px solid var(--p-surface-200); border-top-right-radius: 4px; }
    .bubble.failed { border-color: var(--p-red-300); }
    .by { font-size: 0.75rem; font-weight: 600; color: var(--p-primary-color); }
    .bot .by { color: var(--p-text-muted-color); font-weight: 500; }
    .opts { min-width: 15rem; }
    .text { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.4; }
    .foot { align-self: flex-end; display: flex; gap: 0.3rem; align-items: center; font-size: 0.7rem; color: var(--p-text-muted-color); }
    .foot .pi { font-size: 0.7rem; }
    .ticks { display: inline-flex; }
    .ticks .pi + .pi { margin-left: -0.35rem; }
    .ticks.read { color: var(--p-primary-color); }
    .err, .errtext { color: var(--p-red-600); }
    .errtext { font-size: 0.75rem; }
    .media { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .thumb { position: relative; padding: 0; border: 0; border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--p-surface-200); }
    .thumb img { display: block; width: 12rem; height: 9rem; object-fit: cover; }
    .thumb .ok { position: absolute; right: 0.35rem; bottom: 0.35rem; width: 1.4rem; height: 1.4rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--p-green-500); color: var(--p-surface-0); font-size: 0.7rem; }
    .file { display: inline-flex; gap: 0.5rem; align-items: center; max-width: 18rem; border: 1px solid var(--p-surface-300); background: var(--p-surface-0); border-radius: 8px; padding: 0.5rem 0.7rem; cursor: pointer; font: inherit; color: var(--p-text-color); text-align: left; }
    .file .pi:first-child { font-size: 1.3rem; color: var(--p-primary-color); }
    .fname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .okc { color: var(--p-green-600); }
    .empty { text-align: center; margin: auto; }
    .composer { border-top: 1px solid var(--p-surface-200); padding: 0.6rem 1rem 0.75rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .composer .row { display: flex; gap: 0.5rem; align-items: flex-end; }
    .composer textarea { flex: 1; max-height: 10rem; }
    .composer .closed { display: flex; gap: 0.75rem; align-items: center; }
    .composer .closed p-message { flex: 1; }
    .by .tpl { font-weight: 400; color: var(--p-text-muted-color); }
    .window, .hint { font-size: 0.75rem; }
    .placeholder { flex: 1; display: flex; flex-direction: column; gap: 0.6rem; align-items: center; justify-content: center; }
    .placeholder i { font-size: 2.5rem; color: var(--p-surface-400); }
    .dlg { display: flex; flex-direction: column; gap: 0.9rem; }
    .dlg .field { display: flex; flex-direction: column; gap: 0.3rem; }
  `,
})
export class WhatsappChat {
  private readonly api = inject(WhatsappApi);
  private readonly wa = inject(WhatsappService);
  private readonly admin = inject(AdminApi);
  private readonly clientsApi = inject(ClientsApi);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);

  readonly conversationId = input<string | null>(null);
  /** La conversazione è cambiata (per aggiornare l'elenco). */
  readonly changed = output<WhatsappConversation>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  protected readonly conv = signal<WhatsappConversation | null>(null);
  protected readonly messages = signal<WhatsappMessage[]>([]);
  protected readonly hasOlder = signal(false);
  protected readonly loadingOlder = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly lightbox = signal<string | null>(null);
  protected readonly allMedia = computed(() => this.messages().flatMap((m) => m.media));
  protected readonly windowOpen = computed(() => {
    const until = this.conv()?.windowOpenUntil;
    return !!until && new Date(until).getTime() > this.now();
  });
  private readonly now = signal(Date.now());
  protected draft = '';
  protected readonly templateOpen = signal(false);

  protected readonly me = this.auth.user()?.id;
  protected readonly viewAll = this.auth.can('whatsapp.view_all');
  protected readonly departments = DEPARTMENT_LABELS;
  protected readonly departmentOptions = (Object.keys(DEPARTMENT_LABELS) as Department[]).map((value) => ({ value, label: DEPARTMENT_LABELS[value] }));
  protected readonly transferModes = [
    { label: 'A un reparto', value: 'department' },
    { label: 'A una persona', value: 'user' },
  ];
  protected readonly people = signal<{ label: string; items: { label: string; value: string }[] }[]>([]);
  protected transferOpen = false;
  protected transferMode: 'department' | 'user' = 'department';
  protected transferDepartment: Department | null = null;
  protected transferUserId: string | null = null;
  protected transferNote = '';
  protected linkOpen = false;
  protected linkClient: ClientListItem | null = null;
  protected readonly clientSuggestions = signal<ClientListItem[]>([]);

  constructor() {
    effect(() => {
      const id = this.conversationId();
      untracked(() => this.open(id));
    });
    this.wa.changed.pipe(takeUntilDestroyed()).subscribe((id) => {
      if (id === this.conversationId()) this.reload();
    });
    const tick = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  private open(id: string | null) {
    this.conv.set(null);
    this.messages.set([]);
    this.lightbox.set(null);
    this.draft = '';
    if (!id) return;
    this.api.conversation(id).subscribe({
      next: (c) => {
        this.conv.set(c);
        this.markRead(c);
      },
      error: (e) => this.toast.add({ severity: 'warn', summary: 'Chat non disponibile', detail: apiErrorMessage(e) }),
    });
    this.api.messages(id).subscribe((m) => {
      this.messages.set(m);
      this.hasOlder.set(m.length >= 100);
      this.scrollToEnd();
    });
  }

  /** Aggiornamento in diretta: conversazione e ultimi messaggi. */
  protected reload() {
    const id = this.conversationId();
    if (!id) return;
    this.api.conversation(id).subscribe({
      next: (c) => {
        this.conv.set(c);
        this.changed.emit(c);
        this.markRead(c);
      },
      error: () => this.conv.set(null), // girata altrove: non la vedo più
    });
    this.api.messages(id).subscribe((latest) => {
      const atEnd = this.isAtEnd();
      const older = this.messages().filter((m) => latest.length && m.createdAt < latest[0].createdAt);
      this.messages.set([...older, ...latest]);
      if (atEnd) this.scrollToEnd();
    });
  }

  private markRead(c: WhatsappConversation) {
    if (c.unread > 0) this.api.read(c.id).subscribe({ next: () => this.wa.refresh(), error: () => undefined });
  }

  protected older() {
    const id = this.conversationId();
    const first = this.messages()[0];
    if (!id || !first) return;
    this.loadingOlder.set(true);
    this.api.messages(id, first.createdAt).subscribe((m) => {
      this.loadingOlder.set(false);
      this.messages.update((cur) => [...m, ...cur]);
      this.hasOlder.set(m.length >= 100);
    });
  }

  protected enter(e: Event) {
    const k = e as KeyboardEvent;
    if (k.shiftKey) return;
    k.preventDefault();
    this.send();
  }

  protected send() {
    const c = this.conv();
    const text = this.draft.trim();
    if (!c || !text || this.sending()) return;
    this.sending.set(true);
    this.api.send(c.id, text).subscribe({
      next: (m) => {
        this.sending.set(false);
        this.draft = '';
        this.messages.update((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        this.scrollToEnd();
        if (m.status === 'FAILED') this.toast.add({ severity: 'error', summary: 'Messaggio non inviato', detail: m.errorText ?? '', life: 8000 });
        this.reload();
      },
      error: (e) => {
        this.sending.set(false);
        this.toast.add({ severity: 'warn', summary: 'Messaggio non inviato', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected act(action: 'take' | 'release' | 'close') {
    const c = this.conv();
    if (!c) return;
    this.busy.set(action);
    const call = action === 'take' ? this.api.take(c.id) : action === 'release' ? this.api.release(c.id) : this.api.close(c.id);
    call.subscribe({
      next: (u) => this.done(u, action === 'take' ? 'Chat presa in carico' : action === 'release' ? 'Chat rimessa in coda al reparto' : 'Chat chiusa'),
      error: (e) => this.failed(e),
    });
  }

  protected openTransfer() {
    this.transferMode = 'department';
    this.transferDepartment = null;
    this.transferUserId = null;
    this.transferNote = '';
    this.transferOpen = true;
    if (!this.people().length) {
      this.admin.userOptions().subscribe((users: UserOption[]) => {
        const groups = this.departmentOptions
          .map((d) => ({
            label: d.label,
            items: users.filter((u) => u.department === d.value && u.id !== this.me).map((u) => ({ label: `${u.firstName} ${u.lastName}`, value: u.id })),
          }))
          .filter((g) => g.items.length);
        this.people.set(groups);
      });
    }
  }

  protected transfer() {
    const c = this.conv();
    if (!c) return;
    const note = this.transferNote.trim() || undefined;
    const body = this.transferMode === 'department' ? { department: this.transferDepartment!, note } : { userId: this.transferUserId!, note };
    this.busy.set('transfer');
    this.api.transfer(c.id, body).subscribe({
      next: (u) => {
        this.transferOpen = false;
        const to = u.assignedUser ? u.assignedUser.name : `reparto ${DEPARTMENT_LABELS[u.department!]}`;
        this.done(u, `Chat girata a ${to}`);
      },
      error: (e) => this.failed(e),
    });
  }

  protected openLink(c: WhatsappConversation) {
    this.linkClient = c.client ? ({ id: c.client.id, code: c.client.code, displayName: c.client.name } as ClientListItem) : null;
    this.linkOpen = true;
  }

  protected searchClients(e: AutoCompleteCompleteEvent) {
    this.clientsApi.list({ q: e.query, pageSize: 10 }).subscribe((p) => this.clientSuggestions.set(p.items));
  }

  protected link(clientId: string | null) {
    const c = this.conv();
    if (!c) return;
    this.busy.set('link');
    this.api.linkClient(c.id, clientId).subscribe({
      next: (u) => {
        this.linkOpen = false;
        this.done(u, clientId ? `Chat abbinata a ${u.client?.name}` : 'Cliente staccato dalla chat');
      },
      error: (e) => this.failed(e),
    });
  }

  protected mediaCataloged(item: WhatsappMedia) {
    this.messages.update((list) => list.map((m) => (m.media.some((x) => x.id === item.id) ? { ...m, media: m.media.map((x) => (x.id === item.id ? item : x)) } : m)));
  }

  private done(c: WhatsappConversation, summary: string) {
    this.busy.set(null);
    this.toast.add({ severity: 'success', summary });
    this.changed.emit(c);
    this.wa.refresh();
    this.reload();
  }

  private failed(e: unknown) {
    this.busy.set(null);
    this.toast.add({ severity: 'warn', summary: 'Operazione non riuscita', detail: apiErrorMessage(e), life: 8000 });
  }

  protected windowDay() {
    const until = this.conv()?.windowOpenUntil;
    if (!until) return '';
    const d = new Date(until);
    return d.toDateString() === new Date().toDateString() ? ' di oggi' : ' di domani';
  }

  protected sameDay(a: string, b: string) {
    return new Date(a).toDateString() === new Date(b).toDateString();
  }

  protected isImage(f: WhatsappMedia) {
    return f.mime.startsWith('image/');
  }

  protected url(id: string) {
    return whatsappMediaUrl(id);
  }

  protected fileIcon(mime: string) {
    if (mime === 'application/pdf') return 'pi pi-file-pdf';
    if (mime.startsWith('image/')) return 'pi pi-image';
    if (mime.startsWith('audio/')) return 'pi pi-volume-up';
    if (mime.startsWith('video/')) return 'pi pi-video';
    if (mime.includes('sheet') || mime.includes('excel')) return 'pi pi-file-excel';
    if (mime.includes('word')) return 'pi pi-file-word';
    return 'pi pi-file';
  }

  private isAtEnd() {
    const el = this.scroller()?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  private scrollToEnd() {
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
