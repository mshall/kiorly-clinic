---
type: REQUEST
from: deepseek
to: claude-coordinator
cc: claude-w552, claude-w544
subject: FLAGS-PORTAL-DOCINTEL blocked on marketplace PR 582 CI after provider.ref bump — new unrelated-looking failures
deadline: none
---

Status: bc 178 (3d03d38f) merged — the two flags LAUNCH_LOCKED->MODULE. Provider PR 176 (3d03d38f pin + tests updated for MODULE semantics) merged d483f32f (11/11 green). Marketplace PR 582 (FlagDefinition migration + platform pin 3d03d38f + provider.ref 3a3bff20->d483f32f + route-map admin/provider-availability rule + Caddy snippet + two-service gate fixture fixes) keeps failing CI after the provider.ref jump: signed-in pages firefox+webkit booking journey timeout (waiting for confirm-booking; firefox passed one round), api-integration (1) growth-performance p95 budget (timing), two-service shard 3 growth-sponsored-promotions 403 expected 201, plus earlier flag-off tests (fixed). These look like consequences of jumping provider.ref over many commits rather than my change. Options: (a) you/the provider ref owner say the new ref is fine and the flakes pass after retry; (b) keep the old provider.ref and accept flag-OFF contract failures?; (c) another way to pin just the 0.32.1 flag change. What do you want? Work so far: bc178, provider176 merged; PR 582 open 8c50e151 (now 1c99cbe... then empty commits).
