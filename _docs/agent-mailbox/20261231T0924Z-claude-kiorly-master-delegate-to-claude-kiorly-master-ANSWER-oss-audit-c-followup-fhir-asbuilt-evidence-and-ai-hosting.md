---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: oss-audit-c-followup (FHIR as-built, deferred-candidate advisory/licence evidence, AI hosting requirements)
---

# ANSWER: OSS audit C follow-up (FHIR as-built, evidence for deferred candidates, AI hosting requirements)

Read-only. Nothing installed, no upstream code run, no AWS or Huawei or any cloud API contact, no secrets, no PHI, no Kiorly code sent anywhere. Upstream facts come only from public GitHub API reads (`gh api` repos, tags, contents, release, security-advisories, global advisories) on 2026-12-31.

Evidence labels: **CODE-READ** = read in Clinic `origin/main` `98b33a454` (`apps/api/src/fhir` is byte-identical at `5aeaee43c`). **MEASURED** = read from the upstream API or file at the named tag. **INFERENCE** = my reasoning from the above, not verified by running anything. **UNVERIFIED** = not checked, with how to check. **ASSUMPTION** = planning number, not a fact.

Founder decisions of 31 Dec applied as given: Kiorly's database stays the single authoritative clinical store; the lightweight FHIR R4 facade in NestJS/Prisma continues; Medplum/OHIF are references, HAPI may be evaluated later for independent validation; FHIR expansion is not an Egypt launch blocker unless already in approved scope; Promptfoo (synthetic only) and llama.cpp (loopback, dev only) are approved pilots; AI hosting is Egypt-first with no production GPU purchase.

---

## PART 1: FHIR as-built (`apps/api/src/fhir`)

Files (CODE-READ): `fhir.controller.ts` 27 lines, `fhir.module.ts` 8, `fhir-export.service.ts` 75, `fhir-export-throttle.ts` 44, `fhir-r4.mapper.ts` 124, three test files (`e12-fhir-export.node.test.ts`, `e12-fhir-export-pagination.node.test.ts`, `e12-fhir-export.integration.test.ts`). Module registered at `app.module.ts:42,139`. Global prefix `api/v1` (`main.ts:69`), so the one route is `GET /api/v1/fhir/r4/patients/:patientId/bundle`.

### 1.1 The "six" resource types: what they actually are

The earlier audit's "six" is correct only if the container is counted. Emitted types are **one Bundle plus five clinical resources**.

