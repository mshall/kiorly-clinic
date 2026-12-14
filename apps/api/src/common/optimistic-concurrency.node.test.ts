import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { concurrentEditDemo, saveIfMatch } from "./optimistic-concurrency.core";

describe("P0.09 optimistic concurrency", () => {
  it("matching version saves and bumps", () => {
    const r = saveIfMatch({ version: 1, value: { note: "a" } }, 1, { note: "b" });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.next.version, 2);
      assert.equal(r.next.value.note, "b");
    }
  });

  it("stale version refuses silent overwrite", () => {
    const r = saveIfMatch({ version: 3, value: { note: "server" } }, 2, { note: "client" });
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.code, "VERSION_CONFLICT");
      assert.equal(r.current.value.note, "server");
    }
  });

  it("two tabs: first wins, second conflicts", () => {
    const { first, second } = concurrentEditDemo({ version: 1, value: "base" }, "A", "B");
    assert.equal(first.ok, true);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.code, "VERSION_CONFLICT");
  });
});
