/**
 * Stage 1 of the marketplace/provider separation: timeout + circuit breaker for NON-ESSENTIAL calls from Kiorly Clinic to the marketplace API.
 * A non-essential call is one the clinic can lose without stopping care or billing at the clinic (evidence reads, statement views, lead and funnel
 * markers, connection status polls, best-effort revokes). Essential calls (connection intake, Passport redeem/poll, family-grant verification, lab
 * orders, the outbox webhook, the flag snapshot poll) keep their own timeouts and failure handling and are NOT routed through here.
 *
 * Behaviour: closed -> open after `threshold` consecutive failures (network error, timeout, or HTTP 5xx; a 4xx answer is the marketplace working and
 * counts as success) -> while open every call fails fast with {@link MarketplaceCircuitOpenError} (callers already treat a thrown fetch as
 * "unreachable") -> after `cooldownMs` one probe is let through (half-open); success closes, failure re-opens. Per port, in process memory.
 * Logs carry the port name and counts only: no URL, no body, no identifiers.
 */
import { Logger } from "@nestjs/common";

export type MarketplacePort = "EVIDENCE" | "STATEMENT" | "FRONT_DOOR" | "CONNECT_STATUS" | "ACQUISITION_REVOKE";

export class MarketplaceCircuitOpenError extends Error {
  readonly code = "MARKETPLACE_CIRCUIT_OPEN";
  constructor(readonly port: MarketplacePort) {
    super(`marketplace port ${port} circuit open`);
    this.name = "MarketplaceCircuitOpenError";
  }
}

type PortState = { failures: number; openedAt: number | null; probing: boolean; opened: number; shortCircuited: number };
const ports = new Map<MarketplacePort, PortState>();
const log = new Logger("MarketplaceCircuit");

function state(port: MarketplacePort): PortState {
  let s = ports.get(port);
  if (!s) {
    s = { failures: 0, openedAt: null, probing: false, opened: 0, shortCircuited: 0 };
    ports.set(port, s);
  }
  return s;
}

function num(name: string, dflt: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : dflt;
}
const threshold = () => num("KIORLY_MARKETPLACE_BREAKER_THRESHOLD", 5);
const cooldownMs = () => num("KIORLY_MARKETPLACE_BREAKER_COOLDOWN_MS", 30_000);

export function marketplaceCircuitStats(): Record<string, { open: boolean; failures: number; timesOpened: number; shortCircuited: number }> {
  const out: Record<string, { open: boolean; failures: number; timesOpened: number; shortCircuited: number }> = {};
  for (const [p, s] of ports) out[p] = { open: s.openedAt != null, failures: s.failures, timesOpened: s.opened, shortCircuited: s.shortCircuited };
  return out;
}

export function resetMarketplaceCircuitsForTests(): void {
  ports.clear();
}

/** fetch with a default timeout and the per-port breaker. Throws {@link MarketplaceCircuitOpenError} when open. */
export async function breakerFetch(
  port: MarketplacePort,
  input: string | URL,
  init: RequestInit & { timeoutMs?: number } = {},
  deps: { fetchImpl?: typeof fetch; now?: () => number } = {},
): Promise<Response> {
  const now = deps.now ?? Date.now;
  const s = state(port);
  if (s.openedAt != null) {
    if (now() - s.openedAt < cooldownMs() || s.probing) {
      s.shortCircuited++;
      throw new MarketplaceCircuitOpenError(port);
    }
    s.probing = true; // half-open: exactly one probe
  }
  const { timeoutMs, ...rest } = init;
  try {
    const res = await (deps.fetchImpl ?? fetch)(input, { ...rest, signal: rest.signal ?? AbortSignal.timeout(timeoutMs ?? 5000) });
    if (res.status >= 500) throw Object.assign(new Error(`HTTP ${res.status}`), { breakerOnly: true, res });
    onSuccess(port, s);
    return res;
  } catch (e) {
    onFailure(port, s, now());
    if ((e as { breakerOnly?: boolean }).breakerOnly) return (e as unknown as { res: Response }).res; // a 5xx still reaches the caller's own handling
    throw e;
  }
}

function onSuccess(port: MarketplacePort, s: PortState): void {
  if (s.openedAt != null) log.log(`port ${port} closed after probe`);
  s.failures = 0;
  s.openedAt = null;
  s.probing = false;
}

function onFailure(port: MarketplacePort, s: PortState, at: number): void {
  s.failures++;
  s.probing = false;
  if (s.openedAt != null || s.failures >= threshold()) {
    if (s.openedAt == null) {
      s.opened++;
      log.warn(`port ${port} circuit opened after ${s.failures} consecutive failures`);
    }
    s.openedAt = at;
  }
}
