import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../core/auth/auth.service';
import { WhatsappService } from '../../core/whatsapp/whatsapp.service';
import { PageHeader } from '../../shared/page-header';
import { WhatsappInbox } from '../../shared/whatsapp-inbox';

/** Chat WhatsApp dei clienti per coda (D38). `?apri=<id>` apre una chat: è il link delle notifiche. */
@Component({
  selector: 'app-whatsapp-page',
  imports: [RouterLink, Message, Tag, PageHeader, WhatsappInbox],
  template: `
    <app-page-header title="WhatsApp" subtitle="Le chat dei clienti, per reparto e per persona">
      @if (wa.status()?.mode === 'fake') {
        <p-tag severity="warn" value="Simulato" icon="pi pi-wrench" />
      }
      @if (wa.live()) {
        <p-tag severity="success" value="In diretta" icon="pi pi-circle-fill" class="live" />
      }
    </app-page-header>
    @if (wa.status(); as s) {
      @if (!s.ready) {
        <p-message severity="warn" class="block">
          WhatsApp non è attivo: i clienti non ricevono risposte.
          @if (auth.can('whatsapp.manage')) {
            <a routerLink="/admin/impostazioni/whatsapp">Configuralo nelle impostazioni</a>.
          } @else {
            Chiedi all’amministratore di attivarlo.
          }
        </p-message>
      }
    }
    <app-whatsapp-inbox [openId]="apri() ?? null" (opened)="opened($event)" />
  `,
  styles: `
    .block { display: block; margin-bottom: 0.75rem; }
    .live ::ng-deep .pi { font-size: 0.55rem; }
  `,
})
export class WhatsappPage {
  protected readonly wa = inject(WhatsappService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly apri = input<string>();

  /** L'indirizzo segue la chat aperta: si può ricaricare o condividere il link. */
  protected opened(id: string | null) {
    void this.router.navigate([], { queryParams: { apri: id }, replaceUrl: true });
  }
}
