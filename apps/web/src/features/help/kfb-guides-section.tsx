import { GuideViewer } from "@kiorly/ui-components/guides";
import { ListChecks } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/stores/auth-store";
import { mapApiRole } from "@/lib/roles";
import { KFB_GUIDES } from "./kfb-guides-data";
import { ROLE_PERSONAS, toKfbLocale } from "./kfb-guides";

/** Step-by-step KFB guides for the signed-in role, in the UI language (ar/en/fr/es). The viewer is shared (`@kiorly/ui-components/guides`). */
export function KfbGuidesSection() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const role = user?.role ? mapApiRole(user.role) : undefined;
  return (
    <GuideViewer
      guides={KFB_GUIDES}
      locale={toKfbLocale(i18n.language)}
      allowedPersonas={role ? ROLE_PERSONAS[role] : null}
      title={<span className="inline-flex items-center gap-2"><ListChecks className="size-4" />{t("help.kfb.title")}</span>}
      subtitle={t("help.kfb.subtitle")}
      labels={{
        search: t("help.kfb.search"),
        draft: t("help.kfb.draft"),
        fallback: t("help.kfb.fallback"),
        needsFeature: t("help.kfb.needsFeature"),
        open: t("help.kfb.open"),
        results: (count) => t("help.centre.results", { count }),
      }}
      renderLink={(href, text) => <Link to={href}>{text}</Link>}
      className="mt-2"
    />
  );
}