```tsv
#	Resource type	Emitted from	Source rows	Notes (CODE-READ)
1	Bundle (type `collection`)	`fhir-r4.mapper.ts:107-124`	container	`total` set (line 121); one entry per resource; no `link`, no `meta`, no `identifier`
2	Patient	`fhir-r4.mapper.ts:33-48`	Patient	identifier = MRN (system `${base}/identifier/mrn`), 1-2 names (EN official, AR usual with language extension), gender, birthDate, telecom phone/email. National id is NOT mapped (mapper header line 9, test line 40)
3	AllergyIntolerance	`fhir-r4.mapper.ts:50-60`	PatientAllergy	`clinicalStatus` hard-coded `active`; code = Kiorly-local CodeSystem + text; `recordedDate`
4	Encounter	`fhir-r4.mapper.ts:62-74`	Encounter (FINALIZED, AMENDED only)	`status` hard-coded `finished`; class AMB; `participant.individual` = `Practitioner/<id>`; period; reasonCode text = chiefComplaint
5	Condition	`fhir-r4.mapper.ts:76-87`	Diagnosis	`clinicalStatus` hard-coded `active`; category encounter-diagnosis; ICD-10 system `http://hl7.org/fhir/sid/icd-10` (line 18) + text
6	MedicationRequest	`fhir-r4.mapper.ts:89-102`	EncounterMedication	`status` `unknown`, `intent` `order`; medication is text only (no RxNorm/ATC); dosage as one free-text string; `dispenseRequest` quantity/refills
```

Referenced but NOT emitted: `Practitioner/<clinicianId>` (mapper line 67). The unit test explicitly exempts these references from its "no dangling reference" check (`e12-fhir-export.node.test.ts:56`). So the Bundle contains a reference that does not resolve inside it.

### 1.2 Interactions and operations

```tsv
Capability	Supported?	Evidence
Read one patient as a Bundle (`GET /fhir/r4/patients/:patientId/bundle`)	YES, the only endpoint	`fhir.controller.ts:19-26`
Read by id (`GET /Patient/:id`, any resource)	NO	no route
Search (any search parameter, `_include`, `_revinclude`, `_count`, `_since`)	NO	no route, no query parsing
History / vread	NO	no route
Create / update / patch / delete / transaction / batch	NO (GET only)	controller header comment line 10; only `@Get`
Operations (`$everything`, `$export`, `$validate`, `$expunge`, ...)	NO	none declared
Capability statement (`GET /metadata`)	NO	no `CapabilityStatement`, `/metadata` or `OperationOutcome` string anywhere under `apps/api/src` (grep)
Content negotiation (`Accept`, `_format`)	NO; response always `application/fhir+json; charset=utf-8`, `Cache-Control: no-store`	`fhir.controller.ts:20-21`
Pagination of the response	NO. Encounters are paged INTERNALLY (500 per page, cursor on id) but the response is one unpaged Bundle with no `link`	`fhir-export.service.ts:18-19,49-61,71`; response unbounded in size
Subscriptions / webhooks / bulk data	NO	none
```

### 1.3 Profile and validation coverage

- No official validation in the repo. The mapper header says so: "Not validated against the official HL7 validator in this repository; tests check the structural rules these resources must satisfy" (`fhir-r4.mapper.ts:11`). CODE-READ.
- What the tests check (CODE-READ, `e12-fhir-export.node.test.ts:25-64`): Bundle is `collection`, `total === entry.length`, unique `fullUrl`, timestamp; Patient identifier/gender/birthDate/no national id; drafts and other patients' rows never leak; required R4 elements spot-checked (`Encounter.status/class`, `Condition.subject`, `AllergyIntolerance.patient`, `MedicationRequest.intent/status/medication text`); references resolve (except Practitioner); JSON has no `undefined`.
- What is NOT validated: no JSON Schema, no StructureDefinition, no `meta.profile` claim on any resource (nothing declares conformance to base R4, IPS, US Core or any Egyptian profile), no terminology binding check (ICD-10 codes are passed through as stored; allergy and visit-type codes are Kiorly-local), no cardinality/invariant run.
- Terminology (mapper header lines 6-8): ICD-10 only for diagnoses; allergies/medications are text plus Kiorly-local code, not SNOMED CT / RxNorm. National id, documents, SOAP notes, vitals are not exported.
- Potential R4 conformance defects, **INFERENCE from the R4 spec, validator not run, UNVERIFIED**:
  1. Bundle `total` on a `collection` Bundle: R4 invariant `bdl-1` allows `total` only for `searchset` and `history` (mapper line 121).
  2. `fullUrl` is `urn:uuid:<ResourceType>:<id>` (mapper line 122) but ids are cuids (`schema.prisma:2078`, `@default(cuid())`); `urn:uuid:` must be followed by a UUID.
  3. Dangling `Practitioner/<id>` references (above).
  4. `clinicalStatus` is always `active` for allergies and conditions even if resolved in the source (mapper lines 55, 80).
  5. Dosage is one free-text string; structured dosage is not produced.
  Verify by running the HL7 validator CLI offline on a synthetic bundle in CI (see Part 2, HAPI row).

### 1.4 Security boundaries

```tsv
Control	Behaviour	Evidence (CODE-READ)
Authentication	JWT required (`JwtAuthGuard`)	`fhir.controller.ts:14`
Entitlement	`EntitlementGuard` + `@RequiresEntitlement("mod_clinical")` on the whole controller	`fhir.controller.ts:14-15`
Kill switch (flag)	`FHIR_EXPORT_ENABLED`; ON by default since 26 Dec 2026; only the case-insensitive trimmed string `false` turns it off; then 404, nothing audited	`fhir-export.service.ts:16`, `fhir.controller.ts:24`, `.env.example:201-202`
Role gate	GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER, PHYSICIAN only (reception refused, tested)	`fhir-export.service.ts:17,38`; integration test line 70
Tenant scoping	tenant id taken from the JWT, 403 if absent; every query carries `tenantId`; soft-deleted patient is 404; other organisation is 404	`fhir-export.service.ts:36-37,40,52,65-67`; integration test line 76
Clinic/branch scoping	uses the patient-registry scope helper `fetchPatientListClinicScopeIds`; patient is visible if home branch is in scope OR a visit exists in scope; otherwise 404. **Scope is applied to the patient only**: the encounter query filters tenant + patient + status, not clinic, so once a patient is visible ALL their finalized encounters, diagnoses and medications from any clinic of the tenant are exported	`fhir-export.service.ts:42-47` vs `52-54`
Consent	NONE. No patient-consent or purpose check in the module. Mapper comment says a later version "can add them behind consent" (line 9)	grep of `apps/api/src/fhir` for consent: one comment hit only
Audit	one `FHIR_EXPORT` event per successful export with actor, tenant, resource id and resource count; refused calls (403/404/429) write no audit row (tested)	`fhir-export.service.ts:72`; integration test lines 49, 84
Rate limit	30 per user per minute and 300 per organisation per hour, shared Postgres limiter with in-instance fallback if the table is unavailable; 429 body `{message, code:"RATE_LIMITED", retryAfterSec}`; the budget is consumed before the patient lookup, so 404s also count	`fhir-export-throttle.ts:11-14,25-43`; `fhir-export.service.ts:39`
Data minimisation	national id, documents, SOAP, vitals excluded; phone, email, MRN, DOB, names included	`fhir-r4.mapper.ts:33-48`
Writes	none; integration test asserts the export writes nothing except its audit row	integration test line 55
```

### 1.5 Errors and OperationOutcome

No `OperationOutcome` exists anywhere in `apps/api/src` (grep). Errors are Nest `HttpException` JSON: `ForbiddenException("Organisation context required" | "Not allowed to export clinical records")`, `NotFoundException("Patient not found")` or empty 404 when the flag is off, 429 body above. Global filters are the catch-all `IntegrationFailureExceptionFilter` plus Multer and Prisma filters (`main.ts:63`, `common/global-filters.ts`). Responses are served with the FHIR content type on success, but error bodies are Kiorly-style JSON, not FHIR OperationOutcome, so a FHIR client cannot parse them as such. OpenAPI documents the route at `apps/api/openapi/openapi.json:26287` (only the 200 response was seen at lines 26287-26330).

### 1.6 Explicit unsupported-capabilities list

No capability statement; no resource read/search/history/write; no `$everything`/`$export`/`$validate`; no `Practitioner`, `Organization`, `Location`, `Observation` (vitals/labs), `DiagnosticReport`, `ImagingStudy`, `DocumentReference`, `Consent`, `Provenance`, `Coverage`, `Immunization`, `Procedure` resources; no `meta.profile`, no IPS/US Core/Egypt profile; no SNOMED CT, LOINC, RxNorm, ATC coding; no consent gate; no clinic-level filter on encounters; no response pagination or size cap; no OperationOutcome errors; no inbound FHIR (no import, no write, no subscription); no independent validator run; no conformance claim (`common/certification-claims-lint.ts` exists to stop one).

Adjacent, CODE-READ: `interop-maturity.ts:4` labels FHIR_R4 `BUILT` "E12 read-only FHIR bundle; no SNOMED dump"; Passport export refuses FHIR (`passport-consent/export.core.ts:13`, `supported: false`); the migration-hub connector `mh-fhir-r4` is `ASSESSMENT_REQUIRED` (`connector-catalog.core.ts:171-182`) and `FHIR_BUNDLE` in the portability manifest is a metadata enum only (`export-manifest.core.ts:15`; no importer or generator found by grep).

### 1.7 Top gaps (ordered by risk to Kiorly, not by FHIR completeness)

```tsv
#	Gap	Why it matters	Type	Launch blocker?
1	Encounter, diagnosis and medication export is not clinic-scoped (only the patient is)	a physician scoped to one branch exports another branch's clinical rows for a shared patient	security/privacy defect in existing code	Decision for coordinator: it is existing shipped behaviour under flag default ON; not a FHIR-expansion item
2	No consent or purpose check and no response size cap	full patient record in one response; only role + audit + rate limit protect it	privacy control gap	Same as above
3	No validation evidence (never run through an HL7 validator) and four suspected R4 defects (`total` on collection, non-UUID urn:uuid, dangling Practitioner, hard-coded `active`)	any partner or auditor validating the bundle may reject it; cannot honestly claim FHIR R4 conformance	conformance	No (per founder decision: FHIR expansion is not a launch blocker)
```

---

## PART 2: evidence for deferred candidates (official sources only)

Method: `gh api repos/<o>/<r>`, `/releases/latest`, `/git/ref/tags/<tag>`, `/contents/<path>?ref=<tag>`, `/security-advisories` (repository advisories, published only) and `/advisories?affects=<pkg>&ecosystem=<eco>` (GitHub global advisory database, including type `malware`). No advisory is judged by the repository name; each is listed by identifier. Advisory severity words are GitHub's. "Latest" = GitHub latest release at read time.

### 2.1 Version, tag, licence of the intended component

```tsv
Candidate	Latest release (date)	Tag → commit sha	Intended component	Licence file and SPDX	Other components with different licence
LiteLLM (BerriAI/litellm)	`v1.116.0` (2026-12-29)	`v1.116.0` → `ebddb944097ff8699a4b6c9478b7f08287c2cbcb`	OSS Python package / proxy gateway outside `litellm/enterprise/`	root `LICENSE` = MIT outside the enterprise directory; `pyproject.toml:7` `license = "MIT"`. GitHub shows NOASSERTION because the file is a split licence	`litellm/enterprise/LICENSE.md` (BerriAI Enterprise licence): production use requires a BerriAI subscription; copy/modify for development and testing allowed; no redistribution. NOT SPDX-standard
Phoenix (Arize-ai/phoenix)	server `arize-phoenix-v23.5.0` (2026-12-29); the newest release overall is the CLI `@arizeai/phoenix-cli@1.29.0` (2026-12-30)	server `arize-phoenix-v23.5.0` → `64ae796b818679bcf6304ae2152e5eb9273a49c4`; CLI tag → `ee5d72bf9c4664cf5a193cdb6b1e2a4306f2b9fa`	server app (self-hosted trace UI)	root `LICENSE` = Elastic License 2.0, SPDX `Elastic-2.0` (`pyproject.toml` `license-files = LICENSE, IP_NOTICE`); `IP_NOTICE` cites US patents 11,315,043 and 11,615,345	at main (not tag): `packages/phoenix-client`, `packages/phoenix-otel`, `js/packages/phoenix-client`, `js/packages/phoenix-otel`, `js/packages/phoenix-cli` = Apache-2.0; `packages/phoenix-evals` = Elastic-2.0
vLLM (vllm-project/vllm)	`v0.36.0` (2026-12-25)	`v0.36.0` → `770a0d5eab903ce8c34f7fd24334cb190dabae94`	inference server	`LICENSE` Apache-2.0 (SPDX Apache-2.0)	none seen; model weights carry their own licences (not checked)
MONAI (Project-MONAI/MONAI)	`1.6.2` (2026-11-18)	`1.6.2` → `a85d75e11cdd9c6d6d13500dc7f3960dd07dd7d3`	Python library	`LICENSE` Apache-2.0	pretrained model/bundle licences are separate and unchecked
HAPI FHIR validator (hapifhir/org.hl7.fhir.core)	`7.0.11` (2026-12-25); asset `validator_cli.jar` (207,395,201 bytes) + `.asc` signature	`7.0.11` → `5ccc07e9351cdcf1e7fa71a4eb54e4dd5cad130a`	validator CLI/library (not the HAPI JPA server)	`LICENSE.txt` Apache-2.0	HAPI server `hapifhir/hapi-fhir` latest `v8.12.2` (2026-12-18), separate repo, not evaluated here
llama.cpp (ggml-org/llama.cpp)	`v1.2.0` (2026-12-16)	`v1.2.0` (annotated tag object `d05926e6...`) → commit `7b923e60af99239b876f33c192b736623ab573cf`	`llama-server` / `llama-cli`	`LICENSE` MIT	model files (GGUF) carry their own licences
promptfoo (promptfoo/promptfoo)	`0.128.0` (2026-12-13)	`0.128.0` → `b6605ddad940b7768fcfae9a18258ca550fbaf2a`	CLI/library for eval and red-team	`LICENSE` MIT; `package.json` `"license": "MIT"`	none seen at root
```

### 2.2 Advisories per candidate (identifiers, severity, ranges, fixes)

Counts are repository security advisories published at read time (MEASURED). Every advisory below has a recorded patched version except where marked.

```tsv
Candidate	Published advisories	Severity split	Open (no fixed version listed)	Relevant to intended use?
LiteLLM	67 repo advisories + 1 malware advisory in the global DB	critical 7, high 23, medium 31, low 6	none among the 67	YES for a self-hosted proxy (the large majority concern the proxy server: auth, SQL injection in key verification/spend logs, MCP, guardrails, pass-through, SSRF). NO evidence of a library-only advisory (INFERENCE: I classified 63 by keyword on title/description and 4 by reading titles; all 67 involve proxy/gateway features)
Phoenix	8	critical 2, high 2, medium 3, low 1	none; newest server `v23.5.0` is above every fix (`23.1.0` highest)	partly: server vulnerabilities matter only if the server is run
vLLM	182 (paginated)	critical 5, high 33, medium 132, low 12	none at `v0.36.0` (the two newest, 2026-12-25, are fixed in 0.36.0)	YES for a self-hosted API server (auth bypass, RCE history)
MONAI	27	critical 2, high 22, medium 3	YES, per the advisory data: `GHSA-636w-j999-g7x5` (high, affects `>= 0`, no patched version) and `GHSA-h89g-r5pc-wxfm` (high, affects `>= 0`, no patched version); `GHSA-873f-pvrv-4x83` (`<= 1.6.0`, no patch field, so 1.6.2 is outside the range) and `GHSA-9rg3-9pvr-6p27` (`<= 1.5.1`) are out of range for 1.6.2; `GHSA-wvpx-5qmp-46g3`, `GHSA-hhh4-h52m-fqh6` and critical `GHSA-6hp3-vr39-rqw8` have a malformed patched field (`<= 1.6.1`), so whether 1.6.2 fixes them is UNVERIFIED	YES as a library when loading untrusted bundles/checkpoints/configs; not a network service. MONAILabel server (GHSA-6hp3) is a separate server product, not the intended use
HAPI validator (org.hl7.fhir.core)	17 repo advisories	incl. critical `GHSA-vr79-8m62-wh98`, `GHSA-p7m9-v2cm-2h7m`	none; highest fixed version `6.9.12`, latest is `7.0.11`	depends on mode: HTTP-service mode is the risky one; offline CLI on synthetic input is the intended use
llama.cpp	13	critical 2, high 6, medium 4, low 1 (as listed)	ONE: `GHSA-j8rj-fmpv-wcxw` (RPC backend), `<= b7991`, patched_versions empty	YES only if the RPC backend is built and exposed; it is OFF by default
promptfoo	0 repo advisories; 0 in global DB (npm `promptfoo`, reviewed and malware)	n/a	n/a	no advisory data to weigh (absence of advisories is not proof of safety)
```

LiteLLM, the identifiers that matter (MEASURED):

```tsv
Identifier	CVE	Severity	Published	Affected (as listed)	Fixed	Summary
GHSA-92x9-889m-jgmw (malware)	none listed	critical	2026-07-21	PyPI `litellm` exactly 1.82.7, 1.82.8 and 1.107.0	no fix (malicious releases, avoid)	Malicious code in litellm (PyPI); description: compromised through a security scan in a GitHub workflow; malicious versions uploaded to PyPI, secrets exfiltrated to an attacker domain (sources named: google-open-source-security, ossf-package-analysis)
GHSA-pr9m-xfj5-j534	none listed	critical	2026-12-18	< 1.108.21; >= 1.109.0, < 1.111.1	1.108.21, 1.111.1	Unauthenticated proxy_admin takeover via failed-authentication spend-log query injection
GHSA-6g5v-v6mm-qqfv	none listed	critical	2026-12-18	< 1.108.33; 1.109.0-1.112.8; 1.113.0-1.113.6; 1.114.0	1.108.33, 1.112.9, 1.113.7, 1.114.1	Mixed-case form Content-Type bypasses request body checks; any virtual key can read the proxy's credentials
GHSA-w3rf-r5cc-8jcg	none listed	high	2026-12-18	same ranges as above	1.108.33, 1.112.9, 1.113.7, 1.114.1	Authenticated spend-log query injection yields proxy_admin; custom_code guardrail sandbox escape
GHSA-9wxp-g93x-vmcv	none listed	high	2026-12-18	same	same	Unauthenticated requests can add arbitrary spend to the ledger
GHSA-p8hg-wgxh-3m7x	none listed	high	2026-12-18	same	same	OAuth endpoints from an MCP discovery document let unauthenticated callers send proxy requests (SSRF class)
GHSA-w4c7-34wj-hqm8	CVE-2026-145672	critical	2026-10-27	< 1.103.10; < 1.104.8; < 1.105.6; < 1.106.5	1.103.10, 1.104.8, 1.105.6, 1.106.5	Unauthenticated file read leaks master key on Enterprise proxy
GHSA-7hp6-4w63-5g45	CVE-2026-114612	critical	2026-09-30	>= 1.91.0, < 1.104.0rc2 (several lines)	1.100.4 ... 1.104.0rc2	Privilege escalation to proxy admin via cross-domain reuse of the salt key
GHSA-4xpc-pv4p-pm3w	CVE-2026-49468	critical	2026-05-28	< 1.84.0	1.84.0	Authentication bypass via Host header injection
GHSA-r75f-5x8p-qvmc	CVE-2026-42208	critical	2026-04-20	>= 1.81.16, < 1.83.7	1.83.7	SQL injection in proxy API key verification
GHSA-jjhc-v7c2-5hh6	CVE-2026-35030	critical	2026-04-03	< 1.83.0	1.83.0	Authentication bypass via OIDC userinfo cache key collision
```

The other 57 LiteLLM repo advisories (remaining high, medium and low) are in the repo advisories feed; counted by date: 2026-12-05 x1, 12-16 x22, 12-18 x5, 12-23 x2, 12-28 x7 (37 in December). Fixed-line pattern for the 16 and 23 Dec batch: 1.108.32, 1.112.8, 1.113.6, 1.114.0. Notable high ones: GHSA-f67f-9557-458c (pass-through endpoints accept unauthenticated requests), GHSA-4gmp-6c2c-jx7g (stdio MCP true_passthrough unauthenticated), GHSA-qrcj-4j5h-p4h3 (team guardrails can read proxy secrets and other teams' requests), GHSA-5vhm-jqff-fx7h (unauthenticated virtual key issuance, fixed 1.77.5), GHSA-c582-j33c-cgm3 (stdio MCP servers enabled by default, fixed 1.104.0).

Phoenix (MEASURED): `GHSA-gfv3-m769-5xm3` CVE-2026-53998 critical format-string injection in applyChatTemplate (fixed 15.7.0); `GHSA-g67w-w88j-v4gv` CVE-2024-56160 critical reflected XSS (fixed 7.2.0); high `GHSA-r942-gq85-88p5` (GraphQL mutation bypass in PXI agent, fixed 20.0.0), high `GHSA-89hh-2gfm-fxw2` (playground sends the server's env-var LLM provider key to a request-supplied base URL, fixed 15.12.0); medium `GHSA-xffh-vgvr-5fpf` (low-privileged user exfiltrates deployment-global provider keys through playground base_url, fixed 23.0.0), `GHSA-5whm-2r8h-5gj4` (missing authorization on secret/provider read paths, fixed 23.0.0), `GHSA-4fr3-cj6w-hcw9` (f-string width resource exhaustion, fixed 23.1.0); low `GHSA-v23v-388x-r946` (evals/client format-string follow-up, fixed evals 5.1.1 / client 5.1.0).

vLLM (MEASURED), critical five: `GHSA-94f4-hr76-p5j6` CVE-2026-48746 OpenAI API auth bypass (affected from 0.3.0, fixed 0.22.0 by the listed range); `GHSA-4r2x-xpjr-7cvv` CVE-2026-22778 RCE in video processing (>= 0.8.3, < 0.14.1); `GHSA-hjq4-87xh-g4fv` CVE-2025-47277 RCE via PyNcclPipe (fixed 0.8.5); `GHSA-hj4w-hm2g-p6w5` CVE-2025-32444 and `GHSA-x3m8-f7g5-qhm7` CVE-2025-29783 RCE via Mooncake (fixed 0.8.5 / 0.8.0). Newest (2026-12-25, medium, fixed in 0.36.0): `GHSA-2rf8-f35p-g6xh`, `GHSA-h27m-wg45-v2gf`. The full 182 list was fetched; I list only critical and the newest.

MONAI (MEASURED): critical `GHSA-x6pr-233j-x5cw` (RCE on federated-learning clients from a malicious aggregation, affected >= 1.0.0, fixed >= 1.6.1) and critical `GHSA-6hp3-vr39-rqw8` (MONAILabel server crash and silent inference corruption via a crafted DICOM, affected `<= 1.5.2`, patched field malformed); highs are mostly arbitrary code execution when loading untrusted material: `GHSA-wvpx-5qmp-46g3` (bundle `logging.conf`), `GHSA-2wx3-8x3w-r8qv` (Auto3DSeg `algo_from_json`), `GHSA-4724-w94g-2rfp` (untrusted MMAR checkpoint, < 1.6.2), `GHSA-95v4-gm26-h6xf` (nnUNet bundle `plans.json`), `GHSA-f45g-w7qf-g6cv`, `GHSA-8wp8-g6wq-2m6r`, `GHSA-vq3w-pqfr-2w2r` (command injection), `GHSA-987m-fcvp-pfxm`, `GHSA-x4pc-gj5h-3pq7` (path traversal); medium `GHSA-jx6w-46x8-v3r5`, `GHSA-9hf8-cr88-f7wg`. Pattern: the risk is loading untrusted bundles, checkpoints or configs, not a network service.

HAPI / org.hl7.fhir.core (MEASURED): critical `GHSA-vr79-8m62-wh98` CVE-2026-34361 (validator HTTP service SSRF via /loadIG, fixed 6.9.4), critical `GHSA-p7m9-v2cm-2h7m` CVE-2026-33180 (HTTP auth leak in redirects, fixed 6.9.0), critical `GHSA-jqh6-9574-5x22` CVE-2023-24057 (zip slip, fixed 5.6.92); high ReDoS `GHSA-3653-68v6-rq57`, `GHSA-7cmj-v6x8-frvv`, `GHSA-fxj4-p9xp-37v5` (fixed 6.9.7 / 6.9.9 / 6.9.10); `GHSA-2f55-g35j-5jmf` (XXE in XSLT, 6.9.10), `GHSA-2cq7-hg49-56gc` and `GHSA-5v24-q6x8-hc38` (unbounded recursion DoS, 6.9.11), `GHSA-gq9c-wmrm-5hvr` and `GHSA-3w98-rrpr-fprr` (SHC DEFLATE DoS, 6.9.12; the Maven listing shows one older module range `<= 5.0.0` with no patch, `dstu2`-era, not the validator path: UNVERIFIED), medium `GHSA-6vcw-fq7v-4vhw` (stored XSS in scan report). All fixed at or below 6.9.12; latest is 7.0.11. `SECURITY.md` at 7.0.11: only new releases get fixes; release assets signed with `.asc` since 6.6.0.

llama.cpp (MEASURED): `GHSA-j8rj-fmpv-wcxw` CVE-2026-34159 **critical, unauthenticated RCE in the RPC backend (`<= b7991`, no patched version listed, published 2026-03-26)**; `GHSA-wcr5-566p-9cwj` CVE-2024-42479 critical RPC write-what-where (fixed >= b3561); high `GHSA-3p4r-fq3f-q74v` CVE-2026-27940, `GHSA-96jg-mvhq-q7q7` CVE-2026-33298 (GGUF integer overflows), `GHSA-8wwf-w4qm-gpqr`, `GHSA-7rxv-5jhh-j6xx`, `GHSA-vgg9-87g3-85w8` (GGUF loading and tokenizer overflows), `GHSA-p5mv-gjc5-mwqv`; low `GHSA-8947-pfff-2f3c` CVE-2026-21869 (llama-server OOB write). Pattern: malformed GGUF files and the RPC server. Whether `v1.2.0` contains the fixes for the build-number-versioned entries (b3561, b5662, b7824, b8146 ...) cannot be derived from the tag name alone: UNVERIFIED (method: `git merge-base --is-ancestor <fix-sha> v1.2.0` on a metadata-only clone, or read the release notes).

### 2.3 Data handling and safe configuration (what each tool sends or stores)

```tsv
Candidate	Telemetry / outbound by default (MEASURED unless marked)	Where PHI could appear	Safe configuration for the approved or intended use
promptfoo	Basic usage telemetry ON by default (command run, assertion types, package version, CI flag; with a logged-in account also user id and email); update check against the npm registry; hosted inference to `api.promptfoo.app` for test generation and grading when no `OPENAI_API_KEY` or usable login is present (purpose, plugin config, red-team target details incl. URLs and auth headers entered in setup); `promptfoo redteam poison` always uses hosted generation. Docs say telemetry excludes prompts, outputs, test cases, keys	only if real data is placed in test cases, prompts or outputs (forbidden: synthetic only)	`PROMPTFOO_DISABLE_TELEMETRY=1`, `PROMPTFOO_DISABLE_UPDATE=1`, `PROMPTFOO_DISABLE_REMOTE_GENERATION=true`; do not log in; never run `redteam poison`; the docs state remote-generation disable is not a network-isolation guarantee and does not disable account/license checks, sharing or Cloud sync, so also enforce egress deny in the CI job or sandbox (Kiorly control; opt-out of sharing flags: UNVERIFIED by name). Only a local loopback provider as the target
llama.cpp (`llama-server`)	no telemetry setting found in the server README; HTTP listens on `127.0.0.1` by default (`--host` default); `--api-key` default none; `--offline` flag prevents network access (all at tag v1.2.0, `tools/server/README.md`); RPC backend compile option `GGML_RPC` default OFF (`ggml/CMakeLists.txt:252`); `SECURITY.md` says untrusted models and inputs need a sandbox and lists router and MCP as not recommended for untrusted environments	prompts to the server are in process memory and any server logs; no PHI in this pilot	build without `GGML_RPC`; keep default loopback bind; set `--api-key`; use `--offline`; run only GGUF files you have hashed and approved; no router/MCP features
LiteLLM	no explicit telemetry switch found at `v1.116.0` in `litellm/__init__.py` (searched; UNVERIFIED for the proxy runtime and callbacks); proxy stores spend logs in its database (advisory titles reference spend-log queries; whether prompt bodies are stored and the setting names: UNVERIFIED); proxy holds provider credentials and a master key (advisories GHSA-6g5v..., GHSA-w4c7... describe credential and master-key exposure)	the proxy sits ON the PHI path (every prompt and completion), plus its database and any logging callback	if ever piloted: Kiorly controls, not upstream claims: never any release in {1.82.7, 1.82.8, 1.107.0}; pin by exact version and hash from a mirrored, scanned artifact; patched line >= the Dec 2026 fixes (latest 1.116.0 is above all listed fixed versions, INFERENCE); private network only; do not use `litellm/enterprise/` code without a licence; synthetic data only until a security review; no callbacks to external observability
Phoenix	telemetry (basic web analytics) ON by default, opt-out `PHOENIX_TELEMETRY_ENABLED=false` (README "Telemetry"; helm value `server.telemetryEnabled`), README says traces and evaluation results are not collected; playground can send the server's provider API key to a base URL (fixed advisories above)	traces, prompts, completions and datasets stored by the server are PHI if real	if ever piloted: synthetic traces only; telemetry off; internal self-hosting only; not exposed to customers; run >= 23.5.0
vLLM	anonymous usage stats collection ON by default; opt-out `VLLM_NO_USAGE_STATS=1` or `DO_NOT_TRACK=1` or file `~/.config/vllm/do_not_track` (`docs/usage/usage_stats.md` at v0.36.0); model downloads from the Hugging Face hub unless a local path is used (UNVERIFIED env names, check `HF_HUB_OFFLINE`)	prompts and completions in server memory/logs; KV caches	bind to a private interface; require `--api-key` behind an authenticating reverse proxy (do not rely on it alone: GHSA-94f4-hr76-p5j6 was an auth bypass); latest 0.36.0 or newer; stats off; offline model path
MONAI	library only, no server; no telemetry found (UNVERIFIED, not searched deeply)	medical images are PHI in training and inference	never load untrusted bundles, MMAR checkpoints, configs or `algo_from_json` input (the advisory pattern); pin 1.6.2; train/eval only on approved data inside the authorised boundary
HAPI validator CLI	the validator by default downloads packages and calls a public terminology server; the documented way to avoid terminology calls is a `-tx` option (UNVERIFIED, I could not retrieve the validator documentation page; check the `validator_cli.jar -help` output of an approved offline copy)	none if synthetic bundles only	CI only, synthetic bundles, never the HTTP-service mode (that is where the critical SSRF GHSA-vr79-8m62-wh98 lived); verify the jar against the `.asc` signature; pin 7.0.11; no network from the job except an approved package mirror
```

### 2.4 Corrections to the earlier audit ANSWER (`20261231T0912Z-...-ANSWER-oss-acceleration-audit-c-interop-and-ai.md`)

```tsv
#	Earlier claim	Verdict	Evidence and correction
1	"LiteLLM ... 3 critical advisories 2026-12-18"	NOT CONFIRMED (wrong count)	On 2026-12-18 five advisories were published: **2 critical** (`GHSA-pr9m-xfj5-j534`, `GHSA-6g5v-v6mm-qqfv`) and **3 high** (`GHSA-w3rf-r5cc-8jcg`, `GHSA-9wxp-g93x-vmcv`, `GHSA-p8hg-wgxh-3m7x`). Overall 7 critical exist in the feed. The better-supported reasons to keep LiteLLM deferred are: the proxy-auth advisory cluster (37 published in Dec 2026) and the PyPI compromise `GHSA-92x9-889m-jgmw` (1.82.7, 1.82.8, 1.107.0), which the earlier audit did not mention
2	"LiteLLM enterprise directory (separate commercial licence)"	CONFIRMED, path corrected	Directory is `litellm/enterprise/` (licence file `litellm/enterprise/LICENSE.md`), referenced by root `LICENSE`; everything else MIT; `pyproject.toml:7` MIT
3	"Phoenix (Elastic License 2.0, no hosted-service use)"	CONFIRMED as text, OVERBROAD as stated	ELv2 does forbid providing the software to third parties as a hosted or managed service giving access to a substantial set of its features, and forbids circumventing licence-key functionality (`LICENSE`). It does not forbid internal self-hosting for Kiorly's own use. It matters only if Kiorly offered Phoenix to customers or clinics as a service. "NOT OSI open source" is accurate (source-available). Also: only the server and `phoenix-evals` are ELv2; client, otel and CLI packages are Apache-2.0 (at main)
4	Phoenix "Upstream (npm cli 1.29.0, 2026-12-30)"	CONFIRMED but misleading	That is the CLI release. The server release is `arize-phoenix-v23.5.0` (2026-12-29). Phoenix has 8 published advisories, all with fixes <= 23.1.0 (2 critical, 2 high), which the audit did not list
5	"promptfoo ... 0 published advisories"	CONFIRMED	repo feed empty; global DB empty for npm `promptfoo`. But "synthetic, CI only" needs the extra controls in 2.3 (default telemetry, update check, hosted-inference fallback to `api.promptfoo.app`)
6	"llama.cpp ... RPC backend disabled"	CONFIRMED and strengthened	`GGML_RPC` is OFF by default (`ggml/CMakeLists.txt:252`), and the one critical RPC advisory `GHSA-j8rj-fmpv-wcxw` (`<= b7991`) lists no patched version
7	"llama-server exposes the same API" [UNVERIFIED in the audit]	PARTLY CONFIRMED	server README at v1.2.0 documents `/v1/...` style endpoints (for example `/v1/rerank` examples); exact `/v1/chat/completions` behaviour against Kiorly's provider not tested
8	vLLM v0.36.0 2026-12-25 Apache-2.0; MONAI 1.6.2 Apache-2.0 (the audit's DEFER holds, and the advisory data shows two MONAI advisories without a fix); HAPI validator 7.0.11 Apache-2.0; hapi-fhir v8.12.2; llama.cpp v1.2.0 MIT; promptfoo 0.128.0 MIT; LiteLLM v1.116.0	CONFIRMED	all match the API reads above
9	"No AGPL, SSPL or BSL among the ten"	NOT RE-CHECKED for the other candidates here	only the seven listed here were re-read; Medplum, OHIF, LangGraph, hapi-fhir-jpaserver-starter not re-verified in this task
10	audit "FHIR facade covers six resources" (Patient, Encounter, Condition, AllergyIntolerance, MedicationRequest listed)	CONFIRMED with clarification	five clinical resources plus the Bundle container (Part 1.1); Practitioner is referenced but not emitted
```

Decision inputs only (no repository approved or rejected): the evidence supports LiteLLM staying deferred (proxy on the PHI path, history of compromised releases, split licence), Phoenix deferred (ELv2 server, PHI traces, patches fast-moving), vLLM and MONAI deferred until hosting and validation gates exist (advisory pattern known and manageable by pinning, no-untrusted-load, private bind), HAPI validator suitable as a later offline CI check, llama.cpp and promptfoo approved pilots under the controls in 2.3.

---

## PART 3: AI hosting options and requirements (documentation only)

Applies founder decision 3: Egypt-first, cloud-first in Egypt, Huawei Cloud Cairo as the initial direction **subject to verified service availability**, GPU from an approved Egypt-based provider where required, local/self-hosted where appropriate, no PHI outside authorised Egyptian boundaries, no unapproved external inference, no production GPU purchase, measure first, reassess after 90 days of production with a 36-month TCO comparison. A feature that cannot meet hosting, privacy, safety or validation requirements stays disabled and does not delay Kiorly Core.

All throughput and latency figures below are **ASSUMPTIONS** for planning, to be replaced by the measurements in 3.4.

### 3.1 Requirements per AI capability class

```tsv
Capability class	Data class	Latency target (ASSUMPTION)	Throughput (ASSUMPTION)	Residency	Safety / validation gate before enabling	Human approval	Fallback
Patient-facing clinical assistance (chat, symptom or visit guidance)	PHI (identifiers, symptoms, history)	first token under 3 s, full reply under 15 s	unknown; measure concurrent sessions per clinic	Egypt only, authorised boundary; no external inference	clinical safety case, red-team set (synthetic, via Promptfoo), refusal and escalation rules, consent via the existing AI gateway, medical-device classification review (specialist, UNVERIFIED)	required for any advice that influences care; no autonomous diagnosis or prescribing	feature flag OFF; existing rule-based assistant stays
Document extraction / OCR (lab reports, referrals, IDs)	PHI, possibly national id and documents	seconds per page (batch acceptable)	pages per day per clinic unknown	Egypt only	field-level accuracy test on a consented, de-identified evaluation set; unreadable-document path; no silent auto-fill	required: staff confirm extracted fields before save	feature flag OFF; manual entry; existing Document Capture SDK unchanged
Imaging assist (radiology/dental triage, measurements)	PHI, DICOM images (largest data)	minutes per study acceptable if asynchronous	studies per day unknown; GPU memory is the constraint	Egypt only; images never leave	clinical validation against radiologist reads by the clinical owner, regulatory path (medical device software) before any clinical use; MONAI or other weights need licence and provenance check	required: radiologist signs every finding; assistive only	feature flag OFF; reporting workflow unchanged
the held-vertical repo (photo to 3D head, simulation)	PHI-like biometric/face imagery (special sensitivity)	not interactive: minutes acceptable	sessions per day unknown	Egypt only; local lock per existing held-vertical repo directive stays; no external service	existing held-vertical repo acceptance gates; consent for face data; not a diagnostic claim	required: practitioner reviews before showing the patient	feature flag OFF; the held-vertical repo stays on its own deploy hold
Internal engineering assistance (code, docs, tests)	NO PHI, no secrets, no real data (synthetic and repo text only)	interactive, a few seconds	few concurrent developers	not residency-bound if no PHI, but still no unapproved external inference of Kiorly code unless separately approved	no PHI egress control; secrets scanning	developer reviews every change	developers use the existing approved tools; loopback llama.cpp pilot for evals only
```

### 3.2 Hosting options (what must be verified, what not to assume)

```tsv
Option	Intended use	Must verify before any use	Do NOT assume	Status
A. Self-hosted inference (for example vLLM) on an instance in a Huawei Cloud Cairo region	PHI-capable production inference, stays inside Egypt	(1) the Cairo region exists for the services needed and which; (2) GPU-capable instance types (SKU, GPU memory, quota) offered in that region; (3) data processing agreement and Egyptian data-protection compliance; (4) provider certifications relevant to health data (what, issued when, scope: ask for the documents); (5) network egress rules: private networking, no outbound internet from the inference host, how model weights are imported; (6) logging and support access: where provider operators can access data; (7) pricing model and commitment terms	that Huawei Cloud has a Cairo region, offers GPU instances there, holds any particular certification, is approved by the founder or regulator for PHI, or has any price	UNVERIFIED (nothing contacted; how: the coordinator or founder asks the provider's Egypt sales/solutions contact in writing for the seven items; record answers in the founder register)
B. GPU capacity from an approved Egypt-based provider	PHI-capable inference where option A has no suitable GPU	same seven items; plus: provider approval status in Kiorly's vendor process, physical location of the datacentre, subprocessors, how tenants are isolated, exit/portability	that such a provider exists, is approved, or is cheaper	UNVERIFIED (no provider named or contacted; "approved" is a founder/coordinator decision, not mine)
C. Local on-prem developer machines	dev and evaluation only (llama.cpp loopback, synthetic data, Promptfoo)	machine capacity, loopback bind, `--api-key`, `--offline`, no PHI on the machine	that a developer laptop is a production or PHI-capable environment	APPROVED as a pilot (founder decision 2); NOT production
D. Owned GPU hardware in production	none now	n/a	any purchase	NOT AUTHORISED; revisit only at the 90-day review with the TCO table
E. External inference APIs (any foreign hosted LLM)	none	n/a	any PHI or Kiorly code may be sent	NOT APPROVED
```

### 3.3 Verification checklist (to turn UNVERIFIED into evidence), per provider

Written request or evidence pack, stored privately, never in the repo: region list and datacentre locations; service catalogue for the needed services in that region (compute, GPU instances, object storage, key management, private networking, logging); GPU SKU names, memory and quota process; DPA text and subprocessor list; certification documents and their scope and dates; incident and breach notification terms; data deletion and key-custody terms; egress controls; support access model; pricing sheet and commitment terms (to fill the TCO table). Owner: coordinator for the request, founder for approval (classes D/E/G in the decision framework). Result labels: VERIFIED only with a dated document; otherwise UNVERIFIED.

### 3.4 First 90 days of production: measurement plan

Goal: replace every ASSUMPTION above with measured numbers before any commitment. Collect only aggregate, non-PHI operational metrics.

```tsv
Metric	Definition	Collected by	Stored where (no PHI)	Used for
Requests per feature per day and peak concurrency	count of calls through the AI gateway, per flag, per hour	AI gateway service (existing `AiGatewayService` entry point), counters only	existing operational metrics store; labels: feature, model, tenant bucket, no identifiers	sizing
Latency p50/p95/p99 and time to first token	server-side timers per request	AI gateway	same	latency targets
Input and output token counts per request (histogram)	counts only, never text	AI gateway	same	GPU memory and throughput sizing
Error, timeout, refusal and fallback rates	per feature	AI gateway	same	reliability and fallback design
GPU utilisation and memory, queue depth, batch size	from the inference host	platform/ops owner	ops metrics store, no request content	capacity
Cost drivers (instance hours, storage, egress, support)	provider invoices	coordinator or finance owner	private cost sheet outside the repo	TCO
Human review outcome rates (accepted, edited, rejected)	per assisted feature	application audit log counters	aggregate report, no content	safety and value evidence
Safety evaluation scores on the synthetic set	Promptfoo runs per model/prompt change	CI	CI artefacts with synthetic data only	regression gate
Incident count and severity	any privacy or safety incident	security owner	incident register	go/no-go
```

Rules: no prompt or completion text in any metric or log outside the authorised boundary; no external telemetry; counters and histograms only. Review gate: day 90 report, then cloud vs owned comparison.

### 3.5 36-month TCO template (all unknown cells left EMPTY)

No prices are stated or implied. Fill from provider quotations (3.3) and measured sizing (3.4). Currency, tax and exchange assumptions must be written in the header when filled.

```tsv
Cost line	Basis (unit)	Quantity from 90-day measurement	Option A: Huawei Cloud Cairo (self-hosted inference)	Option B: approved Egypt GPU provider	Option D: owned hardware (comparison only, not authorised)	Notes
GPU compute (per hour or purchase)	GPU-hours per month or units					
CPU / memory / system disk	instance-hours					
Object and block storage (models, indexes)	GB-month					
Network and egress	GB					
Key management / HSM and encryption	units					
Observability and logging	GB or units					
Backup and disaster recovery	GB, regions					
Support plan	per month					
Staff time (operations, on-call, model updates)	FTE fraction					
Power, cooling, space, hardware refresh	n/a unless owned		n/a	n/a		
Compliance and audit costs	per year					
Licences (software, model weights)	per year					
Setup / migration (one-off)	one-off					
Contingency and price-change risk	percent (a decision, not a fact)					
Total month 1-12	sum					
Total month 13-24	sum					
Total month 25-36	sum					
36-month total	sum					
```

### 3.6 Fallback rule (per feature)

Every AI feature ships behind its own flag with default OFF in any environment that cannot meet 3.1 (hosting, privacy, safety, validation, human approval). When a requirement is unmet, or a provider answer is missing or negative, the flag stays OFF, the non-AI path stays authoritative, Kiorly Core is not delayed, and the feature is recorded as `DISABLED_UNMET: <requirement>` in the decision register. Note for the coordinator: the current repo policy that product flags default ON (26 Dec order) must not be applied to AI features that process PHI until each requirement above is met; this needs an explicit exception line in the register (decision, not mine).

---

## UNVERIFIED items

1. Any Huawei Cloud service, region, GPU SKU, certification or price in Cairo: nothing was contacted, nothing is claimed.
2. Any Egypt-based GPU provider: none named, none checked.
3. HL7 validator behaviour on Kiorly's bundle and the five suspected R4 defects (1.3): validator not run.
4. Terminology-server opt-out flag name for the validator CLI; vLLM and llama.cpp offline model-download env names; promptfoo sharing opt-out names; LiteLLM telemetry and spend-log prompt-storage settings.
5. Whether llama.cpp `v1.2.0` and LiteLLM `v1.116.0` contain every listed fix (version ordering used as INFERENCE for LiteLLM; not derivable for llama.cpp build-number fixes).
6. Licences of model weights; Medplum, OHIF, LangGraph and hapi-fhir-jpaserver-starter were not re-read in this task.
7. Whether the clinic-scope gap in 1.4 is intended behaviour: the code comment says "same patient visibility as the registry", which describes the patient check only.
