import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import i18n from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { extractPassportToken } from "@/features/patients/onboarding/passport-token";
import { qrScanSupported, startQrScan, type QrScanSession } from "@/features/patients/onboarding/qr-scan";
import {
  KioskApiError, kioskAppointment, kioskCheckIn, kioskInfo, kioskNewPatient, kioskPassportPoll, kioskPassportRedeem,
  type KioskIdentify, type KioskInfo, type KioskReceipt,
} from "./kiosk-api";
import { KIOSK_DEVICE_KEYS, KIOSK_DONE_RESET_MS, hasIdentityPair, idleApplies, idleStatus, newKey, tokenFromHash, wipeVisitorStorage, type KioskScreen } from "./kiosk-logic";
import "./kiosk-i18n";
import { KioskIdleWarning } from "./kiosk-idle-warning";

type Result =
  | { kind: "receipt"; receipt: KioskReceipt; found?: boolean }
  | { kind: "see" }
  | { kind: "appointment"; startsAt: string };

const TOKEN_KEY = KIOSK_DEVICE_KEYS[0]!;
const bigBtn = "h-auto min-h-[4.5rem] md:h-auto md:min-h-[4.5rem] whitespace-normal border-2 border-foreground px-6 py-4 text-xl font-semibold";
const bigInput = "h-16 min-h-16 border-2 border-foreground px-4 text-2xl sm:text-2xl md:h-16 md:min-h-16";

function readDeviceToken(): string | null {
  try {
    const fromHash = tokenFromHash(window.location.hash);
    if (fromHash) {
      sessionStorage.setItem(TOKEN_KEY, fromHash);
      // the secret leaves the address bar and the history at once
      window.history.replaceState(null, "", window.location.pathname);
      return fromHash;
    }
    return sessionStorage.getItem(TOKEN_KEY);
  } catch { return null; }
}

/**
 * Self-service kiosk (tablet first, Arabic by default). Visitor facing: it only ever shows a queue number, a fixed "found a booking" or a fixed "please see reception".
 * It never shows a name, a list of candidates or a count. Everything the visitor typed lives in ONE component subtree that is thrown away after 60 s without a touch and when a result has been shown.
 */
