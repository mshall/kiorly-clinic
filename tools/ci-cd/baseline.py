import subprocess,json,datetime as d,statistics as st,sys,collections
def gh(*a):
    return json.loads(subprocess.run(['gh','api','--paginate',*a],capture_output=True,text=True).stdout or '[]') if False else None
def runs(repo,days):
    since=(d.datetime.utcnow()-d.timedelta(days=days)).strftime('%Y-%m-%d')
    out=[];page=1
    while page<=15:
        r=subprocess.run(['gh','api',f'repos/{repo}/actions/runs?per_page=100&page={page}&created=>={since}'],capture_output=True,text=True)
        try:j=json.loads(r.stdout)
        except: break
        rs=j.get('workflow_runs',[])
        out+=rs
        if len(rs)<100:break
        page+=1
    return out
def p(a,q):
    if not a:return None
    a=sorted(a);return round(a[min(len(a)-1,int(q*len(a)))],1)
P=lambda s:d.datetime.strptime(s,'%Y-%m-%dT%H:%M:%SZ')
res={}
repos=json.loads(subprocess.run(['gh','repo','list','mshall','--limit','100','--json','name,visibility,isArchived'],capture_output=True,text=True).stdout)
for r in repos:
    if not r['name'].startswith('kiorly') : continue
    rs=runs('mshall/'+r['name'],30)
    by=collections.defaultdict(list)
    for x in rs: by[x['name']].append(x)
    wf={}
    for n,l in by.items():
        dur=[(P(x['updated_at'])-P(x['run_started_at'])).total_seconds()/60 for x in l if x['conclusion'] in('success','failure') and x.get('run_started_at')]
        c=collections.Counter(x['conclusion'] or x['status'] for x in l)
        wf[n]=dict(runs=len(l),conc=dict(c),dur_p50=p(dur,.5),dur_p95=p(dur,.95),dur_p99=p(dur,.99),wall_min=round(sum(dur)))
    res[r['name']]=dict(visibility=r['visibility'],runs_30d=len(rs),workflows=wf)
    print(r['name'],len(rs),file=sys.stderr)
json.dump(res,open('baseline30.json','w'),indent=1)
