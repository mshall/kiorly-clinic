import { expect, test, type Page } from "@playwright/test";

/**
 * W330: real-browser coverage of the image crop dialog (react-image-crop), added with the 11.1.2 -> 12.0.1 bump.
 * Synthetic 800x600 image, no API. Every metric the test reads is also printed as `METRIC <name> <json>` so runs against two
 * library versions can be compared side by side.
 */
declare global {
  interface Window { __cropResult?: { name: string; type: string; size: number; width: number; height: number; crop: Box } }
}

const metric = (name: string, v: unknown) => console.log(`METRIC ${name} ${JSON.stringify(v)}`);

type Box = { x: number; y: number; width: number; height: number };
const box = async (page: Page, sel: string): Promise<Box> => {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error(`no box for ${sel}`);
  return b;
};
const SEL = ".ReactCrop__crop-selection";
const IMG = ".ReactCrop img";

async function open(page: Page, lng: "en" | "ar") {
  await page.goto(`/?lng=${lng}`);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(SEL)).toBeVisible();
  await settle(page);
}

/** The dialog zooms in on open: wait until the selection and the image stop moving so geometry is measured at rest. */
async function settle(page: Page) {
  let last = "";
  for (let i = 0; i < 40; i++) {
    const cur = JSON.stringify([await box(page, SEL), await box(page, IMG)].map((b) => [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 10))));
    if (cur === last) return;
    last = cur;
    await page.waitForTimeout(150);
  }
  throw new Error("crop geometry never settled");
}

