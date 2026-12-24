// G13 release/rollback matrix A-H: the executable TEST rehearsal plan as DATA (W263). Built from case-matrix.json (the single source of cases, steps, expected keys and blockers) plus
// the per-case hooks below. Nothing here deploys: rr-window.mjs executes it only inside a coordinator-granted TEST window (see rr-window.mjs). Evidence label: BUILT, FIXTURE_TESTED (rr-window.test.mjs).
// Public repository: no hosts, account ids, IPs or secrets; every environment-specific value is an environment variable the window owner supplies (ENV_VARS).
import { loadMatrix } from './rr-lib.mjs';

export const ENV_VARS = {
  RR_WINDOW_ID: 'window id from the coordinator grant (letters, digits, dash); names the evidence directory and the lock marker',
  RR_WINDOW_APPROVAL: 'path of the coordinator window grant (mailbox file) naming this window id',
  RR_OUT: 'evidence root directory (outside the repository); one sub-directory per case',
  RR_ACK_TEST_ONLY: 'must be yes',
  FI_ENV_LABEL: 'must be TEST (reused by scripts/failure-isolation/ssm-exec.sh and fi-window.sh)',
  FI_INSTANCE_ID: 'TEST host instance id (never committed)',
  FI_LOCK_FILE: 'lock marker written by fi-window.sh open --kind deploy-slot',
  AWS_REGION: 'region of the TEST environment',
  DEPLOY_BUCKET: 'TEST deploy bucket (read-only use here: lock listing)',
  BUILD_ID_URL: 'public TEST build-id.json URL',
  EXPECT_BUILD: 'build id prefix the coordinator announced for the window',
  MKT_READY_URL: 'Marketplace readiness URL (https, a .test. host)',
  PROV_READY_URL: 'Provider readiness URL (https, a .test. host)',
  MKT_REF_OLD: 'Marketplace git ref of the OLD release (already pushed)',
  MKT_REF_NEW: 'Marketplace git ref of the NEW release (already pushed)',
  MKT_TAG_OLD: 'Marketplace image tag in release.env for OLD (PLATFORM_TAG)',
  MKT_TAG_NEW: 'Marketplace image tag in release.env for NEW',
  PROV_TAG_OLD: 'Provider tag in release.env for OLD (PLATFORM_PROVIDER_TAG, <8 hex>-provider-svc)',
  PROV_TAG_NEW: 'Provider tag in release.env for NEW (built from provider main HEAD at the window start)',
  PROV_IMAGE_TAG_OLD: 'same value as PROV_TAG_OLD, the image_tag workflow input (<8 hex>-provider-svc)',
  MIGRATE_IMAGE: 'Provider migrate image holding scripts/release-ledger.mjs (<registry>/kx-test/platform:<8 hex>-provider-migrate), built by step W.4',
  PROVIDER_CHECKOUT: 'checkout of kiorly-provider-services at the merged B6 SHA (local compare tool)',
  MARKETPLACE_CHECKOUT: 'git dir of kiorly-marketplace (k-migration-check)',
  MKT_SHA_OLD: 'Marketplace commit of OLD (migration range)',
  MKT_SHA_NEW: 'Marketplace commit of NEW',
  PROV_SHA_OLD: 'Provider commit of OLD (migration range)',
  PROV_SHA_NEW: 'Provider commit of NEW',
  WORKSPACE_CHECKOUT: 'checkout of kiorly-workspace at the pinned main (rr-dryrun, hold workflow reference)',
  MKT_TAG_E_NEW: 'case E: Marketplace tag in release.env for the shared-package upgrade ref',
  MKT_REF_E_NEW: 'case E: a pushed Marketplace ref whose only change is an upgrade of a shared package pin',
  BUSINESS_RELEASE_CMD: 'case F: operator wrapper releasing ONE Business product NEW through its own Deploy to kx-test workflow (evaluated with BIZ_TAG in the environment)',
  BUSINESS_ROLLBACK_CMD: 'case F: operator wrapper re-releasing the previous Business tag',
  BIZ_TAG_OLD: 'case F: Business tag in release.env before (PHARMACY_API_TAG)',
  BIZ_TAG_NEW: 'case F: Business tag after',
  MKT_HOSTS: 'case F: space-separated Marketplace hosts that must refuse while held (BO_MARKETPLACE_HOSTS)',
  FAIL_REF: 'case H: DRILL branch ref of a Marketplace image whose readiness never turns 200',
  PG_CONTAINER: 'case H: name of the TEST Postgres container (docker exec, synthetic DRILL schema only)',
  PG_USER: 'case H: Postgres role used for the DRILL fixture', PG_DB: 'case H: database name of the DRILL fixture',
  RR_LOCAL_SHADOW_URL: 'case G local step: admin URL of a private throwaway Postgres 18 for prisma migrate diff',
};
// Names a command may use that the executor itself provides.
export const INTERNAL_VARS = ['RR_CASE_DIR', 'RR_CASE', 'HOME', 'PATH'];

