import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { DocumentsApi } from '../../core/api/documents.api';
import type { OnboardingItem } from '../../core/api/models';
import { DEPARTMENT_LABELS } from '../../core/api/labels';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeader } from '../../shared/page-header';

/** Scrivania: in Fase 7 ospiterà agenda del giorno, PEC in attesa oltre SLA e notifiche del reparto. */
@Component({
  selector: 'app-dashboard',
  imports: [PageHeader, RouterLink, Button, Tag],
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

    @if (auth.can('contracts.read') && onboarding().length) {
      <div class="panel mt-3">
        <h3>Onboarding</h3>
        <div class="ob">
          <div>
            <div class="ob-title"><i class="pi pi-play-circle ok"></i> Pronte per la lavorazione ({{ ready().length }})</div>
            @for (o of ready(); track o.contractId) {
              <a class="ob-row" [routerLink]="['/contratti', o.contractId]" [queryParams]="{ tab: 'documenti' }">
                <span><strong>{{ o.client.name }}</strong> · {{ o.contractNumber }}</span>
                <p-tag value="Documenti completi" severity="success" />
              </a>
            } @empty {
              <p class="muted small">Nessuna pratica con la documentazione completa.</p>
            }
          </div>
          <div>
            <div class="ob-title"><i class="pi pi-eye warn"></i> Documenti da verificare ({{ toReview().length }})</div>
            @for (o of toReview(); track o.contractId) {
              <a class="ob-row" [routerLink]="['/contratti', o.contractId]" [queryParams]="{ tab: 'documenti' }">
                <span><strong>{{ o.client.name }}</strong> · {{ o.contractNumber }}</span>
                <p-tag [value]="o.toReview + ' da verificare'" severity="warn" />
              </a>
            } @empty {
              <p class="muted small">Nessun documento in attesa di verifica.</p>
            }
          </div>
        </div>
        <p class="muted small mt-2">In attesa dei documenti del cliente: {{ waiting() }} {{ waiting() === 1 ? 'pratica' : 'pratiche' }}.</p>
      </div>
    }

    <div class="panel mt-3">
      <h3>In arrivo nelle prossime fasi</h3>
      <ul class="muted">
        <li>Solleciti di pagamento e sospensioni automatiche</li>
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
    .ob { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    @media (max-width: 900px) { .ob { grid-template-columns: 1fr; } }
    .ob-title { font-weight: 600; margin-bottom: 0.5rem; display: flex; gap: 0.5rem; align-items: center; }
    .ob-title .ok { color: var(--p-green-600); }
    .ob-title .warn { color: var(--p-orange-500); }
    .ob-row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.5rem 0.25rem; border-top: 1px solid var(--p-surface-200); color: inherit; text-decoration: none; }
    .ob-row:hover { background: var(--p-surface-50); }
    .small { font-size: 0.85rem; }
  `,
})
export class DashboardPage {
  protected readonly auth = inject(AuthService);
  protected readonly onboarding = signal<OnboardingItem[]>([]);
  protected readonly ready = computed(() => this.onboarding().filter((o) => o.complete));
  protected readonly toReview = computed(() => this.onboarding().filter((o) => o.toReview > 0));
  protected readonly waiting = computed(() => this.onboarding().filter((o) => !o.complete && o.missing > 0).length);

  constructor() {
    if (this.auth.can('contracts.read')) inject(DocumentsApi).onboarding().subscribe((o) => this.onboarding.set(o));
  }
  protected readonly department = computed(() => {
    const u = this.auth.user();
    return u ? DEPARTMENT_LABELS[u.department] : '';
  });
}
