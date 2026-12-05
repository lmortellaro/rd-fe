import type { Routes } from '@angular/router';

export const PAYMENTS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'scadenziario' },
  { path: 'scadenziario', loadComponent: () => import('./schedule.page').then((m) => m.ScheduleListPage), title: 'Scadenziario' },
  { path: 'incassi', loadComponent: () => import('./payments-list.page').then((m) => m.PaymentsListPage), title: 'Incassi' },
];
