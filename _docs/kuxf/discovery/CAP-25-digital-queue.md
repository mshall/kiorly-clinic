# CAP-25 Digital queue: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-20). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED, UNVERIFIED. Conventions: `README.md` here.

## 1. Decision summary
- **Reuse, do not rebuild.** The queue core already exists as `@kiorly/vertical-framework` `queue` (KVF 1.4) in the radiology repo, used by Radiology and Dental. KUXF adds only what is missing: a transport-neutral **patient-facing live position client** (`@kiorly/queue`, own semver) that consumes the existing board and position contracts.
- Build order position: 1 of 7 (pure, no device, concrete adopters). Kill switch `kuxf.queue`, Module, default ON, no gate named.
- Lab and Clinic keep their own queue implementations until their owners adopt the framework core; consolidation is an adoption task, not a KUXF deliverable, and nothing here touches `clinic.queue_display_v2` (launch-locked, not ours).

## 2. What exists today (CODE-READ)
| Where | What | Reuse decision |
|---|---|---|
| radiology `packages/vertical-framework/src/queue.ts` | states WAITING, CALLED, IN_PROGRESS, DONE, NO_SHOW, CANCELLED; `QUEUE_TRANSITIONS`, `rankWaiting` (priority, aging guard, arrival, number), `queuePosition`, `ticketLabel`, `averageMinutes`, `queueBoard` (labels and positions only), signed short-lived QR self check-in token bound to org, branch, visit | server core, consumed by pinned version; unchanged |
| dental, radiology `queue.ts`, `self-checkin.ts` | product wrappers over the core | unchanged |
| lab `modules/reception/queue.service.ts`, `QueueBoardPage.tsx` | own queue | adoption candidate, owner decision |
| clinic `apps/api/src/front-desk/queue-display.ts`, `queue-wait-estimate.ts`; flags `clinic.queue_display_v2` (launch-locked OFF), `patients.kiosk` | public waiting-room lanes (ticket, clinician, room, never a patient name); wait estimate | do not modify; client package must be able to read both shapes through an adapter |
| patient apps | no live queue position screen (registry: MIS) | the gap this capability fills |
| `@kiorly/notification-actions` (CAP-18, not built) | notification delivery contract | queue pushes use it when it exists; until then the app's existing push path |
Component repos searched: backend-components has no queue; ui-components has no queue widget. The framework's own rule "the queue orders the waiting room; it never gates a clinical step" is kept verbatim.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| A Live Activity stays active up to 8 hours then up to 4 more hours on the Lock Screen (12 total); `ActivityUIDismissalPolicy` controls removal | iOS | developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities | CONFIRMED |
| Static plus dynamic data, including push updates, are limited to a combined 4 KB | iOS | same | CONFIRMED |
| `NSSupportsLiveActivities` in Info.plist; users can disable Live Activities per app (`areActivitiesEnabled`) | iOS | same | CONFIRMED |
| Push headers `apns-push-type: liveactivity`, topic `<bundleID>.push-type.liveactivity`; priority 10 counts against an update budget, priority 5 does not; `NSSupportsLiveActivitiesFrequentUpdates` raises the budget but users can turn it off | iOS | .../activitykit/starting-and-updating-live-activities-with-activitykit-push-notifications | CONFIRMED |
| Push-to-start not available on iOS 17.1 and earlier; iOS 18+ supports channel-based updates | iOS | same | CONFIRMED |
| Live Activities minimum iOS 16.1 (updates by push 16.2); APNs payload 4 KB specifically; lock-screen privacy behaviour (`privacySensitive`) | iOS | pages read do not state them | UNVERIFIED |
| Android 16 (API 36) Live Updates: promoted ongoing notifications need `POST_PROMOTED_NOTIFICATIONS` and `setRequestPromotedOngoing`, ongoing, title, standard style families, no custom RemoteViews, not colorized; user can disable per app; OEM criteria may apply | Android | developer.android.com/develop/ui/views/notifications/live-update | CONFIRMED |
| Google frames Live Updates for navigation, calls, rideshare and delivery tracking; package tracking is called inappropriate; a queue wait is not named | Android | same | CONFIRMED (fit for queue UNVERIFIED) |
| FCM high priority tries immediate delivery, normal may be held in Doze; Doze suspends network and defers jobs/alarms; a foreground service must not be started just to avoid idle checks | Android | developer.android.com/training/monitoring-device-state/doze-standby; firebase.google.com FCM message priority | CONFIRMED |
| `EventSource` is one-way, auto-reconnects (`retry`, `id`); about 6 connections per domain over HTTP/1.1 shared across tabs, 100 streams over HTTP/2 | web | developer.mozilla.org Server-sent_events | CONFIRMED |
| Web Push needs a service worker; Baseline since March 2023; on iOS 16.4+ only for web apps added to the Home Screen, permission request after a user gesture | web | developer.mozilla.org Push_API; webkit.org/blog/13878 | CONFIRMED |
| `expo-notifications` documents Android channels; its page does not mention Live Activities (first 100k of 124k characters read) | Expo | docs.expo.dev/versions/latest/sdk/notifications | CONFIRMED (absence not fully checked) |
| iOS background fetch timing is not guaranteed | iOS | no official sentence found | UNVERIFIED |
| Huawei push and ongoing-notification behaviour | Huawei | not queried | UNVERIFIED |

