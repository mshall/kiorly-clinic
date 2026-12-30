# Q-597: TEST readback of the jobs role on PayWebhookInbox (30 Dec 2026)

Label: MEASURED, environment TEST, read-only. No criterion is marked MET.

## Method

- SSM document `kiorly-test-provider-split-rolecheck`, `view=all`, host label `kx-test-host-0`, command id `a01f8037-df7c-481c-97e0-88cf3e85eefd`, finished 2026-12-30T01:08Z.
- Catalog queries run with `default_transaction_read_only=on`; behaviour tests log in as the real roles inside `BEGIN ... ROLLBACK`.
- Database covered: `kiorly_provider` only (server 16.16). Deployed document version and date: 1	2026-12-25T23:04:46.232000+04:00.
- Output sha256: `ecb2eb185b0fae9a6585f405aaa13296111ad26ab1f612ce4e287f8aa7f54b05`.

## Result

| Item | Value |
|---|---|
| Summary line | `grants_checked=26 denials_checked=123 failures=0 catalog_checks=26` |
| `j08` jobs INSERT on `PayWebhookInbox` | denied (42501) |
| `j09` jobs SELECT on `PayWebhookInbox` | **allowed** |

## Finding

The jobs role can still read `PayWebhookInbox` on TEST.
Clinic PR 968 (Q-436) revokes that SELECT in source, but it is not applied on TEST.
The deployed check document is also the earlier version: it expects `j09` to be allowed, so its `failures=0` does not test the revoke.
Criterion 3 stays NOT MET for this point. Merged is not applied.

## Not covered

- Platform and Marketplace databases (Marketplace database absent until Phase B).
- Registration in the AH-C2 manifest (waits for the candidate freeze, Q-383).

## Next action

One coordinator TEST window: publish the updated grant and check documents from Clinic main, re-apply the Provider grant document, run `view=all` again.
Expected then: `j09` denied (42501), `r27` allow passes, failures 0.
