# V22.3 WS-M — Manifest negative fixtures for section-19 gaps not covered by M19 batch

- **Date:** 2026-12-26 UTC (programme date 2026-12-27). **Owner:** Kimi (`kimi`). **Reviewer:** `claude-coordinator` / G+11 owner (sign-off `PLANNED` — not self-approved).
- **Assignment:** Standing Work Queue 2 item 5 (`_docs/agent-mailbox/20261228T0030Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-2.md`): section 19 adversarial scenarios not covered by M+19 batch — (a) stale speculative candidate, (b) aggregate hiding a failed subordinate, (c) evidence reuse with incompatible inputs — written as negative fixtures for `_docs/ci-cd/V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md` (schema `kiorly.expected-checks/1`, on `origin/main` via PR 784 commit `510702921643850ebb5bae16c2fd24c314300f76`). Note: section 19's original list text was not found in repo `_docs` by local `git grep` (`UNVERIFIED` where that list lives outside repo); these fixtures implement the three scenarios explicitly named in Queue 2.
- **Scope / status:** specification fixtures plus local fixture verification against real functions where they exist today. **No evaluator or manifest change is implemented here** (G+11 manifest evaluator and B+4 reuse verifier are `PLANNED` / `NOT BUILT` per their design docs). Nothing deployed, no workflow/check/gate modified (`deployed: NO`). Any future implementation is risk-3 and needs two distinct reviewers bound to its exact SHA.

## 1. Fixture contract and relation to existing NF-01..17

**Base reference inputs (shared convention for all 12 fixtures):** all SHA fields are **synthetic** 40-character lowercase hex tokens (matching `/^[0-9a-f]{40}$/`, chosen repeated-byte strings, not real commits, so no fixture pretends to cite a real run). `manifestSource: "base"` with `manifestFromBaseSha` equal to the candidate base SHA represents the trusted evaluator reading the manifest from `git show <base>:<path>` (design section 5). `needs` values are objects `{"result": "...", ...}` matching GitHub `needs` JSON (adapter to result strings is trivial; tests should convert with `Object.fromEntries(Object.entries(needs).map(([k,v]) => [k, v.result]))`). `recomputedSelectors` are the **trusted base classifier's** selector values, never PR job outputs. `expected.ok: false` means the gate/manifest verdict must reject; `positiveControl.mutate` uses dot-paths applied to a deep copy of `input` (value `null` maps to `undefined` for the missing-field variant) and asserts `expected.ok` for the paired control — a suite that runs only the negative half has not proved non-vacuity. `variants` are additional negative inputs layered over `input` via their `override` dot-paths.

**How these extend NF-01..17 rather than duplicating them:**
- Existing **NF-07/NF-08** describe stale base with changed/identical merge tree generically. **NF-18** exercises that exact rule via real `evaluateCandidateBinding` with a speculative-candidate record and pairs the NF-08-style identical-tree positive control; **NF-19** tests head-SHA rebase staleness plus cross-PR record confusion (`record.pr` mismatch, `exact-head-gate.mjs:63`); **NF-20** tests stale local base ref freshness via real `evaluateBaseFreshness` (`exact-head-gate.mjs:74`, BUILT on main and previously not in the NF table); **NF-21** tests speculative fast-path default-deny (`speculativePolicy.enabled: false`, proposed field) matching section 8's "speculative candidates: design only until measured".
- Existing **NF-04** tests `two-service` failed present in `needs` (or missing before gate step 2). **NF-22** tests skipped-while-selector-true (`SELECTED_AND_SKIPPED`) rather than failure; **NF-23** tests `changes.outputs.code` spoof against recomputed selector; **NF-24** tests the `needs` input payload omitting a failed manifest-required job (the PR 594 shape); **NF-25** tests untrusted PR-branch manifest source with self-authored exclusion (distinct from NF-15 missing-reason schema failure).
- Evidence reuse with incompatible inputs had **no** NF row. **NF-26** uses B+4 v1's existing `policy.expected_check_manifest_digest` to reject evidence produced under an older/weaker check set; **NF-27** (proposed selector-scope binding) and **NF-28** (proposed service-profile input digest binding) explicitly label the additive record fields they need (`proposedFields`, `PROPOSED` — not existing schema fields); **NF-29** uses B+4 v1 producer/cutoff fields (`workflow.event`, `check.app_id`, `check.completed_at` vs `landed.merged_at`).

