/**
 * Pure aggregation of onboarding analytics. Every metric is defined in Docs/PATIENT_ONBOARDING_METRICS.md; keep the two in step.
 * Inputs are already-grouped counts (no patient data exists in them). A rate whose denominator is 0 is null ("no data"), never 0.
 */
export interface EventGroup {
  clinicId: string | null;
  channel: string;
  stage: "STARTED" | "COMPLETED" | "ABANDONED" | "FAILED";
  created: boolean;
  origin: string | null;
  matchOutcome: string | null;
  corrected: boolean | null;
  duplicateConfirmed: boolean | null;
  count: number;
}

export interface InviteTotals { sent: number; delivered: number; opened: number; completed: number; expired: number; failed: number; created: number }

export const rate = (num: number, den: number): number | null => (den > 0 ? Math.round((num / den) * 10_000) / 10_000 : null);

/** Nearest-rank percentile of an ascending array (p in 0..100). */
export function percentile(sortedAsc: number[], p: number): number | null {
  if (!sortedAsc.length) return null;
  const rank = Math.max(1, Math.ceil((p / 100) * sortedAsc.length));
  return sortedAsc[Math.min(sortedAsc.length, rank) - 1]!;
}

const sum = (groups: EventGroup[], pred: (g: EventGroup) => boolean) => groups.reduce((n, g) => (pred(g) ? n + g.count : n), 0);
const FLAGGED = new Set(["VERIFIED_EXISTING", "POSSIBLE_MATCH", "CONFLICT"]);
const EVALUATED = new Set(["VERIFIED_EXISTING", "POSSIBLE_MATCH", "CONFLICT", "NO_MATCH"]);

export function computeOnboardingAnalytics(input: { groups: EventGroup[]; durationsMs: number[]; invites: InviteTotals; clinicNames: Record<string, string> }) {
  const g = input.groups;
  const started = sum(g, (x) => x.stage === "STARTED");
  const completed = sum(g, (x) => x.stage === "COMPLETED");
  const createdPatients = sum(g, (x) => x.stage === "COMPLETED" && x.created);
  const reused = completed - createdPatients;
  const abandoned = sum(g, (x) => x.stage === "ABANDONED");
  const failed = sum(g, (x) => x.stage === "FAILED");

  const channels = [...new Set(g.map((x) => x.channel))].sort();
  const byChannel = channels.map((channel) => {
    const c = g.filter((x) => x.channel === channel);
    const st = sum(c, (x) => x.stage === "STARTED"), co = sum(c, (x) => x.stage === "COMPLETED");
    return {
      channel, started: st, completed: co, created: sum(c, (x) => x.stage === "COMPLETED" && x.created),
      abandoned: sum(c, (x) => x.stage === "ABANDONED"), failed: sum(c, (x) => x.stage === "FAILED"),
      completionRate: st > 0 ? rate(Math.min(co, st), st) : null,
    };
  });

  const clinicIds = [...new Set(g.map((x) => x.clinicId ?? ""))];
  const byBranch = clinicIds
    .map((id) => ({ clinicId: id || null, name: id ? input.clinicNames[id] ?? null : null, created: sum(g, (x) => (x.clinicId ?? "") === id && x.stage === "COMPLETED" && x.created), completed: sum(g, (x) => (x.clinicId ?? "") === id && x.stage === "COMPLETED") }))
    .sort((a, b) => b.created - a.created);

  const evaluated = sum(g, (x) => x.stage === "COMPLETED" && x.matchOutcome !== null && EVALUATED.has(x.matchOutcome));
  const flagged = sum(g, (x) => x.stage === "COMPLETED" && x.matchOutcome !== null && FLAGGED.has(x.matchOutcome));
  const confirmed = sum(g, (x) => x.stage === "COMPLETED" && x.matchOutcome !== null && FLAGGED.has(x.matchOutcome) && x.duplicateConfirmed === true);
  const corrEval = sum(g, (x) => x.stage === "COMPLETED" && x.corrected !== null);
  const corrected = sum(g, (x) => x.stage === "COMPLETED" && x.corrected === true);

  const qr = byChannel.find((c) => c.channel === "QR");
  const durs = [...input.durationsMs].sort((a, b) => a - b);
  const importCreated = sum(g, (x) => x.channel === "IMPORT" && x.stage === "COMPLETED" && x.created);
  const importSkipped = sum(g, (x) => x.channel === "IMPORT" && x.stage === "COMPLETED" && !x.created);
  const importFailed = sum(g, (x) => x.channel === "IMPORT" && x.stage === "FAILED");

  const originOf = (o: string) => sum(g, (x) => x.stage === "COMPLETED" && x.created && x.origin === o);
  const originKnown = originOf("KIORLY") + originOf("STANDALONE");

  return {
    totals: { started, completed, createdPatients, reusedExisting: reused, abandoned, failed },
    registrations: createdPatients,
    byChannel,
    byBranch,
    completionRate: started > 0 ? rate(Math.min(completed, started), started) : null,
    abandonmentRate: started > 0 ? rate(Math.min(abandoned, started), started) : null,
    duration: { count: durs.length, avgMs: durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null, p50Ms: percentile(durs, 50), p95Ms: percentile(durs, 95) },
    duplicateDetection: { evaluated, flagged, rate: rate(flagged, evaluated), confirmed, confirmedRate: rate(confirmed, flagged) },
    correction: { evaluated: corrEval, corrected, rate: rate(corrected, corrEval) },
    qr: { started: qr?.started ?? 0, completed: qr?.completed ?? 0, completionRate: qr?.completionRate ?? null },
    whatsapp: {
      invitesCreated: input.invites.created, sent: input.invites.sent, delivered: input.invites.delivered, opened: input.invites.opened, completed: input.invites.completed,
      expired: input.invites.expired, failed: input.invites.failed,
      conversionRate: rate(input.invites.completed, input.invites.created),
    },
    origin: { kiorly: originOf("KIORLY"), standalone: originOf("STANDALONE"), unknown: createdPatients - originKnown },
    import: { created: importCreated, skippedDuplicates: importSkipped, failed: importFailed, successRate: rate(importCreated + importSkipped, importCreated + importSkipped + importFailed) },
  };
}
export type OnboardingAnalytics = ReturnType<typeof computeOnboardingAnalytics>;
