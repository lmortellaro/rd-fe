import { Component, input } from '@angular/core';
import { CallLog } from '../../shared/call-log';
import { PageHeader } from '../../shared/page-header';

/** Telefonate in entrata e in uscita (D37). `?apri=<id>` apre il dettaglio: è il link delle attività "Richiamare". */
@Component({
  selector: 'app-calls-page',
  imports: [CallLog, PageHeader],
  template: `
    <app-page-header title="Telefonate" subtitle="Chiamate in entrata e in uscita del centralino" />
    <div class="panel">
      <app-call-log [openId]="apri()" />
    </div>
  `,
})
export class CallsPage {
  readonly apri = input<string>();
}
