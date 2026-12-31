/**
 * English URL paths for dashboard routes (i18n-ready).
 * UI labels stay French in components; only path segments are English.
 */

export const ROUTES = {
  login: '/login',
  profile: {
    root: '/profile',
    account: '/profile/account',
    security: '/profile/security',
    notifications: '/profile/notifications',
  },
  owner: {
    dashboard: '/owner/dashboard',
    properties: '/owner/properties',
    propertiesAdd: '/owner/properties/add',
    property: (id: string) => `/owner/properties/${id}`,
    propertyEdit: (id: string) => `/owner/properties/${id}/edit`,
    visitSlots: (id: string) => `/owner/properties/${id}/visit-slots`,
    visits: '/owner/visits',
    visitSlotsIndex: '/owner/visit-slots',
    leases: '/owner/leases',
    leasesAdd: '/owner/leases/add',
    lease: (id: string) => `/owner/leases/${id}`,
    inspection: (id: string) => `/owner/inspections/${id}`,
    staySettings: (id: string) => `/owner/properties/${id}/stay`,
    leaseEdit: (id: string) => `/owner/leases/${id}/edit`,
    applications: '/owner/applications',
    applicationsFor: (id: string) => `/owner/applications/${id}`,
    arrears: '/owner/arrears',
    tenants: '/owner/tenants',
    tenant: (id: string) => `/owner/tenants/${id}`,
    payments: '/owner/payments',
    payment: (id: string) => `/owner/payments/${id}`,
    maintenance: '/owner/maintenance',
    maintenanceAdd: '/owner/maintenance/add',
    maintenanceTicket: (id: string) => `/owner/maintenance/${id}`,
    maintenanceEdit: (id: string) => `/owner/maintenance/${id}/edit`,
    mandate: '/owner/mandate',
    mandateAdd: '/owner/mandate/add',
    mandateDetail: (id: string) => `/owner/mandate/${id}`,
    finances: '/owner/finances',
    settingsPayout: '/owner/settings/payout',
    bookings: '/owner/bookings',
    sales: '/owner/sales',
    salesAdd: '/owner/sales/add',
    sale: (id: string) => `/owner/sales/${id}`,
    inbox: '/owner/inbox',
    conversation: (id: string) => `/owner/inbox/${id}`,
    saleOffers: '/owner/sales/offers',
    saleOffer: (id: string) => `/owner/sales/offers/${id}`,
    notifications: '/owner/notifications',
  },
  agent: {
    dashboard: '/agent/dashboard',
    portfolio: '/agent/portfolio',
    portfolioAdd: '/agent/portfolio/add',
    property: (id: string) => `/agent/portfolio/${id}`,
    propertyEdit: (id: string) => `/agent/portfolio/${id}/edit`,
    visitSlots: (id: string) => `/agent/portfolio/${id}/visit-slots`,
    visits: '/agent/visits',
    leases: '/agent/leases',
    leasesAdd: '/agent/leases/add',
    lease: (id: string) => `/agent/leases/${id}`,
    inspection: (id: string) => `/agent/inspections/${id}`,
    staySettings: (id: string) => `/agent/portfolio/${id}/stay`,
    leaseEdit: (id: string) => `/agent/leases/${id}/edit`,
    applications: '/agent/applications',
    applicationsFor: (id: string) => `/agent/applications/${id}`,
    arrears: '/agent/arrears',
    tenants: '/agent/tenants',
    tenant: (id: string) => `/agent/tenants/${id}`,
    payments: '/agent/payments',
    paymentsValidation: '/agent/payments/validation',
    payment: (id: string) => `/agent/payments/${id}`,
    disputes: '/agent/disputes',
    maintenance: '/agent/maintenance',
    maintenanceAdd: '/agent/maintenance/add',
    maintenanceTicket: (id: string) => `/agent/maintenance/${id}`,
    maintenanceEdit: (id: string) => `/agent/maintenance/${id}/edit`,
    sales: '/agent/sales',
    salesAgreements: '/agent/sales/agreements',
    salesAgreementsAdd: '/agent/sales/agreements/add',
    saleAgreement: (id: string) => `/agent/sales/agreements/${id}`,
    bookings: '/agent/bookings',
    mandates: '/agent/mandates',
    mandate: (id: string) => `/agent/mandates/${id}`,
    clients: '/agent/clients',
    client: (id: string) => `/agent/clients/${id}`,
    expenses: '/agent/expenses',
    finances: '/agent/finances',
    leaseTemplates: '/agent/settings/lease-templates',
    storefront: '/agent/settings/storefront',
    team: '/agent/settings/team',
    serviceAreas: '/agent/settings/service-areas',
    reviews: '/agent/reviews',
    inbox: '/agent/inbox',
    conversation: (id: string) => `/agent/inbox/${id}`,
    saleOffers: '/agent/sales/offers',
    saleOffer: (id: string) => `/agent/sales/offers/${id}`,
    notifications: '/agent/notifications',
  },
  admin: {
    dashboard: '/admin/dashboard',
    users: '/admin/users',
    user: (id: string) => `/admin/users/${id}`,
    organizations: '/admin/organizations',
    onboarding: '/admin/onboarding',
    onboardingRequest: (id: string) => `/admin/onboarding/${id}`,
    moderation: '/admin/moderation',
    finances: '/admin/finances',
    reviews: '/admin/reviews',
    reports: '/admin/reports',
    report: (id: string) => `/admin/reports/${id}`,
    mandateReviews: '/admin/mandate-reviews',
    config: '/admin/config',
    notifications: '/admin/notifications',
  },
} as const;

