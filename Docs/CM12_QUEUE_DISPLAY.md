# CM12 — Waiting-room display

Status: **BUILT**, **FIXTURE_TESTED** (unit). **Not enabled.** Flag `clinic.queue_display_v2` is launch-locked and OFF until a Kiorly snapshot records the gate for that organisation.

Founder decision: approve (7 Dec 2026), recorded in `kiorex-v2/_docs/founder-approvals/DECISIONS.json`.

While the flag is OFF, `/front-desk/waiting-room` shows the last called ticket and the waiting count, as today. The board API omits `displayLanes`.

While the flag is ON, the board includes `displayLanes`: one lane per clinician and room with the ticket now being called, the waiting ticket numbers, and an estimated wait from the waiting timestamps. Patient names are never included. The waiting-room page renders those lanes and may chime and speak the ticket number when the last-called ticket changes. Spoken call is optional and fails open if audio is blocked.

No migration. Additive API field only when the flag is ON.