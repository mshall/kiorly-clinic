import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clinicDay, clinicMonth } from "./clinic-day";

const HOUR_MS = 60 * 60 * 1000;

const hoursBetween = (from: Date, to: Date): number => (to.getTime() - from.getTime()) / HOUR_MS;

/**
 * Independent expectation table for Africa/Cairo, straight from the IANA rules
 * (Egypt observes DST from the last Friday of April 00:00 until the last Thursday of October 24:00).
 * Every `from`/`to` below is an exact UTC instant; `clinicMonth` must reproduce them unchanged.
 */
const CAIRO_2026_2027_MONTHS: ReadonlyArray<{ month: string; from: string; to: string }> = [
  { month: "2026-01", from: "2025-12-31T22:00:00.000Z", to: "2026-01-31T22:00:00.000Z" },
  { month: "2026-02", from: "2026-01-31T22:00:00.000Z", to: "2026-02-28T22:00:00.000Z" },
  { month: "2026-03", from: "2026-02-28T22:00:00.000Z", to: "2026-03-31T22:00:00.000Z" },
  { month: "2026-04", from: "2026-03-31T22:00:00.000Z", to: "2026-04-30T21:00:00.000Z" },
  { month: "2026-05", from: "2026-04-30T21:00:00.000Z", to: "2026-05-31T21:00:00.000Z" },
  { month: "2026-06", from: "2026-05-31T21:00:00.000Z", to: "2026-06-30T21:00:00.000Z" },
  { month: "2026-07", from: "2026-06-30T21:00:00.000Z", to: "2026-07-31T21:00:00.000Z" },
  { month: "2026-08", from: "2026-07-31T21:00:00.000Z", to: "2026-08-31T21:00:00.000Z" },
  { month: "2026-09", from: "2026-08-31T21:00:00.000Z", to: "2026-09-30T21:00:00.000Z" },
  { month: "2026-10", from: "2026-09-30T21:00:00.000Z", to: "2026-10-31T22:00:00.000Z" },
  { month: "2026-11", from: "2026-10-31T22:00:00.000Z", to: "2026-11-30T22:00:00.000Z" },
  { month: "2026-12", from: "2026-11-30T22:00:00.000Z", to: "2026-12-31T22:00:00.000Z" },
  { month: "2027-01", from: "2026-12-31T22:00:00.000Z", to: "2027-01-31T22:00:00.000Z" },
  { month: "2027-02", from: "2027-01-31T22:00:00.000Z", to: "2027-02-28T22:00:00.000Z" },
  { month: "2027-03", from: "2027-02-28T22:00:00.000Z", to: "2027-03-31T22:00:00.000Z" },
  { month: "2027-04", from: "2027-03-31T22:00:00.000Z", to: "2027-04-30T21:00:00.000Z" },
  { month: "2027-05", from: "2027-04-30T21:00:00.000Z", to: "2027-05-31T21:00:00.000Z" },
  { month: "2027-06", from: "2027-05-31T21:00:00.000Z", to: "2027-06-30T21:00:00.000Z" },
  { month: "2027-07", from: "2027-06-30T21:00:00.000Z", to: "2027-07-31T21:00:00.000Z" },
  { month: "2027-08", from: "2027-07-31T21:00:00.000Z", to: "2027-08-31T21:00:00.000Z" },
  { month: "2027-09", from: "2027-08-31T21:00:00.000Z", to: "2027-09-30T21:00:00.000Z" },
  { month: "2027-10", from: "2027-09-30T21:00:00.000Z", to: "2027-10-31T22:00:00.000Z" },
  { month: "2027-11", from: "2027-10-31T22:00:00.000Z", to: "2027-11-30T22:00:00.000Z" },
  { month: "2027-12", from: "2027-11-30T22:00:00.000Z", to: "2027-12-31T22:00:00.000Z" },
];

