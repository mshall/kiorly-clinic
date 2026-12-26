import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { shouldUseNativeCameraPicker } from "./platform";

const savedWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
const savedNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function stub({ userAgent, maxTouchPoints, coarse, narrow }: { userAgent: string; maxTouchPoints: number; coarse: boolean; narrow: boolean }) {
  Object.defineProperty(globalThis, "window", {
    value: {
      matchMedia: (q: string) => ({
        matches: q.includes("pointer: coarse") ? coarse : q.includes("max-width: 768px") ? narrow : false
      })
    },
    configurable: true,
    writable: true
  });
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent, maxTouchPoints },
    configurable: true,
    writable: true
  });
}

afterEach(() => {
  if (savedWindowDescriptor === undefined) {
    delete (globalThis as any).window;
  } else {
    Object.defineProperty(globalThis, "window", savedWindowDescriptor);
  }
  if (savedNavigatorDescriptor === undefined) {
    delete (globalThis as any).navigator;
  } else {
    Object.defineProperty(globalThis, "navigator", savedNavigatorDescriptor);
  }
});

describe("shouldUseNativeCameraPicker", () => {
  it("returns false when no window at all", () => {
    delete (globalThis as any).window;
    assert.strictEqual(shouldUseNativeCameraPicker(), false);
  });

  it("returns true for Android user agent", () => {
    stub({ userAgent: "Android", maxTouchPoints: 0, coarse: false, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), true);
  });

  it("returns true for iPhone user agent", () => {
    stub({ userAgent: "iPhone", maxTouchPoints: 0, coarse: false, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), true);
  });

  it("returns true for iPad user agent", () => {
    stub({ userAgent: "iPad", maxTouchPoints: 0, coarse: false, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), true);
  });

  it("returns true for desktop with coarse pointer, touch points > 0, and narrow", () => {
    stub({ userAgent: "Desktop", maxTouchPoints: 1, coarse: true, narrow: true });
    assert.strictEqual(shouldUseNativeCameraPicker(), true);
  });

  it("returns false for desktop with fine pointer", () => {
    stub({ userAgent: "Desktop", maxTouchPoints: 0, coarse: false, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), false);
  });

  it("returns false for coarse pointer but zero touch points", () => {
    stub({ userAgent: "Desktop", maxTouchPoints: 0, coarse: true, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), false);
  });

  it("returns false for coarse pointer with touch but not narrow", () => {
    stub({ userAgent: "Desktop", maxTouchPoints: 1, coarse: true, narrow: false });
    assert.strictEqual(shouldUseNativeCameraPicker(), false);
  });
});
