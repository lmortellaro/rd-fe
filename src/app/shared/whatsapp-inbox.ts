import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Badge } from 'primeng/badge';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { DEPARTMENT_LABELS } from '../core/api/labels';
import type { Department, WhatsappConversation, WhatsappConversationStatus, WhatsappQueue } from '../core/api/models';
import { WhatsappApi } from '../core/api/whatsapp.api';
import { AuthService } from '../core/auth/auth.service';
import { WhatsappService } from '../core/whatsapp/whatsapp.service';
import { WhatsappChat } from './whatsapp-chat';

const PAGE = 50;

/** Elenco delle chat WhatsApp per coda (o di un cliente) con la chat aperta accanto (D38). */
@Component({
  selector: 'app-whatsapp-inbox',
  imports: [FormsModule, Badge, Button, IconField, InputIcon, InputText, Select, Tag, WhatsappChat],
  template: `
    <div class="inbox" [class.embedded]="!!clientId()">
      <section class="list">
        @if (!clientId()) {
          <div class="queues" role="tablist">
            @for (q of queues; track q.value) {
              <button type="button" role="tab" class="queue" [class.on]="queue() === q.value" [attr.aria-selected]="queue() === q.value" (click)="setQueue(q.value)">
                <i [class]="q.icon"></i>
                <span>{{ q.label }}</span>
                @if (count(q.value); as n) {
                  <p-badge [value]="n" [severity]="q.value === 'unassigned' ? 'warn' : 'info'" />
                }
              </button>
            }
          </div>
        }
        <div class="filters">
          <p-iconfield class="search">
            <p-inputicon class="pi pi-search" />
            <input pInputText [ngModel]="q()" (ngModelChange)="search($event)" placeholder="Nome, codice o numero" class="w-full" />
          </p-iconfield>
          <p-select [options]="statusOptions" [ngModel]="status()" (ngModelChange)="status.set($event); load()" optionLabel="label" optionValue="value" [style]="{ width: '9rem' }" />
          @if (!clientId() && (queue() === 'all' || viewAll)) {
            <p-select [options]="departmentOptions" [ngModel]="department()" (ngModelChange)="department.set($event); load()" optionLabel="label" optionValue="value" [showClear]="true" placeholder="Reparto" [style]="{ width: '10rem' }" />
          }
        </div>
        <ul class="items">
          @for (c of items(); track c.id) {
            <li>
              <button type="button" class="item" [class.on]="selected() === c.id" [class.unread]="c.unread > 0" (click)="select(c.id)">
                <div class="top">
                  <span class="title">{{ c.client?.name ?? c.profileName ?? c.number }}</span>
                  <span class="when">{{ when(c.lastMessageAt) }}</span>
                </div>
                <div class="mid">
                  <span class="preview">{{ c.lastMessagePreview ?? '—' }}</span>
                  @if (c.unread > 0) {
                    <p-badge [value]="c.unread" severity="success" />
                  }
                </div>
                <div class="bottom">
                  @if (c.status === 'CLOSED') {
                    <p-tag value="Chiusa" severity="secondary" />
                  } @else if (c.awaitingChoice) {
                    <p-tag value="Nel menu" severity="warn" />
                  }
                  @if (c.department) {
                    <p-tag [value]="departments[c.department]" severity="info" />
                  }
                  @if (c.assignedUser) {
                    <span class="assignee"><i class="pi pi-user"></i> {{ c.assignedUser.id === me ? 'Tu' : c.assignedUser.name }}</span>
                  } @else if (c.department && c.status === 'OPEN') {
                    <span class="assignee free">Da assegnare</span>
                  }
                  @if (!windowOpen(c) && c.status === 'OPEN') {
                    <i class="pi pi-lock muted" title="Oltre le 24 ore: solo modelli"></i>
                  }
                </div>
              </button>
            </li>
          } @empty {
            <li class="empty muted">
              @if (loading()) {
                <i class="pi pi-spin pi-spinner"></i>
              } @else {
                <i class="pi pi-inbox"></i>
                <span>{{ emptyText() }}</span>
              }
            </li>
          }
          @if (items().length < total()) {
            <li class="more"><p-button label="Altre chat" [text]="true" size="small" [loading]="loading()" (onClick)="more()" /></li>
          }
        </ul>
      </section>
      <app-whatsapp-chat class="chat" [conversationId]="selected()" (changed)="updated($event)" />
    </div>
  `,
  styles: `
    :host { display: block; }
    .inbox { display: grid; grid-template-columns: minmax(19rem, 25rem) minmax(0, 1fr); height: calc(100vh - 11rem); min-height: 32rem; border: 1px solid var(--p-surface-200); border-radius: 12px; overflow: hidden; background: var(--p-surface-0); }
    .inbox.embedded { height: 70vh; }
    .list { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--p-surface-200); }
    .queues { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid var(--p-surface-200); }
    .queue { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; padding: 0.55rem 0.2rem 0.45rem; border: 0; border-bottom: 2px solid transparent; background: none; cursor: pointer; font: inherit; font-size: 0.78rem; color: var(--p-text-muted-color); position: relative; white-space: nowrap; }
    .queue i { font-size: 1rem; }
    .queue.on { color: var(--p-primary-color); border-bottom-color: var(--p-primary-color); font-weight: 600; }
    .queue p-badge { position: absolute; top: 0.2rem; right: 0.4rem; }
    .filters { display: flex; gap: 0.4rem; padding: 0.6rem; border-bottom: 1px solid var(--p-surface-200); flex-wrap: wrap; }
    .search { flex: 1; min-width: 10rem; }
    .items { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1; }
    .item { width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--p-surface-100); background: none; padding: 0.65rem 0.8rem; cursor: pointer; font: inherit; color: var(--p-text-color); display: flex; flex-direction: column; gap: 0.25rem; }
    .item:hover { background: var(--p-surface-50); }
    .item.on { background: var(--p-primary-50); box-shadow: inset 3px 0 0 var(--p-primary-color); }
    .top, .mid, .bottom { display: flex; gap: 0.4rem; align-items: center; min-width: 0; }
    .title { flex: 1; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .unread .title, .unread .preview { font-weight: 700; }
    .when { font-size: 0.75rem; color: var(--p-text-muted-color); white-space: nowrap; }
    .unread .when { color: var(--p-green-600); }
    .preview { flex: 1; font-size: 0.85rem; color: var(--p-text-muted-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bottom { flex-wrap: wrap; }
    .bottom :is(p-tag) { font-size: 0.7rem; }
    .assignee { font-size: 0.75rem; color: var(--p-text-muted-color); white-space: nowrap; }
    .assignee.free { color: var(--p-orange-600); }
    .empty { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 2.5rem 1rem; text-align: center; }
    .empty i { font-size: 1.6rem; }
    .more { text-align: center; padding: 0.4rem; }
    .chat { min-height: 0; }
    @media (max-width: 900px) { .inbox { grid-template-columns: 1fr; height: auto; } .chat { height: 70vh; } }
  `,
})
export class WhatsappInbox {
  private readonly api = inject(WhatsappApi);
  private readonly wa = inject(WhatsappService);
  private readonly auth = inject(AuthService);

