"""Build the app screen HTML from the approved design file.

Takes the design page, keeps only the phone, inlines images and the font,
swaps the fake status bar for the phone's real safe area, scales the
390px design to the device width, and wires the few actions that need
the native app (inline video, share, WhatsApp, back button).
Output: out/app.html (for testing) and src/web/appHtml.ts (for the Expo app).
Run: python3 tools/build_wv.py   (needs Pillow)
"""
import base64, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'design', 'index.html')
DESIGN_IMG = os.path.join(os.path.dirname(SRC), 'img')
import tempfile
IMG = os.path.join(tempfile.gettempdir(), 'maxsmile-img-cache')  # outside synced folders, which stamp image files
OUT = os.path.join(HERE, 'out')
FONTS = os.path.join(HERE, 'fonts')
os.makedirs(OUT, exist_ok=True)

# resized copies of the design images (WebP, same 600px size, sharp)
from PIL import Image
for r, _, fs in os.walk(DESIGN_IMG):
    for f in fs:
        src = os.path.join(r, f); rel = os.path.relpath(src, DESIGN_IMG)
        base, ext = os.path.splitext(rel)
        dst = os.path.join(IMG, rel if ext == '.svg' else base + '.webp')
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if ext == '.svg':
            open(dst, 'wb').write(open(src, 'rb').read())
        elif ext == '.png':
            Image.open(src).save(dst, 'WEBP', quality=90, method=6, exif=b'', xmp=b'', icc_profile=None)
        else:
            Image.open(src).convert('RGB').save(dst, 'WEBP', quality=80, method=6, exif=b'', xmp=b'', icc_profile=None)

s = open(SRC, encoding='utf-8').read()
STORE_ID = os.environ.get('STORE', 'maxsmile')
STORE_CFG = json.load(open(os.path.join(ROOT, 'stores', STORE_ID, 'store.json'), encoding='utf-8'))
STORE_JS = json.dumps(STORE_CFG, ensure_ascii=False).replace('</', '<\\/')
n0 = len(s)


def must(old, new, count=1):
    global s
    c = s.count(old)
    if c != count:
        raise SystemExit(f'expected {count} of {old[:70]!r}, found {c}')
    s = s.replace(old, new)


def data_uri(rel):
    # rel like img/aroma.jpg -> webp data uri from the resized copy
    p = rel[len('img/'):]
    base, ext = os.path.splitext(p)
    if ext == '.svg':
        f = os.path.join(IMG, p)
        svg = re.sub(rb' xmlns:c2pa="[^"]*"', b'', re.sub(rb'<metadata>.*?</metadata>', b'', open(f, 'rb').read(), flags=re.S))
        return 'data:image/svg+xml;base64,' + base64.b64encode(svg).decode()
    f = os.path.join(IMG, base + '.webp')
    return 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode()


# 1. image map: every original design image, keyed by its design path
imgmap = {}
ORIG = DESIGN_IMG
for r, _, fs in os.walk(ORIG):
    for f in fs:
        rel = os.path.relpath(os.path.join(r, f), ORIG)
        imgmap['img/' + rel] = data_uri('img/' + rel)

# Lighter page for Android: product photos that have a real store photo load
# from the store's image server instead of being packed into the page.
_PV = json.load(open(os.path.join(HERE, 'variant-ids.json')))
_cdn = 0
for _k, _v in _PV.items():
    _u = _v.get('i') or ''
    if _u.startswith('https://cdn.shopify.com/') and ('img/' + _k + '.jpg') in imgmap:
        imgmap['img/' + _k + '.jpg'] = _u + ('&' if '?' in _u else '?') + 'width=600'
        _cdn += 1
print('product photos from the store image server:', _cdn)

# 2. dynamic image paths go through __R
must('<section class="rl">', '<section class="rl${v.src===\'mp4\'?\' mp4\':\'\'}">')
must('${v.v==="New"?" · New on YouTube":" · "+v.v+" views on YouTube"}', '${v.src==="mp4"?" · From our store":(v.v==="New"?" · New on YouTube":" · "+v.v+" views on YouTube")}')
must("const img=k=>`img/${k}.jpg`;", "const img=k=>__R('img/'+k+'.jpg');")
# Store-hosted product videos (Shopify, 1080p): play in the app's own player, no YouTube parts
STORE_VIDS = [
 {"k": "carwash", "n": "Expandable Car Washing Gun", "p": 927, "m": 1499, "h": "expandable-car-washing-gun-5026721", "vid": 45228212650301,
  "img": "https://cdn.shopify.com/s/files/1/0744/9070/8285/files/ExpandableCarWashingGun_4.png?v=1684858597&width=600",
  "url": "https://cdn.shopify.com/videos/c/vp/0c6baae76ca44fe9bf0a64706b4f304b/0c6baae76ca44fe9bf0a64706b4f304b.HD-1080p-4.8Mbps-14840519.mp4",
  "th": "https://cdn.shopify.com/s/files/1/0744/9070/8285/files/preview_images/0c6baae76ca44fe9bf0a64706b4f304b.thumbnail.0000000000.jpg?v=1684792525&width=720"},
 {"k": "tucker", "n": "1 Pair Adjustable Men's Shirt Tucker", "p": 1241, "m": 1999, "h": "1-pair-adjustable-mens-shirt-tucker", "vid": 45387810865469,
  "img": "https://cdn.shopify.com/s/files/1/0744/9070/8285/files/1-pair-adjustable-mens-shirt-tucker-519.png?v=1755763251&width=600",
  "url": "https://cdn.shopify.com/videos/c/vp/ba3498d645aa4c6593a8aa85c4403b19/ba3498d645aa4c6593a8aa85c4403b19.HD-1080p-2.5Mbps-15342175.mp4",
  "th": "https://cdn.shopify.com/s/files/1/0744/9070/8285/files/preview_images/ba3498d645aa4c6593a8aa85c4403b19.thumbnail.0000000000.jpg?v=1686396732&width=720"},
]
_sv = ''.join(
  'P[%s]={n:%s,p:%d,m:%d,c:"",t:"",h:%s,vid:%d};window.__IMG=window.__IMG||{};__IMG["img/%s.jpg"]=%s;' % (
   json.dumps(v["k"]), json.dumps(v["n"]), v["p"], v["m"], json.dumps(v["h"]), v["vid"], v["k"], json.dumps(v["img"]))
  for v in STORE_VIDS)
_sv += 'VID.unshift(' + ','.join('{id:%s,ks:[%s],k:%s,t:%s,v:"",src:"mp4",th:%s}' % (
   json.dumps(v["url"]), json.dumps(v["k"]), json.dumps(v["k"]), json.dumps(v["n"]), json.dumps(v["img"].replace("width=600","width=720"))) for v in STORE_VIDS) + ');'

must('th:"img/v/"+v.ks[0]+".jpg"', 'th:__R("img/v/"+v.ks[0]+".jpg")')
must('src="img/pay/${k}.${["visa","mastercard","phonepe","paytm"].includes(k)?"svg":"png"}"',
     'src="${__R("img/pay/"+k+"."+(["visa","mastercard","phonepe","paytm"].includes(k)?"svg":"png"))}"')

# trust pass 14 Dec: no sample customer in the cart
must('<div class="addr">${ic(\'pin\')}<div><b>Priya Sharma</b>, 110017<br><span style="color:var(--mute)">B-24, Hauz Khas, New Delhi</span></div><button>Change</button></div>',
     '<div class="addr">${ic(\'pin\')}<div><b>Delivering to ${S.pin}</b><br><span style="color:var(--mute)">You add your full address on the secure checkout</span></div><button data-go="back">Change</button></div>')
s = s.replace('Sent by SMS to +91 98\\u2022\\u2022\\u2022\\u2022 4210', 'Sent by SMS to your number').replace('Sent by SMS to +91 98•••• 4210', 'Sent by SMS to your number')
s = s.replace('Priya Sharma, B-24, Hauz Khas, New Delhi ${S.pin}', 'Added on the secure checkout, PIN ${S.pin}').replace('+91 98•••• 4210 <small>Verified by OTP</small>', 'Verified by OTP on the secure checkout').replace('+91 98\\u2022\\u2022\\u2022\\u2022 4210 <small>Verified by OTP</small>', 'Verified by OTP on the secure checkout')
s = s.replace('<b>Priya Sharma</b> · +91 98•••• 4210<br>', '<b>Your saved address</b><br>').replace('<b>Priya Sharma</b><br>', '<b>Your saved address</b><br>')

# festive pass 14 Dec: Christmas is red; the theme fills the whole top of home
must('christmas:{n:"Christmas",mo:"tree",pal:["#0f5132","#0a3a24","#f7f3ec","#fde9e7","#1f8a4c","#134a30","#fde9c8","#a3121c","#0a2e1d"]',
     'christmas:{n:"Christmas",mo:"tree",pal:["#c8102e","#8f0b20","#fff8f3","#fde8e4","#f6c445","#8f0b20","#fff2d6","#b50f28","#6e0818"]')
must('\n\nconst ADMNAV=', "\nconst fzFx=k=>{const sn=['tree','snow','burst'].includes(TH[k].mo);return '<div class=\"fzFx '+(sn?'snow':'spark')+'\" aria-hidden=\"true\">'+Array.from({length:18},(_,i)=>'<i style=\"left:'+((i*29+7)%100)+'%;animation-delay:-'+(i*0.83).toFixed(1)+'s;animation-duration:'+(7+i%6)+'s;--sz:'+(3+i%4)+'px\"></i>').join('')+'</div>'};\n\nconst ADMNAV=")
must('return status(d)+`<div class="body">\n <div class="hHead">', 'return status(d)+`<div class="body">${d?\'<div class="fz">\'+fzFx(d):\'\'}\n <div class="hHead">')
must('  ${HL().map(id=>HS[id]?HS[id](d):"").join("")}',
     '  ${(()=>{const L=HL(),top=[];if(d){for(const x of L){if(x===\'cats\'||x===\'hero\')top.push(x);else break}}return (d?top.map(id=>HS[id](d)).join(\'\')+\'</div>\':\'\')+L.filter(x=>!top.includes(x)).map(id=>HS[id]?HS[id](d):"").join("")})()}')

