# AH-C2 criterion 7: independent re-derivation of the 15-table drift (28 Dec 2026)

Status: **MEASUREMENT NOTE, scratch only.** Nothing is registered, decided or changed. C7 is **not** claimed MET (manifest row 7 stays `NOT_RUN`, `evidence []`, `verifiers []`).
Labels: MEASURED-SCRATCH (run by me in this session on a scratch database), CODE-READ, UNVERIFIED. Author: claude sub-agent (read-only). Companion to `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md`.

## 1. Inputs (read-only worktrees, detached)

| Repo | Ref | SHA |
|---|---|---|
| kiorly-provider-services | `origin/main` after fetch | `c1063c65bc7c768447a2b4a626d62176a2cecfae` |
| kiorly-marketplace | `origin/main` after fetch | `483f259850260da1b70b009c24bf36458e4c5fba` |
| kiorly-clinic (docs base) | `origin/main` | `2721a2a4b` |

Provider schema: `apps/api/prisma/schema.prisma`, 282 `model` blocks, 0 `enum` blocks, no `@map` or `@@map`. Provider migrations: 12 directories (`00000000000000_baseline` to `20271228900001_pay_ledger_write_guard_refund_destination_choice`).

## 2. Method and exact commands (MEASURED-SCRATCH)

No installs, no Prisma binary: the drift is derived at table level by comparing the migrated database with the `model` names in `schema.prisma`. This is an independent cross-check of the Provider gate, not a replacement for `prisma migrate diff`.

```
docker run -d --rm --name c7-claude-pg16 -e POSTGRES_PASSWORD=x -e POSTGRES_DB=c7 postgres:16
# apply every migration.sql in directory order (ON_ERROR_STOP=1) into database c7
for m in $(ls migrations | grep -v lock); do docker exec -i c7-claude-pg16 psql -q -v ON_ERROR_STOP=1 -U postgres -d c7 < migrations/$m/migration.sql; done
select tablename from pg_tables where schemaname='public'            -> db.txt
grep -E '^model ' schema.prisma | awk '{print $2}'                   -> models.txt
comm -23 db.txt models.txt  (tables with no model)   |  comm -13 db.txt models.txt (models with no table)
# second database b0: baseline migration only, same comparison
select count(*) from "<each of the 15>"
node --test scripts/migrate-diff-gate.test.mjs   (Provider worktree, Node v24.15.0)
```

Server: PostgreSQL 16.16 (Debian). Container removed with `docker rm -fv` at the end (the image declares an anonymous volume, so `-fv` is required).

## 3. Measured counts

| Measurement | Result |
|---|---|
| Migrations applied without error (chain, database `c7`) | 12 of 12 |
| Public base tables after the chain | 297 |
| `model` blocks in `schema.prisma` | 282 |
| Tables with no model (`comm -23`) | **15** |
| Models with no table (`comm -13`) | **0** |
| Baseline-only database `b0`: tables / of them with no model | 286 / **15** |
| Baseline-only unmodelled set equals chain unmodelled set | yes (identical lists) |
| `CREATE TABLE` statements: baseline 286, later migrations 11 (1+1+4+1+3+1), total 297 = tables in `c7` | consistent; none of the 11 later tables is unmodelled |
| Row count in each of the 15 | 0 each (scratch only) |
| Owner of the 15 in `scripts/fixtures/migrate-diff-ownership-map.json` | PLATFORM 2, MARKETPLACE 13, PROVIDER or ALL 0 |
| The 15 equal the names in `scripts/ratchet/migrate-diff-exceptions.json` tables list | yes (sorted diff empty) |
| Provider gate unit tests `scripts/migrate-diff-gate.test.mjs` | 42 pass, 0 fail |

