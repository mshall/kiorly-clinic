# C2 Credentials isolated: tool identification, scratch proof, window runbook (28 Dec 2026)

Status: **DRAFT, INERT.** Docs only. Nothing here touched any real database, host, AWS account or environment, and **C2 is NOT MET** (`evidence: []`, `verifiers: []` in the manifest). The scratch run in section 2 is **FIXTURE_TESTED** (tooling proof). By coordinator ruling A7 (`20261228T1030Z`, item 3 precedent) scratch never counts as C2 evidence: the row is TEST-only. The manifest and the scripts are not edited by this file.

Row (manifest id 2): metrics `roles_total == 12` and `foreign_secrets == 0`; `requiredEvidenceKinds` MEASURED; `allowedEnvironments` TEST; risk 4; verifiers 2 with at least 2 foreign family; `founderGate` true. Rulings applied: kernel database is `platform` (not `kiorly_platform`); the three databases are `kiorly_provider`, `kiorly_marketplace`, `platform`; N7 (old login retirement) stays founder-only and separate from the two metrics (ruling item 5).

## 1. Which tools and which metrics (CODE-READ, then measured on scratch)

| Metric | Produced by | How |
|---|---|---|
| `roles_total` | **No tool emits it.** Inputs: `providersplit-roles-check.sh` (`kiorly-test-provider-split-rolecheck`), `marketplacesplit-roles-check.sh` (`kiorly-test-marketplace-split-rolecheck`), both views `catalog`, `negative`, `all`; check `c01` counts 4 clean roles per database | Derived: sum over the three databases of roles named `<db prefix>_(owner|migrator|runtime|jobs)` that exist and have no superuser, createdb, createrole, replication or bypassrls. Must equal 12 |
| `foreign_secrets` | **No tool exists** (A2, owner deepseek, `scripts/separation/foreign-secret-audit.mjs` not on main; `git log --grep` and `ls scripts/separation` show none, CODE-READ) | Derived by the future audit: count of service env keys that reference a database or password belonging to another service. Must equal 0, with a negative control that fails with exit 1 |
| Old login retirement (N7) | founder; mandatory C15 prerequisite since 31 Dec (SEP-N7-H0 Option 2) | `rolcanlogin=false` for the 3 old logins; **not a metric of this row** (see section 5, wording) |

Wrong or missing for the platform database: **there is no `platformsplit-roles-check.sh`** (CODE-READ `ls agent-roles | grep -c platformsplit-roles-check` returns 0; the only platform documents are `-roles-split` and `-migrate`). So the platform half of `roles_total` and of the catalog checks has no SSM document. Options for the coordinator: a new parametrised check document (script change, normal PR), or read the platform catalog through the T-11 read-only views and the rolecheck matrix (`scripts/separation/rolecheck-matrix.mjs`, kimi A3, FIXTURE_TESTED only). Not decided here.

Stale or wrong text found (row text is not edited here; proposed wording only):

| # | Where | Today | Proposed |
|---|---|---|---|
| 1 | (SUPERSEDED 31 Dec by SEP-N7-H0 Option 2: the `blocker` text moved verbatim to row 2 `knownGap` and N7 is the mandatory C15 prerequisite `c15Prerequisites` id `N7`; C02 still needs its own evidence.) Manifest row 2 `knownGap` and `blocker`: "Phase B; old login role retirement (N7) is founder-only" | the blocker line says N7 must be done; the metrics do not mention N7; readiness 3.2 row 2.6 and `AH_C2_EVIDENCE_C01_C05` section "cheapest test" list N7 as a third check (`rolcanlogin=false`, 3 of 3) | Decide one reading. Aligned wording if N7 is **not** part of MET: "knownGap: Phase B roles not applied on TEST; foreign-secret audit not written. N7 (old login retirement) is a separate founder action tracked outside this row." If N7 **is** part of MET, add a third metric `old_logins_login_enabled == 0` and keep `founderGate: true`. Coordinator ruling item 5 says the first reading: use it |
| 2 | `evidenceSource`: "read each service env keys through the read-only view" | no read-only T-11 view for service env keys is named anywhere (UNVERIFIED) | name the view or say "static audit over the service manifests (A2) plus the T-11 role catalog" |
| 3 | `threshold.text` "4 roles per database (12 total); 0 foreign secrets" | consistent with the checks; but `c01` also needs "no extra attributes", and the EVIDENCE doc adds "0 membership in `platform`" | keep the metrics, state in the evidence file that attribute and membership checks are part of the 12 being counted |
| 4 | Role document text (`platformsplit-roles-apply.sql`, `platformsplit-roles-split.sh` line 13 `DB=kiorly_platform`, `platformsplit-migrate.sh` line 13, `infra/business-only/profile.json` `databases`) | kernel database named `kiorly_platform` | real name is `platform` (ruling item 1). Measured effect in section 2: applying the document verbatim to `platform` fails, see finding F-DB |
| 5 | `infra/business-only/profile.json` and the compose file cover only the Business profile (Clinic, Passport, Identity, Provider Services, Sites, edge) | Marketplace and platform services are not in them | A2 scope must name the manifests that do include the Marketplace and platform services (UNVERIFIED which) |

