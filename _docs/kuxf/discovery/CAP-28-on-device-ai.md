# CAP-28 On-device AI: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-20). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED, UNVERIFIED. Conventions: `README.md` here. Possible model, licence and clinical-qualification decisions are founder or specialist-review items, listed in section 11.

## 1. Decision summary
- First increment is **policy and probe, not a model**: a capability probe (what runs on this device, locally), a task allow-list, a guardrail and labelling policy, and explicit `unsupported` results. No model is bundled, no weights downloaded, no inference runtime added.
- Logical package `@kiorly/on-device-ai` (own semver). Kill switch `kuxf.on_device_ai`, Module, default ON, no gate named. With no engine registered every task returns `unsupported`, so default ON is inert and safe.
- Hard line: **no PHI ever leaves the device through this package**; there is no cloud fallback. Hybrid on-device-or-cloud offerings (for example Firebase AI Logic hybrid inference, CONFIRMED to route to cloud when the on-device model is unavailable) are excluded by design.
- Relationship to CAP-12 voice: platform on-device speech recognition is the voice package's concern (BK-01 data-handling note); this package shares only the probe vocabulary.

## 2. What exists today (CODE-READ)
| Where | What | Reuse |
|---|---|---|
| any Kiorly app | no on-device inference code, no model files, no runtime dependency (searched 26 Dec) | none |
| server side | AI features that exist are server-side and governed elsewhere (AI pattern labels in the Global Experience Standard) | label vocabulary and audit rule reused |
| `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md` (Kimi BK-01, in flight) | voice data handling | link when merged; not duplicated |
| backend-components, ui-components | nothing relevant | none |

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| Core ML predicts, trains and fine-tunes on the device (CPU, GPU, Neural Engine); strictly on-device helps keep data private | iOS 11+ | developer.apple.com/documentation/coreml | CONFIRMED |
| `SystemLanguageModel` is the on-device model behind Apple Intelligence; needs iOS/iPadOS/macOS/visionOS 26.0+; availability depends on device and region; check `SystemLanguageModel.default.availability` (`.available`, `.unavailable(.deviceNotEligible)`, `.unavailable(.modelNotReady)`); model versions follow OS releases | iOS 26+ | developer.apple.com/documentation/foundationmodels/systemlanguagemodel | CONFIRMED |
| Foundation Models also offers Private Cloud Compute models with an entitlement (server-side processing, so excluded here) | iOS 26+ | developer.apple.com/documentation/foundationmodels | CONFIRMED |
| Apple safety guidance: guardrails on input and output can still miss harm; a hit throws `guardrailViolation`; refusals can look like normal text; keep user input out of `instructions`; constrain output with guided generation; keep a deny list; write a risk assessment per feature; test again when the model updates; give users a way to report harmful output; `.permissiveContentTransformations` skips checks | iOS 26+ | developer.apple.com/documentation/foundationmodels/improving-the-safety-of-generative-model-output | CONFIRMED |
| `requiresOnDeviceRecognition = true` stops audio being sent over the network, honoured only if `supportsOnDeviceRecognition`, lower accuracy | iOS 13+ | developer.apple.com/documentation/speech/sfspeechrecognitionrequest/requiresondevicerecognition | CONFIRMED |
| Gemini Nano runs in the AICore system service; on-device inference removes server calls; AICore has no direct internet access (downloads via Private Compute Services) and keeps no record of inputs or outputs | Android | developer.android.com/ai/gemini-nano | CONFIRMED |
| ML Kit GenAI APIs (Prompt API, summarisation, proofreading, rewriting, image description, speech); availability depends on RAM, OS version and AICore update status; device tiers by model; errors include `BUSY`, per-app battery quota, background use blocked; Prompt API core GA, structured output and function calling experimental; developers are solely responsible for app safety | Android | developers.google.com/ml-kit/genai, /genai/prompt/android | CONFIRMED |
| The availability-check API (`checkStatus` states) and minimum Android version | Android | not on pages read | UNVERIFIED |
| LiteRT (formerly TensorFlow Lite) runs on mobile, web, desktop on CPU, GPU or NPU; LiteRT-LM for language models | Android/iOS/web | developers.google.com/edge/litert | CONFIRMED |
| MediaPipe LLM Inference lists Android, iOS, Web (WebGPU); no RAM or storage minimums stated; deprecation in favour of LiteRT-LM | cross | developers.google.com/edge/mediapipe/solutions/genai/llm_inference | CONFIRMED listing; deprecation UNVERIFIED |
| WebGPU limited availability, secure context; Transformers.js runs in the browser via ONNX Runtime (WASM default, `device: 'webgpu'` experimental in many browsers, quantised dtypes recommended); ONNX Runtime Web backends webgpu, webgl, webnn, wasm (only WASM covers all operators) | web | developer.mozilla.org WebGPU_API; huggingface.co/docs/transformers.js; onnxruntime.ai/docs/tutorials/web | CONFIRMED; per-browser WebGPU versions UNVERIFIED |
| ONNX Runtime docs name `onnxruntime-react-native`; ExecuTorch docs cover Android and iOS and do not mention React Native; `react-native-executorch` and `llama.rn` not on any allowed official page | React Native | onnxruntime.ai; docs.pytorch.org/executorch | CONFIRMED for ONNX, others UNVERIFIED |
| No official Expo on-device inference module; native code needs a development build | Expo | docs.expo.dev (absence) | UNVERIFIED |
| Model weight licences (Gemma terms, Llama licence) | all | both official URLs redirect to hosts outside the allowed list | UNVERIFIED, must be read by a human before any model is chosen |
| Huawei HiAI, MindSpore Lite, HMS ML Kit | Huawei | pages unreadable | UNVERIFIED |
| Memory and storage sizes needed for useful models | all | none stated on pages read | UNVERIFIED; measure on devices |