describe("clinicMonth Cairo New Year boundary", () => {
  it("2027-01-01 00:30 Cairo (= 2026-12-31T22:30Z) is January 2027 with exact UTC bounds", () => {
    const m = clinicMonth("Africa/Cairo", new Date("2026-12-31T22:30:00.000Z"));
    assert.equal(m.month, "2027-01");
    assert.equal(m.from.toISOString(), "2026-12-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-01-31T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 744);
  });

  it("the Cairo new-year instant is an exact half-open boundary", () => {
    const lastMsOf2026 = clinicMonth("Africa/Cairo", new Date("2026-12-31T21:59:59.999Z"));
    assert.equal(lastMsOf2026.month, "2026-12");
    assert.equal(lastMsOf2026.from.toISOString(), "2026-11-30T22:00:00.000Z");
    assert.equal(lastMsOf2026.to.toISOString(), "2026-12-31T22:00:00.000Z");

    const firstInstantOf2027 = clinicMonth("Africa/Cairo", new Date("2026-12-31T22:00:00.000Z"));
    assert.equal(firstInstantOf2027.month, "2027-01");
    assert.equal(firstInstantOf2027.from.toISOString(), "2026-12-31T22:00:00.000Z");
    assert.equal(firstInstantOf2027.to.toISOString(), "2027-01-31T22:00:00.000Z");
    assert.equal(lastMsOf2026.to.getTime(), firstInstantOf2027.from.getTime());
  });

  it("the same instant is still December in UTC, proving the zone (not the server) picks the month", () => {
    const utc = clinicMonth("UTC", new Date("2026-12-31T22:30:00.000Z"));
    assert.equal(utc.month, "2026-12");
    assert.equal(utc.from.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(utc.to.toISOString(), "2027-01-01T00:00:00.000Z");
  });
});

describe("clinicMonth Egyptian DST months", () => {
  it("spring-forward month 2027-04 is a 719h half-open window (30 days minus 1h)", () => {
    const m = clinicMonth("Africa/Cairo", "2027-04");
    assert.equal(m.month, "2027-04");
    assert.equal(m.from.toISOString(), "2027-03-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-04-30T21:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 719);
    assert.equal(hoursBetween(m.from, m.to), 30 * 24 - 1);
  });

  it("spring-forward month 2026-04 is also a 719h half-open window", () => {
    const m = clinicMonth("Africa/Cairo", "2026-04");
    assert.equal(m.month, "2026-04");
    assert.equal(m.from.toISOString(), "2026-03-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2026-04-30T21:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 719);
  });

  it("autumn fall-back month 2027-10 is a 745h half-open window (31 days plus 1h)", () => {
    const m = clinicMonth("Africa/Cairo", "2027-10");
    assert.equal(m.month, "2027-10");
    assert.equal(m.from.toISOString(), "2027-09-30T21:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-10-31T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 745);
    assert.equal(hoursBetween(m.from, m.to), 31 * 24 + 1);
  });

  it("autumn fall-back month 2026-10 is also a 745h half-open window", () => {
    const m = clinicMonth("Africa/Cairo", "2026-10");
    assert.equal(m.month, "2026-10");
    assert.equal(m.from.toISOString(), "2026-09-30T21:00:00.000Z");
    assert.equal(m.to.toISOString(), "2026-10-31T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 745);
  });

  it("month membership switches exactly at the spring-forward window edges [from, to)", () => {
    assert.equal(clinicMonth("Africa/Cairo", new Date("2027-03-31T21:59:59.999Z")).month, "2027-03");
    const atFrom = clinicMonth("Africa/Cairo", new Date("2027-03-31T22:00:00.000Z"));
    assert.equal(atFrom.month, "2027-04");
    assert.equal(atFrom.from.toISOString(), "2027-03-31T22:00:00.000Z");

    assert.equal(clinicMonth("Africa/Cairo", new Date("2027-04-30T20:59:59.999Z")).month, "2027-04");
    const atTo = clinicMonth("Africa/Cairo", new Date("2027-04-30T21:00:00.000Z"));
    assert.equal(atTo.month, "2027-05");
    assert.equal(atTo.from.toISOString(), "2027-04-30T21:00:00.000Z");
  });

  it("month membership switches exactly at the autumn fall-back window edges [from, to)", () => {
    assert.equal(clinicMonth("Africa/Cairo", new Date("2027-09-30T20:59:59.999Z")).month, "2027-09");
    const atFrom = clinicMonth("Africa/Cairo", new Date("2027-09-30T21:00:00.000Z"));
    assert.equal(atFrom.month, "2027-10");
    assert.equal(atFrom.from.toISOString(), "2027-09-30T21:00:00.000Z");

    assert.equal(clinicMonth("Africa/Cairo", new Date("2027-10-31T21:59:59.999Z")).month, "2027-10");
    const atTo = clinicMonth("Africa/Cairo", new Date("2027-10-31T22:00:00.000Z"));
    assert.equal(atTo.month, "2027-11");
    assert.equal(atTo.from.toISOString(), "2027-10-31T22:00:00.000Z");
  });
});

describe("clinicMonth leap February 2028", () => {
  it("February 2028 has 29 local days = 696h, ending when March 2028 begins", () => {
    const m = clinicMonth("Africa/Cairo", "2028-02");
    assert.equal(m.month, "2028-02");
    assert.equal(m.from.toISOString(), "2028-01-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2028-02-29T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 29 * 24);
    assert.equal(hoursBetween(m.from, m.to), 696);
  });

  it("the leap day 2028-02-29 is a full 24h Cairo day", () => {
    const d = clinicDay("Africa/Cairo", "2028-02-29");
    assert.equal(d.date, "2028-02-29");
    assert.equal(d.start.toISOString(), "2028-02-28T22:00:00.000Z");
    assert.equal(d.end.toISOString(), "2028-02-29T22:00:00.000Z");
    assert.equal(hoursBetween(d.start, d.end), 24);
  });

  it("February 2027 is not leap: 28 local days = 672h", () => {
    const m = clinicMonth("Africa/Cairo", "2027-02");
    assert.equal(m.month, "2027-02");
    assert.equal(m.from.toISOString(), "2027-01-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-02-28T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 28 * 24);
    assert.equal(hoursBetween(m.from, m.to), 672);
  });

  it("March 2028 starts exactly at the leap-day boundary and runs 744h", () => {
    const m = clinicMonth("Africa/Cairo", "2028-03");
    assert.equal(m.month, "2028-03");
    assert.equal(m.from.toISOString(), "2028-02-29T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2028-03-31T22:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 744);
  });
});

describe("clinicMonth 30-day and 31-day months", () => {
  const thirtyDayMonths2027: ReadonlyArray<[string, string, string]> = [
    ["2027-06", "2027-05-31T21:00:00.000Z", "2027-06-30T21:00:00.000Z"],
    ["2027-09", "2027-08-31T21:00:00.000Z", "2027-09-30T21:00:00.000Z"],
    ["2027-11", "2027-10-31T22:00:00.000Z", "2027-11-30T22:00:00.000Z"],
  ];
  const thirtyOneDayMonths2027: ReadonlyArray<[string, string, string]> = [
    ["2027-01", "2026-12-31T22:00:00.000Z", "2027-01-31T22:00:00.000Z"],
    ["2027-03", "2027-02-28T22:00:00.000Z", "2027-03-31T22:00:00.000Z"],
    ["2027-05", "2027-04-30T21:00:00.000Z", "2027-05-31T21:00:00.000Z"],
    ["2027-07", "2027-06-30T21:00:00.000Z", "2027-07-31T21:00:00.000Z"],
    ["2027-08", "2027-07-31T21:00:00.000Z", "2027-08-31T21:00:00.000Z"],
    ["2027-12", "2027-11-30T22:00:00.000Z", "2027-12-31T22:00:00.000Z"],
  ];

  for (const [month, from, to] of thirtyDayMonths2027) {
    it(`30-day month ${month} is exactly 720h`, () => {
      const m = clinicMonth("Africa/Cairo", month);
      assert.equal(m.month, month);
      assert.equal(m.from.toISOString(), from);
      assert.equal(m.to.toISOString(), to);
      assert.equal(hoursBetween(m.from, m.to), 30 * 24);
      assert.equal(hoursBetween(m.from, m.to), 720);
    });
  }

  for (const [month, from, to] of thirtyOneDayMonths2027) {
    it(`31-day month ${month} is exactly 744h`, () => {
      const m = clinicMonth("Africa/Cairo", month);
      assert.equal(m.month, month);
      assert.equal(m.from.toISOString(), from);
      assert.equal(m.to.toISOString(), to);
      assert.equal(hoursBetween(m.from, m.to), 31 * 24);
      assert.equal(hoursBetween(m.from, m.to), 744);
    });
  }
});

describe("clinicMonth consecutive-month boundaries and full year coverage", () => {
  it("matches the exact Cairo window for every month of 2026-2027", () => {
    for (const expected of CAIRO_2026_2027_MONTHS) {
      const m = clinicMonth("Africa/Cairo", expected.month);
      assert.equal(m.month, expected.month, `${expected.month}: label`);
      assert.equal(m.from.toISOString(), expected.from, `${expected.month}: from`);
      assert.equal(m.to.toISOString(), expected.to, `${expected.month}: to`);
    }
  });

  it("consecutive months share their boundary instant exactly (no gap, no overlap)", () => {
    for (let i = 1; i < CAIRO_2026_2027_MONTHS.length; i += 1) {
      const previous = CAIRO_2026_2027_MONTHS[i - 1];
      const current = CAIRO_2026_2027_MONTHS[i];
      const previousWindow = clinicMonth("Africa/Cairo", previous.month);
      const currentWindow = clinicMonth("Africa/Cairo", current.month);
      assert.equal(
        currentWindow.from.getTime(),
        previousWindow.to.getTime(),
        `${previous.month} -> ${current.month} must join at one instant`,
      );
      assert.equal(currentWindow.from.toISOString(), previous.to, `${previous.month} -> ${current.month} expected edge`);
      assert.equal(currentWindow.from.toISOString(), current.from, `${current.month} expected edge`);
    }

    // The table edges also join the months immediately outside it.
    assert.equal(
      clinicMonth("Africa/Cairo", "2025-12").to.getTime(),
      clinicMonth("Africa/Cairo", "2026-01").from.getTime(),
    );
    assert.equal(
      clinicMonth("Africa/Cairo", "2027-12").to.getTime(),
      clinicMonth("Africa/Cairo", "2028-01").from.getTime(),
    );
    assert.equal(clinicMonth("Africa/Cairo", "2025-12").month, "2025-12");
    assert.equal(clinicMonth("Africa/Cairo", "2028-01").month, "2028-01");
  });

  it("all 12 months of 2026 and of 2027 cover the whole year with no gap or overlap", () => {
    const yearEdges: ReadonlyArray<[number, string, string, number]> = [
      [2026, "2025-12-31T22:00:00.000Z", "2026-12-31T22:00:00.000Z", 365],
      [2027, "2026-12-31T22:00:00.000Z", "2027-12-31T22:00:00.000Z", 365],
    ];

    for (const [year, firstFrom, lastTo, days] of yearEdges) {
      const months = Array.from({ length: 12 }, (_, index) =>
        clinicMonth("Africa/Cairo", `${year}-${String(index + 1).padStart(2, "0")}`),
      );
      assert.deepEqual(
        months.map((m) => m.month),
        Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`),
        `${year}: all twelve labels`,
      );

      // Every month picks up exactly where the previous one ended.
      for (let i = 1; i < months.length; i += 1) {
        assert.equal(
          months[i].from.getTime(),
          months[i - 1].to.getTime(),
          `${year}: ${months[i - 1].month} -> ${months[i].month}`,
        );
      }

      // Union starts at local Jan 1 00:00 and ends at local next Jan 1 00:00.
      assert.equal(months[0].from.toISOString(), firstFrom, `${year}: starts at local New Year`);
      assert.equal(months[11].to.toISOString(), lastTo, `${year}: ends at next local New Year`);

      // Sum of the 12 windows equals the full-year span: no overlaps, no gaps.
      const summed = months.reduce((total, m) => total + (m.to.getTime() - m.from.getTime()), 0);
      const span = new Date(lastTo).getTime() - new Date(firstFrom).getTime();
      assert.equal(summed, span, `${year}: summed month windows must equal the year span`);
      assert.equal(span, days * 24 * HOUR_MS, `${year}: year span in ms`);
    }
  });

  it("all 12 months of leap year 2028 also cover the whole year with no gap or overlap", () => {
    const months = Array.from({ length: 12 }, (_, index) =>
      clinicMonth("Africa/Cairo", `2028-${String(index + 1).padStart(2, "0")}`),
    );
    for (let i = 1; i < months.length; i += 1) {
      assert.equal(months[i].from.getTime(), months[i - 1].to.getTime(), `2028: ${months[i - 1].month} -> ${months[i].month}`);
    }
    assert.equal(months[0].from.toISOString(), "2027-12-31T22:00:00.000Z");
    assert.equal(months[11].to.toISOString(), "2028-12-31T22:00:00.000Z");
    const summed = months.reduce((total, m) => total + (m.to.getTime() - m.from.getTime()), 0);
    const span = new Date("2028-12-31T22:00:00.000Z").getTime() - new Date("2027-12-31T22:00:00.000Z").getTime();
    assert.equal(summed, span);
    assert.equal(span, 366 * 24 * HOUR_MS);
  });
});

describe("clinicMonth input forms", () => {
  it("YYYY-MM, YYYY-MM-DD and Date resolve to the same exact January 2027 Cairo window", () => {
    const inputs: ReadonlyArray<[string, string | Date]> = [
      ["YYYY-MM", "2027-01"],
      ["YYYY-MM-DD first of month", "2027-01-01"],
      ["YYYY-MM-DD mid month", "2027-01-15"],
      ["YYYY-MM-DD last of month", "2027-01-31"],
      ["Date: 2027-01-01 00:30 Cairo", new Date("2026-12-31T22:30:00.000Z")],
      ["Date: mid-month instant", new Date("2027-01-15T12:00:00.000Z")],
      ["Date: last millisecond of local January", new Date("2027-01-31T21:59:59.999Z")],
    ];

    for (const [label, at] of inputs) {
      const m = clinicMonth("Africa/Cairo", at);
      assert.equal(m.month, "2027-01", `${label}: month`);
      assert.equal(m.from.toISOString(), "2026-12-31T22:00:00.000Z", `${label}: from`);
      assert.equal(m.to.toISOString(), "2027-01-31T22:00:00.000Z", `${label}: to`);
    }
  });

  it("YYYY-MM, YYYY-MM-DD and Date resolve to the same exact window in another zone (Asia/Dubai, UTC+4)", () => {
    const inputs: ReadonlyArray<[string, string | Date]> = [
      ["YYYY-MM", "2027-03"],
      ["YYYY-MM-DD first of month", "2027-03-01"],
      ["YYYY-MM-DD mid month", "2027-03-15"],
      ["Date: 2027-03-01 00:30 Dubai", new Date("2027-02-28T20:30:00.000Z")],
      ["Date: mid-month instant", new Date("2027-03-15T08:00:00.000Z")],
    ];

    for (const [label, at] of inputs) {
      const m = clinicMonth("Asia/Dubai", at);
      assert.equal(m.month, "2027-03", `${label}: month`);
      assert.equal(m.from.toISOString(), "2027-02-28T20:00:00.000Z", `${label}: from`);
      assert.equal(m.to.toISOString(), "2027-03-31T20:00:00.000Z", `${label}: to`);
      assert.equal(hoursBetween(m.from, m.to), 744, `${label}: 31 days`);
    }
  });

  it("clinicDay accepts YYYY-MM-DD and a Date inside the repeated autumn hour for the same day", () => {
    const byString = clinicDay("Africa/Cairo", "2027-10-28");
    const byDate = clinicDay("Africa/Cairo", new Date("2027-10-28T21:30:00.000Z"));
    assert.equal(byString.date, "2027-10-28");
    assert.equal(byString.start.toISOString(), "2027-10-27T21:00:00.000Z");
    assert.equal(byString.end.toISOString(), "2027-10-28T22:00:00.000Z");
    assert.equal(byDate.date, "2027-10-28");
    assert.equal(byDate.start.toISOString(), "2027-10-27T21:00:00.000Z");
    assert.equal(byDate.end.toISOString(), "2027-10-28T22:00:00.000Z");
  });
});

describe("clinicMonth unknown zone fallback", () => {
  it("falls back to UTC for YYYY-MM and returns exact UTC bounds", () => {
    const m = clinicMonth("Nowhere/City", "2027-01");
    assert.equal(m.month, "2027-01");
    assert.equal(m.from.toISOString(), "2027-01-01T00:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-02-01T00:00:00.000Z");
    assert.equal(hoursBetween(m.from, m.to), 744);
  });

  it("falls back to UTC for YYYY-MM-DD", () => {
    const m = clinicMonth("Nowhere/City", "2027-01-31");
    assert.equal(m.month, "2027-01");
    assert.equal(m.from.toISOString(), "2027-01-01T00:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-02-01T00:00:00.000Z");
  });

  it("falls back to UTC for a Date: 2026-12-31T22:30Z is December in UTC but January in Cairo", () => {
    const m = clinicMonth("Nowhere/City", new Date("2026-12-31T22:30:00.000Z"));
    assert.equal(m.month, "2026-12");
    assert.equal(m.from.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-01-01T00:00:00.000Z");
    assert.equal(clinicMonth("Africa/Cairo", new Date("2026-12-31T22:30:00.000Z")).month, "2027-01");
  });
});

describe("clinicDay across Egyptian DST days", () => {
  it("autumn fall-back day 2027-10-28 is a 25h half-open day", () => {
    const d = clinicDay("Africa/Cairo", "2027-10-28");
    assert.equal(d.date, "2027-10-28");
    assert.equal(d.start.toISOString(), "2027-10-27T21:00:00.000Z");
    assert.equal(d.end.toISOString(), "2027-10-28T22:00:00.000Z");
    assert.equal(hoursBetween(d.start, d.end), 25);
  });

  it("autumn fall-back day 2026-10-29 is a 25h half-open day", () => {
    const d = clinicDay("Africa/Cairo", "2026-10-29");
    assert.equal(d.date, "2026-10-29");
    assert.equal(d.start.toISOString(), "2026-10-28T21:00:00.000Z");
    assert.equal(d.end.toISOString(), "2026-10-29T22:00:00.000Z");
    assert.equal(hoursBetween(d.start, d.end), 25);
  });

  it("the 24h days either side of the 2027 autumn fall-back join it exactly", () => {
    const before = clinicDay("Africa/Cairo", "2027-10-27");
    const day = clinicDay("Africa/Cairo", "2027-10-28");
    const after = clinicDay("Africa/Cairo", "2027-10-29");

    assert.equal(before.date, "2027-10-27");
    assert.equal(before.start.toISOString(), "2027-10-26T21:00:00.000Z");
    assert.equal(before.end.toISOString(), "2027-10-27T21:00:00.000Z");
    assert.equal(hoursBetween(before.start, before.end), 24);

    assert.equal(after.date, "2027-10-29");
    assert.equal(after.start.toISOString(), "2027-10-28T22:00:00.000Z");
    assert.equal(after.end.toISOString(), "2027-10-29T22:00:00.000Z");
    assert.equal(hoursBetween(after.start, after.end), 24);

    assert.equal(before.end.getTime(), day.start.getTime());
    assert.equal(day.end.getTime(), after.start.getTime());
  });

  it("spring-forward day 2027-04-30 is a 23h half-open day", () => {
    const d = clinicDay("Africa/Cairo", "2027-04-30");
    assert.equal(d.date, "2027-04-30");
    // Local midnight does not exist: the day opens at 01:00 (+03) = 22:00Z on 29 April,
    // and ends at 2027-05-01 00:00 (+03) = 21:00Z on 30 April.
    assert.equal(d.start.toISOString(), "2027-04-29T22:00:00.000Z");
    assert.equal(d.end.toISOString(), "2027-04-30T21:00:00.000Z");
    assert.equal(hoursBetween(d.start, d.end), 23);
  });

  it("spring-forward day 2026-04-24 is a 23h half-open day", () => {
    const d = clinicDay("Africa/Cairo", "2026-04-24");
    assert.equal(d.date, "2026-04-24");
    assert.equal(d.start.toISOString(), "2026-04-23T22:00:00.000Z");
    assert.equal(d.end.toISOString(), "2026-04-24T21:00:00.000Z");
    assert.equal(hoursBetween(d.start, d.end), 23);
  });

  it("the 24h days either side of the 2027 spring-forward join it exactly", () => {
    const before = clinicDay("Africa/Cairo", "2027-04-29");
    const day = clinicDay("Africa/Cairo", "2027-04-30");
    const after = clinicDay("Africa/Cairo", "2027-05-01");

    assert.equal(before.date, "2027-04-29");
    assert.equal(before.start.toISOString(), "2027-04-28T22:00:00.000Z");
    assert.equal(before.end.toISOString(), "2027-04-29T22:00:00.000Z");
    assert.equal(hoursBetween(before.start, before.end), 24);

    assert.equal(after.date, "2027-05-01");
    assert.equal(after.start.toISOString(), "2027-04-30T21:00:00.000Z");
    assert.equal(after.end.toISOString(), "2027-05-01T21:00:00.000Z");
    assert.equal(hoursBetween(after.start, after.end), 24);

    assert.equal(before.end.getTime(), day.start.getTime());
    assert.equal(day.end.getTime(), after.start.getTime());
  });

  it("a Date at 00:30 Cairo on the spring-forward day resolves to the 23h day", () => {
    const d = clinicDay("Africa/Cairo", new Date("2027-04-29T22:30:00.000Z"));
    assert.equal(d.date, "2027-04-30");
    assert.equal(d.start.toISOString(), "2027-04-29T22:00:00.000Z");
    assert.equal(d.end.toISOString(), "2027-04-30T21:00:00.000Z");
  });

  it("falls back to UTC for an unknown zone day around a Cairo DST transition", () => {
    const d = clinicDay("Nowhere/City", new Date("2026-12-31T22:30:00.000Z"));
    assert.equal(d.date, "2026-12-31");
    assert.equal(d.start.toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal(d.end.toISOString(), "2027-01-01T00:00:00.000Z");
  });
});
