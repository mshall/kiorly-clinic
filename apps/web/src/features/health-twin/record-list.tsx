/* The readable form of the anatomy view: every record as text with its date, source and confirmed location. Used when
   3D is unavailable or not wanted, and it is where a clinician confirms or withdraws a location with the keyboard. */
import type { PatientHealthSnapshot, Provenance } from "@kiorly/health-twin/contracts";
import { useState } from "react";
import type { TwinMark } from "./marks";

const TEXT = {
  en: {
    findings: "Problems and findings", observations: "Measurements and medicines", timeline: "Timeline", empty: "No records.",
    failed: "Some records could not be loaded.", none: "No confirmed body location", clinician: "confirmed by clinician",
    code: "from the source code", withdraw: "Withdraw location", choose: "Confirm a body location…", save: "Confirm",
    location: "Location", other: "Other located records",
  },
  ar: {
    findings: "المشكلات والنتائج", observations: "القياسات والأدوية", timeline: "السجل الزمني", empty: "لا توجد سجلات.",
    failed: "تعذر تحميل بعض السجلات.", none: "لا يوجد موضع مؤكد في الجسم", clinician: "أكده الطبيب",
    code: "من رمز المصدر", withdraw: "سحب الموضع", choose: "أكّد موضعاً في الجسم…", save: "تأكيد",
    location: "الموضع", other: "سجلات أخرى محددة الموضع",
  },
};

/** The API accepts these record types for a clinician confirmation. */
const CONFIRMABLE = new Set(["active-problem", "operation"]);

export interface RecordListProps {
  snapshot: PatientHealthSnapshot;
  marks: TwinMark[];
  locale: "en" | "ar";
  structures: { id: string; name: string }[];
  /** Preselected from the 3D view. */
  structureId?: string;
  onConfirm?: (record: { sourceRecordType: string; sourceRecordId: string; anatomyId: string }) => void;
  onWithdraw?: (confirmationId: string) => void;
  busy?: boolean;
}

export function RecordList({ snapshot, marks, locale, structures, structureId, onConfirm, onWithdraw, busy }: RecordListProps) {
  const t = TEXT[locale];
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const day = (iso: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));
  const name = (id: string) => structures.find((s) => s.id === id)?.name ?? id;
  const marksOf = (type: string, id: string) => marks.filter((m) => m.recordType === type && m.recordId === id);

  const location = (type: string, id: string) => {
    const key = `${type}:${id}`;
    const own = marksOf(type, id);
    const selected = chosen[key] ?? structureId ?? "";
    return (
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        {own.length === 0 ? <span className="opacity-60">{t.none}</span> : null}
        {own.flatMap((m) =>
          m.anatomy.map((a) => (
            <span key={`${m.confirmationId ?? m.recordId}-${a.anatomyId ?? a.code}`} className="flex items-center gap-2 rounded border px-2 py-0.5">
              {t.location}: {a.anatomyId ? name(a.anatomyId) : <bdi dir="ltr">{`${a.system} ${a.code}`}</bdi>} · {a.confirmedBy === "clinician" ? t.clinician : t.code}
              {m.confirmationId && onWithdraw ? (
                <button type="button" className="underline" disabled={busy} onClick={() => onWithdraw(m.confirmationId!)}>
                  {t.withdraw}
                </button>
              ) : null}
            </span>
          )),
        )}
        {onConfirm && CONFIRMABLE.has(type) ? (
          <span className="flex items-center gap-1">
            <select
              aria-label={t.choose}
              className="rounded border bg-transparent px-1 py-0.5"
              value={selected}
              onChange={(e) => setChosen((c) => ({ ...c, [key]: e.target.value }))}
            >
              <option value="">{t.choose}</option>
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rounded border px-2 py-0.5 disabled:opacity-40"
              disabled={!selected || busy}
              onClick={() => onConfirm({ sourceRecordType: type, sourceRecordId: id, anatomyId: selected })}
            >
              {t.save}
            </button>
          </span>
        ) : null}
      </div>
    );
  };

  const row = (r: Provenance, text: string, located: boolean) => (
    <li key={`${r.recordType}:${r.recordId}:${text}`} className="border-b py-2">
      <div className="text-sm">{text}</div>
      <div className="text-xs opacity-70">
        {day(r.effectiveAt)} · {r.sourceSystem}
      </div>
      {located ? location(r.recordType, r.recordId) : null}
    </li>
  );

  const listed = new Set([...snapshot.findings, ...snapshot.timeline].map((r) => `${r.recordType}:${r.recordId}`));
  const others = marks.filter((m) => !listed.has(`${m.recordType}:${m.recordId}`));
  const section = (title: string, rows: React.ReactNode[]) => (
    <section className="mb-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length ? <ul>{rows}</ul> : <p className="py-2 text-xs opacity-60">{t.empty}</p>}
    </section>
  );

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} className="h-full overflow-auto p-3" data-testid="health-twin-record-list">
      {Object.values(snapshot.capabilities).includes("error") ? <p role="alert" className="mb-2 text-xs text-red-700">{t.failed}</p> : null}
      {section(t.findings, snapshot.findings.map((f) => row(f, f.title, true)))}
      {section(
        t.timeline,
        snapshot.timeline.map((e) => row(e, e.title, CONFIRMABLE.has(e.recordType) && !snapshot.findings.some((f) => f.recordType === e.recordType && f.recordId === e.recordId))),
      )}
      {others.length ? section(t.other, others.map((m) => row(m, (locale === "ar" && m.titleAr) || m.title, true))) : null}
      {section(t.observations, snapshot.observations.map((o) => row(o, `${o.label}: ${o.value}${o.unit ? ` ${o.unit}` : ""}`, false)))}
    </div>
  );
}
