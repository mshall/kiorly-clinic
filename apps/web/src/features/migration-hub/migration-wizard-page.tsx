import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const STEPS = [
  "businessType",
  "software",
  "environment",
  "method",
  "scope",
  "authorization",
  "assessment",
  "agentDownload",
  "preview",
  "mapping",
  "dryRun",
  "schedule",
  "complete",
] as const;

const BUSINESS_TYPES = ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING", "MULTI_BRANCH"] as const;
const ENVIRONMENTS = ["ON_PREMISE", "CLOUD_VENDOR", "DESKTOP", "HYBRID", "UNKNOWN"] as const;
const METHODS = ["OFFICIAL_EXPORT", "VENDOR_API", "READ_ONLY_AGENT", "ASSISTED_CSV", "SPECIALIST_LED"] as const;
const SCOPE_OPTIONS = ["DEMOGRAPHICS", "APPOINTMENTS", "BILLING", "CLINICAL_SUMMARY", "INVENTORY", "STAFF_ROLES"] as const;

type HubStatus = {
  flag?: string;
  enabled?: boolean;
  marketplaceAutoEnabled?: boolean;
  extractionMode?: string;
};

type SwitchCopy = {
  brand?: string;
  product?: string;
};

async function tryGetJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const selectClass =
  "flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm md:h-10";

