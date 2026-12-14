import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { localizedSpecialty, parseSearchQuery, persistFilters } from "./search-filter-persistence.core";

describe("P2.41 search filter persistence", () => {
  it("parses /ar/search?area=Maadi&specialty=paediatrics with Arabic label immediately", () => {
    const f = parseSearchQuery("/ar/search?area=Maadi&specialty=paediatrics");
    assert.ok(f);
    assert.equal(f!.area, "Maadi");
    assert.equal(f!.specialty, "paediatrics");
    assert.equal(f!.lang, "ar");
    assert.equal(localizedSpecialty(f!), "طب الأطفال");
  });

  it("round-trips filters through persist without dropping params", () => {
    const f = parseSearchQuery("/ar/search?area=Maadi&specialty=paediatrics")!;
    const again = parseSearchQuery(persistFilters(f));
    assert.deepEqual(again, f);
  });
});