## 4. Proposed shared-package API (interface only)
```ts
type AiTask = 'classify_document_type' | 'extract_form_field_candidates' | 'summarise_non_clinical_text' | 'transcript_cleanup_draft';  // closed allow-list; extended by PR with review
type Unsupported = { status: 'unsupported'; reason: 'platform' | 'no_engine' | 'device_not_eligible' | 'model_not_ready' | 'task_not_allowed' | 'kill_switch' | 'consent_missing' | 'resources_low' };
interface EnginePort {                                  // injected; the only code that touches a model; never networked
  id: string; runsOffDevice: false;                     // literal type: an engine that can call a server cannot be registered
  availability(task: AiTask): Promise<'ready' | 'needs_download' | 'not_eligible' | 'busy' | 'unavailable'>;
  run(task: AiTask, input: BoundedInput, opts: { maxOutputChars: number; signal: AbortSignal }): Promise<EngineOutput>;
}
interface AiSuggestion<T> { label: 'AI suggestion'; value: T; engine: string; task: AiTask; createdAt: string; applied: false }   // never auto-applied
createOnDeviceAi(config: { engines: EnginePort[]; killSwitch: () => boolean; consent: ModelDownloadConsent; audit: AuditSink }): {
  probe(): Promise<ProbeReport>;                        // per task: ready or the reason, no PHI involved
  run<T>(task: AiTask, input: BoundedInput): Promise<AiSuggestion<T> | Unsupported | { status: 'guardrail_refused' }>;
  accept(s: AiSuggestion<unknown>, by: HumanRef): HumanApproved;    // the only way to a recorded value; records who and when
}
```
The data flow is fixed: input is bounded and minimised by the caller, output is a suggestion with a visible `AI suggestion` label, and only `accept` by a named human produces `Human-approved` (Global Experience Standard section 7). Clinical decision tasks are not in the allow-list and cannot be added without recorded qualified review.

## 5. Kill switch
`kuxf.on_device_ai`, Module, default ON, no gate named. Off: all tasks `unsupported/kill_switch`, no probe call into native engines, downloaded model files are deleted on next launch (tested), audit records kept.

## 6. Data handling, privacy, clinical safety
- On-device only, enforced by type (`runsOffDevice: false`) and by tests; no network port exists in the package; no telemetry of inputs or outputs; prompts, outputs and embeddings are never logged and never leave the device.
- No autonomous clinical output. Allowed tasks are administrative or drafting aids; every output is an `AI suggestion`, never applied automatically, always reviewable and rejectable; accepting records the human and time in the audit trail. Diagnosis, triage, dosing, interpretation of results, risk scoring and any "normal or abnormal" statement are excluded.
- Injection and misuse: user or document text is never placed in system instructions; output length and format are bounded; a deny list and refusal path exist; refusal text is detected and not shown as a result. Re-run the safety tests when the OS model version changes (Apple states versions follow OS updates).
- Model supply: no download without explicit consent that states size, source and licence; checksum verification; delete on disconnect; no weights committed to any repo; licence of every model recorded before use (UNVERIFIED today, human read required). Model choice and any licence acceptance are founder items.
- Regulatory: software that influences clinical decisions can be a medical device; this package claims none. Specialist review policy applies to any task that touches clinical content (advisory checklist; no plugin claim).
- Fairness and language: accuracy for Arabic, French and Spanish medical text is unknown; Arabic support for platform engines is UNVERIFIED (platform facts list item 7); no clinical claim until measured on synthetic and reviewed data.

## 7. Accessibility, languages, offline
Label text for `AI suggestion` and `Human-approved` in ar/en/fr/es, RTL layout, screen-reader announcements for state changes (generating, ready, refused), cancel at any time, no colour-only labels, never block the manual path. Offline: this is the natural offline capability; downloads need network and consent (class A asset), runs need none; results are class C drafts until a human accepts.

## 8. Test plan
1. Pure: allow-list closure, probe resolution table, consent gate, kill switch purge, `accept` records actor and time, `applied` can never be true on a suggestion.
2. Type-level and runtime tests that an engine declaring network capability is refused.
3. Guardrail handling with fake engines: refusal disguised as text, over-length output, abort, busy, quota errors.
4. Sentinel tests: no input or output text appears in logs, errors, audit records or analytics.
5. Mutation run. Device evidence UNVERIFIED: iPhone with Apple Intelligence (26+), Android with AICore (device list), a device that is not eligible, low-memory behaviour, battery and thermal measurements.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Hallucinated or unsafe output reaches a record | allow-list, label, mandatory human acceptance, no auto-apply, deny list, testing |
| Hybrid or cloud fallback sneaks in | type-level refusal, no network port, code review rule |
| Model licence terms incompatible | human read and founder decision before any model |
| Fragmented eligibility (iOS 26+, AICore device list, Huawei unknown) | probe, `unsupported` is normal, manual path always |
| Large downloads, battery, thermals | consent with size, CAP-05 policy, resource checks |
| Prompt injection from documents | no instructions from data, bounded inputs, guided output |

## 10. Size and device needs
Policy, probe, allow-list, consent, audit and tests: S to M. An engine adapter (one per platform) and any model: L, **physical eligible devices required, model licence and selection pending (UNVERIFIED)**. No dependency added by this note.

## 11. Open items and decisions
Human read of Gemma and Llama licence pages; Apple and Android availability API details and minimum versions; Huawei options; model and size choice (founder); Arabic, French, Spanish quality measurement plan; which first task, if any, an owner wants (candidates: document-type classification for the Document Capture SDK import path, form-field candidates for CAP-07); specialist review for any clinical-adjacent task.