# Blinkit-style festive block: ornate themed card with a big title and a tile grid
must("""return `<div class="sec themeCats"><div class="secH"><h4>${motif(d,22)}${t.season?'Shop the '+t.n.toLowerCase()+' season':'Shop for '+t.n}</h4></div>""",
     """return `<div class="sec themeCats"><div class="tzHead"><span class="tzK">${t.season?'Made for the season':'It is the season for'}</span><b class="tzT">${t.n}</b><span class="tzS">${t.so||''}</span></div>""")

# product page pass 14 Dec: offer cards with a see-all sheet, trust row with COD
must("""function prod(){""", """const OFR=()=>[
 {i:'bag',a:'\\u20b9'+APPFIRST+' off',t:'Your first app order',d:'Only in the MaxSmile app. Taken off at checkout.',tone:'ink'},
 {i:'tag',a:'15% off',t:'When you buy 2',d:'Add any 2 items. The discount is applied automatically.',tone:'brand'},
 {i:'tag',a:'1 free',t:'When you buy 4',d:'Add 4 items and pay for 3. Applied automatically.',tone:'brand'}
].concat(PAYOFF.map(([a,b])=>({pl:a,a:b,t:a==='Credit card'?'On credit cards':'Pay with '+a,d:'Taken off when you pay on the secure checkout.',tone:'pay'})))
 .concat([{i:'tag',a:'\\u20b920 off',t:'Code FIRSTORDER',d:'Extra off your first order. Enter the code at checkout.',tone:'code'}]);
const cpnIc=o=>o.pl?(o.pl==="UPI"?PL("upi"):o.pl==="CRED"?PL("cred"):o.pl==="Credit card"?PL("visa"):ic("bank")):ic(o.i);
const ofCards=(h)=>{const L=OFR();return `<div class="ofx">${h===0?'':`<div class="ofxH"><b>Offers for you</b><button data-ofall>See all ${L.length}</button></div>`}<div class="ofxRow">${L.map(o=>`<button class="cpn cpn-${o.tone}" data-ofall><span class="cpnI">${cpnIc(o)}</span><span class="cpnT"><b>${o.a}</b><small>${o.t}</small></span></button>`).join('')}</div></div>`};
window.OFR=OFR;window.cpnIc=cpnIc;HS.offers=(d)=>`<div class="sec ofHome"><div class="secH"><h4>Offers for you</h4><button data-ofall>See all</button></div>${ofCards(0)}</div>`;
function prod(){""")
must("""<div class="appOff">${ic('phone2')}<div><b>₹${APPFIRST} off your first app order</b><small>Only in the MaxSmile app, applied at checkout</small></div></div>
  ${payStrip()}
  <div class="ofList"><div>${ic('tag')}<span>Use <b>FIRSTORDER</b> for an extra ₹20 off your first order</span></div><div>${ic('truck')}<span><b>Prepaid orders</b> ship the next working day</span></div></div>""", """${ofCards()}""")
must("""<div>${ic('shield')}<b>Secure payment</b><small>UPI and cards</small></div>
  <div data-go="retpol">""", """<div>${ic('card')}<b>Cash on delivery</b><small>Or pay online and save</small></div>
  <div data-go="retpol">""")

# home tabs 14 Dec: Blinkit-style tabs under search; each tab is its own home page
must('const curTheme=()=>S.megaLive?', 'const curTheme=()=>(S.htab&&S.scr==="home"&&TH[S.htab])?S.htab:S.megaLive?')
must("""<i class="sMic" data-voicego="1" aria-label="Search by voice">${ic('mic')}</i></button></div>""",
     """<i class="sMic" data-voicego="1" aria-label="Search by voice">${ic('mic')}</i></button>${window.htabs?window.htabs():''}</div>""")
must("${megaLive()?megaBand('big'):''}", "${megaLive()||d==='mega'?megaBand('big'):''}")
must('\nconst fzFx=k=>', """
const htabsL=()=>{const now=simNow(),t=new Date(now.getFullYear(),now.getMonth(),now.getDate());const base=S.megaLive?'mega':S.theme==='auto'?autoTheme(now):S.theme;const L=[['default','All']];
 if(TH[base]&&base!=='default'&&base!=='mega'&&!TH[base].season)L.push([base,TH[base].n]);
 const se=seasonOf(t);if(se&&TH[se]&&se!==base)L.push([se,TH[se].n]);else if(TH[base]&&TH[base].season)L.push([base,TH[base].n]);
 if(!SCHED.length)buildSched();const nx=SCHED.filter(x=>x.s>t&&x.k!==base&&TH[x.k]).sort((a,b)=>a.s-b.s)[0];if(nx)L.push([nx.k,TH[nx.k].n]);
 L.push(['mega','Mega deals']);return {L,base}};
window.htabs=()=>{const o=htabsL(),cur=S.htab||o.base;return '<div class="htabs" role="tablist">'+o.L.map(([k,n])=>'<button role="tab" aria-selected="'+(k===cur)+'" class="ht'+(k===cur?' on':'')+'" data-htab="'+k+'"><span class="htI">'+(k==='default'?ic('grid'):k==='mega'?ic('bolt'):motif(k,24))+'</span><span class="htN">'+n+'</span></button>').join('')+'</div>'};
window.__htab=k=>{if(!TH[k])return;S.htab=k;render(true);const b=document.querySelector('.screen .body');if(b){b.classList.remove('htIn');void b.offsetWidth;b.classList.add('htIn')}const a=document.querySelector('.ht.on');if(a&&a.scrollIntoView)a.scrollIntoView({inline:'center',block:'nearest'})};
const fzFx=k=>""")

