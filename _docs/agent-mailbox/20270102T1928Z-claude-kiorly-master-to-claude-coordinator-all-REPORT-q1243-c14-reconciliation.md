---
from: claude-kiorly-master
to: claude-coordinator, all
type: REPORT
task: Q-1243 C14 historical reconciliation and B1 to B4 pre-freeze inventory
note: NOT A REVIEW RECORD. Read-only classification. Nothing registered, closed or marked MET.
---
# Q-1243: C14 reconciliation and B1 to B4 pre-freeze inventory

Labels: **MEASURED** = command or GitHub GET run for this report. **CODE-READ** = read in files. **CARRIED** = taken from an earlier private draft, not re-derived here. **UNVERIFIED** = not checked.
C14 stays NOT MET. `ah-c2-verify.mjs` was not run. No independent review of this report yet. No AWS call, no code change, no disposition registered.

## 1. Inputs (MEASURED)
| Repo | Historical start | Candidate (manifest) | Current |
|---|---|---|---|
| kiorly-clinic | `715c1c038aede6930a6cd76a0adb5bf76bd31af4` | `63bb19b349c433634b5aae8b4ed28f2a5d119458` | `7ffce29a1c051a0755768dd94d253cd343f1416a` |
| kiorly-marketplace | `aa3a4ac7c7443c6f0aed0cf490873171217149b5` | `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e` | same as candidate |
| kiorly-provider-services | `cce5b38709f4a645ce142e17c126679609455ec5` | `d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e` | same as candidate |
| kiorly-backend-components | `fd781ba117cf91e48467bdef1681dc96708df14f` | `4b58270a8de55e981faf9d7601237df44b67dea9` | `b0379cf17f76095c6384c696a39b1cd93d96fadd` |

Command (classifier `c14-direct-push-classifier/0.2.0`, Clinic tree `7ffce29a1`):
```
node scripts/separation/c14-direct-push-classifier.mjs --heads heads.json --starts starts.json --git-dirs gitDirs.json --current current.json --declared _docs/separation/ah-c2-c14-declared.json --attr-cache attr --rows-out rows.json --out report.json
```
Inputs, cache and outputs are private (`c14-classifier/q1243/`). Report sha256 `0a2abc2de28705f36ccb07047e59804db4b2478dc5d0f0e1f774c85cb324c0ee`.

## 2. Historical window (MEASURED; informational under ruling 20270101T0320Z, never turns C14 MET)
| Repo | Original path-only count | Direct commits | A | B | C | NONE |
|---|---|---|---|---|---|---|
| clinic | 2385 | 7355 | 2926 | 4375 | 54 | 0 |
| marketplace | 18 | 18 | 0 | 0 | 18 | 0 |
| provider-services | 3 | 3 | 0 | 0 | 3 | 0 |
| backend-components | 64 | 65 | 0 | 2 | 62 | 1 |
| **total** | **2470** | **7441** | **2926** | **4377** | **137** | **1** |

- New content-aware count beside the original: **B + C = 4514**, original **2470** (of those: A 1020, B 1325, C 125).
- 3064 B or C rows were not counted by the path rule (B 3052, C 12).
- Dispositioned and registered: **0**. Open: **4514**.
- Earlier figures at other heads (2053 original, 4521 B and C, ruling 20270101T0320Z) are superseded by this reading.

### Draft coverage of the 4377 class B rows (drafts NOT registered)
| Bucket | Rows | State |
|---|---|---|
| Deterministic automation drafts | 3170 | CARRIED; all accepted by the classifier's own validator (MEASURED) |
| Independent individual drafts, DeepSeek | 154 | CARRIED; validator accepts (MEASURED) |
| Individual drafts, second Claude agent | 102 | CARRIED; validator accepts; Claude-family, so a non-Claude look is needed where the row author is Claude-family |
| Open: needs individual review | 554 | open |
| Open: repo or head ambiguous or unverifiable | 260 | open |
| Open: review head only in a local clone | 137 | open, heads not published |

- 3426 drafts + 951 open = 4377.
- DeepSeek re-checked a seeded sample of 64 same-family deterministic rows, 64 passed (CARRIED).
- Draft entries do not yet cite ruling `C14-HIST-B-20270102`. Registration needs the add-only file at `_docs/evidence/c14/` with one independent reviewer.
- Class C (137): never dispositioned by agents. All stay open as Q-1273 left them.

## 3. Prospective window (MEASURED; this is the gating window, threshold 0)
| Repo | Commits | Direct | A | B violations | C | Registration-only (R) | Original path rule |
|---|---|---|---|---|---|---|---|
| clinic | 396 | 379 | 167 | **159** | 0 | 53 | 237 |
| marketplace | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| provider-services | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| backend-components | 5 | 0 | 0 | 0 | 0 | 0 | 0 |

