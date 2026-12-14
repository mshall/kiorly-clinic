/**
 * Hypercare window open/close, severity triage, and exit criteria. Pure.
 * Live incident-channel worker remains SCAFFOLD.
 */

export type HypercareSeverityCode = "SEV1" | "SEV2" | "SEV3" | "SEV4";

export type HypercareWindowStatus = "CLOSED" | "OPEN";

export type HypercareIssueCategory =
  | "DATA_INTEGRITY"
  | "CLINICAL_SAFETY"
  | "FINANCIAL"
  | "ACCESS_LOGIN"
  | "PERFORMANCE"
  | "TRAINING"
  | "OTHER";

export type HypercareWindowState = {
  status: HypercareWindowStatus;
  /** ISO timestamp when opened; null when never opened / closed cleared. */
  openedAt: string | null;
  /** Planned close (typically openedAt + 14–30 days). */
  plannedCloseAt: string | null;
  closedAt: string | null;
  projectId: string;
};

export type OpenHypercareInput = {
  projectId: string;
  /** ISO open time; required for a durable window. */
  openedAt: string;
  /** Window length in days (default 14, max 30 for standard hypercare). */
  durationDays?: number | null;
};

export type OpenHypercareResult =
  | { ok: true; window: HypercareWindowState }
  | { ok: false; reason: string };

export type HypercareTriageInput = {
  category: HypercareIssueCategory | string;
  /** Blocks clinical care or money integrity. */
  blocksCareOrMoney?: boolean | null;
  /** Affects many users / whole clinic. */
  widespread?: boolean | null;
  /** Workaround exists. */
  workaroundAvailable?: boolean | null;
};

export type HypercareTriageResult = {
  severity: HypercareSeverityCode;
  code: string;
  escalate: boolean;
};

export type HypercareExitInput = {
  window: HypercareWindowState;
  /** ISO "now" for deterministic fixtures. */
  now: string;
  openSev1Count?: number | null;
  openSev2Count?: number | null;
  criticalIntegrityClear?: boolean | null;
  day1ReviewDone?: boolean | null;
  day7ReviewDone?: boolean | null;
  providerExitSignOff?: boolean | null;
  /** Source must still exist until exit (do not destroy during hypercare). */
  sourceSystemRetained?: boolean | null;
};

export type HypercareExitResult = {
  canExit: boolean;
  blockers: string[];
};

const MS_PER_DAY = 86_400_000;

function addDays(iso: string, days: number): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) throw new Error("invalid_opened_at");
  return new Date(t + days * MS_PER_DAY).toISOString();
}

/**
 * Opens a hypercare window after GO_LIVE / POST_VERIFICATION handoff.
 * Fail closed on missing project id or invalid open time.
 */
export function openHypercareWindow(input: OpenHypercareInput): OpenHypercareResult {
  const projectId = (input.projectId || "").trim();
  if (!projectId) return { ok: false, reason: "project_id_required" };

  const openedAt = (input.openedAt || "").trim();
  if (!openedAt || !Number.isFinite(Date.parse(openedAt))) {
    return { ok: false, reason: "opened_at_required" };
  }

  let days = input.durationDays == null ? 14 : Math.trunc(Number(input.durationDays));
  if (!Number.isFinite(days) || days < 1) return { ok: false, reason: "invalid_duration_days" };
  if (days > 30) days = 30;

  try {
    const plannedCloseAt = addDays(openedAt, days);
    return {
      ok: true,
      window: {
        status: "OPEN",
        openedAt,
        plannedCloseAt,
        closedAt: null,
        projectId,
      },
    };
  } catch {
    return { ok: false, reason: "opened_at_required" };
  }
}

/**
 * Maps an issue to a severity triage code. Fail closed toward higher severity when signals are unclear.
 */
export function triageHypercareIssue(input: HypercareTriageInput): HypercareTriageResult {
  const category = String(input.category || "OTHER").toUpperCase();
  const blocks = input.blocksCareOrMoney === true;
  const widespread = input.widespread === true;
  const workaround = input.workaroundAvailable === true;

  if (blocks && (category === "CLINICAL_SAFETY" || category === "DATA_INTEGRITY" || category === "FINANCIAL")) {
    if (widespread || !workaround) {
      return { severity: "SEV1", code: `HC_SEV1_${category}`, escalate: true };
    }
    return { severity: "SEV2", code: `HC_SEV2_${category}`, escalate: true };
  }

  if (blocks || (widespread && !workaround)) {
    return { severity: "SEV2", code: `HC_SEV2_${category}`, escalate: true };
  }

  if (widespread || category === "ACCESS_LOGIN" || category === "PERFORMANCE") {
    return { severity: "SEV3", code: `HC_SEV3_${category}`, escalate: false };
  }

  return { severity: "SEV4", code: `HC_SEV4_${category}`, escalate: false };
}

/**
 * Exit criteria for closing hypercare and moving toward COMPLETED/CLOSED.
 * Fail closed: missing reviews, open SEV1/2, or destroyed source.
 */
export function evaluateHypercareExit(input: HypercareExitInput): HypercareExitResult {
  const blockers: string[] = [];

  if (!input.window || input.window.status !== "OPEN") {
    blockers.push("hypercare_not_open");
  }

  const sev1 = Math.max(0, Math.trunc(input.openSev1Count ?? -1));
  const sev2 = Math.max(0, Math.trunc(input.openSev2Count ?? -1));
  // Missing counts fail closed (treat as unknown → blocker).
  if (input.openSev1Count == null || !Number.isFinite(Number(input.openSev1Count))) {
    blockers.push("sev1_count_unknown");
  } else if (sev1 > 0) {
    blockers.push(`open_sev1:${sev1}`);
  }
  if (input.openSev2Count == null || !Number.isFinite(Number(input.openSev2Count))) {
    blockers.push("sev2_count_unknown");
  } else if (sev2 > 0) {
    blockers.push(`open_sev2:${sev2}`);
  }

  if (input.criticalIntegrityClear !== true) blockers.push("critical_integrity_not_clear");
  if (input.day1ReviewDone !== true) blockers.push("day1_review_required");
  if (input.day7ReviewDone !== true) blockers.push("day7_review_required");
  if (input.providerExitSignOff !== true) blockers.push("provider_exit_signoff_required");
  if (input.sourceSystemRetained !== true) blockers.push("source_must_be_retained_through_hypercare");

  if (input.window?.plannedCloseAt) {
    const now = Date.parse(input.now);
    const planned = Date.parse(input.window.plannedCloseAt);
    if (!Number.isFinite(now) || !Number.isFinite(planned)) {
      blockers.push("invalid_exit_timestamps");
    } else if (now < planned && input.providerExitSignOff !== true) {
      // Early exit only with provider sign-off (already gated); if sign-off true, allow.
    }
  }

  return { canExit: blockers.length === 0, blockers };
}

/**
 * Closes an open window when exit criteria pass. Returns CLOSED state or blockers.
 */
export function closeHypercareWindow(
  input: HypercareExitInput,
): { ok: true; window: HypercareWindowState } | { ok: false; blockers: string[] } {
  const exit = evaluateHypercareExit(input);
  if (!exit.canExit) return { ok: false, blockers: exit.blockers };

  return {
    ok: true,
    window: {
      ...input.window,
      status: "CLOSED",
      closedAt: input.now,
    },
  };
}
