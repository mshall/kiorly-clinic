import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiPost } from "@/lib/http";
import { graceRemaining, normalizeTotpInput, safeReturnPath } from "@/lib/mfa-setup-required";
import { useAuthStore } from "@/stores/auth-store";
import { useMfaSetupStore } from "@/stores/mfa-setup-store";

type Step = "loading" | "scan" | "recovery";

function groupKey(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/** Re-render every `everyMs` so the countdown stays current (no live announcements). */
function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

/**
 * Dedicated full-page TOTP enrollment. Reuses the existing exempt endpoints only
 * (`POST /auth/mfa/setup`, `POST /auth/mfa/confirm`); no new auth path. Reached when the API answers
 * 401 MFA_SETUP_REQUIRED (forced) or from the grace-period banner (optional until grace ends).
 */
export function MfaEnrollmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const refreshSessionFromServer = useAuthStore((s) => s.refreshSessionFromServer);
  const forced = useMfaSetupStore((s) => s.required);
  const clearRequired = useMfaSetupStore((s) => s.clear);
  const now = useNow();

  const returnTo = safeReturnPath((location.state as { from?: unknown } | null)?.from);
  const [step, setStep] = useState<Step>("loading");
  const [secret, setSecret] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);

  const begin = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiPost<{ secret: string; otpauthUrl: string }>("/api/v1/auth/mfa/setup", {});
      setSecret(res.secret);
      setQr(await QRCode.toDataURL(res.otpauthUrl, { margin: 2, width: 220 }));
      setCode("");
      setStep("scan");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep("scan");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (started.current || user?.mfaEnabled) return;
    started.current = true;
    void begin();
  }, [begin, user?.mfaEnabled]);

  useEffect(() => {
    if (step !== "loading") headingRef.current?.focus();
  }, [step]);

  if (!user) return <Navigate to="/login" replace />;
  // Already enrolled (and not mid-way through showing the one-time recovery codes): nothing to do here.
  if (user.mfaEnabled && step !== "recovery") {
    if (forced) clearRequired();
    return <Navigate to={returnTo} replace />;
  }

  const grace = graceRemaining(user.mfaGraceEndsAt, now);

  async function onConfirm(e: FormEvent) {
    e.preventDefault();
    if (!secret || code.length < 6) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiPost<{ ok: true; recoveryCodes: string[] }>("/api/v1/auth/mfa/confirm", { secret, code });
      setRecoveryCodes(res.recoveryCodes);
      setSecret(null);
      setQr(null);
      setCode("");
      setStep("recovery");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError(t("mfaEnroll.invalidCode", "That code is not valid. Check the code in your authenticator app and try again."));
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      toast.success(t("profile.mfaSecretCopied", "Secret copied to clipboard."));
    } catch {
      toast.error(t("common.error", "Error"));
    }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      toast.success(t("mfaEnroll.codesCopied", "Recovery codes copied."));
    } catch {
      toast.error(t("common.error", "Error"));
    }
  }

  function downloadCodes() {
    const blob = new Blob([`${recoveryCodes.join("\n")}\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kiorly-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function finish() {
    setBusy(true);
    try {
      await refreshSessionFromServer();
    } finally {
      setBusy(false);
    }
    clearRequired();
    setRecoveryCodes([]);
    navigate(returnTo, { replace: true });
  }

  const stepNumber = step === "recovery" ? 2 : 1;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-4 px-4 py-6 sm:py-10" data-testid="mfa-enrollment-page">
      <Card>
        <CardHeader className="space-y-2">
          <p className="text-xs text-muted-foreground" data-testid="mfa-enroll-step">
            {t("mfaEnroll.stepOf", "Step {{current}} of {{total}}", { current: stepNumber, total: 2 })}
          </p>
          <CardTitle className="text-xl">
            <h1 ref={headingRef} tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {step === "recovery"
                ? t("mfaEnroll.recoveryTitle", "Save your recovery codes")
                : t("mfaEnroll.title", "Set up two-factor authentication")}
            </h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 text-sm">
          {step !== "recovery" ? (
            <div
              role="status"
              data-testid="mfa-enroll-notice"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3"
            >
              {forced || grace?.expired ? (
                <p>
                  {t(
                    "mfaEnroll.forcedBody",
                    "Your enrollment period has ended. Your role requires two-factor authentication to protect patient and billing data. Set it up now to continue; it takes about two minutes.",
                  )}
                </p>
              ) : (
                <>
                  <p>
                    {t(
                      "mfaEnroll.graceBody",
                      "Your role requires two-factor authentication. Set it up before your enrollment period ends to keep full access.",
                    )}
                  </p>
                  {grace ? (
                    <p className="mt-1 font-medium" data-testid="mfa-enroll-countdown">
                      {t("mfaEnroll.countdown", "Time left: {{days}} d {{hours}} h {{minutes}} min", {
                        days: grace.days,
                        hours: grace.hours,
                        minutes: grace.minutes,
                      })}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {step === "loading" ? <p className="text-muted-foreground">{t("common.loading", "Loading")}</p> : null}

          {step === "scan" ? (
            <form onSubmit={(e) => void onConfirm(e)} className="space-y-5" noValidate>
              {secret ? (
                <>
                  <section aria-labelledby="mfa-enroll-scan" className="space-y-3">
                    <h2 id="mfa-enroll-scan" className="font-medium">
                      {t("mfaEnroll.scan", "1. Scan this QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…)")}
                    </h2>
                    {qr ? (
                      <img
                        src={qr}
                        alt={t("profile.mfaQrAlt", "Authenticator QR code")}
                        width={220}
                        height={220}
                        className="mx-auto rounded-md border bg-white p-2"
                      />
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {t("profile.mfaManualHint", "Cannot scan? Copy the secret key and enter it manually in your app.")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <code dir="ltr" className="rounded bg-muted px-2 py-1 font-mono text-sm tracking-wider" data-testid="mfa-enroll-secret">
                        {groupKey(secret)}
                      </code>
                      <Button type="button" size="sm" variant="outline" onClick={() => void copySecret()}>
                        {t("profile.mfaCopySecret", "Copy secret")}
                      </Button>
                    </div>
                  </section>
                  <section aria-labelledby="mfa-enroll-code-h" className="space-y-2">
                    <h2 id="mfa-enroll-code-h" className="font-medium">
                      {t("mfaEnroll.enterCode", "2. Enter the 6-digit code shown in the app")}
                    </h2>
                    <Label htmlFor="mfa-enroll-code" className="sr-only">
                      {t("profile.mfaConfirmCode", "6-digit code")}
                    </Label>
                    <Input
                      id="mfa-enroll-code"
                      data-testid="mfa-enroll-code"
                      dir="ltr"
                      className="h-12 w-44 text-center text-lg tracking-[0.4em]"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? "mfa-enroll-error" : undefined}
                      value={code}
                      onChange={(e) => setCode(normalizeTotpInput(e.target.value))}
                    />
                  </section>
                </>
              ) : null}
              {error ? (
                <p id="mfa-enroll-error" role="alert" data-testid="mfa-enroll-error" className="text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {secret ? (
                  <Button type="submit" className="min-h-11" disabled={busy || code.length < 6} data-testid="mfa-enroll-confirm">
                    {t("profile.mfaConfirm", "Enable MFA")}
                  </Button>
                ) : (
                  <Button type="button" className="min-h-11" disabled={busy} onClick={() => void begin()}>
                    {t("mfaEnroll.retry", "Try again")}
                  </Button>
                )}
              </div>
            </form>
          ) : null}

          {step === "recovery" ? (
            <div className="space-y-4">
              <p>
                {t(
                  "mfaEnroll.recoveryBody",
                  "Two-factor authentication is on. If you lose your phone, each of these one-time codes can sign you in once. They are shown only now: store them somewhere safe.",
                )}
              </p>
              <ul dir="ltr" className="grid grid-cols-2 gap-1 rounded-md border p-3 font-mono text-sm" data-testid="mfa-enroll-recovery-codes">
                {recoveryCodes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void copyCodes()}>
                  {t("mfaEnroll.copyCodes", "Copy codes")}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={downloadCodes}>
                  {t("mfaEnroll.downloadCodes", "Download as text file")}
                </Button>
              </div>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  data-testid="mfa-enroll-saved"
                  checked={saved}
                  onChange={(e) => setSaved(e.target.checked)}
                />
                <span>{t("mfaEnroll.savedConfirm", "I have saved these recovery codes.")}</span>
              </label>
              <Button type="button" className="min-h-11" disabled={!saved || busy} onClick={() => void finish()} data-testid="mfa-enroll-continue">
                {t("mfaEnroll.continue", "Continue")}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {step !== "recovery" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {!forced && !grace?.expired ? (
            <Button type="button" variant="ghost" onClick={() => navigate(returnTo, { replace: true })} data-testid="mfa-enroll-later">
              {t("mfaEnroll.later", "Remind me later")}
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              clearRequired();
              signOut();
              navigate("/login", { replace: true });
            }}
            data-testid="mfa-enroll-signout"
          >
            {t("auth.signOut", "Sign out")}
          </Button>
        </div>
      ) : null}
    </main>
  );
}
