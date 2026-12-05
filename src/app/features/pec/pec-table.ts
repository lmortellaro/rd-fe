import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TableModule, type TableLazyLoadEvent } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { PEC_STATUS_LABELS, PEC_STATUS_SEVERITY, type Severity } from '../../core/api/labels';
import type { PecItem, PecQuery } from '../../core/api/models';
import { PecApi } from '../../core/api/pec.api';
import { todayIso } from './pec-utils';

/** Elenco di PEC (filtri in `query`), paginato dal server. Un clic apre il dettaglio. */
@Component({
  selector: 'app-pec-table',
  imports: [DatePipe, RouterLink, TableModule, Tag, Tooltip],
  template: `
    <p-table
      [value]="items()"
      [lazy]="true"
      (onLazyLoad)="page($event)"
      [paginator]="total() > pageSize"
      [rows]="pageSize"
      [totalRecords]="total()"
      [loading]="loading()"
      size="small"
      [rowHover]="true"
      dataKey="id"
    >
      <ng-template #header>
        <tr>
          <th style="width: 2.5rem"></th>
          <th>Oggetto</th>
          <th>{{ showFrom() ? 'Da / A' : 'Destinatario' }}</th>
          @if (showPractice()) {
            <th>Pratica</th>
          }
          <th>Stato</th>
          <th>Data</th>
        </tr>
      </ng-template>
      <ng-template #body let-p>
        <tr class="row" [class.unread]="p.direction === 'IN' && !p.readAt" (click)="open.emit(p.id)">
          <td>
            <i [class]="p.direction === 'IN' ? 'pi pi-arrow-down-left in' : 'pi pi-arrow-up-right out'" [pTooltip]="p.direction === 'IN' ? 'Ricevuta' : 'Inviata'"></i>
          </td>
          <td class="subject">
            <span>{{ p.subject }}</span>
            @if (p.attachments) {
              <i class="pi pi-paperclip muted ml-1" [title]="p.attachments + ' allegati'"></i>
            }
            @if (p.direction === 'OUT' && p.expectsReplyBy && !p.replied) {
              <div class="small" [class.late]="p.expectsReplyBy < today" [class.muted]="p.expectsReplyBy >= today">
                <i class="pi pi-clock"></i> Risposta attesa entro {{ p.expectsReplyBy | date: 'dd/MM/yyyy' }}
              </div>
            }
            @if (p.direction === 'OUT' && p.replied) {
              <div class="small ok"><i class="pi pi-reply"></i> Risposta ricevuta</div>
            }
          </td>
          <td class="small">{{ p.direction === 'IN' ? p.from : p.to.join(', ') }}</td>
          @if (showPractice()) {
            <td class="small" (click)="$event.stopPropagation()">
              @if (p.client) {
                <a [routerLink]="['/clienti', p.client.id]">{{ p.client.name }}</a>
                @if (p.contract) {
                  <div><a class="muted" [routerLink]="['/contratti', p.contract.id]">{{ p.contract.number }}</a></div>
                }
              } @else {
                <span class="muted">—</span>
              }
            </td>
          }
          <td>
            <p-tag [value]="statusLabels[p.status]" [severity]="statusSeverity[p.status]" />
            @if (p.lastError) {
              <div class="error small">{{ p.lastError }}</div>
            }
          </td>
          <td class="nowrap small">{{ (p.receivedAt ?? p.sentAt ?? p.createdAt) | date: 'dd/MM/yyyy HH:mm' }}</td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="6" class="muted">{{ empty() }}</td></tr>
      </ng-template>
    </p-table>
  `,
  styles: `
    .row { cursor: pointer; }
    .row.unread .subject span { font-weight: 650; }
    .in { color: var(--p-green-600); }
    .out { color: var(--p-primary-color); }
    .small { font-size: 0.85rem; }
    .late { color: var(--p-red-600); }
    .ok { color: var(--p-green-700); }
    .error { color: var(--p-red-600); max-width: 22rem; }
    .nowrap { white-space: nowrap; }
    .ml-1 { margin-left: 0.35rem; }
  `,
})
export class PecTable {
  private readonly api = inject(PecApi);

  readonly query = input<PecQuery>({});
  /** Cambia per ricaricare (es. dopo un invio o una lettura della casella). */
  readonly reload = input(0);
  readonly showPractice = input(true);
  readonly showFrom = input(true);
  readonly empty = input('Nessuna PEC');
  readonly open = output<string>();

  protected readonly pageSize = 20;
  protected readonly items = signal<PecItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly statusLabels = PEC_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = PEC_STATUS_SEVERITY as Record<string, Severity>;
  protected readonly today = todayIso();
  private current = 1;

  constructor() {
    effect(() => {
      this.reload();
      this.query();
      this.load(1);
    });
  }

  protected page(e: TableLazyLoadEvent) {
    const p = Math.floor((e.first ?? 0) / this.pageSize) + 1;
    if (p !== this.current) this.load(p);
  }

  load(page = this.current) {
    this.current = page;
    this.loading.set(true);
    this.api.list({ ...this.query(), page, pageSize: this.pageSize }).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
        this.loading.set(false);
        // Le PEC in coda partono entro pochi secondi: si ricontrolla finché ce ne sono.
        if (r.items.some((i) => i.status === 'IN_CODA')) setTimeout(() => this.current === page && this.load(page), 3000);
      },
      error: () => this.loading.set(false),
    });
  }
}
