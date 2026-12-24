/**
 * G01 S12-R021 (Clinic side only): the partner-facing views the Clinic serves to Kiorly cannot be opened anonymously.
 * Synthetic scanner over production controllers; no database. The wider "all user-facing views" sweep spans three repositories and is NOT proven here.
 *
 *  - every controller under `marketplace/v1` or `direct/v1` sits behind the signed partner guard declared on the class itself
 *    (MarketplaceAuthGuard / DirectSiteAuthGuard), so a route added later cannot forget it;
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

const SRC = join(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(p) && !p.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

/** Partner-facing controllers (route prefix `marketplace/v1` or `direct/v1`) whose class declaration lacks the signed partner guard. */
export function unguardedPartnerControllers(files: Array<{ rel: string; text: string }>): string[] {
  const bad: string[] = [];
  for (const f of files) {
    const lines = f.text.split("\n");
    lines.forEach((line, i) => {
      const m = line.match(/^@Controller\("((?:marketplace\/v1|direct\/v1)[^"]*)"\)/);
      if (!m) return;
      const decorators = lines.slice(i, i + 4).join("\n");
      if (!/@UseGuards\((?:[^)]*,\s*)?(?:MarketplaceAuthGuard|DirectSiteAuthGuard)\b/.test(decorators)) bad.push(`${f.rel}:${i + 1} ${m[1]}`);
    });
  }
  return bad;
}

describe("S12-R021 partner-facing Clinic views are behind the signed partner guard", () => {
  const files = walk(SRC).map((p) => ({ rel: relative(SRC, p), text: readFileSync(p, "utf8") }));

  it("every marketplace/v1 and direct/v1 controller declares MarketplaceAuthGuard or DirectSiteAuthGuard on the class", () => {
    const partner = files.flatMap((f) => f.text.split("\n").filter((l) => /^@Controller\("(?:marketplace\/v1|direct\/v1)/.test(l)));
    assert.ok(partner.length >= 12, `found ${partner.length} partner controllers`);
    assert.deepEqual(unguardedPartnerControllers(files), []);
  });
  it("red-first: the scanner reports a synthetic partner controller with no guard, and accepts a guarded one", () => {
    const open = '@Controller("marketplace/v1/new-view")\nexport class NewViewController {}';
    const wrongGuard = '@Controller("direct/v1")\n@UseGuards(JwtAuthGuard)\nexport class X {}';
    const ok = '@Controller("marketplace/v1/new-view")\n@UseGuards(MarketplaceAuthGuard)\nexport class NewViewController {}';
    assert.equal(unguardedPartnerControllers([{ rel: "a.ts", text: open }]).length, 1);
    assert.equal(unguardedPartnerControllers([{ rel: "b.ts", text: wrongGuard }]).length, 1);
    assert.deepEqual(unguardedPartnerControllers([{ rel: "c.ts", text: ok }]), []);
  });
});
