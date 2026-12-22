import { ListChecks } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";
import { mapApiRole } from "@/lib/roles";
import { KFB_GUIDES } from "./kfb-guides-data";
import { blockFor, guidesForRole, inlineSegments, isRtlLocale, isUnreviewed, safeDeepLink, searchGuides, toKfbLocale, type KfbGuide } from "./kfb-guides";

function GuideItem({ guide, locale }: { guide: KfbGuide; locale: ReturnType<typeof toKfbLocale> }) {
  const { t } = useTranslation();
  const picked = blockFor(guide, locale);
  if (!picked) return null;
  const { block, usedLocale } = picked;
  const link = safeDeepLink(guide.deepLink);
  const gated = (guide.gates ?? []).length > 0;
  return (
    <details className="rounded-lg border border-border/60 bg-card/40 p-3" data-testid={`kfb-guide-${guide.guideId}`}>
      <summary className="cursor-pointer text-sm font-medium focus-visible:outline-2">{block.title}</summary>
      <div dir={isRtlLocale(usedLocale) ? "rtl" : "ltr"} lang={usedLocale} className="mt-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          {isUnreviewed(block) ? <Badge variant="secondary" className="text-[10px]">{t("help.kfb.draft")}</Badge> : null}
          {usedLocale !== locale ? <Badge variant="outline" className="text-[10px]">{t("help.kfb.fallback")}</Badge> : null}
          {gated ? <Badge variant="outline" className="text-[10px]">{t("help.kfb.needsFeature")}</Badge> : null}
        </div>
        <ol className="list-decimal space-y-2 ps-5 text-sm leading-relaxed">
          {block.steps.map((s) => (
            <li key={s.id}>
              {inlineSegments(s.text).map((seg, i) => (seg.bold ? <strong key={i}>{seg.text}</strong> : <span key={i}>{seg.text}</span>))}
            </li>
          ))}
        </ol>
        {link ? (
          <Link to={link} className="text-sm font-medium text-primary underline-offset-2 hover:underline" data-testid={`kfb-open-${guide.guideId}`}>
            {t("help.kfb.open")}
          </Link>
        ) : null}
      </div>
    </details>
  );
}

/** Step-by-step KFB guides for the signed-in role, in the UI language (ar/en/fr/es). */
export function KfbGuidesSection() {
  const { t, i18n } = useTranslation();
  const locale = toKfbLocale(i18n.language);
  const user = useAuthStore((s) => s.user);
  const [query, setQuery] = useState("");
  const role = user?.role ? mapApiRole(user.role) : undefined;
  const mine = useMemo(() => guidesForRole(KFB_GUIDES, role), [role]);
  const shown = useMemo(() => searchGuides(mine, query, locale), [mine, query, locale]);
  if (mine.length === 0) return null;
  return (
    <section className="space-y-2" data-testid="kfb-guides">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <ListChecks className="size-4" />
        {t("help.kfb.title")}
      </h2>
      <p className="text-xs text-muted-foreground">{t("help.kfb.subtitle")}</p>
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("help.kfb.search")} aria-label={t("help.kfb.search")} data-testid="kfb-search" />
      <p className="text-xs text-muted-foreground" role="status">{t("help.centre.results", { count: shown.length })}</p>
      <div className="space-y-2">{shown.map((g) => <GuideItem key={g.guideId} guide={g} locale={locale} />)}</div>
    </section>
  );
}
