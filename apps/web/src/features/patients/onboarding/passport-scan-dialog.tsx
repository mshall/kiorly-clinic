import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClinicsQuery } from "@/lib/api-hooks";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { ApiError } from "@/lib/http";
import { IdentityMatchCandidatesList } from "./passport-candidates";
import { confirmPassport, pollPassport, redeemPassport, type PassportOverrides, type PassportReleased, type PassportResult } from "./onboarding-api";
import { extractPassportToken, secondsLeft } from "./passport-token";
import { qrScanSupported, startQrScan, type QrScanSession } from "./qr-scan";
import "./onboarding-i18n";

const codeOf = (e: unknown): string | undefined => (e instanceof ApiError && e.body && typeof e.body === "object" ? (e.body as { code?: string }).code : undefined);
const FIELD_ORDER = ["name", "dob", "sex", "phone", "nationalIdLast4", "nationalIdFull"] as const;

export type PassportScanDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workflow?: "registration" | "check_in" | "lookup";
  /** Called after staff confirmed (create or link). */
  onDone?: (r: { patientId: string; created: boolean }) => void;
};

/**
 * Provider-side Kiorly Health Passport scan: camera QR (BarcodeDetector) or pasted text -> redeem -> wait for the patient's approval -> review candidates and the released fields.
 * NOTHING is created or linked until staff press "Register new patient" or "Link to this patient".
 */