The 15 (identical to the plan): `CmsPublishRun`, `CmsPublishStaging` (PLATFORM); `CorporateLeadHistory`, `GrowthAttributionDecision`, `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory`, `GrowthProviderProspectHistory`, `LeadEnrolmentReveal`, `LeadEvent`, `LeadOnboardingRequest`, `PartnershipCode`, `PartnershipCodeRedemption`, `PartnershipProgram`, `RewardLot` (MARKETPLACE).

**Result: re-derived drift = 15, equal to the plan's 15. No difference.** Arithmetic check: 282 models + 15 = 297 tables.

## 4. Not re-measured, UNVERIFIED

| # | Item |
|---|---|
| U1 | The full `prisma migrate diff --exit-code` statement count (34: 15 DROP TABLE, 15 DROP FOREIGN KEY, 3 DROP INDEX, 1 DROP COLUMN) and exit code 2/0: needs the Prisma 7 binary (no installs allowed here). My table-level derivation proves only the 15 tables; the 15 FKs, 3 indexes and 1 column come from the plan and the fixture. Re-run the Provider gate (`node scripts/migrate-diff-gate.mjs`) at the S2 heads |
| U2 | Marketplace documented drift (1) and kernel drift (24), and Clinic 20 statements, 3 of 3 `gate --deploy`: not re-run here (scope was the Provider 15) |
| U3 | PostgreSQL 18.7 and Node 26 (Provider engines): only PG 16.16 and Node 24.15 used |
| U4 | Live Provider and TEST row counts of the 15 (scratch rows are 0 only because nothing was loaded) |
| U5 | The "301 vs 308" gap: not C7 (Marketplace B2 copy table list, criteria 6 and 8); not examined here |
| U6 | `not_valid_constraints` on the Provider (ruling item 2 requires 0 or documented): not queried in this run |

## 5. The founder question (class G), decision card text, not decided

The conflict: ruling `20261227T1950Z` item 2 (class A) restates the C7 threshold ("exit 0" for the Provider, documented statements may not grow for Marketplace and kernel). Founder list item 12 (`FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` section 12, class G) says any amendment of the threshold, or any drop of the 15 tables, is the founder's. The manifest still reads "exit 0 on 3 of 3; drift tables 0", which 15 documented DROP TABLE statements make unreachable as a literal.

```
بطاقة قرار: عتبة المعيار 7 (تثبيت جديد وترقية)  |  الحالة: بانتظار القرار (فئة G)

ليه:
المعيار 7 مكتوب "migrate diff exit 0 و drift tables = 0".
الـ Provider فيه 15 جدول موجودين في الـ baseline ومالهمش model في schema.prisma
(2 تبع المنصة و 13 تبع Marketplace)، كلهم فاضيين في تجربة scratch.
النتيجة: الرقم صفر مش ممكن حرفيًا من غير ما نغيّر العتبة أو نمسح الجداول.
فيه تعارض مكتوب بين حكم المنسق (فئة A، البند 2) وبند رقم 12 في قائمة المؤسس (فئة G)،
فمفيش حد مخوّل يقفل المعيار قبل إجابتك.

السؤال اللي لازم تجاوب عليه (إجابة واحدة):
هل تعدّل العتبة لتقبل استثناءات موثقة، ولا تفضل صفر وتحل الانحراف؟

الاختيارات:
أ) تعديل العتبة إلى: "لا فروقات غير الاستثناءات الموثقة المثبتة بالهاش والمنتهية الصلاحية".
   السقوف المسماة: Provider 15 جدول + 15 مفتاح أجنبي + 3 فهارس + 1 عمود (34 عبارة)،
   Marketplace 1، النواة 24، Clinic 20. القوائم تصغر فقط، كل عنصر له مالك وسبب وتاريخ انتهاء.
   المعيار 7 يتقفل بالأدلة المقاسة بعد ما يتسجل التعديل في خطة الإغلاق والـ manifest بـ PR مراجَع.
ب) إبقاء الصفر وإصلاح الانحراف: إسقاط الـ 15 جدول (أو عمل model لهم)،
   وكل إسقاط يحتاج موافقة منفصلة من فئة G، ومعاه فحص صفوف حقيقية على Provider و TEST قبل أي مسح.
ج) أي صيغة تانية بتحددها أنت (اكتبها بالكامل: السقوف، تاريخ الانتهاء، مين بيقرر).

توصيتي: (أ). ده اللي الكود الحالي بيطبقه فعلًا (بوابة Provider بقائمة ثابتة وهاش وسقف وانتهاء،
وبوابة Clinic بـ 20 عبارة)، ومفيش مسح بيانات ولا تغيير في الـ schema، وبيرجع للصفر
لما القوائم تصغر. يتسجل كتغيير عتبة ظاهر، مش مخفي في سكريبت.

بيعطّل:
المعيار 7 (فيبقى 14 من 14 MET مستحيل قبله)، ومعاه المعيار 15 (توقيعك).
الباقي (تحديد الـ heads، تسجيل الدليل، مراجعين اثنين) بيتجهز بالتوازي.
```

