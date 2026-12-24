// Test-only clock pin (W183). Not loaded by default. Usage:
//   TEST_FAKE_NOW=2026-12-24T07:00:30Z node --import ./test-env-setup.mjs --import ./test-fake-clock.mjs --import tsx --test <files>
// `new Date()` and `Date.now()` then report the pinned instant, ticking forward in real time from it, so a suite can be run at a
// boundary instant (clinic opening hour, top of the hour, midnight Cairo or UTC, month end) without waiting for it.
// Database `now()` is not shifted; a pin far from the real day can therefore show skew that is not a fixture defect: compare with a control pin at the same distance.
const iso = process.env.TEST_FAKE_NOW;
if (iso) {
  const RealDate = Date;
  const pinned = RealDate.parse(iso);
  if (Number.isNaN(pinned)) throw new Error(`TEST_FAKE_NOW is not a valid instant: ${iso}`);
  const offset = pinned - RealDate.now();
  class PinnedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...args);
    }
    static now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = PinnedDate;
}
