import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AutoComplete, type AutoCompleteCompleteEvent, type AutoCompleteSelectEvent } from 'primeng/autocomplete';
import { ClientsApi } from '../core/api/clients.api';
import type { ClientListItem } from '../core/api/models';

/** Ricerca rapida (nome, CF, P.IVA, codice, telefono, email): Invio apre l'elenco filtrato. */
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
      optionLabel="displayName"
      [delay]="250"
      [minQueryLength]="2"
      placeholder="Cerca cliente: nome, CF, P.IVA, telefono, codice…"
      [fluid]="true"
      [forceSelection]="false"
    >
      <ng-template #item let-c>
        <div class="flex flex-col">
          <span class="font-medium">{{ c.displayName }}</span>
          <small class="muted">{{ c.code }} · {{ c.taxCode ?? c.vatNumber ?? '—' }} · {{ c.city ?? '' }}</small>
        </div>
      </ng-template>
    </p-autocomplete>
  `,
  styles: `:host { display: block; width: min(560px, 100%); }`,
})
export class GlobalSearch {
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);
  protected term: string | ClientListItem = '';
  protected readonly results = signal<ClientListItem[]>([]);

  search(e: AutoCompleteCompleteEvent) {
    this.api.list({ q: e.query, pageSize: 8 }).subscribe((p) => this.results.set(p.items));
  }

  open(e: AutoCompleteSelectEvent) {
    const c = e.value as ClientListItem;
    this.term = '';
    void this.router.navigate(['/clienti', c.id]);
  }

  searchAll() {
    if (typeof this.term === 'string' && this.term.trim().length >= 2) {
      void this.router.navigate(['/clienti'], { queryParams: { q: this.term.trim() } });
    }
  }
}
