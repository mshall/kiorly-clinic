import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { twinlitOptions, type DashSnapshot, type DashTrend } from "./twinlit-data";

const t = (k: string, v?: Record<string, string | number>) => `${k}${v ? JSON.stringify(v) : ""}`;
const snap: DashSnapshot = { appointments: 12, waiting: 3, seen: 5, checkedIn: 4, noShows: 1 };
const trend: DashTrend = { days: 3, labels: ["2026-12-15", "2026-12-16", "2026-12-17"], visits: [4, 0, 6], previousVisits: [2, 2, 1] };
type Out = { live: boolean; single: boolean; hide: string[]; note: string; label: string; data: { kpi: { life: { series: number[]; compare: number[]; value: number; delta: string; breakdown: string[][] } }; alert: { life: { big: string } }; feed: { life: { items: { title: string; time: string }[] } } } };
const o = (s = snap, tr = trend) => twinlitOptions(s, tr, t, "en") as unknown as Out;

describe("Twinlit overview options from real clinic figures", () => {
  it("uses the real series, real figures only (live: false), one side", () => {
    const x = o();
    assert.equal(x.live, false); assert.equal(x.single, true);
    assert.deepEqual(x.data.kpi.life.series, [4, 0, 6]); assert.deepEqual(x.data.kpi.life.compare, [2, 2, 1]);
    assert.equal(x.data.kpi.life.value, 10); assert.equal(x.data.kpi.life.delta, "+100%" );
    assert.equal(x.data.kpi.life.breakdown[1]![1], "0", "a quiet day is a real zero");
  });
  it("no previous period gives no percentage rather than a made-up one", () => {
    assert.equal(o(snap, { ...trend, previousVisits: [0, 0, 0] }).data.kpi.life.delta, "–");
  });
  it("attention adds waiting and no-shows; the feed lists only what is non-zero, largest first", () => {
    const x = o({ ...snap, checkedIn: 0 });
    assert.equal(x.data.alert.life.big, "4");
    assert.deepEqual(x.data.feed.life.items.map((i) => [i.title, i.time]), [["dashtw.booked", "12"], ["dashtw.waitingNow", "3"], ["dashtw.noShows", "1"]]);
  });
  it("the unused slots are hidden and a note says where the figures come from", () => {
    assert.deepEqual(o().hide, ["night", "rings", "range", "sleep"]); assert.equal(o().note, "dashtw.note"); assert.ok(o().label);
  });
});
