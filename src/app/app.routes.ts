import type { Routes } from '@angular/router';
import { authGuard, guestGuard, permissionGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
    title: 'Accesso',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
        title: 'Scrivania',
      },
      {
        path: 'clienti',
        canActivate: [permissionGuard('clients.read')],
        loadChildren: () => import('./features/clients/clients.routes').then((m) => m.CLIENTS_ROUTES),
      },
      {
        path: 'finanziarie',
        canActivate: [permissionGuard('lenders.read')],
        loadComponent: () => import('./features/lenders/lenders.page').then((m) => m.LendersPage),
        title: 'Finanziarie',
      },
      {
        path: 'admin/utenti',
        canActivate: [permissionGuard('users.manage')],
        loadComponent: () => import('./features/admin/users.page').then((m) => m.UsersPage),
        title: 'Utenti',
      },
      {
        path: 'admin/ruoli',
        canActivate: [permissionGuard('roles.manage')],
        loadComponent: () => import('./features/admin/roles.page').then((m) => m.RolesPage),
        title: 'Ruoli e permessi',
      },
      {
        path: 'admin/registro',
        canActivate: [permissionGuard('audit.read')],
        loadComponent: () => import('./features/admin/audit.page').then((m) => m.AuditPage),
        title: 'Registro attività',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
