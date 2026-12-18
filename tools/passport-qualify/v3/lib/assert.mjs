// Assertion collector. Every assertion names the channel it checks: screen, api, state, events, perm, nowrite.
// Gate tags tie an assertion to a V3 section 13 release-blocking condition.
export const CHANNELS = ['screen', 'api', 'state', 'events', 'perm', 'nowrite'];
export const GATES = Object.freeze({
  G1: 'wrong patient access', G2: 'duplicated identity from activation', G3: 'double booking', G4: 'duplicate payment',
  G5: 'lost confirmed history', G6: 'exposed private records', G7: 'broken core care during marketplace outage', G8: 'unenforced eligibility',
});
export class Step {
  constructor(id, desc) { this.id = id; this.desc = desc; this.assertions = []; this.notRun = []; }
  #a(ch, ok, msg, gate) { this.assertions.push({ ch, ok: !!ok, msg, ...(gate ? { gate } : {}) }); return this; }
  screen(ok, msg, gate) { return this.#a('screen', ok, msg, gate); } api(ok, msg, gate) { return this.#a('api', ok, msg, gate); }
  state(ok, msg, gate) { return this.#a('state', ok, msg, gate); } events(ok, msg, gate) { return this.#a('events', ok, msg, gate); }
  perm(ok, msg, gate) { return this.#a('perm', ok, msg, gate); } nowrite(ok, msg, gate) { return this.#a('nowrite', ok, msg, gate); }
  /** A part of the step that this harness cannot execute (real device, native build...). Never counted as a pass. */
  unrunnable(what, unblock) { this.notRun.push({ what, unblock }); return this; }
  get failed() { return this.assertions.filter((a) => !a.ok); }
  get status() { return this.failed.length ? 'FAIL' : this.assertions.length ? 'PASS' : 'UNVERIFIED'; }
}
