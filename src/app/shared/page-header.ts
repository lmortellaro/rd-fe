import { Component, input } from '@angular/core';

/** Intestazione di pagina: titolo, sottotitolo e azioni (contenuto proiettato). */
@Component({
  selector: 'app-page-header',
  template: `
    <div class="header">
      <div>
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p class="muted">{{ subtitle() }}</p>
        }
      </div>
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .header { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 1.5rem; font-weight: 650; }
    p { margin: 0.25rem 0 0; }
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
