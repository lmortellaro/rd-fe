import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { ClientsApi } from '../core/api/clients.api';
import type { ActivityType, ClientListItem, PositionListItem } from '../core/api/models';
import { PositionsApi } from '../core/api/positions.api';
import { TelephonyApi } from '../core/api/telephony.api';
import { WorkLogsApi } from '../core/api/work-logs.api';
import { WorkTimerService } from '../core/api/work-timer.service';
import { AuthService } from '../core/auth/auth.service';
import { apiErrorMessage } from '../core/http/api.interceptor';
import { SoftphoneService } from '../core/telephony/softphone.service';

type ClientRef = { id: string; name: string; code: string };

/**
 * A fine chiamata (D37): lavorazione già compilata con cliente, tipo "Telefonata", inizio e durata.
 * Resta da scegliere, se serve, la posizione e da scrivere cosa si è fatto. Se il numero non era di un
 * cliente noto, si cerca il cliente qui. Salvata, la lavorazione resta collegata alla chiamata.
 */
@Component({
  selector: 'app-call-work-log-dialog',
  imports: [FormsModule, RouterLink, AutoComplete, Button, Dialog, InputNumber, Message, Select, Textarea],
  template: `
    @if (phone.wrapUp(); as w) {
      <p-dialog header="Registra la telefonata" [visible]="true" (visibleChange)="!$event && phone.closeWrapUp()" [modal]="true" [style]="{ width: '36rem' }" [draggable]="false" [closeOnEscape]="false">
        <p class="summary">
          <i class="pi" [class.pi-arrow-down-left]="w.direction === 'INBOUND'" [class.pi-arrow-up-right]="w.direction === 'OUTBOUND'"></i>
          {{ w.direction === 'INBOUND' ? 'Chiamata ricevuta da' : 'Chiamata a' }} <span class="mono">{{ w.number }}</span>
          · {{ w.startedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) }} · {{ talk(w.seconds) }}
        </p>
        @if (error()) {
          <p-message severity="error" class="mb-3">{{ error() }}</p-message>
        }
        <div class="form-grid">
          <div class="field">
            <label for="cw-client">Cliente *</label>
            @if (w.client) {
              <a class="client" [routerLink]="['/clienti', w.client.id]" (click)="phone.closeWrapUp()">{{ w.client.name }} <span class="muted">{{ w.client.code }}</span></a>
            } @else {
              <p-autocomplete inputId="cw-client" [(ngModel)]="picked" [suggestions]="suggestions()" (completeMethod)="search($event)" (onSelect)="clientChanged()"
                optionLabel="displayName" [minQueryLength]="2" [delay]="250" appendTo="body" placeholder="Nome, codice o codice fiscale…" [fluid]="true" [forceSelection]="true">
                <ng-template #item let-c><span>{{ c.displayName }}</span> <small class="muted">{{ c.code }}</small></ng-template>
              </p-autocomplete>
              <small class="muted">Il numero non è di un cliente in anagrafica: scegli di chi era la telefonata.</small>
            }
          </div>
          <div class="field">
            <label for="cw-pos">Posizione</label>
            <p-select inputId="cw-pos" [options]="positions()" [(ngModel)]="positionId" optionLabel="label" optionValue="id" [showClear]="true" placeholder="Nessuna: vale per il cliente" [fluid]="true" appendTo="body" [disabled]="!client()" />
          </div>
          <div class="field span-8">
            <label for="cw-type">Attività *</label>
            <p-select inputId="cw-type" [options]="options()" [(ngModel)]="typeId" optionLabel="name" optionValue="id" [fluid]="true" appendTo="body" />
          </div>
          <div class="field span-4">
            <label for="cw-min">Minuti *</label>
            <p-inputnumber inputId="cw-min" [(ngModel)]="minutes" [min]="1" [max]="600" [showButtons]="true" [fluid]="true" />
          </div>
          <div class="field">
            <label for="cw-desc">Cosa vi siete detti</label>
            <textarea pTextarea id="cw-desc" rows="3" [(ngModel)]="description" [fluid]="true" placeholder="Es. chiesto il saldo aggiornato, fissato appuntamento per la firma"></textarea>
          </div>
        </div>
        <ng-template #footer>
          <p-button label="Non registrare" severity="secondary" [text]="true" (onClick)="phone.closeWrapUp()" />
          <p-button label="Registra" icon="pi pi-check" [disabled]="!client() || !typeId || !minutes" [loading]="busy()" (onClick)="save()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .summary { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .summary i { margin-right: 0.3rem; color: var(--p-primary-color); }
    .client { font-weight: 600; color: var(--p-primary-color); text-decoration: none; padding: 0.4rem 0; display: inline-block; }
    .client:hover { text-decoration: underline; }
  `,
})
export class CallWorkLogDialog {
  protected readonly phone = inject(SoftphoneService);
  private readonly auth = inject(AuthService);
  private readonly clients = inject(ClientsApi);
  private readonly positionsApi = inject(PositionsApi);
  private readonly workLogs = inject(WorkLogsApi);
  private readonly telephony = inject(TelephonyApi);
  private readonly timer = inject(WorkTimerService);
  private readonly messages = inject(MessageService);