  /** Solo le chat di questo cliente (scheda cliente): niente code. */
  readonly clientId = input<string | null>(null);
  /** Chat da aprire subito (es. da una notifica). */
  readonly openId = input<string | null>(null);
  readonly opened = output<string | null>();

  protected readonly me = this.auth.user()?.id;
  protected readonly viewAll = this.auth.can('whatsapp.view_all');
  protected readonly departments = DEPARTMENT_LABELS;
  protected readonly departmentOptions = (Object.keys(DEPARTMENT_LABELS) as Department[]).map((value) => ({ value, label: DEPARTMENT_LABELS[value] }));
  protected readonly statusOptions: { label: string; value: WhatsappConversationStatus | null }[] = [
    { label: 'Aperte', value: 'OPEN' },
    { label: 'Chiuse', value: 'CLOSED' },
    { label: 'Tutte', value: null },
  ];
  protected readonly queues: { value: WhatsappQueue; label: string; icon: string }[] = [
    { value: 'mine', label: 'Mie', icon: 'pi pi-user' },
    { value: 'department', label: 'Del reparto', icon: 'pi pi-users' },
    { value: 'unassigned', label: 'Da assegnare', icon: 'pi pi-inbox' },
    { value: 'all', label: 'Tutte', icon: 'pi pi-comments' },
  ];

