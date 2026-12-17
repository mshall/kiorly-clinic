# P2 boundary specifications (conditional scope: specified now, rollout deferred)

Status of every item: DEFERRED. None blocks a P0 or P1 item. No external pass distribution, partner access, wallet enrolment or developer portal is exposed by this work.

| Item | Boundary (what is in/out now) | Acceptance tests (when triggered) | Cost / benefit | Demand trigger | Decision owner |
|---|---|---|---|---|---|
| Advanced digital passes | In: in-app cards from V2-14. Out: signed offline-verifiable passes, background refresh | Revocation visible within the card refresh window; stale pass shows expired; no sensitive data on a lock screen | Benefit: faster check-in; cost: signing keys, revocation service, device matrix | 30 percent of check-ins use QR for 3 months, and reception time data from V2-25 | Founder with security reviewer |
| Apple and Google Wallet | In: eligibility, redaction and reissue specification only. Out: any pass distribution | Passes carry no clinical data; revocation and reissue within a stated time; no push content with identifiers | Fees and certificates (Apple developer program, Google issuer review), support load | Documented patient demand and a signed counsel review | Founder |
| Extended regional portability | In: Egypt on Huawei Cairo, UAE on AWS, Saudi Arabia pending provider; packs are simulated (ps-08 market packs). Out: any cross-border patient transfer | Each market policy tested in isolation; transfer denied by default and only with explicit request AND destination policy | Legal and hosting cost per market | A signed provider agreement and a legal opinion per market | Founder and counsel |
| Broader offline mode | In: V2-22 drafts and queued safe actions. Out: broad replication, offline grants, offline redemption | Authority re-evaluated on reconnect; conflict states visible; no offline payment or slot assumed | Storage-encryption and conflict cost; benefit only in poor-connectivity sites | Measured offline failure rate above an agreed threshold at 3 sites | Product owner with security review |
| External developer portal | In: specification of public contract subset (V2-26). Out: hosting, keys for outsiders, private interfaces | Only versioned public contracts exposed; rate limits and revocation tested in TEST | Operations and support cost | Three partners with written intent | Founder |
| External partner certification | In: certification runner (V2-01/26). Out: certifying outside vendors | A deliberately broken adapter fails certification; exclusions have reason and review | Review labour per partner | First paying partner integration | Founder |

Cost/benefit entries are qualitative on purpose: no price or volume inputs were supplied, so no figures are invented.