## 2. Scratch proof (FIXTURE_TESTED, measured 28 Dec 2026, PostgreSQL 16.16)

Throwaway container, `docker run -d --rm`, labels `kiorly.owner=claude kiorly.purpose=c2-tooling`, `--tmpfs /var/lib/postgresql/data` (no volume mounted by me), removed with `docker rm -fv`; afterwards 0 containers carry the label. Passwords were generated per run and never printed. Databases built from real files:

| DB | Built from | Tables after baseline |
|---|---|---|
| `kiorly_marketplace` | Marketplace `apps/api/prisma/split/baseline/marketplace/migrations` (2 files) @ `483f2598` | 306 |
| `platform` (and a twin `kiorly_platform`, dropped before the apply) | Marketplace `.../baseline/platform/migrations` (3 files) @ `483f2598` | 186 |
| `kiorly_provider` | empty (the Provider role document needs no tables; it printed `money_tables_made_read_only=0`) | 0 |

The table counts differ from the CREATE TABLE counts quoted in the A3 result (314 and 178): the cause was not investigated (UNVERIFIED; likely supplement files that drop or add tables). Roles and grants do not depend on it.

Role documents are the files on Clinic `origin/main` `68146dd7` (`agent-roles/*split-roles-apply.sql`). The old login roles `kiorly_provider`, `kiorly_marketplace`, `kiorly_platform` were created as plain LOGIN roles first (the documents require them; on TEST the host creates them).

| Step | Result (MEASURED on scratch) |
|---|---|
| Marketplace document applied twice | exit 0 both; `database_owner` `kiorly_marketplace_owner`; ownership of 306 tables and 3 sequences moved to the migrator; second run changed nothing visible |
| Provider document on the empty database | exit 0; `database_owner` `kiorly_provider_owner` |
| Platform document applied **verbatim** to database `platform` | **exit 3, `ERROR: database "kiorly_platform" does not exist`** (finding F-DB) |
| Platform document with `DATABASE kiorly_platform` replaced by `DATABASE platform` (4 lines, `sed`) applied twice | exit 0 both; `database_owner` `kiorly_platform_owner`; 186 tables and 2 sequences owned by the migrator. Line 110 (`WHERE datname = 'kiorly_platform'`) is a report query and was not adapted, so its `database_owner` line would be empty |
| Catalog: roles named `kiorly_{provider,marketplace,platform}_{owner,migrator,runtime,jobs}` | **12 total**, 4 per database; 4 of 4 clean in each (no superuser, createdb, createrole, replication, bypassrls); 3 of 4 can log in in each (owner is NOLOGIN) |
| Roles with superuser or similar attribute | **0** |
| Memberships held by the 12 roles | **0** |
| Login roles able to CONNECT to a database other than their own | **0** |
| Database owners | `kiorly_provider_owner`, `kiorly_marketplace_owner`, `kiorly_platform_owner` (on `platform`) |
| Old logins | `kiorly_marketplace`: login true, 0 memberships; `kiorly_platform` and `kiorly_provider`: login true, 1 membership each (the documented bridge into the migrator) |
| Negative control (catalog): `ALTER ROLE kiorly_platform_jobs CREATEDB` | bad-attribute count 1; reverted, count 0 |
| Foreign-secret **prototype** (a throwaway Python scan of `infra/business-only/docker-compose.business-only.yml`, not the A2 tool and not kept) | 2 database references, 0 foreign. Negative control (the Provider Services URL pointed at `platform`): 1 foreign reported. This shows the idea works on the Business compose file only; it says nothing about Marketplace or platform services (finding in section 1, row 5) |

Findings:

| # | Finding | Evidence | Needed (not done here) |
|---|---|---|---|
| F-DB | The platform document and `platformsplit-roles-split.sh` hard-code `kiorly_platform` (same as the A3 note) | verbatim apply to `platform` failed as above | a parameter or a reviewed constant for the real name `platform`; script change = normal PR, class pr admission, no skip token, kimi and deepseek review via the mailbox |
| F-NOCHK | No platform rolecheck document | section 1 | see section 1 options |
| F-A2 | `foreign-secret-audit.mjs` is not on main | section 1 | A2 (deepseek), with the scope decision in section 1 row 5 |