export function MigrationWizardPage() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  const [stepIndex, setStepIndex] = useState(0);
  const [businessType, setBusinessType] = useState<(typeof BUSINESS_TYPES)[number]>("CLINIC");
  const [softwareName, setSoftwareName] = useState("");
  const [softwareVersion, setSoftwareVersion] = useState("");
  const [environment, setEnvironment] = useState<(typeof ENVIRONMENTS)[number]>("UNKNOWN");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("OFFICIAL_EXPORT");
  const [scope, setScope] = useState<string[]>(["DEMOGRAPHICS", "APPOINTMENTS"]);
  const [authAcknowledged, setAuthAcknowledged] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [scheduleDate, setScheduleDate] = useState("");

  const step = STEPS[stepIndex]!;
  const isLast = stepIndex === STEPS.length - 1;
  const isFirst = stepIndex === 0;

  const statusQ = useQuery({
    queryKey: ["migration-hub", "status", "public"],
    queryFn: () => tryGetJson<HubStatus>("/api/v1/migration-hub/status"),
    retry: false,
  });
  const switchQ = useQuery({
    queryKey: ["public", "switch", "wizard"],
    queryFn: () => tryGetJson<SwitchCopy>("/api/v1/public/business-growth/switch"),
    retry: false,
  });

  const hubEnabled = statusQ.data?.enabled === true;
  const flagOff = statusQ.isFetched && !hubEnabled;

  const canAdvance = useMemo(() => {
    switch (step) {
      case "businessType":
        return Boolean(businessType);
      case "software":
        return softwareName.trim().length > 1;
      case "environment":
        return Boolean(environment);
      case "method":
        return Boolean(method);
      case "scope":
        return scope.length > 0;
      case "authorization":
        return authAcknowledged;
      case "assessment":
        return contactName.trim().length > 1;
      case "schedule":
        return Boolean(scheduleDate);
      default:
        return true;
    }
  }, [step, businessType, softwareName, environment, method, scope, authAcknowledged, contactName, scheduleDate]);

  const toggleScope = (id: string) => {
    setScope((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const goNext = () => {
    if (!canAdvance || isLast) return;
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  };
  const goBack = () => setStepIndex((i) => Math.max(i - 1, 0));

  return (
    <div
      className="kx-force-light min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-50 via-white to-slate-100 text-slate-950"
      data-testid="migration-wizard"
    >
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link to="/switch" className="text-lg font-semibold tracking-tight text-teal-900">
          {switchQ.data?.brand ?? t("migrationHub.brand")}
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link to="/login" className="text-sm underline">
            {t("marketing.login")}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-4">
        <p className="mb-2 text-sm font-medium uppercase tracking-[0.2em] text-teal-700">
          {switchQ.data?.product ?? t("migrationHub.product")}
        </p>
        <h1 className="text-3xl font-semibold text-slate-900 md:text-4xl">{t("migrationHub.title")}</h1>
        <p className="mt-2 max-w-2xl text-slate-700">{t("migrationHub.subtitle")}</p>

        <ul className="mt-4 space-y-1 text-sm text-slate-600" data-testid="migration-safety-notices">
          <li>• {t("migrationHub.safety.marketplaceNotAuto")}</li>
          <li>• {t("migrationHub.safety.extractionReadOnly")}</li>
          <li>• {t("migrationHub.safety.noPatientDbUpload")}</li>
        </ul>

        {flagOff ? (
          <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
            {t("migrationHub.flagOff")}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2 text-xs text-slate-500" aria-hidden>
          {STEPS.map((id, i) => (
            <span
              key={id}
              className={i === stepIndex ? "font-semibold text-teal-800" : i < stepIndex ? "text-teal-600" : undefined}
            >
              {i + 1}
              {i < STEPS.length - 1 ? " ·" : ""}
            </span>
          ))}
        </div>

        <section
          className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white/90 p-5 shadow-sm"
          data-testid="migration-step"
          data-step={step}
        >
          <h2 className="text-xl font-semibold">{t(`migrationHub.steps.${step}.title`)}</h2>
          <p className="text-sm text-slate-600">{t(`migrationHub.steps.${step}.body`)}</p>

          {step === "businessType" ? (
            <div className="space-y-2">
              <Label htmlFor="mh-business-type">{t("migrationHub.fields.businessType")}</Label>
              <select
                id="mh-business-type"
                className={selectClass}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as (typeof BUSINESS_TYPES)[number])}
              >
                {BUSINESS_TYPES.map((v) => (
                  <option key={v} value={v}>
                    {t(`migrationHub.businessTypes.${v}`)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {step === "software" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="mh-software">{t("migrationHub.fields.software")}</Label>
                <Input
                  id="mh-software"
                  value={softwareName}
                  onChange={(e) => setSoftwareName(e.target.value)}
                  placeholder={t("migrationHub.fields.softwarePlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mh-version">{t("migrationHub.fields.version")}</Label>
                <Input id="mh-version" value={softwareVersion} onChange={(e) => setSoftwareVersion(e.target.value)} />
              </div>
            </div>
          ) : null}

          {step === "environment" ? (
            <div className="space-y-2">
              <Label htmlFor="mh-environment">{t("migrationHub.fields.environment")}</Label>
              <select
                id="mh-environment"
                className={selectClass}
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as (typeof ENVIRONMENTS)[number])}
              >
                {ENVIRONMENTS.map((v) => (
                  <option key={v} value={v}>
                    {t(`migrationHub.environments.${v}`)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {step === "method" ? (
            <div className="space-y-2">
              <Label htmlFor="mh-method">{t("migrationHub.fields.method")}</Label>
              <select
                id="mh-method"
                className={selectClass}
                value={method}
                onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}
              >
                {METHODS.map((v) => (
                  <option key={v} value={v}>
                    {t(`migrationHub.methods.${v}`)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500">{t("migrationHub.methodHint")}</p>
            </div>
          ) : null}

          {step === "scope" ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("migrationHub.fields.scope")}</legend>
              {SCOPE_OPTIONS.map((id) => (
                <label key={id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={scope.includes(id)}
                    onChange={() => toggleScope(id)}
                  />
                  {t(`migrationHub.scopeOptions.${id}`)}
                </label>
              ))}
            </fieldset>
          ) : null}

          {step === "authorization" ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={authAcknowledged}
                onChange={(e) => setAuthAcknowledged(e.target.checked)}
                data-testid="migration-auth-ack"
              />
              <span>{t("migrationHub.authorizationAck")}</span>
            </label>
          ) : null}

          {step === "assessment" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="mh-contact">{t("migrationHub.fields.contact")}</Label>
                <Input id="mh-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mh-phone">{t("migrationHub.fields.phone")}</Label>
                <Input id="mh-phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} dir="ltr" />
              </div>
              <p className="sm:col-span-2 text-sm text-slate-600">
                {t("migrationHub.assessmentSummary", {
                  type: t(`migrationHub.businessTypes.${businessType}`),
                  software: softwareName || "—",
                  method: t(`migrationHub.methods.${method}`),
                })}
              </p>
            </div>
          ) : null}

          {step === "agentDownload" ? (
            <div className="space-y-3 rounded-md border border-dashed border-slate-300 bg-slate-50 p-4">
              <p className="text-sm text-slate-700">{t("migrationHub.agentPlaceholder")}</p>
              <Button type="button" variant="outline" disabled>
                {t("migrationHub.agentDownloadCta")}
              </Button>
            </div>
          ) : null}

          {step === "preview" ? (
            <div className="space-y-2 text-sm text-slate-700">
              <p>{t("migrationHub.previewHint")}</p>
              <ul className="list-inside list-disc space-y-1">
                <li>
                  {t("migrationHub.fields.businessType")}: {t(`migrationHub.businessTypes.${businessType}`)}
                </li>
                <li>
                  {t("migrationHub.fields.software")}: {softwareName || "—"} {softwareVersion}
                </li>
                <li>
                  {t("migrationHub.fields.environment")}: {t(`migrationHub.environments.${environment}`)}
                </li>
                <li>
                  {t("migrationHub.fields.method")}: {t(`migrationHub.methods.${method}`)}
                </li>
                <li>
                  {t("migrationHub.fields.scope")}:{" "}
                  {scope.map((s) => t(`migrationHub.scopeOptions.${s}`)).join(ar ? "، " : ", ")}
                </li>
              </ul>
            </div>
          ) : null}

          {step === "mapping" ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">{t("migrationHub.mappingHint")}</p>
              <Button asChild variant="outline" size="sm">
                <Link to="/onboarding/import">{t("migrationHub.links.importWizard")}</Link>
              </Button>
            </div>
          ) : null}

          {step === "dryRun" ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">{t("migrationHub.dryRunHint")}</p>
              <Button asChild variant="outline" size="sm">
                <Link to="/ops-depth">{t("migrationHub.links.opsDepth")}</Link>
              </Button>
            </div>
          ) : null}

          {step === "schedule" ? (
            <div className="space-y-2">
              <Label htmlFor="mh-schedule">{t("migrationHub.fields.schedule")}</Label>
              <Input
                id="mh-schedule"
                type="date"
                dir="ltr"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </div>
          ) : null}

          {step === "complete" ? (
            <div className="space-y-3">
              <p className="text-sm text-teal-900">{t("migrationHub.completeBody")}</p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link to="/switch">{t("migrationHub.backToSwitch")}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/onboarding/import">{t("migrationHub.links.importWizard")}</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        {!isLast ? (
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <Button type="button" variant="outline" onClick={goBack} disabled={isFirst}>
              {t("migrationHub.back")}
            </Button>
            <Button type="button" onClick={goNext} disabled={!canAdvance} data-testid="migration-next">
              {t("migrationHub.next")}
            </Button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