# live store data 14 Dec: categories, tabs and price stores read the store's public collections
must("const img=k=>__R('img/'+k+'.jpg');", "const img=(k,w)=>{const a=String(k).split('~'),x=P[a[0]];if(x&&x.u){const u=a[1]?(x.ims[+a[1]]||x.u):x.u;return u+(u.indexOf('?')<0?'?':'&')+'width='+(w||500)}return __R('img/'+k+'.jpg')};")
must("${c.items.filter(k=>P[k]).slice(0,8).map(k=>card(k,{tag:1})).join('')}", "${live(LCOL[c.id],c.items,24,c.id).filter(k=>P[k]&&!P[k].oos).slice(0,10).map(k=>card(k,{tag:1})).join('')}")
must("""<div class="list">${c.items.map(k=>`<button class="li" data-p="${k}">""", """<div class="list">${live(LCOL[c.id],c.items,120,c.id).filter(k=>P[k]).map(k=>`<button class="li" data-p="${k}">""")
must("t.dataset.tier){S.tier=Number(t.dataset.tier);render();return}", "t.dataset.tier){S.pv=TIERS[Number(t.dataset.tier)][0];S.pty='';S.pn=24;go('pstore');return}")
must("${S.rv.slice(0,8).map(", "${S.rv.filter(k=>P[k]).slice(0,8).map(", 2)
must("""<div class="tierRow">${TIERS[S.tier][1].map(k=>card(k,{tag:1})).join('')}</div>""", "")
must("""<small>Under</small><b>₹${v}</b><img src="${img(ks[0])}" alt="">""", """<small>Under</small><b>₹${v}</b><img src="${img(tierImg(v,ks[0]))}" alt=""><i class="tGo">Shop ${ic('chev')}</i>""")
must("\n\nconst SCR={co,po", r"""
/* ---- live store data ---- */
const STORE=window.STORE||{collections:{categories:{},priceStores:[],tabs:{default:{rows:[]}}}};const SC=STORE.collections;const LCOL=SC.categories||{};
const LIVE={},LIVEP={};let LNEED=new Set(),liveT=0;
const liveReg=(p,cid)=>{if(/^(services?|gift ?cards?)$/i.test((p.product_type||'').trim())||/packing box|product packing/i.test(p.title||''))return null;const all=p.variants||[],vs=all.filter(v=>v.available!==false),v=vs[0]||all[0];if(!v||!p.images||!p.images.length)return null;const k='s'+p.id;
 if(!P[k]){const pr=Math.round(+v.price),m=Math.round(+(v.compare_at_price||0));
  P[k]={n:String(p.title||'').replace(/^\d{3,5}[a-z]?\s+/i,'').replace(/\s+/g,' ').trim(),p:pr,m:m>pr?m:pr,c:cid||'home',t:'',ty:(p.product_type||'').trim(),u:p.images[0].src,ims:p.images.slice(0,8).map(i=>i.src),h:p.handle,vid:v.id,live:1,oos:!vs.length};
  window.__VID=window.__VID||{};window.__VID[k]={v:v.id,h:p.handle,i:p.images[0].src};
  GAL[k]=P[k].ims.map((_,i)=>i?k+'~'+i:k);
  try{const d=new DOMParser().parseFromString(p.body_html||'','text/html').body;const li=[...d.querySelectorAll('li')].map(e=>e.textContent.replace(/\s+/g,' ').trim()).filter(t=>t.length>3&&t.length<90).slice(0,4);const tx=d.textContent.replace(/\s+/g,' ').trim();
   DX[k]={hl:li.length?li:tx.split(/(?<=[.!])\s+/).filter(x=>x.length>12&&x.length<90).slice(0,4),ov:tx.length>460?tx.slice(0,460).replace(/\s\S*$/,'')+'...':tx,spec:[]}}catch(e){}}
 else if(cid&&P[k].live&&P[k].c==='home')P[k].c=cid;
 return k};
const liveGet=(h,n,cid)=>{const key=h+':'+n;if(LIVEP[key])return LIVEP[key];const pg=Math.ceil(n/250),lim=Math.min(n,250);
 return LIVEP[key]=Promise.all(Array.from({length:pg},(_,i)=>fetch('/collections/'+h+'/products.json?limit='+lim+'&page='+(i+1),{credentials:'omit'}).then(r=>r.ok?r.json():{products:[]}).then(d=>d.products||[]).catch(()=>[]))).then(a=>{const ks=[].concat(...a).map(p=>liveReg(p,cid)).filter(Boolean);LIVE[key]=ks;
  if(LNEED.has(key)){clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol','mega'].includes(S.scr))render(false)},80)}return ks})};
const liveBest=(h,n)=>{let b=null;Object.keys(LIVE).forEach(x=>{const [hh,nn]=x.split(':');if(hh===h&&+nn>=n&&LIVE[x].length&&(!b||+nn<+b.split(':')[1]))b=x});return b};
const live=(h,fb,n,cid)=>{if(!h)return fb||[];n=n||24;const key=h+':'+n,b=liveBest(h,n);if(b)return LIVE[b];LNEED.add(key);liveGet(h,n,cid);return fb||[]};
const liveWait=(h,n)=>!liveBest(h,n||24)&&LIVEP[h+':'+(n||24)]&&!LIVE[h+':'+(n||24)];
const skel=n=>`<div class="row">${Array.from({length:n||4},()=>'<div class="pc skel"><i></i><b></b><b></b></div>').join('')}</div>`;
window.__live={LIVE,live,liveGet};
/* price stores */
const PST=(SC.priceStores||[]).map(x=>[x.under,x.collection,x.bg,x.ink,x.accent]);
const tierImg=(v,fb)=>{const t=PST.find(x=>x[0]===v);const ks=t?live(t[1],[],250).filter(k=>P[k].p<=v&&!P[k].oos):[];return ks[0]||fb};
const pst=v=>{const t=PST.find(x=>x[0]===v)||PST[1];const loc=Object.keys(P).filter(k=>!P[k].live&&P[k].p<=v);const ks=live(t[1],[],250).filter(k=>P[k]&&P[k].p<=v&&!P[k].oos);return {t,ks:ks.length?ks:loc,wait:!ks.length&&liveWait(t[1],250)}};
function pstore(){const v=S.pv||199,{t,ks,wait}=pst(v),[,,bg,ink,acc]=t;S.pn=S.pn||24;
 const byOff=ks.filter(hasM).slice().sort((a,b)=>off(b)-off(a)).slice(0,10);
 const best=live(SC.bestsellers||'best-seller',[],250).filter(k=>P[k].p<=v&&!P[k].oos).slice(0,10);
 const ty={};ks.forEach(k=>{const y=P[k].ty;if(y)(ty[y]=ty[y]||[]).push(k)});const TY=Object.keys(ty).filter(y=>ty[y].length>=2).sort((a,b)=>ty[b].length-ty[a].length).slice(0,8);
 const shown=(S.pty&&ty[S.pty]?ty[S.pty]:ks);
 const mx=byOff.length?off(byOff[0]):0;
 return status(1)+`<div class="body pst" style="--pb:${bg};--pi:${ink};--pa:${acc}">
 <div class="pstHead"><div class="pstBar"><button class="fab" data-go="back" aria-label="Back">${ic('back')}</button><b>₹${v} Store</b><span data-go="search">${ic('search')}</span><span data-go="cart">${ic('bag')}</span></div>
 <div class="pstHero"><div class="pstT"><small>Everything under</small><b class="pstV">₹${v}</b><span>${wait?'Loading the store...':ks.length+' products'+(mx?' · up to '+mx+'% off':'')}</span></div>
 <div class="pstPh">${ks.slice(0,3).map((k,i)=>`<img class="p${i}" src="${img(k,360)}" alt="">`).join('')}</div></div>
 <div class="pstChips">${PST.map(([x])=>`<button data-pv="${x}" class="${x===v?'on':''}">Under ₹${x}</button>`).join('')}</div></div>
 ${TY.length?`<div class="sec"><div class="secH"><h4>Shop by type</h4>${S.pty?'<button data-pty="">Show all</button>':''}</div><div class="pstTy">${TY.map(y=>`<button data-pty="${y.replace(/"/g,'&quot;')}" class="${S.pty===y?'on':''}"><img src="${img(ty[y][0],240)}" alt=""><span>${y}</span></button>`).join('')}</div></div>`:''}
 ${!S.pty&&byOff.length?`<div class="sec"><div class="secH"><h4>${ic('bolt')}Biggest discounts</h4></div><div class="row">${byOff.map(k=>card(k,{tag:1})).join('')}</div></div>`:''}
 ${!S.pty?`<div class="sec"><div class="pstOff"><b>Buy 2, get 15% off</b><span>Buy 4 and pay for 3. Mix any products under ₹${v}.</span></div></div>`:''}
 ${!S.pty&&best.length?`<div class="sec"><div class="secH"><h4>Bestsellers under ₹${v}</h4></div><div class="row">${best.map(k=>card(k,{tag:1})).join('')}</div></div>`:''}
 <div class="sec"><div class="secH"><h4>${S.pty||'All under ₹'+v}</h4><span class="pstN">${shown.length} items</span></div>${wait?skel(4):`<div class="grid">${shown.slice(0,S.pn).map(k=>card(k,{tag:1})).join('')}</div>${shown.length>S.pn?'<button class="pstMore" data-pmore>Show more</button>':''}`}</div>
 </div>`+tabs('home')}
function lcol(){const c=S.lc||{h:SC.bestsellers||'best-seller',n:'Bestsellers'};const ks=live(c.h,[],250).filter(k=>P[k]);const w=liveWait(c.h,250);
 return status()+`<div class="bar"><span class="ib" data-go="back">${ic('back')}</span><h2>${c.n}</h2><span class="ib" data-go="search">${ic('search')}</span><span class="ib" data-go="cart">${ic('bag')}</span></div>
 <div class="body"><div class="sec">${w?skel(4):ks.length?`<div class="grid">${ks.filter(k=>!P[k].oos).concat(ks.filter(k=>P[k].oos)).slice(0,S.pn||40).map(k=>card(k,{tag:1})).join('')}</div>${ks.length>(S.pn||40)?'<button class="pstMore" data-pmore>Show more</button>':''}`:'<p class="lEmpty">These products will show here when the app is online.</p>'}</div></div>`+tabs('home')}
/* each home tab gets its own tiles and rows */
const TABX={};Object.keys(SC.tabs||{}).forEach(k=>{const t=SC.tabs[k];TABX[k]={tiles:t.tiles,secs:t.rows||[]}});if(!TABX.default)TABX.default={secs:[[ 'Bestsellers',SC.bestsellers||'best-seller']]};
const tabKey=d=>d?d:(S.htab&&S.htab!=='default'?S.htab:'default');
const tabKs=(h,n,srt)=>{let ks;if(h[0]==='#'){const v=+h.slice(1);ks=pst(v).ks}else ks=live(h,[],n||24).filter(k=>P[k]&&!P[k].oos);if(srt)ks=ks.filter(hasM).slice().sort((a,b)=>off(b)-off(a));return ks};
const tabTiles=k=>{const X=TABX[k];if(!X||!X.tiles)return '';const used=new Set();return `<div class="tTiles">${X.tiles.map(([n,h])=>{const ks=tabKs(h,24).filter(x=>!used.has(x));if(ks[0])used.add(ks[0]);const a=h[0]==='#'?`data-pv="${h.slice(1)}"`:`data-lcol="${h}" data-ln="${n}"`;return `<button ${a}><span class="tI">${ks[0]?`<img src="${img(ks[0],240)}" alt="">`:`<i class="tSk"></i>`}</span><b>${n}</b></button>`}).join('')}</div>`};
const tabSecs=k=>{const X=TABX[k]||TABX.default;return X.secs.map(([n,h,srt])=>{const ks=tabKs(h,24,srt).slice(0,12);const w=h[0]!=='#'&&liveWait(h,24);const a=h[0]==='#'?`data-pv="${h.slice(1)}"`:`data-lcol="${h}" data-ln="${n}"`;
 return (ks.length||w)?`<div class="sec tSec"><div class="secH"><h4>${n}</h4><button ${a}>See all</button></div>${w&&!ks.length?skel(4):`<div class="row">${ks.map(x=>card(x,{tag:1})).join('')}</div>`}</div>`:''}).join('')};
{const _c=HS.cats,_h=HS.hero;const gen=['catA','catB','catC','split','newin','wide','best'];
 HS.cats=d=>{const k=tabKey(d);return k!=='default'&&TABX[k]&&TABX[k].tiles?tabTiles(k):_c(d)};
 HS.hero=d=>_h(d)+tabSecs(tabKey(d));
 gen.forEach(g=>{if(HS[g]){const f=HS[g];HS[g]=d=>tabKey(d)==='default'?f(d):''}})}
document.addEventListener('click',e=>{const t=e.target.closest('[data-pv],[data-lcol],[data-pty],[data-pmore]');if(!t||!document.getElementById('app').contains(t))return;e.preventDefault();e.stopPropagation();const d=t.dataset;
 if(d.pv){const same=S.scr==='pstore';S.pv=+d.pv;S.pty='';S.pn=24;same?render(true):go('pstore');return}
 if(d.lcol){S.lc={h:d.lcol,n:d.ln||''};S.pn=40;go('lcol');return}
 if(d.pty!==undefined){S.pty=d.pty;S.pn=24;render(false);return}
 if(d.pmore!==undefined){S.pn=(S.pn||24)+24;render(false);return}},true);
setTimeout(()=>{[SC.bestsellers,SC.deals].filter(Boolean).forEach(h=>liveGet(h,24));if(PST[0])liveGet(PST[0][1],250)},400);

const SCR={co,pstore,lcol,po""")

