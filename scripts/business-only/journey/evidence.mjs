/**
 * Evidence collector for the Business-without-Marketplace journey window (W264). One timestamped JSON file (plus a TSV twin) per run:
 * every step has a status, a detail line and the request/response STATUS of each call (method, redacted route, HTTP status, milliseconds).
 * It never stores a request or response body, a header, a token, a password, an e-mail address or a secret: routes are redacted (ids, query values)
 * and every free text goes through redactText(). The file is written after every step, so a crash keeps what was proven so far.
 * Evidence labels written into the file: FIXTURE_TESTED / REAL_TEST are chosen by the caller (`environment`), never inferred here.
 */
import fs from "node:fs";
import path from "node:path";

const ID_RE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|c[a-z0-9]{20,30}|[A-Za-z0-9_-]{22,}|\d{3,})$/i;
/** Route with every id-like segment replaced by :id and no query values. */
export function redactRoute(p) {
  const [pathname, query] = String(p).split("?");
  const segs = pathname.split("/").map((s) => (ID_RE.test(s) ? ":id" : s));
  const q = query ? "?" + query.split("&").map((kv) => kv.split("=")[0] + "=…").join("&") : "";
  return segs.join("/") + q;
}
const PATTERNS = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, "<jwt>"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer <redacted>"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>"],
  [/\bkupid_[A-Za-z0-9_-]+/g, "<kupid>"],
  [/\+?\d[\d\s-]{9,}\d/g, "<number>"],
  [/\b[0-9a-f]{32,}\b/gi, "<hex>"],
  [/(password|secret|token|apikey|api_key|authorization)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, "$1$2<redacted>"],
];
export function redactText(s, max = 500) {
  let t = String(s ?? "");
  for (const [re, to] of PATTERNS) t = t.replace(re, to);
  return t.length > max ? t.slice(0, max) + "…" : t;
}

export class Evidence {
  /** @param {{dir:string, runId:string, environment:string, meta?:object, now?:()=>Date}} o environment: "LOCAL_PRIVATE" or "TEST" */
  constructor({ dir, runId, environment, meta = {}, now = () => new Date(), file }) {
    this.now = now;
    this.runId = runId;
    this.cur = null;
    if (file && fs.existsSync(file)) { // resume: every phase of one window appends to the same evidence file
      this.file = file; this.tsv = file.replace(/\.json$/, ".tsv"); this.doc = JSON.parse(fs.readFileSync(file, "utf8")); this.doc.finishedAt = null; this.doc.verdict = null;
      return;
    }
    fs.mkdirSync(dir, { recursive: true });
    const stamp = this.now().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    this.file = path.join(dir, `evidence-${runId}-${stamp}.json`);
    this.tsv = this.file.replace(/\.json$/, ".tsv");
    this.doc = { schema: "kiorly-business-without-marketplace-evidence/1", runId, environment, startedAt: this.now().toISOString(), meta: sanitizeMeta(meta), steps: [], notes: [], finishedAt: null, verdict: null };
    this.flush();
  }
  note(key, value) { this.doc.notes.push({ at: this.now().toISOString(), key, value: redactText(typeof value === "string" ? value : JSON.stringify(value), 800) }); this.flush(); }
  /** Begin a step; calls recorded with req() attach to it until end(). */
  begin(id, title = "") {
    if (this.cur) this.end("FAIL", "step ended by the next begin()");
    this.cur = { id, title, startedAt: this.now().toISOString(), requests: [], status: null, detail: "", ms: 0, t0: Date.now() };
    return this.cur;
  }
  req(method, route, status, ms) {
    const r = { method, route: redactRoute(route), status, ms: Math.round(ms) };
    if (this.cur) this.cur.requests.push(r); else this.doc.notes.push({ at: this.now().toISOString(), key: "request-outside-step", value: `${r.method} ${r.route} ${r.status}` });
  }
  end(status, detail = "") {
    if (!this.cur) return;
    const { t0, ...s } = this.cur;
    s.status = status; s.detail = redactText(detail, 700); s.ms = Date.now() - t0; s.finishedAt = this.now().toISOString();
    this.doc.steps.push(s); this.cur = null; this.flush();
  }
  /** Record a step that was not executed here (never green). */
  skip(id, status, detail, title = "") { this.begin(id, title); this.end(status, detail); }
  /** Merge rows produced by the bash driver: journey.tsv (id, status, detail) and requests.tsv (step, method, route, status, ms). */
  importTsv(journeyTsv, requestsTsv) {
    const rows = fs.existsSync(journeyTsv) ? fs.readFileSync(journeyTsv, "utf8").split("\n").filter(Boolean).map((l) => l.split("\t")) : [];
    const reqs = fs.existsSync(requestsTsv) ? fs.readFileSync(requestsTsv, "utf8").split("\n").filter(Boolean).map((l) => l.split("\t")) : [];
    for (const [id, status, detail] of rows) {
      this.begin(id);
      for (const [step, method, route, st, ms] of reqs) if (step === id) this.req(method, route, Number(st), Number(ms));
      this.end(status, detail ?? "");
    }
  }
  summary() {
    const by = {};
    for (const s of this.doc.steps) by[s.status] = (by[s.status] ?? 0) + 1;
    return by;
  }
  finalize(verdict) {
    if (this.cur) this.end("FAIL", "step still open at finalize");
    this.doc.finishedAt = this.now().toISOString();
    this.doc.verdict = verdict;
    this.doc.summary = this.summary();
    this.flush();
    return this.file;
  }
  flush() {
    const tmp = this.file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(this.doc, null, 2) + "\n");
    fs.renameSync(tmp, this.file);
    const lines = ["step\tstatus\trequests\tstatuses\tms\tdetail"];
    for (const s of this.doc.steps) lines.push([s.id, s.status, s.requests.length, [...new Set(s.requests.map((r) => r.status))].join(","), s.ms, s.detail.replace(/[\t\n]/g, " ")].join("\t"));
    fs.writeFileSync(this.tsv, lines.join("\n") + "\n");
  }
}