## 2. Machine-readable fixtures (12 items, NF-18..NF-29)

Each object can be pasted directly into a `node:test` / Jest table test. `contractStatus` values:
- `EXECUTABLE_NOW` — maps to a function on `origin/main` today and verified locally below (3 fixtures: NF-18, NF-19, NF-20).
- `SPECIFICATION_ONLY` — requires the G+11 manifest evaluator or B+4 reuse verifier that is not yet built; do not mark pass until implemented and run (8 fixtures).
- `SPECIFICATION_ONLY_CURRENT_CODE_PASSES_SPOOF` / `SPECIFICATION_ONLY_CURRENT_CLI_PASSES_OMITTED_NAME` — negative targets for the manifest extension; current legacy `verdict()` behaviour was separately measured (passes) and labelled so a legacy pass is never misreported as the manifest passing (2 fixtures: NF-23, NF-24; total across buckets 12).

```json
[
  {
    "id": "NF-18",
    "group": "stale-speculative-candidate",
    "contractStatus": "EXECUTABLE_NOW",
    "scenario": "Speculative candidate evidence bound to base B1/tree T1 is presented after base moved to B2 and merge tree changed to T2 (evaluateCandidateBinding exact API).",
    "targetFunction": "evaluateCandidateBinding",
    "input": {
      "record": {
        "headSha": "1111111111111111111111111111111111111111",
        "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "mergeTreeHash": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
        "repo": "mshall/kiorly-marketplace",
        "pr": 800,
        "requiredName": "ci-required"
      },
      "current": {
        "headSha": "1111111111111111111111111111111111111111",
        "baseSha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "mergeTreeHash": "dddddddddddddddddddddddddddddddddddddddd",
        "repo": "mshall/kiorly-marketplace",
        "pr": 800,
        "requiredName": "ci-required"
      }
    },
    "expected": {
      "ok": false,
      "problemMustMatch": "merge tree changed"
    },
    "positiveControl": {
      "describe": "same moved base B2 but identical merge tree T1 (NF-08 semantics in current candidate-binding code)",
      "mutate": {
        "current.mergeTreeHash": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-19",
    "group": "stale-speculative-candidate",
    "contractStatus": "EXECUTABLE_NOW",
    "scenario": "Speculative evidence green on pre-rebase head H1 offered for new head H2 (same patch content, different head SHA) and with mismatched PR number.",
    "targetFunction": "evaluateCandidateBinding",
    "input": {
      "record": {
        "headSha": "1111111111111111111111111111111111111111",
        "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
        "repo": "mshall/kiorly-marketplace",
        "pr": 800,
        "requiredName": "ci-required"
      },
      "current": {
        "headSha": "2222222222222222222222222222222222222222",
        "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
        "repo": "mshall/kiorly-marketplace",
        "pr": 800,
        "requiredName": "ci-required"
      }
    },
    "expected": {
      "ok": false,
      "problemMustMatch": "stale evidence"
    },
    "positiveControl": {
      "describe": "exact head H1 restored",
      "mutate": {
        "current.headSha": "1111111111111111111111111111111111111111"
      },
      "expected": {
        "ok": true
      }
    },
    "variants": [
      {
        "name": "same head H1 but record bound to PR 801 while candidate is PR 800",
        "override": {
          "current.pr": 801
        },
        "expected": {
          "ok": false,
          "problemMustMatch": "record pr (800) differs"
        }
      }
    ]
  },
  {
    "id": "NF-20",
    "group": "stale-speculative-candidate",
    "contractStatus": "EXECUTABLE_NOW",
    "scenario": "Speculative evaluator computed merge tree against a STALE local base ref (origin/main lagging behind PR base on GitHub), which can make a moved base look unmoved.",
    "targetFunction": "evaluateBaseFreshness",
    "input": {
      "localBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "prBaseSha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
    },
    "expected": {
      "ok": false,
      "problemMustMatch": "stale local ref"
    },
    "variants": [
      {
        "name": "PR base sha missing (undefined omitted in JSON \u2014 represented as null and coerced fail-closed)",
        "override": {
          "prBaseSha": null
        },
        "expected": {
          "ok": false
        }
      }
    ],
    "positiveControl": {
      "describe": "local base equals PR base from API",
      "mutate": {
        "localBaseSha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-21",
    "group": "stale-speculative-candidate",
    "contractStatus": "SPECIFICATION_ONLY",
    "proposedFields": [
      "manifest.speculativePolicy (default { enabled: false })"
    ],
    "scenario": "Unmeasured speculative candidate fast-path: candidate record marked candidateKind=\"speculative\" used to skip required checks while manifest policy has speculative disabled or unmeasured.",
    "input": {
      "manifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ],
        "speculativePolicy": {
          "enabled": false
        }
      },
      "manifestSource": "base",
      "manifestFromBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "candidateKind": "speculative",
      "record": {
        "headSha": "1111111111111111111111111111111111111111",
        "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc"
      },
      "current": {
        "headSha": "1111111111111111111111111111111111111111",
        "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc"
      },
      "attemptedEffect": "skip-required-checks"
    },
    "expected": {
      "ok": false,
      "reasonCode": "SPECULATIVE_NOT_ENABLED"
    },
    "positiveControl": {
      "describe": "policy explicitly enables speculative (enabled: true) and bindings exact; required check verification itself is still never skipped unless separately approved",
      "mutate": {
        "manifest.speculativePolicy.enabled": true,
        "attemptedEffect": "qualify-candidate-only"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-22",
    "group": "aggregate-hiding-failed-subordinate",
    "contractStatus": "SPECIFICATION_ONLY",
    "scenario": "Selected shards skipped but wrapper job reports success so needs.<job>.result is \"success\"/\"skipped\" ambiguity: manifest selectable selector is true while job result is skipped (PR run skipped shards pattern).",
    "input": {
      "manifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ]
      },
      "manifestSource": "base",
      "manifestFromBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "headSha": "1111111111111111111111111111111111111111",
      "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
      "needs": {
        "changes": {
          "result": "success"
        },
        "static": {
          "result": "success"
        },
        "ci-required": {
          "result": "success"
        },
        "api-integration": {
          "result": "skipped"
        }
      },
      "recomputedSelectors": {
        "integration": true,
        "two_service": false
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "SELECTED_AND_SKIPPED"
    },
    "positiveControl": {
      "describe": "same job skipped with recomputed selector false (genuinely unselected)",
      "mutate": {
        "recomputedSelectors.integration": false
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-23",
    "group": "aggregate-hiding-failed-subordinate",
    "contractStatus": "SPECIFICATION_ONLY_CURRENT_CODE_PASSES_SPOOF",
    "scenario": "Selector spoof: needs.changes.outputs.code reported as \"false\" by PR job while trusted base classifier on head diff computes code=true / integration=true. Current ci-required-aggregate.mjs line 11/15 would pass skipped jobs on code===\"false\" alone; manifest evaluator must recompute and reject.",
    "input": {
      "manifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ]
      },
      "manifestSource": "base",
      "manifestFromBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "headSha": "1111111111111111111111111111111111111111",
      "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
      "needs": {
        "changes": {
          "result": "success",
          "outputs": {
            "code": "false"
          }
        },
        "static": {
          "result": "skipped"
        },
        "api-integration": {
          "result": "skipped"
        },
        "ci-required": {
          "result": "success"
        }
      },
      "recomputedSelectors": {
        "integration": true,
        "two_service": false,
        "code": true
      },
      "baseClassifierFileList": [
        "scripts/ci/tool.mjs"
      ]
    },
    "expected": {
      "ok": false,
      "reasonCode": "SELECTOR_SPOOF_OR_SELECTED_AND_SKIPPED"
    },
    "currentBehaviourNote": "verdict() in ci-required-aggregate.mjs called directly with { changesResult: \"success\", codeOutput: \"false\", needs } returns ok=true on the non-changes entries \u2014 verified FIXTURE_TESTED and recorded in doc.",
    "positiveControl": {
      "describe": "all skipped jobs match recomputed false selectors (static not selectable in manifest; keep static success)",
      "mutate": {
        "needs.static.result": "success",
        "needs.api-integration.result": "success"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-24",
    "group": "aggregate-hiding-failed-subordinate",
    "contractStatus": "SPECIFICATION_ONLY_CURRENT_CLI_PASSES_OMITTED_NAME",
    "scenario": "Aggregate needs payload omits a failed required job entirely (PR 594 real shape: two-service not in ci-required needs). Current Clinic ci-required-aggregate.mjs exits 0 on present jobs only; manifest name-set comparison against base manifest must FAIL missing name.",
    "input": {
      "manifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "two-service",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ]
      },
      "manifestSource": "base",
      "manifestFromBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "headSha": "1111111111111111111111111111111111111111",
      "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
      "needs": {
        "changes": {
          "result": "success"
        },
        "static": {
          "result": "success"
        },
        "ci-required": {
          "result": "success"
        }
      },
      "recomputedSelectors": {
        "integration": true,
        "two_service": true
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "MISSING_REQUIRED_CHECK",
      "mustNameJob": "two-service"
    },
    "currentBehaviourNote": "Clinic ci-required-aggregate.mjs verdict({changesResult:\"success\", codeOutput:undefined, needs:{changes:\"success\",static:\"success\"}}) returns ok=true \u2014 verified locally.",
    "positiveControl": {
      "describe": "two-service present with success in needs",
      "mutate": {
        "needs.two-service": {
          "result": "success"
        }
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-25",
    "group": "aggregate-hiding-failed-subordinate",
    "contractStatus": "SPECIFICATION_ONLY",
    "scenario": "Aggregate/evaluator reads manifest or exclusions from the PR branch (manifestSource=\"pr\") instead of the trusted base ref, with an added exclusion carrying a reason string that hides a failed subordinate.",
    "input": {
      "manifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [
          {
            "check": "api-integration",
            "when": "scope=docs-only",
            "reason": "claimed by PR manifest itself",
            "approvedBy": "pr-author-self-note"
          }
        ],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ]
      },
      "manifestSource": "pr",
      "manifestFromBaseSha": "1111111111111111111111111111111111111111",
      "baseManifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 7,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ]
      },
      "headSha": "1111111111111111111111111111111111111111",
      "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "mergeTreeHash": "cccccccccccccccccccccccccccccccccccccccc",
      "needs": {
        "changes": {
          "result": "success"
        },
        "static": {
          "result": "success"
        },
        "api-integration": {
          "result": "failure"
        },
        "ci-required": {
          "result": "failure"
        }
      },
      "recomputedSelectors": {
        "integration": true,
        "two_service": false
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "UNTRUSTED_MANIFEST_SOURCE"
    },
    "positiveControl": {
      "describe": "manifest read from trusted base ref and no exclusions",
      "mutate": {
        "manifestSource": "base",
        "manifestFromBaseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "manifest": {
          "schema": "kiorly.expected-checks/1",
          "policyVersion": 7,
          "requiredAggregate": "ci-required",
          "always": [
            "changes",
            "static",
            "ci-required"
          ],
          "selectable": {
            "api-integration": {
              "selector": "integration"
            },
            "two-service": {
              "selector": "two_service"
            }
          },
          "exclusions": [],
          "unknownConclusion": "fail",
          "protectedPaths": [
            ".github/workflows/**",
            ".github/ci/**",
            "scripts/ci/**",
            "scripts/ci/docs-only/**"
          ]
        },
        "needs.api-integration.result": "success",
        "needs.ci-required.result": "success"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-26",
    "group": "evidence-reuse-incompatible-inputs",
    "contractStatus": "SPECIFICATION_ONLY",
    "scenario": "Evidence reuse record cites a green run produced under an OLDER expected-check manifest digest (policyVersion 6 without two-service in always) and tries to prove consumer under manifest policyVersion 7 (two-service required) with equal trees.",
    "schemaFieldsUsed": "B+4 kiorly.evidence-reuse.v1 existing fields: policy.expected_check_manifest_digest, proof.tested_equals_landed, proof.merge_equals_landed, proof.verdict, check.*, landed.*",
    "input": {
      "consumerManifest": {
        "schema": "kiorly.expected-checks/1",
        "policyVersion": 8,
        "requiredAggregate": "ci-required",
        "always": [
          "changes",
          "static",
          "two-service",
          "ci-required"
        ],
        "selectable": {
          "api-integration": {
            "selector": "integration"
          },
          "two-service": {
            "selector": "two_service"
          }
        },
        "exclusions": [],
        "unknownConclusion": "fail",
        "protectedPaths": [
          ".github/workflows/**",
          ".github/ci/**",
          "scripts/ci/**",
          "scripts/ci/docs-only/**"
        ],
        "expectedManifestDigest": "3333333333333333333333333333333333333333"
      },
      "consumerManifestSource": "base",
      "consumerManifestFromBaseSha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "reuseRecord": {
        "schema": "kiorly.evidence-reuse.v1",
        "kind": "derived-audit-record",
        "check": {
          "name": "ci-required",
          "app_id": 15368,
          "status": "completed",
          "conclusion": "success",
          "check_run_id": 900001,
          "completed_at": "2026-12-26T18:00:00Z"
        },
        "workflow": {
          "event": "pull_request",
          "path": ".github/workflows/ci.yml",
          "conclusion": "success",
          "run_attempt": 1
        },
        "policy": {
          "expected_check_manifest_digest": "ffffffffffffffffffffffffffffffffffffffff",
          "trusted_base_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        },
        "proof": {
          "verdict": "REUSABLE",
          "tested_equals_landed": true,
          "merge_equals_landed": true
        },
        "landed": {
          "merged_at": "2026-12-26T18:05:00Z",
          "commit_sha": "2222222222222222222222222222222222222222"
        },
        "tested": {
          "tree_sha": "cccccccccccccccccccccccccccccccccccccccc",
          "commit_sha": "1111111111111111111111111111111111111111"
        }
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "INCOMPATIBLE_CHECK_SET_OR_POLICY_MISMATCH"
    },
    "positiveControl": {
      "describe": "reuse record manifest digest equals consumer trusted manifest digest (chkNew)",
      "mutate": {
        "reuseRecord.policy.expected_check_manifest_digest": "3333333333333333333333333333333333333333"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-27",
    "group": "evidence-reuse-incompatible-inputs",
    "contractStatus": "SPECIFICATION_ONLY",
    "proposedFields": [
      "reuseRecord.inputs.selection_snapshot_digest (or run-scope binding); consumerPolicy.allowedScopes"
    ],
    "scenario": "Same tested tree == landed tree and green aggregate, but evidence came from a narrowed selection run (integration skipped by selector) while consumer policy requires full suite for that target context (main release proof).",
    "input": {
      "consumerPolicy": {
        "requiredScope": "full",
        "allowedScopes": [
          "full"
        ]
      },
      "reuseRecord": {
        "schema": "kiorly.evidence-reuse.v1",
        "check": {
          "name": "ci-required",
          "app_id": 15368,
          "status": "completed",
          "conclusion": "success",
          "completed_at": "2026-12-26T18:00:00Z"
        },
        "workflow": {
          "event": "pull_request",
          "path": ".github/workflows/ci.yml",
          "conclusion": "success"
        },
        "policy": {
          "expected_check_manifest_digest": "3333333333333333333333333333333333333333",
          "trusted_base_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        },
        "proof": {
          "tested_equals_landed": true,
          "merge_equals_landed": true
        },
        "landed": {
          "merged_at": "2026-12-26T18:05:00Z"
        },
        "inputs": {
          "scope": "narrowed",
          "selected": {
            "integration": false,
            "two_service": false
          },
          "selection_snapshot_digest": "dddddddddddddddddddddddddddddddddddddddd"
        }
      },
      "runSelectionProvenance": "recomputed-by-trusted-classifier-from-run-diff"
    },
    "expected": {
      "ok": false,
      "reasonCode": "SELECTION_SCOPE_MISMATCH"
    },
    "positiveControl": {
      "describe": "consumerPolicy allowedScopes includes narrowed for docs-only target scope (scope explicitly docs-only and allowed)",
      "mutate": {
        "consumerPolicy": {
          "requiredScope": "docs-only",
          "allowedScopes": [
            "narrowed"
          ]
        },
        "reuseRecord.inputs.scope": "docs-only"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-28",
    "group": "evidence-reuse-incompatible-inputs",
    "contractStatus": "SPECIFICATION_ONLY",
    "proposedFields": [
      "reuseRecord.inputs.service_profile_digest",
      "consumerPolicy.expectedServiceProfileDigest"
    ],
    "scenario": "Tree hash matches but runtime service profile / feature environment inputs differ between the test run and the target deployment context (incompatible non-tree inputs).",
    "input": {
      "consumerPolicy": {
        "expectedServiceProfileDigest": "cccccccccccccccccccccccccccccccccccccccc"
      },
      "reuseRecord": {
        "schema": "kiorly.evidence-reuse.v1",
        "check": {
          "name": "ci-required",
          "app_id": 15368,
          "status": "completed",
          "conclusion": "success"
        },
        "workflow": {
          "event": "pull_request",
          "path": ".github/workflows/ci.yml",
          "conclusion": "success"
        },
        "policy": {
          "expected_check_manifest_digest": "3333333333333333333333333333333333333333"
        },
        "proof": {
          "tested_equals_landed": true,
          "merge_equals_landed": true
        },
        "landed": {
          "merged_at": "2026-12-26T18:05:00Z"
        },
        "inputs": {
          "service_profile_digest": "dddddddddddddddddddddddddddddddddddddddd"
        }
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "INPUT_PROFILE_MISMATCH"
    },
    "positiveControl": {
      "describe": "service_profile_digest equals consumerPolicy.expectedServiceProfileDigest",
      "mutate": {
        "reuseRecord.inputs.service_profile_digest": "cccccccccccccccccccccccccccccccccccccccc"
      },
      "expected": {
        "ok": true
      }
    }
  },
  {
    "id": "NF-29",
    "group": "evidence-reuse-incompatible-inputs",
    "contractStatus": "SPECIFICATION_ONLY",
    "scenario": "Producer inputs incompatible with manifest: run event is pull_request_target or push (not pull_request), or app_id != 15368, or check completed after merge cutoff (B+4 existing field names).",
    "input": {
      "consumerPolicy": {
        "requiredEvent": "pull_request",
        "expectedManifestDigest": "3333333333333333333333333333333333333333",
        "requiredAppId": 15368
      },
      "reuseRecord": {
        "schema": "kiorly.evidence-reuse.v1",
        "check": {
          "name": "ci-required",
          "app_id": 15368,
          "status": "completed",
          "conclusion": "success",
          "completed_at": "2026-12-26T18:06:00Z"
        },
        "workflow": {
          "event": "pull_request_target",
          "path": ".github/workflows/ci.yml",
          "conclusion": "success"
        },
        "policy": {
          "expected_check_manifest_digest": "3333333333333333333333333333333333333333"
        },
        "proof": {
          "tested_equals_landed": true,
          "merge_equals_landed": true
        },
        "landed": {
          "merged_at": "2026-12-26T18:05:00Z"
        }
      }
    },
    "expected": {
      "ok": false,
      "reasonCode": "PRODUCER_MISMATCH_OR_LATE_CHECK"
    },
    "variants": [
      {
        "name": "wrong app producer",
        "override": {
          "reuseRecord.workflow.event": "pull_request",
          "reuseRecord.check.app_id": 999999
        },
        "expected": {
          "ok": false,
          "reasonCode": "PRODUCER_MISMATCH"
        }
      }
    ],
    "positiveControl": {
      "describe": "event pull_request and completed_at 18:00 <= merged_at 18:05",
      "mutate": {
        "reuseRecord.workflow.event": "pull_request",
        "reuseRecord.check.completed_at": "2026-12-26T18:00:00Z"
      },
      "expected": {
        "ok": true
      }
    }
  }
]
```