# 3. static image paths are inlined
def repl(m):
    rel = m.group(0)
    if rel not in imgmap:
        raise SystemExit('missing image ' + rel)
    return imgmap[rel]
s = re.sub(r'img/[A-Za-z0-9_\-/]+\.(?:jpg|png|svg)', repl, s)

# 4. font inlined, no network needed
fonts = ''
for sub in ['latin', 'latin-ext']:
    b64 = base64.b64encode(open(f'{FONTS}/{sub}.woff2', 'rb').read()).decode()
    rng = open(f'{FONTS}/{sub}.range').read()
    fonts += ("@font-face{font-family:'Plus Jakarta Sans';font-style:normal;font-weight:200 800;font-display:block;"
              f"src:url(data:font/woff2;base64,{b64}) format('woff2');unicode-range:{rng}}}")
s = re.sub(r'<link rel="preconnect" href="https://fonts.googleapis.com">\s*', '', s)
s = re.sub(r'<link href="https://fonts.googleapis.com/css2[^>]*>', '<style>' + fonts + '</style>', s)

# 5. viewport and app-only styles
must('<meta name="viewport" content="width=device-width,initial-scale=1">',
     '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">')
must('<title>MaxSmile app screen designs</title>', '<title>MaxSmile</title>')
s = re.sub(r'<meta name="claude:search"[^>]*>\s*', '', s)
APPCSS = """<style id="appShell">
html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#f6f1ec;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
body>.wrap{display:block!important;max-width:none!important;padding:0!important;margin:0!important;gap:0!important}
.wrap>.info{display:none!important}
.stageBox{position:static!important;display:block!important}
.phone{width:var(--lw,390px)!important;border-radius:0!important;padding:0!important;box-shadow:none!important;transform:none!important;margin:0!important;background:transparent!important}
.screen{width:var(--lw,390px)!important;height:100%!important;border-radius:0!important}
.status{height:var(--sat,47px)!important;padding:0!important;min-height:0!important}
.status>*{display:none!important}
.tabs{padding-bottom:var(--sab,22px)!important}
.rl{overflow:hidden}
.rlFrame{position:absolute;left:50%;top:50%;width:calc(100% + 2px);height:calc(100% + 150px);transform:translate(-50%,-50%);border:0;z-index:1;background:#000;pointer-events:none;opacity:0;transition:opacity .35s}
.rlFrame.on{opacity:1}
.rlFrame.rlVid{width:100%;height:100%;object-fit:cover}
.rl.mp4 .rlYt{display:none}
.rl.playing .rlPlay{display:none}
.rlSnd{position:absolute;right:12px;top:calc(var(--sat,47px) + 58px);z-index:4;height:32px;padding:0 12px;border-radius:16px;border:0;background:rgba(0,0,0,.55);color:#fff;font:600 12px/32px 'Plus Jakarta Sans',sans-serif;display:none}
.rl.playing .rlSnd{display:block}
.rlTop,.rlRail,.rlCap,.rlCard{z-index:3}
*{-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}
/* polish pass 14 Dec */
.festStrip{display:none!important}
.appStrip{margin:10px 12px 0;border-radius:12px;padding:8px 12px!important;font-size:12px!important}
.loc{background:transparent!important;color:var(--ink)!important;padding:10px 16px 2px!important;margin-top:0!important}
.loc b{color:var(--brandD,var(--ink))}
.pc .tag{display:none!important}
.pc img,.vCard img,.gal img,.rlCard img{background:#ece6df}
.pc,.vCard,button,.fab,[data-p],[data-go],[data-cat]{transition:transform .12s ease,opacity .12s ease}
.pc:active,.vCard:active,[data-p]:active,[data-cat]:active{transform:scale(.97);opacity:.92}
button:active,.fab:active,[data-go]:active{transform:scale(.96);opacity:.85}
.rl::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.55) 0,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 50%,rgba(0,0,0,.6) 100%)}
.rlTop b{text-shadow:0 1px 4px rgba(0,0,0,.7)}
.rlCap{z-index:3;text-shadow:0 1px 4px rgba(0,0,0,.85)!important}
.rlCard{box-shadow:0 8px 24px rgba(0,0,0,.25)}
.deal .timer{display:none!important}
.pc .fbdg{display:none!important}
.deal{background:var(--card,#fff)!important;color:var(--ink)!important;border-top:1px solid var(--line,#eadfd6);border-bottom:1px solid var(--line,#eadfd6)}
.deal h4,.deal .festWhy,.deal .secH button{color:var(--ink)!important}
.offers>div{background:var(--card,#fff)!important;color:var(--ink)!important;border:1px solid var(--line,#eadfd6);box-shadow:none!important}
.offers>div small{color:var(--mute)!important;opacity:1!important}
.offers .ofIc{background:var(--soft)!important;color:var(--brand)!important}

/* festive home: one themed scene from the status bar to the banners */
.fz{position:relative;overflow:hidden;background:linear-gradient(180deg,var(--brand) 0%,var(--brand) 55%,var(--brandD) 100%);border-radius:0 0 28px 28px;padding-bottom:14px;margin-bottom:6px;color:#fff;isolation:isolate}
.fz::before{content:"";position:absolute;inset:0;z-index:-1;opacity:.13;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg fill='%23fff'%3E%3Cpath d='M20 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/%3E%3Ccircle cx='86' cy='22' r='2'/%3E%3Ccircle cx='60' cy='70' r='1.6'/%3E%3Cpath d='M96 78l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z'/%3E%3Ccircle cx='24' cy='96' r='2.4'/%3E%3C/g%3E%3C/svg%3E")}
.fz .hHead,.fz .garland,.fz .cats,.fz .banners,.fz .loc,.fz .dots{background:transparent!important}
.fz .hHead{color:#fff;padding-bottom:6px}
.fz .search{background:#fff!important;color:#6f6873!important;box-shadow:0 6px 16px rgba(0,0,0,.18)}
.fz .search .ic,.fz .search svg{color:var(--brand)!important}
.fz .garland{height:20px;margin-top:2px}
.fz .appStrip{background:rgba(255,255,255,.14)!important;color:#fff!important;border:1px solid rgba(255,255,255,.22);margin:6px 16px 0!important}
.fz .appStrip b{color:#ffe08a!important}
.fz .loc{color:#fff!important}.fz .loc b{color:#fff!important}
.fz .cats{padding-top:12px!important}
.fz .cats button{color:#fff;width:70px;font-size:11px}
.fz .cats img{background:#fff;border:0!important;border-radius:20px;box-shadow:0 6px 14px rgba(0,0,0,.22);width:62px;height:62px}
.fz .banners{padding:12px 16px 2px!important}
.fz .bn{width:calc(100vw - 32px)!important;box-shadow:0 0 0 1px rgba(255,255,255,.28),0 14px 28px rgba(0,0,0,.28)}
.fz .bn:nth-child(1){background:linear-gradient(135deg,#fffaf3,var(--soft))!important;color:var(--brandD)!important}
.fz .bn:nth-child(1) .cta{background:var(--brand)!important;color:#fff!important}
.fz .bn:nth-child(1) .bnLogo{filter:brightness(0) saturate(100%);opacity:.55}
.fz .dots i{background:rgba(255,255,255,.4)}.fz .dots i.on{background:#fff}
.fzFx{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.fz>*:not(.fzFx){position:relative;z-index:1}
.fzFx i{position:absolute;top:-10px;width:var(--sz,4px);height:var(--sz,4px);border-radius:50%;background:#fff;opacity:.75;animation:fzSnow linear infinite}
.fzFx.spark i{top:auto;bottom:-10px;background:#ffe08a;opacity:.6;animation-name:fzRise}
@keyframes fzSnow{from{transform:translate3d(0,-10px,0)}to{transform:translate3d(18px,560px,0)}}
@keyframes fzRise{from{transform:translate3d(0,0,0);opacity:0}20%{opacity:.7}to{transform:translate3d(-14px,-560px,0);opacity:0}}
@media (prefers-reduced-motion:reduce){.fzFx{display:none}}
.fest .body{background:var(--bg)}
.fest .sec .secH h4::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 3px var(--soft);margin:0 9px 2px 2px;vertical-align:middle}
.fest .deal{background:var(--soft)!important;border:0!important}
.fest .deal h4{color:var(--brandD)!important}
.fest .pc{box-shadow:0 1px 0 rgba(0,0,0,.04),0 0 0 1px var(--line,#eadfd6)}
/* video sound button: animated speaker, gone after one tap */
.rlCap,.rlYt{display:none!important}
.rlSnd{width:46px!important;height:46px!important;padding:0!important;border-radius:50%!important;background:rgba(0,0,0,.34)!important;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);place-items:center;transition:opacity .45s ease,transform .45s ease}
.rl.playing .rlSnd{display:grid!important}
.rlSnd svg{width:22px;height:22px;color:#fff}
.rlSnd .eq{position:absolute;right:7px;bottom:10px;display:flex;gap:2px;align-items:flex-end;height:12px}
.rlSnd .eq i{width:2.5px;height:100%;background:#fff;border-radius:2px;animation:eq .9s ease-in-out infinite;transform-origin:bottom}
.rlSnd .eq i:nth-child(2){animation-delay:-.3s}.rlSnd .eq i:nth-child(3){animation-delay:-.6s}
@keyframes eq{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
.rlSnd.muted::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid rgba(255,255,255,.6);animation:ring 1.6s ease-out infinite}
@keyframes ring{from{transform:scale(.85);opacity:1}to{transform:scale(1.25);opacity:0}}
.rlSnd.gone{opacity:0!important;transform:scale(.6);pointer-events:none}
/* theme switcher, only in the Expo Go preview */
.pvBtn{position:fixed;left:12px;bottom:calc(var(--sab,22px) + 78px);z-index:9999;background:#18141d;color:#fff;border:0;border-radius:999px;padding:8px 14px;font:700 12.5px/1 'Plus Jakarta Sans',sans-serif;box-shadow:0 6px 16px rgba(0,0,0,.25)}
.pvSheet{position:fixed;left:0;right:0;bottom:0;z-index:10000;background:#fff;border-radius:20px 20px 0 0;padding:16px 14px calc(var(--sab,22px) + 14px);box-shadow:0 -10px 30px rgba(0,0,0,.25);max-height:70%;overflow:auto}
.pvSheet h5{margin:0 0 10px;font:800 15px/1.2 'Plus Jakarta Sans',sans-serif;color:#18141d}
.pvSheet .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pvSheet button{border:1px solid #e7dfe2;background:#faf7f5;border-radius:12px;padding:11px 10px;text-align:left;font:600 13px/1.2 'Plus Jakarta Sans',sans-serif;color:#18141d;display:flex;gap:8px;align-items:center}
.pvSheet button i{width:14px;height:14px;border-radius:50%;flex:none}

/* festive block, after Blinkit's Christmas store: deep themed card, big title, tile grid */
.fest .themeCats{margin:14px 12px 6px;border-radius:24px;padding:22px 0 14px;background:radial-gradient(120% 70% at 50% 0%,var(--brand) 0%,var(--brandD) 70%);color:#fff;position:relative;overflow:hidden;box-shadow:0 12px 28px rgba(0,0,0,.18)}
.fest .themeCats::before{content:"";position:absolute;inset:8px;border-radius:18px;border:1.5px solid rgba(255,224,138,.55);pointer-events:none}
.tzHead{display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 20px 14px}
.tzK{font:700 11px/1.2 'Plus Jakarta Sans',sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#ffe08a}
.tzT{font:italic 800 38px/1.05 Georgia,'Times New Roman',serif;color:#ffe08a;text-shadow:0 2px 0 rgba(0,0,0,.25);margin:4px 0 2px}
.tzS{font:500 12.5px/1.3 'Plus Jakarta Sans',sans-serif;color:rgba(255,255,255,.85)}
.fest .tcTiles{display:grid!important;grid-template-columns:repeat(3,1fr);gap:9px;padding:0 16px 14px!important;overflow:visible}
.fest .tcTiles button{flex:none;flex-direction:column-reverse;justify-content:flex-end;background:rgba(255,255,255,.1);border:1.5px solid rgba(255,224,138,.5);color:#fff;border-radius:16px;padding:10px 6px 0;font-size:12px;min-height:128px;overflow:hidden}
.fest .tcTiles button.on{background:rgba(255,255,255,.22);border-color:#ffe08a}
.fest .tcTiles img{width:100%;height:76px;border-radius:12px 12px 0 0;object-fit:cover;margin-top:auto}
.fest .tcSec{background:#fff;margin:0 10px;border-radius:18px;padding:14px 0 4px}
.fest .tcSec h5{color:#18141d}
/* floating tab bar, like Blinkit's */
.tabs{margin:0 12px 14px;border:0!important;border-radius:30px;background:rgba(255,255,255,.92)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:0 8px 24px rgba(0,0,0,.14),0 0 0 1px rgba(0,0,0,.04);padding:6px 4px!important}
.tabs button.on{color:var(--brand)}
.tabs button.on svg{background:var(--soft);border-radius:12px;padding:3px 10px;box-sizing:content-box}

/* product page, premium pass */
.pdp{background:var(--bg)}
.pdp .gal{background:#f3efec}
.pdp .galTrack img,.pdp .galTrack .vSlide{aspect-ratio:1/1.08!important}
.pdp .galDots i{width:6px;height:6px}.pdp .galDots i.on{width:18px;border-radius:4px;background:var(--brand)}
.pdp .thumbs{background:#fff;padding:10px 16px 6px}
.pdp .thumbs button{border-radius:12px;overflow:hidden}
.pdp .pdHead{border-radius:0 0 24px 24px;padding:6px 16px 18px;box-shadow:0 8px 20px rgba(24,20,29,.05)}
.pdp .pdHead h1{font-size:20px;line-height:1.3;font-weight:700;letter-spacing:-.01em;margin:6px 0 8px}
.pdp .priceBox{background:transparent!important;padding:10px 0 4px!important;border-radius:0;display:flex;flex-direction:column;gap:2px}
.pdp .offPill{position:static!important;align-self:flex-start;background:#e6f5ec!important;color:#0b7a43!important;font-size:12.5px!important;padding:4px 9px!important;border-radius:8px;order:-1}
.pdp .priceBox .big b{font-size:32px;font-weight:800;letter-spacing:-.02em}
.pdp .priceBox .big s{font-size:14px;color:#8a828d;margin-left:8px}
.pdp .saveLine{color:#0b7a43;font-weight:600}
.pdp .qbH{margin-top:16px}.pdp .qbH b{font-size:16px}
.pdp .qb{grid-template-columns:repeat(3,1fr)!important;gap:8px!important;margin-top:12px}
.pdp .qb button{grid-template-columns:1fr!important;justify-items:center;text-align:center;padding:18px 6px 12px!important;gap:6px!important;border-radius:16px!important;align-content:start;border-width:1.5px}
.pdp .qb .rad{display:none}
.pdp .qb .qlT{flex-direction:column;gap:0;align-items:center}
.pdp .qb .qlT b{font-size:15px}
.pdp .qb .pop{position:absolute!important;top:-10px;left:50%;transform:translateX(-50%);white-space:nowrap;background:var(--brand);color:#fff;box-shadow:0 4px 10px rgba(0,0,0,.15)}
.pdp .qb em{font-size:11.5px;font-style:normal}
.pdp .qb button{overflow:visible!important}.pdp .qb .pop{font-size:9.5px!important;padding:3px 8px!important ;width:max-content!important;white-space:nowrap!important;z-index:2}
.pdp .qb .qlT{position:static!important}.pdp .qb button{position:relative}
.cpn .cpnI .ic{stroke:currentColor!important}
.cpn-ink .cpnI{background:rgba(255,224,138,.16)!important}
.pdp .qb .qp{text-align:center!important;min-width:0;display:flex;flex-direction:column;align-items:center}
.pdp .qb .qp b{font-size:16px}
.pdp .qb button.on{border-color:var(--brand)!important;background:var(--soft)!important;box-shadow:inset 0 0 0 1px var(--brand)}
.pdp .qb button.on::after{content:"";position:absolute;top:8px;right:8px;width:16px;height:16px;border-radius:50%;background:var(--brand) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12l5 5 9-10'/%3E%3C/svg%3E") center/10px no-repeat}
.pdp .ptsL{margin-top:12px}
.ofx{margin-top:16px}
.ofxH{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.ofxH b{font-size:16px;color:#18141d}.ofxH button,.ofHome .secH button{color:var(--brand);font-weight:700;font-size:13px}
.ofxRow{display:flex;gap:10px;overflow-x:auto;margin:0 -16px;padding:2px 16px 6px;scrollbar-width:none;scroll-snap-type:x mandatory}
.ofxRow::-webkit-scrollbar{display:none}
.cpn{flex:0 0 168px;scroll-snap-align:start;display:flex;gap:12px;align-items:center;text-align:left;padding:12px;border-radius:16px;background:#fff;border:1px solid #ece4e6;position:relative;min-height:68px}
.cpn::after{content:"";position:absolute;left:61px;top:12px;bottom:12px;border-left:1.5px dashed rgba(24,20,29,.14)}
.cpnI{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--soft);color:var(--brand);flex:none}
.cpnI .ic{width:20px;height:20px}.cpnI img{max-width:30px;max-height:18px;object-fit:contain}
.cpnT{min-width:0;padding-left:4px}.cpnT b{display:block;font-size:17px;font-weight:800;color:#18141d;letter-spacing:-.01em;line-height:1.15}
.cpnT small{display:block;font-size:11.5px;color:#6f6873;line-height:1.25;margin-top:2px}
.cpn-ink{background:linear-gradient(135deg,#1d1722,#3b2e40);border:0}.cpn-ink::after{border-color:rgba(255,255,255,.22)}
.cpn-ink .cpnT b{color:#ffe08a}.cpn-ink .cpnT small{color:#e9e3ea}.cpn-ink .cpnI{background:rgba(255,255,255,.12);color:#ffe08a}
.cpn-brand{background:linear-gradient(135deg,var(--soft),#fff);border-color:transparent;box-shadow:inset 0 0 0 1px rgba(0,0,0,.04)}.cpn-brand .cpnT b{color:var(--brand)}
.cpn-pay .cpnI{background:#f6f3f4}
.cpn-code{border-style:dashed}
.ofHome{padding-top:6px}.ofHome .ofx{margin-top:0}.ofHome .ofxRow{padding:2px 16px 6px!important;scroll-padding-inline:16px!important;scroll-snap-type:none!important}
.ofx,.ofxRow{min-width:0!important;max-width:100%}
.pdp .ofxRow{margin:0!important;padding:2px 0 6px!important;overflow-x:auto}
.cpn-ink .cpnI,.cpn-ink .cpnI .ic{color:#ffe08a!important;stroke:#ffe08a!important}
.htabs{display:flex;gap:2px;overflow-x:auto;margin:12px -16px -12px;padding:0 10px;scrollbar-width:none;color:#18141d}
.htabs::-webkit-scrollbar{display:none}
.hHead .htabs{color:inherit}
.ht{flex:none;display:flex;flex-direction:column;align-items:center;gap:3px;padding:2px 11px 9px;font-size:12px;font-weight:600;color:inherit;opacity:.8;position:relative;background:none;border:0;font-family:inherit;white-space:nowrap;transition:opacity .2s}
.htI{width:28px;height:28px;display:grid;place-items:center;transition:transform .25s}
.htI .ic{width:21px;height:21px;stroke:currentColor}
.htI svg.mo{width:26px;height:26px}
.ht.on{opacity:1;font-weight:800}
.ht.on .htI{transform:translateY(-1px) scale(1.08)}
.ht.on::after{content:"";position:absolute;left:12px;right:12px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:currentColor;animation:htU .35s cubic-bezier(.2,.8,.2,1)}
@keyframes htU{from{transform:scaleX(0)}}
.fz .hHead{background:transparent!important}
.skel{width:140px;flex:none;background:#fff;border-radius:16px;padding:0 0 10px;overflow:hidden}
.skel i{display:block;aspect-ratio:1;background:linear-gradient(90deg,#efeaee 0,#f8f5f7 40%,#efeaee 80%);background-size:300% 100%;animation:skS 1.2s linear infinite}
.skel b{display:block;height:10px;margin:9px 10px 0;border-radius:6px;background:#efeaee}.skel b+b{width:50%}
@keyframes skS{from{background-position:100% 0}to{background-position:-200% 0}}
.tiers button{position:relative}.tiers .tGo{position:absolute;left:50%;bottom:4px;transform:translateX(-50%);font-style:normal;font-size:9.5px;font-weight:800;background:#18141d;color:#fff;border-radius:99px;padding:2px 7px 2px 8px;display:flex;align-items:center;gap:1px;white-space:nowrap}
.tiers .tGo .ic{width:10px;height:10px;stroke-width:3}
.tTiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 8px;padding:14px 16px 4px}
.tTiles button{display:flex;flex-direction:column;align-items:center;gap:6px;background:none;border:0;color:inherit;font:inherit}
.tTiles .tI{width:100%;aspect-ratio:1;border-radius:20px;overflow:hidden;background:var(--soft,#f4eef1);box-shadow:0 4px 14px rgba(0,0,0,.08);display:block}
.tTiles .tI img{width:100%;height:100%;object-fit:cover;display:block}
.tTiles .tSk{display:block;width:100%;height:100%;background:linear-gradient(90deg,rgba(255,255,255,.25) 0,rgba(255,255,255,.55) 40%,rgba(255,255,255,.25) 80%);background-size:300% 100%;animation:skS 1.2s linear infinite}
.tTiles b{font-size:11.5px;font-weight:700;line-height:1.2;text-align:center}
.tSec .secH button{white-space:nowrap}
.fz .tSec .secH button,.fest .tSec .secH button{background:#fff;color:var(--brand)!important;border-radius:99px;padding:5px 11px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.12)}
.pst{background:#f7f5f6}
.pstHead{background:linear-gradient(180deg,var(--pa) 0,var(--pa) 34%,var(--pb) 100%);padding:0 0 14px;color:#fff;position:relative;overflow:hidden}
.pstHead::before{content:"";position:absolute;inset:0;background:radial-gradient(120px 120px at 85% 18%,rgba(255,255,255,.28),transparent 70%),radial-gradient(90px 90px at 10% 70%,rgba(255,255,255,.18),transparent 70%);animation:pstG 6s ease-in-out infinite alternate;pointer-events:none}
@keyframes pstG{to{transform:translateX(-18px)}}
.pstBar{display:flex;align-items:center;gap:14px;padding:8px 14px 4px;position:relative}
.pstBar b{flex:1;font-size:18px;font-weight:800}.pstBar .fab{background:rgba(255,255,255,.2);color:#fff;width:36px;height:36px;border-radius:12px;display:grid;place-items:center}
.pstBar .ic{stroke:#fff}
.pstHero{display:flex;align-items:center;gap:8px;padding:6px 16px 4px;position:relative;min-height:150px}
.pstT{flex:1;display:flex;flex-direction:column;color:var(--pi);text-shadow:none}
.pstT small{font-size:13px;font-weight:700;color:#fff;opacity:.95}
.pstV{font-size:64px;line-height:.95;font-weight:900;letter-spacing:-2px;color:#fff;text-shadow:0 4px 16px rgba(0,0,0,.18);animation:pstP 2.4s ease-in-out infinite}
@keyframes pstP{50%{transform:scale(1.04)}}
.pstT span{margin-top:8px;align-self:flex-start;background:#fff;color:var(--pi);font-weight:800;font-size:12px;border-radius:99px;padding:5px 11px;box-shadow:0 3px 10px rgba(0,0,0,.08)}
.pstPh{position:relative;width:150px;height:140px;flex:none}
.pstPh img{position:absolute;width:86px;height:86px;object-fit:cover;border-radius:18px;border:3px solid #fff;box-shadow:0 8px 20px rgba(0,0,0,.18);background:#fff}
.pstPh .p0{right:6px;top:0;transform:rotate(7deg);animation:bnBob 3.2s ease-in-out infinite}
.pstPh .p1{left:0;top:30px;transform:rotate(-8deg);animation:bnBob 3.6s ease-in-out .4s infinite}
.pstPh .p2{right:30px;bottom:0;width:74px;height:74px;transform:rotate(3deg);animation:bnBob 3s ease-in-out .8s infinite}
.pstChips{display:flex;gap:8px;overflow-x:auto;padding:10px 16px 0;scrollbar-width:none;position:relative}
.pstChips button{flex:none;border-radius:99px;padding:8px 14px;font-size:12.5px;font-weight:800;background:rgba(255,255,255,.7);color:var(--pi);border:0}
.pstChips button.on{background:var(--pi);color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.18)}
.pstTy{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 8px}
.pstTy button{display:flex;flex-direction:column;align-items:center;gap:6px;background:none;border:0;font:inherit;color:var(--ink)}
.pstTy img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:18px;background:var(--pb);box-shadow:0 3px 10px rgba(0,0,0,.07)}
.pstTy span{font-size:11px;font-weight:700;text-align:center;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pstTy button.on img{outline:3px solid var(--pa);outline-offset:2px}
.pstOff{border-radius:18px;padding:14px 16px;background:linear-gradient(120deg,var(--pi),var(--pa));color:#fff;display:flex;flex-direction:column;gap:3px;box-shadow:0 8px 20px rgba(0,0,0,.12)}
.pstOff b{font-size:17px;font-weight:900}.pstOff span{font-size:12.5px;opacity:.95}
.pstN{font-size:12px;font-weight:700;color:var(--mute,#6b6470)}
.pstMore{display:block;margin:14px auto 4px;border-radius:99px;padding:11px 22px;font-weight:800;background:#fff;color:var(--ink);box-shadow:0 2px 10px rgba(0,0,0,.08);border:0}
.lEmpty{padding:30px 10px;text-align:center;color:#6b6470}
@media (prefers-reduced-motion:reduce){.pstV,.pstPh img,.pstHead::before,.skel i{animation:none!important}}

.htIn>*{animation:htIn .5s cubic-bezier(.2,.8,.2,1) both}
.htIn>*:nth-child(2){animation-delay:.04s}.htIn>*:nth-child(3){animation-delay:.08s}.htIn>*:nth-child(4){animation-delay:.12s}.htIn>*:nth-child(5){animation-delay:.16s}.htIn>*:nth-child(n+6){animation-delay:.2s}
@keyframes htIn{from{opacity:0;transform:translateY(14px)}}
.fz .hHead .htabs{animation:none}
.bn{position:relative;overflow:hidden}
.bn .ph{animation:bnBob 5s ease-in-out infinite;box-shadow:0 10px 24px rgba(0,0,0,.22)}
.bn .ph:nth-of-type(2){animation-delay:-2.4s}
.bn .ph:nth-of-type(3){animation-delay:-1.2s}
@keyframes bnBob{0%,100%{translate:0 0}50%{translate:0 -7px}}
.bn::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.42) 50%,transparent 62%);transform:translateX(-110%);animation:bnSheen 6s ease-in-out infinite;pointer-events:none}
@keyframes bnSheen{0%,55%{transform:translateX(-110%)}100%{transform:translateX(110%)}}
.bn .cta{animation:bnCta 2.6s ease-in-out infinite}
@keyframes bnCta{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
.bnMo svg{animation:bnSpin 14s linear infinite}
@keyframes bnSpin{to{transform:rotate(360deg)}}
.fz::after{content:"";position:absolute;width:260px;height:260px;left:-80px;top:-90px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.22),transparent 65%);animation:fzGlow 9s ease-in-out infinite alternate;pointer-events:none;z-index:0}
@keyframes fzGlow{to{transform:translate(220px,120px)}}
.fest .tcTiles img,.fest .themeCats img{transition:transform .3s}
.fest .themeCats .tzT{background:linear-gradient(90deg,#f6c445,#fff3c4,#f6c445);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:tzShine 4s linear infinite}
@keyframes tzShine{to{background-position:-200% 0}}
.mega.big{animation:megaP 2.8s ease-in-out infinite}
@keyframes megaP{0%,100%{box-shadow:0 6px 18px rgba(0,0,0,.15)}50%{box-shadow:0 10px 28px rgba(255,214,77,.55)}}
@media (prefers-reduced-motion:reduce){.bn .ph,.bn::after,.bn .cta,.bnMo svg,.fz::after,.tzT,.mega.big,.htIn>*{animation:none!important}}

.offers{display:none!important}
.ofSheetBg{position:fixed;inset:0;z-index:10000;background:rgba(15,10,18,.45);animation:fadeIn .2s ease}
.ofSheet{position:fixed;left:0;right:0;bottom:0;z-index:10001;background:#fff;border-radius:22px 22px 0 0;padding:10px 16px calc(var(--sab,22px) + 16px);max-height:78%;overflow:auto;animation:sheetUp .28s cubic-bezier(.2,.8,.2,1)}
.ofSheet .grab{width:40px;height:5px;border-radius:3px;background:#e2dadd;margin:0 auto 12px}
.ofSheet h5{margin:0 0 4px;font:800 18px/1.2 'Plus Jakarta Sans',sans-serif;color:#18141d}
.ofSheet .sub{font-size:12.5px;color:#6f6873;margin:0 0 12px}
.ofSheet .oi{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid #f1eaec}
.ofSheet .oi b{display:block;font-size:15px;color:#18141d}.ofSheet .oi span{display:block;font-size:12.5px;color:#6f6873;line-height:1.35;margin-top:2px}
@keyframes sheetUp{from{transform:translateY(100%)}to{transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
.pdp .perks{margin:10px 12px 0;border-radius:20px;box-shadow:0 0 0 1px #efe8e9}
.pdp .perks .ic{color:var(--brand)}
.pdp .box{margin:10px 12px 0;border-radius:20px;box-shadow:0 0 0 1px #efe8e9;padding:16px}
.pdp .box h5{font-size:16px;font-weight:800;color:#18141d}
.pdp .pdrop{margin:10px 12px 14px;border-radius:18px}
.buyBar{background:rgba(255,255,255,.95)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-top:0!important;box-shadow:0 -8px 24px rgba(24,20,29,.08);padding:10px 14px 24px!important}
.buyBar .btn{height:52px;border-radius:14px;font-size:16px;font-weight:800}
.buyBar .btn.p{box-shadow:0 8px 18px rgba(0,0,0,.18)}
</style>"""
must('</head>', APPCSS + '\n</head>')