  protected readonly queue = signal<WhatsappQueue>('mine');
  protected readonly status = signal<WhatsappConversationStatus | null>('OPEN');
  protected readonly department = signal<Department | null>(null);
  protected readonly q = signal('');
  protected readonly items = signal<WhatsappConversation[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly selected = signal<string | null>(null);
  private page = 1;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private reloadTimer?: ReturnType<typeof setTimeout>;

  protected readonly emptyText = computed(() => {
    if (this.clientId()) return 'Nessuna chat WhatsApp con questo cliente.';
    if (this.q()) return 'Nessuna chat trovata.';
    return { mine: 'Nessuna chat in carico a te.', department: 'Nessuna chat per il tuo reparto.', unassigned: 'Nessuna chat da assegnare.', all: 'Nessuna chat.' }[this.queue()];
  });

  constructor() {
    effect(() => {
      const client = this.clientId();
      untracked(() => {
        if (client) {
          this.queue.set('all');
          this.status.set(null);
        }
        this.load();
      });
    });
    effect(() => {
      const id = this.openId();
      if (id) untracked(() => this.selected.set(id));
    });
    // In diretta: un cambio a una chat ricarica l'elenco (raggruppando gli eventi ravvicinati).
    this.wa.changed.pipe(takeUntilDestroyed()).subscribe(() => {
      clearTimeout(this.reloadTimer);
      this.reloadTimer = setTimeout(() => this.load(true), 300);
    });
  }

  protected count(q: WhatsappQueue): number {
    const s = this.wa.status();
    if (!s) return 0;
    return q === 'mine' ? s.unread.mine : q === 'department' ? s.unread.department : q === 'unassigned' ? s.unread.unassigned : 0;
  }

  protected setQueue(q: WhatsappQueue) {
    this.queue.set(q);
    this.department.set(null);
    this.load();
  }

  protected search(v: string) {
    this.q.set(v);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), 300);
  }

  /** keep: aggiornamento in diretta, si tengono le pagine già caricate. */
  protected load(keep = false) {
    const pages = keep ? this.page : 1;
    this.page = pages;
    this.loading.set(true);
    this.api
      .conversations({
        queue: this.queue(),
        status: this.status() ?? undefined,
        department: this.department() ?? undefined,
        clientId: this.clientId() ?? undefined,
        q: this.q() || undefined,
        page: 1,
        pageSize: Math.min(PAGE * pages, 100),
      })
      .subscribe({
        next: (p) => {
          this.loading.set(false);
          this.items.set(p.items);
          this.total.set(p.total);
          if (this.clientId() && !this.selected() && p.items.length) this.select(p.items[0].id);
        },
        error: () => this.loading.set(false),
      });
  }

  protected more() {
    this.page++;
    this.loading.set(true);
    this.api
      .conversations({ queue: this.queue(), status: this.status() ?? undefined, department: this.department() ?? undefined, clientId: this.clientId() ?? undefined, q: this.q() || undefined, page: this.page, pageSize: PAGE })
      .subscribe((p) => {
        this.loading.set(false);
        this.items.update((cur) => [...cur, ...p.items.filter((x) => !cur.some((y) => y.id === x.id))]);
        this.total.set(p.total);
      });
  }

  protected select(id: string) {
    this.selected.set(id);
    this.opened.emit(id);
  }

  protected updated(c: WhatsappConversation) {
    this.items.update((list) => list.map((x) => (x.id === c.id ? c : x)));
  }

  protected windowOpen(c: WhatsappConversation) {
    return !!c.windowOpenUntil && new Date(c.windowOpenUntil).getTime() > Date.now();
  }

  protected when(at: string | null) {
    if (!at) return '';
    const d = new Date(at);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'ieri';
    return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
  }
}