  private readonly types = signal<ActivityType[]>([]);
  protected readonly suggestions = signal<ClientListItem[]>([]);
  protected readonly positions = signal<{ id: string; label: string }[]>([]);
  protected readonly picked$ = signal<ClientRef | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected picked: ClientListItem | null = null;
  protected positionId: string | null = null;
  protected typeId: string | null = null;
  protected minutes = 1;
  protected description = '';

  protected readonly client = computed<ClientRef | null>(() => this.phone.wrapUp()?.client ?? this.picked$());
  /** Attività del reparto e quelle comuni. */
  protected readonly options = computed(() => {
    const dep = this.auth.user()?.department;
    return this.types().filter((t) => t.active && (!t.department || t.department === dep));
  });

  constructor() {
    effect(() => {
      const w = this.phone.wrapUp();
      if (!w) return;
      this.error.set(null);
      this.picked = null;
      this.picked$.set(null);
      this.positionId = null;
      this.description = '';
      this.minutes = Math.max(1, Math.ceil(w.seconds / 60));
      this.loadPositions(w.client?.id ?? null);
      const pick = (list: ActivityType[]) => {
        const code = this.phone.status()?.activityTypeCode ?? 'TELEFONATA_CLIENTE';
        this.typeId = list.find((t) => t.code === code)?.id ?? null;
      };
      if (this.types().length) pick(this.types());
      else
        this.workLogs.types().subscribe((t) => {
          this.types.set(t);
          pick(t);
        });
    });
  }

  protected talk(seconds: number) {
    return seconds < 60 ? `${seconds} secondi` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
  }

  protected search(e: AutoCompleteCompleteEvent) {
    this.clients.list({ q: e.query, pageSize: 8 }).subscribe((p) => this.suggestions.set(p.items));
  }

  protected clientChanged() {
    const c = this.picked;
    this.picked$.set(c ? { id: c.id, name: c.displayName, code: c.code } : null);
    this.positionId = null;
    this.loadPositions(c?.id ?? null);
  }

  private loadPositions(clientId: string | null) {
    this.positions.set([]);
    if (!clientId || !this.auth.can('positions.read')) return;
    this.positionsApi.list({ clientId, pageSize: 100 }).subscribe((p) =>
      this.positions.set(p.items.map((x: PositionListItem) => ({ id: x.id, label: `${x.code} · ${x.lender.name} · ${x.positionNumber}` }))),
    );
  }

  protected save() {
    const w = this.phone.wrapUp();
    const client = this.client();
    if (!w || !client || !this.typeId) return;
    this.busy.set(true);
    this.error.set(null);
    this.workLogs
      .create({
        clientId: client.id,
        ...(this.positionId ? { positionId: this.positionId } : {}),
        activityTypeId: this.typeId,
        description: this.description.trim() || null,
        startedAt: w.startedAt.toISOString(),
        minutes: this.minutes,
      })
      .subscribe({
        next: (log) => {
          const done = () => {
            this.busy.set(false);
            this.phone.closeWrapUp();
            this.timer.touched();
            this.messages.add({ severity: 'success', summary: 'Telefonata registrata', detail: `${client.name}: ${this.minutes} min` });
          };
          if (w.callId) this.telephony.linkWorkLog(w.callId, log.id).subscribe({ next: done, error: done });
          else done();
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(e));
        },
      });
  }
}