export const PREAMBLE = [
  'set -euo pipefail',
  'HOSTX="bash scripts/failure-isolation/ssm-exec.sh"',
  'WIN=scripts/release-rollback/window',
  // already at the target tag? (idempotence: a re-run never re-dispatches a release that already happened)
  'at_target() { grep -qx "E $1=$2" "$3"; }',
  // run the release-ledger tool on the TEST host from the Provider migrate image
  'ledger() { (printf "MIGRATE_IMAGE=\'%s\'\\nLEDGER_ARGS=\'%s\'\\n" "$MIGRATE_IMAGE" "$1"; cat "$WIN/ledger.sh") | $HOSTX; }',
].join('\n');

const PRODUCTS = {
  marketplace: { label: 'Marketplace', key: 'PLATFORM_TAG', repo: 'kiorly-marketplace', service: 'marketplace', pin: 'platform', containers: ['platform-api', 'platform-jobs'], opposite: ['platform-provider'], probe: 'marketplace', oppProbe: 'provider', tag: { OLD: 'MKT_TAG_OLD', NEW: 'MKT_TAG_NEW' }, dispatch: { NEW: '-f ref="$MKT_REF_NEW"', OLD: '-f ref="$MKT_REF_OLD"' } },
  provider: { label: 'Provider', key: 'PLATFORM_PROVIDER_TAG', repo: 'kiorly-provider-services', service: 'provider', pin: 'platform-provider', containers: ['platform-provider'], opposite: ['platform-api', 'platform-jobs'], probe: 'provider', oppProbe: 'marketplace', tag: { OLD: 'PROV_TAG_OLD', NEW: 'PROV_TAG_NEW' }, dispatch: { NEW: '-f release=true', OLD: '-f release=true -f image_tag="$PROV_IMAGE_TAG_OLD"' } },
  business: { label: 'Business product (pharmacy-api)', key: 'PHARMACY_API_TAG', service: 'pharmacy', pin: 'pharmacy-api', containers: ['pharmacy-api'], opposite: ['lab-api'], tag: { OLD: 'BIZ_TAG_OLD', NEW: 'BIZ_TAG_NEW' } },
};
const tagsOf = (p, to) => `$${PRODUCTS[p].tag[to]}`;

const step = (id, title, run, o = {}) => ({ id, title, scope: 'test', kind: 'cmd', mutating: false, run, ...o });
const manual = (id, title, instruction, o = {}) => ({ id, title, scope: 'test', kind: 'manual', mutating: false, instruction, ...o });
const local = (id, title, run, o = {}) => ({ id, title, scope: 'local', kind: 'cmd', mutating: false, run, ...o });

const hostCap = (label) => `$HOSTX < "$WIN/host-state.sh"`;
const ledgerSnap = () => 'ledger "snapshot --compact" | tail -n 1';

