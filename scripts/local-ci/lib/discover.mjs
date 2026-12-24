// Event detection by OUTBOUND polling (no webhook, no inbound port, no Actions). Pure apart from the injected `gh` readers and queue.
// Trust rules: only same-repository heads from allow-listed authors on the configured base branch are ever enqueued. Anything else is
// reported as SKIP and its code never runs on this device.
export function discoverRepo({ repo, prof, queue, gh }) {
  const base = prof.baseBranch ?? 'main'; const report = [];
  const baseSha = gh.branchTip(repo, base);
  for (const pr of gh.listOpenPrs(repo)) {
    const why = pr.baseRef !== base ? 'other base branch' : pr.draft && !prof.includeDrafts ? 'draft' : pr.headRepo !== pr.baseRepo ? 'fork head: never run'
      : !(prof.trustedAuthors ?? []).includes(pr.author) ? 'author not trusted: never run' : null;
    if (why) { report.push({ repo, pr: pr.number, action: 'SKIP', why }); continue; }
    const cancelled = queue.cancelSuperseded(repo, pr.number, pr.head);
    const r = queue.enqueue({ repo, kind: 'pr', pr: pr.number, head: pr.head, base: baseSha, author: pr.author });
    report.push({ repo, pr: pr.number, head: pr.head.slice(0, 8), action: r.created ? 'ENQUEUED' : 'KNOWN', ...(cancelled ? { cancelledSuperseded: cancelled } : {}) });
  }
  if (prof.qualifyBranchTip !== false) {
    const r = queue.enqueue({ repo, kind: 'branch', head: baseSha, base: '', author: null });
    report.push({ repo, branch: base, head: baseSha.slice(0, 8), action: r.created ? 'ENQUEUED' : 'KNOWN' });
  }
  return report;
}
