#!/usr/bin/env node
// P5-IVG V3 tooling (W591, 26 Dec 2026): recorded synthetic journey traces and their replay. Pure and transport-injected: no network, no database and no host is touched by this module.
// V3 (VERTICAL_BOOKING_P5_READINESS section 7a) asks for "at least 1,000 recorded synthetic P4 journey traces replayed" with owner-API history equal. This file supplies the missing pieces:
//   generateTraces(n, seed)       deterministic synthetic journeys (hold, confirm, release, re-hold, idempotent hold replay), each with its own slot index so traces never collide
//   runTrace(trace, transport)    executes one trace against any transport and returns the normalised answers plus the history read back through the owner list
//   expectedHistory(trace)        the reference state machine: the history the owner MUST show after the trace
//   record(traces, transport)     RECORD: run every trace on a source and keep the normalised answers (the recording)
//   replay(recording, transport)  REPLAY: run the same traces on a target and compare answers and history with the recording AND with the reference model
// A transport is `{ hold({key,slot}), confirm(id), release(id), list() }`, each resolving `{ status, json }` (the shape of the driver's `call`). Slots are indexes; the caller maps them to real times.
// Verdict: PASS only when the trace count reaches the threshold and every violation counter is 0. Prints nothing; the runner (a TEST window, not part of this file) prints counts only.
export const MIN_TRACES = 1000;
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const SHAPES = ['hold-confirm', 'hold-release', 'hold-release-rehold-confirm', 'hold-replay-confirm', 'hold-confirm-replay-confirm'];
/** Deterministic traces: trace i uses slot indexes 2i and 2i+1 only, so two traces never contend for a slot. */
export function generateTraces(n, seed = 1) {
  const r = rng(seed); const out = [];
  for (let i = 0; i < n; i++) {
    const shape = SHAPES[Math.floor(r() * SHAPES.length)];
    const k = (s) => `trace-${seed}-${i}-${s}`;
    const a = 2 * i; const b = 2 * i + 1; let steps;
    if (shape === 'hold-confirm') steps = [{ op: 'hold', key: k('a'), slot: a, as: 'x' }, { op: 'confirm', ref: 'x' }];
    else if (shape === 'hold-release') steps = [{ op: 'hold', key: k('a'), slot: a, as: 'x' }, { op: 'release', ref: 'x' }];
    else if (shape === 'hold-release-rehold-confirm') steps = [{ op: 'hold', key: k('a'), slot: a, as: 'x' }, { op: 'release', ref: 'x' }, { op: 'hold', key: k('b'), slot: b, as: 'y' }, { op: 'confirm', ref: 'y' }];
    else if (shape === 'hold-replay-confirm') steps = [{ op: 'hold', key: k('a'), slot: a, as: 'x' }, { op: 'hold', key: k('a'), slot: a, as: 'x2', replayOf: 'x' }, { op: 'confirm', ref: 'x' }];
    else steps = [{ op: 'hold', key: k('a'), slot: a, as: 'x' }, { op: 'confirm', ref: 'x' }, { op: 'hold', key: k('a'), slot: a, as: 'x2', replayOf: 'x' }, { op: 'confirm', ref: 'x' }];
    out.push({ id: i, shape, steps });
  }
  return out;
}
/** Reference model: the status each booking (by trace alias) must have at the end, and how many rows the trace owns. */
export function expectedHistory(trace) {
  const st = new Map();
  for (const s of trace.steps) {
    if (s.op === 'hold') { if (!s.replayOf) st.set(s.as, 'HELD'); }
    else if (s.op === 'confirm') st.set(s.ref, 'CONFIRMED');
    else if (s.op === 'release') st.set(s.ref, 'RELEASED');
  }
  return Object.fromEntries(st);
}
const norm = (r) => ({ status: r?.status ?? 0, code: r?.json?.code ?? null, state: r?.json?.status ?? null });
/** Execute one trace; `ids` maps alias to the booking id the owner returned. */
export async function runTrace(trace, t) {
  const ids = {}; const answers = [];
  for (const s of trace.steps) {
    let r;
    if (s.op === 'hold') { r = await t.hold({ key: s.key, slot: s.slot }); if (r?.json?.id) ids[s.as] = r.json.id; }
    else if (s.op === 'confirm') r = await t.confirm(ids[s.ref]);
    else r = await t.release(ids[s.ref]);
    answers.push({ op: s.op, ...norm(r), replayId: s.replayOf ? (ids[s.as] && ids[s.as] === ids[s.replayOf] ? 'same' : 'different') : null });
  }
  const l = await t.list(); const items = Array.isArray(l?.json?.items) ? l.json.items : null;
  const history = {};
  if (items) for (const [alias, id] of Object.entries(ids)) { const it = items.find((x) => x.id === id); history[alias] = it ? it.status : 'MISSING'; }
  return { answers, history, historyReadable: items !== null };
}
export async function record(traces, t) { const rec = []; for (const tr of traces) rec.push({ trace: tr, run: await runTrace(tr, t) }); return rec; }
/** Replay on a target and compare with the recording and with the reference model. Counters that must be 0 are in `violations`. */
export async function replay(recording, t, { minTraces = MIN_TRACES } = {}) {
  const v = { answerMismatch: 0, historyMismatch: 0, modelMismatch: 0, replayIdNotSame: 0, historyUnreadable: 0 };
  for (const { trace, run } of recording) {
    const got = await runTrace(trace, t); const want = expectedHistory(trace);
    if (JSON.stringify(got.answers) !== JSON.stringify(run.answers)) v.answerMismatch++;
    if (!got.historyReadable) v.historyUnreadable++;
    else {
      if (JSON.stringify(got.history) !== JSON.stringify(run.history)) v.historyMismatch++;
      const aliases = Object.keys(want).filter((a) => !trace.steps.some((s) => s.as === a && s.replayOf));
      if (aliases.some((a) => got.history[a] !== want[a])) v.modelMismatch++;
    }
    if (got.answers.some((a) => a.replayId === 'different')) v.replayIdNotSame++;
  }
  const bad = Object.entries(v).filter(([, n]) => n !== 0).map(([k, n]) => `${k}=${n}`);
  const volumeOk = recording.length >= minTraces;
  return { verdict: volumeOk && bad.length === 0 ? 'PASS' : 'FAIL', traces: recording.length, volumeOk, violations: v, why: [volumeOk ? '' : 'volume below threshold', ...bad].filter(Boolean).join(' ') };
}