for (const lng of ["en", "ar"] as const) {
  test.describe(`crop dialog (${lng})`, () => {
    test("opens with a synthetic photo and a centred 1:1 crop of 80% width", async ({ page }) => {
      await open(page, lng);
      const dir = await page.evaluate(() => document.documentElement.dir);
      expect(dir).toBe(lng === "ar" ? "rtl" : "ltr");
      const img = await box(page, IMG);
      const sel = await box(page, SEL);
      metric(`${lng}.initial`, { img, sel });
      // 80% of the width, clamped to the image height for a 1:1 box on a landscape photo
      expect(sel.width / img.width).toBeGreaterThan(0.7);
      expect(sel.width).toBeLessThanOrEqual(img.width + 1);
      expect(sel.height).toBeLessThanOrEqual(img.height + 1);
      expect(sel.width / sel.height).toBeCloseTo(1, 1);
      // centred
      expect(sel.x + sel.width / 2).toBeCloseTo(img.x + img.width / 2, 0);
      expect(sel.y + sel.height / 2).toBeCloseTo(img.y + img.height / 2, 0);
      // 8 handles exist (4 corners + 4 edges; edges hidden only when aspect is fixed)
      const handles = await page.locator(".ReactCrop__drag-handle").count();
      metric(`${lng}.handles`, handles);
      expect(handles).toBeGreaterThanOrEqual(4);
      const hs = await box(page, ".ReactCrop__drag-handle.ord-se");
      metric(`${lng}.handleSize`, { w: hs.width, h: hs.height });
      expect(hs.width).toBeGreaterThanOrEqual(10);
      // the image itself is never mirrored: red marker pixel stays top-left in rendered image
      const px = await page.evaluate(async () => {
        const im = document.querySelector<HTMLImageElement>(".ReactCrop img")!;
        const c = document.createElement("canvas");
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext("2d")!.drawImage(im, 0, 0);
        const d = (x: number, y: number) => Array.from(c.getContext("2d")!.getImageData(x, y, 1, 1).data.slice(0, 3));
        return { dir: getComputedStyle(im).direction, tl: d(10, 10), br: d(790, 590), transform: getComputedStyle(im).transform };
      });
      expect(px.tl).toEqual([220, 38, 38]);
      expect(px.br).toEqual([37, 99, 235]);
      expect(px.transform === "none" || px.transform === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);
    });

    test("drag-resizes with the mouse from a corner handle and moves the selection", async ({ page }) => {
      await open(page, lng);
      const before = await box(page, SEL);
      const se = await box(page, ".ReactCrop__drag-handle.ord-se");
      const cx = se.x + se.width / 2, cy = se.y + se.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx - 60, cy - 60, { steps: 8 });
      await page.mouse.up();
      await settle(page);
      const after = await box(page, SEL);
      metric(`${lng}.dragResize`, { before, after });
      expect(after.width).toBeLessThan(before.width - 40);
      expect(Math.abs(after.x - before.x)).toBeLessThan(2); // opposite (nw) corner stays put
      expect(Math.abs(after.y - before.y)).toBeLessThan(2);
      // drag the body to move
      const mid = { x: after.x + after.width / 2, y: after.y + after.height / 2 };
      await page.mouse.move(mid.x, mid.y);
      await page.mouse.down();
      await page.mouse.move(mid.x + 30, mid.y + 20, { steps: 6 });
      await page.mouse.up();
      const moved = await box(page, SEL);
      metric(`${lng}.dragMove`, { after, moved });
      expect(moved.x).toBeGreaterThan(after.x + 20);
      expect(moved.width).toBeCloseTo(after.width, 0);
    });

    test("keyboard: the selection and handles are focusable (focus visible) and arrow keys nudge and resize", async ({ page }) => {
      await open(page, lng);
      const se0 = await box(page, ".ReactCrop__drag-handle.ord-se");
      await page.mouse.move(se0.x + se0.width / 2, se0.y + se0.height / 2);
      await page.mouse.down();
      await page.mouse.move(se0.x - 90, se0.y - 90, { steps: 8 }); // leave room to nudge down and right
      await page.mouse.up();
      await settle(page);
      const selLoc = page.locator(SEL);
      await selLoc.focus();
      await expect(selLoc).toBeFocused();
      const outline = await selLoc.evaluate((e) => getComputedStyle(e).outlineStyle + " " + getComputedStyle(e).outlineWidth);
      metric(`${lng}.focusOutline`, outline);
      expect(outline).not.toMatch(/^none/);
      const b0 = await box(page, SEL);
      await page.keyboard.press("ArrowRight");
      const b1 = await box(page, SEL);
      await page.keyboard.press("ArrowDown");
      const b2 = await box(page, SEL);
      await page.keyboard.press("Shift+ArrowRight");
      const b3 = await box(page, SEL);
      metric(`${lng}.keyNudge`, { dx1: b1.x - b0.x, dy1: b2.y - b1.y, dxShift: b3.x - b2.x, w: [b0.width, b3.width] });
      expect(b1.x - b0.x).toBeGreaterThan(0);          // arrows move the selection; direction is physical, never flipped by RTL
      expect(b2.y - b1.y).toBeGreaterThan(0);
      expect(b3.x - b2.x).toBeGreaterThan(b1.x - b0.x); // Shift = bigger step
      await page.keyboard.press("ArrowLeft");
      const b4 = await box(page, SEL);
      expect(b4.x).toBeLessThan(b3.x);
      // handle: focus the se corner and resize with the arrow keys
      const handle = page.locator(".ReactCrop__drag-handle.ord-se");
      await handle.focus();
      await expect(handle).toBeFocused();
      const w0 = (await box(page, SEL)).width;
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      const w1 = (await box(page, SEL)).width;
      metric(`${lng}.keyResize`, { w0, w1, perPress: (w0 - w1) / 2 });
      expect(w1).toBeLessThan(w0);
      expect(w0 - w1).toBeGreaterThan(0);
    });

    test("Escape and Cancel close the dialog without applying", async ({ page }) => {
      await open(page, lng);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await page.evaluate(() => window.__cropResult)).toBeUndefined();
      await page.getByTestId("reopen").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.locator(SEL)).toBeVisible();
      const buttons = page.getByRole("dialog").getByRole("button");
      // Cancel is the first footer button (before Apply)
      await page.getByRole("dialog").locator("button", { hasText: lng === "ar" ? "إلغاء" : "Cancel" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await buttons.count()).toBe(0);
      expect(await page.evaluate(() => window.__cropResult)).toBeUndefined();
    });

    test("Apply crop -> confirm produces a PNG of the expected dimensions from the selected area", async ({ page }) => {
      await open(page, lng);
      const img = await box(page, IMG);
      const sel = await box(page, SEL);
      const se = await box(page, ".ReactCrop__drag-handle.ord-se");
      // shrink with the mouse so the crop is a known fraction of the image
      const cx = se.x + se.width / 2, cy = se.y + se.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx - 80, cy - 80, { steps: 8 });
      await page.mouse.up();
      await settle(page);
      const fin = await box(page, SEL);
      await page.getByRole("dialog").locator("button", { hasText: lng === "ar" ? "تطبيق القص" : "Apply crop" }).click();
      await page.getByRole("dialog").last().locator("button", { hasText: lng === "ar" ? "قص وحفظ" : "Crop and save" }).click();
      await page.waitForFunction(() => window.__cropResult !== undefined);
      const r = (await page.evaluate(() => window.__cropResult))!;
      const scale = 800 / img.width;
      metric(`${lng}.result`, { r, img, sel, fin, scale });
      expect(r.type).toBe("image/png");
      expect(r.name).toBe("synthetic-photo.png");
      expect(Math.abs(r.width - fin.width * scale)).toBeLessThanOrEqual(4);
      expect(Math.abs(r.height - fin.height * scale)).toBeLessThanOrEqual(4);
      expect(r.width).toBeGreaterThan(4);
      expect(r.size).toBeGreaterThan(0);
      expect(Math.abs(r.crop.width - fin.width)).toBeLessThanOrEqual(2); // PixelCrop is in displayed CSS px
    });
  });
}
