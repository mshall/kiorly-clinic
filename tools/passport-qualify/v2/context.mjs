// Read-only context: merged Clinic main commits (last 14 days) that touch Passport paths, with author, for the V2 manifest.
// Another agent (second agent, DeepSeek per the founder) also pushes to main under a similar git author; authorship is therefore informational only.
//   node tools/passport-qualify/v2/context.mjs   (needs a fetched origin/main)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const V2 = resolve(dirname(fileURLToPath(import.meta.url)), '../../../_docs/kiorly-passport-scale/v2');
const out = execFileSync('git', ['log', 'origin/main', '--since=14 days ago', '--format=%x01%h|%an|%ad|%s', '--date=short', '--name-only', '--', '_docs/kiorly-passport-scale', 'tools/passport-qualify', 'apps/api/src/passport*'], { encoding: 'utf8', maxBuffer: 1 << 26 });
const commits = out.split('\x01').filter(Boolean).map((b) => { const [head, ...files] = b.trim().split('\n'); const [sha, author, date, ...s] = head.split('|'); return { sha, author, date, subject: s.join('|'), files: files.filter(Boolean).length }; });
let md = `# Read-only context: other merged work touching Passport paths (generated)\n\nSource: \`git log origin/main --since="14 days ago"\` limited to Passport paths. The second agent's commits and Claude's use similar author names, so the author column is informational and nothing here is owned or edited by g8.\n\n| SHA | Date | Author | Subject | Files |\n|---|---|---|---|---|\n`;
for (const c of commits) md += `| ${c.sha} | ${c.date} | ${c.author} | ${c.subject.replace(/\|/g, '/').slice(0, 140)} | ${c.files} |\n`;
writeFileSync(`${V2}/SECOND_AGENT_CONTEXT.md`, md); console.log(`context: ${commits.length} commits`);
