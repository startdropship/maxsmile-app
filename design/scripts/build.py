import json, html, re, sys
S='/home/user/msapp/stage/'
OUT='/mnt/project-files/makesmile-app/app-reviews-videos.json'
keys=[p['key'] for p in json.load(open('/mnt/project-files/makesmile-app/app-products.json'))]
m=json.load(open(S+'map.json'))
def clean(s):
    s=re.sub(r'<br\s*/?>',' ',s or '',flags=re.I)
    s=html.unescape(s).replace('\xa0',' ')
    return re.sub(r'\s+',' ',s).strip()
out={}; unmatched=[]
for k in keys:
    h,t=m.get(k,[None,None])
    if not h:
        unmatched.append(k); out[k]={"handle":None,"title":None,"avg":None,"count":0,"bd":[0,0,0,0,0],"list":[],"videos":[]}; continue
    d=json.load(open(S+k+'.json')); c=d['c']
    if c:
        avg=c[6] if isinstance(c[6],str) else (str(int(c[6])) if float(c[6]).is_integer() else str(c[6]))
        e={"handle":h,"title":t,"avg":avg,"count":c[5],"bd":c[0:5]}
    else:
        e={"handle":h,"title":t,"avg":None,"count":0,"bd":[0,0,0,0,0]}
    rs=[r for r in d['r'] if r[6]==1 and (r[0] or '').strip() and (r[0] or '').strip().lower()!='placeholder']
    rs=sorted(rs,key=lambda r:r[4],reverse=True)[:8]
    e['list']=[{"a":r[0].strip().split()[0],"s":int(r[1]),"t":clean(r[2]),"c":clean(r[3]),"d":r[4][:10],"ph":[u for u in r[5] if isinstance(u,str) and u.startswith('http')]} for r in rs]
    e['videos']=d.get('v',[])
    out[k]=e
out['_unmatched']=unmatched
out['_more_videos']=[]
s=json.dumps(out,ensure_ascii=False,indent=1)
assert not re.search(r'[\w.+-]+@[\w-]+\.[\w.]+',s), 'email found'
open(OUT,'w').write(s)
o=json.load(open(OUT))
ks=[k for k in o if not k.startswith('_')]
print('keys',len(ks),'matched',sum(1 for k in ks if o[k]['handle']),'with reviews',sum(1 for k in ks if o[k]['list']),
      'videos',sum(1 for k in ks if o[k]['videos']),'unmatched',o['_unmatched'])
