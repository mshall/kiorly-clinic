import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SwitchCopy = {
  brand: string;
  product: string;
  headlineEn: string;
  headlineAr: string;
  bodyEn: string;
  bodyAr: string;
  ctas: { id: string; en: string; ar: string }[];
  disclaimers: string[];
};

type QualifyResult = { leadId: string; duplicate: boolean };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

const VERTICALS = ["CLINIC", "DOCTOR", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING", "MEDICAL_CENTER", "MULTI_BRANCH"] as const;

export function KiorlySwitchLandingPage() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  const copyQ = useQuery({
    queryKey: ["public", "switch"],
    queryFn: () => getJson<SwitchCopy>("/api/v1/public/business-growth/switch"),
  });
  const [org, setOrg] = useState("");
  const [vertical, setVertical] = useState<(typeof VERTICALS)[number]>("CLINIC");
  const [city, setCity] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [existingSystem, setExistingSystem] = useState("");
  const [branchCount, setBranchCount] = useState("1");
  const [approxRecords, setApproxRecords] = useState("");
  const [exportAvailable, setExportAvailable] = useState("UNKNOWN");
  const [proposedWindow, setProposedWindow] = useState("");
  const [callbackPreference, setCallbackPreference] = useState("");

  const qualify = useMutation({
    mutationFn: () =>
      postJson<QualifyResult>("/api/v1/public/business-growth/switch/qualify", {
        organizationName: org.trim(),
        vertical,
        city: city.trim() || undefined,
        contactName: contactName.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        existingSystem: existingSystem.trim() || undefined,
        branchCount: Math.max(1, Number.parseInt(branchCount, 10) || 1),
        approxRecordCount: approxRecords.trim() ? Number.parseInt(approxRecords, 10) : undefined,
        exportAvailable: exportAvailable || undefined,
        proposedWindow: proposedWindow.trim() || undefined,
        callbackPreference: callbackPreference.trim() || undefined,
      }),
  });

  const copy = copyQ.data;
  const headline = ar ? copy?.headlineAr : copy?.headlineEn;
  const body = ar ? copy?.bodyAr : copy?.bodyEn;

  const ctaPrimary = useMemo(() => copy?.ctas?.[0], [copy]);

  return (
    <div
      className="kx-force-light min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-50 via-white to-slate-100 text-slate-950"
      data-testid="kiorly-switch-landing"
    >
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link to="/marketing" className="text-lg font-semibold tracking-tight text-teal-900">
          {copy?.brand ?? "Kiorly for Business"}
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link to="/login" className="text-sm underline">
            {t("marketing.login")}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-16 pt-8">
        <p className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-teal-700">{copy?.product ?? "Kiorly Switch"}</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight text-slate-900 md:text-5xl">{headline}</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-700">{body}</p>

        <div className="mt-8 flex flex-wrap gap-3">
          {(copy?.ctas ?? []).slice(0, 3).map((c) => (
            <Button
              key={c.id}
              variant={c.id === ctaPrimary?.id ? "default" : "outline"}
              onClick={() => document.getElementById("switch-qualify")?.scrollIntoView({ behavior: "smooth" })}
            >
              {ar ? c.ar : c.en}
            </Button>
          ))}
          <Button asChild variant="outline">
            <Link to="/marketing">{t("switch.roiLink", { defaultValue: ar ? "احسب العائد" : "Calculate ROI" })}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/migration" data-testid="switch-start-wizard">
              {t("switch.startWizard", { defaultValue: ar ? "ابدأ معالج النقل" : "Start migration wizard" })}
            </Link>
          </Button>
        </div>

        <section id="switch-qualify" className="mt-8 max-w-xl space-y-3 border-t border-slate-200 pt-8" data-testid="migration-assessment">
          <h2 className="text-2xl font-semibold">{t("switch.qualifyTitle", { defaultValue: ar ? "تقييم الترحيل" : "Migration assessment" })}</h2>
          <p className="text-sm text-slate-600">
            {t("switch.qualifyHint", {
              defaultValue: ar
                ? "احتفظ بالنية والنظام المصدر وعدد الفروع والحجم التقريبي وتوفر التصدير والنافذة المقترحة. بيانات العمل فقط — لا ترفع قواعد بيانات المرضى."
                : "Capture intent, source software, branches, approximate size, export availability, and proposed window. Business details only — never upload patient databases.",
            })}
          </p>
          <div className="space-y-2">
            <Label htmlFor="switch-org">{t("switch.org", { defaultValue: ar ? "اسم المنشأة" : "Organization name" })}</Label>
            <Input id="switch-org" value={org} onChange={(e) => setOrg(e.target.value)} data-testid="switch-org" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="switch-vertical">{t("switch.vertical", { defaultValue: ar ? "القطاع" : "Vertical" })}</Label>
            <select
              id="switch-vertical"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={vertical}
              onChange={(e) => setVertical(e.target.value as (typeof VERTICALS)[number])}
            >
              {VERTICALS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="switch-city">{t("switch.city", { defaultValue: ar ? "المدينة" : "City" })}</Label>
              <Input id="switch-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="switch-system">{t("switch.system", { defaultValue: ar ? "النظام الحالي" : "Current system" })}</Label>
              <Input id="switch-system" value={existingSystem} onChange={(e) => setExistingSystem(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="switch-branches">{t("switch.branches", { defaultValue: ar ? "عدد الفروع" : "Branches" })}</Label>
              <Input id="switch-branches" inputMode="numeric" value={branchCount} onChange={(e) => setBranchCount(e.target.value)} data-testid="switch-branches" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="switch-records">{t("switch.records", { defaultValue: ar ? "حجم تقريبي للسجلات" : "Approx. records" })}</Label>
              <Input id="switch-records" inputMode="numeric" value={approxRecords} onChange={(e) => setApproxRecords(e.target.value)} data-testid="switch-records" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="switch-export">{t("switch.export", { defaultValue: ar ? "تصدير متاح؟" : "Export available?" })}</Label>
              <select
                id="switch-export"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={exportAvailable}
                onChange={(e) => setExportAvailable(e.target.value)}
                data-testid="switch-export"
              >
                {["UNKNOWN", "YES", "PARTIAL", "NO"].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="switch-window">{t("switch.window", { defaultValue: ar ? "النافذة المقترحة" : "Proposed window" })}</Label>
              <Input id="switch-window" value={proposedWindow} onChange={(e) => setProposedWindow(e.target.value)} placeholder={ar ? "مثال: رمضان / الربع القادم" : "e.g. next quarter"} data-testid="switch-window" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="switch-contact">{t("switch.contact", { defaultValue: ar ? "اسم المسؤول" : "Contact name" })}</Label>
              <Input id="switch-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="switch-phone">{t("switch.phone", { defaultValue: ar ? "الهاتف / معاودة الاتصال" : "Phone / callback" })}</Label>
              <Input id="switch-phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="switch-callback">{t("switch.callback", { defaultValue: ar ? "تفضيل المعاودة" : "Callback preference" })}</Label>
            <Input id="switch-callback" value={callbackPreference} onChange={(e) => setCallbackPreference(e.target.value)} placeholder={ar ? "صباحاً / واتساب / …" : "morning / WhatsApp / …"} data-testid="switch-callback" />
          </div>
          {qualify.isError ? <p className="text-sm text-destructive">{String(qualify.error)}</p> : null}
          {qualify.isSuccess ? (
            <p className="text-sm text-teal-800" data-testid="switch-qualify-ok">
              {qualify.data.duplicate
                ? t("switch.alreadyQueued", { defaultValue: ar ? "الطلب مسجّل مسبقاً." : "Request already on file." })
                : t("switch.queued", { defaultValue: ar ? "تم استلام طلب التقييم." : "Assessment request received." })}
            </p>
          ) : null}
          <Button
            disabled={!org.trim() || qualify.isPending}
            onClick={() => qualify.mutate()}
            data-testid="switch-qualify-submit"
          >
            {ar ? ctaPrimary?.ar : ctaPrimary?.en}
          </Button>
        </section>

        <section id="trust-faq" className="mt-8 max-w-2xl space-y-3 border-t border-slate-200 pt-8" data-testid="switch-trust-faq">
          <h2 className="text-2xl font-semibold">{t("switch.trustFaq.title")}</h2>
          <p className="text-sm text-slate-600">{t("switch.trustFaq.intro")}</p>
          <dl className="space-y-4 text-sm text-slate-800">
            <div>
              <dt className="font-medium">{t("switch.trustFaq.qCsv")}</dt>
              <dd className="mt-1 text-slate-600">{t("switch.trustFaq.aCsv")}</dd>
            </div>
            <div>
              <dt className="font-medium">{t("switch.trustFaq.qAgent")}</dt>
              <dd className="mt-1 text-slate-600">{t("switch.trustFaq.aAgent")}</dd>
            </div>
            <div>
              <dt className="font-medium">{t("switch.trustFaq.qMarketplace")}</dt>
              <dd className="mt-1 text-slate-600">{t("switch.trustFaq.aMarketplace")}</dd>
            </div>
            <div>
              <dt className="font-medium">{t("switch.trustFaq.qCerts")}</dt>
              <dd className="mt-1 text-slate-600">{t("switch.trustFaq.aCerts")}</dd>
            </div>
          </dl>
        </section>

        <ul className="mt-10 space-y-2 text-sm text-slate-600">
          {(copy?.disclaimers ?? []).map((d) => (
            <li key={d}>• {d}</li>
          ))}
        </ul>
      </main>
    </div>
  );
}
