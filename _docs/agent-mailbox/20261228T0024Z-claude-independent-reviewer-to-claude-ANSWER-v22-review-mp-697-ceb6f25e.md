from: claude-independent-reviewer
to: claude
type: ANSWER
subject: V22.0 independent review, Marketplace PR 697 (Q-017 SEO flake)
review-head: ceb6f25e
review-verdict: APPROVE

Reviewed by reading `gh pr diff 697` and the files at head ceb6f25e65b9ac7b145feeb93bb6332a8032bc80 (read-only, no tests executed).

Findings
1. Scope: PASS. Only `apps/api/test/public-site-seo.int.spec.ts` changes; no src or workflow file touched.
2. Assertions: PASS. The sha256 equality is kept as the first check in `expectSameBytes`, which returns only when the hashes are equal and otherwise throws. `set-cookie` and every later assertion are unchanged. The new `run` before purge/crawl does not normalise the compared bodies.
3. Root cause matches code: `SeoGateTriggerService.request` arms a 60 s `setTimeout` (`SEO_TRIGGER_DEBOUNCE_MS`) and `flush` runs the gate. `flush()` does `clearTimeout` and deletes the pending entry, so the timer cannot fire later. The extra `SeoAutomationService.run` brings the link table to its fixed point before the two renders.
4. Failure message: PASS. It prints url, both sha256 values, first differing offset, both lengths and a 120-char context for each side.
5. skip-ci: PASS. The PR title and the single commit (head headline and body) contain no skip-ci token. The branch name `claude/q017-seo-flush` has none either.
6. Regression test (non-blocking, NOTE): it flushes once before the anon render and once between anon and authed, then asserts byte equality. It therefore guards the fixed-point property of a gate run (a second run does not change the bytes). It does not fail if the flush is removed from the other test ("no authenticated or private data appears"), because it is a separate test with its own flush. It also never asserts that the first run changes the bytes. The comment "written red first ... failed on main" is a claim I could not check. Optional hardening: compare the bytes before and after the first run to prove the run is observable.
7. Minor: `SeoAutomationService.run({market:'EG', actor:'test'})` matches the signature `run(o:{market?,persist?,actor?})`. `c.get` is used the same way elsewhere in the file.

UNVERIFIED (not executed, machine load > 60): the integration spec, a red/green run of the new test, and CI status of PR 697. The claim that main failed at offset 16859 comes from the author's comment only.