/** Steps of one matrix case or extra, generated from its `steps` array so the plan can never drift from the dry-run harness. */
function releaseSteps(c, prefix) {
  const out = []; let prev = 't0'; const labels = ['t0'];
  out.push(step(`${prefix}.t0-host`, 'T0: host state (containers id and StartedAt, release.env tag keys), read-only', hostCap('t0'), { evidence: 't0-host.txt', requires: ['FI_INSTANCE_ID', 'FI_ENV_LABEL'] }));
  out.push(step(`${prefix}.t0-ledger`, 'T0: migration ledger and image pins snapshot (compact)', ledgerSnap(), { evidence: 't0-ledger.json', requires: ['MIGRATE_IMAGE', 'FI_INSTANCE_ID', 'FI_ENV_LABEL'] }));
  const probed = c.steps.some((s) => PRODUCTS[s.product].probe);
  if (probed) out.push(step(`${prefix}.probe-start`, 'start readiness probes of Marketplace and Provider (15 s)', 'node "$WIN/probe.mjs" start --dir "$RR_CASE_DIR" --every 15 --url marketplace="$MKT_READY_URL" --url provider="$PROV_READY_URL"', { evidence: 'probe-start.txt', requires: ['MKT_READY_URL', 'PROV_READY_URL'], rollbackOnFail: false }));
  c.steps.forEach((s, i) => {
    const P = PRODUCTS[s.product]; const n = i + 1; const label = `s${n}`; const tag = prefix === 'E' && s.product === 'marketplace' && s.to === 'NEW' ? '$MKT_TAG_E_NEW' : tagsOf(s.product, s.to);
    if (s.product === 'business') {
      out.push(step(`${prefix}.${label}-dispatch`, `${s.to === 'NEW' ? 'release' : 're-release previous'} ${P.label} (operator wrapper over the existing release path)`, `if at_target ${P.key} "${tag}" "$RR_CASE_DIR/${prev}-host.txt"; then echo ALREADY_AT_TARGET; else BIZ_TAG="${tag}" bash -c "$${s.to === 'NEW' ? 'BUSINESS_RELEASE_CMD' : 'BUSINESS_ROLLBACK_CMD'}"; fi`, { mutating: true, evidence: `${label}-dispatch.txt`, requires: [s.to === 'NEW' ? 'BUSINESS_RELEASE_CMD' : 'BUSINESS_ROLLBACK_CMD', s.to === 'NEW' ? 'BIZ_TAG_NEW' : 'BIZ_TAG_OLD'] }));
    } else {
 const dispatch = prefix === 'E' && s.product === 'marketplace' && s.to === 'NEW' ? '-f ref="$MKT_REF_E_NEW"' : P.dispatch[s.to];
      out.push(step(`${prefix}.${label}-dispatch`, `${s.to === 'NEW' ? 'release NEW' : 're-release the previous pinned tag (OLD)'} of ${P.label} (R1: never deploy.sh --rollback)`, `if at_target ${P.key} "${tag}" "$RR_CASE_DIR/${prev}-host.txt"; then echo ALREADY_AT_TARGET; else gh workflow run "Deploy to kx-test" --repo mshall/${P.repo} --ref main ${dispatch}; fi`, { mutating: true, evidence: `${label}-dispatch.txt` }));
    }
    out.push(manual(`${prefix}.${label}-confirm`, `confirm the ${P.label} run finished successfully and record its URL`, `Find the dispatched run with ONE call: gh run list --repo mshall/${P.repo} --workflow "Deploy to kx-test" --limit 3 --json databaseId,conclusion,url ; wait for conclusion success (no polling loop; one check every 5 minutes at most), then record the run URL: rr-window.mjs --done ${prefix}.${label}-confirm --note "<run URL>". A failed run is recorded as --fail with the URL and triggers the case rollback.`, { autoDoneIf: { step: `${prefix}.${label}-dispatch`, contains: 'ALREADY_AT_TARGET' }, evidence: `${label}-run.txt`, needsRunUrl: true }));
    out.push(step(`${prefix}.${label}-host`, `host state after step ${n}`, hostCap(label), { evidence: `${label}-host.txt`, requires: ['FI_INSTANCE_ID', 'FI_ENV_LABEL'] }));
    out.push(step(`${prefix}.${label}-pin`, `append the ${P.label} image pin to the release ledger (B6)`, `ledger "record-image --service ${P.service} --name ${P.pin} --tag ${tag} --release-id $(sed -n 's/^R //p' "$RR_CASE_DIR/${label}-host.txt") --by $RR_WINDOW_ID --apply"`, { mutating: true, evidence: `${label}-pin.txt`, requires: ['MIGRATE_IMAGE', tag.slice(1)] }));
    prev = label; labels.push(label);
  });
  const last = prev;
  if (probed) out.push(step(`${prefix}.probe-stop`, 'stop the probes and summarise', 'node "$WIN/probe.mjs" stop --dir "$RR_CASE_DIR"', { evidence: 'probe-summary.txt' }));
  out.push(step(`${prefix}.tend-ledger`, 'T-end: migration ledger and image pins snapshot (compact)', ledgerSnap(), { evidence: 'tend-ledger.json', requires: ['MIGRATE_IMAGE', 'FI_INSTANCE_ID', 'FI_ENV_LABEL'] }));
  // verification, local (no TEST contact), one check per step plus the end-to-end one
  const changed = (c.expectChangedKeys ?? []);
  c.steps.forEach((s, i) => {
    const P = PRODUCTS[s.product]; const before = i === 0 ? 't0' : `s${i}`; const after = `s${i + 1}`;
    const probeArgs = P.oppProbe ? `--probe-summary "$RR_CASE_DIR/probe-summary.json" --probe-service ${P.oppProbe}` : '';
    out.push(local(`${prefix}.verify-s${i + 1}`, `verify step ${i + 1}: only ${P.key} moved, ${P.oppositeLabel ?? 'the opposite service'} untouched`, `node "$WIN/verify.mjs" --before "$RR_CASE_DIR/${before}-host.txt" --after "$RR_CASE_DIR/${after}-host.txt" --changed-keys ${P.key} --untouched ${P.opposite.join(',')} ${probeArgs} --out "$RR_CASE_DIR/verify-s${i + 1}.json"`, { evidence: `verify-s${i + 1}.txt`, verifies: ['artifactIdentity', 'oppositeServiceUnchanged', 'noDeploymentCoupling'] }));
  });
  out.push(local(`${prefix}.verify-end`, changed.length ? `verify end state: exactly ${changed.join(', ')} differs from T0` : 'verify end state: release.env tag keys equal the T0 baseline (rollback by re-release)', `node "$WIN/verify.mjs" --before "$RR_CASE_DIR/t0-host.txt" --after "$RR_CASE_DIR/${last}-host.txt" ${changed.length ? `--changed-keys ${changed.join(',')}` : '--equal-baseline'} --out "$RR_CASE_DIR/verify-end.json"`, { evidence: 'verify-end.txt', verifies: ['artifactIdentity', 'dataIntegrity'] }));
  const svc = [...new Set(c.steps.map((s) => PRODUCTS[s.product].service))];
  const touched = svc.filter((s) => ['marketplace', 'provider'].includes(s));
  const untouched = ['marketplace', 'provider'].filter((s) => !touched.includes(s));
  out.push(local(`${prefix}.ledger-compare`, 'B6 ledger compare: no migration row lost, no pin rewritten, untouched service has no new row', `node "$PROVIDER_CHECKOUT/scripts/release-ledger.mjs" compare --before "$RR_CASE_DIR/t0-ledger.json" --after "$RR_CASE_DIR/tend-ledger.json"${untouched.length ? ` --expect-unchanged ${untouched.join(',')}` : ''}${touched.length ? ` --expect-changed ${touched.join(',')}` : ''}`, { evidence: 'ledger-compare.txt', requires: ['PROVIDER_CHECKOUT'], verifies: ['dataIntegrity'] }));
  return out;
}

