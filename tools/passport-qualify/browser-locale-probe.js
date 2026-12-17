// Paste into the in-app browser (or any browser console) on https://clinics.test.kiorly.com/p/<unknown-slug>. Read-only: it clicks the language buttons only.
// Result is saved by hand to evidence/browser-locale.json (capturedWith: "in-app browser, desktop viewport"). Not a device, not a screen reader.
(async () => {
  await new Promise((r) => setTimeout(r, 2500));
  const out = {};
  const btns = [...document.querySelectorAll('[data-testid="passport-portal-page"] button[lang]')];
  out.buttons = btns.map((b) => b.lang);
  for (const b of btns) {
    b.click(); await new Promise((r) => setTimeout(r, 400));
    const root = document.querySelector('[data-testid="passport-portal-page"]');
    const rects = btns.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    out[b.lang] = { htmlLang: document.documentElement.lang, htmlDir: document.documentElement.dir, computedDirection: getComputedStyle(root).direction, text: root.innerText.replace(/\s+/g, ' ').slice(0, 160), minTarget: Math.min(...rects.flat()), skipLink: !!document.querySelector('a[href^="#"]') };
  }
  out.robots = document.querySelector('meta[name=robots]')?.content;
  return JSON.stringify(out);
})();