## 4. Proposed shared-package API (interface only)
```ts
// Pure model: everything the patient screen needs, derived from the existing board contract (labels and positions only).
interface QueueView { ticketLabel: string; state: 'WAITING'|'CALLED'|'IN_PROGRESS'|'DONE'|'NO_SHOW'|'CANCELLED'; position: number | null;
                      estimatedWaitMinutes: number | null; station: string | null; asOf: string; freshness: 'live'|'stale'|'offline' }
deriveView(board: QueueBoard, ticketId: string, now: string, policy: { staleAfterSeconds: number }): QueueView | { status: 'not_in_queue' };
interface QueueTransport {                 // injected; one implementation per channel
  kind: 'sse' | 'poll' | 'push';
  subscribe(ticketId: string, onUpdate: (b: QueueBoard) => void): Unsubscribe;
}
createQueueClient(config: { transports: QueueTransport[]; killSwitch: () => boolean; backoff: BackoffPolicy /* CAP-05 */ }): {
  watch(ticketId: string): Watch | Unsupported;
}
interface LiveSurfacePort {                // optional native lock-screen surface
  availability(): Promise<'available' | 'disabled_by_user' | 'unsupported'>;
  start(view: LiveSurfaceContent): Promise<void>; update(view: LiveSurfaceContent): Promise<void>; end(): Promise<void>;
}
type LiveSurfaceContent = { ticketLabel: string; position: number | null; state: QueueView['state'] };   // closed shape: nothing else can be passed
```
`Unsupported` is the shared union (`platform`, `no_native_port`, `kill_switch`, `transport_unavailable`). The transport list degrades push, then SSE, then polling with the CAP-05 backoff; at the end of the list the answer is `offline` with the last known view and its `asOf`, never a silently stale "live" position.
Server side (REQUEST to the framework owner, additive): an authenticated patient endpoint returning the board slice for the patient's own ticket; the self check-in token remains the only way a visit enters the queue.

## 5. Kill switch
`kuxf.queue`, Module, default ON, no gate named. Off: the patient screen shows a static "ask the front desk" state; server queue and waiting-room display are unaffected (the package does not own them).

## 6. Data handling, privacy, clinical safety
- Patient-facing and lock-screen content is **ticket label, position, state only**. No name, no clinician, no clinic or service name, no visit reason, no room text that reveals a specialty (a lock screen is visible to others). Closed `LiveSurfaceContent` type enforces it; sentinel test.
- Estimates are estimates: always shown as approximate ("about 20 min"), never as a promise; the existing average-minutes fallback applies when there is no history. The queue never gates a clinical step and urgent or emergency cases can jump the line (priority and aging guard stay server-side; the client cannot reorder).
- Position visible to a patient is that patient's own only; no other ticket data crosses to a phone. Board for the room display remains labels and positions (existing).
- Tokens (self check-in, subscription) are short-lived, bound to org, branch and visit; never in a URL that is logged or shared; never in analytics.
- Push payloads carry the same closed content; the notification path follows CAP-18 rules when built.

## 7. Accessibility, languages, offline
- Position and state changes announced to screen readers (polite live region, rate-limited so a fast queue does not flood), no colour-only state, large text, ar/en/fr/es, RTL with numbers kept LTR inside text, ordinals avoided in favour of "N people ahead".
- Offline: read-only cache (class A) with a visible "as of" and a "reconnecting" state; check-in itself is class E (online only: it creates a queue entry).

## 8. Test plan
1. Pure: `deriveView` against the framework's own fixtures (ranking with aging, release back to WAITING, no-show, position null when not waiting); freshness boundaries.
2. Transport fallback matrix with fakes: push fails to SSE to poll to offline; duplicate and out-of-order updates (monotonic `asOf`); reconnect storm bounded by CAP-05 backoff.
3. Closed-shape and sentinel tests for `LiveSurfaceContent` and push payload (nothing outside label, position, state; 4 KB bound for the iOS surface).
4. Differential test: client view equals `queuePosition` and `queueBoard` outputs for generated ticket sets.
5. Mutation run (W423 pattern). Native surfaces: device evidence UNVERIFIED (Live Activity on iPhone, Live Updates on Android 16, notification behaviour on Huawei).

## 9. Risks
| Risk | Mitigation |
|---|---|
| Lock-screen disclosure | closed content type, no clinic or reason text, user can disable surfaces |
| Estimate read as a promise | wording rules, no countdown timers, "about" always |
| Live Activity and Live Updates policy fit for a queue wait | UNVERIFIED; polling and push work without them; native surface is optional and last |
| Duplicated queue logic in Lab and Clinic | adoption by owners; client adapters for both shapes meanwhile |
| Server endpoint not yet existing | REQUEST to the framework owner; client works against fixtures first |

## 10. Size and device needs
Pure client, transports, view model: M. Live surface adapters (iOS ActivityKit, Android Live Updates): M each, **physical devices required (UNVERIFIED)**. Server endpoint: S to M by the framework owner. No new dependency.

## 11. Open items
Apple minimum versions page; Android Live Updates policy fit for queues; Huawei push; whether the Kiorly patient app or Business app is the first adopter (matrix says patient app S, staff app P).
