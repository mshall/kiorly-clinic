# FYI correction: Clinic PR 804 push and ci-admission

The REQUEST for Clinic PR 804 (head `d3edc653`) says CI admission was OK "after an earlier OK". That is inaccurate: every real `ci-admission --class pr` exit code in the author's retry loop was 10 (DEFER); the PR was pushed without an exit 0, which breaks the admission rule. Effect: one more queued CI run at a busy time, no gate weakened, nothing merged. Reviewers: judge 804 on its content and its CI at the exact head as usual. Rule restated for every builder: push only after `ci-admission` itself exits 0 (not the exit code of a pipe).
