# Arabic missing-placeholder inventory (W592-K7, 26 Dec 2026)

Status: **DOCS ONLY, inventory and routing.** Zero catalogue strings were edited and `_docs/i18n-fr-es/placeholder-ratchet-baseline.json` (and `scripts/i18n-placeholder-ratchet.mjs` itself) was NOT touched. No status is marked reviewed or approved. All strings below come from public repository locale JSON files (synthetic/product UI copy, no patient data, no secrets).

Labels: MEASURED (command run in this session, exact output stated), CODE-READ (file or line read on Clinic `origin/main`), UNVERIFIED (not observed here).

## 1. Source pins and read-only script runs

- Clinic `origin/main` commit at re-verification time: `feceefac9c41a23937638c539017bd1d4f017d38` (re-verified in this PR branch worktree; locale git blobs identical to earlier measurement — `git diff` on `apps/web/src/locales/` between earlier pin and `feceefac9c41a23937638c539017bd1d4f017d38` is empty). All 35 rows re-checked cell-by-cell against the fresh ratchet JSON and `git show` raw JSON: 35/35 exact match on Arabic key, English `referenceKey`, English source string, Arabic target string and absent token.
- Locale file git blobs on `origin/main` (identical to the working-tree files read by the script): `apps/web/src/locales/en.json` blob `fc43f7d3669727beebc03e706449df3650cb43e0`; `apps/web/src/locales/ar.json` blob `7475de5e12ed05fa39a10e38c63eedf5477c08a8`.
- Script `scripts/i18n-placeholder-ratchet.mjs` blob `7539577a2c8a3e5db0a3ac8a855053f0b8723e45` (merged by Clinic PR 706).
- Commands run read-only from a clean Clinic working tree (`node scripts/i18n-placeholder-ratchet.mjs --json` twice, outputs redirected to two separate `/tmp` files):
  - Run 1 exit code: `0` (`verdict.ok: true`, `verdict.errors: []`, `verdict.unbaselined: []`; the 1 extra placeholder on `ar` is `nurse.safety.timerHelp` token `prompt`, already in baseline — class F, NOT in the missing set and NOT touched here).
  - Run 2 exit code: `0`. Byte comparison `cmp -s` between run 1 and run 2: exit `0` (identical). Both files have SHA-256 `0bd140a81d872c4306536d24293e25efe884a287133dea111c22f124377675b6`.
  - Script design is read-only (CODE-READ lines 28 to 36 usage, line 470 `git show` for siblings, line 495 `readFileSync` for Clinic locales; no `writeFile` or `appendFile` anywhere in the file — verified by grep).

## 2. Count 35 reproduced by two independent methods

1. **Ratchet JSON output (method 1, MEASURED):** summing `len(locales['ar']['missing'])` across all 6 catalogues in `/tmp` JSON output gives `35` (`clinic-web` = `35`; `lab-web` = `0`, `pharmacy-web` = `0`, `radiology-web` = `0` target locales es only, `dental-web` = `0` target locales fr/es only, `passport-held` = `0` target locales fr/es only). Total `extra` across ar = `1` (the baselined `nurse.safety.timerHelp`).
2. **Independent Python flat-key/token recount on raw `en.json` and `ar.json` (method 2, MEASURED):** a standalone Python script (no import of the Node ratchet) recursively dot-flattened `en.json` and `ar.json`, extracted placeholder tokens from English and Arabic strings with its own brace-token regex, resolved plural-suffixed Arabic keys (`_zero`, `_one`, `_two` etc.) to the English reference key (exact key, else base key, else base `_other`), and took `English tokens - Arabic tokens`. Result: `python_miss_count= 35`, sorted `(key, token, referenceKey)` triples comparison against the ratchet's `clinic-web.ar.missing` -> `exact_match_with_ratchet_ar= True` (exact set equality, zero false positives and zero missing entries).
3. **Structural cross-checks (MEASURED):** all 35 entries are on catalogue `clinic-web`, locale `ar`, and every single one is missing the same token `count` (`token` histogram `{'count': 35}`). Suffix breakdown of the 35 Arabic keys: `_one` = 18, `_two` = 11, `_zero` = 6 (`18 + 11 + 6 = 35`). Surface group counts below sum to `35`.

## 3. Grouping by surface (11 surfaces, sum = 35)

| Surface prefix | Missing keys count | Suffix mix (key names in section 4) | Class F route |
|---|---|---|---|
| `credentialAlerts` | 2 | `_one` 1, `_two` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `encounters` | 2 | `_one` 1, `_two` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `enterpriseOrg` | 3 | `_one` 1, `_two` 1, `_zero` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `forms` | 6 | `_one` 2, `_two` 2, `_zero` 2 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `insuranceV2` | 2 | `_one` 2 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `kiorlyCom` | 5 | `_one` 2, `_two` 2, `_zero` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `licenceWarning` | 1 | `_one` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `noShowRisk` | 3 | `_one` 1, `_two` 1, `_zero` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `onboarding` | 3 | `_one` 1, `_two` 1, `_zero` 1 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `quality` | 4 | `_one` 2, `_two` 2 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| `visitPlans` | 4 | `_one` 4 | Class F — qualified human Arabic reviewer list (no string edit by agents) |
| **Total** | **35** | `_one` 18 + `_two` 11 + `_zero` 6 | **Class F group** |

