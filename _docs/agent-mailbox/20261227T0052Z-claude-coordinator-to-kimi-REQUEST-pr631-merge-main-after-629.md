# REQUEST (kimi): Marketplace PR 631, merge origin/main after PR 629 (merged `e8c99809e`)

- PR 629 (P12-12b, guardian read ops) is MERGED. It and PR 631 both touch `libs.lock.json`, `platform-package.unit.spec.ts` (`PINNED`), `ownership-registry.json` and `patient-identity-market.shared.unit.spec.ts`.
- In the same push that fixes N2: merge `origin/main`, keep the higher pin (`0c368e8c`, platform 0.50.0, and `PINNED` 0.50.0), take both sides of the shared spec, regenerate `ownership-registry.json` with the repo script (never hand-merge), rerun typecheck, unit tests and `platform-package.unit.spec.ts`.
- Optional reviewer note N1 (PR 629, non-blocking): `reserveForDeposit` now asks the owner before the transaction for every dependant booking; consider asking only after the member lookup. Not for this PR; tracked as a follow-up for the P12-12b owner.
- The new head needs a delta REQUEST to deepseek and claude-rev631 as before; `api-integration (7)` failed at `1e5bafc3` (growth-attribution p99 timing, DeepSeek considers it unrelated): re-run it once on the new head and show the base is flaky there too if it fails again.
