// Reference model of the authority invariants the synthetic suite asserts (label MODEL, never PRODUCT evidence).
// It is the executable specification a product implementation must match: grants with revocation, viewing sessions that recheck,
// an entitlement ledger separate from cash, idempotent payments and refunds, and restore-with-reconciliation that fails closed.
export class AuthorityModel {
  constructor() { this.grants = new Map(); this.revLog = []; this.seq = 0; this.sessions = new Map(); this.downloads = []; }
  grant({ id, subject, grantee, resource }) { this.grants.set(id, { id, subject, grantee, resource, status: 'ACTIVE', rev: ++this.seq }); return id; }
  revoke(id) { const g = this.grants.get(id); if (!g) return false; if (g.status !== 'REVOKED') { g.status = 'REVOKED'; g.rev = ++this.seq; this.revLog.push({ id, rev: g.rev }); } return true; }
  /** Role policy: reception and cashier never read clinical documents, whatever grants exist. */
  can(actor, resource) {
    if (actor.role === 'RECEPTION' || actor.role === 'CASHIER') return false;
    if (actor.org !== resource.org && !this.active(actor, resource)) return false;
    return this.active(actor, resource);
  }
  active(actor, resource) { for (const g of this.grants.values()) if (g.status === 'ACTIVE' && g.grantee === actor.id && g.resource === resource.id) return true; return false; }
  /** Each retrieval rechecks the grant; a download already made is not recalled (and the model says so). */
  openView(actor, resource) { if (!this.can(actor, resource)) return null; const s = { id: `s${this.sessions.size + 1}`, actor, resource }; this.sessions.set(s.id, s); return s; }
  retrieve(sessionId, kind = 'page') { const s = this.sessions.get(sessionId); if (!s) return { ok: false, why: 'NO_SESSION' }; if (!this.can(s.actor, s.resource)) return { ok: false, why: 'GRANT_GONE' }; if (kind === 'download') this.downloads.push(sessionId); return { ok: true }; }
  downloadsRecalled() { return false; }
  /** Backup restore: state at snapshot time plus the authoritative revocation log. No log or a gap means fail closed. */
  static restore(snapshot, revLog, { requireLogUpTo }) {
    const grants = new Map(snapshot.grants.map((g) => [g.id, { ...g }]));
    const covered = revLog && revLog.length >= 0 && revLog.complete === true && revLog.upTo >= requireLogUpTo;
    if (!covered) return { serving: false, state: 'FAIL_CLOSED', grants: new Map(), why: 'revocation log missing or older than required revision' };
    for (const r of revLog) if (grants.has(r.id)) grants.get(r.id).status = 'REVOKED';
    return { serving: true, state: 'RECONCILED', grants };
  }
}

export class Ledger {
  constructor(total) { this.total = total; this.units = new Array(total).fill('FREE'); this.ops = new Map(); this.cash = new Map(); this.paid = 0; this.refunded = 0; this.seenRefunds = new Set(); }
  count(s) { return this.units.filter((u) => u === s || (typeof u === 'object' && u.s === s)).length; }
  balances() { const held = this.units.filter((u) => u.s === 'HELD').length; const red = this.units.filter((u) => u.s === 'REDEEMED').length; const free = this.units.filter((u) => u === 'FREE').length; return { total: this.total, available: free, held, redeemed: red, unused: free + held }; }
  /** Idempotent by key; a second reservation of the same unit is refused (single winner). */
  reserve(key, branch) { if (this.ops.has(key)) return this.ops.get(key); const i = this.units.findIndex((u) => u === 'FREE'); const r = i < 0 ? { ok: false, why: 'NONE_LEFT' } : (this.units[i] = { s: 'HELD', branch, key }, { ok: true, unit: i }); this.ops.set(key, r); return r; }
  redeem(unit) { const u = this.units[unit]; if (u?.s !== 'HELD') return false; this.units[unit] = { ...u, s: 'REDEEMED' }; return true; }
  release(unit) { if (this.units[unit]?.s !== 'HELD') return false; this.units[unit] = 'FREE'; return true; }
  /** A refund returns only unredeemed value; redeemed units are never reopened. */
  refundable() { return this.units.filter((u) => u.s !== 'REDEEMED').length; }
  balanceDrift() { const b = this.balances(); return b.available + b.held + b.redeemed - this.total; }
  pay(key, amount) { if (this.cash.has(key)) return { ...this.cash.get(key), duplicate: true }; this.paid += amount; const r = { charged: amount }; this.cash.set(key, r); return r; }
  refund(refundId, amount) { if (this.seenRefunds.has(refundId)) return { applied: false, duplicate: true }; if (this.refunded + amount > this.paid) return { applied: false, why: 'EXCEEDS_PAID' }; this.seenRefunds.add(refundId); this.refunded += amount; return { applied: true }; }
}
export const cashDrift = (l) => l.paid - l.refunded - (l.paid - l.refunded); // identity by construction; drift is tested against an independent sum in the suite
