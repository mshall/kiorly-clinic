// W559 (AH-C2, TEST only): status-only GET parity of the Provider-owned routes, run INSIDE one service container (node, fetch to 127.0.0.1, no body, no auth, nothing written).
// 92 parameterless GET paths = Provider OpenAPI minus Marketplace OpenAPI (DeepSeek, 23 Dec 2026, accepted baseline: Provider 401 x 80, 200 x 7, 403 x 5; Marketplace 404 on all 92).
// ROLE=provider (port 4020, expects the baseline status of every path) or ROLE=marketplace (port 4000, expects 404 on every path). Prints counts and the deviations only.
const ROLE = process.env.ROLE;
const PORT = ROLE === 'provider' ? 4020 : ROLE === 'marketplace' ? 4000 : 0;
if (!PORT) { console.log('routes_error=bad-role'); process.exit(2); }
const P = `
admin/enterprise-onboarding 401
admin/imaging/bookings 401
admin/imaging/facilities 401
admin/imaging/facility-review/proposals 401
admin/imaging/radiology-links 401
admin/imaging/radiology-registrations 401
admin/kiorly-offers 401
admin/kiorly-plans 401
admin/kiorly-plans/proposals 401
admin/lab/bookings 401
admin/lab/facility-review/proposals 401
admin/onboarding-kpis 401
admin/onboarding-kpis/live 401
admin/onboarding/enrolments 401
admin/onboarding/imports 401
admin/onboarding/partners 401
admin/onboarding/verification-updates 401
admin/pharmacy/orders 401
admin/provider-domains/commercial/cost-sheet 401
admin/provider-domains/commercial/overview 401
admin/provider-ops/agents 401
admin/provider-ops/cases 401
admin/provider-ops/catalogue 401
admin/provider-ops/summary 401
admin/provider-subdomains/reviews 401
admin/provider-success 401
admin/provider-success/effectiveness 401
admin/provisioning/metrics 401
admin/provisioning/runs 401
admin/provisioning/templates 401
admin/safety/alerts 401
admin/safety/escalations 401
admin/safety/summary 401
admin/safety/unsafe-aborts 401
applicant/assist 401
applicant/me 401
booking-policy 200
bookings 401
care-plans 401
care-types 200
home/districts 200
imaging/bookings 401
imaging/facilities 401
lab/bookings 401
lab/slots 401
lab/tests 401
me/care/bookings 401
me/care/family 401
me/care/forms 401
me/care/plans 401
me/care/programmes 401
me/care/providers 401
me/dental 401
me/dental/links 401
me/imaging/referrals 401
me/imaging/reports 401
pharmacy/cart 401
pharmacy/orders 401
pharmacy/pharmacies 401
pharmacy/search 401
professional/me/calendar 401
professional/me/external-calendars 401
professional/me/finance 401
professional/me/home 401
professional/me/memberships 401
professional/me/notifications 401
professional/me/profile 401
professional/me/roles 401
professional/me/surgeon 401
professional/me/tasks 401
professional/organizations 401
professional/public/practitioners 403
provider-applications 401
provider/my-website/preview 401
provider/my-website/sites 401
provider/website/sites 401
provider/website/subdomains/check 401
public/plans 200
public/provider-sites/legacy 403
public/provider-sites/robots.txt 403
public/provider-sites/seo 403
public/provider-sites/sitemap.xml 403
search/providers 200
search/sponsored 200
specialties 200
telemedicine/providers 401
telemedicine/sessions 401
telemedicine/visits 401
waitlist 401
widget/v1/config 401
widget/v1/ops/audit 401
widget/v1/ops/registrations 401
`.trim().split('\n').map((l) => { const [p, s] = l.split(' '); return { path: '/api/v1/' + p, want: ROLE === 'provider' ? Number(s) : 404 }; });
const get = (path) => fetch('http://127.0.0.1:' + PORT + path, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(15000) }).then((r) => { r.body && r.body.cancel(); return r.status; }, () => 0);
(async () => {
  const hist = new Map(); const bad = [];
  for (const { path, want } of P) {
    const got = await get(path);
    hist.set(got, (hist.get(got) || 0) + 1);
    if (got !== want) bad.push(path + ' got=' + got + ' want=' + want);
  }
  console.log('routes_role=' + ROLE + ' paths=' + P.length + ' statuses=' + [...hist].sort((a, b) => a[0] - b[0]).map(([s, n]) => s + 'x' + n).join(','));
  for (const b of bad.slice(0, 20)) console.log('deviation ' + b);
  console.log('routes_' + ROLE + '=' + (bad.length === 0 && P.length === 92 ? 'PASS' : 'FAIL') + ' deviations=' + bad.length);
  process.exit(bad.length === 0 && P.length === 92 ? 0 : 1);
})();
