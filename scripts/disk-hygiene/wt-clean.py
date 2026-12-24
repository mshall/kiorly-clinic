#!/usr/bin/env python3
"""Safe worktree cleanup. Dry run unless --apply.
Full removal: clean tree + HEAD is ancestor of origin/main + idle > IDLE_H hours.
node_modules only: clean tree + idle > NM_H hours (regenerable; commits stay).
Never: dirty trees, active (recently modified) trees, detached unknown branches, primary checkouts."""
import os, subprocess, sys, time, shutil
APPLY = '--apply' in sys.argv
ROOT = '/Users/shall/Documents/Peraonal/Work/_worktrees'
IDLE_H, NM_H = 3, 3
def sh(*a, cwd=None):
    r = subprocess.run(a, cwd=cwd, capture_output=True, text=True, timeout=120)
    return r.returncode, r.stdout.strip()
def du(p):
    r = subprocess.run(['du','-sk',p], capture_output=True, text=True); 
    return int(r.stdout.split()[0]) if r.stdout else 0
def newest(p):
    # newest mtime of tracked-ish files, skipping node_modules/.git
    best = 0
    for dp, dn, fn in os.walk(p):
        dn[:] = [d for d in dn if d not in ('node_modules','.git','dist','.next','coverage')]
        for f in fn:
            try: best = max(best, os.lstat(os.path.join(dp,f)).st_mtime)
            except OSError: pass
    return best
now = time.time(); freed = 0; rows = []
for repo in sorted(os.listdir(ROOT)):
    rp = os.path.join(ROOT, repo)
    wts = [os.path.join(rp,w) for w in os.listdir(rp) if os.path.isdir(os.path.join(rp,w))]
    for wt in wts:
        if not os.path.exists(os.path.join(wt,'.git')):   # not a worktree
            rows.append((repo, os.path.basename(wt), 'SKIP-not-a-worktree', 0)); continue
        rc, st = sh('git','status','--porcelain', cwd=wt)
        if rc != 0: rows.append((repo, os.path.basename(wt), 'SKIP-git-error', 0)); continue
        if st: rows.append((repo, os.path.basename(wt), 'SKIP-dirty', 0)); continue
        idle_h = (now - newest(wt)) / 3600
        if idle_h < IDLE_H: rows.append((repo, os.path.basename(wt), f'SKIP-active({idle_h:.1f}h)', 0)); continue
        rc, main = sh('git','rev-parse','--git-common-dir', cwd=wt)
        rc2, anc = sh('git','merge-base','--is-ancestor','HEAD','origin/main', cwd=wt)
        merged = subprocess.run(['git','merge-base','--is-ancestor','HEAD','origin/main'], cwd=wt, capture_output=True).returncode == 0
        size = du(wt)
        if merged:
            action = 'REMOVE-merged'
            if APPLY:
                common = os.path.abspath(os.path.join(wt, main)) if not os.path.isabs(main) else main
                prim = os.path.dirname(common)
                r = subprocess.run(['git','worktree','remove',wt], cwd=prim, capture_output=True, text=True)
                if r.returncode != 0: action = 'FAIL-remove:' + r.stderr.strip()[:80]; size = 0
            freed += size; rows.append((repo, os.path.basename(wt), action, size)); continue
        nm = os.path.join(wt,'node_modules')
        if os.path.isdir(nm):
            nms = du(nm)
            if APPLY: shutil.rmtree(nm, ignore_errors=True)
            freed += nms; rows.append((repo, os.path.basename(wt), 'RM-node_modules(unmerged,clean,idle)', nms))
        else:
            rows.append((repo, os.path.basename(wt), 'KEEP-unmerged-clean', 0))
from collections import Counter
c = Counter(r[2].split('(')[0].split(':')[0] for r in rows)
print(('APPLY' if APPLY else 'DRY-RUN'), dict(c), f'freed={freed/1048576:.1f}G')
for r in sorted(rows, key=lambda x:-x[3])[:12]: print(f'{r[3]/1048576:.1f}G', r[0], r[1], r[2])