function sanitizeMeta(m) {
  const out = {};
  for (const [k, v] of Object.entries(m)) out[k] = typeof v === "string" ? redactText(v, 200) : v;
  return out;
}

/** Http client that records method, redacted route, status and time of every call into an Evidence. Bodies, headers and tokens are never kept. */
export function recordingHttp(HttpClass, base, ev) {
  return new (class extends HttpClass {
    async call(method, p, body, opts) {
      const t = Date.now();
      try {
        const r = await super.call(method, p, body, opts);
        ev.req(method, p, r.status, Date.now() - t);
        return r;
      } catch (e) {
        ev.req(method, p, 0, Date.now() - t);
        throw e;
      }
    }
  })(base);
}

// ---- CLI used by test-window.sh: init | import-tsv | step | finalize ---------------------------------------------------------------------------------
import { fileURLToPath } from "node:url";
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2);
  const val = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  if (cmd === "init") {
    const ev = new Evidence({ dir: val("--dir"), runId: val("--run-id"), environment: val("--environment", "TEST"), meta: JSON.parse(val("--meta", "{}")) });
    console.log(ev.file);
  } else if (cmd === "import-tsv") {
    const ev = new Evidence({ file: val("--file"), runId: "", dir: "" });
    ev.importTsv(val("--journey"), val("--requests"));
    console.log(JSON.stringify(ev.summary()));
  } else if (cmd === "step") { // record one step done by the shell driver (restore, clean-up, rollback, preflight)
    const ev = new Evidence({ file: val("--file"), runId: "", dir: "" });
    ev.skip(val("--id"), val("--status"), val("--detail", ""), val("--title", ""));
    console.log(val("--status"));
  } else if (cmd === "finalize") {
    const ev = new Evidence({ file: val("--file"), runId: "", dir: "" });
    const bad = ev.doc.steps.filter((s) => s.status === "FAIL").map((s) => s.id);
    const nonGreen = ev.doc.steps.filter((s) => !["PASS", "FAIL"].includes(s.status)).map((s) => `${s.id}=${s.status}`);
    ev.finalize(bad.length ? "FAIL" : nonGreen.length ? "PASS_WITH_NON_GREEN_STEPS" : "PASS");
    ev.doc.nonGreen = nonGreen; ev.doc.failed = bad; ev.flush();
    console.log(JSON.stringify({ verdict: ev.doc.verdict, summary: ev.doc.summary, failed: bad, nonGreen }));
    process.exit(bad.length ? 1 : 0);
  } else { console.error("usage: evidence.mjs init|import-tsv|step|finalize"); process.exit(2); }
}
