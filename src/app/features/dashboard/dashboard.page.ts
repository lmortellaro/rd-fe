import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeader } from '../../shared/page-header';

/** Scrivania: in Fase 7 ospiterà agenda del giorno, PEC in attesa oltre SLA e notifiche del reparto. */
@Component({
  selector: 'app-dashboard',
  imports: [PageHeader, RouterLink, Button],
  template: `
    <app-page-header [title]="'Buongiorno, ' + (auth.user()?.firstName ?? '')" [subtitle]="'Reparto ' + department()" />

    <div class="tiles">
      @if (auth.can('clients.read')) {
        <a class="panel tile" routerLink="/clienti">
          <i class="pi pi-users"></i>
          <div><strong>Clienti</strong><p class="muted">Anagrafiche di clienti e garanti</p></div>
        </a>
      }
      @if (auth.can('clients.write')) {
        <a class="panel tile" routerLink="/clienti/nuovo">
          <i class="pi pi-user-plus"></i>
          <div><strong>Nuovo cliente</strong><p class="muted">Persona fisica o giuridica</p></div>
        </a>
      }
      @if (auth.can('lenders.read')) {
        <a class="panel tile" routerLink="/finanziarie">
          <i class="pi pi-building-columns"></i>
          <div><strong>Finanziarie</strong><p class="muted">Banche, finanziarie, recupero crediti, SIC</p></div>
        </a>
      }
    </div>

    <div class="panel mt-3">
      <h3>In arrivo nelle prossime fasi</h3>
      <ul class="muted">
        <li>Contratti con servizi, rate e integrazioni; firma OTP</li>
        <li>Onboarding assistenza: kit documenti, email di benvenuto</li>
        <li>PEC automatiche a finanziarie e SIC, risposte catalogate nella scheda cliente</li>
        <li>Agenda attività, stato pratica a colpo d'occhio, passaggio al legale</li>
        <li>Reportistica e risparmio cliente</li>
      </ul>
      <p-button label="Vai ai clienti" icon="pi pi-arrow-right" iconPos="right" [text]="true" routerLink="/clienti" />
    </div>
  `,
  styles: `
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
    .tile { display: flex; gap: 1rem; align-items: center; text-decoration: none; color: inherit; transition: box-shadow 0.15s; }
    .tile:hover { box-shadow: 0 6px 18px rgb(0 0 0 / 0.08); }
    .tile i { font-size: 1.6rem; color: var(--p-primary-color); }
    .tile p { margin: 0.2rem 0 0; font-size: 0.85rem; }
    h3 { margin-top: 0; }
  `,
})
export class DashboardPage {
  protected readonly auth = inject(AuthService);
  protected readonly department = computed(() => {
    const u = this.auth.user();
    return u ? DEPARTMENT_LABELS[u.department] : '';
  });
}
