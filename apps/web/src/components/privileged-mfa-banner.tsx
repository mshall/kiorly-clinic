import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";
import { userNeedsPrivilegedMfaBanner } from "@/lib/privileged-mfa";
import { graceRemaining, MFA_SETUP_PATH } from "@/lib/mfa-setup-required";

/**
 * Safe-rollout enrollment nudge for privileged admins/owners without MFA. The API enforces a
 * per-account grace window (`User.mfaGraceStartedAt`, default 7 days) and returns
 * 401 MFA_SETUP_REQUIRED after it expires; this visible banner points them to the existing
 * Profile → Multi-factor authentication setup before that happens.
 */
export function PrivilegedMfaBanner() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!userNeedsPrivilegedMfaBanner(user)) return null;
  const grace = graceRemaining(user?.mfaGraceEndsAt);
  return (
    <div
      role="status"
      data-testid="privileged-mfa-banner"
      className="border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-sm text-foreground sm:px-4 md:ps-6"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{t("profile.mfaBannerTitle", "Two-factor authentication is required for your role")}</span>
        <span className="min-w-0 flex-1 text-muted-foreground">
          {t(
            "profile.mfaBannerBody",
            "Set up an authenticator app to keep access. When your enrollment window ends, privileged actions are blocked until MFA is enabled.",
          )}
        </span>
        {grace && !grace.expired ? (
          <span className="font-medium" data-testid="privileged-mfa-banner-countdown">
            {t("mfaEnroll.bannerCountdown", "{{days}} d {{hours}} h left", { days: grace.days, hours: grace.hours })}
          </span>
        ) : null}
        <Button asChild size="sm" variant="outline" className="kx-hdr ms-auto h-8 min-h-8 sm:ms-0 sm:h-7 sm:min-h-7">
          <Link to={MFA_SETUP_PATH} state={{ from: `${location.pathname}${location.search}` }}>{t("profile.mfaBannerAction", "Set up MFA")}</Link>
        </Button>
      </div>
    </div>
  );
}
