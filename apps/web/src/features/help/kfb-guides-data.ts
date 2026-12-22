import type { KfbGuide } from "./kfb-guides";

const modules = import.meta.glob<{ default: KfbGuide }>("../../../../../Docs/guides/clinic/guides/!(index).json", { eager: true });

/** Guides authored in `Docs/guides/clinic/guides` (bundled at build time; no network). */
export const KFB_GUIDES: KfbGuide[] = Object.values(modules)
  .map((m) => m.default)
  .filter((g): g is KfbGuide => Boolean(g?.guideId && g.locales));
