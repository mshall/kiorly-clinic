import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/http";
import { resolvePostLoginPath } from "@/lib/nav-policy";
import { useAuthStore } from "@/stores/auth-store";
import { useMarketplaceConfig } from "@/features/auth/use-kiorly-config";
import { rememberSignInMethod } from "@/lib/sign-in-method";
import { isPassportUnavailable } from "@/features/auth/passport-start-error";

type Session = { accessToken: string; refreshToken?: string; user: Parameters<ReturnType<typeof useAuthStore.getState>["setSession"]>[1] };
type CallbackResult =
  | { status: "SESSION"; session: Session; endSessionUrl?: string }
  | { status: "MFA_REQUIRED"; ticket: string; mfaWhatsApp: boolean }
  | { status: "LINK_REQUIRED" }
  | { status: "LINKED" };

/** Where sign-out must send the browser so the Kiorly Passport session ends with this one (set only for sessions that started at Passport). */
export const PASSPORT_LOGOUT_KEY = "kiorly-passport-logout";
function rememberPassportLogout(url: string | undefined) {
  try { if (url) localStorage.setItem(PASSPORT_LOGOUT_KEY, url); else localStorage.removeItem(PASSPORT_LOGOUT_KEY); } catch { /* storage blocked: sign-out falls back to local only */ }
}

/** Starts "Sign in with Kiorly Passport": the API builds the authorization URL (PKCE + state live server-side), the browser follows it. */
export async function startMarketplacePassportSignIn(): Promise<void> {
  const r = await apiPost<{ authorizationUrl: string }>("/api/v1/auth/kiorly/start", {});
  window.location.assign(r.authorizationUrl);
}

/** KCV-201 — hidden unless the API has KIORLY_OIDC_ISSUER configured (and account.provider_sso is not OFF). */
export function MarketplacePassportButton() {
  const { t } = useTranslation();
  const { data } = useMarketplaceConfig();
  const [busy, setBusy] = useState(false);
  const [down, setDown] = useState(false);
  if (!data?.enabled || down) return null;
  return (
    <Button
      type="button"
      // "Sign in with Kiorly Passport" is the default method on every edition (founder, 24 Nov 2026): it is the primary action of its tab.
      variant="default"
      size="lg"
      className="w-full"
      data-testid="kiorly-passport-button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await startMarketplacePassportSignIn();
        } catch (e) {
          setBusy(false);
          if (isPassportUnavailable(e)) {
            setDown(true);
            toast.error(t("kiorly.passport.unavailable"));
          } else toast.error(e instanceof Error ? e.message : t("kiorly.passport.failed"));
        }
      }}
    >
      {t("kiorly.passport.signIn")}
    </Button>
  );
}

export function KiorlyCallbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);
  const callbackMissingParams = !params.get("code") || !params.get("state");
  const [state, setState] = useState<"working" | "mfa" | "link-required" | "linked" | "error">(
    callbackMissingParams ? "error" : "working",
  );
  const [ticket, setTicket] = useState("");
  const [mfa, setMfa] = useState("");
  const [message, setMessage] = useState<string | null>(() =>
    callbackMissingParams
      ? (params.get("error_description") ?? params.get("error") ?? t("kiorly.passport.failed"))
      : null,
  );
  const started = useRef(false);

  function finish(res: CallbackResult) {
    if (res.status === "SESSION") {
      rememberPassportLogout(res.endSessionUrl);
      rememberSignInMethod("passport");
      setSession(res.session.accessToken, res.session.user, res.session.refreshToken);
      const { user } = useAuthStore.getState();
      navigate(resolvePostLoginPath(user?.role, user?.navTabKeys, undefined, user?.roleNavTabKeys), { replace: true });
    } else if (res.status === "MFA_REQUIRED") {
      setTicket(res.ticket);
      setState("mfa");
    } else if (res.status === "LINK_REQUIRED") setState("link-required");
    else setState("linked");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = params.get("code");
    const st = params.get("state");
    if (!code || !st) return;
    apiPost<CallbackResult>("/api/v1/auth/kiorly/callback", { code, state: st, iss: params.get("iss") ?? undefined })
      .then(finish)
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : t("kiorly.passport.failed"));
        setState("error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md" data-testid="kiorly-callback">
        <CardHeader>
          <CardTitle>{t("kiorly.passport.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {state === "working" ? <p>{t("common.loading")}</p> : null}
          {state === "error" ? (
            <>
              <p className="text-destructive">{message}</p>
              <Link className="underline" to="/login">{t("kiorly.passport.backToLogin")}</Link>
            </>
          ) : null}
          {state === "link-required" ? (
            <>
              <p>{t("kiorly.passport.linkRequired")}</p>
              <Link className="underline" to="/login">{t("kiorly.passport.backToLogin")}</Link>
            </>
          ) : null}
          {state === "linked" ? (
            <>
              <p>{t("kiorly.passport.linked")}</p>
              <Link className="underline" to="/profile">{t("kiorly.passport.backToProfile")}</Link>
            </>
          ) : null}
          {state === "mfa" ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                apiPost<CallbackResult>("/api/v1/auth/kiorly/complete", { ticket, mfaCode: mfa })
                  .then(finish)
                  .catch((err: unknown) => setMessage(err instanceof Error ? err.message : t("kiorly.passport.failed")));
              }}
            >
              <Label htmlFor="kx-mfa">{t("auth.mfaPlaceholder")}</Label>
              <Input id="kx-mfa" inputMode="numeric" value={mfa} onChange={(e) => setMfa(e.target.value.replace(/\D/g, ""))} />
              {message ? <p className="text-destructive">{message}</p> : null}
              <Button type="submit">{t("auth.signIn")}</Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/** Profile → explicit link / unlink with password re-authentication (never auto-merge). */
export function MarketplaceLinkPanel() {
  const { t } = useTranslation();
  const { data, refetch } = useQuery({
    queryKey: ["auth", "kiorly", "link"],
    queryFn: () => apiGet<{ enabled: boolean; linked: boolean; linkedAt: string | null }>("/api/v1/auth/kiorly/link"),
    retry: false,
  });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data?.enabled) return null;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("kiorly.passport.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="kiorly-link-panel">
      <CardHeader>
        <CardTitle className="text-base">{t("kiorly.passport.title")}</CardTitle>
        <CardDescription>{data.linked ? t("kiorly.passport.isLinked") : t("kiorly.passport.linkHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="kx-link-pw">{t("kiorly.passport.confirmPassword")}</Label>
          <PasswordInput id="kx-link-pw" value={password} onChange={(v) => setPassword(v)} autoComplete="current-password" />
        </div>
        {data.linked ? (
          <Button
            variant="outline"
            disabled={busy || !password}
            onClick={() =>
              void run(async () => {
                await apiPost("/api/v1/auth/kiorly/link/remove", { password });
                setPassword("");
                await refetch();
              })
            }
          >
            {t("kiorly.passport.unlink")}
          </Button>
        ) : (
          <Button
            disabled={busy || !password}
            onClick={() =>
              void run(async () => {
                const r = await apiPost<{ authorizationUrl: string }>("/api/v1/auth/kiorly/link/start", { password });
                window.location.assign(r.authorizationUrl);
              })
            }
          >
            {t("kiorly.passport.link")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
