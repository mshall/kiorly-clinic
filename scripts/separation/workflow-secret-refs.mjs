// GitHub workflow secret reference judge (C02 task 5, additive sibling of foreign-secret-audit.mjs). Offline, names only, no values.
// scanWorkflowSecrets(text) -> { names, unknown }; judgeWorkflowSecrets(scan, owner, config) -> { exit, foreign, unclassified, unknown }.
// Exit: 0 all own or allowlisted shared; 1 a foreign name; 3 unknown (unmapped name, dynamic `secrets[expr]`, `secrets: inherit`). Fail closed.
export const WF_EXIT = Object.freeze({ OK: 0, FOREIGN: 1, UNKNOWN: 3 });
const IGNORED = new Set(['GITHUB_TOKEN']);

export function scanWorkflowSecrets(text) {
  if (typeof text !== 'string') throw new TypeError('workflow text must be a string');
  const names = new Set();
  const unknown = [];
  for (const m of text.matchAll(/\$\{\{([^}]*)\}\}/g)) {
    const expr = m[1];
    for (const r of expr.matchAll(/\bsecrets\s*(?:\.\s*([A-Za-z_][A-Za-z0-9_]*)|\[\s*(?:'([^']*)'|"([^"]*)")\s*\]|\[([^\]]*)\])/g)) {
      const n = r[1] ?? r[2] ?? r[3];
      if (n !== undefined) { if (!IGNORED.has(n)) names.add(n); } else unknown.push('DYNAMIC_SECRET_REF');
    }
  }
  if (/^\s*secrets\s*:\s*inherit\s*(#.*)?$/m.test(text)) unknown.push('SECRETS_INHERIT');
  return { names: [...names].sort(), unknown };
}

export function judgeWorkflowSecrets(scan, owner, config) {
  if (!config || !Array.isArray(config.owners) || !config.owners.includes(owner)) throw new Error(`unknown owner ${JSON.stringify(owner)}`);
  const owners = config.secretOwners ?? {};
  const shared = new Map((config.sharedSecrets ?? []).map((s) => [s.name, s.owners]));
  const foreign = [];
  const unclassified = [];
  for (const n of scan.names) {
    if (shared.has(n)) { if (!shared.get(n).includes(owner)) foreign.push(n); }
    else if (!Object.hasOwn(owners, n)) unclassified.push(n);
    else if (owners[n] !== owner) foreign.push(n);
  }
  const unknown = [...scan.unknown];
  const exit = foreign.length ? WF_EXIT.FOREIGN : unclassified.length || unknown.length ? WF_EXIT.UNKNOWN : WF_EXIT.OK;
  return { exit, foreign, unclassified, unknown };
}
