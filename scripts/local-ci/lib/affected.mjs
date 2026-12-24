// Dependency-aware affected-only selection with a safe full fallback. Pure functions.
// Profile: areas = ordered [{ name, paths:[glob], classes:[CLASS], dependsOn:[area names], inert?:true }], required = [CLASS] (the full set).
// Any doubt (empty change list, unknown path, a path outside every area, a "full" trigger glob) selects the FULL required set.
export function globToRe(g) {
  let s = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') { s += '.*'; i += g[i + 2] === '/' ? 2 : 1; }
    else if (c === '*') s += '[^/]*';
    else s += c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp('^' + s + '$');
}
const norm = (p) => p.replace(/\\/g, '/').replace(/^\.\//, '');

export function select(changed, profile) {
  const required = profile.required ?? [];
  const full = (reason) => ({ mode: 'full', classes: [...required], areas: [], reason });
  if (!Array.isArray(changed) || changed.length === 0) return full('no change list: safe full run');
  const areas = (profile.areas ?? []).map((a) => ({ ...a, res: (a.paths ?? []).map(globToRe) }));
  if (areas.length === 0) return full('no areas declared: safe full run');
  for (const t of profile.fullTriggers ?? []) { const re = globToRe(t); const hit = changed.find((p) => re.test(norm(p))); if (hit) return full(`full trigger: ${norm(hit)}`); }
  const hit = new Set(); let inertOnly = true;
  for (const raw of changed) {
    const p = norm(raw);
    const a = areas.find((x) => x.res.some((re) => re.test(p)));
    if (!a) return full(`unknown path: ${p}`);
    hit.add(a.name); if (!a.inert) inertOnly = false;
  }
  // reverse dependency closure: an area that depends on a changed area is affected too
  let grew = true;
  while (grew) { grew = false; for (const a of areas) if (!hit.has(a.name) && (a.dependsOn ?? []).some((d) => hit.has(d))) { hit.add(a.name); grew = true; inertOnly = inertOnly && !!a.inert; } }
  // docs-only changes still qualify the cheapest required class(es): an empty set would let nothing be proven, and the gate denies an empty set
  const classes = new Set(inertOnly ? (profile.inertClasses ?? required.slice(0, 1)) : areas.filter((a) => hit.has(a.name)).flatMap((a) => a.classes ?? []));
  const ordered = (profile.order ?? required).filter((c) => classes.has(c)); // cheap-first order comes from the profile
  const extra = [...classes].filter((c) => !ordered.includes(c));
  return { mode: inertOnly ? 'inert' : 'affected', classes: [...ordered, ...extra], areas: [...hit], reason: `${hit.size} area(s)` };
}