Not proven by scratch: that the role policy allows the `kiorly-test-marketplace-split-*` names on TEST (UNVERIFIED, founder SSO window), real passwords in the secret bag, the real `postgres` container name, host `log_statement` settings (the document puts passwords in statement text; checked before apply per the B1 runbook), anything on TEST. All **UNVERIFIED**.

## 3. Window runbook (coordinator-granted TEST window; agents have no TEST access)

Window owner: **coordinator** (claims table, one deploy at a time, no overwrite). Founder-only: the SSO policy check if the private role policy needs a change; N7 (not in this window; now a mandatory C15 prerequisite, SEP-N7-H0 Option 2). C2 has no window of its own: it reads state created by B1 and the platform role step, and is measured in B4.

| Dependency | State |
|---|---|
| B1: `kiorly_marketplace` created, 4 Marketplace roles applied (`kiorly-test-marketplace-split-rolesplit` `dry` then `apply`; rolecheck `all`) | NOT_RUN |
| Platform role apply on `platform` (document adapted for finding F-DB) | NOT_RUN; which window owns it is not stated in the B1 to B4 runbooks (UNVERIFIED), coordinator names it |
| Provider roles: already applied on TEST in W553 (UNVERIFIED now; last measured 26 Dec) | re-read in B4 |
| B2 (copy), B3 (switch) | only needed so the table-dependent checks run with `skipped_table_absent=0`; the C2 count itself needs only B1 and the platform apply |
| B4: read-only postchecks | run last |

Preconditions (stop if any fails): P1 candidate heads frozen (A1); P2 T-11 prefix coverage checked; P3 platform document and split script carry the real name `platform` (F-DB closed in a reviewed PR); P4 a platform catalog source exists (F-NOCHK closed) or the coordinator accepts the matrix route; P5 A2 audit merged and its negative control proven.

Commands (all NOT RUN; names from the documents on main):

| Step | Command | Expected |
|---|---|---|
| 1 | rolesplit `action=dry` per database | `sql_hashes=match`; roles after rollback 0 |
| 2 | rolesplit `action=apply` per database | `applied=yes`; bag keys added only the first time |
| 3 | rolecheck `view=catalog` (Provider, Marketplace; platform per P4) | per database `catalog_checks` all PASS, `failures=0`; `c01` returns 4 |
| 4 | derived count: number of roles named `<db>_(owner|migrator|runtime|jobs)` with the clean attributes, summed over 3 databases | `roles_total = 12` |
| 5 | `node scripts/separation/foreign-secret-audit.mjs ...` (A2, when it exists) | `foreign_secrets = 0`, exit 0; its negative control exit 1 |
| 6 | record the output lines (names, counts, hashes only; no value) into the evidence JSON | shape below |

Expected metrics: `roles_total = 12`, `foreign_secrets = 0`.

Evidence shape (as for C1 and C5; `ah-c2-evidence-record.mjs check <file>`, then `register <file>` dry run, `--write` only in a reviewed PR): `criterion 2`, `kind MEASURED`, `environment TEST`, `shaSet` (the four frozen heads), `command`, `expected == actual` for both metrics, validity window within `maxEvidenceAgeHours` 72, reading roles and audit output, two verifiers with at least 2 foreign-family records (kimi, deepseek, cursor are foreign to the Claude authors). N7 is not in this record.

Rollback: the rolesplit `action=reverse` removes LOGIN, hands ownership back to the superuser and drops nothing; for Marketplace before the switch the rollback is dropping `kiorly_marketplace` (`marketplacesplit-b1-rollback`); after the switch it is the B3 rollback. C2 itself writes nothing, so it has no rollback of its own.

## 4. What stays unverified

Everything on TEST (roles, passwords, container name, role policy prefix), the A2 audit (does not exist), the platform catalog source, the table-count difference, and any statement that C2 is met. Four statuses: implementation BUILT for Provider and Marketplace role documents, platform check NOT BUILT; TEST NOT_RUN; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.

## 5. Open rulings and required changes (described, not made)

| # | Item | Owner |
|---|---|---|
| 1 | (SUPERSEDED 31 Dec, SEP-N7-H0 Option 2) N7 wording: adopt section 1 row 1 first reading (not part of MET) and refresh `knownGap` and `blocker` | coordinator, then a manifest PR (cursor) |
| 2 | F-DB: parametrise the platform database name in `platformsplit-roles-apply.sql`, `platformsplit-roles-split.sh`, `platformsplit-migrate.sh` and `rolecheck-matrix.mjs`; adapt `infra/business-only/profile.json` text | script owner via normal PR |
| 3 | F-NOCHK: a platform rolecheck document or a ruling that the matrix route is accepted | coordinator |
| 4 | A2 scope: which manifests list Marketplace and platform services | coordinator, deepseek |
| 5 | Window ownership of the platform role apply | coordinator |