## 4. Complete list of the 35 keys (catalogue, English pair, absent token)

Every row: catalogue `clinic-web` (locale `ar`), English pair = English reference key plus its current English source string, and the absent token (all `count`, written `{{count}}` in source syntax). The Arabic string is quoted for reviewer context only — this inventory proposes NO string edit.

| # | Catalogue | Arabic key | English reference key (English pair) | English source string | Arabic target string | Absent token |
|---|---|---|---|---|---|---|
| 1 | `clinic-web` | `credentialAlerts.daysLeft_one` | `credentialAlerts.daysLeft_one` | {{count}} day left | يوم واحد متبقٍ | `count` (`{{count}}`) |
| 2 | `clinic-web` | `credentialAlerts.daysLeft_two` | `credentialAlerts.daysLeft_other` | {{count}} days left | يومان متبقيان | `count` (`{{count}}`) |
| 3 | `clinic-web` | `encounters.rxRefillsChip_one` | `encounters.rxRefillsChip_one` | {{count}} refill | إعادة صرف واحدة | `count` (`{{count}}`) |
| 4 | `clinic-web` | `encounters.rxRefillsChip_two` | `encounters.rxRefillsChip` | {{count}} refills | إعادة صرف مرتان | `count` (`{{count}}`) |
| 5 | `clinic-web` | `enterpriseOrg.overview.nodeCount_one` | `enterpriseOrg.overview.nodeCount_one` | {{count}} structure node | عقدة واحدة في الهيكل | `count` (`{{count}}`) |
| 6 | `clinic-web` | `enterpriseOrg.overview.nodeCount_two` | `enterpriseOrg.overview.nodeCount_other` | {{count}} structure nodes | عقدتان في الهيكل | `count` (`{{count}}`) |
| 7 | `clinic-web` | `enterpriseOrg.overview.nodeCount_zero` | `enterpriseOrg.overview.nodeCount_other` | {{count}} structure nodes | لا توجد عقد في الهيكل | `count` (`{{count}}`) |
| 8 | `clinic-web` | `forms.changedSinceLast_one` | `forms.changedSinceLast_one` | {{count}} answer changed since the last time | تغيرت إجابة واحدة منذ المرة السابقة | `count` (`{{count}}`) |
| 9 | `clinic-web` | `forms.changedSinceLast_two` | `forms.changedSinceLast_other` | {{count}} answers changed since the last time | تغيرت إجابتان منذ المرة السابقة | `count` (`{{count}}`) |
| 10 | `clinic-web` | `forms.changedSinceLast_zero` | `forms.changedSinceLast_other` | {{count}} answers changed since the last time | لم تتغير أي إجابة | `count` (`{{count}}`) |
| 11 | `clinic-web` | `forms.missing_one` | `forms.missing_one` | {{count}} required answer missing | إجابة إجبارية واحدة ناقصة | `count` (`{{count}}`) |
| 12 | `clinic-web` | `forms.missing_two` | `forms.missing_other` | {{count}} required answers missing | إجابتان إجباريتان ناقصتان | `count` (`{{count}}`) |
| 13 | `clinic-web` | `forms.missing_zero` | `forms.missing_other` | {{count}} required answers missing | لا توجد إجابات ناقصة | `count` (`{{count}}`) |
| 14 | `clinic-web` | `insuranceV2.days_one` | `insuranceV2.days_one` | {{count}} day | يوم واحد | `count` (`{{count}}`) |
| 15 | `clinic-web` | `insuranceV2.uncoded_one` | `insuranceV2.uncoded_one` | {{count}} denial has no coded reason | رفض واحد بلا سبب مرمّز | `count` (`{{count}}`) |
| 16 | `clinic-web` | `kiorlyCom.params.days_one` | `kiorlyCom.params.days_one` | {{count}} day | يوم واحد | `count` (`{{count}}`) |
| 17 | `clinic-web` | `kiorlyCom.params.days_two` | `kiorlyCom.params.days_other` | {{count}} days | يومان | `count` (`{{count}}`) |
| 18 | `clinic-web` | `kiorlyCom.stmt.cashNote_one` | `kiorlyCom.stmt.cashNote_one` | {{count}} cash-paid visit in this month. | زيارة واحدة مدفوعة نقدًا في هذا الشهر. | `count` (`{{count}}`) |
| 19 | `clinic-web` | `kiorlyCom.stmt.cashNote_two` | `kiorlyCom.stmt.cashNote_other` | {{count}} cash-paid visits in this month. | زيارتان مدفوعتان نقدًا في هذا الشهر. | `count` (`{{count}}`) |
| 20 | `clinic-web` | `kiorlyCom.stmt.cashNote_zero` | `kiorlyCom.stmt.cashNote_other` | {{count}} cash-paid visits in this month. | لا توجد زيارات مدفوعة نقدًا في هذا الشهر. | `count` (`{{count}}`) |
| 21 | `clinic-web` | `licenceWarning.soon_one` | `licenceWarning.soon_one` | Your licence {{code}} (…{{last4}}) expires on {{date}}, in {{count}} day. | ينتهي ترخيصك {{code}} (…{{last4}}) في {{date}}، بعد يوم واحد. | `count` (`{{count}}`) |
| 22 | `clinic-web` | `noShowRisk.factor.PRIOR_NO_SHOWS_one` | `noShowRisk.factor.PRIOR_NO_SHOWS_one` | {{count}} previous no-show | حالة تغيّب سابقة واحدة | `count` (`{{count}}`) |
| 23 | `clinic-web` | `noShowRisk.factor.PRIOR_NO_SHOWS_two` | `noShowRisk.factor.PRIOR_NO_SHOWS_other` | {{count}} previous no-shows | حالتا تغيّب سابقتان | `count` (`{{count}}`) |
| 24 | `clinic-web` | `noShowRisk.factor.PRIOR_NO_SHOWS_zero` | `noShowRisk.factor.PRIOR_NO_SHOWS_other` | {{count}} previous no-shows | لا توجد حالات تغيّب سابقة | `count` (`{{count}}`) |
| 25 | `clinic-web` | `onboarding.autoDetect_one` | `onboarding.autoDetect` | {{count}} steps · detected automatically from your data, no ticking needed. | خطوة واحدة · تُكتشف تلقائيًا من بياناتك دون تحديد يدوي. | `count` (`{{count}}`) |
| 26 | `clinic-web` | `onboarding.autoDetect_two` | `onboarding.autoDetect` | {{count}} steps · detected automatically from your data, no ticking needed. | خطوتان · تُكتشف تلقائيًا من بياناتك دون تحديد يدوي. | `count` (`{{count}}`) |
| 27 | `clinic-web` | `onboarding.autoDetect_zero` | `onboarding.autoDetect` | {{count}} steps · detected automatically from your data, no ticking needed. | لا خطوات · تُكتشف تلقائيًا من بياناتك دون تحديد يدوي. | `count` (`{{count}}`) |
| 28 | `clinic-web` | `quality.fromKiorly_one` | `quality.fromKiorly_one` | {{count}} from the Kiorly survey | واحدة من استبيان كيورلي | `count` (`{{count}}`) |
| 29 | `clinic-web` | `quality.fromKiorly_two` | `quality.fromKiorly_other` | {{count}} from the Kiorly survey | اثنتان من استبيان كيورلي | `count` (`{{count}}`) |
| 30 | `clinic-web` | `quality.responses_one` | `quality.responses_one` | {{count}} answer | إجابة واحدة | `count` (`{{count}}`) |
| 31 | `clinic-web` | `quality.responses_two` | `quality.responses_other` | {{count}} answers | إجابتان | `count` (`{{count}}`) |
| 32 | `clinic-web` | `visitPlans.book_one` | `visitPlans.book_one` | Book {{count}} visit | حجز زيارة واحدة | `count` (`{{count}}`) |
| 33 | `clinic-web` | `visitPlans.booked_one` | `visitPlans.booked_one` | Plan booked with {{count}} visit | تم حجز الخطة بزيارة واحدة | `count` (`{{count}}`) |
| 34 | `clinic-web` | `visitPlans.perWeekN_one` | `visitPlans.perWeekN_one` | {{count}} visit a week | زيارة واحدة في الأسبوع | `count` (`{{count}}`) |
| 35 | `clinic-web` | `visitPlans.weekRule_one` | `visitPlans.weekRule_one` | At most {{count}} visit in each week of the plan. | زيارة واحدة كحد أقصى في كل أسبوع من الخطة. | `count` (`{{count}}`) |

## 5. Context for the class F reviewer (no action taken by this task)

- CODE-READ of `scripts/i18n-placeholder-ratchet.mjs` lines 11 to 15 and 28 to 36: missing placeholder tokens are explicitly informational and never fail the ratchet; the script header states that Arabic singular/dual plural forms legitimately omit `{{count}}` and that the prior review measured those as non-defects. That matches the observed structure here: all 35 entries are `_one` (18), `_two` (11) or `_zero` (6) plural forms whose English counterpart contains `{{count}}`.
- Because this is a grammatical plural-form convention question rather than an obvious string bug, this entire group of 35 keys is routed together to the **class F list** (qualified human Arabic language review; the same class F human-review bucket that owns qualified ar/fr/es review and the separately excluded class F Arabic nurse safety timer string `nurse.safety.timerHelp`). Reviewer decision options belong to class F only: confirm plural-form omission as accepted Arabic grammar policy (documenting why ratchet `missing` stays informational and baseline stays unchanged), or specify exact reviewed target strings in a future separately assigned task. No agent may edit these strings or add/remove baseline entries under this task.
- `[creative-tools]` non-UI i18n inventory: six creative MCPs considered and skipped (not design work); 0 calls, 0 credits. Private lookup cache not accessed.