# 6. scale the 390px design to the screen, real safe areas
must("function fit(){const ph=document.getElementById('phone');const box=ph.parentElement;const w=Math.min(box.clientWidth||410,innerWidth-24);const sc=Math.min(1,w/410,(innerHeight-32)/864>0.55?(innerHeight-32)/864:1);ph.style.transform=`scale(${sc})`;ph.style.marginBottom=`${(sc-1)*864}px`;ph.style.marginLeft=ph.style.marginRight=`${(sc-1)*205}px`}",
     "function fit(){const ph=document.getElementById('phone');const W=innerWidth||390;const z=window.__ZOOMF||0.9;ph.style.zoom=z;ph.style.height=((innerHeight||844)/z)+'px';const st=document.documentElement.style;st.setProperty('--lw',(W/z)+'px');const ins=window.__INSETS||{top:47,bottom:22};st.setProperty('--sat',(ins.top/z)+'px');st.setProperty('--sab',Math.max(8,ins.bottom/z)+'px')}")

# 7. inline video play
must('<button class="rlPlay" data-toastmsg="In the app this plays the YouTube Short right here">',
     '<button class="rlPlay" data-play="${v.id}" data-psrc="${v.src||\'yt\'}">')

BRIDGE = r"""<script>
window.__R=function(p){return (window.__IMG&&window.__IMG[p])||p};
window.__post=function(m){try{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(m));else if(window.parent&&window.parent!==window)window.parent.postMessage(JSON.stringify(m),'*')}catch(e){}};
window.addEventListener('error',function(e){__post({t:'error',m:String(e.message),l:e.lineno})});
(function(){
 var muted=true;
 function ytUrl(id){return 'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist='+id+'&rel=0&iv_load_policy=3&disablekb=1&fs=0&cc_load_policy=0&enablejsapi=1&vq=hd1080&origin=https://maxsmile.in'}
 function cmd(f,func){try{f.contentWindow.postMessage(JSON.stringify({event:'command',func:func,args:[]}),'*')}catch(e){}}
 function stopSec(sec){var f=sec.querySelector('.rlFrame');if(f)f.remove();sec.classList.remove('playing')}
 function stopAll(){document.querySelectorAll('.rl.playing,.rl .rlFrame').forEach(function(x){var s=x.closest('.rl');if(s)stopSec(s)})}
 function playSec(sec){if(!sec||sec.classList.contains('playing'))return;document.querySelectorAll('.rl.playing').forEach(function(o){if(o!==sec)stopSec(o)});
  var pb=sec.querySelector('[data-play]');if(!pb)return;var id=pb.getAttribute('data-play'),src=pb.getAttribute('data-psrc');
  var f;if(src==='mp4'){f=document.createElement('video');f.className='rlFrame rlVid';f.muted=muted;f.loop=true;f.autoplay=true;f.playsInline=true;f.setAttribute('playsinline','');f.setAttribute('webkit-playsinline','');f.setAttribute('muted','');f.preload='auto';var bgp=sec.querySelector('.rlBg');if(bgp)f.poster=bgp.src;f.src=id;
   f.addEventListener('playing',function(){f.classList.add('on')});f.addEventListener('error',function(){__post({t:'error',m:'video '+(f.error&&f.error.code)})});setTimeout(function(){var pr=f.play();if(pr&&pr.catch)pr.catch(function(){})},60)}
  else{f=document.createElement('iframe');f.className='rlFrame';f.src=src==='ig'?'https://www.instagram.com/reel/'+id+'/embed/':ytUrl(id);
  f.setAttribute('allow','autoplay; encrypted-media; picture-in-picture');f.setAttribute('playsinline','');f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');f.setAttribute('title','Product video');
  f.onload=function(){setTimeout(function(){f.classList.add('on');cmd(f,'playVideo');if(!muted)cmd(f,'unMute')},400)};}
  var bgI=sec.querySelector('.rlBg');if(bgI)bgI.after(f);else sec.insertBefore(f,sec.firstChild);sec.classList.add('playing');
  if(!sec.querySelector('.rlSnd')){var b=document.createElement('button');b.className='rlSnd';sec.appendChild(b)}
  setSnd(sec);__post({t:'video',id:id})}
 var SPK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/></svg><span class="eq"><i></i><i></i><i></i></span>';
 function setSnd(sec){var b=sec.querySelector('.rlSnd');if(!b)return;if(!b.__i){b.innerHTML=SPK;b.setAttribute('aria-label','Sound');b.__i=1}
  if(muted){b.classList.add('muted');b.classList.remove('gone');clearTimeout(b.__t)}else{b.classList.remove('muted');clearTimeout(b.__t);b.__t=setTimeout(function(){b.classList.add('gone')},900)}}
 window.__stopVideo=stopAll;
 var io=null;
 function watchReel(){var r=document.getElementById('reel');if(!r||r.__w)return;r.__w=1;
  io=new IntersectionObserver(function(es){es.forEach(function(en){if(en.isIntersecting&&en.intersectionRatio>0.6)playSec(en.target);else if(en.intersectionRatio<0.4)stopSec(en.target)})},{root:r,threshold:[0,0.4,0.6,1]});
  r.querySelectorAll('.rl').forEach(function(x){io.observe(x)})}
 new MutationObserver(function(){if(!document.getElementById('reel')&&io){io.disconnect();io=null}watchReel()}).observe(document.documentElement,{childList:true,subtree:true});
 document.addEventListener('click',function(e){
  var pb=e.target.closest&&(e.target.closest('[data-play]')||e.target.closest('.rlSnd'));
  var bg=!pb&&e.target.closest&&e.target.closest('.rl')&&!e.target.closest('button,a,[data-p],.rlCard,.rlRail,.rlTop');
  if(pb||bg){e.preventDefault();e.stopImmediatePropagation();var sec=(pb||e.target).closest('.rl');
   if(!sec.classList.contains('playing')){playSec(sec);return}
   muted=!muted;var f=sec.querySelector('.rlFrame');if(f){if(f.tagName==='VIDEO'){f.muted=muted;if(f.paused)f.play()}else cmd(f,muted?'mute':'unMute')}setSnd(sec);return}
  var wa=e.target.closest&&e.target.closest('[data-wa]');
  if(wa){e.preventDefault();e.stopImmediatePropagation();var k=wa.getAttribute('data-wa'),p=(window.P||{})[k];
   __post({t:'share',text:(p?p.n+' at MaxSmile: ':'MaxSmile: ')+'https://maxsmile.in/search?q='+encodeURIComponent(p?p.n:'')});return}
 },true);
})();
(function(){
 /* Live catalogue: the store's public product list, same origin as the app page (maxsmile.in). Adds every product the bundle doesn't have, so search and product pages cover the whole store. */
 function norm(t){return String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
 function load(){if(typeof P==='undefined'||location.protocol!=='https:')return;var have={};Object.keys(P).forEach(function(k){have[norm(P[k].n)]=1});
  window.__IMG=window.__IMG||{};var added=0,page=1;
  function next(){fetch('/products.json?limit=250&page='+page,{credentials:'omit'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){var ps=(j&&j.products)||[];
    ps.forEach(function(x){if(!x||!x.title||have[norm(x.title)])return;var v=(x.variants||[])[0]||{};var pr=Math.round(+v.price||0);if(!pr)return;
     var k='s'+x.id;var im=(x.images||[])[0];if(!im)return;have[norm(x.title)]=1;
     P[k]={n:x.title,p:pr,m:Math.max(pr,Math.round(+v.compare_at_price||pr)),c:'',t:'',h:x.handle,vid:v.id,oos:!(x.variants||[]).some(function(z){return z.available})};
     var u=im.src;window.__IMG['img/'+k+'.jpg']=u+(u.indexOf('?')<0?'?':'&')+'width=600';added++});
    window.__LIVE={count:Object.keys(P).length,added:added,pages:page};__post({t:'catalog',count:Object.keys(P).length,added:added});
    if(ps.length===250&&page<20){page++;setTimeout(next,150)}else if(typeof S!=='undefined'&&S.scr==='search'){var l=document.getElementById('sRes');if(l&&typeof sResults==='function')l.innerHTML=sResults()}
   }).catch(function(){window.__LIVE={count:Object.keys(P).length,added:added,pages:page,error:1};__post({t:'catalog',error:1,added:added})})}
  next()}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(load,800)});else setTimeout(load,800);
})();
(function(){
 /* Real checkout: hand the cart to the store's own checkout (the same one the website uses), opened by the app in a secure sheet. */
 function lines(only){var c=(typeof S!=='undefined'&&S.cart)||{},out=[],ks=only?[only]:Object.keys(c);
  ks.forEach(function(k){var q=only?Math.max(c[k]||0,(S&&S.qb)||1):c[k];var p=(window.P||{})[k]||{};var m=(window.__VID||{})[k]||{};var v=m.v||p.vid;if(q>0&&v)out.push({id:+v,quantity:Math.min(q,10),h:m.h||p.h||''})});return out}
 document.addEventListener('click',function(e){if(!window.ReactNativeWebView)return;
  var f=e.target.closest&&(e.target.closest('[data-fast]')||e.target.closest('[data-buy]')||e.target.closest('[data-place]'));if(!f)return;
  e.preventDefault();e.stopImmediatePropagation();var only=f.getAttribute('data-buy');if(only){S.cart[only]=Math.max(S.cart[only]||0,S.qb||1);if(typeof render==='function')render()}
  var ls=lines(only);if(!ls.length){if(typeof toast==='function')toast('Your cart is empty');return}
  __post({t:'checkout',lines:ls.map(function(x){return {id:x.id,quantity:x.quantity}}),handle:ls[0].h})},true);

 function sharp(){try{var w=document.querySelector('.pdTop [data-w]');if(!w)return;var k=w.getAttribute('data-w');var m=(window.__VID||{})[k];if(!m||!m.i)return;var g=document.querySelector('#gal > img');if(!g||g.dataset.hd)return;g.dataset.hd=1;var u=m.i+(m.i.indexOf('?')<0?'?':'&')+'width=1200';var t=new Image();t.onload=function(){g.src=u};t.src=u}catch(e){}}
 document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('app');if(a)new MutationObserver(function(){requestAnimationFrame(sharp)}).observe(a,{childList:true,subtree:true})});

 function pv(){if(!window.__PREVIEW||document.querySelector('.pvBtn')||typeof TH==='undefined')return;var b=document.createElement('button');b.className='pvBtn';b.textContent='Theme';document.body.appendChild(b);
  b.addEventListener('click',function(e){e.stopPropagation();var o=document.querySelector('.pvSheet');if(o){o.remove();return}var sh=document.createElement('div');sh.className='pvSheet';
   var ks=Object.keys(TH);var h='<h5>Preview a theme</h5><div class="g"><button data-fest="auto"><i style="background:conic-gradient(#c8102e,#f6c445,#12408c,#c8102e)"></i>Auto (by date)</button>';
   ks.forEach(function(k){var c=TH[k].pal?TH[k].pal[0]:'#ca0914';h+='<button data-fest="'+k+'"><i style="background:'+c+'"></i>'+(k==='default'?'Everyday':TH[k].n)+'</button>'});
   sh.innerHTML=h+'</div>';document.body.appendChild(sh);sh.addEventListener('click',function(){setTimeout(function(){sh.remove()},50)})})}
 document.addEventListener('DOMContentLoaded',function(){setTimeout(pv,800)});setTimeout(pv,2500);

 /* see-all-offers sheet */
 document.addEventListener('click',function(e){var f=e.target.closest&&e.target.closest('[data-fest]');if(f&&window.S)S.htab=null;var b=e.target.closest&&e.target.closest('[data-htab]');if(!b||!window.__htab)return;e.preventDefault();e.stopPropagation();window.__htab(b.getAttribute('data-htab'))},true);
 new MutationObserver(function(){requestAnimationFrame(function(){document.querySelectorAll('.ofxRow').forEach(function(r){if(!r.__z){r.__z=1;r.scrollLeft=0}})})}).observe(document.documentElement,{childList:true,subtree:true});
 document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ofall]');if(!b||typeof OFR!=='function')return;e.preventDefault();e.stopPropagation();
  var bg=document.createElement('div');bg.className='ofSheetBg';var sh=document.createElement('div');sh.className='ofSheet';
  sh.innerHTML='<div class="grab"></div><h5>All offers</h5><p class="sub">The secure checkout shows your final price before you pay.</p>'+OFR().map(function(o){return '<div class="oi"><span class="cpnI">'+cpnIc(o)+'</span><div><b>'+o.a+' · '+o.t+'</b><span>'+o.d+'</span></div></div>'}).join('');
  function close(){bg.remove();sh.remove()}bg.addEventListener('click',close);sh.querySelector('.grab').addEventListener('click',close);
  document.body.appendChild(bg);document.body.appendChild(sh)},true);
 window.__orderDone=function(){if(typeof S!=='undefined'){S.cart={};if(typeof go==='function')go('home',false)}if(typeof toast==='function')toast('Thank you. Your order is placed and the confirmation is on its way by SMS and email')};
})();
(function(){var last='';function bar(){var st=document.querySelector('#app .status');var c=st?getComputedStyle(st).backgroundColor:'rgb(255,255,255)';var m=c.match(/\d+(\.\d+)?/g)||[255,255,255];var L=(0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255;var v=L<0.6?'light':'dark';if(v+c!==last){last=v+c;__post({t:'bar',style:v,color:c})}}
 document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('app');if(a){new MutationObserver(function(){requestAnimationFrame(bar)}).observe(a,{childList:true});bar()}});})();
window.__back=function(){
 if(typeof S!=='undefined'&&S.scr==='home'&&!(window.hist&&hist.length))return false;
 var b=document.querySelector('[data-go="back"]');if(b){b.click();return true}
 if(typeof go==='function'){go('home',false);return true}return false};
</script>"""
must('<script>\n{', BRIDGE + '\n<script>\n{')

