/**
 * E50 SLO definitions per route class for the Clinic API. Each class has an availability objective (share of requests not answered with a 5xx) and all classes
 * share one latency objective (at least 95% of requests within 500 ms). Every target is an ENGINEERING PROPOSAL: none has been validated by a load or soak test,
 * and none is an availability commitment to anyone.
 */
export interface RouteClass { id: string; title: string; match: (key: string) => boolean; availabilityTarget: number }

const MACHINE = /^[A-Z]+ \/(marketplace\/v1|integrations|webhooks|\.well-known)/;
const PUBLIC = /^[A-Z]+ \/(public|v\/|registration|invitations|digests)/;
const MONEY = /^[A-Z]+ \/(billing|invoices|revenue|revenue-share|credits|expenses|claims|kiorly\/commission|reports)/;
const CLINICAL = /^[A-Z]+ \/(patients|encounters|appointments|clinical|operations|scheduling|front-desk|home-visits|telehealth|nurse|mobile)/;
const EXCLUDED = /^[A-Z]+ \/(health|platform\/observability)(\/|$)/;

/** Order matters: the first matching class owns the route. */
export const ROUTE_CLASSES: RouteClass[] = [
  { id: "machine_api", title: "Machine API (Kiorly marketplace, integration clients, webhooks)", match: (k) => MACHINE.test(k), availabilityTarget: 0.999 },
  { id: "public_links", title: "Public links and sign-up funnels", match: (k) => PUBLIC.test(k), availabilityTarget: 0.995 },
  { id: "money", title: "Billing, revenue, credits, claims and reports", match: (k) => MONEY.test(k), availabilityTarget: 0.995 },
  { id: "clinical", title: "Patients, encounters, appointments and clinical work", match: (k) => CLINICAL.test(k), availabilityTarget: 0.999 },
  { id: "other", title: "Everything else (settings, admin, auth)", match: (k) => !EXCLUDED.test(k), availabilityTarget: 0.99 },
];
export const classOf = (key: string): string | null => ROUTE_CLASSES.find((c) => c.match(key))?.id ?? null;
export const LATENCY_THRESHOLD_MS = 500;
export const LATENCY_TARGET = 0.95;