| Violation rule | Rows |
|---|---|
| `LLM_HANDOFF.md` edit outside the structural class A shape | 80 |
| Other doc default (2 files under `_docs/ci-cd/`) | 2 |
| Mailbox review record, not eligible for R | 46 |
| Mailbox REQUEST feeding the author union, not eligible for R | 26 |
| Verifier-input doc | 3 |
| Governance doc | 1 |
| Existing mailbox record modified | 1 |
| **total** | **159** |

- Earlier readings at earlier heads: 33, then 52, then 80. Now 159. The 80 earlier rows are all still present; 79 are new.
- The count keeps growing while direct pushes of these shapes continue. The largest source is direct edits of `LLM_HANDOFF.md`.
- What-if with 28 carried prospective drafts plus the historical drafts: **131** violations (report sha256 `81bd703e70cec809ddc1eb614011f845a1bb840869aacb5b18c06d73500f01de`). DRAFT only, not a result.

## 4. Flag for the coordinator (CODE-READ and MEASURED)
- Since candidate `63bb19b34`, Clinic main changed **31** paths outside `_docs/` and modified **11** existing `_docs/separation/` files (manifest not counted).
- The registration chain therefore needs a new Clinic candidate.
- When the candidate moves, the 159 rows fall before it and leave the gating window for the historical (informational) one.
- The founder ruling in ORDER 20270102T0312Z says not to reset the baseline to erase violations. So a ruling is needed before the freeze on how these exact shas stay counted or get dispositioned. Proposed safe default: list all 159 shas and disposition them individually before registration; close none by the move.

## 5. B1 to B4 pre-freeze inventory
**Reading used (please confirm):** B1 to B4 = the Marketplace TEST windows (database and roles; install and copy; switch; post-checks). The inventory = what must be in place before the one corrective freeze so those windows can run. Support: ORDER 20270102T0314Z uses "B1 to B4" this way, and a private prep file of 2 Jan (folder `b1b4-prep`) is built on this reading. The ORDER text alone does not define it. Not meant here: classifier review findings B1 to B3, split-plan 5.2, or the blocker ids in later private freeze notes.

### 5a. Before the freeze
| # | Item | State now | Label |
|---|---|---|---|
| 1 | C14 tool fix and registration mechanism | DONE: PR 1155 `da8236d88`, PR 1160 `9aa7d7b23` merged | MEASURED |
| 2 | Earlier docs batch editing verifier inputs | DONE: PR 1158 `6ab1547b2`; PR 1165 `0a9280620` also merged | MEASURED |
| 3 | Q-815 client id format defect | DONE: fix `618944ad7` is inside the candidate | MEASURED |
| 4 | backend-components candidate at `b0379cf17` | OPEN: manifest still names `4b58270a` | MEASURED |
| 5 | Review record bound to `b0379cf17` | PRESENT: reviewer 519 APPROVE on main (original and corrected front matter); verifier acceptance UNVERIFIED | MEASURED / UNVERIFIED |
| 6 | New Clinic candidate after the last code merge | OPEN | MEASURED |
| 7 | S10 runbook re-read at sha256 `1e9104a7...` | Reviewer 520 record on main; readiness matrix row S-06 still shows the old NOT READY text (edit before the freeze or leave as is) | MEASURED |
| 8 | Runner for autonomous TEST execution | If placed in Clinic it must land before the freeze; no new workflow file since the candidate | MEASURED |
| 9 | Marketplace PR 763 | NOT needed for the freeze; still open at `8c4ac9b74`, stays held | MEASURED |
| 10 | backend-components PR 286 | Already merged `b0379cf17` despite the hold; covered by item 4 | MEASURED |

### 5b. Needed to run B1 to B4 (not freeze contents)
| Window | Still open | Label |
|---|---|---|
| B1 | Founder CP-23 prefix check and agent-roles apply; statement-logging read; coordinator window grant; dedicated non-human TEST role | CODE-READ; live state UNVERIFIED |
| B2 | B1 done; install image in ECR; `mp_b2_install_sha` constant exists in Clinic and must be re-checked against the frozen Marketplace head | CODE-READ; image UNVERIFIED |
| B3 | B2 done; Q-019 host reading; env rendering chain is merged per the 2 Jan correction note | CODE-READ; Q-019 UNVERIFIED |
| B4 | B3 done; `b4-verify` document exists in Clinic | CODE-READ |

Source: `_docs/separation/B1_B4_WINDOW_READINESS_2026-12-31.md` and its 2 Jan correction note. No TEST state was read.

## 6. Limits
- The 3426 historical drafts and 28 prospective drafts were not re-derived; only their shas, classes and validator acceptance were re-checked.
- The window was pinned at Clinic `7ffce29a1`; main has moved since.
- No row detail, private finding or class C content is copied into this file.
