import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ScribeChunkUploader, type ChunkSource } from "./scribe-chunk-uploader";

const noSleep = async () => {};
function blob(text: string, delayMs = 0): ChunkSource {
  const bytes = new TextEncoder().encode(text);
  return {
    size: bytes.length,
    type: "audio/webm",
    arrayBuffer: async () => {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return bytes.buffer.slice(0) as ArrayBuffer;
    },
  };
}

describe("ScribeChunkUploader (W239)", () => {
  it("assigns sequence numbers in recording order even when encoding finishes out of order", async () => {
    const received: number[] = [];
    const u = new ScribeChunkUploader({ send: async (c) => void received.push(c.seq), sleep: noSleep });
    assert.equal(u.enqueue(blob("slow", 30)), 0);
    assert.equal(u.enqueue(blob("fast", 0)), 1);
    const snap = await u.flush();
    assert.deepEqual(received, [0, 1]);
    assert.deepEqual(snap, { total: 2, sent: 2, failedSeqs: [], pending: 0 });
  });

  it("retries a transient failure and reports the chunk as sent", async () => {
    let calls = 0;
    const u = new ScribeChunkUploader({
      send: async () => {
        calls += 1;
        if (calls < 3) throw new Error("network");
      },
      sleep: noSleep,
    });
    u.enqueue(blob("a"));
    const snap = await u.flush();
    assert.equal(calls, 3);
    assert.equal(snap.sent, 1);
    assert.deepEqual(snap.failedSeqs, []);
  });

  it("a chunk that keeps failing is reported as failed, never silently dropped, and later chunks still go", async () => {
    const sentSeqs: number[] = [];
    const u = new ScribeChunkUploader({
      send: async (c) => {
        if (c.seq === 2) throw new Error("network down");
        sentSeqs.push(c.seq);
      },
      maxAttempts: 3,
      sleep: noSleep,
    });
    for (const t of ["a", "b", "c", "d"]) u.enqueue(blob(t));
    const snap = await u.flush();
    assert.deepEqual(sentSeqs, [0, 1, 3]);
    assert.deepEqual(snap, { total: 4, sent: 3, failedSeqs: [2], pending: 0 });
  });

  it("flush waits for a chunk enqueued after flush was requested (the final chunk emitted after stop)", async () => {
    const sentSeqs: number[] = [];
    const u = new ScribeChunkUploader({ send: async (c) => void sentSeqs.push(c.seq), sleep: noSleep });
    u.enqueue(blob("a"));
    const flushing = u.flush();
    u.enqueue(blob("tail", 10));
    const snap = await flushing;
    assert.deepEqual(sentSeqs, [0, 1]);
    assert.equal(snap.sent, 2);
  });

  it("retryFailed re-sends only the failed chunks once the network is back", async () => {
    let online = false;
    const sentSeqs: number[] = [];
    const u = new ScribeChunkUploader({
      send: async (c) => {
        if (!online && c.seq === 1) throw new Error("offline");
        sentSeqs.push(c.seq);
      },
      maxAttempts: 2,
      sleep: noSleep,
    });
    u.enqueue(blob("a"));
    u.enqueue(blob("b"));
    u.enqueue(blob("c"));
    assert.deepEqual((await u.flush()).failedSeqs, [1]);
    online = true;
    const snap = await u.retryFailed();
    assert.deepEqual(sentSeqs, [0, 2, 1]);
    assert.deepEqual(snap, { total: 3, sent: 3, failedSeqs: [], pending: 0 });
  });

  it("an unreadable chunk is a failure, not an exception", async () => {
    const u = new ScribeChunkUploader({ send: async () => {}, sleep: noSleep });
    u.enqueue({ size: 1, type: "audio/webm", arrayBuffer: async () => { throw new Error("blob gone"); } });
    assert.deepEqual((await u.flush()).failedSeqs, [0]);
  });

  it("encodes the payload as base64 of the original bytes", async () => {
    let payload = "";
    const u = new ScribeChunkUploader({ send: async (c) => void (payload = c.payloadB64), sleep: noSleep });
    u.enqueue(blob("synthetic-audio"));
    await u.flush();
    assert.equal(Buffer.from(payload, "base64").toString(), "synthetic-audio");
  });
});