export function KioskPage() {
  const { t, i18n: i } = useTranslation();
  const ar = i.language.startsWith("ar");
  const [token] = useState<string | null>(readDeviceToken);
  const [info, setInfo] = useState<KioskInfo | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "disabled">(token ? "loading" : "unavailable");
  const [epoch, setEpoch] = useState(0);
  const [screen, setScreen] = useState<KioskScreen>("home");
  const [result, setResult] = useState<Result | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const lastActivity = useRef(Date.now());
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  // Arabic by default for every new visitor
  useEffect(() => { void i18n.changeLanguage("ar"); }, []);
  useEffect(() => { document.title = ar ? "كيوريلي - كشك الخدمة الذاتية" : "Kiorly - self-service kiosk"; }, [ar]);

  useEffect(() => {
    if (!token) return;
    kioskInfo(token).then((r) => { setInfo(r); setStatus("ready"); }).catch((e: unknown) => setStatus(e instanceof KioskApiError && e.code === "FEATURE_DISABLED" ? "disabled" : "unavailable"));
  }, [token]);

  /** Wipe the visitor: the whole flow subtree is remounted (all state gone), storage cleared, language back to Arabic, focus back to the top. */
  const reset = useCallback(() => {
    setEpoch((n) => n + 1);
    setScreen("home");
    setResult(null);
    setRemaining(null);
    lastActivity.current = Date.now();
    try { wipeVisitorStorage(sessionStorage); } catch { /* storage unavailable */ }
    void i18n.changeLanguage("ar");
  }, []);

  // activity + idle clock
  useEffect(() => {
    const touch = () => { lastActivity.current = Date.now(); };
    const evs = ["pointerdown", "keydown", "touchstart", "input", "focusin"] as const;
    for (const e of evs) window.addEventListener(e, touch, { passive: true });
    return () => { for (const e of evs) window.removeEventListener(e, touch); };
  }, []);
  useEffect(() => {
    if (!idleApplies(screen)) { setRemaining(null); return; }
    const id = window.setInterval(() => {
      const s = idleStatus(lastActivity.current, Date.now());
      if (s.expired) reset(); else setRemaining(s.warn ? Math.ceil(s.remainingMs / 1000) : null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, reset]);
  // after a result the screen clears by itself
  useEffect(() => {
    if (screen !== "result") return;
    const id = window.setTimeout(reset, KIOSK_DONE_RESET_MS);
    return () => window.clearTimeout(id);
  }, [screen, reset]);
  useEffect(() => { headingRef.current?.focus(); }, [screen, epoch]);

  const go = (s: KioskScreen) => { lastActivity.current = Date.now(); setScreen(s); };
  /** Q-664: explicit "I need more time" — extend the idle clock and hide the warning; focus in the form also counts as activity. */
  const extend = useCallback(() => { lastActivity.current = Date.now(); setRemaining(null); }, []);
  const finish = (r: Result) => { setResult(r); go("result"); };

  const branch = info ? (ar ? info.branchNameAr || info.branchNameEn : info.branchNameEn) : "";
  const clinic = info ? (ar ? info.clinicNameAr || info.clinicNameEn : info.clinicNameEn) : "";

  const shell = (body: ReactNode) => (
    <div className="min-h-dvh bg-background text-foreground" data-testid="kiosk-page" data-screen={screen}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-foreground px-6 py-4">
        <p className="text-xl font-semibold" data-testid="kiosk-branch">{clinic}{branch ? ` · ${branch}` : ""}</p>
        <div className="flex gap-3">
          {screen !== "home" ? <Button type="button" variant="outline" className={bigBtn} onClick={reset} data-testid="kiosk-home">{t("ks.home")}</Button> : null}
          <Button type="button" variant="outline" className={bigBtn} onClick={() => void i18n.changeLanguage(ar ? "en" : "ar")} lang={ar ? "en" : "ar"} data-testid="kiosk-lang">{t("ks.language")}</Button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-8">{body}</main>
      {remaining !== null ? <KioskIdleWarning seconds={remaining} onExtend={extend} /> : null}
    </div>
  );

  if (status === "loading") return shell(<p className="text-center text-2xl">{t("ks.loading")}</p>);
  if (status !== "ready" || !token) {
    return shell(<p className="text-center text-2xl font-semibold" role="alert" data-testid="kiosk-unavailable">{status === "disabled" ? t("ks.disabled") : t("ks.unavailable")}</p>);
  }

  const h1 = (text: string) => <h1 ref={headingRef} tabIndex={-1} className="text-4xl font-bold leading-tight outline-hidden">{text}</h1>;

  return shell(
    <div key={epoch} className="space-y-6">
      {screen === "home" ? (
        <>
          {h1(t("ks.title"))}
          <p className="text-2xl">{t("ks.tagline")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Button type="button" className={bigBtn} onClick={() => go("new")} data-testid="kiosk-new">{t("ks.newPatient")}</Button>
            <Button type="button" className={bigBtn} onClick={() => go("checkin")} data-testid="kiosk-checkin">{t("ks.checkIn")}</Button>
            <Button type="button" variant="outline" className={bigBtn} onClick={() => go("appointment")} data-testid="kiosk-appointment">{t("ks.appointment")}</Button>
            <Button type="button" variant="outline" className={bigBtn} onClick={() => go("passport")} data-testid="kiosk-passport">{t("ks.passport")}</Button>
          </div>
        </>
      ) : null}
      {screen === "new" ? <NewPatientForm token={token} heading={h1(t("ks.newPatient"))} info={info!} onResult={finish} /> : null}
      {screen === "checkin" ? <IdentifyForm token={token} mode="checkin" heading={h1(t("ks.checkIn"))} onResult={finish} /> : null}
      {screen === "appointment" ? <IdentifyForm token={token} mode="appointment" heading={h1(t("ks.appointment"))} onResult={finish} /> : null}
      {screen === "passport" ? <PassportForm token={token} heading={h1(t("ks.passport"))} info={info!} onResult={finish} /> : null}
      {screen === "result" && result ? <ResultView result={result} heading={h1(t("ks.title"))} onDone={reset} /> : null}
    </div>,
  );
}

function errMessage(e: unknown, t: (k: string) => string): string {
  if (e instanceof KioskApiError) {
    if (e.status === 429) return t("ks.tooMany");
    if (e.status === 404) return t("ks.unavailable");
    if (e.code === "FEATURE_DISABLED") return t("ks.disabled");
    if (e.code?.startsWith("PASSPORT_") || e.code === "PARTNER_RATE_LIMITED") return t("ks.passportRefused");
  }
  return t("ks.error");
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xl font-semibold">{label}</label>
      {children}
    </div>
  );
}

function Consent({ info, checked, onChange }: { info: KioskInfo; checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 rounded-lg border-2 border-foreground p-4">
      <p className="text-xl font-semibold">{t("ks.consentTitle")}</p>
      {/* NEEDS_HUMAN: legal wording from counsel replaces this placeholder before launch. */}
      <p className="text-lg" data-testid="kiosk-consent-notice">{t("ks.consentBody")}</p>
      <p className="text-base ltr-nums">{t("ks.consentVersion", { version: info.consentNoticeVersion })}</p>
      <label className="flex items-start gap-3 text-xl">
        <input type="checkbox" className="mt-1 size-8 shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid="kiosk-consent" />
        <span>{t("ks.consentLabel")}</span>
      </label>
    </div>
  );
}

function NewPatientForm({ token, heading, info, onResult }: { token: string; heading: ReactNode; info: KioskInfo; onResult: (r: Result) => void }) {
  const { t } = useTranslation();
  const key = useRef(newKey());
  const [f, setF] = useState({ nameAr: "", nameEn: "", phone: "", dob: "", sex: "" as "" | "male" | "female", nationalId: "" });
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = async () => {
    setErr(null);
    if (!f.nameAr.trim() && !f.nameEn.trim()) return setErr(t("ks.nameRequired"));
    if (f.phone.replace(/\D/g, "").length < 7) return setErr(t("ks.phoneRequired"));
    if (!consent) return setErr(t("ks.consentRequired"));
    setBusy(true);
    try {
      const fields = { ...(f.nameAr.trim() ? { nameAr: f.nameAr.trim() } : {}), ...(f.nameEn.trim() ? { nameEn: f.nameEn.trim() } : {}), phone: f.phone.trim(), ...(f.dob ? { dob: f.dob } : {}), ...(f.sex ? { sex: f.sex } : {}), ...(f.nationalId.trim() ? { nationalId: f.nationalId.trim() } : {}) };
      onResult({ kind: "receipt", receipt: await kioskNewPatient(token, fields, key.current) });
    } catch (e) { setErr(errMessage(e, t)); setBusy(false); }
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate autoComplete="off">
      {heading}
      <Field id="k-name-ar" label={t("ks.fullNameAr")}><Input id="k-name-ar" className={bigInput} dir="rtl" value={f.nameAr} onChange={set("nameAr")} autoComplete="off" maxLength={200} data-testid="kiosk-name-ar" /></Field>
      <Field id="k-name-en" label={t("ks.fullNameEn")}><Input id="k-name-en" className={bigInput} dir="ltr" value={f.nameEn} onChange={set("nameEn")} autoComplete="off" maxLength={200} /></Field>
      <Field id="k-phone" label={t("ks.phone")}><Input id="k-phone" className={cn(bigInput, "ltr-nums")} dir="ltr" inputMode="tel" value={f.phone} onChange={set("phone")} autoComplete="off" maxLength={40} data-testid="kiosk-phone" /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="k-dob" label={t("ks.dobOptional")}><Input id="k-dob" type="date" className={cn(bigInput, "ltr-nums")} value={f.dob} onChange={set("dob")} autoComplete="off" /></Field>
        <Field id="k-sex" label={t("ks.sex")}>
          <select id="k-sex" className={cn("w-full rounded-lg bg-card text-foreground", bigInput)} value={f.sex} onChange={set("sex")}>
            <option value="" /><option value="male">{t("ks.male")}</option><option value="female">{t("ks.female")}</option>
          </select>
        </Field>
      </div>
      <Field id="k-nid" label={t("ks.nationalId")}><Input id="k-nid" className={cn(bigInput, "ltr-nums")} dir="ltr" inputMode="numeric" value={f.nationalId} onChange={set("nationalId")} autoComplete="off" maxLength={40} /></Field>
      <Consent info={info} checked={consent} onChange={setConsent} />
      {err ? <p className="text-xl font-semibold text-destructive" role="alert" data-testid="kiosk-error">{err}</p> : null}
      <Button type="submit" className={cn(bigBtn, "w-full")} disabled={busy} data-testid="kiosk-submit">{busy ? t("ks.sending") : t("ks.send")}</Button>
    </form>
  );
}

function IdentifyForm({ token, mode, heading, onResult }: { token: string; mode: "checkin" | "appointment"; heading: ReactNode; onResult: (r: Result) => void }) {
  const { t, i18n: i } = useTranslation();
  const key = useRef(newKey());
  const [f, setF] = useState({ phone: "", dob: "", nationalId: "", bookingRef: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = async () => {
    setErr(null);
    if (!hasIdentityPair(f)) return setErr(t("ks.pairRequired"));
    setBusy(true);
    const body: KioskIdentify = { ...(f.phone.trim() ? { phone: f.phone.trim() } : {}), ...(f.dob ? { dob: f.dob } : {}), ...(f.nationalId.trim() ? { nationalId: f.nationalId.trim() } : {}), ...(f.bookingRef.trim() ? { bookingRef: f.bookingRef.trim() } : {}) };
    try {
      if (mode === "checkin") {
        const r = await kioskCheckIn(token, body, key.current);
        onResult(r.status === "RECEIVED" ? { kind: "receipt", receipt: r, found: true } : { kind: "see" });
      } else {
        const r = await kioskAppointment(token, body);
        onResult(r.status === "FOUND" ? { kind: "appointment", startsAt: r.startsAt } : { kind: "see" });
      }
      void i;
    } catch (e) { setErr(errMessage(e, t)); setBusy(false); }
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate autoComplete="off">
      {heading}
      <p className="text-xl" data-testid="kiosk-pair-hint">{t("ks.pairHint")}</p>
      <Field id="k-phone" label={t("ks.phone")}><Input id="k-phone" className={cn(bigInput, "ltr-nums")} dir="ltr" inputMode="tel" value={f.phone} onChange={set("phone")} autoComplete="off" maxLength={40} data-testid="kiosk-phone" /></Field>
      <Field id="k-dob" label={t("ks.dob")}><Input id="k-dob" type="date" className={cn(bigInput, "ltr-nums")} value={f.dob} onChange={set("dob")} autoComplete="off" data-testid="kiosk-dob" /></Field>
      <Field id="k-nid" label={t("ks.nationalId")}><Input id="k-nid" className={cn(bigInput, "ltr-nums")} dir="ltr" inputMode="numeric" value={f.nationalId} onChange={set("nationalId")} autoComplete="off" maxLength={40} /></Field>
      <Field id="k-book" label={t("ks.bookingRef")}><Input id="k-book" className={cn(bigInput, "ltr-nums")} dir="ltr" value={f.bookingRef} onChange={set("bookingRef")} autoComplete="off" maxLength={40} /></Field>
      {err ? <p className="text-xl font-semibold text-destructive" role="alert" data-testid="kiosk-error">{err}</p> : null}
      <Button type="submit" className={cn(bigBtn, "w-full")} disabled={busy} data-testid="kiosk-submit">{busy ? t("ks.sending") : t("ks.send")}</Button>
    </form>
  );
}

function PassportForm({ token, heading, info, onResult }: { token: string; heading: ReactNode; info: KioskInfo; onResult: (r: Result) => void }) {
  const { t } = useTranslation();
  const key = useRef(newKey());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scan = useRef<QrScanSession | null>(null);
  const [consent, setConsent] = useState(false);
  const [paste, setPaste] = useState("");
  const [camera, setCamera] = useState(false);
  const [pending, setPending] = useState<{ ref: string; every: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const supported = qrScanSupported();
  const stop = () => { scan.current?.stop(); scan.current = null; setCamera(false); };
  useEffect(() => () => scan.current?.stop(), []);

  const redeem = async (text: string) => {
    const code = extractPassportToken(text);
    setErr(null);
    if (!consent) return setErr(t("ks.consentRequired"));
    if (!code) return setErr(t("ks.passportRefused"));
    setPaste(""); stop(); setBusy(true);
    try {
      const r = await kioskPassportRedeem(token, code, key.current);
      if (r.status === "RECEIVED") onResult({ kind: "receipt", receipt: r });
      else setPending({ ref: r.approvalRef, every: Math.max(1, r.pollAfterSeconds) });
    } catch (e) { setErr(errMessage(e, t)); } finally { setBusy(false); }
  };
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => {
      void kioskPassportPoll(token, pending.ref, key.current).then((r) => {
        if (r.status === "RECEIVED") onResult({ kind: "receipt", receipt: r });
        else if (r.status === "SEE_RECEPTION") onResult({ kind: "see" });
      }).catch((e) => { setErr(errMessage(e, t)); setPending(null); });
    }, pending.every * 1000);
    return () => window.clearInterval(id);
  }, [pending, token, onResult, t]);

  const startCamera = async () => {
    if (!consent) return setErr(t("ks.consentRequired"));
    try { if (videoRef.current) { scan.current = await startQrScan(videoRef.current, (x) => { if (extractPassportToken(x)) void redeem(x); }); setCamera(true); } } catch { setErr(t("ks.passportNoCamera")); }
  };
  return (
    <div className="space-y-5">
      {heading}
      <p className="text-xl">{t("ks.passportHint")}</p>
      <Consent info={info} checked={consent} onChange={setConsent} />
      {pending ? <p className="text-2xl font-semibold" role="status" data-testid="kiosk-passport-pending">{t("ks.passportPending")}</p> : (
        <>
          {supported ? (
            <div className="space-y-3">
              <video ref={videoRef} className={camera ? "aspect-video w-full rounded-lg border-2 border-foreground bg-black" : "hidden"} muted playsInline />
              <Button type="button" variant="outline" className={cn(bigBtn, "w-full")} onClick={() => (camera ? stop() : void startCamera())}>{camera ? t("ks.passportStop") : t("ks.passportScan")}</Button>
            </div>
          ) : <p className="text-xl">{t("ks.passportNoCamera")}</p>}
          <Field id="k-paste" label={t("ks.passportPaste")}>
            <div className="flex gap-3">
              <Input id="k-paste" className={cn(bigInput, "flex-1")} dir="ltr" value={paste} onChange={(e) => setPaste(e.target.value)} autoComplete="off" spellCheck={false} data-testid="kiosk-passport-paste" />
              <Button type="button" className={bigBtn} disabled={busy || !paste.trim()} onClick={() => void redeem(paste)} data-testid="kiosk-passport-redeem">{t("ks.passportRead")}</Button>
            </div>
          </Field>
        </>
      )}
      {err ? <p className="text-xl font-semibold text-destructive" role="alert" data-testid="kiosk-error">{err}</p> : null}
    </div>
  );
}

function ResultView({ result, heading, onDone }: { result: Result; heading: ReactNode; onDone: () => void }) {
  const { t, i18n: i } = useTranslation();
  const ar = i.language.startsWith("ar");
  return (
    <div className="space-y-6" role="status" data-testid="kiosk-result" data-kind={result.kind}>
      {heading}
      {result.kind === "receipt" ? (
        <>
          {result.found ? <p className="text-2xl font-semibold">{t("ks.foundBooking")}</p> : null}
          <div className="space-y-2 rounded-lg border-2 border-foreground p-6 text-center">
            <p className="text-2xl">{t("ks.yourNumber")}</p>
            <p className="text-8xl font-bold ltr-nums" dir="ltr" data-testid="kiosk-queue-number">{result.receipt.queueNumber}</p>
            <p className="text-xl ltr-nums" dir="ltr"><span>{t("ks.codeLabel")}: </span><span data-testid="kiosk-queue-ref">{result.receipt.queueRef}</span></p>
          </div>
          <p className="text-2xl">{t("ks.takeSeat")}</p>
        </>
      ) : null}
      {result.kind === "see" ? <p className="text-3xl font-semibold" data-testid="kiosk-see-reception">{t("ks.seeReception")}</p> : null}
      {result.kind === "appointment" ? <p className="text-3xl font-semibold" data-testid="kiosk-appointment-found">{t("ks.apptFound", { time: new Date(result.startsAt).toLocaleTimeString(ar ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }) })}</p> : null}
      <p className="text-lg">{t("ks.finishing")}</p>
      <Button type="button" className={cn(bigBtn, "w-full")} onClick={onDone} data-testid="kiosk-done">{t("ks.done")}</Button>
    </div>
  );
}
