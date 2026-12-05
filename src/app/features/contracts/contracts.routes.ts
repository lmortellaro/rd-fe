import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/auth.guards';

export const CONTRACTS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./contracts-list.page').then((m) => m.ContractsListPage), title: 'Contratti' },
  {
    path: 'nuovo',
    canActivate: [permissionGuard('contracts.write')],
    loadComponent: () => import('./contract-wizard.page').then((m) => m.ContractWizardPage),
    title: 'Nuovo contratto',
  },
  { path: ':id', loadComponent: () => import('./contract-detail.page').then((m) => m.ContractDetailPage), title: 'Contratto' },
  {
    path: ':id/modifica',
    canActivate: [permissionGuard('contracts.write')],
    loadComponent: () => import('./contract-wizard.page').then((m) => m.ContractWizardPage),
    title: 'Modifica contratto',
  },
];
