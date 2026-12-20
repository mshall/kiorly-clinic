import { test } from "node:test";
import assert from "node:assert/strict";
import { safeCheckoutHref } from "./safe-checkout";
import { cspFor, cspProblems, inlineScriptHashes, withCsp } from "../../../scripts/csp.mjs";

test("pay link: only an https checkout (or localhost in development), never javascript:, data: or credentials; listed hosts enforced", () => {
  assert.equal(safeCheckoutHref("https://pay.kiorly.example/c/1", ""), "https://pay.kiorly.example/c/1");
  assert.equal(safeCheckoutHref("javascript:alert(1)", ""), null);
  assert.equal(safeCheckoutHref("data:text/html,x", ""), null);
  assert.equal(safeCheckoutHref("http://pay.kiorly.example/c", ""), null);
  assert.equal(safeCheckoutHref("https://a:b@pay.kiorly.example/c", ""), null);
  assert.equal(safeCheckoutHref("http://localhost:4000/pay", ""), "http://localhost:4000/pay");
  assert.equal(safeCheckoutHref("https://evil.example/c", "pay.kiorly.example, *.psp.example"), null);
  assert.equal(safeCheckoutHref("https://eu.psp.example/c", "pay.kiorly.example, *.psp.example"), "https://eu.psp.example/c");
  assert.equal(safeCheckoutHref(null), null);
});

test("document policy (scripts/csp.mjs): strict script-src with the hash of each inline script; the checker catches every weakening", () => {
  const html = `<!doctype html><html><head><meta charset="UTF-8" /><script>boot()</script></head><body><script type="module" src="/assets/i.js"></script></body></html>`;
  const built = withCsp(html, { VITE_API_URL: "https://api.clinic.example" });
  assert.deepEqual(cspProblems(built), []);
  const policy = cspFor(html, {});
  assert.match(policy, new RegExp(`script-src 'self' ${inlineScriptHashes(html)[0]!.replace(/[+/=]/g, (c) => `\\${c}`)}`));
  assert.doesNotMatch(policy.split(";").find((d) => d.trim().startsWith("script-src "))!, /unsafe-inline|unsafe-eval|https:/);
  assert.ok(cspProblems(built.replace("boot()", "evil()")).some((p) => /not allowed by the policy/.test(p)), "a changed inline script is caught");
  assert.ok(cspProblems(built.replace("<body>", `<body onload="x()">`)).some((p) => /inline event handler/.test(p)));
  assert.ok(cspProblems(built.replace("</body>", `<script src="https://cdn.evil.example/x.js"></script></body>`)).some((p) => /Subresource Integrity/.test(p)));
  assert.deepEqual(cspProblems(html), ["no Content-Security-Policy meta"]);
});
