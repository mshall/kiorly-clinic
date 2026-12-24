import { Injectable, Logger, Optional, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { slo as engine } from "@kiorly/engines";
import { type ApiStats, apiStats } from "./api-stats";
import { LATENCY_TARGET, LATENCY_THRESHOLD_MS, ROUTE_CLASSES } from "./slo-definitions";

/** E50 is ON by default (founder order 26 Dec 2026, flags default ON); SLO_STATS_ENABLED=false is the kill switch: no middleware, no timer, endpoints answer 404. */
export const sloStatsEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.SLO_STATS_ENABLED?.trim().toLowerCase() !== "false";

const WINDOWS = { m5: 5, m30: 30, h1: 60 } as const;
type Severity = "PAGE" | "TICKET" | "NONE";
const RANK: Record<Severity, number> = { NONE: 0, TICKET: 1, PAGE: 2 };

/** Burn-rate evaluation over the retained hour using the shared engine (`@kiorly/engines` slo.evaluateRetained). Pure given an ApiStats. */
export function evaluateSlos(stats: ApiStats, now = Date.now()) {
  const rows = ROUTE_CLASSES.flatMap((c) => {
    const avail = engine.evaluateRetained({ name: `${c.id}-availability`, target: c.availabilityTarget, windowDays: 30 }, {
      m5: stats.availabilityCounts(c.match, WINDOWS.m5, now), m30: stats.availabilityCounts(c.match, WINDOWS.m30, now), h1: stats.availabilityCounts(c.match, WINDOWS.h1, now),
    });
    const lat = engine.evaluateRetained({ name: `${c.id}-latency-p95-under-${LATENCY_THRESHOLD_MS}ms`, target: LATENCY_TARGET, windowDays: 30 }, {
      m5: stats.latencyCounts(c.match, LATENCY_THRESHOLD_MS, WINDOWS.m5, now), m30: stats.latencyCounts(c.match, LATENCY_THRESHOLD_MS, WINDOWS.m30, now), h1: stats.latencyCounts(c.match, LATENCY_THRESHOLD_MS, WINDOWS.h1, now),
    });
    const h1a = stats.availabilityCounts(c.match, WINDOWS.h1, now);
    return [
      { objective: `${c.id}-availability`, class: c.id, target: c.availabilityTarget, samples: h1a.total, remainingBudgetHour: engine.remainingBudget({ name: c.id, target: c.availabilityTarget, windowDays: 30 }, h1a), ...avail },
      { objective: `${c.id}-latency`, class: c.id, target: LATENCY_TARGET, samples: stats.latencyCounts(c.match, LATENCY_THRESHOLD_MS, WINDOWS.h1, now).total, remainingBudgetHour: null as number | null, ...lat },
    ];
  });
  const worst = rows.reduce<Severity>((w, r) => (RANK[r.severity] > RANK[w] ? r.severity : w), "NONE");
  return { worst, rows };
}

@Injectable()
export class SloService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("SloBurn");
  private timer?: NodeJS.Timeout;
  private last = new Map<string, Severity>();
  private readonly stats: ApiStats;
  constructor(@Optional() stats?: ApiStats) { this.stats = stats ?? apiStats; } // Nest injects nothing (ApiStats is not a provider); tests pass their own

  report(now = Date.now()) {
    const ev = evaluateSlos(this.stats, now);
    return {
      scope: "this process only, last hour; fleet availability needs the load balancer or a synthetic monitor",
      startedAt: new Date(this.stats.startedAt).toISOString(),
      windows: { m5: "5 min", m30: "30 min", h1: "60 min" },
      worst: ev.worst,
      objectives: ev.rows.map((r) => ({ ...r, burn: r.burn })),
      alerting: "PAGE = burn >= 14.4x over 60 min and 5 min; TICKET = >= 6x over 60 and 30 min (shared engine evaluateRetained). Transitions are written to the log as 'SloBurn'; routing to Slack/on-call is not wired.",
      honesty: "Targets are engineering proposals, not validated by a load or soak test. Latency is sampled (first 500 requests per route per minute). A process restart clears the history.",
    };
  }

  /** One log line per class when its severity changes (not every minute). */
  tick(now = Date.now()): { changed: string[] } {
    const changed: string[] = [];
    for (const r of evaluateSlos(this.stats, now).rows) {
      const prev = this.last.get(r.objective) ?? "NONE";
      if (prev === r.severity) continue;
      this.last.set(r.objective, r.severity);
      changed.push(`${r.objective}:${prev}->${r.severity}`);
      const line = `${r.objective} ${prev} -> ${r.severity}: ${r.reason} (burn m5=${r.burn.m5} m30=${r.burn.m30} h1=${r.burn.h1}, samples ${r.samples})`;
      if (r.severity === "PAGE") this.log.error(line); else if (r.severity === "TICKET") this.log.warn(line); else this.log.log(line);
    }
    return { changed };
  }

  onModuleInit() {
    if (!sloStatsEnabled()) return;
    this.timer = setInterval(() => this.tick(), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
