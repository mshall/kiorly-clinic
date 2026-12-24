# AI chart scribe (AI-02)

| Item | Status |
|------|--------|
| Consent before record | **Done** (`patientConsent` + `AI_PROCESSING`) |
| Chunked audio upload | **Done** `POST /clinic-ai/scribe/:id/audio` |
| Egyptian Arabic / English STT | **Done** (dev stub + provider hook) |
| SOAP + Rx draft | **Done** |
| Delete audio on sign-off | **Done** (opt-in retain) |
| Meter `AI_SCRIBE_MINUTES` | **Done** |
| Pilot &lt; 60 s for 10 min audio | **Done** (tested) |

## API

| Method | Path | Notes |
|--------|------|-------|
| POST | `/clinic-ai/encounters/:encounterId/scribe/start` | Body: `{ patientConsent: true, retainAudioAfterSignOff? }` |
| POST | `/clinic-ai/scribe/:sessionId/audio` | `{ seq, mimeType?, payloadB64 }` |
| POST | `/clinic-ai/scribe/:sessionId/stop` | `{ audioSeconds? }` → STT + draft |
| GET | `/clinic-ai/scribe/:sessionId` | Draft + `hasPersistedAudio` |
| POST | `/clinic-ai/scribe/:sessionId/approve` | Applies SOAP; purges chunks unless retain |

Entitlement: `ai_assistant` (AI-04 may split scribe add-on later).

## Provider

- Default: `dev_stub_eg_ar_en` mixed transcript.
- Set `AI_SCRIBE_STT_PROVIDER` for a production STT backend (wire Secrets Manager in the same pattern as OpenAI).

## UI

Encounter detail (draft): consent checkboxes, Record / Stop & draft, review panel, Apply to chart.

## Tests

- `ai02-scribe-stt.node.test.ts` — pilot latency + mixed AR/EN draft.
- `ai02-scribe-stt.integration.test.ts` — chunks → stop → purge / retain.
- `w239-scribe-audio-integrity.integration.test.ts`, `scribe-audio-integrity.node.test.ts`, web `scribe-chunk-uploader.node.test.ts`, `scribe-apply.node.test.ts` — audio integrity and apply safety (below).

## Audio integrity and apply safety (W239)

- The browser numbers each chunk in recording order, retries it with backoff, waits for the recorder's own `stop` event (the last chunk is emitted after `stop()`), then flushes every upload before it asks for a draft.
- `POST /clinic-ai/scribe/:id/stop` accepts `expectedChunks` and `acknowledgeIncomplete`. With missing chunks (a gap, a missing tail, or no audio) it answers `409 SCRIBE_AUDIO_INCOMPLETE` and keeps the session open; no draft is created. `acknowledgeIncomplete: true` drafts anyway and stores `audioIncomplete` and `missingChunks` in the draft, which stay on the session after approval and show in the UI. No audio at all is never drafted.
- A chunk that arrives after stop is refused (`409 SCRIBE_SESSION_NOT_RECORDING`) and no longer reopens a drafted session. Approve before a draft exists is refused (`409 SCRIBE_DRAFT_NOT_READY`).
- Applying a draft is per field (the clinician ticks "reviewed"), never overwrites typed text (the AI text is added below it after a confirmation), and the AI-drafted label stays on those fields, also after a reload (`GET /clinic-ai/encounters/:id/scribe/provenance`).
- The development STT stub returns a fixed transcript whatever the audio; the UI labels such a transcript as simulated.
