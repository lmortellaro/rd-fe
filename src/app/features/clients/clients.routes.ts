import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/auth.guards';

export const CLIENTS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./clients-list.page').then((m) => m.ClientsListPage), title: 'Clienti' },
  {
    path: 'nuovo',
    canActivate: [permissionGuard('clients.write')],
    loadComponent: () => import('./client-form.page').then((m) => m.ClientFormPage),
    title: 'Nuovo cliente',
  },
  { path: ':id', loadComponent: () => import('./client-detail.page').then((m) => m.ClientDetailPage), title: 'Scheda cliente' },
  {
    path: ':id/modifica',
    canActivate: [permissionGuard('clients.write')],
    loadComponent: () => import('./client-form.page').then((m) => m.ClientFormPage),
    title: 'Modifica cliente',
  },
];
