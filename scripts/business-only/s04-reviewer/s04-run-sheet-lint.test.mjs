// Docs lint for the W641 S04 founder MFA session run sheet (W696, closes the W694 test gap).
// Text-only: reads the sheet, never calls a host or AWS.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHEET = process.env.S04_RUN_SHEET_PATH || join(HERE, "../../../_docs/separation/FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md");
const text = readFileSync(SHEET, "utf8");
const lines = text.split("\n");
const PILOT = "clinics.test.kiorly.com";
const DEMO = "d1ah2uwlpk1js0.cloudfront.net";
const SECRET = /(password|mfa code|authenticator code|totp|6-digit|one-time code)/i;
const NEGATION = /(never|not |no |without|refus|must not|ممنوع|مش |ما |لا )/i;
const ALLOWED_AGENT_CREDENTIAL = /(BO_OWNER_PASSWORD|synthetic (TEST_ONLY )?fixture credential)/gi;

test("sheet exists and is the S04 sheet", () => {
  assert.ok(lines.length > 50);
  assert.match(text, /S04/);
});

test("agent rows and agent steps never ask an agent to hold or type a password or MFA code", () => {
  const s4 = text.indexOf("## 4. Agent steps");
  const s5 = text.indexOf("## 5. Rollback");
  assert.ok(s4 > 0 && s5 > s4);
  const agentText = [...lines.filter((l) => /^\| Agent/.test(l)).map((l) => l.split("|").slice(1, 3).join(" ")), text.slice(s4, s5)];
  for (const chunk of agentText) {
    const cleaned = chunk.replace(ALLOWED_AGENT_CREDENTIAL, "");
    assert.doesNotMatch(cleaned, SECRET, `agent instruction mentions a secret: ${chunk.slice(0, 120)}`);
  }
});

test("any line that mentions an agent together with a password or MFA code is a prohibition", () => {
  for (const l of lines) {
    const cells = l.split("|").map((c) => c.trim()).filter(Boolean);
    const isActorRow = /^\|/.test(l) && cells.length === 3 && /^(Founder|Agent)/.test(cells[0]);
    const scanned = isActorRow ? cells.slice(0, 2).join(" ") : l; // the third cell of an actor row is the "Never does" column
    if (!/agent/i.test(scanned) || !SECRET.test(scanned.replace(ALLOWED_AGENT_CREDENTIAL, ""))) continue;
    assert.match(scanned, NEGATION, `not a prohibition: ${l.slice(0, 140)}`);
  }
});

test("pilot host appears only as a forbidden target, never in a URL or command", () => {
  const hits = lines.filter((l) => l.includes(PILOT));
  assert.ok(hits.length >= 2, "the sheet must still name the pilot host as forbidden");
  for (const l of hits) {
    assert.doesNotMatch(l, /(https?:\/\/clinics|curl\s|--(base-url|host|test-host)[ =]\S*clinics)/, `pilot host in a command: ${l.slice(0, 140)}`);
    const cells = l.split("|").map((c) => c.trim()).filter(Boolean);
    const inNeverColumn = /^\|/.test(l) && cells.length === 3 && cells[2].includes(PILOT);
    assert.ok(inNeverColumn || NEGATION.test(l), `pilot host without a prohibition: ${l.slice(0, 140)}`);
  }
});

test("the only URL host in the sheet is the Demo host", () => {
  const hosts = [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase());
  assert.ok(hosts.length > 0);
  for (const h of hosts) assert.equal(h, DEMO, `unexpected URL host ${h}`);
});

test("stale PR 736 wording is gone: gate 3 is PR 742, merged; remaining step is the governed Demo deploy", () => {
  assert.match(text, /PR 742/);
  assert.doesNotMatch(text, /Gate 3[^\n]{0,400}\*\*not built\*\*/i);
  assert.doesNotMatch(text, /PR 736 (review|reviewed)/);
  assert.doesNotMatch(text, /Built in PR 736/);
  assert.match(text, /governed Demo deploy/);
  assert.match(text, /CodeSha256/);
});
