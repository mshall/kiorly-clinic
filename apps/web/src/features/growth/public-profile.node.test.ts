import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { growthEn } from "./growth-strings";
import { marketingErrorKind } from "./provider-marketing-logic";
import { missingTarget, notReadyReasons, priceRange, weekdayLabel } from "./public-profile-logic";
import { recommendationTarget } from "./growth-logic";

const src = (f: string) => readFileSync(join(import.meta.dirname, f), "utf8");

describe("inline public profile (28 Nov 2026)", () => {
  it("no 'Open public page' button or string remains, and the card has no link to the page", () => {
    assert.ok(!("open" in growthEn.profile));
    const card = src("public-profile-card.tsx");
    assert.ok(!/profile-open|target="_blank" rel="noreferrer" data-testid="profile-open"/.test(card));
    assert.ok(!/profile-open/.test(src("growth-insights.tsx")));
  });
  it("not-ready reasons follow what is missing", () => {
    assert.deepEqual(notReadyReasons({ slug: null, bookableVisitTypes: 0, doctors: [] }), ["slug", "doctors", "types"]);
    assert.deepEqual(notReadyReasons({ slug: "a", bookableVisitTypes: 2, doctors: [{}] }), []);
  });
  it("price range ignores types without a fee", () => {
    assert.deepEqual(priceRange(["450.00", "270", null, ""]), { min: 270, max: 450 });
    assert.equal(priceRange([null]), null);
  });
  it("weekday names follow the locale and 0 is Sunday", () => {
    assert.match(weekdayLabel(0, "en-GB"), /Sun/);
    assert.match(weekdayLabel(6, "en-GB"), /Sat/);
    assert.match(weekdayLabel(0, "ar-EG"), /الأحد/);
  });
  it("fix targets: doctor items go to the listing profile, clinic items to the settings", () => {
    assert.equal(missingTarget("photo", "c1", "l1"), "/clinics/c1/kiorly-listings/l1/profile");
    assert.equal(missingTarget("fees", "c1", "l1"), "/clinics/c1?tab=settings");
    assert.equal(missingTarget("geo", "c1"), "/clinics/c1?tab=settings");
  });
});

describe("next-step items cannot be hidden", () => {
  it("no dismiss or snooze control, string, API call or test id exists in the Growth UI", () => {
    for (const f of ["growth-insights.tsx", "provider-marketing-api.ts", "provider-marketing-strings.ts"]) assert.ok(!/DISMISSED|SNOOZED|rec-dismiss|rec-snooze|recommendations\/.*\/state|useRecommendationState/.test(src(f)), f);
  });
  it("profile steps open the doctor who lacks the thing; others open the screen named by the rule", () => {
    const d = { clinicianId: "d", listingId: "L9", slug: null, nameEn: "", nameAr: "", titleEn: null, titleAr: null, specialty: null, languages: ["ar"], yearsExperience: null, hasPhoto: false, weekdays: [], completenessPercent: 50, missing: ["photo"] };
    assert.equal(recommendationTarget({ id: "PROFILE_PHOTO_MISSING", action: "profile" }, "c", [d]), "/clinics/c/kiorly-listings/L9/profile");
    assert.equal(recommendationTarget({ id: "ADD_LANGUAGE", action: "profile" }, "c", [d]), "/clinics/c/kiorly-listings/L9/profile");
    assert.equal(recommendationTarget({ id: "PAGE_NOT_READY", action: "page" }, "c", [d]), "/kiorly");
    assert.equal(recommendationTarget({ id: "X", action: "nope" as never }, "c"), "/clinics/c?tab=settings");
  });
});

describe("marketing errors are localized, never raw", () => {
  it("maps 403 FEATURE_DISABLED, other 403 and the rest", () => {
    assert.equal(marketingErrorKind({ status: 403, body: { code: "FEATURE_DISABLED" } }), "disabled");
    assert.equal(marketingErrorKind({ status: 403, body: { error: "FEATURE_DISABLED" } }), "disabled");
    assert.equal(marketingErrorKind({ status: 403, body: {} }), "forbidden");
    assert.equal(marketingErrorKind(new Error("boom")), "error");
  });
});