export interface NavItem {
  href: string;
  label: string;
  /** Match exact path only (e.g. dashboard root). */
  exact?: boolean;
  /**
   * When `true`, child routes also count as active matches for the parent
   * (default behaviour). Set to `false` to make the parent highlight only
   * on its own path — useful when children are siblings rather than nested
   * pages of the parent.
   */
  activeOnChildren?: boolean;
  /** Optional sub-items shown as a dropdown. */
  children?: NavItem[];
}

export interface NavGroup {
  /** Section label shown above the items. */
  label: string;
  items: NavItem[];
}

export const OWNER_NAV: NavItem[] = [
  { href: ROUTES.owner.dashboard, label: 'Aujourd’hui', exact: true },
  { href: ROUTES.owner.inbox, label: 'Messages' },
  { href: ROUTES.owner.properties, label: 'Biens' },
  { href: ROUTES.owner.mandate, label: 'Mandats' },
  { href: ROUTES.owner.maintenance, label: 'Maintenance' },
  { href: ROUTES.owner.bookings, label: 'Réservations' },
  { href: ROUTES.owner.leases, label: 'Baux' },
  { href: ROUTES.owner.applications, label: 'Candidatures' },
  { href: ROUTES.owner.arrears, label: 'Impayés' },
  { href: ROUTES.owner.tenants, label: 'Locataires' },
  {
    href: ROUTES.owner.sales,
    label: 'Vente',
    children: [
      { href: ROUTES.owner.saleOffers, label: 'Offres' },
      { href: ROUTES.owner.sales, label: 'Dossiers', exact: true },
    ],
  },
  { href: ROUTES.owner.visits, label: 'Visites' },
  { href: ROUTES.owner.payments, label: 'Paiements' },
  { href: ROUTES.owner.finances, label: 'Finances' },
];

export const AGENT_NAV: NavItem[] = [
  { href: ROUTES.agent.dashboard, label: 'Aujourd’hui', exact: true },
  { href: ROUTES.agent.inbox, label: 'Messages' },
  { href: ROUTES.agent.portfolio, label: 'Biens' },
  { href: ROUTES.agent.clients, label: 'Clients' },
  { href: ROUTES.agent.mandates, label: 'Mandats' },
  { href: ROUTES.agent.maintenance, label: 'Maintenance' },
  { href: ROUTES.agent.bookings, label: 'Réservations' },
  { href: ROUTES.agent.leases, label: 'Baux' },
  { href: ROUTES.agent.applications, label: 'Candidatures' },
  { href: ROUTES.agent.arrears, label: 'Impayés' },
  { href: ROUTES.agent.tenants, label: 'Locataires' },
  {
    href: ROUTES.agent.sales,
    label: 'Vente',
    children: [
      { href: ROUTES.agent.sales, label: 'Demandes', exact: true },
      { href: ROUTES.agent.saleOffers, label: 'Offres' },
      { href: ROUTES.agent.salesAgreements, label: 'Dossiers' },
    ],
  },
  { href: ROUTES.agent.visits, label: 'Visites' },
  { href: ROUTES.agent.payments, label: 'Paiements' },
  { href: ROUTES.agent.disputes, label: 'Litiges' },
  { href: ROUTES.agent.expenses, label: 'Dépenses' },
  { href: ROUTES.agent.finances, label: 'Finances' },
];