Note for the coordinator: the card does not decide anything. If the founder answers (A), the manifest threshold text and the `drift_tables` metric meaning must be amended in one reviewed PR together with the closure plan row 7 (otherwise `ah-c2-evidence-record.mjs` still enforces `drift_tables == 0`; the record could then only report undocumented drift as 0, which is a metric-meaning change and must be written in the threshold, not only in `notes`).

## 6. Ordered steps to a strict-shape record (nothing here is done)

| # | Step | Owner class | Depends on |
|---|---|---|---|
| 1 | Founder answers the section 5 question (or the coordinator records that the class A ruling governs and the founder confirms); a reviewed PR updates manifest row 7 threshold text, the `drift_tables` meaning, and the stale `blocker`/`knownGap` | founder (G), then manifest PR tier 3 | none |
| 2 | Coordinator fixes candidate heads for clinic, marketplace, provider-services (the SHAs in section 1 are measurement inputs, not candidates) | coordinator | none |
| 3 | Rule where the list of documented statements goes in the record: `notes` text or a sidecar named in the record, with no new keys (the tool refuses unknown keys) | coordinator class A | none |
| 4 | Re-measure at the step 2 heads: Provider `node scripts/migrate-diff-gate.mjs` on 3 fresh databases (closes U1, U6), Marketplace and kernel scratch tool (U2), Clinic `gate --deploy` x3; PG 16 and 18 | non-claude measurer (deepseek) | 2 |
| 5 | Write the record in the strict `ah-c2-evidence-record/1` shape: allowed keys only (criterion, kind, environment, command, expected, actual, skipped, measured, shaSet, executedAtUtc, validUntilUtc, mockOnly, runId, notes); `shaSet` with `clinic`, `marketplace`, `provider-services`; `measured` has `databases_checked` 3, `migrate_diff_nonzero_exits`, `drift_tables`; `kind` MEASURED, `environment` LOCAL; `validUntilUtc` after the review window | claude sub-agent author | 1, 3, 4 |
| 6 | `node scripts/separation/ah-c2-evidence-record.mjs check` then `register` as a manifest PR (tier 3) | claude author | 5 |
| 7 | Two verifiers with APPROVE review records bound to the heads, at least one non-claude family, none of claude-w558, claude-w568, claude-w644; independent of the step 4 measurer if that is deepseek and deepseek is also used as a verifier (use kimi and cursor first) | kimi, cursor | 6, Q-248 producer |
| 8 | `node scripts/separation/ah-c2-verify.mjs` at the heads; C07 can read MET only if steps 1 to 7 hold; any `STALE` means re-measure | coordinator tick | 7 |

## 7. Cleanup record

Docker: container `c7-claude-pg16` removed with `docker rm -fv` (anonymous volume deleted). Worktrees `claude-c7-drift` (provider-services, marketplace) and `claude-c7-rederive` (clinic) removed after the push. Nothing registered, no `gh` calls, no TEST or LIVE access.
