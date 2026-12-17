# V2 qualification results (generated)

Everything is synthetic and local unless stated. Labels: GENERATED (streamed, digested), GENERATED_SAMPLE (every Nth record), LOADED (in-process Maps, not a database), QUERIED (in-process lookups), SUSTAINED (not run), MODELED (arithmetic, never a pass).

## Dataset tiers

| Tier | Patients / providers | GENERATED | Digest (sha256, first 16) | LOADED | QUERIED P50/P95/P99 ms | Failures / access violations | SUSTAINED | MODELED |
|---|---|---|---|---|---|---|---|---|
| t10k | 10000 / 100 | GENERATED PASS | bae6e4a898088756 | PASS | 0.0009 / 0.0016 / 0.0025 | 0 / 0 | UNVERIFIED | MODELED: 5 MB index |
| t100k | 100000 / 1000 | GENERATED PASS | 21fe945c421f1efe | PASS | 0.0018 / 0.0029 / 0.0041 | 0 / 0 | UNVERIFIED | MODELED: 31 MB index |
| t1m | 1000000 / 10000 | GENERATED PASS | 30f8556a7ac289e3 | NOT_RUN (preflight: loading 1000000 exceeds 100000) | not run | n/a | UNVERIFIED | MODELED: 700 MB index |
| t10m | 10000000 / 100000 | GENERATED_SAMPLE PASS (1000000 of 10000000) | e09fd52ea09a0718 | NOT_RUN (preflight: t10m is never loaded locally (modeled only)) | not run | n/a | UNVERIFIED | MODELED: 7000 MB index |

Not measured (UNVERIFIED, need the hosted stack): queue lag, index freshness, database contention, hosted P99, cost in currency (no price inputs supplied). Spend of these runs: 0 (local only). The disk rule (10 GB free to proceed, stop under 8 GB) and a 120 s runtime cap are enforced by `lib/preflight.mjs`; nothing was written to disk by the dataset runs.

Before/after comparison: `node tools/passport-qualify/v2/scale-run.mjs --compare before.json after.json` refuses unless dataset digest and query seed are equal.

## Synthetic suite A-G

| Suite | Steps | ENGINE/MODEL layers passing | Overall (weakest layer) |
|---|---|---|---|
| A | 6 | 6/6 | UNVERIFIED |
| B | 5 | 5/5 | UNVERIFIED |
| C | 3 | 3/3 | UNVERIFIED |
| D | 5 | 5/5 | UNVERIFIED |
| E | 3 | 3/3 | UNVERIFIED |
| F | 6 | 6/6 | UNVERIFIED |
| G | 3 | 3/3 | UNVERIFIED |

Overall is UNVERIFIED because every step also has a PRODUCT layer (owner rows) and several a HOSTED layer that this tool does not execute. MODEL means the reference invariants in `lib/authority-model.mjs`: a specification the product must match, not product evidence.

### Step detail

- A/A1 UNVERIFIED: guest pharmacy receipt imported, no account activated [ENGINE PASS, PRODUCT UNVERIFIED]
- A/A2 UNVERIFIED: Passport activation links the receipt after affirmative confirmation [ENGINE PASS, PRODUCT UNVERIFIED]
- A/A3 UNVERIFIED: lab registration with the same identity reuses the person, separate namespace [ENGINE PASS, PRODUCT UNVERIFIED]
- A/A4 UNVERIFIED: released result: clinician with grant reads, reception cannot [MODEL PASS, PRODUCT UNVERIFIED]
- A/A5 UNVERIFIED: revocation removes clinician access [MODEL PASS, PRODUCT UNVERIFIED]
- A/A6 UNVERIFIED: voluntary Marketplace enrollment without a new registration (Marketplace disabled first: engine has no marketplace dependency) [ENGINE PASS, PRODUCT UNVERIFIED]
- B/B1 UNVERIFIED: two sites register concurrently; same number in different tenants stays separate; a duplicate in the same tenant is rejected [ENGINE PASS, PRODUCT UNVERIFIED]
- B/B2 UNVERIFIED: one person with 50 local files, no silent copy [ENGINE PASS, PRODUCT UNVERIFIED]
- B/B3 UNVERIFIED: shared family number alone cannot claim a sensitive record [ENGINE PASS, PRODUCT UNVERIFIED]
- B/B4 UNVERIFIED: incorrect match then unmerge leaves no residual link [ENGINE PASS, PRODUCT UNVERIFIED]
- B/B5 UNVERIFIED: verified recovery rebinds the account without keeping the old binding active [ENGINE PASS, PRODUCT UNVERIFIED]
- C/C1 UNVERIFIED: two guardians hold independent authority; revoking one leaves the other valid [ENGINE PASS, PRODUCT UNVERIFIED]
- C/C2 UNVERIFIED: payer can pay but has no medical access [ENGINE PASS, PRODUCT UNVERIFIED]
- C/C3 UNVERIFIED: lost device and new phone: recovery rebinds the same person with a recovery reference [ENGINE PASS, PRODUCT UNVERIFIED]
- D/D1 UNVERIFIED: withdrawal during viewing stops the next retrieval [MODEL PASS, PRODUCT UNVERIFIED]
- D/D2 UNVERIFIED: an existing download is not claimed as recalled [MODEL PASS, PRODUCT UNVERIFIED]
- D/D3 UNVERIFIED: expired QR refused; queued delivery rechecks consent; no new view after withdrawal [MODEL PASS, PRODUCT UNVERIFIED]
- D/D4 UNVERIFIED: amended result: retrieval returns the current version, history kept [MODEL PASS, PRODUCT UNVERIFIED]
- D/D5 UNVERIFIED: offline resume re-evaluates authority on reconnect (never assumes grant) [MODEL PASS, PRODUCT UNVERIFIED]
- E/E1 UNVERIFIED: clinician departure removes access, keeps authorship, moves no patient list [MODEL PASS, PRODUCT UNVERIFIED]
- E/E2 UNVERIFIED: facility closure keeps custody; no transfer without patient request [MODEL PASS, PRODUCT UNVERIFIED]
- E/E3 UNVERIFIED: market move: cross-border transfer needs explicit request AND market policy (none in this work) [MODEL PASS, PRODUCT UNVERIFIED]
- F/F1 UNVERIFIED: ten-session package: 3 redeemed + 2 held gives 5 available, 7 unused including holds [MODEL PASS, PRODUCT UNVERIFIED]
- F/F2 UNVERIFIED: final entitlement race: exactly one winner [MODEL PASS, PRODUCT UNVERIFIED]
- F/F3 UNVERIFIED: duplicate payment charges once; repeated refund notification applies once; refund cannot exceed paid; no balance drift [MODEL PASS, PRODUCT UNVERIFIED]
- F/F4 UNVERIFIED: refund never reopens redeemed units [MODEL PASS, PRODUCT UNVERIFIED]
- F/F5 UNVERIFIED: outage during registration then retry creates no duplicate [ENGINE PASS, PRODUCT UNVERIFIED]
- F/F6 UNVERIFIED: language switch while linking and Marketplace pause with outstanding appointments [PRODUCT UNVERIFIED, HOSTED UNVERIFIED]
- G/G1 UNVERIFIED: restore without the authoritative revocation log fails closed (serves nothing) [MODEL PASS, PRODUCT UNVERIFIED, HOSTED UNVERIFIED]
- G/G2 UNVERIFIED: restore with a log older than required also fails closed [MODEL PASS, PRODUCT UNVERIFIED]
- G/G3 UNVERIFIED: restore with the latest revocations reopens only still-valid grants [MODEL PASS, PRODUCT UNVERIFIED]
