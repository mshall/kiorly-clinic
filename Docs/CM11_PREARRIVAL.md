# CM11 — Pre-arrival e-check-in

Status: **BUILT**, **FIXTURE_TESTED** (unit + integration). **Not enabled.** Flag `clinic.prearrival_checkin` is launch-locked and OFF until a Kiorly snapshot records the gate for that organisation.

Founder decision: approve (7 Dec 2026), recorded in `kiorex-v2/_docs/founder-approvals/DECISIONS.json`.

While the flag is OFF, appointment reminders are unchanged and both the staff list and the public link refuse. While it is ON, the 24-hour reminder includes one secret link. The patient can confirm their name and phone, sign consent with a typed name, and mark that they are on the way. Open digital forms (only if `clinic.digital_forms` is also on) stay on their own links; the desk sees that they are still due. Nothing cancels or checks in the visit. The paper and desk check-in paths stay.

The raw token is stored encrypted. The public page shows the first name and the last four digits of the phone, not the national id.
