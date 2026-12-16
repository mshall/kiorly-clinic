import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dedupeDecision, findDuplicateDocument, sha256Hex } from "./storage-dedupe.core";

const HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"; // sha256("abc")
const OTHER_HASH = sha256Hex("def"); // a distinct digest from the "abc" vector

describe("sha256Hex", () => {
  it("hashes 'abc' to the known SHA-256 test vector", () => {
    assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("hashes a Buffer identically to the equivalent UTF-8 string", () => {
    assert.equal(sha256Hex(Buffer.from("abc", "utf8")), sha256Hex("abc"));
    assert.equal(sha256Hex(Buffer.from("clinic document bytes")), sha256Hex("clinic document bytes"));
  });

  it("hashes the empty input to the known empty SHA-256 digest", () => {
    assert.equal(sha256Hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    assert.equal(sha256Hex(Buffer.alloc(0)), sha256Hex(""));
  });
});

describe("findDuplicateDocument", () => {
  const existing = [
    { id: "doc-1", sha256: HASH, sizeBytes: 3 },
    { id: "doc-2", sha256: OTHER_HASH, sizeBytes: 99 },
  ];

  it("finds a duplicate when sha256 and sizeBytes both match", () => {
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 3 }, existing), "doc-1");
  });

  it("returns the matching document's id when it is not the first existing row", () => {
    assert.equal(findDuplicateDocument({ sha256: OTHER_HASH, sizeBytes: 99 }, existing), "doc-2");
  });

  it("does not match the same sha256 when sizeBytes differs", () => {
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 4 }, existing), null);
  });

  it("does not match the same sizeBytes when sha256 differs", () => {
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 99 }, existing), null);
  });

  it("never matches an existing document whose sha256 is null or blank", () => {
    const rows = [
      { id: "null-hash", sha256: null, sizeBytes: 3 },
      { id: "empty-hash", sha256: "", sizeBytes: 3 },
      { id: "blank-hash", sha256: "   \t ", sizeBytes: 3 },
    ];
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 3 }, rows), null);
    assert.equal(findDuplicateDocument({ sha256: "   ", sizeBytes: 3 }, rows), null);
  });

  it("never matches when the candidate sha256 is null or blank", () => {
    const rows = [{ id: "doc-1", sha256: HASH, sizeBytes: 3 }];
    assert.equal(findDuplicateDocument({ sha256: "", sizeBytes: 3 }, rows), null);
    assert.equal(findDuplicateDocument({ sha256: "  \n ", sizeBytes: 3 }, rows), null);
    // @ts-expect-error the runtime may hand a null hash even though the type forbids it
    assert.equal(findDuplicateDocument({ sha256: null, sizeBytes: 3 }, rows), null);
  });

  it("returns null when there are no existing documents", () => {
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 3 }, []), null);
  });

  it("skips non-matching rows and returns the first matching id", () => {
    const rows = [
      { id: "doc-null", sha256: null, sizeBytes: 3 },
      { id: "doc-size", sha256: HASH, sizeBytes: 4 },
      { id: "doc-a", sha256: HASH, sizeBytes: 3 },
      { id: "doc-b", sha256: HASH, sizeBytes: 3 },
    ];
    assert.equal(findDuplicateDocument({ sha256: HASH, sizeBytes: 3 }, rows), "doc-a");
  });

  it("treats hash matching as trimmed hex (case-insensitive)", () => {
    assert.equal(
      findDuplicateDocument({ sha256: ` ${HASH.toUpperCase()} `, sizeBytes: 3 }, existing),
      "doc-1",
    );
  });
});

describe("dedupeDecision", () => {
  const existing = [
    { id: "doc-1", sha256: HASH, sizeBytes: 3 },
    { id: "doc-null", sha256: null, sizeBytes: 3 },
  ];

  it("returns DUPLICATE with duplicateOf and does not charge bytes again", () => {
    assert.deepEqual(dedupeDecision({ sha256: HASH, sizeBytes: 3 }, existing), {
      kind: "DUPLICATE",
      duplicateOf: "doc-1",
      chargeBytes: false,
    });
  });

  it("returns NEW and charges bytes when no existing document matches", () => {
    assert.deepEqual(dedupeDecision({ sha256: HASH, sizeBytes: 4 }, existing), {
      kind: "NEW",
      duplicateOf: null,
      chargeBytes: true,
    });
  });

  it("returns NEW and charges bytes when there are no existing documents", () => {
    assert.deepEqual(dedupeDecision({ sha256: HASH, sizeBytes: 3 }, []), {
      kind: "NEW",
      duplicateOf: null,
      chargeBytes: true,
    });
  });

  it("returns NEW and charges bytes for a blank sha256 even against a null-hash row of equal size", () => {
    assert.deepEqual(dedupeDecision({ sha256: "  ", sizeBytes: 3 }, existing), {
      kind: "NEW",
      duplicateOf: null,
      chargeBytes: true,
    });
  });

  it("returns NEW and charges bytes when a null-hash existing row has the same size (never matches)", () => {
    assert.deepEqual(
      dedupeDecision({ sha256: HASH, sizeBytes: 3 }, [{ id: "doc-null", sha256: null, sizeBytes: 3 }]),
      { kind: "NEW", duplicateOf: null, chargeBytes: true },
    );
  });
});
