// GitHub workflow secret reference judge (C02 task 5, additive sibling of foreign-secret-audit.mjs). Offline, names only, no values.
// scanWorkflowSecrets(text) -> { names, unknown }; judgeWorkflowSecrets(scan, owner, config) -> { exit, foreign, unclassified, unknown }.
// Exit: 0 all own or allowlisted shared; 1 a foreign name; 3 unknown (unmapped name, dynamic `secrets[expr]`, `secrets: inherit`). Fail closed.
export const WF_EXIT = Object.freeze({ OK: 0, FOREIGN: 1, UNKNOWN: 3 });
const IGNORED = new Set(['GITHUB_TOKEN']);

// Expression regions: `${{` .. `}}` with single-quoted string literals ('' escapes) skipped, so braces inside strings never end a region.
function* exprRegions(text) {
  let i = 0;
  while ((i = text.indexOf('${{', i)) !== -1) {
    let j = i + 3, q = false, end = -1;
    for (; j < text.length; j++) {
      const c = text[j];
      if (q) { if (c === "'") { if (text[j + 1] === "'") j++; else q = false; } }
      else if (c === "'") q = true;
      else if (c === '}' && text[j + 1] === '}') { end = j; break; }
    }
    if (end === -1) { yield null; return; }
    yield text.slice(i + 3, end);
    i = end + 2;
  }
}

// Tokenizer-aware scan of one expression: finds the `secrets` context outside string literals.
function scanExpr(expr, names, unknown) {
  let i = 0;
  const n = expr.length;
  while (i < n) {
    const c = expr[i];
    if (c === "'") { i++; while (i < n && !(expr[i] === "'" && expr[i + 1] !== "'")) i += expr[i] === "'" ? 2 : 1; i++; continue; }
    if (/[A-Za-z_]/.test(c)) {
      let k = i; while (k < n && /[A-Za-z0-9_-]/.test(expr[k])) k++;
      const id = expr.slice(i, k);
      const prev = expr.slice(0, i).trimEnd().slice(-1);
      i = k;
      if (id.toLowerCase() !== 'secrets' || prev === '.') continue;
      const rest = expr.slice(i);
      let m;
      if ((m = /^\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(rest))) { if (!IGNORED.has(m[1])) names.add(m[1]); i += m[0].length; }
      else if ((m = /^\s*\.\s*\*/.exec(rest))) { unknown.push('ENUMERATE_SECRETS'); i += m[0].length; }
      else if ((m = /^\s*\[\s*(?:'([^']*)'|"([^"]*)")\s*\]/.exec(rest))) { const v = m[1] ?? m[2]; if (!IGNORED.has(v)) names.add(v); i += m[0].length; }
      else if (/^\s*\[/.test(rest)) unknown.push('DYNAMIC_SECRET_REF');
      else unknown.push('ENUMERATE_SECRETS'); // bare `secrets`, toJSON(secrets), etc.
      continue;
    }
    i++;
  }
}

export function scanWorkflowSecrets(text) {
  if (typeof text !== 'string') throw new TypeError('workflow text must be a string');
  const names = new Set();
  const unknown = [];
  if (!/^\s*(?:jobs|runs)\s*:/m.test(text)) unknown.push('UNPARSEABLE_INPUT');
  for (const expr of exprRegions(text)) {
    if (expr === null) { unknown.push('UNPARSEABLE_EXPRESSION'); break; }
    scanExpr(expr, names, unknown);
  }
  if (/['"]?\bsecrets['"]?\s*:\s*(?:&\S+\s+|!\S+\s+)*['"]?inherit['"]?\s*(?:[,}#]|$)/m.test(text)) unknown.push('SECRETS_INHERIT');
  return { names: [...names].sort(), unknown: [...new Set(unknown)].sort() };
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
