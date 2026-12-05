import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Tag } from 'primeng/tag';
import { POSITION_STATUS_LABELS, POSITION_STATUS_SEVERITY } from '../../core/api/labels';
import { LegalApi } from '../../core/api/legal.api';
import type { LegalCaseDetail, LegalCaseListItem, PositionListItem } from '../../core/api/models';
import { PositionsApi } from '../../core/api/positions.api';
import { AuthService } from '../../core/auth/auth.service';
import { EurPipe } from '../../shared/money';
import { PageHeader } from '../../shared/page-header';
import { TakeOverDialog } from './take-over-dialog';

interface ClientGroup {
  client: PositionListItem['client'];
  positions: PositionListItem[];
  debt: number;
  cases: LegalCaseListItem[];
}

/** Coda del legale: posizioni passate al reparto (decadute o tolte da una pratica), per cliente. */
@Component({
  selector: 'app-legal-queue',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    Button,
    Checkbox,
    Tag,
    EurPipe,
    PageHeader,
    TakeOverDialog,
  ],
  template: `
    <app-page-header
      title="Coda del legale"
      subtitle="Posizioni passate al reparto legale da prendere in carico, raggruppate per cliente"
    >
      <p-button
        label="Pratiche legali"
        icon="pi pi-folder-open"
        severity="secondary"
        [outlined]="true"
        routerLink="/legale/pratiche"
      />
    </app-page-header>

    @if (loading()) {
      <div class="panel muted">Caricamento…</div>
    } @else if (!groups().length) {
      <div class="panel empty">
        <i class="pi pi-check-circle"></i>
        <p>Nessuna posizione da prendere in carico.</p>
      </div>
    } @else {
      <p class="muted summary">
        {{ total() === 1 ? '1 posizione' : total() + ' posizioni' }} di
        {{ groups().length === 1 ? '1 cliente' : groups().length + ' clienti' }}
      </p>
      @for (g of groups(); track g.client.id) {
        <div class="panel group">
          <div class="group-head">
            <div>
              <a class="client" [routerLink]="['/clienti', g.client.id]">{{
                g.client.displayName
              }}</a>
              <small class="muted">
                · {{ g.client.code }} ·
                {{ g.positions.length === 1 ? '1 posizione' : g.positions.length + ' posizioni' }} ·
                {{ g.debt.toFixed(2) | eur }}</small
              >
              @if (g.cases.length) {
                <div class="cases muted">
                  <i class="pi pi-folder"></i> Pratiche aperte:
                  @for (c of g.cases; track c.id) {
                    <a [routerLink]="['/legale/pratiche', c.id]">{{ c.code }}</a>{{
                      $last ? '' : ', '
                    }}
                  }
                </div>
              }
            </div>
            @if (canWrite) {
              <p-button
                [label]="
                  selectedIn(g).length
                    ? 'Prendi in carico (' + selectedIn(g).length + ')'
                    : 'Prendi in carico tutte'
                "
                icon="pi pi-briefcase"
                (onClick)="takeOver(g)"
              />
            }
          </div>
          <table class="rows">
            <thead>
              <tr>
                @if (canWrite) {
                  <th class="check"></th>
                }
                <th>Posizione</th>
                <th>Creditore</th>
                <th>Contratto</th>
                <th>Stato</th>
                <th class="num">Debito</th>
              </tr>
            </thead>
            <tbody>
              @for (p of g.positions; track p.id) {
                <tr>
                  @if (canWrite) {
                    <td class="check">
                      <p-checkbox
                        [binary]="true"
                        [ngModel]="selected().has(p.id)"
                        (ngModelChange)="toggle(p.id, $event)"
                      />
                    </td>
                  }
                  <td>
                    <a class="mono" [routerLink]="['/posizioni', p.id]">{{ p.positionNumber }}</a>
                  </td>
                  <td>
                    {{ p.lender.name }}
                    @if (p.collectionAgency) {
                      <small class="muted"> · {{ p.collectionAgency.name }}</small>
                    }
                  </td>
                  <td>
                    <a class="mono" [routerLink]="['/contratti', p.contract.id]">{{
                      p.contract.number
                    }}</a>
                  </td>
                  <td>
                    <p-tag
                      [value]="statusLabels[p.status]"
                      [severity]="$any(statusSeverity[p.status])"
                    />
                  </td>
                  <td class="num">{{ p.residualDebt ?? p.initialAmount | eur }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    }

    <app-take-over-dialog
      [(visible)]="dialog"
      [positions]="dialogPositions()"
      [cases]="dialogCases()"
      (saved)="taken($event)"
    />
  `,
  styles: `
    .summary {
      margin: 0 0 0.75rem;
    }
    .group {
      margin-bottom: 1rem;
    }
    .group-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.75rem;
    }
    .client {
      font-weight: 600;
      font-size: 1.05rem;
    }
    .cases {
      font-size: 0.85rem;
      margin-top: 0.25rem;
    }
    .rows {
      width: 100%;
      border-collapse: collapse;
    }
    .rows th {
      text-align: left;
      font-weight: 600;
      padding: 0.4rem 0.5rem;
      border-bottom: 1px solid var(--p-surface-200);
    }
    .rows td {
      padding: 0.45rem 0.5rem;
      border-bottom: 1px solid var(--p-surface-100);
    }
    .rows .num {
      text-align: right;
    }
    .rows .check {
      width: 2.5rem;
    }
    .empty {
      text-align: center;
      padding: 3rem 1rem;
    }
    .empty i {
      font-size: 2rem;
      color: var(--p-green-500);
    }
  `,
})
export class LegalQueuePage {
  private readonly positionsApi = inject(PositionsApi);
  private readonly legalApi = inject(LegalApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  protected readonly canWrite = inject(AuthService).can('legal.write');

  protected readonly statusLabels = POSITION_STATUS_LABELS as Record<string, string>;
  protected readonly statusSeverity = POSITION_STATUS_SEVERITY as Record<string, string>;
  protected readonly loading = signal(true);
  private readonly rows = signal<PositionListItem[]>([]);
  private readonly openCases = signal<LegalCaseListItem[]>([]);
  protected readonly total = computed(() => this.rows().length);
  protected readonly selected = signal(new Set<string>());
  protected dialog = false;
  protected readonly dialogPositions = signal<PositionListItem[]>([]);
  protected readonly dialogCases = signal<LegalCaseListItem[]>([]);

  protected readonly groups = computed<ClientGroup[]>(() => {
    const map = new Map<string, ClientGroup>();
    for (const p of this.rows()) {
      const g = map.get(p.client.id) ?? {
        client: p.client,
        positions: [],
        debt: 0,
        cases: this.openCases().filter((c) => c.client.id === p.client.id),
      };
      g.positions.push(p);
      g.debt += Number(p.residualDebt ?? p.initialAmount);
      map.set(p.client.id, g);
    }
    return [...map.values()].sort((a, b) =>
      a.client.displayName.localeCompare(b.client.displayName),
    );
  });

  constructor() {
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.positionsApi.list({ legalQueue: true, page: 1, pageSize: 100 }).subscribe({
      next: (p) => {
        this.rows.set(p.items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.legalApi
      .list({ open: true, page: 1, pageSize: 100 })
      .subscribe((p) => this.openCases.set(p.items));
  }

  protected selectedIn(g: ClientGroup) {
    return g.positions.filter((p) => this.selected().has(p.id));
  }

  protected toggle(id: string, on: boolean) {
    const next = new Set(this.selected());
    if (on) next.add(id);
    else next.delete(id);
    this.selected.set(next);
  }

  protected takeOver(g: ClientGroup) {
    const chosen = this.selectedIn(g);
    this.dialogPositions.set(chosen.length ? chosen : g.positions);
    this.dialogCases.set(g.cases);
    this.dialog = true;
  }

  protected taken(c: LegalCaseDetail) {
    this.selected.set(new Set());
    this.messages.add({
      severity: 'success',
      summary: 'Presa in carico',
      detail: `Pratica ${c.code}: ${c.positionCount === 1 ? '1 posizione' : `${c.positionCount} posizioni`}`,
    });
    void this.router.navigate(['/legale/pratiche', c.id]);
  }
}
