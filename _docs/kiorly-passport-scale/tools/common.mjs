import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STATUSES = ['PLANNED','RUNNING','BUILT','FIXTURE_TESTED','MERGED','DEPLOYED_TEST','VERIFIED_TEST','HUMAN_REVIEW_PENDING','PILOT_PENDING','ACCEPTED','BLOCKED','DEFERRED_BY_SCOPE'];
// statuses that claim something exists in a repo or environment and therefore need evidence
export const NEEDS_EVIDENCE = new Set(['MERGED','DEPLOYED_TEST','VERIFIED_TEST','ACCEPTED']);
export const PART_B = { '01':'Executive reality check','02':'Existential risk register','03':'Product identity and value','04':'UX for a busy shift','05':'Clinic operations and compensation','06':'Pharmacy and hardware','07':'Dental','08':'Laboratory traceability','09':'Radiology and cost','10':'Nursing and home care','11':'Marketplace liquidity and trust','12':'Business/Marketplace conflict of interest','13':'Migration Hub','14':'Kiorly Pay, subscriptions, top-up','15':'Finance for owners','16':'Passport, identity and consent','17':'Digital Twin','18':'Control Center operations','19':'Feature flags and safety','20':'Architecture and unit cost','21':'Regional portability','22':'Security, privacy, recovery','23':'Pricing and packages','24':'Acquisition through retained usage','25':'Scalable support','26':'Engineering governance','27':'Enterprise qualification','28':'Defensible connected care','29':'Stop and defer rules','30':'90-day validation','31':'Acceptance scorecard','32':'Founder decisions and closure' };
export const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
export const readJson = (f) => JSON.parse(read(f));
export const write = (f, s) => fs.writeFileSync(path.join(DIR, f), s);
