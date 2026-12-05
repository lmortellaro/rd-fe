import type { Routes } from '@angular/router';

export const POSITIONS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./positions-list.page').then((m) => m.PositionsListPage), title: 'Posizioni' },
  { path: ':id', loadComponent: () => import('./position-detail.page').then((m) => m.PositionDetailPage), title: 'Posizione' },
];