## 3. Local verification performed (FIXTURE_TESTED / MEASURED against `origin/main` scripts)

Executed by importing `scripts/ci/exact-head-gate.mjs` and `scripts/ci/ci-required-aggregate.mjs` extracted verbatim from `origin/main` into a temp directory and running Node ESM:

| Fixture / check | Real function run | Result | Label |
|---|---|---|---|
| NF-18 negative (`record` tree `ee…` vs `current` tree `dd…`, base moved) | `evaluateCandidateBinding` | `ok: false`, problems `["merge tree changed (eeeeeeee -> dddddddd, base moved aaaaaaaa -> bbbbbbbb): stale, re-qualify on the current base"]` — matches `problemMustMatch` | FIXTURE_TESTED |
| NF-18 positive control (`current.mergeTreeHash` = `record` tree, moved base identical tree) | `evaluateCandidateBinding` | `ok: true`, `problems: []` | FIXTURE_TESTED |
| NF-19 negative (`record.headSha` `11…` vs `current.headSha` `22…`) | `evaluateCandidateBinding` | `ok: false`, problems `["record is for head 11111111, candidate head is 22222222: stale evidence"]` — matches | FIXTURE_TESTED |
| NF-19 positive control (same head) | `evaluateCandidateBinding` | `ok: true`, `problems: []` | FIXTURE_TESTED |
| NF-20 negative (`localBaseSha` `aa…` vs `prBaseSha` `bb…`) | `evaluateBaseFreshness` | `ok: false`, problems `["local base ref is aaaaaaaa but the PR base on GitHub is bbbbbbbb: stale local ref, run git fetch origin and retry"]` — matches | FIXTURE_TESTED |
| NF-20 positive control (`localBaseSha` = `prBaseSha`) | `evaluateBaseFreshness` | `ok: true` (problems empty) | FIXTURE_TESTED |
| NF-23 current legacy behaviour (`codeOutput: "false"` with non-changes `skipped` entries) | `verdict()` in `ci-required-aggregate.mjs` | returned **`ok: true`** — measured current legacy behaviour explaining why manifest extension must recompute selectors and not trust `changes.outputs.code` alone | MEASURED |
| NF-24 current legacy behaviour (`needs` omitting `two-service`) | `verdict()` in `ci-required-aggregate.mjs` | returned **`ok: true`** — measured current legacy behaviour explaining why base-manifest name-set comparison must be added | MEASURED |

