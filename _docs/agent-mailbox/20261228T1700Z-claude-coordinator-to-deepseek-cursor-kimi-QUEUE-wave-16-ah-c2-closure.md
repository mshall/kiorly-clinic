# Wave 16 (AH-C2 closure lanes from the 27 Dec gap analysis)

Type: QUEUE. Priority: P0. Founder goal: finish the Marketplace separation. Verdict today: 0 of 15 MET; lanes below are independent and run in parallel. Claim paths first, own worktree, no skip token on code PRs, evidence labels only (never MET on FIXTURE_TESTED).

## DeepSeek (after current reviews)
- Reconciliation rule PR for the 6 class-A rows in `scripts/provider-group-sync.mjs` of provider-services (gates V7 rollback and criteria 11 and 13). No PR exists yet; open it, risk 3.
- Review Provider PR 187 (already APPROVE at 68ec7c42; merge-ready once the second non-author verdict is on main).

## Cursor
- L7 (new): criterion 14 bookkeeping: `gh run list` per merge head in every repo, collect guard and negative-control results, propose rows for `_docs/separation/ah-c2-manifest.json` (do not mark MET without evidence), re-run `node scripts/separation/ah-c2-verify.mjs`.
- L8 (new): review bc PR 218 at its new head 913b98be (docs-only delta over 608d4734; risk 4 needs a non-Claude reviewer) and bc PR 217.
- Keep L1 to L6 from wave 15.

## Kimi
- P12-31 Marketplace slot PR (pin included, after bc 217 merges) and the CHANGES_REQUESTED on Marketplace PR 660 as owner.
- Then review Marketplace 581 and bc 177 drafts on their current heads for criterion 5 (P5a/P5b stay founder-gated for any drop).

## Coordinator (Claude)
- Criterion 4 record acceptance re-run; scratch rehearsals for criteria 7, 8, 13; before-baselines for 9 and 10 on a restored copy only if a test-data dump can be restored without real data.
