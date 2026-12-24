/* Recent permitted items (S04 "recent permitted items", "revalidate recents after role changes").
   Pure and storage-agnostic. A recent is a pointer: kind, id, in-app route and the capability that was needed to open it. It carries no label,
   name or other record data, so nothing clinical is kept in the browser. Every read is checked against what the signed-in person may open NOW,
   so a role change takes effect immediately and a stale pointer is dropped. The server still authorizes the real request: this is presentation. */

export interface RecentItem {
  kind: string;
  id: string;
  /** In-app path only, e.g. /patients/abc. */
  route: string;
  /** The capability that opened it; absent means any signed-in person. */
  capability?: string;
  /** Epoch milliseconds. */
  at: number;
}

export interface RecentScope {
  tenantId: string;
  userId: string;
}

export const RECENTS_MAX = 10;
const SAFE_ROUTE = /^\/(?!\/)[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;
const SAFE_TOKEN = /^[A-Za-z0-9._:-]{1,80}$/;

export const recentsKey = (s: RecentScope) => `kiorly.recents.v1.${s.tenantId}.${s.userId}`;

const valid = (x: unknown): x is RecentItem => {
  const r = x as Partial<RecentItem> | null;
  return (
    !!r && typeof r === "object" &&
    typeof r.kind === "string" && SAFE_TOKEN.test(r.kind) &&
    typeof r.id === "string" && SAFE_TOKEN.test(r.id) &&
    typeof r.route === "string" && r.route.length <= 200 && SAFE_ROUTE.test(r.route) &&
    (r.capability === undefined || (typeof r.capability === "string" && SAFE_TOKEN.test(r.capability))) &&
    typeof r.at === "number" && Number.isFinite(r.at)
  );
};

/** Only the pointer fields survive, whatever else the object carried. */
const pick = (r: RecentItem): RecentItem => ({ kind: r.kind, id: r.id, route: r.route, ...(r.capability ? { capability: r.capability } : {}), at: r.at });

/** Adds an item at the front, one entry per kind and id, newest first, at most RECENTS_MAX. An invalid item is ignored. */
export function addRecent(list: readonly RecentItem[], item: RecentItem, max = RECENTS_MAX): RecentItem[] {
  if (!valid(item)) return [...list];
  const rest = list.filter((x) => !(x.kind === item.kind && x.id === item.id));
  return [pick(item), ...rest].slice(0, Math.max(0, max));
}

/** What may be shown now: only items the person may open with their current role. Pass the live permission check. */
export function permittedRecents(list: readonly RecentItem[], can: (capability: string) => boolean, limit = RECENTS_MAX): RecentItem[] {
  return list.filter((x) => valid(x) && (x.capability === undefined || can(x.capability))).map(pick).slice(0, limit);
}

export interface RecentStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Reads this person's recents. Anything unreadable, malformed or of another shape is dropped, never thrown. */
export function loadRecents(storage: RecentStorage | undefined, scope: RecentScope): RecentItem[] {
  try {
    const raw = storage?.getItem(recentsKey(scope));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(valid).map(pick).slice(0, RECENTS_MAX) : [];
  } catch {
    return [];
  }
}

/** Stores the list after dropping what the person may no longer open, so a lost permission is not kept. Storage that is blocked is ignored. */
export function saveRecents(storage: RecentStorage | undefined, scope: RecentScope, list: readonly RecentItem[], can: (capability: string) => boolean): void {
  try {
    storage?.setItem(recentsKey(scope), JSON.stringify(permittedRecents(list, can)));
  } catch {
    /* storage unavailable: recents simply do not persist */
  }
}
