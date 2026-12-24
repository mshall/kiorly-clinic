/**
 * W239: ordered, acknowledged, retried upload of scribe audio chunks.
 *
 * Why this exists: the panel used to number a chunk only after an async base64 step, never
 * retried, swallowed a failed upload, and called /stop without waiting for the final chunk that
 * MediaRecorder emits AFTER stop(). Here the sequence number is assigned synchronously in
 * recording order, each chunk is retried with backoff, and `flush()` resolves only when every
 * chunk is either acknowledged or has permanently failed, so the caller can refuse to draft.
 */
export type ChunkSource = { size: number; type: string; arrayBuffer(): Promise<ArrayBuffer> };
export type ChunkStatus = "queued" | "sending" | "sent" | "failed";

export type UploaderSnapshot = {
  total: number;
  sent: number;
  failedSeqs: number[];
  pending: number;
};

export type UploaderOptions = {
  send: (chunk: { seq: number; mimeType: string; payloadB64: string }) => Promise<unknown>;
  maxAttempts?: number;
  backoffMs?: (failedAttempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
};

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export class ScribeChunkUploader {
  private readonly status: ChunkStatus[] = [];
  private readonly sources: ChunkSource[] = [];
  private tail: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<(s: UploaderSnapshot) => void>();
  private readonly maxAttempts: number;
  private readonly backoffMs: (n: number) => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: UploaderOptions) {
    this.maxAttempts = opts.maxAttempts ?? 4;
    this.backoffMs = opts.backoffMs ?? ((n) => 500 * 2 ** (n - 1));
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** Assigns the sequence number synchronously (recording order) and queues the upload. */
  enqueue(chunk: ChunkSource): number {
    const seq = this.status.length;
    this.status.push("queued");
    this.sources.push(chunk);
    this.emit();
    this.tail = this.tail.then(() => this.run(seq));
    return seq;
  }

  /** Resolves when every chunk is acknowledged or has permanently failed. Never rejects. */
  async flush(): Promise<UploaderSnapshot> {
    let seen: Promise<void>;
    do {
      seen = this.tail;
      await seen;
    } while (seen !== this.tail);
    return this.snapshot();
  }

  /** Re-queues permanently failed chunks (in sequence order) and waits for them. */
  async retryFailed(): Promise<UploaderSnapshot> {
    for (let seq = 0; seq < this.status.length; seq += 1) {
      if (this.status[seq] === "failed") {
        this.status[seq] = "queued";
        this.tail = this.tail.then(() => this.run(seq));
      }
    }
    this.emit();
    return this.flush();
  }

  snapshot(): UploaderSnapshot {
    const failedSeqs: number[] = [];
    let sent = 0;
    let pending = 0;
    this.status.forEach((s, i) => {
      if (s === "sent") sent += 1;
      else if (s === "failed") failedSeqs.push(i);
      else pending += 1;
    });
    return { total: this.status.length, sent, failedSeqs, pending };
  }

  subscribe(fn: (s: UploaderSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const s = this.snapshot();
    this.listeners.forEach((fn) => fn(s));
  }

  private async run(seq: number): Promise<void> {
    this.status[seq] = "sending";
    this.emit();
    const chunk = this.sources[seq]!;
    let payloadB64: string;
    try {
      payloadB64 = bytesToBase64(new Uint8Array(await chunk.arrayBuffer()));
    } catch {
      this.status[seq] = "failed";
      this.emit();
      return;
    }
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        await this.opts.send({ seq, mimeType: chunk.type || "audio/webm", payloadB64 });
        this.status[seq] = "sent";
        this.emit();
        return;
      } catch {
        if (attempt < this.maxAttempts) await this.sleep(this.backoffMs(attempt));
      }
    }
    this.status[seq] = "failed";
    this.emit();
  }
}
