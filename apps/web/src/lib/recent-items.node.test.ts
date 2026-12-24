import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addRecent, loadRecents, permittedRecents, recentsKey, saveRecents, RECENTS_MAX, type RecentItem, type RecentStorage } from "./recent-items";

const item = (id: string, capability?: string, at = 1): RecentItem => ({ kind: "patient", id, route: `/patients/${id}`, ...(capability ? { capability } : {}), at });
const memory = (): RecentStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const scope = { tenantId: "t1", userId: "u1" };

describe("recent permitted items", () => {
  it("keeps newest first, one entry per item, and a maximum", () => {
    let l: RecentItem[] = [];
    for (let i = 0; i < 15; i++) l = addRecent(l, item(`p${i}`, undefined, i));
    assert.equal(l.length, RECENTS_MAX);
    assert.equal(l[0]!.id, "p14");
    l = addRecent(l, item("p10", undefined, 99));
    assert.equal(l[0]!.id, "p10");
    assert.equal(l.filter((x) => x.id === "p10").length, 1);
  });

  it("revalidates after a role change: items the person may no longer open disappear and come back with the permission", () => {
    const list = [item("a", "billing"), item("b", "clinical"), item("c")];
    assert.deepEqual(permittedRecents(list, () => true).map((x) => x.id), ["a", "b", "c"]);
    assert.deepEqual(permittedRecents(list, (c) => c === "clinical").map((x) => x.id), ["b", "c"]);
    assert.deepEqual(permittedRecents(list, () => false).map((x) => x.id), ["c"]);
  });

  it("stores a lost permission nowhere", () => {
    const s = memory();
    saveRecents(s, scope, [item("a", "billing"), item("b")], (c) => c !== "billing");
    assert.deepEqual(loadRecents(s, scope).map((x) => x.id), ["b"]);
  });

  it("keeps people and organizations apart", () => {
    const s = memory();
    saveRecents(s, scope, [item("a")], () => true);
    assert.deepEqual(loadRecents(s, { tenantId: "t1", userId: "u2" }), []);
    assert.deepEqual(loadRecents(s, { tenantId: "t2", userId: "u1" }), []);
    assert.notEqual(recentsKey(scope), recentsKey({ tenantId: "t1", userId: "u2" }));
  });

  it("holds a pointer only: no label, name or record data is kept", () => {
    const s = memory();
    saveRecents(s, scope, [{ ...item("a"), label: "Synthetic Name", dob: "2000-01-01" } as RecentItem], () => true);
    const stored = s.data.get(recentsKey(scope))!;
    assert.ok(!/Synthetic Name|dob|label/.test(stored), stored);
    assert.ok(!/Synthetic Name|label/.test(JSON.stringify(addRecent([], { ...item("a"), label: "Synthetic Name" } as RecentItem))));
  });

  it("drops tampered or malformed entries instead of following them", () => {
    const s = memory();
    s.data.set(recentsKey(scope), JSON.stringify([item("ok"), { ...item("x"), route: "https://evil.example/" }, { ...item("y"), route: "//evil.example" }, { ...item("z"), route: "javascript:alert(1)" }, { kind: 1 }, null]));
    assert.deepEqual(loadRecents(s, scope).map((x) => x.id), ["ok"]);
    s.data.set(recentsKey(scope), "not json");
    assert.deepEqual(loadRecents(s, scope), []);
    assert.deepEqual(addRecent([], { ...item("q"), route: "//evil.example" }), []);
  });

  it("works without usable storage", () => {
    assert.deepEqual(loadRecents(undefined, scope), []);
    assert.doesNotThrow(() => saveRecents({ getItem: () => null, setItem: () => { throw new Error("blocked"); } }, scope, [item("a")], () => true));
  });
});
