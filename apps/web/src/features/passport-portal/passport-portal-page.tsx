import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { apiGet } from "@/lib/http";
import { asPortalLocale, formatPrice, isRtl, LOCALE_LABEL, PORTAL_LOCALES, PORTAL_STRINGS, safeBookingHref, safeColor, safeHttpsUrl, safeLogoSrc, telHref, type PortalLocale } from "./portal-strings";

export interface PublicPortal {
  slug: string; displayName: string;
  brand: { primaryColor: string; logo: string | null; poweredByKiorly: boolean };
  services: { name: string; price: { minor: number; currency: string } | null }[];
  hours: string | null; directions: string | null; contact: string | null;
  physicians?: { name: string; specialty: string }[];
  locations?: { id: string; nameEn: string; nameAr: string; city: string; addressEn: string; addressAr: string; mapUrl: string | null; phone: string }[];
  social?: { whatsapp?: string; links: { network: string; url: string }[] };
  booking?: { url: string } | null;
  availability?: { startsAt: string }[] | null;
  card?: { path: string };
}

const setRobots = (content: string) => {
  let m = document.querySelector('meta[name="robots"]');
  if (!m) { m = document.createElement("meta"); m.setAttribute("name", "robots"); document.head.appendChild(m); }
  m.setAttribute("content", content);
};

/** Public branded clinic page at /p/:slug. No login, no patient data, nothing private: only the published projection the API returns (a draft, an unpublished portal and an unknown slug are the same "not available"). */
export function PassportPortalPage() {
  const { slug = "" } = useParams();
  const q = useQuery({ queryKey: ["passport-portal", slug], queryFn: () => apiGet<PublicPortal>(`/api/v1/public/portal/${encodeURIComponent(slug)}`), enabled: Boolean(slug), retry: false });
  return <PortalView state={q.isPending ? "pending" : q.isError || !q.data ? "error" : "ready"} data={q.data} />;
}

