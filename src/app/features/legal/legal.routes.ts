import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/auth.guards';

export const LEGAL_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'coda' },
  {
    path: 'coda',
    loadComponent: () => import('./legal-queue.page').then((m) => m.LegalQueuePage),
    title: 'Coda del legale',
  },
  {
    path: 'pratiche',
    loadComponent: () => import('./legal-cases.page').then((m) => m.LegalCasesPage),
    title: 'Pratiche legali',
  },
  {
    path: 'scadenze',
    loadComponent: () => import('./legal-deadlines.page').then((m) => m.LegalDeadlinesPage),
    title: 'Lavorazioni in scadenza',
  },
  {
    path: 'pratiche/:id',
    canActivate: [permissionGuard('legal.read')],
    loadComponent: () => import('./legal-case-detail.page').then((m) => m.LegalCaseDetailPage),
    title: 'Pratica legale',
  },
];