const migrationCheck = (id) => local(`${id}.k-migration-check`, 'migration ranges are additive only (both repositories)', 'node scripts/failure-isolation/k-migration-check.mjs "$MARKETPLACE_CHECKOUT" "$MKT_SHA_OLD" "$MKT_SHA_NEW" && node scripts/failure-isolation/k-migration-check.mjs "$PROVIDER_CHECKOUT" "$PROV_SHA_OLD" "$PROV_SHA_NEW"', { evidence: 'k-migration-check.txt', requires: ['MARKETPLACE_CHECKOUT', 'PROVIDER_CHECKOUT', 'MKT_SHA_OLD', 'MKT_SHA_NEW', 'PROV_SHA_OLD', 'PROV_SHA_NEW'], verifies: ['dataIntegrity', 'supportedCompatibility'] });

/** Per-case hooks: extra steps, preconditions, rollback, local emulation status. */
const HOOKS = {
  A: { pre: ['Marketplace NEW and OLD refs/tags pushed and present in the registry (W.3)'], local: { status: 'PARTIAL', via: 'rr-dryrun.mjs (tag isolation, FIXTURE_TESTED); release-ledger.test.mjs compare logic (PG18)', onlyOnTest: 'container ids and StartedAt of the Provider, probes during the release, the real release run, Provider 5xx while Marketplace restarts' } },
  B: { pre: ['Provider NEW is main HEAD at the window start; OLD provider tag present in the registry', 'B7 fix (workspace #561) present in the applied compose file (W.5 reads it)'], local: { status: 'PARTIAL', via: 'rr-dryrun.mjs compose check (B7), tag isolation', onlyOnTest: 'Provider release not waiting on Marketplace health, patient journeys during the release' } },
  C: { pre: ['Case A has run (or C performs NEW then OLD itself; a step already at target is skipped)'], local: { status: 'PARTIAL', via: 'rr-dryrun.mjs rollback by re-release restores the baseline byte for byte; ledger never-shrinks logic (PG18)', onlyOnTest: 'ready 200 on the previous image, the real re-release run' } },
  D: { pre: ['R-G1 fix (provider-services #110) on provider main; OLD tag is a pinned <8 hex>-provider-svc image that exists (no rebuild)'], local: { status: 'PARTIAL', via: 'resolve-provider-tag.sh unit tests; rr-dryrun.mjs', onlyOnTest: 'image_tag re-release run, Marketplace untouched during it' } },
  E: { pre: ['MKT_REF_E_NEW exists: a pushed Marketplace ref whose only change is a shared-package pin upgrade (otherwise E is recorded BLOCKED, never skipped)', 'k-mixed-versions.sh dry-run passes'], extra: (id) => [manual(`${id}.shared-versions`, 'record the resolved shared-package versions of BOTH images (contracts, backend components, UI components)', 'From the two release images read the installed @kiorly package versions (docker run --rm --entrypoint cat <image> /app/package.json or the image labels) and record them with --note. The upgraded consumer changed, the other stays on its supported previous pins.', { evidence: 'shared-versions.txt' })], local: { status: 'TEST_ONLY', via: 'k-mixed-versions.sh dry-run is local', onlyOnTest: 'everything: needs two real images and signed port calls between them' } },
  F: { pre: ['S0-STOP merged (workspace #562), SMOKE-S0 (#563), S0-JOURNEY (Clinic #544) present', 'a Marketplace hold is opened by the case itself and ALWAYS released by its rollback block', 'BO_* inputs for aws-test-journey.sh supplied by the operator'], local: { status: 'TEST_ONLY', via: 'aws-test-journey.sh dry-run and the S0 smoke unit tests are local', onlyOnTest: 'Marketplace stopped, Business release, tripwire count' } },
  G: { pre: ['B6 ledger tool merged (provider-services PR) and the migrate image built (W.4)', 'R3 migrate step available (provider-services #113)', 'both migration ranges additive (k-migration-check)', 'the TEST Provider still shares the platform database (AH-C2 open): the Provider step then reports SKIPPED_SHARED_LEDGER and the ledger rows come from the Marketplace single ledger, recorded as such'], extra: (id) => [migrationCheck(id), local(`${id}.fresh-db-diff`, 'IND-17: fresh database + migrations equals the schema (prisma migrate diff exit 0), Provider', 'cd "$PROVIDER_CHECKOUT/apps/api" && npx --no-install prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --shadow-database-url "$RR_LOCAL_SHADOW_URL" --exit-code', { evidence: 'fresh-db-diff.txt', requires: ['PROVIDER_CHECKOUT', 'RR_LOCAL_SHADOW_URL'], verifies: ['dataIntegrity'] })], local: { status: 'PARTIAL', via: 'release-ledger.test.mjs EMULATION case G+H (PG18): additive release, older image on the migrated schema, ledger identical; migration additivity (k-migration-check); migrate diff on a private PG18', onlyOnTest: 'older Marketplace image boot-migrate on the real ledger (R3), runtime tolerance of the older images, real digests' } },
  H: { pre: ['FAIL_REF is a DRILL branch whose image never reports ready (built from a DRILL branch, never main)', 'DRILL fixture schema rr_drill is created only for the window and dropped at the end (synthetic rows only)'], extra: (id) => [step(`${id}.drill-before`, 'DRILL fixture count and checksum BEFORE the failure', 'echo "docker exec \\"$PG_CONTAINER\\" psql -U \\"$PG_USER\\" -d \\"$PG_DB\\" -At -c \\"create schema if not exists rr_drill; create table if not exists rr_drill.fixture(id int primary key, v text); insert into rr_drill.fixture select g, md5(g::text) from generate_series(1,100) g on conflict do nothing; select count(*), md5(string_agg(id||v, \',\' order by id)) from rr_drill.fixture\\"" | $HOSTX', { mutating: true, evidence: 'drill-before.txt', requires: ['PG_CONTAINER', 'PG_USER', 'PG_DB', 'FI_INSTANCE_ID', 'FI_ENV_LABEL'] }), step(`${id}.failure-inject`, 'dispatch the failing release (readiness never 200); expected: the release job FAILS and is not promoted healthy', 'gh workflow run "Deploy to kx-test" --repo mshall/kiorly-marketplace --ref main -f ref="$FAIL_REF"', { mutating: true, evidence: 'failure-dispatch.txt', requires: ['FAIL_REF'] }), manual(`${id}.failure-confirm`, 'confirm the failing run FAILED (never healthy) and record its URL and the failure detection time', 'One check: gh run list --repo mshall/kiorly-marketplace --workflow "Deploy to kx-test" --limit 3 --json databaseId,conclusion,url. Record the failed run URL and the UTC time of detection with --note. If the run is green the case FAILS (the injection did not fail).', { evidence: 'failure-run.txt', needsRunUrl: true }), step(`${id}.recover`, 'recover by re-releasing the previous pinned Marketplace tag (a re-release, not a repair)', 'gh workflow run "Deploy to kx-test" --repo mshall/kiorly-marketplace --ref main -f ref="$MKT_REF_OLD"', { mutating: true, evidence: 'recover-dispatch.txt', requires: ['MKT_REF_OLD'] }), manual(`${id}.recover-confirm`, 'confirm the recovery run succeeded; record URL and recovery seconds (trigger to ready 200 plus smoke)', 'Record the run URL and the measured seconds with --note "<url> seconds=<n>".', { evidence: 'recover-run.txt', needsRunUrl: true }), step(`${id}.drill-after`, 'DRILL fixture count and checksum AFTER recovery (must equal BEFORE)', 'echo "docker exec \\"$PG_CONTAINER\\" psql -U \\"$PG_USER\\" -d \\"$PG_DB\\" -At -c \\"select count(*), md5(string_agg(id||v, \',\' order by id)) from rr_drill.fixture\\"" | $HOSTX', { evidence: 'drill-after.txt', requires: ['PG_CONTAINER', 'PG_USER', 'PG_DB', 'FI_INSTANCE_ID', 'FI_ENV_LABEL'] }), local(`${id}.drill-equal`, 'DRILL checksums equal', 'cmp -s "$RR_CASE_DIR/drill-before.txt" "$RR_CASE_DIR/drill-after.txt"', { evidence: 'drill-equal.txt', verifies: ['dataIntegrity'] })], cleanup: (id) => [step(`${id}.drill-drop`, 'drop the synthetic DRILL schema (window cleanup)', 'echo "docker exec \\"$PG_CONTAINER\\" psql -U \\"$PG_USER\\" -d \\"$PG_DB\\" -c \\"drop schema if exists rr_drill cascade\\"" | $HOSTX', { mutating: true, evidence: 'drill-drop.txt', requires: ['PG_CONTAINER', 'PG_USER', 'PG_DB', 'FI_INSTANCE_ID', 'FI_ENV_LABEL'] })], local: { status: 'PARTIAL', via: 'release-ledger.test.mjs EMULATION case G+H (PG18): destructive migration refused, ledger unchanged, recovery pin appended; rr-dryrun.mjs recovery by re-release', onlyOnTest: 'failure injection, detection, the real recovery run, DRILL data on the real database, recovery seconds' } },
};
const EXTRA_HOOKS = {
  'A-x1': { local: { status: 'PARTIAL', via: 'rr-dryrun.mjs order harness', onlyOnTest: 'real releases in both orders' } },
  'B-x1': { local: { status: 'PARTIAL', via: 'rr-dryrun.mjs order harness', onlyOnTest: 'real releases in both orders' } },
  'E-x1': { local: { status: 'PARTIAL', via: 'k-mixed-versions.sh dry-run', onlyOnTest: 'mixed versions with real images' } },
  'H-x1': { local: { status: 'TEST_ONLY', via: 'aws-test-journey.sh dry-run', onlyOnTest: 'Marketplace stopped, additive migration, rollback, journey S19/S20' } },
};