export const ADMIN_NAV: NavItem[] = [
  { href: ROUTES.admin.dashboard, label: 'Tableau de bord', exact: true },
  { href: ROUTES.admin.users, label: 'Utilisateurs' },
  { href: ROUTES.admin.onboarding, label: 'Dossiers d’ouverture' },
  { href: ROUTES.admin.moderation, label: 'Modération' },
  { href: ROUTES.admin.reports, label: 'Signalements' },
  { href: ROUTES.admin.mandateReviews, label: 'Mandats papier' },
  { href: ROUTES.admin.notifications, label: 'Notifications' },
  { href: ROUTES.admin.config, label: 'Configuration' },
];

/** Grouped sidebar nav per role. */
export const OWNER_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Vue d’ensemble',
    items: [
      { href: ROUTES.owner.dashboard, label: 'Aujourd’hui', exact: true },
  { href: ROUTES.owner.inbox, label: 'Messages' },
    ],
  },
  {
    label: 'Patrimoine',
    items: [
      { href: ROUTES.owner.properties, label: 'Biens' },
      { href: ROUTES.owner.mandate, label: 'Mandats' },
      { href: ROUTES.owner.maintenance, label: 'Maintenance' },
    ],
  },
  {
    label: 'Location & Vente',
    items: [
      { href: ROUTES.owner.bookings, label: 'Réservations' },
      { href: ROUTES.owner.leases, label: 'Baux' },
  { href: ROUTES.owner.applications, label: 'Candidatures' },
      { href: ROUTES.owner.arrears, label: 'Impayés' },
      { href: ROUTES.owner.tenants, label: 'Locataires' },
      {
    href: ROUTES.owner.sales,
    label: 'Vente',
    children: [
      { href: ROUTES.owner.saleOffers, label: 'Offres' },
      { href: ROUTES.owner.sales, label: 'Dossiers', exact: true },
    ],
  },
    ],
  },
  {
    label: 'Activité & Finance',
    items: [
      { href: ROUTES.owner.visits, label: 'Visites' },
      { href: ROUTES.owner.payments, label: 'Paiements' },
      { href: ROUTES.owner.finances, label: 'Finances' },
    ],
  },
];

export const AGENT_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Vue d’ensemble',
    items: [
      { href: ROUTES.agent.dashboard, label: 'Aujourd’hui', exact: true },
  { href: ROUTES.agent.inbox, label: 'Messages' },
    ],
  },
  {
    label: 'Patrimoine',
    items: [
      { href: ROUTES.agent.portfolio, label: 'Biens' },
      { href: ROUTES.agent.clients, label: 'Clients' },
      { href: ROUTES.agent.mandates, label: 'Mandats' },
      { href: ROUTES.agent.maintenance, label: 'Maintenance' },
    ],
  },
  {
    label: 'Location & Vente',
    items: [
      { href: ROUTES.agent.bookings, label: 'Réservations' },
      { href: ROUTES.agent.leases, label: 'Baux' },
  { href: ROUTES.agent.applications, label: 'Candidatures' },
      { href: ROUTES.agent.arrears, label: 'Impayés' },
      { href: ROUTES.agent.tenants, label: 'Locataires' },
      {
        href: ROUTES.agent.sales,
        label: 'Vente',
        children: [
          { href: ROUTES.agent.sales, label: 'Demandes', exact: true },
      { href: ROUTES.agent.saleOffers, label: 'Offres' },
          { href: ROUTES.agent.salesAgreements, label: 'Dossiers' },
        ],
      },
    ],
  },
  {
    label: 'Activité & Finance',
    items: [
      { href: ROUTES.agent.visits, label: 'Visites' },
      { href: ROUTES.agent.payments, label: 'Paiements' },
      { href: ROUTES.agent.disputes, label: 'Litiges' },
      { href: ROUTES.agent.expenses, label: 'Dépenses' },
      { href: ROUTES.agent.finances, label: 'Finances' },
    ],
  },
  {
    label: 'Agence',
    items: [
      { href: ROUTES.agent.team, label: 'Équipe' },
      { href: ROUTES.agent.reviews, label: 'Avis' },
      { href: ROUTES.agent.serviceAreas, label: 'Zones couvertes' },
      { href: ROUTES.agent.storefront, label: 'Vitrine' },
    ],
  },
];

