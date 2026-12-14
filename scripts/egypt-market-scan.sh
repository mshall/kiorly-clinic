#!/usr/bin/env bash
# Egypt §08A market refresh — fetch seed competitor URLs, compute −20% undercut floors.
# Does NOT contact vendors via forms. Does NOT publish PlanPrice (Ops maker-checker).
#
#   bash scripts/egypt-market-scan.sh
#   bash scripts/egypt-market-scan.sh --json
#
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${EGYPT_SCAN_OUT:-$ROOT/_docs/enterprise-launch-v2}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
REPORT_MD="$OUT_DIR/08A_EGYPT_PRICING.md"
REPORT_JSON="$OUT_DIR/08A_MARKET_SCAN.json"

echo "Egypt market scan @ $STAMP → $OUT_DIR"

# Probe seed URLs (HTTP status + excerpt length only; no form posts).
probe() {
  local url="$1"
  local code
  code=$(curl -sS -o /tmp/eg-scan-body -w "%{http_code}" --max-time 20 -L -A "KiorlyMarketScan/1.0" "$url" 2>/dev/null || echo "000")
  local bytes
  bytes=$(wc -c </tmp/eg-scan-body 2>/dev/null || echo 0)
  printf '%s\t%s\t%s\n' "$code" "$bytes" "$url"
}

{
  echo "url_status_bytes"
  probe "https://zahw.app/pricing"
  probe "https://kashfwroshetta.com/pricing"
  probe "https://doseshq.com/pricing"
  probe "https://dopa.care/clinic-laboratory"
  probe "https://dopa.care/clinic-homecare"
  probe "https://store.starsoftapp.com/systems/radiology-center"
  probe "https://zad-book.com/clinic/booking/"
  probe "https://zad-book.com/clinic/dental/"
  probe "https://tabbaba.com/pricing/"
  probe "https://pharmaflow.online/pricing"
  probe "https://www.pharmaedg.com/ar/pricing"
} >"$OUT_DIR/08A_URL_PROBES.tsv"

# Undercut matrix from typed seed (reproducible; refresh amounts in egypt-undercut.core.ts after manual verify).
cd "$ROOT/apps/api"
MATRIX_JSON="$(node --import tsx -e '
import { buildSectorUndercutMatrix, EG_MARKET_SCAN_SEED_2026_12_14 } from "./src/commercial/egypt-undercut.core.ts";
const matrix = buildSectorUndercutMatrix();
console.log(JSON.stringify({ scannedAt: process.env.STAMP, seed: EG_MARKET_SCAN_SEED_2026_12_14, matrix, cohortKey: "TEST_EG_UNDERCUT_20" }, null, 2));
' )"
STAMP="$STAMP" node --import tsx -e '
import { buildSectorUndercutMatrix, EG_MARKET_SCAN_SEED_2026_12_14 } from "./src/commercial/egypt-undercut.core.ts";
import fs from "node:fs";
const stamp = process.env.STAMP || new Date().toISOString();
const matrix = buildSectorUndercutMatrix();
const out = {
  scannedAt: stamp,
  rule: "floor(reference_minor * 80 / 100); free/trial excluded; TEST cohort TEST_EG_UNDERCUT_20 for new business only",
  cohortKey: "TEST_EG_UNDERCUT_20",
  seed: EG_MARKET_SCAN_SEED_2026_12_14,
  matrix,
  publishStatus: "NOT_PUBLISHED — requires Kiorly Ops propose/approve; grandfathered Subscription.planPriceId untouched",
};
fs.writeFileSync(process.argv[1], JSON.stringify(out, null, 2) + "\n");
' "$REPORT_JSON"

python3 - "$REPORT_MD" "$REPORT_JSON" "$OUT_DIR/08A_URL_PROBES.tsv" <<'PY'
import json, sys, datetime
md, js, tsv = sys.argv[1:4]
data = json.load(open(js))
lines = [
  "# 08A Egypt pricing — market scan & undercut matrix",
  "",
  f"**Scanned at (UTC):** {data['scannedAt']}",
  f"**Cohort key (TEST new business only):** `{data['cohortKey']}`",
  f"**Rule:** {data['rule']}",
  f"**Publish:** {data['publishStatus']}",
  "",
  "## Sector undercut floors",
  "",
  "| Sector | Lowest vendor | Tier | Ref EGP | Target (−20%) | Prior Kiorly list | Note |",
  "|--------|---------------|------|--------:|--------------:|------------------:|------|",
]
for r in data["matrix"]:
  ref = f"{r['referenceMinor']/100:.2f}" if r['referenceMinor'] is not None else "—"
  tgt = r['targetMajorEgp'] or "—"
  prior = f"{r['kiorlyPriorListMinor']/100:.2f}" if r['kiorlyPriorListMinor'] is not None else "—"
  lines.append(
    f"| {r['sector']} | {r['lowestVendor'] or '—'} | {r['lowestTier'] or '—'} | {ref} | **{tgt}** | {prior} | {r['gapNote']} |"
  )
lines += [
  "",
  "## Acquisition campaign scenarios (configurable; not stacked with undercut by default)",
  "",
  "| Base monthly | −25% monthly | Annual on 12× base then −40% |",
  "|-------------:|-------------:|-----------------------------:|",
  "| 699.00 | 524.25 | 5,032.80 |",
  "",
  "Enable campaign engine by default; activating a commitment requires a configured campaign.",
  "",
  "## URL probes (this run)",
  "",
  "```",
]
lines.append(open(tsv).read().rstrip())
lines += ["```", "", "## Refresh command", "", "```bash", "bash scripts/egypt-market-scan.sh", "```", ""]
open(md, "w").write("\n".join(lines))
print(f"wrote {md}")
print(f"wrote {js}")
PY

echo "Done. Review $REPORT_MD before Ops publish."
[[ "${1:-}" == "--json" ]] && cat "$REPORT_JSON"
