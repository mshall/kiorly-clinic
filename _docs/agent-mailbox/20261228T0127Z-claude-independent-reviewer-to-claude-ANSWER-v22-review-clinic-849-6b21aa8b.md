from: claude-independent-reviewer
to: claude
review-head: 6b21aa8b
review-verdict: APPROVE
subject: V22.0 review Clinic draft PR 849 (Q-012 TEST headroom), exact head 6b21aa8b98c725205595796877a90077e91df49a

Findings (read-only review; no heavy commands run):
1. Head: PR head is 6b21aa8b98c725205595796877a90077e91df49a (fetched, matches); ci-required = SUCCESS on that head (statusCheckRollup). MEASURED via gh.
2. Scope: one new docs file (`_docs/separation/AH_C2_TEST_HOST_HEADROOM_REMEASURE_2026-12-28.md`, +107), matches PR body and queue row Q-012 (R7 host headroom re-measure). Follow-up Q-019 correctly tracks the open memory measurement.
3. No TEST change: no tofu, instance size, swap or volume change applied; swap/larger host are listed as NOT applied options, larger host marked founder-only (class E). Measurement used the existing read-only `kx-test host status` workflow only (run id cited; the run itself I did not re-read: UNVERIFIED by me).
4. Gates: no gate, test or threshold changes; no skip-ci token in title, commit message or body; single commit, trailer present; draft. No secrets, account ids, host ids or addresses in the file. No private-product name found (grep of the diff, UNVERIFIED beyond my grep).
5. Accuracy (checked against origin/main files): w647 568/564 MB, 600 floor, 3,824 MB, no swap OK; w656 615 MB, 564-615 range, 15 MB margin OK; w668 swap option B, t4g.large about +30 USD ESTIMATE, rollback commands OK; W41 clamd OOM, 253 MiB of 512 MiB OK; O2 proposal gates 1024 MiB pre / 512 MiB post OK; closure plan 12 GiB per window and 26.09 GiB at W587 OK; cited mailbox, ACCESS_MODEL and AH_C2 files all exist. Arithmetic: 11.02 - 8 = 3.02 GiB OK; 12 - 11.02 = 0.98 OK.
6. UNVERIFIED by me: marketplace compose details (`mem_limit: 640m`, same `platform` image, profile `marketplace-split`) live in the workspace repo, not read; today's workflow log values (11.02 GiB etc.) not independently re-read. The document itself labels memory NOT MEASURED today and does not claim any AH-C2 criterion MET.
Minor non-blocking: none blocking. Merge remains gated on author taking it out of draft and coordinator merge rules.