export const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Général',
    items: [
      { href: ROUTES.admin.dashboard, label: 'Tableau de bord', exact: true },
      { href: ROUTES.admin.onboarding, label: 'Dossiers d’ouverture' },
      { href: ROUTES.admin.moderation, label: 'Modération' },
      { href: ROUTES.admin.reviews, label: 'Avis à modérer' },
      { href: ROUTES.admin.reports, label: 'Signalements' },
      { href: ROUTES.admin.mandateReviews, label: 'Mandats papier' },
      { href: ROUTES.admin.notifications, label: 'Notifications' },
    ],
  },
  {
    label: 'Argent',
    items: [
      { href: ROUTES.admin.finances, label: 'Versements et relevés' },
    ],
  },
  {
    label: 'Compte',
    items: [
      { href: ROUTES.admin.users, label: 'Utilisateurs' },
      { href: ROUTES.admin.config, label: 'Configuration' },
    ],
  },
];

export function isNavActive(path: string, item: NavItem): boolean {
  // Un état des lieux appartient à son bail.
  const pathname = path.replace(/^(\/\w+)\/inspections\//, '$1/leases/');
  if (item.exact) return pathname === item.href;
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  // Default: a parent is also active when a child matches (good for nested
  // sub-pages). Set `activeOnChildren: false` to opt out (siblings case).
  if (item.activeOnChildren !== false && item.children?.length) {
    return item.children.some((child) => isNavActive(pathname, child));
  }
  return false;
}

const BREADCRUMB_LABELS: Record<string, string> = {
  dashboard: 'Tableau de bord',
  properties: 'Biens',
  add: 'Ajouter',
  edit: 'Modifier',
  'visit-slots': 'Créneaux de visite',
  visits: 'Visites',
  leases: 'Baux',
  tenants: 'Locataires',
  payments: 'Paiements',
  validation: 'Validation paiements',
  disputes: 'Litiges',
  settings: 'Paramètres',
  profile: 'Profil',
  account: 'Compte',
  security: 'Sécurité',
  notifications: 'Notifications',
  payout: 'Reversements',
  maintenance: 'Maintenance',
  mandate: 'Mandats',
  mandates: 'Mandats',
  finances: 'Finances',
  expenses: 'Dépenses',
  clients: 'Clients',
  'mandate-reviews': 'Mandats papier',
  portfolio: 'Biens',
  sales: 'Vente',
  agreements: 'Dossiers',
  offers: 'Offres',
  inbox: 'Messages',
  bookings: 'Réservations',
  users: 'Utilisateurs',
  onboarding: 'Dossiers d’ouverture',
  organizations: 'Organisations',
  moderation: 'Modération',
  reports: 'Signalements',
  config: 'Configuration',
  storefront: 'Vitrine de l’agence',
  team: 'Équipe',
  reviews: 'Avis',
  'service-areas': 'Zones couvertes',
};

/** Intermediate path segments without a dedicated page (no breadcrumb link). */
const BREADCRUMB_UNLINKED = new Set(['settings']);

export function breadcrumbForPath(pathname: string): { label: string; href?: string }[] {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return [];
  const role = segments[0];
  const roleHome = `/${role}/dashboard`;
  const items: { label: string; href?: string }[] = [
    { label: 'Paradis Immo', href: roleHome },
  ];
  let path = '';
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    path += `/${seg}`;
    const label = BREADCRUMB_LABELS[seg];
    if (!label) continue;
    const isLast = i === segments.length - 1;
    const linkable = !isLast && !BREADCRUMB_UNLINKED.has(seg);
    items.push(linkable ? { label, href: path } : { label });
  }
  return items;
}