export function PassportScanDialog({ open, onOpenChange, workflow = "registration", onDone }: PassportScanDialogProps) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const ar = i18n.language.startsWith("ar");
  const { data: clinics = [] } = useClinicsQuery();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanRef = useRef<QrScanSession | null>(null);
  const [camera, setCamera] = useState<"off" | "on" | "denied">("off");
  const [paste, setPaste] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PassportResult | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [overrides, setOverrides] = useState<PassportOverrides>({});
  const supported = qrScanSupported();

  const stopCamera = () => { scanRef.current?.stop(); scanRef.current = null; setCamera("off"); };
  const reset = () => { stopCamera(); setPaste(""); setError(null); setResult(null); setOverrides({}); };
  useEffect(() => () => scanRef.current?.stop(), []);
  const change = (o: boolean) => { if (!o) reset(); onOpenChange(o); };

  const showError = (e: unknown) => { const c = codeOf(e); setError(c ? t(`ob.passport.code.${c}`, { defaultValue: t("ob.passport.failed") }) : e instanceof ApiError && e.status === 429 ? t("ob.passport.code.RATE_LIMITED") : t("ob.passport.failed")); };

  const redeem = useMutation({
    mutationFn: (token: string) => redeemPassport(token, workflow, clinics.length === 1 ? clinics[0]?.id : undefined),
    onSuccess: (r) => { setError(null); setResult(r); stopCamera(); },
    onError: showError,
  });
  const submitText = (text: string) => {
    const token = extractPassportToken(text);
    if (!token) { setError(t("ob.passport.code.PASSPORT_TOKEN_INVALID")); return; }
    setPaste(""); // the token is single use and never kept
    redeem.mutate(token);
  };

  // poll while the patient decides
  const approvalRef = result && result.status === "PENDING_PATIENT_APPROVAL" ? result.approvalRef : null;
  const pollSeconds = result && result.status === "PENDING_PATIENT_APPROVAL" ? Math.max(1, result.pollAfterSeconds) : 4;
  useEffect(() => {
    if (!approvalRef || !open) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(() => {
      void pollPassport(approvalRef).then((r) => { if (r.status !== "PENDING_PATIENT_APPROVAL") setResult(r); }).catch(showError);
    }, pollSeconds * 1000);
    return () => { window.clearInterval(tick); window.clearInterval(poll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvalRef, open, pollSeconds]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!videoRef.current) return;
      scanRef.current = await startQrScan(videoRef.current, (text) => { if (extractPassportToken(text)) submitText(text); });
      setCamera("on");
    } catch { setCamera("denied"); }
  };

  const confirm = useMutation({
    mutationFn: (b: { action: "create" | "link"; patientId?: string }) => confirmPassport({ approvalRef: (result as PassportReleased).approvalRef, action: b.action, patientId: b.patientId, overrides: b.action === "create" ? overrides : undefined }),
    onSuccess: (r) => {
      toast.success(r.created ? t("ob.passport.created") : t("ob.passport.linkDone"));
      void qc.invalidateQueries({ queryKey: ["patients"] });
      onDone?.({ patientId: r.patientId, created: r.created });
      onOpenChange(false);
    },
    onError: showError,
  });

  const released = result?.status === "RELEASED" ? result : null;
  const fieldName = (k: string) => t(`ob.passport.field.${k}`, { defaultValue: k });
  const d = released?.draft;

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-2xl" data-testid="passport-scan-dialog">
        <DialogHeader>
          <DialogTitle>{t("ob.passport.title")}</DialogTitle>
          <DialogDescription>{t("ob.passport.hint")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto">
          {!result ? (
            <div className="space-y-3">
              {supported ? (
                <div className="space-y-2">
                  <video ref={videoRef} className={camera === "on" ? "aspect-video w-full rounded-lg bg-black" : "hidden"} muted playsInline data-testid="passport-video" />
                  <Button type="button" variant="outline" onClick={() => (camera === "on" ? stopCamera() : void startCamera())} data-testid="passport-camera">
                    {camera === "on" ? t("ob.passport.stopScan") : t("ob.passport.scan")}
                  </Button>
                  {camera === "denied" ? <p className="text-sm text-muted-foreground">{t("ob.passport.cameraDenied")}</p> : null}
                </div>
              ) : <p className="text-sm text-muted-foreground" data-testid="passport-no-camera">{t("ob.passport.noCamera")}</p>}
              <div className="space-y-1.5">
                <Label htmlFor="passport-paste">{t("ob.passport.pasteLabel")}</Label>
                <div className="flex gap-2">
                  <Input id="passport-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t("ob.passport.pastePlaceholder")} dir="ltr" autoComplete="off" spellCheck={false} data-testid="passport-paste"
                    onKeyDown={(e) => { if (e.key === "Enter" && paste.trim() && !redeem.isPending) { e.preventDefault(); submitText(paste); } }} />
                  <Button type="button" disabled={!paste.trim() || redeem.isPending} onClick={() => submitText(paste)} data-testid="passport-redeem">{redeem.isPending ? t("ob.passport.reading") : t("ob.passport.redeem")}</Button>
                </div>
              </div>
            </div>
          ) : null}

          {result?.status === "PENDING_PATIENT_APPROVAL" ? (
            <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-4" role="status" data-testid="passport-pending">
              <p className="font-medium">{t("ob.passport.pending")}</p>
              <p className="text-sm text-muted-foreground ltr-nums" data-testid="passport-countdown">{t("ob.passport.countdown", { seconds: secondsLeft(result.expiresAt, now) })}</p>
            </div>
          ) : null}

          {result && ["DENIED", "EXPIRED", "REVOKED", "FAILED"].includes(result.status) ? (
            <div className="space-y-3" data-testid="passport-ended">
              <p className="text-sm text-destructive" role="alert">{result.status === "DENIED" ? t("ob.passport.denied") : result.status === "REVOKED" ? t("ob.passport.revoked") : result.status === "EXPIRED" ? t("ob.passport.expired") : t("ob.passport.failed")}</p>
              <Button type="button" variant="outline" onClick={reset}>{t("ob.passport.scan")}</Button>
            </div>
          ) : null}

          {released ? (
            <div className="space-y-4" data-testid="passport-released">
              <p className="text-xs text-muted-foreground">{t("ob.passport.never")}</p>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t("ob.passport.released")}</h3>
                <ul className="grid gap-1 text-sm sm:grid-cols-2">
                  {FIELD_ORDER.filter((k) => released.grantedFields.includes(k) || released.notGrantedFields.includes(k)).map((k) => (
                    <li key={k} className="flex justify-between gap-2 rounded border border-border px-2 py-1" data-testid={`passport-field-${k}`} data-granted={released.grantedFields.includes(k)}>
                      <span>{fieldName(k)}</span>
                      <span className={released.grantedFields.includes(k) ? "font-medium" : "text-muted-foreground"}>
                        {released.grantedFields.includes(k) ? valueOf(k, d, ar) : t("ob.passport.notGranted")}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              {released.match.refAlreadyLinked ? <p className="text-sm font-medium" data-testid="passport-ref-linked">{t("ob.passport.refLinked")}</p> : null}
              {released.match.refOutOfScope ? <p className="text-sm text-destructive">{t("ob.passport.refOutOfScope")}</p> : null}
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t("ob.passport.candidates")}</h3>
                <IdentityMatchCandidatesList candidates={released.match.candidates} empty={t("ob.passport.noCandidates")} actionLabel={t("ob.passport.link")} busy={confirm.isPending} onPick={(c) => confirm.mutate({ action: "link", patientId: c.patientId })} />
              </section>
              {!released.match.refAlreadyLinked && !released.match.refOutOfScope ? (
                <section className="space-y-3 rounded-lg border border-border p-3">
                  <h3 className="text-sm font-semibold">{t("ob.passport.createTitle")}</h3>
                  <p className="text-xs text-muted-foreground">{t("ob.passport.createHint")}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([["firstNameEn", d?.firstNameEn], ["lastNameEn", d?.lastNameEn], ["firstNameAr", d?.firstNameAr], ["lastNameAr", d?.lastNameAr]] as const).map(([k, v]) => (
                      <div key={k} className="space-y-1">
                        <Label htmlFor={`pp-${k}`}>{t(`ob.passport.${k}`)}</Label>
                        <Input id={`pp-${k}`} dir={k.endsWith("Ar") ? "rtl" : "ltr"} defaultValue={v ?? ""} onChange={(e) => setOverrides((o) => ({ ...o, [k]: e.target.value }))} data-testid={`pp-${k}`} />
                      </div>
                    ))}
                    <div className="space-y-1">
                      <Label htmlFor="pp-phone">{t("ob.passport.phone")}</Label>
                      <Input id="pp-phone" dir="ltr" inputMode="tel" defaultValue={d?.phone ?? ""} onChange={(e) => setOverrides((o) => ({ ...o, phone: e.target.value }))} data-testid="pp-phone" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pp-gender">{t("ob.passport.gender")}</Label>
                      <select id="pp-gender" className={nativeSelectClassName} defaultValue={d?.gender ?? ""} onChange={(e) => setOverrides((o) => ({ ...o, gender: (e.target.value || undefined) as "M" | "F" | undefined }))} data-testid="pp-gender">
                        <option value="" />
                        <option value="M">{t("ob.passport.male")}</option>
                        <option value="F">{t("ob.passport.female")}</option>
                      </select>
                    </div>
                    {clinics.length > 1 ? (
                      <div className="space-y-1 sm:col-span-2">
                        <Label htmlFor="pp-branch">{t("ob.passport.branch")}</Label>
                        <select id="pp-branch" className={nativeSelectClassName} defaultValue="" onChange={(e) => setOverrides((o) => ({ ...o, homeBranchId: e.target.value || undefined }))}>
                          <option value="" />
                          {clinics.map((c) => <option key={c.id} value={c.id}>{ar ? c.nameAr || c.nameEn : c.nameEn}</option>)}
                        </select>
                      </div>
                    ) : null}
                  </div>
                  <Button type="button" disabled={confirm.isPending} onClick={() => confirm.mutate({ action: "create" })} data-testid="passport-create">{t("ob.passport.create")}</Button>
                </section>
              ) : null}
            </div>
          ) : null}
          {error ? <p className="text-sm text-destructive" role="alert" data-testid="passport-error">{error}</p> : null}
        </div>
        <div className="flex justify-end"><Button type="button" variant="ghost" onClick={() => change(false)}>{t("ob.passport.close")}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function valueOf(k: string, d: PassportReleased["draft"] | undefined, ar: boolean): string {
  if (!d) return "";
  if (k === "name") return (ar ? d.nameAr || d.nameEn : d.nameEn || d.nameAr) ?? "";
  if (k === "dob") return d.dob ?? "";
  if (k === "sex") return d.gender === "F" ? (ar ? "أنثى" : "Female") : d.gender === "M" ? (ar ? "ذكر" : "Male") : "";
  if (k === "phone") return d.phone ?? "";
  if (k === "nationalIdLast4") return d.nationalIdLast4 ? `••••••••••${d.nationalIdLast4}` : "";
  if (k === "nationalIdFull") return d.nationalId ?? "";
  return "";
}
