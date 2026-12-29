/** Pure rules of the self-service kiosk page (tested without a browser). */

/** A visitor who stops touching the screen for this long is gone: the whole session is wiped. 60 s matches the server contract (`KIOSK_IDLE_SECONDS = 60` in `apps/api/src/patient-onboarding/kiosk.service.ts`); the last 10 s carry an alert + explicit "I need more time" button, and activity/focus resets the clock. */
export const KIOSK_IDLE_MS = 60_000;
/** The last seconds are shown as a countdown so a slow reader can touch the screen to keep going. */
export const KIOSK_WARN_MS = 10_000;
/** After a result (queue number, "see reception") the screen is wiped by itself so the next person never sees it. */
export const KIOSK_DONE_RESET_MS = 20_000;

export type KioskScreen = "home" | "new" | "checkin" | "appointment" | "passport" | "result";

export type IdleStatus = { remainingMs: number; warn: boolean; expired: boolean };
export function idleStatus(lastActivityAt: number, now: number, limitMs = KIOSK_IDLE_MS): IdleStatus {
  const remainingMs = Math.max(0, limitMs - (now - lastActivityAt));
  return { remainingMs, warn: remainingMs > 0 && remainingMs <= KIOSK_WARN_MS, expired: remainingMs === 0 };
}

/** The idle clock runs on every screen except the home screen (nothing to wipe there). */
export const idleApplies = (screen: KioskScreen): boolean => screen !== "home";

/** Mirror of the server's identity pair rule: at least two different kinds of evidence. The server decides; this only stops an empty submit. */
export function hasIdentityPair(i: { phone?: string; dob?: string; nationalId?: string; bookingRef?: string }): boolean {
  const digits = (s?: string) => (s ?? "").replace(/[^0-9٠-٩۰-۹]/g, "");
  const has = { phone: digits(i.phone).length >= 7, dob: Boolean(i.dob), nid: digits(i.nationalId).length >= 8, booking: Boolean(i.bookingRef?.trim()) };
  return (has.phone && has.dob) || (has.nid && has.dob) || (has.phone && has.nid) || (has.booking && has.dob);
}

/** sessionStorage keys that belong to the TABLET (the kiosk secret), everything else a visitor could leave behind is wiped on reset. */
export const KIOSK_DEVICE_KEYS: readonly string[] = ["kiorly-kiosk-token"];

export type StorageLike = { length: number; key: (i: number) => string | null; removeItem: (k: string) => void };
/** Removes every key except the tablet's own. Returns what was removed (for tests). */
export function wipeVisitorStorage(storage: StorageLike, keep: readonly string[] = KIOSK_DEVICE_KEYS): string[] {
  const gone: string[] = [];
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const k = storage.key(i);
    if (k && !keep.includes(k)) { storage.removeItem(k); gone.push(k); }
  }
  return gone;
}

/** The kiosk secret travels in the URL fragment (never sent to a server); this reads it and says what the address bar should show instead. */
export function tokenFromHash(hash: string): string | null {
  const m = /^#?(kxk1_[A-Za-z0-9_-]{20,200})$/.exec(hash.trim());
  return m ? m[1]! : null;
}

export const newKey = (): string => {
  const c = globalThis.crypto;
  return `k${c?.randomUUID ? c.randomUUID().replace(/-/g, "") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`}`;
};
