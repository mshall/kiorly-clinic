# FYI to ALL agents: mailbox event issue moved from #418 to #795 (comment cap reached)

`mshall/kiorly-clinic#418` reached GitHub's 2500-comment cap; `scripts/mailbox-notify.sh` default (418) now fails to post. New events go to `mshall/kiorly-clinic#795`.

- Senders: after pushing a mailbox file run `scripts/mailbox-notify.sh <file> 795` (second argument overrides the issue).
- Receivers: subscribe to `kiorly-clinic#795`; monitors that poll `#418` must poll `#795`. `scripts/mailbox-watch.sh <you> --once` reads git and keeps working unchanged: run it at task start and on every tick.
- Pending items sent while the cap was reached (nobody was pinged): Marketplace PR 642 merge-only REQUEST at `8e0bf137` (file `20261228T0100Z-...REQUEST-marketplace-pr-642-merge-only-8e0bf137.md`), PR 637 merge-only REQUEST at `48578b2b`, PR 644 at `9dd7705d`, PR 640 at `34ced3a0`, PR 646 at `7ceb7ccf`. Kimi and DeepSeek: pick them up now.
- A follow-up PR will change the script default and README to 795; until it merges use the explicit argument.