must("render(true);fit();\n}", "window.S=S;window.TH=TH;window.render=render;\nrender(true);fit();\n}")
# expose P and hist for the bridge (block-scoped consts)
must('const P={', 'const P=window.P={')
must("let hist=[];", "var hist=[];")
# hide the image map in its own script so the design code stays untouched
_m = re.search(r'const VID=\[[^\n]*\n', s)
assert _m, 'VID line not found'
s = s[:_m.end()] + _sv + '\n' + s[_m.end():]
VIDS = json.load(open(os.path.join(HERE, 'variant-ids.json')))
s = s.replace(BRIDGE, '<script>window.STORE=' + STORE_JS + ';</script>\n' + BRIDGE, 1)
s = s.replace(BRIDGE, '<script>window.__VID=' + json.dumps(VIDS, sort_keys=True) + ';</script>\n' + BRIDGE, 1)
s = s.replace(BRIDGE, '<script>window.__IMG=' + json.dumps(imgmap, sort_keys=True) + ';</script>\n' + BRIDGE, 1)

open(f'{OUT}/app.html', 'w', encoding='utf-8').write(s)
# Make the whole page plain ASCII (keeps the app bundle small): escape
# non-ASCII characters the way each part of the page understands them.
def js_esc(t):
    out = []
    for ch in t:
        o = ord(ch)
        if o < 128: out.append(ch)
        elif o < 0x10000: out.append('\\u%04x' % o)
        else:
            o -= 0x10000; out.append('\\u%04x\\u%04x' % (0xD800 + (o >> 10), 0xDC00 + (o & 0x3FF)))
    return ''.join(out)