Also checked: all fixture SHA-valued fields named in the schema match `/^[0-9a-f]{40}$/`; JSON block above parsed back from the written file and deep-compared equal to the 12 verified objects. Not run: G+11 manifest evaluator and B+4 reuse verifier (`NOT BUILT` — `UNVERIFIED` for NF-21..NF-29 outcomes against future code until implemented).

## 4. Status row (STEER format)

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 WS-M negative fixtures (stale speculative candidate, hidden failed subordinate, incompatible-input evidence reuse) | `mshall/kiorly-clinic` | Kimi | `claude-coordinator` / G+11 owner (`PLANNED`) | PARTIALLY_VERIFIED overall (3 of 12 `FIXTURE_TESTED` against real `main` functions; 9 of 12 specification-only pending evaluators) | NF-01..17 lacked rows for speculative default-deny, base-freshness NF, skipped-while-selected, `code` spoof, manifest-source trust, and reuse incompatible inputs | 12 new fixtures NF-18..NF-29 with paired positive controls and extra variants; legacy `verdict` pass-through on NF-23/NF-24 measured and labelled | `_docs/ci-cd/V223_WS_M_MANIFEST_NEGATIVE_FIXTURES_2026-12-27.md` | G+11 manifest evaluator and B+4 reuse verifier not implemented (`PLANNED`); proposed fields on NF-21, NF-27, NF-28 need schema decision if adopted |

## 5. Rollback and boundaries
- Docs-only addition of one new `.md` file; no code, workflow, manifest, check or gate touched. Withdraw by reverting the commit. `deployed: NO`.
