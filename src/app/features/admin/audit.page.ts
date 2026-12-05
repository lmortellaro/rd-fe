import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import type { TableLazyLoadEvent } from 'primeng/types/table';
import { AdminApi } from '../../core/api/admin.api';
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, toOptions } from '../../core/api/labels';
import type { AuditItem } from '../../core/api/models';
import { PageHeader } from '../../shared/page-header';

@Component({
  selector: 'app-audit',
  imports: [FormsModule, DatePipe, JsonPipe, RouterLink, PageHeader, TableModule, Select],
  template: `
    <app-page-header title="Registro attività" subtitle="Chi ha fatto cosa, e quando" />
    <div class="panel">
      <p-select [options]="entityOptions" optionLabel="label" optionValue="value" placeholder="Tutte le entità" [showClear]="true"
        [(ngModel)]="entity" (ngModelChange)="reload()" />
      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="50"
        [totalRecords]="total()" [loading]="loading()" dataKey="id" class="mt-3">
        <ng-template #header>
          <tr><th style="width: 11rem">Data</th><th>Utente</th><th>Azione</th><th>Entità</th><th>Dettagli</th></tr>
        </ng-template>
        <ng-template #body let-a>
          <tr>
            <td class="nowrap">{{ a.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
            <td>{{ a.username ?? 'sistema' }}</td>
            <td>{{ actions[a.action] ?? a.action }}</td>
            <td>
              {{ entities[a.entity] ?? a.entity }}
              @if (a.entity === 'client' && a.entityId) { · <a [routerLink]="['/clienti', a.entityId]">apri</a> }
            </td>
            <td><code class="changes">{{ a.changes ? (a.changes | json) : '' }}</code></td>
          </tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `.changes { font-size: 0.75rem; color: var(--p-text-muted-color); display: block; max-width: 520px; white-space: pre-wrap; word-break: break-all; }`,
})
export class AuditPage {
  private readonly api = inject(AdminApi);
  protected readonly actions = AUDIT_ACTION_LABELS;
  protected readonly entities = AUDIT_ENTITY_LABELS;
  protected readonly entityOptions = toOptions(AUDIT_ENTITY_LABELS);
  protected readonly rows = signal<AuditItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected entity: string | null = null;
  private page = 1;

  protected onLazy(e: TableLazyLoadEvent) {
    this.page = Math.floor((e.first ?? 0) / 50) + 1;
    this.load();
  }

  protected reload() {
    this.page = 1;
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.api.audit({ page: this.page, pageSize: 50, entity: this.entity ?? undefined }).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
