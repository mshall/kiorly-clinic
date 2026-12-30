import fs from 'node:fs'; import path from 'node:path';
const root=process.argv[2]; const dirs=['_docs/runbooks','_docs/platform'];
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const apiPkg=fs.existsSync(path.join(root,'apps/api/package.json'))?JSON.parse(fs.readFileSync(path.join(root,'apps/api/package.json'),'utf8')):{scripts:{}};
const out=[];const add=(k,f,l,m)=>out.push({k,f,l,m});
const files=dirs.flatMap(d=>fs.readdirSync(path.join(root,d)).filter(f=>f.endsWith('.md')).map(f=>path.join(d,f)));
const exists=p=>fs.existsSync(path.join(root,p));
const stat={};
for(const f of files){
  const lines=fs.readFileSync(path.join(root,f),'utf8').split('\n'); stat[f]=0; let fence=false;
  lines.forEach((ln,i)=>{
    const n=i+1;
    if(/^\s*```/.test(ln)){fence=!fence;}
    // markdown links
    if(!fence) for(const m of ln.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)){
      let t=m[1].split('#')[0]; if(!t||/^(https?:|mailto:)/.test(t))continue;
      const p=path.normalize(path.join(path.dirname(f),t)); if(!exists(p)) add('BROKEN_LINK',f,n,`${m[1]} -> ${p}`);
    }
    // backticked repo paths
    for(const m of ln.matchAll(/`((?:_docs|scripts|apps|\.github|packages|Docs)\/[A-Za-z0-9_.\/\-]+)`/g)){
      const p=m[1]; if(/[*<>{}]/.test(p)||/\.\.\./.test(p))continue;
      if(!exists(p) && !exists(p.replace(/\/$/,''))) add('MISSING_PATH',f,n,p);
    }
    for(const m of ln.matchAll(/npm run ([A-Za-z0-9:_\-]+)(?: -w ([\w\/\-]+))?/g)){
      const s=m[1]; const w=m[2]; const sc=(w==='apps/api'?apiPkg:pkg).scripts||{};
      if(!(s in sc) && !(s in (apiPkg.scripts||{})&&!w)) add('MISSING_NPM_SCRIPT',f,n,`npm run ${s}${w?' -w '+w:''}`);
    }
    for(const m of ln.matchAll(/(?:bash|node|sh)\s+((?:\.\/)?scripts\/[A-Za-z0-9_.\/\-]+)/g)){
      const p=m[1].replace(/^\.\//,''); if(!exists(p)) add('MISSING_SCRIPT',f,n,p);
    }
    if(/sed -i\s+''|stat -f\b|df -g\b|\bpbcopy\b|\bopen -a\b|\bmd5 -q\b|date -v/.test(ln)) add('MACOS_ONLY_CMD',f,n,ln.trim().slice(0,100));
    if(/\b(wait|waiting|soak|cooldown|cool-down|observation window|observe for)\b[^.\n]{0,40}\b(\d+[- ]?(day|days|hour|hours|week|weeks))\b|\b\d+[- ](day|week)\s+(soak|cooldown|observation|stabili[sz]ation)/i.test(ln)) add('CALENDAR_WAIT?',f,n,ln.trim().slice(0,110));
    if(/git push (-f|--force)|--force-with-lease|gh workflow run .*(deploy|Deploy)/.test(ln)&&!/never|do not|don't|not /i.test(ln)) add('POLICY_RISKY_CMD',f,n,ln.trim().slice(0,110));
  });
}
for(const f of files){ const t=fs.readFileSync(path.join(root,f),'utf8'); if(/runbook|window|rollback/i.test(f)&&!/rollback/i.test(t)) add('NO_ROLLBACK_MENTION',f,0,'file name suggests procedure, no "rollback" word'); }
const by={};for(const o of out)by[o.k]=(by[o.k]||0)+1;
console.log('files scanned:',files.length);console.log('counts:',JSON.stringify(by));
for(const o of out)console.log(`${o.k}\t${o.f}:${o.l}\t${o.m}`);
