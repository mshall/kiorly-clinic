import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { fetchHttp, sendSigned, type CalendarHttp } from "./calendar-sync.service";

const TICK_MS = 300_000;
const PAGE = 200;

/** Off unless the calendar address and keys AND an earnings list are set. Money is opted into apart from times. */
export function earningsSyncConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.KIORLY_PRO_CALENDAR_URL?.trim().replace(/\/+$/, "");
  const productKey = env.KIORLY_PRO_CALENDAR_PRODUCT_KEY?.trim();
  const secret = env.KIORLY_PRO_CALENDAR_SECRET?.trim();
  const orgs = (env.KIORLY_PRO_EARNINGS_ORGS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return url && productKey && secret && orgs.length ? { url, productKey, secret, orgs } : null;
}

type Statement = { id: string; tenantId: string; clinicianId: string; currency: string; status: string; totalsJson: unknown; approvedAt: Date | null; updatedAt: Date };
export type Fact = { reference: string; kind: "PROFESSIONAL_SERVICE" | "ADJUSTMENT"; amountMinor: number; status: "EXPECTED" | "SETTLED" };

const digits = (currency: string) => new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;

/**
 * What an approved or paid doctor statement says, as ledger rows that never need changing: the amount owed is `netPayable + payouts` (paying moves money
 * from one to the other). A part payment settles what was paid and takes the same amount off what is expected.
 */
export function statementFacts(s: Pick<Statement, "id" | "currency" | "status" | "totalsJson">): Fact[] {
  const t = (s.totalsJson ?? {}) as { netPayable?: number; payouts?: number };
  if (typeof t.netPayable !== "number") return [];
  const unit = 10 ** digits(s.currency);
  const paid = Math.round((t.payouts ?? 0) * unit);
  const total = Math.round(t.netPayable * unit) + paid;
  if (!total) return [];
  const settled = s.status === "PAID" && paid === total;
  const facts: Fact[] = [{ reference: s.id, kind: "PROFESSIONAL_SERVICE", amountMinor: total, status: settled ? "SETTLED" : "EXPECTED" }];
  if (s.status === "PAID" && !settled && paid) {
    facts.push({ reference: `${s.id}:paid`, kind: "PROFESSIONAL_SERVICE", amountMinor: paid, status: "SETTLED" });
    facts.push({ reference: `${s.id}:paid`, kind: "ADJUSTMENT", amountMinor: -paid, status: "EXPECTED" });
  }
  return facts;
}

/**
 * Reports what the Clinic owes (and has paid) its doctors to the doctor's own Kiorex earnings view. Only ids, amounts and dates leave the Clinic: no
 * patient, visit or collection figure. Drafts are never sent. A doctor with no linked professional identity is tried again on a later pass.
 */
@Injectable()
export class EarningsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("EarningsSync");
  config = earningsSyncConfig();
  http: CalendarHttp = fetchHttp;
  private sent = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (!this.config || process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => { void this.tick().catch((e) => this.log.warn(e instanceof Error ? e.message : String(e))); }, TICK_MS);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async tick(): Promise<{ sent: number; complete: boolean }> {
    if (!this.config || this.running) return { sent: 0, complete: false };
    this.running = true;
    let sent = 0;
    try {
      let after = "";
      for (;;) {
        const rows: Statement[] = await this.prisma.doctorStatement.findMany({
          where: { tenantId: { in: this.config.orgs }, status: { in: ["APPROVED", "PAID"] }, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE,
          select: { id: true, tenantId: true, clinicianId: true, currency: true, status: true, totalsJson: true, approvedAt: true, updatedAt: true },
        });
        for (const row of rows) {
          if (this.sent.get(row.id) === row.updatedAt.getTime()) continue;
          const result = await this.push(row);
          if (result === "retry") return { sent, complete: false };
          if (result === "done") { this.sent.set(row.id, row.updatedAt.getTime()); sent += 1; }
        }
        if (rows.length < PAGE) break;
        after = rows[rows.length - 1]!.id;
      }
      return { sent, complete: true };
    } finally {
      this.running = false;
    }
  }

  private async push(s: Statement): Promise<"done" | "unlinked" | "retry"> {
    for (const f of statementFacts(s)) {
      const { status } = await sendSigned(this.config!, this.http, "/earnings", {
        orgRef: s.tenantId, practitionerRef: s.clinicianId, source: "CLINIC", currency: s.currency, occurredAt: (s.approvedAt ?? s.updatedAt).toISOString(), ...f,
      });
      if (status === 404) return "unlinked";
      if (status === 400 || status === 409 || status === 422) this.log.warn(`statement ${s.id} was refused (${status})`);
      else if (status < 200 || status >= 300) return "retry";
    }
    return "done";
  }
}
