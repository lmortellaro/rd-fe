import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AutoComplete, type AutoCompleteCompleteEvent, type AutoCompleteSelectEvent } from 'primeng/autocomplete';
import { CONTRACT_PHASE_LABELS, POSITION_STATUS_LABELS } from '../core/api/labels';
import { SearchApi } from '../core/api/positions.api';

interface Hit {
  link: unknown[];
  label: string;
  detail: string;
}
interface Group {
  label: string;
  icon: string;
  items: Hit[];
}

/** Ricerca rapida su clienti, contratti e posizioni: Invio apre l'elenco clienti filtrato. */
@Component({
  selector: 'app-global-search',
  imports: [AutoComplete, FormsModule],
  template: `
    <p-autocomplete
      [(ngModel)]="term"
      [suggestions]="results()"
      (completeMethod)="search($event)"
      (onSelect)="open($event)"
      (keydown.enter)="searchAll()"
      optionLabel="label"
      [group]="true"
      optionGroupLabel="label"
      optionGroupChildren="items"
      [delay]="250"
      [minQueryLength]="2"
      placeholder="Cerca cliente, contratto, posizione: nome, CF, numero…"
      [fluid]="true"
      [forceSelection]="false"
    >
      <ng-template #group let-g>
        <div class="flex items-center gap-2"><i [class]="g.icon"></i><strong>{{ g.label }}</strong></div>
      </ng-template>
      <ng-template #item let-h>
        <div class="flex flex-col">
          <span class="font-medium">{{ h.label }}</span>
          <small class="muted">{{ h.detail }}</small>
        </div>
      </ng-template>
    </p-autocomplete>
  `,
  styles: `:host { display: block; width: min(560px, 100%); }`,
})
export class GlobalSearch {
  private readonly api = inject(SearchApi);
  private readonly router = inject(Router);
  protected term: string | Hit = '';
  protected readonly results = signal<Group[]>([]);

  search(e: AutoCompleteCompleteEvent) {
    this.api.search(e.query).subscribe((r) => {
      const groups: Group[] = [
        {
          label: 'Clienti',
          icon: 'pi pi-users',
          items: r.clients.map((c) => ({ link: ['/clienti', c.id], label: c.displayName, detail: `${c.code} · ${c.taxCode ?? '—'}` })),
        },
        {
          label: 'Contratti',
          icon: 'pi pi-file-edit',
          items: r.contracts.map((c) => ({
            link: ['/contratti', c.id],
            label: c.number,
            detail: `${c.clientName} · ${CONTRACT_PHASE_LABELS[c.phase]}`,
          })),
        },
        {
          label: 'Posizioni',
          icon: 'pi pi-briefcase',
          items: r.positions.map((p) => ({
            link: ['/posizioni', p.id],
            label: p.code,
            detail: `${p.lenderName} n. ${p.positionNumber} · ${p.clientName} · ${POSITION_STATUS_LABELS[p.status]}`,
          })),
        },
      ];
      this.results.set(groups.filter((g) => g.items.length > 0));
    });
  }

  open(e: AutoCompleteSelectEvent) {
    const h = e.value as Hit;
    this.term = '';
    void this.router.navigate(h.link);
  }

  searchAll() {
    if (typeof this.term === 'string' && this.term.trim().length >= 2) {
      void this.router.navigate(['/clienti'], { queryParams: { q: this.term.trim() } });
    }
  }
}