/** Rollback block of a case: restore the baseline by re-release (never deploy.sh --rollback, R1), release the hold if one was opened, verify. */
function rollbackSteps(c, prefix) {
  const out = []; const prods = [...new Set(c.steps.map((s) => s.product))];
  for (const p of prods) {
    const P = PRODUCTS[p]; const tag = tagsOf(p, 'OLD');
    if (p === 'business') out.push(step(`${prefix}.rb-${p}`, `restore ${P.label} to its baseline tag`, `if at_target ${P.key} "${tag}" "$RR_CASE_DIR/rb-pre-host.txt"; then echo ALREADY_AT_TARGET; else BIZ_TAG="${tag}" bash -c "$BUSINESS_ROLLBACK_CMD"; fi`, { mutating: true, evidence: `rb-${p}.txt`, requires: ['BUSINESS_ROLLBACK_CMD', 'BIZ_TAG_OLD'] }));
    else out.push(step(`${prefix}.rb-${p}`, `restore ${P.label} to its baseline tag by re-release`, `if at_target ${P.key} "${tag}" "$RR_CASE_DIR/rb-pre-host.txt"; then echo ALREADY_AT_TARGET; else gh workflow run "Deploy to kx-test" --repo mshall/${P.repo} --ref main ${P.dispatch.OLD}; fi`, { mutating: true, evidence: `rb-${p}.txt`, requires: [P.tag.OLD] }));
  }
  const first = out.length ? [step(`${prefix}.rb-pre`, 'rollback: host state before restoring', hostCap('rb-pre'), { evidence: 'rb-pre-host.txt', requires: ['FI_INSTANCE_ID', 'FI_ENV_LABEL'] })] : [];
  return [...first, ...out, manual(`${prefix}.rb-confirm`, 'confirm each restore run succeeded (record URLs); then the baseline check below', 'One gh run list per restored product; record URLs with --note.', { evidence: 'rb-run.txt' }), step(`${prefix}.rb-post`, 'rollback: host state after restoring', hostCap('rb-post'), { evidence: 'rb-post-host.txt', requires: ['FI_INSTANCE_ID', 'FI_ENV_LABEL'] }), local(`${prefix}.rb-verify`, 'rollback verified: release.env tag keys equal the window baseline', `node "$WIN/verify.mjs" --before "$RR_OUT/baseline-host.txt" --after "$RR_CASE_DIR/rb-post-host.txt" --equal-baseline --out "$RR_CASE_DIR/rb-verify.json"`, { evidence: 'rb-verify.txt' })];
}

