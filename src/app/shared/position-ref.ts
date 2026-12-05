import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Riferimento a una posizione: il nostro codice gerarchico (C3-K1-P2, da cui si leggono cliente e
 * contratto) e, accanto, il numero della pratica presso il creditore.
 */
@Component({
  selector: 'app-position-ref',
  imports: [RouterLink],
  template: `
    @let p = position();
    @if (link()) {
      <a class="mono code" [routerLink]="['/posizioni', p.id]">{{ p.code }}</a>
    } @else {
      <span class="mono code">{{ p.code }}</span>
    }
    @if (p.positionNumber && p.positionNumber !== p.code) {
      <span class="ext" title="Numero presso il creditore">{{ p.positionNumber }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: baseline; gap: 0.4rem; white-space: nowrap; }
    .code { font-weight: 600; }
    .ext { color: var(--p-text-muted-color); font-size: 0.85em; }
  `,
})
export class PositionRef {
  readonly position = input.required<{ id: string; code: string; positionNumber: string }>();
  readonly link = input(true);
}

/** Etichetta testuale per menu e messaggi: "C3-K1-P2 · MUTUO-123". */
export const positionLabel = (p: { code: string; positionNumber: string }) => `${p.code} · ${p.positionNumber}`;
