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
    // Pagina pubblica di firma: fuori dalla shell e senza sessione (il token del link è la credenziale).
    path: 'firma/:token',
    loadComponent: () => import('./features/signature/public-signature.page').then((m) => m.PublicSignaturePage),
    title: 'Firma del documento',
  },
  {
    // Pagina pubblica per caricare i documenti richiesti (stesso principio: il token è la credenziale).
    path: 'documenti/:token',
    loadComponent: () => import('./features/uploads/public-upload.page').then((m) => m.PublicUploadPage),
    title: 'Documenti da inviare',
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'sicurezza',
        loadComponent: () => import('./features/account/security.page').then((m) => m.SecurityPage),
        title: 'Sicurezza dell’accesso',
      },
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
        path: 'contratti',
        canActivate: [permissionGuard('contracts.read')],
        loadChildren: () => import('./features/contracts/contracts.routes').then((m) => m.CONTRACTS_ROUTES),
      },
      {
        path: 'pagamenti',
        canActivate: [permissionGuard('payments.read')],
        loadChildren: () => import('./features/payments/payments.routes').then((m) => m.PAYMENTS_ROUTES),
      },
      {
        path: 'posizioni',
        canActivate: [permissionGuard('positions.read')],
        loadChildren: () => import('./features/positions/positions.routes').then((m) => m.POSITIONS_ROUTES),
      },
      {
        path: 'legale',
        canActivate: [permissionGuard('legal.read')],
        loadChildren: () => import('./features/legal/legal.routes').then((m) => m.LEGAL_ROUTES),
      },
      {
        path: 'whatsapp',
        canActivate: [permissionGuard('whatsapp.use')],
        loadComponent: () => import('./features/whatsapp/whatsapp.page').then((m) => m.WhatsappPage),
        title: 'WhatsApp',
      },
      {
        path: 'telefonate',
        canActivate: [permissionGuard('telephony.use')],
        loadComponent: () => import('./features/telephony/calls.page').then((m) => m.CallsPage),
        title: 'Telefonate',
      },
      {
        path: 'agenda',
        canActivate: [permissionGuard('agenda.read')],
        loadComponent: () => import('./features/agenda/agenda.page').then((m) => m.AgendaPage),
        title: 'Agenda',
      },
      {
        path: 'report',
        canActivate: [permissionGuard('reports.view')],
        loadComponent: () => import('./features/reports/reports.page').then((m) => m.ReportsPage),
        title: 'Report',
      },
      {
        path: 'pec',
        canActivate: [permissionGuard('pec.read')],
        loadComponent: () => import('./features/pec/pec.page').then((m) => m.PecPage),
        title: 'Posta PEC',
      },
      {
        path: 'finanziarie',
        canActivate: [permissionGuard('lenders.read')],
        loadComponent: () => import('./features/lenders/lenders.page').then((m) => m.LendersPage),
        data: { mode: 'creditori' },
        title: 'Finanziarie',
      },
      {
        path: 'finanziarie/:id',
        canActivate: [permissionGuard('lenders.read')],
        loadComponent: () => import('./features/lenders/lender-detail.page').then((m) => m.LenderDetailPage),
        title: 'Finanziaria',
      },
      {
        path: 'recupero-crediti',
        canActivate: [permissionGuard('lenders.read')],
        loadComponent: () => import('./features/lenders/lenders.page').then((m) => m.LendersPage),
        data: { mode: 'recupero' },
        title: 'Recupero crediti',
      },
      {
        path: 'recupero-crediti/:id',
        canActivate: [permissionGuard('lenders.read')],
        loadComponent: () => import('./features/lenders/lender-detail.page').then((m) => m.LenderDetailPage),
        title: 'Società di recupero',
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
        path: 'admin/catalogo',
        canActivate: [permissionGuard('catalog.manage')],
        loadComponent: () => import('./features/admin/catalog.page').then((m) => m.CatalogPage),
        title: 'Catalogo servizi',
      },
      {
        path: 'admin/modelli',
        canActivate: [permissionGuard('templates.manage')],
        loadComponent: () => import('./features/admin/templates.page').then((m) => m.TemplatesPage),
        title: 'Modelli documento',
      },
      {
        path: 'admin/automazioni-pec',
        canActivate: [permissionGuard('pec.automations')],
        loadComponent: () => import('./features/pec-automations/pec-automations.page').then((m) => m.PecAutomationsPage),
        title: 'Automazioni PEC',
      },
      {
        path: 'admin/impostazioni',
        canActivate: [permissionGuard('settings.manage')],
        loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
        title: 'Impostazioni',
      },
      {
        path: 'admin/impostazioni/:tab',
        canActivate: [permissionGuard('settings.manage')],
        loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
        title: 'Impostazioni',
      },
      {
        path: 'admin/conservazione',
        canActivate: [permissionGuard('gdpr.manage')],
        loadComponent: () => import('./features/admin/retention.page').then((m) => m.RetentionPage),
        title: 'Conservazione dei dati',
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