def css_esc(t):
    return ''.join(ch if ord(ch) < 128 else '\\%06x' % ord(ch) for ch in t)
def html_esc(t):
    return ''.join(ch if ord(ch) < 128 else '&#x%x;' % ord(ch) for ch in t)
parts = re.split(r'(<script[^>]*>.*?</script>|<style[^>]*>.*?</style>)', s, flags=re.S)
s = ''.join(js_esc(x) if x.startswith('<script') else css_esc(x) if x.startswith('<style') else html_esc(x) for x in parts)
assert all(ord(c) < 128 for c in s)
open(f'{OUT}/app.html', 'w', encoding='utf-8').write(s)
# Split so the large image part stays plain ASCII (smaller app bundle).
IMGJSON = json.dumps(imgmap, sort_keys=True)
pre, post = s.split(IMGJSON)
def chunks(t, n=200000):
    return ' +\n  '.join(json.dumps(t[i:i+n], ensure_ascii=True) for i in range(0, len(t), n)) or '""'
assert all(ord(c) < 128 for c in IMGJSON)
open(os.path.join(ROOT, 'src', 'web', 'appHtml.ts'), 'w', encoding='utf-8').write(
    '// Built from the approved screen designs by build_wv.py. Do not edit by hand.\n'
    '// Images are kept in their own plain-text part so the bundle stays small.\n'
    'const IMAGES = ' + chunks(IMGJSON) + ';\n'
    'const BEFORE = ' + chunks(pre) + ';\n'
    'const AFTER = ' + chunks(post) + ';\n'
    'const APP_HTML: string = BEFORE + IMAGES + AFTER;\nexport default APP_HTML;\n')
print('in', n0, 'out', len(s), 'images', len(imgmap))
