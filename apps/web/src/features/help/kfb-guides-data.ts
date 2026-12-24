import type { KfbGuide } from "./kfb-guides";

const modules = import.meta.glob<{ default: KfbGuide }>("../../../../../Docs/guides/clinic/guides/*.json", { eager: true });

/** `*.json` (extglob `!(index)` matched nothing in the production build); index.json has no guideId/locales and is filtered out below. Guides authored in `Docs/guides/clinic/guides` (bundled at build time; no network). */
export const KFB_GUIDES: KfbGuide[] = Object.values(modules)
  .map((m) => m.default)
  .filter((g): g is KfbGuide => Boolean(g?.guideId && g.locales));
