/**
 * Builds the options for the licensed Twinlit overview from the clinic's own figures. Nothing is invented: every number is read from
 * `/dashboards/today` and `/dashboards/trend`, a quiet day is a real zero, and what cannot be known is left out.
 */
export type DashSnapshot = { appointments: number; waiting: number; seen: number; checkedIn: number; noShows: number };
export type DashTrend = { days: number; labels: string[]; visits: number[]; previousVisits: number[] };
type T = (key: string, vars?: Record<string, string | number>) => string;

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const EMPTY = { title: "", badge: "", items: [] as never[] };

export function twinlitOptions(snap: DashSnapshot, trend: DashTrend, t: T, lang: string, scheme: "light" | "dark" = "light"): Record<string, unknown> {
  const nf = lang === "ar" ? "ar-EG" : lang === "fr" ? "fr-FR" : lang === "es" ? "es-ES" : "en-GB";
  const total = sum(trend.visits), before = sum(trend.previousVisits);
  const day = new Intl.DateTimeFormat(nf, { day: "numeric", month: "short", timeZone: "UTC" });
  const labels = trend.labels.map((d) => day.format(new Date(`${d}T00:00:00Z`)));
  const delta = before > 0 ? `${total >= before ? "+" : "−"}${Math.round((Math.abs(total - before) / before) * 100)}%` : "–";
  const n = (v: number) => v.toLocaleString(nf);
  const rows = ([["dashtw.waitingNow", snap.waiting], ["dashtw.booked", snap.appointments], ["dashtw.checkedIn", snap.checkedIn], ["dashtw.noShows", snap.noShows]] as [string, number][])
    .filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
  const kpi = {
    title: t("dashtw.visitsPerDay"), value: total, locale: nf, decimals: 0, suffix: "", delta, good: total >= before,
    note: t("dashtw.vsPrevious", { n: trend.days }), series: trend.visits, compare: trend.previousVisits, compareLabel: t("dashtw.previousDays", { n: trend.days }), labels,
    breakdown: [[t("dashtw.today"), n(trend.visits.at(-1) ?? 0), "blue"], [t("dashtw.yesterday"), n(trend.visits.at(-2) ?? 0), "violet"]],
  };
  const alert = { title: t("dashtw.attention"), big: String(snap.waiting + snap.noShows), unit: t("dashtw.open"), line: t("dashtw.attentionLine", { a: snap.waiting, b: snap.noShows }), action: "" };
  const feed = { title: t("dashtw.today"), items: rows.map(([k, c]) => ({ icon: "ClipboardList", color: "t1", title: t(k), sub: t("dashtw.items"), time: n(c) })) };
  const insight = { title: t("dashtw.sentence"), parts: [[n(snap.seen), "blue"], t("dashtw.andWaiting"), [n(snap.waiting), "violet"], t("dashtw.tail")] };
  const both = <X,>(x: X) => ({ work: x, life: x });
  return {
    note: t("dashtw.note"), label: t("dashtw.label"), live: false, single: true, side: "life", scheme, hide: ["night", "rings", "range", "sleep"],
    accent: { life: "#3730A3", work: "#3730A3" },
    ui: { work: t("dashtw.label"), life: t("dashtw.label"), side: t("dashtw.label"), widget: t("dashtw.widget"), range: t("dashtw.range"), chart: t("dashtw.chart") },
    data: {
      greeting: both({ title: t("dashtw.label"), sub: t("dashtw.note") }),
      kpi: both(kpi), alert: both(alert), feed: both(feed), insight: both(insight),
      // slots the overview expects data for; they are hidden and never shown
      gauge: both({ title: "", value: 0, label: t("dashtw.gauge"), action: "", stats: [], status: [] }),
      rings: both(EMPTY), range: both({ title: "", value: 0, unit: "", min: 0, max: 1, decimals: 0, note: "" }),
      sleep: { title: "", bed: 0, score: 0, stages: [{ k: "", tone: "t1" }, { k: "", tone: "t1" }, { k: "", tone: "t1" }, { k: "", tone: "t1" }], segs: [[0, 0, 1]] },
    },
  };
}