export function buildPlan(matrix = loadMatrix()) {
  const blockers = matrix.blockers;
  const globalSteps = [
    local('W.1', 'plan integrity: matrix, plan and this file agree (no drift)', 'node scripts/release-rollback/rr-plan.mjs --check && npm run rr:test --silent', { evidence: 'plan-check.txt' }),
    local('W.2', 'local dry-run of the real deploy.sh on a fake object store (tag isolation, rollback by re-release, B7 compose check)', 'node scripts/release-rollback/rr-dryrun.mjs --workspace "$WORKSPACE_CHECKOUT" --out "$RR_OUT/rr-dryrun-report.json"', { evidence: 'rr-dryrun.txt', requires: ['WORKSPACE_CHECKOUT'] }),
    step('W.3', 'preflight (read-only): TEST carries the announced build, no deploy running, no lock held', 'curl -fsS "$BUILD_ID_URL" | tee "$RR_OUT/build-id.json" | grep -q "$EXPECT_BUILD" && ! aws s3 ls "s3://$DEPLOY_BUCKET/locks/gha-deploy.lock" | grep -q . && echo PREFLIGHT_OK', { evidence: 'preflight.txt', requires: ['BUILD_ID_URL', 'EXPECT_BUILD', 'DEPLOY_BUCKET', 'AWS_REGION'] }),
    step('W.4', 'build the migrate image that carries the release-ledger tool (provider_migrate=dry-run, release=false: the R3 step runs read-only on the host)', 'gh workflow run "Deploy to kx-test" --repo mshall/kiorly-provider-services --ref main -f release=false -f provider_migrate=dry-run', { mutating: true, evidence: 'migrate-image-dispatch.txt' }),
    manual('W.4c', 'confirm the migrate dry-run run is green; record its URL and the PROVIDER_MIGRATE status line (expected on today\'s shared database: SKIPPED_SHARED_LEDGER); set MIGRATE_IMAGE', 'This is also the first TEST evidence for R3. Record with --note.', { evidence: 'migrate-image-run.txt' }),
    step('W.5', 'baseline: host state at the start of the window (the restore target of every rollback)', hostCap('baseline') + ' | tee "$RR_OUT/baseline-host.txt"', { evidence: 'baseline.txt', requires: ['FI_INSTANCE_ID', 'FI_ENV_LABEL'] }),
    step('W.6', 'B6: install the release ledger (own schema kiorly_release, additive) and record the baseline migrations and pins', 'ledger "ensure --apply" && ledger "record-migrations --service platform --by $RR_WINDOW_ID --apply" && ledger "record-migrations --service provider --by $RR_WINDOW_ID --apply"', { mutating: true, evidence: 'ledger-install.txt', requires: ['MIGRATE_IMAGE', 'RR_WINDOW_ID'] }),
    manual('W.7', 'open the deploy slot (window protocol), re-read the mailbox, hold Marketplace main merges', 'The window owner runs: scripts/failure-isolation/fi-window.sh open --execute --run-id "$RR_WINDOW_ID" --lock-file "$FI_LOCK_FILE" --kind deploy-slot --mailbox-approval "$RR_WINDOW_APPROVAL" (this runner never opens the window itself). Then record what was opened with --done W.7 --note "<marker file and time>".', { evidence: 'window-open.txt' }),
  ];
  const caseBlocks = [];
  const order = ['A', 'A-x1', 'C', 'B', 'B-x1', 'D', 'E', 'E-x1', 'G', 'H', 'F', 'H-x1'];
  const all = Object.fromEntries([...matrix.cases, ...(matrix.extras ?? [])].map((c) => [c.id, c]));
  for (const id of order) {
    const c = all[id]; const hook = { ...(HOOKS[id[0]] ?? {}), ...(EXTRA_HOOKS[id] ?? {}) };
    const isExtra = id.includes('-x');
    const body = [];
    if (id === 'F' || id === 'H-x1') body.push(step(`${id}.hold`, 'hold the Marketplace stopped (S0-STOP): workspace workflow kx-test-marketplace-hold, action=hold', 'gh workflow run "kx-test marketplace hold" --repo mshall/kiorly-workspace --ref main -f action=hold -f marketplace_ready_url="$MKT_READY_URL"', { mutating: true, evidence: 'hold-dispatch.txt', requires: ['MKT_READY_URL'] }), manual(`${id}.hold-confirm`, 'confirm the hold run succeeded and the Marketplace refuses (record the run URL)', 'The hold workflow verifies the state itself; record its run URL with --note.', { evidence: 'hold-run.txt', needsRunUrl: true }), local(`${id}.s0-refuse`, 'S0: every Marketplace host refuses the connection', 'for h in $MKT_HOSTS; do if curl -fsS --max-time 8 "https://$h/" >/dev/null 2>&1; then echo "STILL ANSWERS: $h"; exit 1; fi; done; echo ALL_REFUSE', { evidence: 's0-refuse.txt', requires: ['MKT_HOSTS'] }));
    body.push(...(c.steps?.length ? releaseSteps(c, id) : []));
    if (hook.extra) body.push(...hook.extra(id));
    if (id === 'F') body.push(step('F.journey', 'Business-only journey with the Marketplace stopped (aws-test-journey.sh --execute)', 'bash scripts/business-only/journey/aws-test-journey.sh --execute --run-id "$RR_WINDOW_ID" --lock-file "$FI_LOCK_FILE"', { mutating: true, evidence: 'journey.txt', requires: ['FI_LOCK_FILE', 'MKT_HOSTS'], verifies: ['criticalJourneys'] }));
    if (id === 'H-x1') body.push(step('H-x1.journey', 'journey S19 (release) and S20 (rollback) with the Marketplace held (BO_RELEASE_CMD, BO_ROLLBACK_CMD, BO_READY_URL)', 'bash scripts/business-only/journey/aws-test-journey.sh --execute --run-id "$RR_WINDOW_ID" --lock-file "$FI_LOCK_FILE"', { mutating: true, evidence: 'journey.txt', requires: ['FI_LOCK_FILE', 'MKT_HOSTS'], verifies: ['criticalJourneys', 'recoveryDuration'] }));
    const cleanup = [];
    if (id === 'F' || id === 'H-x1') cleanup.push(step(`${id}.unhold`, 'ALWAYS: release the Marketplace hold (action=unhold) and verify ready 200', 'gh workflow run "kx-test marketplace hold" --repo mshall/kiorly-workspace --ref main -f action=unhold -f marketplace_ready_url="$MKT_READY_URL" && curl -fsS --max-time 8 -o /dev/null -w "%{http_code}\\n" "$MKT_READY_URL"', { mutating: true, evidence: 'unhold.txt', requires: ['MKT_READY_URL'] }));
    if (hook.cleanup) cleanup.push(...hook.cleanup(id));
    const caseOrNull = c.steps?.length ? c : null;
    caseBlocks.push({
      id, extra: isExtra, title: c.title, founderText: c.founderText ?? null, blockedBy: c.blockedBy, blockerStates: Object.fromEntries((c.blockedBy ?? []).map((b) => [b, blockers[b]?.status ?? 'UNKNOWN'])),
      preconditions: [...(hook.pre ?? []), ...(c.blockedBy ?? []).map((b) => `blocker ${b}: ${blockers[b]?.status ?? 'UNKNOWN'} (${blockers[b]?.state?.slice(0, 110) ?? ''}...)`)],
      steps: body, cleanup, rollback: caseOrNull ? rollbackSteps(c, id) : [], assertions: c.assertions, verification: c.verification ?? null,
      expectedEvidence: [...new Set([...body, ...cleanup].map((s) => s.evidence).filter(Boolean))], local: hook.local ?? { status: 'TEST_ONLY', via: 'none', onlyOnTest: 'everything' },
    });
  }
  return { schemaVersion: 1, gate: 'G13', source: 'scripts/release-rollback/case-matrix.json', env: ENV_VARS, preamble: PREAMBLE, windowOrder: order, window: globalSteps, cases: caseBlocks };
}