/** The rendering of the branded page, shared by the public route and the staff draft preview (`banner` is only set by the preview; it also forces noindex). */
export function PortalView({ state, data, banner, chrome, previewMode = false, initialLocale }: { state: "pending" | "error" | "ready"; data?: PublicPortal; banner?: React.ReactNode; chrome?: React.CSSProperties; previewMode?: boolean; initialLocale?: PortalLocale }) {
  const [locale, setLocale] = useState<PortalLocale>(() => initialLocale ?? asPortalLocale(typeof navigator === "undefined" ? "en" : navigator.language));
  const [qr, setQr] = useState<string | null>(null);
  const s = PORTAL_STRINGS[locale];
  const q = { data: state === "ready" ? data : undefined, isPending: state === "pending", isError: state === "error" };

  useEffect(() => { if (previewMode) return; document.documentElement.lang = locale; document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr"; }, [locale, previewMode]);
  useEffect(() => { setRobots(q.data && !previewMode ? "index,follow" : "noindex,nofollow"); }, [q.data, previewMode]);
  useEffect(() => {
    if (!q.data) return;
    void QRCode.toDataURL(`${window.location.origin}/p/${encodeURIComponent(q.data.slug)}?s=qr`, { margin: 2, width: 240 }).then(setQr).catch(() => setQr(null));
  }, [q.data]);

  const shell = (body: React.ReactNode, color = "#4338CA") => (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 py-6 sm:py-10" data-testid="passport-portal-page" dir={isRtl(locale) ? "rtl" : "ltr"} style={chrome}>
      {banner}
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:underline">{s.skip}</a>
      <div className="mb-4 flex justify-end gap-1" role="group" aria-label={s.language}>
        {PORTAL_LOCALES.map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => setLocale(l)}
            className="min-h-11 min-w-11 rounded-md border px-3 text-sm" style={l === locale ? { background: color, color: "#fff", borderColor: color } : undefined}>{LOCALE_LABEL[l]}</button>
        ))}
      </div>
      <main id="portal-main">{body}</main>
    </div>
  );

  if (q.isPending) return shell(<p role="status" className="text-center text-sm text-muted-foreground">{s.loading}</p>);
  if (q.isError || !q.data) return shell(<p role="status" className="py-16 text-center text-base">{s.notFound}</p>);

  const p = q.data;
  const color = safeColor(p.brand.primaryColor);
  const logo = safeLogoSrc(p.brand.logo);
  const tel = telHref(p.contact);
  const bookHref = safeBookingHref(p.booking?.url);
  const wa = safeHttpsUrl(p.social?.whatsapp);
  const when = (iso: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return shell(
    <article className="space-y-6">
      <header className="flex items-center gap-3 border-b-4 pb-4" style={{ borderColor: color }}>
        {logo ? <img src={logo} alt="" className="h-14 w-14 rounded-md object-contain" referrerPolicy="no-referrer" /> : null}
        <h1 className="text-2xl font-semibold" style={{ color }}>{p.displayName}</h1>
      </header>
      {bookHref && <a href={bookHref} className="flex min-h-12 items-center justify-center rounded-md px-4 text-base font-medium text-white" style={{ background: color }}>{s.book}</a>}
      {p.availability && p.availability.length > 0 && (
        <section aria-labelledby="pp-slots"><h2 id="pp-slots" className="mb-1 text-lg font-medium">{s.nextSlots}</h2>
          <ul className="flex flex-wrap gap-2">{p.availability.map((x) => <li key={x.startsAt} className="rounded-md border px-3 py-2 text-sm">{when(x.startsAt)}</li>)}</ul></section>
      )}
      {p.services.length > 0 && (
        <section aria-labelledby="pp-services">
          <h2 id="pp-services" className="mb-2 text-lg font-medium">{s.services}</h2>
          <ul className="divide-y rounded-md border">
            {p.services.map((x) => (
              <li key={x.name} className="flex items-center justify-between gap-3 px-3 py-3">
                <span>{x.name}</span>
                <span className="text-sm text-muted-foreground">{x.price ? formatPrice(x.price.minor, x.price.currency, locale) : s.priceOnRequest}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.physicians && p.physicians.length > 0 && (
        <section aria-labelledby="pp-doc"><h2 id="pp-doc" className="mb-2 text-lg font-medium">{s.physicians}</h2>
          <ul className="divide-y rounded-md border">{p.physicians.map((d) => <li key={d.name} className="px-3 py-3"><span className="font-medium">{d.name}</span>{d.specialty ? <span className="text-sm text-muted-foreground"> · {d.specialty}</span> : null}</li>)}</ul></section>
      )}
      {p.locations && p.locations.length > 0 && (
        <section aria-labelledby="pp-loc"><h2 id="pp-loc" className="mb-2 text-lg font-medium">{s.locations}</h2>
          <ul className="space-y-2">{p.locations.map((l) => { const map = safeHttpsUrl(l.mapUrl); const t = telHref(l.phone); return (
            <li key={l.id} className="rounded-md border px-3 py-3"><p className="font-medium">{locale === "ar" ? l.nameAr : l.nameEn}</p><p className="text-sm">{locale === "ar" ? l.addressAr : l.addressEn}, {l.city}</p>
              <p className="mt-1 flex flex-wrap gap-3 text-sm">{t && <a className="underline" href={t}>{l.phone}</a>}{map && <a className="underline" href={map} rel="noopener noreferrer">{s.map}</a>}</p></li>); })}</ul></section>
      )}
      {p.hours && <section aria-labelledby="pp-hours"><h2 id="pp-hours" className="mb-1 text-lg font-medium">{s.hours}</h2><p className="whitespace-pre-line">{p.hours}</p></section>}
      {p.directions && <section aria-labelledby="pp-dir"><h2 id="pp-dir" className="mb-1 text-lg font-medium">{s.directions}</h2><p className="whitespace-pre-line">{p.directions}</p></section>}
      {p.contact && (
        <section aria-labelledby="pp-contact">
          <h2 id="pp-contact" className="mb-1 text-lg font-medium">{s.contact}</h2>
          {tel ? <a href={tel} className="inline-flex min-h-11 items-center rounded-md px-4 text-white" style={{ background: color }}>{s.call}: {p.contact}</a> : <p>{p.contact}</p>}
        </section>
      )}
      {(wa || (p.social?.links.length ?? 0) > 0) && (
        <section aria-labelledby="pp-social"><h2 id="pp-social" className="mb-1 text-lg font-medium">{s.follow}</h2>
          <ul className="flex flex-wrap gap-2">
            {wa && <li><a href={wa} rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm">{s.whatsapp}</a></li>}
            {p.social?.links.map((l) => { const u = safeHttpsUrl(l.url); return u ? <li key={l.network}><a href={u} rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm capitalize">{l.network}</a></li> : null; })}
          </ul></section>
      )}
      {p.card && <a href={p.card.path} download className="inline-flex min-h-11 items-center rounded-md border px-4 text-sm">{s.saveCard}</a>}
      {qr && (
        <section className="print:break-inside-avoid" aria-label={s.qrTitle}>
          <img src={qr} alt={s.qrTitle} width={240} height={240} className="mx-auto" />
          <p className="text-center text-sm">{s.qrTitle}</p>
          <button type="button" className="mx-auto mt-2 block min-h-11 rounded-md border px-4 text-sm print:hidden" onClick={() => window.print()}>{s.print}</button>
        </section>
      )}
      {p.brand.poweredByKiorly && <footer className="pt-4 text-center text-xs text-muted-foreground">{s.poweredBy}</footer>}
    </article>,
    color,
  );
}
