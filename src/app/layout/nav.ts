import type { Permission } from '../core/api/models';

export interface NavItem {
  label: string;
  icon: string;
  link: string;
  permission?: Permission;
  /** Voci delle fasi successive: mostrate disabilitate per dare il quadro d'insieme. */
  comingSoon?: boolean;
  /** Contatore accanto alla voce (es. PEC da smistare e non lette). */
  badge?: 'pec' | 'legal' | 'agenda' | 'whatsapp';
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    title: 'Operatività',
    items: [
      { label: 'Scrivania', icon: 'pi pi-home', link: '/' },
      { label: 'Clienti', icon: 'pi pi-users', link: '/clienti', permission: 'clients.read' },
      { label: 'Contratti', icon: 'pi pi-file-edit', link: '/contratti', permission: 'contracts.read' },
      { label: 'Posizioni', icon: 'pi pi-briefcase', link: '/posizioni', permission: 'positions.read' },
      { label: 'Agenda', icon: 'pi pi-calendar', link: '/agenda', permission: 'agenda.read', badge: 'agenda' },
      { label: 'Telefonate', icon: 'pi pi-phone', link: '/telefonate', permission: 'telephony.use' },
      { label: 'WhatsApp', icon: 'pi pi-whatsapp', link: '/whatsapp', permission: 'whatsapp.use', badge: 'whatsapp' },
      { label: 'Posta PEC', icon: 'pi pi-envelope', link: '/pec', permission: 'pec.read', badge: 'pec' },
    ],
  },
  {
    title: 'Legale',
    items: [
      { label: 'Coda del legale', icon: 'pi pi-inbox', link: '/legale/coda', permission: 'legal.read', badge: 'legal' },
      { label: 'Pratiche legali', icon: 'pi pi-folder-open', link: '/legale/pratiche', permission: 'legal.read' },
      { label: 'Lavorazioni in scadenza', icon: 'pi pi-calendar-clock', link: '/legale/scadenze', permission: 'legal.read' },
    ],
  },
  {
    title: 'Pagamenti',
    items: [
      { label: 'Scadenziario', icon: 'pi pi-calendar-clock', link: '/pagamenti/scadenziario', permission: 'payments.read' },
      { label: 'Incassi', icon: 'pi pi-wallet', link: '/pagamenti/incassi', permission: 'payments.read' },
    ],
  },
  {
    title: 'Anagrafiche',
    items: [
      { label: 'Finanziarie', icon: 'pi pi-building-columns', link: '/finanziarie', permission: 'lenders.read' },
      { label: 'Recupero crediti', icon: 'pi pi-money-bill', link: '/recupero-crediti', permission: 'lenders.read' },
    ],
  },
  {
    title: 'Analisi',
    items: [{ label: 'Report', icon: 'pi pi-chart-bar', link: '/report', permission: 'reports.view' }],
  },
  {
    title: 'Amministrazione',
    items: [
      { label: 'Utenti', icon: 'pi pi-user-edit', link: '/admin/utenti', permission: 'users.manage' },
      { label: 'Ruoli e permessi', icon: 'pi pi-shield', link: '/admin/ruoli', permission: 'roles.manage' },
      { label: 'Catalogo servizi', icon: 'pi pi-list', link: '/admin/catalogo', permission: 'catalog.manage' },
      { label: 'Modelli documento', icon: 'pi pi-file-edit', link: '/admin/modelli', permission: 'templates.manage' },
      { label: 'Automazioni PEC', icon: 'pi pi-bolt', link: '/admin/automazioni-pec', permission: 'pec.automations' },
      { label: 'Registro attività', icon: 'pi pi-history', link: '/admin/registro', permission: 'audit.read' },
      { label: 'Conservazione dati', icon: 'pi pi-eraser', link: '/admin/conservazione', permission: 'gdpr.manage' },
      { label: 'Impostazioni', icon: 'pi pi-cog', link: '/admin/impostazioni', permission: 'settings.manage' },
    ],
  },
];
