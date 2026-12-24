// Automatic stale-evidence detection for registry rows (V20.2 section 13). Pure, zero dependencies, never writes.
//
// A registry row that carries evidence (repoShas, fingerprints, contractVersions, evidence timestamp) becomes STALE when,
// compared with the CURRENT observation, any referenced repo SHA, contract version or config/migration/contracts/flags/
// infrastructure fingerprint differs, when the evidence expired, or when the current observation cannot prove currency
// (fail closed). Each check sits between STALE-CHECK markers so the mutation test can delete exactly one check and
// prove the tests notice (tests/staleness.test.mjs).
export const FP_KEYS = ['contracts', 'flags', 'config', 'migrations', 'infrastructure'];

/**
 * @param row     { evidenceTimestampUtc, evidenceValidUntilUtc, repoShas, fingerprints, contractVersions }
 * @param current { heads: {repo: sha}, fingerprints: {k: fp}, contractVersions: {pkg: version} } (null = nothing observed)
 * @returns       array of { code, detail }; empty means CURRENT. A row without evidence timestamp has nothing to go stale.
 */
export function staleReasons(row, current, now = new Date(), maxAgeHours = 72) {
  const out = [];
  if (!row || !row.evidenceTimestampUtc) return out;
  const executed = new Date(row.evidenceTimestampUtc);
  // STALE-CHECK:no-observation
  if (!current) { out.push({ code: 'NO_CURRENT_OBSERVATION', detail: 'no current observation supplied; currency cannot be proven' }); return out; }
  // END-STALE-CHECK
  // STALE-CHECK:repo-sha
  for (const [repo, sha] of Object.entries(row.repoShas ?? {})) {
    const head = current.heads?.[repo];
    if (!head) out.push({ code: 'REPO_HEAD_UNKNOWN', detail: `${repo}: current head not observed` });
    else if (head !== sha) out.push({ code: 'REPO_SHA_CHANGED', detail: `${repo}: evidence ${sha.slice(0, 8)} vs current ${head.slice(0, 8)}` });
  }
  // END-STALE-CHECK
  // STALE-CHECK:fingerprint
  for (const k of FP_KEYS) {
    const had = row.fingerprints?.[k];
    if (had === undefined || had === null) continue; // the row does not depend on this dimension
    const now_ = current.fingerprints?.[k];
    if (!now_) out.push({ code: 'FINGERPRINT_UNKNOWN', detail: `${k}: current fingerprint not observed` });
    else if (now_ !== had) out.push({ code: 'FINGERPRINT_CHANGED', detail: `${k}: ${had.slice(0, 15)} vs ${now_.slice(0, 15)}` });
  }
  // END-STALE-CHECK
  // STALE-CHECK:contract-version
  for (const [pkg, ver] of Object.entries(row.contractVersions ?? {})) {
    const cur = current.contractVersions?.[pkg];
    if (cur === undefined) out.push({ code: 'CONTRACT_VERSION_UNKNOWN', detail: `${pkg}: current version not observed` });
    else if (cur !== ver) out.push({ code: 'CONTRACT_VERSION_CHANGED', detail: `${pkg}: ${ver} vs current ${cur}` });
  }
  // END-STALE-CHECK
  // STALE-CHECK:expiry
  if (row.evidenceValidUntilUtc && new Date(row.evidenceValidUntilUtc) <= now) out.push({ code: 'EVIDENCE_EXPIRED', detail: `valid until ${row.evidenceValidUntilUtc}` });
  if ((now - executed) / 3_600_000 > maxAgeHours) out.push({ code: 'EVIDENCE_TOO_OLD', detail: `older than ${maxAgeHours}h` });
  // END-STALE-CHECK
  return out;
}

/** CURRENT | STALE | NONE (NONE = the row carries no evidence). */
export function validityOf(row, current, now, maxAgeHours) {
  if (!row?.evidenceTimestampUtc) return 'NONE';
  return staleReasons(row, current, now, maxAgeHours).length ? 'STALE' : 'CURRENT';
}
