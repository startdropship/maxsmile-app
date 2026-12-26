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
_SC_WEB = json.loads(json.dumps(STORE_CFG)); (_SC_WEB.get('checkout') or {}).pop('provider', None)  # internal only, never in the page
STORE_JS = json.dumps(_SC_WEB, ensure_ascii=False).replace('</', '<\\/')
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
    raw = open(f, 'rb').read()
    if len(raw) > 30000 and not p.startswith(('pay/', 'logo')):
        import io
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        if im.width > 480: im = im.resize((480, round(im.height * 480 / im.width)), Image.LANCZOS)
        b = io.BytesIO(); im.save(b, 'WEBP', quality=74, method=6); raw = min(raw, b.getvalue(), key=len)
    return 'data:image/webp;base64,' + base64.b64encode(raw).decode()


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
for _k, _v in ({} if os.environ.get('LOCALIMG') else _PV).items():
    _u = _v.get('i') or ''
    if _u.startswith('https://cdn.shopify.com/') and ('img/' + _k + '.jpg') in imgmap:
        imgmap['img/' + _k + '.jpg'] = _u + ('&' if '?' in _u else '?') + 'width=600'
        _cdn += 1
print('product photos from the store image server:', _cdn)
# extra photos of those products come from the same image server (fetched read-only from the store)
_SEC = json.load(open(os.path.join(HERE, 'sec-images.json')))
for _k, _v in ({} if os.environ.get('LOCALIMG') else _PV).items():
    _l = _SEC.get(_v.get('h'), [])
    for _n in range(2, 8):
        _key = 'img/%s%d.jpg' % (_k, _n)
        if _key in imgmap and imgmap[_key].startswith('data:') and len(_l) >= _n:
            _u = _l[_n - 1]
            imgmap[_key] = _u + ('&' if '?' in _u else '?') + 'width=600'
            _cdn += 1
print('with extra photos:', _cdn)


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
     '<div class="addr">${ic(\'pin\')}<div><b>Delivering to ${S.pin}</b><br><span style="color:var(--mute)">Enter your full address at secure checkout</span></div><button data-go="back">Change</button></div>')
s = s.replace('Sent by SMS to +91 98\\u2022\\u2022\\u2022\\u2022 4210', 'Sent by SMS to your number').replace('Sent by SMS to +91 98•••• 4210', 'Sent by SMS to your number')
s = s.replace('Priya Sharma, B-24, Hauz Khas, New Delhi ${S.pin}', 'Added on the secure checkout, PIN ${S.pin}').replace('+91 98•••• 4210 <small>Verified by OTP</small>', 'Verified by OTP on the secure checkout').replace('+91 98\\u2022\\u2022\\u2022\\u2022 4210 <small>Verified by OTP</small>', 'Verified by OTP on the secure checkout')
s = s.replace('<b>Priya Sharma</b> · +91 98•••• 4210<br>', '<b>Your saved address</b><br>').replace('<b>Priya Sharma</b><br>', '<b>Your saved address</b><br>')

# festive pass 14 Dec: Christmas is red; the theme fills the whole top of home
must('christmas:{n:"Christmas",mo:"tree",pal:["#0f5132","#0a3a24","#f7f3ec","#fde9e7","#1f8a4c","#134a30","#fde9c8","#a3121c","#0a2e1d"]',
     'christmas:{n:"Christmas",mo:"tree",pal:["#c8102e","#8f0b20","#fff8f3","#fde8e4","#f6c445","#8f0b20","#fff2d6","#b50f28","#6e0818"]')
must('\n\nconst ADMNAV=', "\nconst fzFx=k=>{const sn=['tree','snow','burst'].includes(TH[k].mo);return '<div class=\"fzFx '+(sn?'snow':'spark')+'\" aria-hidden=\"true\">'+Array.from({length:18},(_,i)=>'<i style=\"left:'+((i*29+7)%100)+'%;animation-delay:-'+(i*0.83).toFixed(1)+'s;animation-duration:'+(7+i%6)+'s;--sz:'+(3+i%4)+'px\"></i>').join('')+'</div>'};\n\nconst ADMNAV=")
must('return status(d)+`<div class="body">\n <div class="hHead">', 'return status(d)+`<div class="body">${d?\'<div class="fz\'+(TH[d]&&TH[d].v2?\' v2" style="--ff:\'+TH[d].v2.ff+\'\':\'\')+\'">\'+fzFx(d):\'\'}\n <div class="hHead">')
must('  ${HL().map(id=>HS[id]?HS[id](d):"").join("")}',
     '  ${(()=>{const L=HL(),top=[];if(d){for(const x of L){if(x===\'cats\'||x===\'hero\')top.push(x);else break}}return (d?top.map(id=>HS[id](d)).join(\'\')+(window.fzScene?fzScene(d):\'\')+\'</div>\'+(typeof tabSecs===\'function\'?tabSecs(tabKey(d)):\'\'):\'\')+L.filter(x=>!top.includes(x)).map(id=>HS[id]?HS[id](d):"").join("")})()}')

# Blinkit-style festive block: ornate themed card with a big title and a tile grid
must("""return `<div class="sec themeCats"><div class="secH"><h4>${motif(d,22)}${t.season?'Shop the '+t.n.toLowerCase()+' season':'Shop for '+t.n}</h4></div>""",
     """return `<div class="sec themeCats${t.v2?' v2" style="--ff:'+t.v2.ff:''}"><div class="tzHead"><i class="tzHang l">${motif(d,30)}</i><i class="tzHang r">${motif(d,30)}</i><span class="tzK">${t.season?'Made for the season':'It is the season for'}</span><b class="tzT">${t.n}</b><span class="tzS">${t.so||''}</span></div>""")

must("const APPOFF=0,APPFIRST=50,FREESHIP=300,SHIPFEE=50;", "let APPOFF=0,APPFIRST=50,FREESHIP=300,SHIPFEE=50;window.__firstOn=()=>{const c=window.__SET;if(!c)return false;return c.ctl&&c.ctl.fo!==null?c.ctl.fo:!!c.first};document.documentElement.classList.add('noFirst');")
# App control (dashboard, 26 Dec): payment offers, offer cards and coupons can be replaced too
must("const PAYOFF=[", "let PAYOFF=[")
must("const OFFERS=[", "let OFFERS=[")
must("const COUPONS=[", "let COUPONS=[")
must("first=n?APPFIRST:0", "first=n&&window.__firstOn()?APPFIRST:0", 2)
# image sizes matched to where they show (16-17 Dec): a card no longer pulls a 900px photo,
# the product page's main photo gets a full-width sharp one
must('<button class="pc" data-p="${k}"><img src="${img(k)}"', '<button class="pc" data-p="${k}"><img src="${img(k,360)}"')
# The ADD button sits inside a box around the product photo, so it always stays on its own
# photo. It used to be placed by a width unit (cqw) that some Android WebViews do not know,
# which could put it over the card below and make a tap on that card add this one.
must('<button class="pc" data-p="${k}"><img src="${img(k,360)}" alt="" loading="lazy">', '<button class="pc" data-p="${k}"><span class="pcIm"><img src="${img(k,360)}" alt="" loading="lazy">${P[k].oos?\'\':pcBtn(k)}</span>')
must('${G.map(g=>`<img src="${img(g)}" alt="">`).join(\'\')}</div>', '${G.map(g=>`<img src="${img(g,720)}" alt="">`).join(\'\')}</div>')
must('class="${j?\'\':\'on\'}"><img src="${img(g)}" alt=""></button>', 'class="${j?\'\':\'on\'}"><img src="${img(g,160)}" alt=""></button>')
must('<div class="ci"><img src="${img(k)}"', '<div class="ci"><img src="${img(k,240)}"')
must('<div class="up"><img src="${img(k)}"', '<div class="up"><img src="${img(k,300)}"', 3)
must('<button data-p="${k}"><img src="${img(k)}" alt=""><b>${r(P[k].p)}</b></button>', '<button data-p="${k}"><img src="${img(k,240)}" alt=""><b>${r(P[k].p)}</b></button>', 2)
must('<button data-p="${j}"><img src="${img(j)}" alt=""><b>', '<button data-p="${j}"><img src="${img(j,240)}" alt=""><b>')
must('<div><img src="${img(j)}" alt=""><span>${r(P[j].p)}</span></div', '<div><img src="${img(j,300)}" alt=""><span>${r(P[j].p)}</span></div')

# the main banner keeps the hand-picked lead photo for each store while it is in stock
must("for(const k in TC)syncTC(k);", "for(const k in TH)if(TH[k].gk&&!TH[k].gk0)TH[k].gk0=TH[k].gk.slice();for(const k in TC)syncTC(k);")
must("ph:[[t.gk[0],206,64,96,96,7]]", "ph:[[(t.gk0||[]).find(k=>P[k]&&!P[k].oos)||t.gk[0],206,64,96,96,7]]")

# 17 Dec: per-product YouTube videos (custom.product_videos, shuffled each open) and A+ images (custom.aplus_images), both hidden when empty
must('<div class="box"><h5>Frequently bought together</h5>', '${window.__pdx?__pdx(k):""} <div class="box"><h5>Frequently bought together</h5>')
must('function vOrd(){const ft=curTheme();', 'function vOrd(){const pf=S.scr==="videos"&&S.pvFront&&S.pvFront.filter(v=>VID.includes(v));if(pf&&pf.length){const b=vOrd0();return pf.concat(b.filter(v=>!pf.includes(v)))}return vOrd0()} function vOrd0(){const ft=curTheme();')
must('Watch the video · ${VID[vi].v} views', 'Watch the video${VID[vi].v&&VID[vi].v!=="New"?" · "+VID[vi].v+" views":""}')

# product page pass 14 Dec: offer cards with a see-all sheet, trust row with COD
# (the ADD button now sits in the photo box, see .pcIm)
must("""function prod(){""", """const OFR=()=>[
 {i:'bag',a:'\\u20b9'+APPFIRST+' off',t:'Your first app order',d:'Only in the MaxSmile app. Taken off at checkout.',tone:'ink',app1:1},
 {i:'tag',a:'15% off',t:'When you buy 2',d:'Add any 2 items. The discount is applied automatically.',tone:'brand'},
 {i:'tag',a:'1 free',t:'Buy 3 Get 4',d:'Add 4 items and pay for 3. Applied automatically.',tone:'brand'}
].filter(o=>!o.app1||window.__firstOn()).concat(PAYOFF.map(([a,b])=>({pl:a,a:b,t:a==='Credit card'?'On credit cards':'Pay with '+a,d:'Taken off when you pay on the secure checkout.',tone:'pay'})))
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
const syncTop=()=>{const app=document.querySelector('.app'),st=document.querySelector('.status');if(!app||!st)return;const b=document.querySelector('.screen .body'),f=b&&b.firstElementChild;const on=!!(f&&f.classList.contains('fz'));app.classList.toggle('edge',on);
 if(on){const br=(getComputedStyle(f).getPropertyValue('--brand')||getComputedStyle(app).getPropertyValue('--brand')).trim();st.style.setProperty('--stBg',br||'#c2185b');app.classList.toggle('scrolled',b.scrollTop>60)}};
/* warm up every category and season page in the background so tiles and pictures show at once */
setTimeout(()=>{try{const seen=new Set();['winter','christmas','newyear'].concat(CATK).forEach(k=>{const X=TABX[k];if(!X||!X.tiles)return;X.tiles.forEach(([n,h])=>{if(!h||h[0]==='#')return;liveGet(h,24).then(ks=>(ks||[]).slice(0,3).forEach(j=>{if(seen.has(j)||!P[j])return;seen.add(j);const im=new Image();im.decoding='async';im.src=img(j,360)})).catch(()=>{})})})}catch(e){}},2500);
let syT=0;const syQ=()=>{cancelAnimationFrame(syT);syT=requestAnimationFrame(syncTop)};
new MutationObserver(syQ).observe(document.documentElement,{childList:true,subtree:true});addEventListener('resize',syQ);addEventListener('scroll',syQ,true);
const htabsL=()=>{const now=simNow(),t=new Date(now.getFullYear(),now.getMonth(),now.getDate());const base=S.megaLive?'mega':S.theme==='auto'?autoTheme(now):S.theme;const L=[['default','All']];
 if(TH[base]&&base!=='default'&&base!=='mega'&&!TH[base].season)L.push([base,TH[base].n]);
 const se=seasonOf(t);if(se&&TH[se]&&se!==base)L.push([se,TH[se].n]);else if(TH[base]&&TH[base].season)L.push([base,TH[base].n]);
 if(!SCHED.length)buildSched();const nx=SCHED.filter(x=>x.s>t&&x.k!==base&&TH[x.k]).sort((a,b)=>a.s-b.s)[0];if(nx)L.push([nx.k,TH[nx.k].n]);
 L.push(['mega','Mega deals']);return {L,base}};
window.htabs=()=>{const o=htabsL(),cur=S.htab||o.base;return '<div class="htabs" role="tablist">'+o.L.map(([k,n])=>'<button role="tab" aria-selected="'+(k===cur)+'" class="ht'+(k===cur?' on':'')+'" data-htab="'+k+'"><span class="htI">'+(k==='default'?ic('grid'):k==='mega'?ic('bolt'):motif(k,24))+'</span><span class="htN">'+n+'</span></button>').join('')+'</div>'};
window.__htab=k=>{if(!TH[k])return;S.htab=k;render(true);const b=document.querySelector('.screen .body');if(b){b.classList.remove('htIn');void b.offsetWidth;b.classList.add('htIn')}const a=document.querySelector('.ht.on');if(a&&a.scrollIntoView)a.scrollIntoView({inline:'center',block:'nearest'})};
const fzFx=k=>""")

# live store data 14 Dec: categories, tabs and price stores read the store's public collections
must("const img=k=>__R('img/'+k+'.jpg');", "const img=(k,w)=>{const a=String(k).split('~'),x=P[a[0]];if(x&&x.u){const u=a[1]?(x.ims[+a[1]]||x.u):x.u;return u+(u.indexOf('?')<0?'?':'&')+'width='+__iw(w||500)}return __R('img/'+k+'.jpg')};function __iw(w){const d=Math.max(1,Math.min(3.5,window.devicePixelRatio||2)),need=w*d/2,B=[240,360,480,540,640,720,900,1080,1200];for(const b of B)if(b>=need)return b;return 1200}")
must("${c.items.filter(k=>P[k]).slice(0,8).map(k=>card(k,{tag:1})).join('')}", "${live(LCOL[c.id],c.items,24,c.id).filter(k=>P[k]&&!P[k].oos).slice(0,10).map(k=>card(k,{tag:1})).join('')}")
must("""data-cat="${c.id}">See all ${c.cnt.toLocaleString('en-IN')}</button>""", """data-cat="${c.id}">See all${colN(LCOL[c.id])?' '+nIN(colN(LCOL[c.id])):''}</button>""")
must("t.dataset.cat){S.cat=t.dataset.cat;go('cats');return}", "t.dataset.cat){const ch=LCOL[t.dataset.cat],cc=CATS.find(x=>x.id===t.dataset.cat);if(ch){S.lc={h:ch,n:cc?cc.n:''};S.lty='';S.lmax=0;S.nn={};go('lcol')}else{S.cat=t.dataset.cat;go('cats')}return}")
must("""${ks.length?`<div class="grid">${ks.map(k=>card(k,{tag:1})).join('')}</div>`""", """${ks.length?`<div class="grid" data-gl="s">${shownOf('s',ks,40).map(cardT).join('')}</div>${more('s',ks,40,cardT)}`""")
must("const y=top?0:(app.querySelector('.body')||{}).scrollTop||0;", "const y=top?0:(app.querySelector('.body')||{}).scrollTop||0;const ym=top?0:(app.querySelector('.catMain')||{}).scrollTop||0,yr=top?0:(app.querySelector('.rail')||{}).scrollTop||0;")
must("const b=app.querySelector('.body'); if(b)b.scrollTop=y;", "const b=app.querySelector('.body'); if(b)b.scrollTop=y;{const cm=app.querySelector('.catMain'),rl=app.querySelector('.rail');if(cm)cm.scrollTop=ym;if(rl)rl.scrollTop=yr}")
must("function sResults(){const f=S.flt;", "function sResults(){const f=S.flt;if(window.__catLoad)window.__catLoad();{const sig=S.sq+'|'+JSON.stringify(S.flt)+'|'+S.sort;if(S.ssig!==sig){S.ssig=sig;(S.nn=S.nn||{}).s=40}}")
must("""<p class="sCount">${ks.length} ${ks.length===1?'product':'products'}""", """<p class="sCount">${nIN(ks.length)} ${ks.length===1?'product':'products'}""")
must("""function cats(){
 const c=CATS.find(x=>x.id===S.cat);""", """function cats(){colsLoad();if(S.cat==='_all')return catsAll();
 const c=CATS.find(x=>x.id===S.cat)||CATS[0];const ch=LCOL[c.id];const cg=ch?pgOf(ch):null;if(cg&&!cg.page&&!cg.busy)pgMore(ch,c.id);const cks=cg&&cg.ks.length?cg.ks.filter(k=>P[k]):c.items.filter(k=>P[k]);const cn=ch&&colN(ch);""")
must("""<div class="rail">${CATS.map(""", """<div class="rail"><button data-cat2="_all" class="${S.cat==='_all'?'on':''} rAll"><span class="rAllI">${ic('grid')}</span>All</button>${CATS.map(""")
must("""<p>${c.cnt} products in store</p>""", """<p>${cn?nIN(cn)+' products':cg&&!cg.done?'Loading...':nIN(cks.length)+' products'}</p>${ch?`<button class="catOpen" data-lcol="${ch}" data-ln="${c.n.replace(/"/g,'&quot;')}">Open the ${c.n} store ${ic('chev')}</button>`:''}""")
must("""<div class="chips">${c.sub.map(s=>`<span>${s}</span>`).join('')}</div>""", "")
must("""<div class="list">${c.items.map(k=>`<button class="li" data-p="${k}"><img src="${img(k)}" alt=""><div><div class="nm">${P[k].n}</div><div class="pr"><b>${r(P[k].p)}</b>${mrpH(k)}</div></div></button>`).join('')}</div>""",
     """<div class="list" data-gl="c${c.id}">${shownOf('c'+c.id,cks,30).map(liT).join('')}</div>${more('c'+c.id,cks,30,liT,ch)}""")
must("""function cats(){colsLoad();""", """const liT=k=>`<button class="li" data-p="${k}"><img src="${img(k,240)}" alt="" loading="lazy"><div><div class="nm">${P[k].n}</div><div class="pr"><b>${r(P[k].p)}</b>${mrpH(k)}</div></div></button>`;
const COLSKIP=/^(all|frontpage|ms-under-\\d+|all-products.*|prepaid|cod-disabled|bundle-builder-products|.*-\\d+)$/;
const CIMG={},CIQ=[];let ciN=0;
/* category tiles: a small composed picture from three of the category's real, in-stock products (never the raw collection image) */
const CIPAL=['#fde7ea','#e4f4ec','#fff1d6','#ece6fd','#ddf2f6','#fde9dc','#e9f2dc','#f8e4f2'];
const ciBg=h=>{let n=0;for(const c of h)n=(n*31+c.charCodeAt(0))>>>0;return CIPAL[n%CIPAL.length]};
const ciW=(u,w)=>u+(u.indexOf('?')<0?'?':'&')+'width='+__iw(w);
const ciHtml=a=>a.length?a.map((u,i)=>`<img class="c${i}" src="${ciW(u,i?240:420)}" alt="" decoding="async">`).join(''):'';
const ciFill=(x,a)=>{if(!a||!a.length)return;x.innerHTML=ciHtml(a);x.classList.add('cc','cn'+a.length)};
const ciRun=()=>{while(ciN<4&&CIQ.length){const h=CIQ.shift();if(CIMG[h]!==undefined)continue;CIMG[h]=[];ciN++;fetch('/collections/'+h+'/products.json?limit=8',{credentials:'omit'}).then(r=>r.ok?r.json():{}).then(d=>{const a=[];((d&&d.products)||[]).forEach(p=>{if(a.length>=3||!(p.variants||[]).some(v=>v.available!==false))return;const u=window.__okImg?__okImg(p.images&&p.images[0]&&p.images[0].src):'';if(u)a.push(u)});CIMG[h]=a;document.querySelectorAll('[data-ci="'+h+'"]').forEach(x=>ciFill(x,a))}).catch(()=>{}).finally(()=>{ciN--;ciRun()})}};
const CIIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){CIIO.unobserve(e.target);CIQ.push(e.target.dataset.ci);ciRun()}}),{rootMargin:'400px 0px'});
new MutationObserver(()=>document.querySelectorAll('[data-ci]:not([data-io])').forEach(x=>{x.dataset.io=1;CIIO.observe(x)})).observe(document.getElementById('app'),{childList:true,subtree:true});
function catsAll(){const L=Object.keys(COLS).filter(h=>COLS[h].n>2&&!COLSKIP.test(h)).sort((a,b)=>COLS[b].n-COLS[a].n);const tot=L.length;
 return status()+`<div class="bar"><h2>Categories</h2><span class="ib" data-go="search">${ic('search')}</span><span class="ib" data-go="cart">${ic('bag')}</span></div>
 <div class="body"><div class="catWrap"><div class="rail"><button data-cat2="_all" class="on rAll"><span class="rAllI">${ic('grid')}</span>All</button>${CATS.map(x=>`<button data-cat2="${x.id}"><img src="${img(x.img)}" alt="">${x.n}</button>`).join('')}</div>
 <div class="catMain"><div class="allH"><h3>Every category</h3><p>${tot?tot+' categories from the store':'Loading the store...'}</p></div>
 ${tot?`<div class="allG">${L.map(h=>{const c=COLS[h];return `<button data-lcol="${h}" data-ln="${c.t.replace(/"/g,'&quot;')}">${(()=>{const a=CIMG[h];return a&&a.length?`<span class="allI cc cn${a.length}" style="--cb:${ciBg(h)}">${ciHtml(a)}</span>`:`<span class="allI" data-ci="${h}" style="--cb:${ciBg(h)}"><i class="ciSk"></i></span>`})()}<span class="allT">${c.t}</span><small>${nIN(c.n)}</small></button>`}).join('')}</div>`:skel(2)}
 </div></div></div>`+tabs("cats")}
function cats(){colsLoad();""")
must("""${o.tag&&hasM(k)?`<span class="tag">${off(k)}% off</span>`:''}""", """${o.tag&&hasM(k)?`<span class="tag">${off(k)}% off</span>`:''}${hasM(k)&&off(k)>=5?`<span class="dOff"><b>${off(k)}%</b>OFF</span>`:''}""")
must("function startVoice(){", "if(!(window.SpeechRecognition||window.webkitSpeechRecognition))document.documentElement.classList.add('noVoice');\nfunction startVoice(){")
must("""${S.lang==='hi'?T('Add to cart'):'Add '+(S.qb>1?S.qb+' to cart':'to cart')}""", "${T('Add to cart')}")
must('["Buy 3, get 1 free","Add 4 items, pay for 3",', '["Buy 3 Get 4","Add 4 items, the 4th is free",')
must("t.dataset.tier){S.tier=Number(t.dataset.tier);render();return}", "t.dataset.tier){S.pv=TIERS[Number(t.dataset.tier)][0];S.pty='';S.pn=24;go('pstore');return}")
must("${S.rv.slice(0,8).map(", "${S.rv.filter(k=>P[k]).slice(0,8).map(", 2)
must("""<div class="tierRow">${TIERS[S.tier][1].map(k=>card(k,{tag:1})).join('')}</div>""", "")
must("""<small>Under</small><b>₹${v}</b><img src="${img(ks[0])}" alt="">""", """${tierArt(v,i)}<small>Everything under</small><b>₹${v}</b><img src="${img(tierImg(v,ks[0]))}" alt=""><i class="tGo">Shop ${ic('chev')}</i>""")
must("\n\nconst SCR={co,po", r"""
/* festive scene at the bottom of the header, per theme */
window.fzScene=d=>{const t=TH[d]||{};const k=t.m||d;const W=393;let art='';
 const lights=n=>Array.from({length:n},(_,i)=>{const x=10+i*(W-20)/(n-1),y=10+Math.sin(i*.9)*5;return `<circle class="tw" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${['#ffd54a','#ff6b6b','#7ee081','#6ec6ff'][i%4]}"/>`}).join('');
 const wire=`<path d="M0 8 ${Array.from({length:13},(_,i)=>`Q${(i*32+16)} ${i%2?18:2} ${(i+1)*32} 8`).join(' ')}" stroke="rgba(255,255,255,.5)" stroke-width="1.2" fill="none"/>`;
 const hills=c=>`<path d="M0 64V44C60 30 110 52 170 40S290 28 393 42V64Z" fill="${c}" opacity=".95"/>`;
 const pine=(x,h)=>`<path d="M${x} ${64-h}l${h*.35} ${h*.55}h-${h*.14}l${h*.26} ${h*.45}h-${h*.94}l${h*.26} -${h*.45}h-${h*.14}z" fill="#0f5132"/>`;
 const v2=t.v2&&t.v2.art;
 if(v2==='toran'){const mg=(x,y,r,c)=>`<g transform="translate(${x} ${y})">${Array.from({length:10},(_,i)=>{const a=i*Math.PI/5;return `<circle cx="${(r*.55*Math.cos(a)).toFixed(1)}" cy="${(r*.55*Math.sin(a)).toFixed(1)}" r="${(r*.5).toFixed(1)}" fill="${c}"/>`}).join('')}<circle r="${(r*.42).toFixed(1)}" fill="${c==='#FFB300'?'#FF8A00':'#FFB300'}"/><circle r="${(r*.18).toFixed(1)}" fill="#C2410C"/></g>`;
  const leaf=x=>`<path d="M${x} 9c5 4 6 12 0 17c-6-5-5-13 0-17z" fill="#1E9E4A"/><path d="M${x} 11v13" stroke="#0E6B30" stroke-width="1"/>`;
  let a=`<path d="M0 7 Q98 13 196 7 T393 7" stroke="#0E6B30" stroke-width="2" fill="none"/>`;
  for(let i=0;i<15;i++){const x=6+i*27.5;a+=i%2?leaf(x):''}
  for(let i=0;i<8;i++){const x=20+i*51;a+=`<path d="M${x} 8V40" stroke="#FFD54A" stroke-width="1.2"/>`+mg(x,16,9,i%2?'#FFB300':'#FF8A00')+mg(x,30,7,i%2?'#FF8A00':'#FFB300')+mg(x,41,5,'#FFB300')}
  for(let i=0;i<26;i++)a+=mg(8+i*15.4,60,8,i%2?'#FFB300':'#FF8A00');
  art=a}
 else if(v2==='bloom'){const fl=(x,y,r,c)=>`<g transform="translate(${x} ${y})">${Array.from({length:5},(_,i)=>{const a=i*Math.PI*2/5-Math.PI/2;return `<circle cx="${(r*.62*Math.cos(a)).toFixed(1)}" cy="${(r*.62*Math.sin(a)).toFixed(1)}" r="${(r*.48).toFixed(1)}" fill="${c}"/>`}).join('')}<circle r="${(r*.36).toFixed(1)}" fill="#FFD54A"/></g>`;
  const gift=(x,y)=>`<g transform="translate(${x} ${y})"><path d="M0 -12V0" stroke="#fff" stroke-width="1.2"/><rect x="-7" y="0" width="14" height="12" rx="2" fill="#8A3FFC"/><rect x="-1.5" y="0" width="3" height="12" fill="#fff"/><rect x="-7" y="4" width="14" height="3" fill="#fff"/><path d="M0 0c-4-5-8-2-4 0M0 0c4-5 8-2 4 0" stroke="#fff" stroke-width="1.6" fill="none"/></g>`;
  let a=`<path d="M0 6 Q98 14 196 6 T393 6" stroke="rgba(255,255,255,.75)" stroke-width="1.6" fill="none"/>`;
  const C=['#fff','#FFB3D1','#FF7A6B'];
  for(let i=0;i<13;i++)a+=fl(8+i*31.5,8+Math.sin(i*1.3)*2,8,C[i%3]);
  for(let i=0;i<6;i++)a+=gift(36+i*64,24);
  for(let i=0;i<22;i++)a+=fl(9+i*18.2,59,9,i%2?'#FFB3D1':'#FF7A6B');
  art=a}
 else if(d==='christmas'){art=wire+lights(14)+hills('#fff')+pine(30,30)+pine(58,22)+pine(340,32)+pine(366,20)+`<g transform="translate(190 28)"><path d="M0 0l3 7 7 .6-5.4 4.6 1.7 7L0 15.4-6.3 19.2l1.7-7L-10 7.6l7-.6z" fill="#ffd54a" class="tw"/></g>`}
 else if(d==='newyear'){const fw=(x,y,c)=>`<g class="tw" transform="translate(${x} ${y})" stroke="${c}" stroke-width="2" stroke-linecap="round">${Array.from({length:10},(_,i)=>{const a=i*Math.PI/5;return `<path d="M${(6*Math.cos(a)).toFixed(1)} ${(6*Math.sin(a)).toFixed(1)}L${(15*Math.cos(a)).toFixed(1)} ${(15*Math.sin(a)).toFixed(1)}"/>`}).join('')}</g>`;
  art=fw(60,18,'#ffd54a')+fw(200,12,'#ff8fb1')+fw(330,20,'#7fdcff')+`<path d="M0 64V46h22v-10h16v10h14V30h20v16h18V38h16v8h22V24h14v22h20V40h18v6h24V32h18v14h20V36h22v10h20V28h16v18h22V42h20v22z" fill="rgba(0,0,0,.35)"/>`}
 else if(d==='sankranti'){const kite=(x,y,c,r)=>`<g class="tw" transform="translate(${x} ${y}) rotate(${r})"><path d="M0 -12L9 0 0 12-9 0z" fill="${c}"/><path d="M0 12q4 10 -2 18" stroke="#fff" stroke-width="1" fill="none"/></g>`;
  art=kite(50,20,'#ffd54a',-12)+kite(140,14,'#4fc3f7',8)+kite(260,22,'#ff7043',-6)+kite(350,12,'#81c784',14)+hills('rgba(255,255,255,.95)')}
 else if(d==='republic'||d==='independence'){art=`<rect y="40" width="393" height="8" fill="#ff9933"/><rect y="48" width="393" height="8" fill="#fff"/><rect y="56" width="393" height="8" fill="#138808"/><circle cx="196" cy="52" r="6" fill="none" stroke="#000080" stroke-width="1.4"/>`+lights(10)}
 else if(d==='winter'){art=Array.from({length:18},(_,i)=>`<circle class="tw" cx="${(i*23+9)%393}" cy="${(i*13)%36+4}" r="${1.5+(i%3)}" fill="#fff"/>`).join('')+hills('#fff')+`<path d="M0 64V50C90 40 160 58 250 48S350 44 393 50V64Z" fill="#e8f2fb"/>`+pine(40,24)+pine(350,28)}
 else {art=wire+lights(12)+hills('rgba(255,255,255,.95)')}
 return `<svg class="fzScene" viewBox="0 0 393 64" preserveAspectRatio="none" aria-hidden="true">${art}</svg>`};
/* designed price banners: no product photos */
const tierArt=(v,i)=>{const t=PST.find(x=>x[0]===v)||[v,'','#ffe1dc','#9b1c1c','#e53935'];const r=[-14,10,-8,14,-10][i%5];
 return `<svg class="tArt" viewBox="0 0 120 150" aria-hidden="true"><defs><linearGradient id="tg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t[4]}"/><stop offset="1" stop-color="${t[3]}"/></linearGradient></defs>
 <rect width="120" height="150" rx="16" fill="url(#tg${i})"/><circle cx="104" cy="18" r="34" fill="#fff" opacity=".14"/><circle cx="8" cy="140" r="40" fill="#fff" opacity=".1"/>
 <g transform="translate(86 120) rotate(${r}) scale(.78)"><path d="M-22 -16h30l14 16-14 16h-30a4 4 0 0 1-4-4v-24a4 4 0 0 1 4-4z" fill="#fff" opacity=".95"/><circle cx="8" cy="0" r="3.2" fill="${t[4]}"/><text x="-9" y="5" text-anchor="middle" font-size="13" font-weight="900" fill="${t[3]}">%</text><path d="M11 0q14 -10 22 -24" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/></g>
 ${[[18,30,2.4],[96,58,1.8],[30,112,2],[104,128,2.6],[60,20,1.6]].map(([x,y,s2],j)=>`<path class="tSp" style="animation-delay:-${(i*0.37+j*0.6).toFixed(2)}s" transform="translate(${x} ${y}) scale(${s2})" d="M0 -3l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#fff"/>`).join('')}</svg>`};

/* ---- live store data ---- */
const STORE=window.STORE||{collections:{categories:{},priceStores:[],tabs:{default:{rows:[]}}}};const SC=STORE.collections;const LCOL=SC.categories||{};
const LIVE={},LIVEP={};let LNEED=new Set(),liveT=0;
const liveReg=(p,cid)=>{if(/^(services?|gift ?cards?)$/i.test((p.product_type||'').trim())||/packing box|product packing/i.test(p.title||''))return null;const all=p.variants||[],vs=all.filter(v=>v.available!==false),v=vs[0]||all[0];if(!v||!p.images||!p.images.length)return null;const k='s'+p.id;
 if(!P[k]){const pr=Math.round(+v.price),m=Math.round(+(v.compare_at_price||0));
  P[k]={n:String(p.title||'').replace(/^\d{3,5}[a-z]?\s+/i,'').replace(/\s+/g,' ').trim(),p:pr,m:m>pr?m:pr,c:cid||'home',t:'',ty:(p.product_type||'').trim(),tg:Array.isArray(p.tags)?p.tags.slice(0,12):String(p.tags||'').split(',').slice(0,12),u:p.images[0].src,ims:p.images.slice(0,8).map(i=>i.src),h:p.handle,vid:v.id,live:1,oos:!vs.length};
  window.__VID=window.__VID||{};window.__VID[k]={v:v.id,h:p.handle,i:p.images[0].src};
  try{window.__PJ=window.__PJ||{};window.__PJ[k]={o:(p.options||[]).slice(0,3).map(o=>[String(o.name||''),(o.values||[]).slice(0,30).map(String)]),v:all.slice(0,100).map(z=>[String(z.title||''),z.available!==false])}}catch(e){}
  GAL[k]=P[k].ims.map((_,i)=>i?k+'~'+i:k);
  try{const d=new DOMParser().parseFromString(p.body_html||'','text/html').body;const li=[...d.querySelectorAll('li')].map(e=>e.textContent.replace(/\s+/g,' ').trim()).filter(t=>t.length>3&&t.length<90).slice(0,4);const tx=d.textContent.replace(/\s+/g,' ').trim();
   DX[k]={hl:li.length?li:tx.split(/(?<=[.!])\s+/).filter(x=>x.length>12&&x.length<90).slice(0,4),ov:tx.length>460?tx.slice(0,460).replace(/\s\S*$/,'')+'...':tx,spec:[],bh:String(p.body_html||'').slice(0,60000)}}catch(e){}}
 else if(cid&&P[k].live&&P[k].c==='home')P[k].c=cid;
 return k};
const LTRY={};window.__liveRefill=()=>{let ch=0;LNEED.forEach(k=>{if(/^q:/.test(k)&&!(LIVE[k]&&LIVE[k].length>=4)){delete LIVE[k];delete LIVEP[k];LTRY[k]=0;ch=1}});if(ch&&['home','cats','pstore','lcol','mega'].includes(S.scr))render(false)};const liveGet=(h,n,cid)=>{const key=h+':'+n;if(LIVEP[key])return LIVEP[key];if(/^q:/.test(h))return LIVEP[key]=crGroup(h.slice(2),Math.max(n,60)).then(ks=>{if(!ks.length){LTRY[key]=(LTRY[key]||0)+1;setTimeout(()=>{delete LIVEP[key];if(LNEED.has(key)&&LTRY[key]<6&&['home','cats','pstore','lcol','mega'].includes(S.scr))render(false)},4000)}if(ks.length||!(LIVE[key]&&LIVE[key].length))LIVE[key]=ks;if(LNEED.has(key)){clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol','mega'].includes(S.scr))render(false)},80)}return ks});const pg=Math.ceil(n/250),lim=Math.min(n,250);
 const viaJson=()=>Promise.all(Array.from({length:pg},(_,i)=>fetch('/collections/'+h+'/products.json?limit='+lim+'&page='+(i+1),{credentials:'omit'}).then(r=>r.ok?r.json():{products:[]}).then(d=>d.products||[]).catch(()=>[]))).then(a=>[].concat(...a).map(p=>liveReg(p,cid)).filter(Boolean));
 const viaSf=()=>{const out=[],maxP=Math.max(1,Math.ceil(n/60));const step=(c,i)=>window.__sfCol(h,c,0,cid).then(r=>{if(r.none&&i===0)throw 'none';r.ks.forEach(k=>{if(!out.includes(k))out.push(k)});return r.next&&i+1<maxP?step(r.next,i+1):out});return step(null,0).catch(e=>out.length?out:viaJson())};
 return LIVEP[key]=(window.__SFT&&window.__sfCol?viaSf():viaJson()).then(ks=>{if(!ks.length)setTimeout(()=>{delete LIVEP[key]},5000);LIVE[key]=ks;
  if(LNEED.has(key)){clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol','mega'].includes(S.scr))render(false)},80)}return ks})};
const liveBest=(h,n)=>{let b=null;Object.keys(LIVE).forEach(x=>{const ix=x.lastIndexOf(':'),hh=x.slice(0,ix),nn=x.slice(ix+1);if(hh===h&&+nn>=n&&LIVE[x].length&&(!b||+nn<+b.slice(b.lastIndexOf(':')+1)))b=x});return b};
const live=(h,fb,n,cid)=>{if(!h)return fb||[];n=n||24;const key=h+':'+n,b=liveBest(h,n);if(b)return LIVE[b];LNEED.add(key);liveGet(h,n,cid);return fb||[]};
const liveWait=(h,n)=>!liveBest(h,n||24)&&LIVEP[h+':'+(n||24)]&&!LIVE[h+':'+(n||24)];
__CATRULES__
const skel=n=>`<div class="row">${Array.from({length:n||4},()=>'<div class="pc skel"><i></i><b></b><b></b></div>').join('')}</div>`;
window.__live={LIVE,live,liveGet};window.__liveReg=liveReg;
/* full catalogue: every list pages through its collection 250 at a time, and grows as you scroll */
const PG={},COLS={},LST={};let colsP=null;
const pgOf=h=>PG[h]||(PG[h]={ks:[],page:0,done:false,busy:null});
function pgMore(h,cid){const g=pgOf(h);if(g.done)return Promise.resolve(g);if(g.busy)return g.busy;const n=g.page+1;
 if(/^q:/.test(h)){g.busy=crGroup(h.slice(2),200).then(ks=>{g.ks=ks;g.page=1;g.done=true;g.busy=null;clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol'].includes(S.scr))render(false)},60);return g});return g.busy}
 if(window.__SFT&&window.__sfCol&&!g.json){g.busy=window.__sfCol(h,g.cur).then(r=>{const seen=new Set(g.ks);r.ks.forEach(k=>{if(!seen.has(k)){seen.add(k);g.ks.push(k)}});g.cur=r.next;g.page=n;if(!r.next||n>=120)g.done=true;if(r.none&&n===1){g.json=1;g.done=false;g.page=0}g.busy=null;g.err=0;
  clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol'].includes(S.scr))render(false)},60);return g}).catch(()=>{g.busy=null;g.err=1;clearTimeout(liveT);liveT=setTimeout(()=>{if(S.scr==='lcol')render(false)},60);return g});return g.busy}
 g.busy=fetch('/collections/'+h+'/products.json?limit=250&page='+n,{credentials:'omit'}).then(r=>r.ok?r.json():Promise.reject(r.status)).then(d=>{const ps=(d&&d.products)||[],seen=new Set(g.ks);
  ps.forEach(p=>{const k=liveReg(p,cid);if(k&&!seen.has(k)){seen.add(k);g.ks.push(k)}});g.page=n;if(ps.length<250||n>=80)g.done=true;g.busy=null;
  clearTimeout(liveT);liveT=setTimeout(()=>{if(['home','cats','pstore','lcol'].includes(S.scr))render(false)},60);return g}).catch(()=>{g.busy=null;g.err=1;return g});return g.busy}
window.__pgAll=h=>{const step=()=>pgMore(h).then(g=>{if(!g.done&&!g.err)return step();return g});return step()};
window.__PG=PG;
function colsLoad(){if(colsP)return colsP;let pg=1;const step=()=>fetch('/collections.json?limit=250&page='+pg,{credentials:'omit'}).then(r=>r.ok?r.json():{collections:[]}).then(d=>{const cs=(d&&d.collections)||[];
  cs.forEach(c=>{COLS[c.handle]={t:c.title,n:+c.products_count||0,img:c.image&&c.image.src||''}});if(cs.length===250&&pg<5){pg++;return step()}if(['cats','lcol','home'].includes(S.scr))render(false)}).catch(()=>{});return colsP=step()}
const colN=h=>COLS[h]&&COLS[h].n||0;
const nIN=n=>Number(n).toLocaleString('en-IN');
const nOf=(k,d)=>(S.nn=S.nn||{})[k]||d;
const MAXL=480,capNote=()=>`<p class="moreEnd">That's the first ${MAXL}. Pick a type or a price above, or search, to find more.</p>`;
const more=(key,ks,step,mk,h)=>{LST[key]={ks,step,mk,h};const n=nOf(key,step);const g=h&&PG[h];if(n>=MAXL&&(n<ks.length||(g&&!g.done)))return capNote();return (n<ks.length||(g&&!g.done&&!g.err))?`<div class="moreL" data-more="${key}"><i></i><i></i><i></i></div>`:(ks.length>step?`<p class="moreEnd">You've seen all ${nIN(ks.length)}</p>`:'')};
const shownOf=(key,ks,step)=>ks.slice(0,nOf(key,step));
function moreFn(key){const L=LST[key];if(!L)return;const n=nOf(key,L.step);if(n>=MAXL){const s0=document.querySelector('[data-more="'+key+'"]');if(s0)s0.outerHTML=capNote();return}const m=Math.min(n+L.step,MAXL);S.nn[key]=m;
 const box=document.querySelector('[data-gl="'+key+'"]');const add=L.ks.slice(n,m);
 if(box&&add.length){box.insertAdjacentHTML('beforeend',add.map(L.mk).join(''))}
 const s=document.querySelector('[data-more="'+key+'"]');
 if(L.h&&!pgOf(L.h).done&&L.ks.length<m+L.step*2){pgMore(L.h);if(s)s.dataset.wait=1;return}
 if(s){if(m>=L.ks.length&&!(L.h&&!pgOf(L.h).done)){s.outerHTML=L.ks.length>L.step?`<p class="moreEnd">You've seen all ${nIN(L.ks.length)}</p>`:''}else{const c=s.cloneNode(true);c.removeAttribute('data-io');s.replaceWith(c)}}}
const MOREIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting&&!e.target.dataset.wait){MOREIO.unobserve(e.target);moreFn(e.target.dataset.more)}}),{rootMargin:'700px 0px'});
new MutationObserver(()=>document.querySelectorAll('[data-more]:not([data-io])').forEach(x=>{x.dataset.io=1;MOREIO.observe(x)})).observe(document.getElementById('app'),{childList:true,subtree:true});
const cardT=k=>card(k,{tag:1});

/* price stores */
const PST=(SC.priceStores||[]).map(x=>[x.under,x.collection,x.bg,x.ink,x.accent]);
const tierImg=(v,fb)=>{const t=PST.find(x=>x[0]===v);const ks=t?pgOf(t[1]).ks.filter(k=>P[k]&&P[k].p<=v&&!P[k].oos):[];return ks[0]||fb};
const pst=v=>{const t=PST.find(x=>x[0]===v)||PST[1];const loc=Object.keys(P).filter(k=>!P[k].live&&P[k].p<=v);const g=pgOf(t[1]);if(!g.page&&!g.busy)pgMore(t[1]);const ks0=g.ks.filter(k=>P[k]&&P[k].p<=v&&!P[k].oos),sn=new Set(ks0),ks=ks0.concat(Object.keys(P).filter(k=>P[k].live&&!P[k].oos&&P[k].p>0&&P[k].p<=v&&!sn.has(k)));return {t,ks:ks.length?ks:loc,wait:!ks.length&&!g.done&&!g.err,g}};
function pstore(){const v=S.pv||199,{t,ks,wait,g}=pst(v),[,,bg,ink,acc]=t;S.pn=S.pn||24;
 const byOff=ks.filter(hasM).slice().sort((a,b)=>off(b)-off(a)).slice(0,10);
 const best=live(SC.bestsellers||'best-seller',[],250).filter(k=>P[k].p<=v&&!P[k].oos).slice(0,10);
 const ty={};ks.forEach(k=>{const y=P[k].ty;if(y)(ty[y]=ty[y]||[]).push(k)});const TY=Object.keys(ty).filter(y=>ty[y].length>=2).sort((a,b)=>ty[b].length-ty[a].length).slice(0,8);
 const shown=(S.pty&&ty[S.pty]?ty[S.pty]:ks);
 const mx=byOff.length?off(byOff[0]):0;
 return status(1)+`<div class="body pst" style="--pb:${bg};--pi:${ink};--pa:${acc}">
 <div class="pstHead"><div class="pstBar"><button class="fab" data-go="back" aria-label="Back">${ic('back')}</button><b>₹${v} Store</b><span data-go="search">${ic('search')}</span><span data-go="cart">${ic('bag')}</span></div>
 <div class="pstHero"><div class="pstT"><small>Everything under</small><b class="pstV">₹${v}</b><span>${wait?'Loading the store...':nIN(ks.length)+(g&&!g.done?'+':'')+' products'+(mx?' · up to '+mx+'% off':'')}</span></div>
 <div class="pstPh">${ks.slice(0,3).map((k,i)=>`<img class="p${i}" src="${img(k,360)}" alt="">`).join('')}</div></div>
 <div class="pstChips">${PST.map(([x])=>`<button data-pv="${x}" class="${x===v?'on':''}">Under ₹${x}</button>`).join('')}</div></div>
 ${TY.length?`<div class="sec"><div class="secH"><h4>Shop by type</h4>${S.pty?'<button data-pty="">Show all</button>':''}</div><div class="pstTy">${TY.map(y=>`<button data-pty="${y.replace(/"/g,'&quot;')}" class="${S.pty===y?'on':''}"><img src="${img(ty[y][0],240)}" alt=""><span>${y}</span></button>`).join('')}</div></div>`:''}
 ${!S.pty&&byOff.length?`<div class="sec"><div class="secH"><h4>${ic('bolt')}Biggest discounts</h4></div><div class="row">${byOff.map(k=>card(k,{tag:1})).join('')}</div></div>`:''}
 ${!S.pty?`<div class="sec"><div class="pstOff"><b>Buy 2, get 15% off</b><span>Buy 3 Get 4: the 4th is free. Mix any products under ₹${v}.</span></div></div>`:''}
 ${!S.pty&&best.length?`<div class="sec"><div class="secH"><h4>Bestsellers under ₹${v}</h4></div><div class="row">${best.map(k=>card(k,{tag:1})).join('')}</div></div>`:''}
 <div class="sec"><div class="secH"><h4>${S.pty||'All under ₹'+v}</h4><span class="pstN">${nIN(shown.length)}${g&&!g.done?'+':''} items</span></div>${wait?skel(4):`<div class="grid" data-gl="p${v}${S.pty||''}">${shownOf('p'+v+(S.pty||''),shown,24).map(cardT).join('')}</div>${more('p'+v+(S.pty||''),shown,24,cardT,t[1])}`}</div>
 </div>`+tabs(tabNear())}
function lcol(){const c=S.lc||{h:SC.bestsellers||'best-seller',n:'Bestsellers'};const h=c.h,g=pgOf(h);if(!g.page&&!g.busy)pgMore(h);colsLoad();
 const isAll=h==='all'||h==='all-products',meta=COLS[h]||(isAll&&window.__LIVE&&window.__LIVE.live?{n:window.__LIVE.live}:{}),name=c.n||meta.t||(isAll?'All products':'Shop');
 const ks=g.ks.filter(k=>P[k]),inS=ks.filter(k=>!P[k].oos);const total=g.done?inS.length:meta.n||0;
 /* types as the store spells them, merged regardless of case, never the category's own name */const ty={},tyN={},un=v=>String(v||'').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim(),cn=un(name).toLowerCase();inS.forEach(k=>{const r=un(P[k].ty);if(!r||r.length>32)return;const lk=r.toLowerCase();if(lk===cn)return;const y=tyN[lk]||(tyN[lk]=r.replace(/\b[a-z]/g,c=>c.toUpperCase()));(ty[y]=ty[y]||[]).push(k)});const TY=Object.keys(ty).filter(y=>ty[y].length>=2).sort((a,b)=>ty[b].length-ty[a].length).slice(0,8);
 let shown=(S.lty&&ty[S.lty]?ty[S.lty]:inS);if(S.lmax)shown=shown.filter(k=>P[k].p<=S.lmax);if(!S.lty&&!S.lmax)shown=shown.concat(ks.filter(k=>P[k].oos));
 const byOff=inS.filter(hasM).slice().sort((a,b)=>off(b)-off(a)).slice(0,10),mx=byOff.length?off(byOff[0]):0;
 const lo=inS.length?Math.min(...inS.map(k=>P[k].p)):0;const key='l'+h+(S.lty||'')+(S.lmax||'');const wait=!ks.length&&!g.done&&!g.err;
 return status(1)+`<div class="body pst lcp" style="--pb:#fff0f0;--pi:#7a0710;--pa:var(--brand,#ca0914)">
 <div class="pstHead"><div class="pstBar"><button class="fab" data-go="back" aria-label="Back">${ic('back')}</button><b>${name}</b><span data-go="search">${ic('search')}</span><span data-go="cart">${ic('bag')}</span></div>
 <div class="pstHero"><div class="pstT"><small>${total?nIN(total)+' products':wait?'Loading the store...':nIN(ks.length)+(g.done?'':'+')+' products'}</small><b class="lcT">${name}</b>${lo||mx?`<span>${lo?'From ₹'+lo:''}${mx?(lo?' · ':'')+'up to '+mx+'% off':''}</span>`:''}</div>
 <div class="pstPh">${(()=>{const IW=window.__IW||{},big=inS.filter(k=>!(k in IW)||IW[k]>=600);return (big.length>=3?big:inS)})().slice(0,3).map((k,i)=>`<img class="p${i}" src="${img(k,360)}" alt="">`).join('')}</div></div>
 ${(()=>{/* only offer prices that really have products in this category, with the count */const src=S.lty&&ty[S.lty]?ty[S.lty]:inS;let prev=-1;const ch=[199,299,499,999,1499,1999,2999].map(x=>[x,src.filter(k=>P[k].p<=x).length]).filter(([x,n])=>{if(!n||n>=src.length||n===prev)return false;prev=n;return true});if(S.lmax&&!ch.some(c=>c[0]===S.lmax))ch.push([S.lmax,src.filter(k=>P[k].p<=S.lmax).length]);return ch.length||S.lmax?`<div class="pstChips"><button data-lmax="0" class="${!S.lmax?'on':''}">All prices <i>${nIN(src.length)}${g.done?'':'+'}</i></button>${ch.map(([x,n])=>`<button data-lmax="${x}" class="${S.lmax===x?'on':''}">Under ₹${x} <i>${nIN(n)}</i></button>`).join('')}</div>`:''})()}</div>
 ${TY.length>1?`<div class="sec"><div class="secH"><h4>Shop by type</h4>${S.lty?'<button data-lty="">Show all</button>':''}</div><div class="pstTy">${TY.map(y=>`<button data-lty="${y.replace(/"/g,'&quot;')}" class="${S.lty===y?'on':''}"><img src="${img(ty[y][0],240)}" alt=""><span>${y}</span></button>`).join('')}</div></div>`:''}
 ${!S.lty&&!S.lmax&&byOff.length>=4?`<div class="sec"><div class="secH"><h4>${ic('bolt')}Biggest discounts</h4></div><div class="row">${byOff.map(cardT).join('')}</div></div>`:''}
 ${!S.lty&&!S.lmax&&inS.length>=2?`<div class="sec"><div class="pstOff"><b>Buy 2, get 15% off</b><span>Buy 3 Get 4: the 4th is free. Mix anything from ${name}.</span></div></div>`:''}
 <div class="sec"><div class="secH"><h4>${S.lty||(S.lmax?'Under ₹'+S.lmax:'All products')}</h4><span class="pstN">${nIN(shown.length)}${g.done?'':'+'} items</span></div>${wait?skel(4):shown.length?`<div class="grid" data-gl="${key}">${shownOf(key,shown,24).map(cardT).join('')}</div>${more(key,shown,24,cardT,h)}`:g.done?'<p class="lEmpty">No products at this price yet. Showing all prices is one tap away.</p><div style="text-align:center"><button class="lAll" data-lmax="0">Show all prices</button></div>':g.err?'<p class="lEmpty">These products didn\'t load. Check your internet and try again.</p><div style="text-align:center"><button class="lAll" data-lretry="1">Try again</button></div>':skel(4)}</div>
 </div>`+tabs(tabNear())}
/* each home tab gets its own tiles and rows */
const TABX={};Object.keys(SC.tabs||{}).forEach(k=>{const t=SC.tabs[k];TABX[k]={tiles:t.tiles,secs:t.rows||[]}});if(!TABX.default)TABX.default={secs:[[ 'Bestsellers',SC.bestsellers||'best-seller']]};
const tabKey=d=>d?d:(S.htab&&S.htab!=='default'?S.htab:'default');
const tabKs=(h,n,srt)=>{let ks;if(h==='@new'){ks=(window.__SFNEW||[]).filter(k=>P[k]&&!P[k].oos)}else if(h[0]==='#'){const v=+h.slice(1);ks=pst(v).ks}else ks=live(h,[],n||24).filter(k=>P[k]&&!P[k].oos);if(srt)ks=ks.filter(hasM).slice().sort((a,b)=>off(b)-off(a));return ks};
const tabTiles=k=>{const X=TABX[k];if(!X||!X.tiles)return '';const used=new Set();const T=TH[k]||{};return `<div class="tzBox"><div class="tzBoxH">${motif(k,26)}<div><small>${T.season?'Made for the season':'Get ready to celebrate'}</small><b>${T.n||''}</b></div>${motif(k,26)}</div><div class="tTiles">${X.tiles.map(([n,h])=>{const ks=tabKs(h,24).filter(x=>!used.has(x));if(ks[0])used.add(ks[0]);const a=h[0]==='#'?`data-pv="${h.slice(1)}"`:`data-lcol="${h}" data-ln="${n}"`;return `<button ${a}><span class="tI${h[0]==='#'?' tIp':''}">${h[0]==='#'?`<small>Under</small><b>₹${h.slice(1)}</b>`:ks[0]?`<img src="${img(ks[0],240)}" alt="">`:`<i class="tSk"></i>`}</span><b>${n}</b></button>`}).join('')}</div></div>`};
const tabSecs=k=>{const X=TABX[k]||TABX.default;return X.secs.map(([n,h,srt])=>{const ks=tabKs(h,24,srt).slice(0,12);const w=h[0]!=='#'&&h!=='@new'&&liveWait(h,24);const a=h[0]==='#'?`data-pv="${h.slice(1)}"`:h==='@new'?'hidden':`data-lcol="${h}" data-ln="${n}"`;
 const mk=k!=='default'&&TH[k]?motif(k,22):'';return (ks.length||w)?`<div class="sec tSec"><div class="secH"><h4>${mk}${n}</h4><button ${a}>See all</button></div>${w&&!ks.length?skel(4):`<div class="row">${ks.map(x=>card(x,{tag:1})).join('')}</div>`}</div>`:''}).join('')};
/* designed creatives: hero banners, themed sale blocks, category tiles (Blinkit-style, MaxSmile brand) */
const CRP0=['#ca0914','#8f0b20','#fff8f3','#fde8e4','#f6c445','#8f0b20','#fff2d6','#b50f28','#6e0818'];
const crPal=k=>(TH[k]&&TH[k].pal)||CRP0;
let crN=0;
const crPick=(ks,n,used)=>{const o=[],IW=window.__IW||{};/* sharp photos first: skip any product whose source photo is under 600px wide while others are left */for(const pass of [0,1])for(const k of ks){if(o.length>=n)break;if(o.includes(k))continue;if(!pass&&(k in IW)&&IW[k]<600)continue;if(P[k]&&!P[k].oos&&!(used&&used.has(k))){o.push(k);if(used)used.add(k)}}return o};
const crMax=ks=>ks.reduce((m,k)=>Math.max(m,P[k]&&hasM(k)?off(k):0),0);
const crStk=(ks,w)=>ks.map((k,i)=>`<img class="stk s${i}" src="${img(k,w||360)}" alt="" decoding="async">`).join('');
const crUp=m=>m>=10?`<span class="crUp">Up to <b>${m}% OFF</b></span>`:'';
/* lettering: bold curved title with a thick outline, drawn as SVG so it is always sharp */
const crLetter=(t,fill,stroke,o)=>{o=o||{};const id='crA'+(++crN);const L=t.length;const fs=o.fs||Math.max(24,Math.min(46,620/L));const curve=o.flat?0:14;
 return `<svg class="crL" viewBox="0 0 340 ${fs+30}" role="img" aria-label="${t}"><defs><path id="${id}" d="M10 ${fs+12} Q170 ${fs+12-curve*2} 330 ${fs+12}"/></defs><text font-size="${fs}" font-weight="800" letter-spacing="-.5" fill="${fill}" stroke="${stroke}" stroke-width="${Math.round(fs/5)}" stroke-linejoin="round" paint-order="stroke" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${t}</textPath></text></svg>`};
/* backgrounds */
const crFlake=(x,y,s,o)=>`<g transform="translate(${x} ${y}) scale(${s/48})" opacity="${o}">${MO.snow('#fff','#fff')}</g>`;
const crSnow=(w,h)=>`<svg class="crDeco" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${[[18,20,16,.55],[300,14,22,.5],[60,90,10,.4],[250,70,12,.45],[330,120,14,.35],[130,30,9,.4],[200,150,10,.3],[12,170,13,.35],[340,260,12,.3],[30,300,10,.3],[180,8,8,.45]].filter(f=>f[1]<h).map(f=>crFlake(...f)).join('')}${Array.from({length:26},(_,i)=>`<circle cx="${(i*53)%w}" cy="${(i*37)%h}" r="${1+(i%3)*.6}" fill="#fff" opacity=".55"/>`).join('')}</svg>`;
const crOrn=(w,g1,g2)=>{const xs=[26,70,118,222,270,316].filter(x=>x<w);return `<svg class="crDeco crTop" viewBox="0 0 ${w} 70" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${xs.map((x,i)=>{const l=(x>90&&x<250)?8:14+((i*13)%16);const c=i%2?g1:g2;return `<line x1="${x}" y1="0" x2="${x}" y2="${l}" stroke="${g1}" stroke-width="1.2"/><circle cx="${x}" cy="${l+8}" r="${7+(i%3)}" fill="${c}"/><rect x="${x-3}" y="${l-1}" width="6" height="4" rx="1" fill="${g1}"/><path d="M${x-4} ${l+5}a5 5 0 0 1 5-3" stroke="#fff" stroke-width="1.4" fill="none" opacity=".7"/>`}).join('')}<g transform="translate(0 0)"><path d="M0 0h${w}v6c-20 8-40 8-60 0s-40-8-60 0-40 8-60 0-40-8-60 0-40 8-60 0-40-8-60 0-40 8-60 0" fill="#1f6b3a"/></g></svg>`};
const crHolly=c=>`<svg class="crHolly" viewBox="0 0 60 40" aria-hidden="true"><path d="M30 20C22 6 8 6 2 12c8 1 9 6 6 10 6-3 12 0 13 6 3-6 6-8 9-8z" fill="#1f7a43"/><path d="M30 20c8-14 22-14 28-8-8 1-9 6-6 10-6-3-12 0-13 6-3-6-6-8-9-8z" fill="#2a9152"/><circle cx="27" cy="22" r="4" fill="${c}"/><circle cx="33" cy="23" r="4" fill="${c}"/><circle cx="30" cy="17" r="4" fill="${c}"/></svg>`;
const crPat=(k,w,h,op)=>{if(!TH[k]||!TH[k].mo)return '';const pos=[[14,12,26],[w-44,8,30],[w-30,h-48,22],[w*.45,h-30,18],[8,h-40,20]];return `<span class="crMot" aria-hidden="true">${pos.map(([x,y,s])=>`<i style="left:${x}px;top:${y}px;opacity:${op||.22}">${motif(k,s)}</i>`).join('')}</span>`};
const crFringe=c=>`<svg class="crFr" viewBox="0 0 360 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H360V4${Array.from({length:30},(_,i)=>`L${360-i*12-6} 13L${360-i*12-12} 4`).join('')}Z" fill="${c}"/></svg>`;
const crKind=k=>{const t=TH[k]||{};return k==='christmas'||(!t.season&&k!=='mega'&&k!=='default'&&t.pal)?'fest':'sale'};
const crBg=(k,kind)=>{const p=crPal(k);if(k==='winter')return 'linear-gradient(180deg,#5d95ec 0%,#3f78dc 55%,#3569cc 100%)';if(k==='christmas')return 'radial-gradient(120% 70% at 50% 0%,#b3172b 0%,#8a0d1f 55%,#6a0816 100%)';return kind==='fest'?`radial-gradient(120% 70% at 50% 0%,${p[0]} 0%,${p[1]} 60%,${p[8]} 100%)`:`linear-gradient(180deg,${p[0]} 0%,${p[1]} 100%)`};
/* the themed sale block */
const crTile=([n,h],used,cls)=>{if(h[0]==='#'){const v=+h.slice(1);const ks=tabKs(h,24).filter(hasM).sort((a,b)=>off(b)-off(a));const pk=crPick(ks,2,used);const k0=pk[0];
  return `<button class="crT crPv ${cls||''}" data-pv="${v}"><span class="crTH"><small>Everything</small><b>under ₹${v}</b></span>${k0?`<span class="crPP"><s>${r(P[k0].m)}</s><em>${r(P[k0].p)}</em></span><span class="crPN">${P[k0].n}</span>`:''}<span class="crSt">${pk.length?crStk(pk):'<i class="tSk"></i>'}</span></button>`}
 const ks=tabKs(h,24);const pk=crPick(ks,cls==='crTall'?3:2,used);const mx=crMax(ks.slice(0,24));
 return `<button class="crT ${cls||''}" data-lcol="${h}" data-ln="${n}">${crUp(mx)}<span class="crTH"><b>${n}</b></span>${cls==='crTall'&&pk[0]&&hasM(pk[0])?`<span class="crPP"><s>${r(P[pk[0]].m)}</s><em>${r(P[pk[0]].p)}</em></span>`:''}<span class="crSt">${pk.length?crStk(pk):'<i class="tSk"></i>'}</span></button>`};
const crBlock=(k,head)=>{const X=TABX[k];if(!X||!X.tiles||!X.tiles.length)return '';const T=TH[k]||{n:'Mega deals'},p=crPal(k),kind=crKind(k);const used=new Set();
 const pr=X.tiles.filter(t=>t[1][0]==='#'&&tabKs(t[1],24).filter(hasM).length>0),cols=X.tiles.filter(t=>t[1][0]!=='#');
 if(kind==='fest'){const L=cols.slice(0,8-pr.length).concat(pr);const gold=k==='christmas'?'#f2c14e':p[4];
  return `<div class="crB crFest" style="--crBg:${crBg(k,kind)};--gold:${gold};--crSoft:${p[6]}">${k==='christmas'?crOrn(380,gold,'#e9384a'):crPat(k,380,200,.28)}<div class="crHd">${k==='christmas'?crHolly('#e01f35'):''}<small>${head||'Get ready to celebrate'}</small>${crLetter(T.n,'url(#crGold)',p[8],{fs:T.n.length>12?30:42})}${k==='christmas'?crHolly('#e01f35').replace('crHolly','crHolly r'):''}</div><div class="crG4${L.length%4&&L.length%3===0?' c3':''}">${L.map(t=>crTile(t,used,'crGt')).join('')}</div><p class="crNote">Buy 2, get 15% off. Buy 3 Get 4 free.</p></div>`}
 const tall=pr[0]?crTile(pr[0],used,'crTall'):crTile(cols.shift(),used,'crTall');
 const g=cols.slice(0,4),rest=cols.slice(4,7);const word=k==='mega'?'mega deals':(T.n||'').toLowerCase()+' sale';
 return `<div class="crB crSale" style="--crBg:${crBg(k,kind)};--crSoft:${k==='winter'?'#e4efff':p[3]};--crInk:${p[1]}">${k==='winter'?crSnow(380,520):crPat(k,380,500,.18)}<div class="crHd">${crLetter(word,'#fff8e6',k==='winter'?'#2b5fc4':p[1])}</div><div class="crG5">${tall}${g.map(t=>crTile(t,used)).join('')}</div>${rest.length?`<div class="crG3">${rest.map(t=>crTile(t,used,'crSm')).join('')}</div>`:''}<button class="crStrip" data-ofall><b>₹${APPFIRST} off</b><span>your first app order, plus Buy 2 get 15% off</span>${ic('chev')}</button>${crFringe(k==='winter'?'#3569cc':p[1])}</div>`};
/* pastel category tiles, like the big grocery apps */
const CRPAS=['#e5f0fd','#e3f5ec','#fdebef','#fff1d8','#eee8fd','#dff3f5','#fdece0','#eaf1df'];
const crCats=()=>`<div class="crCats">${CATS.map((c,i)=>{const im=P[c.img]?img(c.img,240):'';return `<button data-cat="${c.id}"><span class="crCI" style="background:${CRPAS[i%CRPAS.length]}">${im?`<img src="${im}" alt="" decoding="async">`:''}</span><b>${c.n}</b></button>`}).join('')}</div>`;
/* hero banners as designed creatives */
const CRBN=[['#ca0914','#8a0614'],['#1f6b4f','#0f3f2e'],['#6b2a8c','#41175a']];
const crHero=d=>{const th=d||(S.htab&&S.htab!=='default'?S.htab:'');const L=banners(th&&TH[th]&&TH[th].pal?th:false);const p=th&&TH[th]&&TH[th].pal?TH[th].pal:null;
 const BG=p?[[p[0],p[1]],[p[7],p[8]],[p[1],p[8]]]:CRBN;const V=th&&TH[th]&&TH[th].v2;
 return `<div class="banners" id="bns">${L.map((b,i)=>{const ks=b.ph.map(x=>x[0]).filter(k=>P[k]);const mx=crMax(ks);const mn=ks.length?Math.min(...ks.map(k=>P[k].p)):0;const [a,c]=BG[i%BG.length];
  const deco=th==='winter'?crSnow(340,172):th==='christmas'?crOrn(340,'#f2c14e','#ffffff'):th?crPat(th,340,172,.2):`<span class="bxRing" aria-hidden="true"></span>`;
  if(V&&V.bn&&V.bn[i])return `<div class="bn bnX v2 ${V.lay||''}" style="--bg:${V.bn[i][0]};--ink:${V.bn[i][1]};--ff:${V.ff}">${V.lay==='ring'?'':deco}<div class="bxT">${crUp(mx)}<h3>${b.h}</h3><p>${b.p}</p><button class="cta" data-go="cats">${b.cta}${ic('chev')}</button></div><div class="bxS">${crStk(ks.slice(0,2),480)}${mn&&!/₹/.test(b.p)?`<span class="bxP">From <b>${r(mn)}</b></span>`:''}</div>${b.logo?`<span class="bnLogo"><img src="${__R('img/logo-w.png')}" alt="${STORE.name||''}"></span>`:''}</div>`;
  return `<div class="bn bnX" style="--bg:linear-gradient(125deg,${a} 0%,${c} 100%)">${deco}<div class="bxT">${crUp(mx)}<h3>${b.h}</h3><p>${b.p}</p><button class="cta" data-go="cats">${b.cta}${ic('chev')}</button></div><div class="bxS">${crStk(ks.slice(0,2),480)}${mn&&!/₹/.test(b.p)?`<span class="bxP">From <b>${r(mn)}</b></span>`:''}</div>${b.logo?`<span class="bnLogo"><img src="${__R('img/logo-w.png')}" alt="${STORE.name||''}"></span>`:''}</div>`}).join('')}</div><div class="dots" id="dots">${L.map((x,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</div>`};
const CRGOLD=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="crGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c2"/><stop offset=".55" stop-color="#f2c14e"/><stop offset="1" stop-color="#d99a1e"/></linearGradient></defs></svg>`;
HS.newin=()=>{const nw=(window.__SFNEW||[]).filter(k=>P[k]&&!P[k].oos);const ks=nw.length>=4?nw.slice(0,12):Object.keys(P).filter(k=>P[k].t==='New'&&!P[k].oos).slice(0,10);return ks.length?`<div class="sec"><div class="secH"><h4>New arrivals</h4><button data-go="cats">See all</button></div><div class="row">${ks.map(k=>card(k,{tag:1})).join('')}</div></div>`:''};
{const _c=HS.cats,_h=HS.hero;const gen=['catA','catB','catC','split','newin','wide','best'];
 HS.cats=d=>{const k=tabKey(d);if(k!=='default'&&TABX[k]&&TABX[k].tiles)return CRGOLD+crBlock(k);if(d)return _c(d);const se=seasonOf(simNow());return CRGOLD+crCats()+(TABX[se]?crBlock(se):'')};
 HS.hero=d=>crHero(d)+(d?'':tabSecs(tabKey(d)));
 gen.forEach(g=>{if(HS[g]){const f=HS[g];HS[g]=d=>tabKey(d)==='default'?f(d):''}})}
document.addEventListener('click',e=>{const t=e.target.closest('[data-pv],[data-lcol],[data-pty],[data-pmore],[data-lmax],[data-lty],[data-lretry]');if(!t||!document.getElementById('app').contains(t))return;e.preventDefault();e.stopPropagation();const d=t.dataset;
 if(d.pv){const same=S.scr==='pstore';S.pv=+d.pv;S.pty='';S.pn=24;S.nn={};same?render(true):go('pstore');return}
 if(d.lretry&&S.lc){const g=pgOf(S.lc.h);g.err=0;pgMore(S.lc.h);render(false);return}
 if(d.lcol){S.lc={h:d.lcol,n:d.ln||''};S.lty='';S.lmax=0;S.nn={};go('lcol');return}
 if(d.lmax!==undefined){S.lmax=+d.lmax;render(false);const lh=S.lc&&S.lc.h;if(lh&&window.__pgAll&&!pgOf(lh).done)window.__pgAll(lh);return}
 if(d.lty!==undefined){S.lty=d.lty;S.lmax=0;render(false);return}
 if(d.pty!==undefined){S.pty=d.pty;S.pn=24;S.nn={};render(false);return}
 if(d.pmore!==undefined){S.pn=(S.pn||24)+24;render(false);return}},true);
setTimeout(()=>{[SC.bestsellers,SC.deals].filter(Boolean).forEach(h=>liveGet(h,24));if(PST[0])pgMore(PST[0][1])},400);setTimeout(colsLoad,1500);

const SCR={co,pstore,lcol,po""")

# category pages: Kids, Electronics, Car, Home, Kitchen, Cleaning (each a home tab with its own hero, tiles and rows)
must("\nfor(const k in FK){", r"""
Object.assign(MO,{
 toy:(a,b)=>`<rect x="5" y="24" width="17" height="17" rx="3.5" fill="${a}"/><rect x="26" y="24" width="17" height="17" rx="3.5" fill="${b}"/><rect x="15.5" y="6" width="17" height="17" rx="3.5" fill="${a}" opacity=".8"/>`,
 bolt:(a,b)=>`<circle cx="24" cy="24" r="19" fill="${b}" opacity=".25"/><path d="M27 5L11 27h10.5l-3 16L36 21H25.5z" fill="${a}"/>`,
 car:(a,b)=>`<path d="M6 31l4.5-10.5C12 17 14 15.5 17.5 15.5h13c3.5 0 5.5 1.5 7 5L42 31v7H6z" fill="${a}"/><path d="M14 23l2-4h16l2 4z" fill="#fff" opacity=".7"/><circle cx="15" cy="38" r="4.6" fill="${b}"/><circle cx="33" cy="38" r="4.6" fill="${b}"/>`,
 house:(a,b)=>`<path d="M24 5L4 22h5.5v20h29V22H44z" fill="${a}"/><rect x="19.5" y="28" width="9" height="14" rx="1.5" fill="${b}"/>`,
 pot:(a,b)=>`<path d="M17 6c-2 3 2 5 0 8M25 6c-2 3 2 5 0 8M33 6c-2 3 2 5 0 8" stroke="${b}" stroke-width="2.4" fill="none" stroke-linecap="round"/><rect x="3" y="19" width="42" height="4.5" rx="2.2" fill="${b}"/><path d="M8 23.5h32V28c0 8-7 14-16 14S8 36 8 28z" fill="${a}"/>`,
 sparkle:(a,b)=>`<path d="M20 5l4.4 11.6L36 21l-11.6 4.4L20 37l-4.4-11.6L4 21l11.6-4.4z" fill="${a}"/><path d="M37 27l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${b}"/>`});
Object.assign(MO,{
 drop:(a,b)=>`<path d="M24 4C24 4 9 21 9 30a15 15 0 0030 0C39 21 24 4 24 4z" fill="${a}"/><path d="M17 31a7 7 0 007 7" stroke="${b}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
 heart:(a,b)=>`<path d="M24 42S5 30 5 17a9.5 9.5 0 0119-3 9.5 9.5 0 0119 3c0 13-19 25-19 25z" fill="${a}"/><path d="M11 23h7l3-6 5 11 3-5h8" stroke="${b}" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
 hanger:(a,b)=>`<path d="M24 14v-3a4 4 0 114 4" stroke="${b}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M24 15L5 33c-2 2-1 5 2 5h34c3 0 4-3 2-5z" fill="${a}"/>`});
const CATK=['kids','electronics','car','home','kitchen','cleaning','beauty','health','fashion'];
Object.assign(TH,{
 kids:{n:"Kids",cat:1,mo:"toy",pal:["#6a3fd1","#4b2a9e","#f8f6ff","#efe8ff","#ffc531","#4b2a9e","#fff3c4","#d81b60","#2e1a66"],hero:"The kids store",so:"Toys, learning and baby care",b3:["Screen-free fun","Flying spinners and magic ball lights",["ufo","ballight"]],deal:"Kids deals",grid:"More for the kids",gk:["ufo","ballight","moonlamp","babyseat","catlamp","balloon"],badge:"Kids pick"},
 electronics:{n:"Electronics",cat:1,mo:"bolt",pal:["#0f4c81","#0a365e","#f4f8fc","#e3eefa","#35c2ff","#0a365e","#dff3ff","#1565c0","#062641"],hero:"Gadgets and electronics",so:"Phone, audio and smart gadgets",b3:["Desk and car setup","Phone stands and gravity car mounts",["stand","mount"]],deal:"Gadget deals",grid:"More gadgets",gk:["stand","mount","neckfan","mistfan","moonlamp","ballight"],badge:"Gadget pick"},
 car:{n:"Car and bike",cat:1,mo:"car",pal:["#263238","#161e22","#f5f7f8","#e6ecef","#ffb300","#1d272b","#fff1c4","#c62828","#0f1518"],hero:"The car and bike store",so:"Care, comfort and safety on the road",b3:["Road trip ready","Tyre inflator and car travel bed",["inflator","carbed"]],deal:"Car deals",grid:"More for your car",gk:["inflator","carbed","mount","ship","umbrella","vacuum"],badge:"Car pick"},
 home:{n:"Home decor",cat:1,mo:"house",pal:["#8d4b2c","#6b381f","#fbf7f3","#f6e9df","#e9a23b","#6b381f","#fbecd3","#b5462b","#4a2514"],hero:"Home decor",so:"Lighting, decor, storage and furnishing",b3:["Light up your room","Crystal lamps and hanging bulbs",["crystal","hangbulb"]],deal:"Home deals",grid:"More for your home",gk:["crystal","hangbulb","curtain","hooks","chowki","aroma"],badge:"Home pick"},
 kitchen:{n:"Kitchen",cat:1,mo:"pot",pal:["#b23b16","#8a2c0f","#fff8f3","#ffe8d9","#ffb74d","#8a2c0f","#ffefd6","#c62828","#5c1d09"],hero:"The kitchen store",so:"Tools, storage and appliances",b3:["Faster prep","Juicer and peeler for every morning",["juicer","peeler"]],deal:"Kitchen deals",grid:"More for your kitchen",gk:["juicer","pizza","knife","mug","peeler","egg"],badge:"Kitchen pick"},
 beauty:{n:"Beauty",cat:1,mo:"drop",pal:["#c2185b","#8e1244","#fff6f9","#fde4ee","#ffb3cf","#8e1244","#ffe3ee","#d81b60","#5c0b2c"],hero:"The beauty store",so:"Skin, hair, lips and grooming",b3:["Glow routine","Ice roller and camellia hair oil",["iceroller","hairoil"]],deal:"Beauty deals",grid:"More beauty picks",gk:["iceroller","hairoil","comb","teeth","aroma","mistfan"],badge:"Beauty pick"},
 health:{n:"Health",cat:1,mo:"heart",pal:["#1b7f4b","#125c36","#f3fbf6","#ddf3e6","#7fd8a6","#125c36","#dcf5e6","#2e7d32","#0b3d24"],hero:"Health and wellness",so:"Pain relief, massage and fitness",b3:["Feel better daily","Knee warmers and face massage",["knee","iceroller"]],deal:"Wellness deals",grid:"More for your health",gk:["knee","iceroller","teeth","neckfan","thermal","cooler"],badge:"Wellness pick"},
 fashion:{n:"Fashion",cat:1,mo:"hanger",pal:["#37306b","#241f4a","#f7f6fc","#e9e6f8","#c9b8ff","#241f4a","#ece5ff","#5e35b1","#15112e"],hero:"Fashion and accessories",so:"Footwear, rainwear, watches and more",b3:["Step out in style","Dress loafers and rain-ready gear",["loafers","poncho"]],deal:"Fashion deals",grid:"More fashion picks",gk:["loafers","poncho","shoecover","thermal","capsule","rumbrella"],badge:"Fashion pick"},
 cleaning:{n:"Cleaning",cat:1,mo:"sparkle",pal:["#00796b","#005a4f","#f2fbf9","#dcf3ee","#4dd0c4","#005a4f","#d8f6f1","#00897b","#003d36"],hero:"Cleaning made easy",so:"Mops, brushes, cleaners and pest control",b3:["Deep clean day","Squeeze mop and all-purpose floor cleaner",["mop","floorcl"]],deal:"Cleaning deals",grid:"More cleaning picks",gk:["mop","floorcl","shovel","vacuum","turbine","crack"],badge:"Cleaning pick"}});
Object.assign(FK,{kids:[["ufo","ballight","moonlamp","babyseat","catlamp","balloon"],"Real picks for kids and babies",0],electronics:[["stand","mount","neckfan","mistfan","moonlamp","ballight"],"Real gadget picks from the store",0],car:[["inflator","carbed","mount","ship","umbrella","vacuum"],"Real picks for your car and bike",0],home:[["crystal","hangbulb","curtain","hooks","chowki","aroma"],"Real picks for every room",0],kitchen:[["juicer","pizza","knife","mug","peeler","egg","spatula"],"Real picks for your kitchen",0],cleaning:[["mop","floorcl","shovel","vacuum","turbine","crack"],"Real cleaning picks from the store",0],beauty:[["iceroller","hairoil","comb","teeth"],"Real beauty picks from the store",0],health:[["knee","iceroller","teeth","thermal"],"Real wellness picks from the store",0],fashion:[["loafers","poncho","shoecover","thermal","capsule"],"Real fashion picks from the store",0]});
for(const k in FK){""")
must(" L.push(['mega','Mega deals']);return {L,base}};", " L.push(['mega','Mega deals']);CATK.forEach(k=>L.push([k,TH[k].n]));return {L,base}};")
must("<small>${T.season?'Made for the season':'Get ready to celebrate'}</small>", "<small>${T.cat?'Shop by category':T.season?'Made for the season':'Get ready to celebrate'}</small>")
must(" else {art=wire+lights(12)+hills('rgba(255,255,255,.95)')}", " else if(t.cat){art=Array.from({length:16},(_,i)=>`<circle cx=\"${(i*27+12)%393}\" cy=\"${(i*17)%40+6}\" r=\"${2+(i%3)}\" fill=\"#fff\" opacity=\"${.18+(i%3)*.08}\"/>`).join('')+hills('rgba(255,255,255,.95)')}\n else {art=wire+lights(12)+hills('rgba(255,255,255,.95)')}")
must("t.dataset.cat){const ch=LCOL[t.dataset.cat]", "t.dataset.cat){const ctb={kids:'kids',baby:'kids',gadgets:'electronics',car:'car',home:'home',decor:'home',lights:'home',kitchen:'kitchen',household:'cleaning',health:'health',grooming:'beauty',perfume:'beauty',clothing:'fashion',fashion:'fashion',jewelry:'fashion'}[t.dataset.cat];if(ctb&&TH[ctb]&&TABX[ctb]){S.htab=ctb;go('home');return}const ch=LCOL[t.dataset.cat]")

must("<small>${head||'Get ready to celebrate'}</small>", "<small>${head||(T.cat?'Shop by category':'Get ready to celebrate')}</small>")
# catalogue rules (Frequently bought together, seasonal and category pages) live in tools/catrules.js
must("__CATRULES__", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catrules.js'), encoding='utf-8').read())
must("const fbt=[k].concat(FBT[k]||sim.slice(0,2)).slice(0,3)", "const fbt=[k].concat(fbtPick(k)).slice(0,3)")
must(""" <div class="box"><h5>Frequently bought together</h5>""", """ ${fbt.length<2?'':`<div class="box"><h5>Frequently bought together</h5>""")
must("""<button class="btn p sm" data-addall="${fbt.join(',')}">Add all ${fbt.length}</button></div></div>""", """<button class="btn p sm" data-addall="${fbt.join(',')}">Add all ${fbt.length}</button></div></div>`}""")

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
# Baloo 2 ExtraBold, Latin only (OFL, about 18 KB), for the bright festival themes' titles
fonts += ("@font-face{font-family:'Fredoka';font-style:normal;font-weight:700 800;font-display:swap;"
          f"src:url(data:font/woff2;base64,{base64.b64encode(open(f'{FONTS}/fredoka-latin-700.woff2', 'rb').read()).decode()}) format('woff2')}}")
fonts += ("@font-face{font-family:'Baloo 2';font-style:normal;font-weight:800;font-display:swap;"
          f"src:url(data:font/woff2;base64,{base64.b64encode(open(f'{FONTS}/baloo2-latin-800.woff2', 'rb').read()).decode()}) format('woff2')}}")
s = re.sub(r'<link rel="preconnect" href="https://fonts.googleapis.com">\s*', '', s)
s = re.sub(r'<link href="https://fonts.googleapis.com/css2[^>]*>', '<style>' + fonts + '</style>', s)

# 5. viewport and app-only styles

# 14 Dec evening: designed category banners and a two-column product grid, like Blinkit and Zepto
must("""<div class="list" data-gl="c${c.id}">${shownOf('c'+c.id,cks,30).map(liT).join('')}</div>${more('c'+c.id,cks,30,liT,ch)}""",
     """<div class="grid cGrid" data-gl="c${c.id}">${shownOf('c'+c.id,cks,30).map(cgT).join('')}</div>${more('c'+c.id,cks,30,cgT,ch)}""")
must("""<div class="catHero"><h3>${c.n}</h3>""", """<div class="catHero cH2" style="--c1:${catTone(c.id)[0]};--c2:${catTone(c.id)[1]}"><i class="cHo1"></i><i class="cHo2"></i><span class="cHk">Shop by category</span><h3>${c.n}</h3>""")
must("""<img src="${img(c.items[0])}" alt=""></div>""", """<span class="cHc">${cks.slice(0,3).map((k,i)=>`<img class="cHi${i}" src="${img(k,300)}" alt="" loading="lazy">`).join('')}</span></div>""")
must("""const liT=k=>`<button class="li" data-p""", """const cgT=k=>card(k,{tag:1});
const CTONE={home:['#ff7a1a','#c43c00'],kitchen:['#f5a524','#b45f06'],household:['#0fa3a3','#08676b'],lights:['#7c4dff','#3d1f9c'],car:['#2563eb','#123a8c'],health:['#e0457b','#9c1747'],decor:['#c0841a','#7a4c06'],gifts:['#d62d5a','#8a1033'],pets:['#2f9e5b','#176238'],grooming:['#b04ad6','#6a1f8c'],toys:['#ff5c39','#b0270d'],winter:['#2f7fd1','#164a86']};
const CPAL=[['#ff7a1a','#c43c00'],['#2563eb','#123a8c'],['#0fa3a3','#08676b'],['#7c4dff','#3d1f9c'],['#e0457b','#9c1747'],['#2f9e5b','#176238']];
const catTone=id=>CTONE[id]||CPAL[Math.abs([...String(id)].reduce((a,ch)=>a*31+ch.charCodeAt(0),7))%CPAL.length];
const liT=k=>`<button class="li" data-p""")
must(">Open the ${c.n} store ${ic('chev')}</button>", ">Shop all ${ic('chev')}</button>")
# 14 Dec, Blinkit-style cart feedback, cleaner product page, real orders
must("function toast(t){const e=", "function toast(t){if(/^(Added|Saved to wishlist|Removed from (wishlist|liked)|Recently viewed cleared|Signed in|Delivery estimate updated|Language|भाषा|Buy now takes)/.test(String(t)))return;const e=")
must("if(t.dataset.add){const k=t.dataset.add;S.cart[k]=(S.cart[k]||0)+Number(t.dataset.n||1);if(S.scr==='wish')S.wish.delete(k);render();toast('Added to cart');return}",
     "if(t.dataset.add){const k=t.dataset.add;S.cart[k]=(S.cart[k]||0)+Number(t.dataset.n||1);if(S.scr==='wish')S.wish.delete(k);if(t.classList.contains('pcAdd'))cUpd(k);else render();return}")
must("if(t.dataset.q){const k=t.dataset.q;S.cart[k]=Math.max(0,(S.cart[k]||0)+Number(t.dataset.d));if(!S.cart[k])delete S.cart[k];render();return}",
     "if(t.dataset.q){const k=t.dataset.q;S.cart[k]=Math.max(0,(S.cart[k]||0)+Number(t.dataset.d));if(!S.cart[k])delete S.cart[k];if(t.closest('.pcStep'))cUpd(k);else render();return}")
must("""const tabs=a=>`<nav class="tabs">""", r"""const pcBtn=k=>{const n=S.cart[k]||0;return n?`<span class="pcAdd in pcStep" data-pk="${k}"><i data-q="${k}" data-d="-1" role="button" aria-label="Remove one">−</i><b data-q="${k}" data-d="0">${n}</b><i data-q="${k}" data-d="1" role="button" aria-label="Add one">+</i></span>`:`<span class="pcAdd" data-pk="${k}" data-add="${k}" role="button" aria-label="Add to cart">ADD</span>`};
const cBarIn=a=>{const n=cartN();if(!n||!['home','cats','orders'].includes(a)||['cart','prod','videos','login','track','co'].includes(S.scr))return '';const ks=Object.keys(S.cart).filter(k=>S.cart[k]>0&&P[k]);const tot=ks.reduce((v,k)=>v+P[k].p*S.cart[k],0);
 return `<button class="cBar" data-go="cart"><span class="cbI">${ks.slice(-3).reverse().map(k=>`<img src="${img(k,120)}" alt="">`).join('')}</span><span class="cbT"><b>${n} ${n>1?'items':'item'}</b><small>${r(tot)}${n<2?' · add 1 more for 15% off':''}</small></span><span class="cbV">View cart${ic('chev')}</span></button>`};
window.cUpd=k=>{document.querySelectorAll('[data-pk="'+k+'"]').forEach(e=>{e.outerHTML=pcBtn(k)});const w=document.querySelector('.cBarW');if(w)w.innerHTML=cBarIn(S.cbA||'home');document.querySelectorAll('.tabs .badge').forEach(b=>b.textContent=cartN())};
const tabNear=()=>{try{for(let i=hist.length-1;i>=0;i--)if(['home','cats','videos','orders','cart'].includes(hist[i]))return hist[i]}catch(e){}return 'home'};
const tabs=a=>`${(S.cbA=a,'')}<div class="cBarW">${cBarIn(a)}</div><nav class="tabs">""")
must("""<button class="btn o" data-add="${k}" data-n="${S.qb}">""", """${S.cart[k]?`<button class="btn o inC" data-go="cart">${ic('bag')}In cart (${S.cart[k]}) · View</button>`:''}<button class="btn o"${S.cart[k]?' hidden':''} data-add="${k}" data-n="${S.qb}">""")
# compact bundle tiles
must("""<div class="qbH"><b>Buy more, save more</b><small>Offer applies automatically</small></div>""", """<div class="qbH"><b>Buy more, save more</b><small>Applied automatically</small></div>""")
must("""<div class="qb">${[[1,0,"Buy 1","Standard price"],[2,15,"Buy 2","Save 15%"],[4,25,"Buy 4","Pay for 3, 1 free"]].map(([n,o,l,t])=>`<button data-qb="${n}" class="${S.qb===n?'on':''}"><span class="rad"></span><span class="ql"><span class="qlT"><b>${l}</b>${n===2?'<span class="pop">Most popular</span>':''}</span><em class="${o?'g':''}">${t}</em></span><span class="qp"><b>${r(Math.round(x.p*n*(100-o)/100))}</b>${o?`<s>${r(x.p*n)}</s>`:''}</span></button>`).join('')}</div>""",
 """<div class="qb qbT">${[[1,0,"Buy 1",""],[2,15,"Buy 2","15% off"],[4,25,"Buy 3 Get 4","25% off"]].map(([n,o,l,t])=>`<button data-qb="${n}" class="${S.qb===n?'on':''}"${n===4?' aria-label="Buy 3 Get 4, a deal: 4 items for the price of 3"':''}>${n===2?'<span class="pop">Most popular</span>':''}${n===4?'<span class="pop deal">DEAL</span>':''}<span class="qbL">${l}</span><b class="qbP">${r(Math.round(x.p*n*(100-o)/100))}</b>${o?`<span class="qbS"><s>${r(x.p*n)}</s><em>${t}</em></span>`:`<span class="qbS"><em class="n">Single item</em></span>`}</button>`).join('')}</div>""")
# delivery box
a=s.find("""<div class="box"><h5>${ic('pin','style="width:17px;height:17px;vertical-align:-3px"')} ${EDD.head}</h5>""")
e="""COD orders need extra time for verification</small></div></div></div>"""
b=s.find(e,a)
assert a>0 and b>a and b-a<1600, (a,b)
s=s[:a]+r"""<div class="box eddB"><div class="eddH"><span class="eddI">${ic('truck')}</span><div>${S.pinOk&&edd(S.pin)?`<b>Arrives by ${edd(S.pin).date}</b><small>Delivering to ${edd(S.pin).loc} · ${S.pin}</small>`:`<b>${EDD.head}</b><small>Enter your PIN code to see the date</small>`}</div></div><div class="pinChk"><input id="pinIn" inputmode="numeric" maxlength="6" value="${S.pin}" aria-label="PIN code" placeholder="PIN code"><button data-pinchk>${T('Check')}</button></div>${S.pinOk?'':`<div class="pinBad">Please enter a valid Indian PIN code.</div>`}<p class="eddN">Prepaid orders ship the next working day. Cash on delivery orders take a little longer for a quick call to confirm.</p></div>"""+s[b+len(e):]
# description
must("""${D.ov?`<p class="ov">${D.ov}</p>`:''}""", """${D.bh?'':(D.ov?`<p class="ov">${D.ov}</p>`:'')}""")
must("""\n ${D.story.length?`<div class="box story">""", """${D.bh?descBox(D.bh):''}\n ${D.story.length?`<div class="box story">""")
must("function orders(){", r"""const cleanHtml=h=>{try{const d=new DOMParser().parseFromString(h||'','text/html').body;const ok={H1:'h4',H2:'h4',H3:'h4',H4:'h4',H5:'h4',H6:'h4',P:'p',UL:'ul',OL:'ol',LI:'li',STRONG:'b',B:'b',EM:'i',I:'i',BR:'br',IMG:'img',TABLE:'table',TBODY:'tbody',THEAD:'tbody',TR:'tr',TD:'td',TH:'td'};
 const esc=t=>t.replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
 const walk=n=>[...n.childNodes].map(c=>{if(c.nodeType===3)return esc(c.textContent);if(c.nodeType!==1||/^(SCRIPT|STYLE|IFRAME|svg|SVG|NOSCRIPT)$/.test(c.tagName))return '';const tg=ok[c.tagName],inner=walk(c);if(!tg)return inner;
  if(tg==='img'){const sr=(c.getAttribute('src')||'').trim(),u=sr.startsWith('//')?'https:'+sr:sr;return /^https:\/\/[^"'\s<>]+$/.test(u)?`<img src="${u}" alt="" loading="lazy">`:''}
  if(tg==='br')return '<br>';if(!inner.replace(/<br>|&nbsp;|\s/g,'')&&!/<img/.test(inner))return '';return `<${tg}>${inner}</${tg}>`}).join('');
 return walk(d).replace(/(<br>\s*){2,}/g,'<br>')}catch(e){return ''}};
const descBox=h=>{const c=cleanHtml(h);if(!c)return '';const long=c.replace(/<[^>]+>/g,'').length>520||/<img/.test(c);return `<div class="box pdDesc"><h5>Product description</h5><div class="pdDescB${long?' clip':''}" id="pdDesc">${c}</div>${long?'<button class="pdMore" data-dmore>Read more</button>':''}</div>`};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-dmore]');if(!b)return;e.stopImmediatePropagation();const d=document.getElementById('pdDesc');if(!d)return;d.classList.toggle('clip');b.textContent=d.classList.contains('clip')?'Read more':'Show less'},true);
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-acct],[data-go="login"]');if(!b||b.closest('#adm'))return;e.preventDefault();e.stopImmediatePropagation();window.__post&&window.__post({t:'account',path:b.dataset.acct||'/orders',oid:b.dataset.oid||''})},true);
window.__ACCT={in:false};window.__setAcct=a=>{if(!a||typeof a!=='object')return;window.__ACCT=a;if(['orders','points','cart'].includes(S.scr))render(false)};
function orders(){const A=window.__ACCT||{in:false},L=Array.isArray(A.orders)?A.orders:[];const chip=t=>{const k=/cancel|refund/i.test(t)?'x':/deliver/i.test(t)?'d':/ship|way|transit/i.test(t)?'s':'p';return `<em class="ordS ${k}">${__hx(String(t||''))}</em>`};
 const row=o=>`<button class="ordC" data-acct="/orders" data-oid="${__hx(String(o.id||''))}">${o.img?`<img src="${__hx(String(o.img))}" alt="" loading="lazy">`:`<span class="ordPh">${ic('box')}</span>`}<span class="ordM"><span class="ordTop"><b>Order ${__hx(String(o.n||''))}</b>${chip(o.s)}</span><span class="ordIt">${__hx(String(o.it||''))}${o.c>1?` <i>+${o.c-1} more</i>`:''}</span><small>${__hx(String(o.d||''))} · ${__hx(String(o.p||''))}</small></span>${ic('chev')}</button>`;
 const top=A.in?(L.length?`<p class="ordHi">${L.length} ${L.length>1?'orders':'order'}</p><div class="ordList">${L.map(row).join('')}</div>`:`<div class="ordIn"><span class="ordInI">${ic('box')}</span><b>No orders on this account yet</b><p>Orders placed with this account's email or phone show here. Used another email or phone at checkout? Sign in with that one.</p><button class="btn o" data-acct="/profile">Switch account</button></div>`):`<div class="ordIn"><span class="ordInI">${ic('box')}</span><b>All your ${STORE.name||''} orders</b><p>Sign in with the email or phone you used at checkout to see each order and its delivery status.</p><button class="btn p" data-acct="/orders">Sign in to see my orders</button><small>You get a one-time code. No password needed.</small></div>`;
 return status()+`<div class="bar"><h2>${T("My orders")}</h2><span class="ib" data-acct="/profile" aria-label="Account">${ic('user')}</span></div>
 <div class="body">${A.in?`<button class="acctCard" data-acct="/profile"><span class="acctAv">${__hx(String(A.name||'').charAt(0).toUpperCase()||'M')}</span><span class="acctM"><b>${A.name?'Hi '+__hx(String(A.name)):'My account'}</b><small>Profile, addresses and support</small></span>${ic('chev')}</button><button class="ptsL" data-acct="/points">${ic('heart')}<span><b>${fmtN(PBAL())} points</b> worth ${r(Math.floor(PBAL()*PTS.val))}${A.pp?` · ${fmtN(A.pp|0)} on the way`:''}</span>${ic('chev')}</button>`:''}${top}
 <div class="ordL">${A.in?'':`<button data-acct="/orders">${ic('truck')}<span><b>Track an order</b><small>Order status and courier details</small></span>${ic('chev')}</button>`}<button data-go="retpol">${ic('rotate')}<span><b>Returns and replacement</b><small>Within 5 days for a damaged or wrong item</small></span>${ic('chev')}</button></div></div>${tabs('orders')}`}
function ordersDemo(){""")


# 14 Dec: no sample points, referrals or names anywhere a shopper can see
must("const PHIST=()=>{", "const PHIST=()=>{const A=window.__ACCT||{};return A.in&&Array.isArray(A.ph)?A.ph.filter(x=>Array.isArray(x)&&x.length===4).map(x=>[String(x[0]),String(x[1]),Math.max(0,x[2]|0),x[3]==='ok'?'ok':x[3]==='expired'?'expired':'wait']):[]};const PHIST0=()=>{")
must('const PBAL=()=>PHIST().filter(x=>x[3]==="ok").reduce((a,x)=>a+x[2],0);', 'const PBAL=()=>{const A=window.__ACCT||{};return A.in?Math.max(0,A.pts|0):0};')
must("""<div class="box"><h5>History</h5>${h.map(""", """<div class="box"><h5>History</h5>${h.length?'':'<p class="eTxt">Your points show here once you place your first order in the app.</p>'}${h.map(""")
# 26 Dec: points are spent at checkout once the sign-in server can make codes (account cs=1); until then the earn line
must("""<div class="ptRow"><span class="ptIc">${ic('heart')}</span><div><b>Use ${fmtN(PBAL())} points</b><small>${sub-auto<PTS.minOrder?`Points work on orders of ₹${PTS.minOrder} or more`:`Save up to ${r(Math.min(Math.floor(PBAL()*PTS.val),Math.floor((sub-auto)*PTS.maxPct/100)))} on this order`}</small></div><button class="tg ${S.useP?'on':''}" data-usep aria-label="Use points"><i></i></button></div><p class="ptEarn">You will earn <b>${fmtN(earnOf(pre))} points</b> on this order</p>""",
 """${(window.__ACCT||{}).cs&&PBAL()>0?`<div class="ptRow"><span class="ptIc">\${ic('heart')}</span><div><b>Use \${fmtN(PBAL())} points</b><small>\${sub-auto<PTS.minOrder?\`Points work on orders of ₹\${PTS.minOrder} or more\`:\`Save up to \${r(Math.min(Math.floor(PBAL()*PTS.val),Math.floor((sub-auto)*PTS.maxPct/100)))} on this order\`}</small></div><button class="tg \${S.useP?'on':''}" data-usep aria-label="Use points"><i></i></button></div><p class="ptEarn">Pay online and earn <b>\${fmtN(earnOf(pre))} points</b>, worth \${r(Math.floor(earnOf(pre)*PTS.val))}, on this order</p>`:`<div class="ptRow"><span class="ptIc">\${ic('heart')}</span><div><b>Pay online and get \${r(Math.floor(earnOf(pre)*PTS.val))} back</b><small>\${fmtN(earnOf(pre))} points on this order when you pay online. Cash on delivery orders don't earn points.\${(window.__ACCT||{}).in?\` Your balance: \${fmtN(PBAL())} points, worth \${r(Math.floor(PBAL()*PTS.val))}.\`:\` Sign in to keep track of them.\`}</small></div>\${(window.__ACCT||{}).in?'':\`<button class="ptSi" data-acct="/points">Sign in</button>\`}</div>`}""")
must("const redeemOf=base=>!S.useP||base<PTS.minOrder?0:", "const redeemOf=base=>(window.__ptsBase=base,!(window.__ACCT||{}).cs||!S.useP||base<PTS.minOrder)?0:")
# 26 Dec: only prepaid orders earn points (owner's rule), so the product page says so
must("""<span>Earn <b>${fmtN(earnOf(x.p))} points</b> on this, worth ${r(Math.floor(earnOf(x.p)*PTS.val))}</span>""", """<span>Pay online to earn <b>${fmtN(earnOf(x.p))} points</b>, worth ${r(Math.floor(earnOf(x.p)*PTS.val))}</span>""")
must("""<div><b>Every order</b><span>1 point for every ₹${PTS.per} you pay</span></div>""", """<div><b>Every order paid online</b><span>1 point for every ₹${PTS.per} you pay</span></div>""")
# points page: signed out asks to sign in; signed in shows the real balance and history from the account
must("""function points(){const b=PBAL(),h=PHIST();""", """function points(){const b=PBAL(),h=PHIST(),IN=(window.__ACCT||{}).in;""")
must("""<div class="ptHero"><small>Your balance</small><h3>${fmtN(b)} points</h3><p>Worth ${r(Math.floor(b*PTS.val))} · 1 point = ₹${PTS.val.toFixed(2)}</p><button class="btn wide" data-go="cart">Use at checkout</button></div>""",
 """<div class="ptHero">${IN?`<small>Your balance</small><h3>${fmtN(b)} points</h3><p>Worth ${r(Math.floor(b*PTS.val))} · 1 point = ₹${PTS.val.toFixed(2)}</p><button class="btn wide" data-acct="/points">See points history</button>`:`<small>${STORE.name||''} points</small><h3>Earn when you pay online</h3><p>1 point for every ₹${PTS.per} you pay online · 1 point = ₹${PTS.val.toFixed(2)}</p><button class="btn wide" data-acct="/points">Sign in to see your points</button>`}</div>""")
must("""
  <div><b>Sign up in the app</b><span>${fmtN(PTS.signup)} points</span></div>
  <div><b>First app order</b><span>${fmtN(PTS.firstApp)} points</span></div></div>""", """</div>""")
must("""Points unlock ${PTS.unlock} days after delivery. Use up to ${PTS.maxPct}% of an order of ₹${PTS.minOrder} or more. Points expire after ${PTS.expiry} months.""", """Only orders paid online earn points. Cash on delivery orders don't. Points unlock ${PTS.unlock} days after delivery and stay for ${PTS.expiry} months.""")
must("""<em class="${st}">+${fmtN(p)}</em>""", """<em class="${st}">${st==='expired'?'':'+'}${fmtN(p)}</em>""")
must("""${st==='wait'?' · unlocks after delivery':''}""", """${st==='wait'?' · unlocks after delivery':st==='expired'?' · expired':''}""")
must("""'<p class="eTxt">Your points show here once you place your first order in the app.</p>'""", """(IN?'<p class="eTxt">Points from your orders show here.</p>':'<p class="eTxt">Sign in to see the points from your orders.</p>')""")
must("""<b>PRIYA${ra}</b><button data-toastmsg="Code copied">Copy</button>""", """<b class="refSoon">Ready after your first order</b>""")
a=s.find(""" <div class="box"><h5>Your referrals</h5>""");e="""<span class="st ${t}">${b}</span></div>`).join('')}</div>"""
b=s.find(e,a);assert a>0 and 0<b-a<900,(a,b)
s=s[:a]+""" <div class="box"><h5>Your referrals</h5><p class="eTxt">Friends who join with your code show here, with what you have earned.</p></div>"""+s[b+len(e):]
must("const homeT=()=>", r"""window.__openH=(h,n)=>{if(!/^[a-z0-9-]{2,120}$/.test(h))return;n=n||0;const show=k=>{if(k&&P[k]){S.prod=k;go('prod');return true}return false};const sf=()=>window.__sfOne?window.__sfOne(h).then(k=>{if(!show(k)&&n<5)setTimeout(()=>window.__openH(h,n+1),2000)}).catch(()=>{if(n<5)setTimeout(()=>window.__openH(h,n+1),2000)}):(n<5&&setTimeout(()=>window.__openH(h,n+1),2000));fetch('/products/'+h+'.json',{credentials:'omit'}).then(r=>r.ok?r.json():(r.status===404?null:Promise.reject(0))).then(d=>{const k=d&&d.product&&liveReg(d.product);if(!show(k))sf()}).catch(sf)};
const homeT=()=>""")

must('"They get ₹${ra} off their first app order"', '"They get ₹"+ra+" off their first app order"')
must('"You earn ₹${ra}"', '"You earn ₹"+ra')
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
.rl.playing .rlPlay{display:none} .apl{margin:14px 0;background:#fff} .apl img{display:block;width:100%;height:auto} .pvB .pvRow{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding:2px 0 4px} .pvB .pvRow::-webkit-scrollbar{display:none} .pvT{position:relative;flex:0 0 132px;height:198px;border:0;padding:0;border-radius:14px;overflow:hidden;background:#111} .pvT img{width:100%;height:100%;object-fit:cover;display:block} .pvT .pvP{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;display:flex;align-items:center;justify-content:center} .pvT .pvP svg{width:22px;height:22px} .pvT .pvN{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.6);color:#fff;font:600 13px/20px 'Plus Jakarta Sans',sans-serif;padding:0 8px;border-radius:10px}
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
.tabs{margin:0 12px 14px;border:0!important;border-radius:30px;background:#fff!important;box-shadow:0 8px 24px rgba(0,0,0,.14),0 0 0 1px rgba(0,0,0,.04);padding:6px 4px!important}
.tabs button.on{color:var(--brand)}
html.and .tabs{margin:0!important;border-radius:18px 18px 0 0!important;padding:6px 4px calc(4px + var(--sab,8px))!important;background:#fff!important;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 -1px 0 rgba(0,0,0,.06),0 -6px 18px rgba(0,0,0,.06)!important}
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
.cpn{flex:0 0 196px;scroll-snap-align:start;display:flex;gap:12px;align-items:center;text-align:left;padding:12px;border-radius:16px;background:#fff;border:1px solid #ece4e6;position:relative;min-height:68px}
.cpn::after{content:"";position:absolute;left:61px;top:12px;bottom:12px;border-left:1.5px dashed rgba(24,20,29,.14)}
.cpnI{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--soft);color:var(--brand);flex:none}
.cpnI .ic{width:20px;height:20px}.cpnI img{max-width:30px;max-height:18px;object-fit:contain}
.cpnT{min-width:0;padding-left:4px}.cpnT b{display:block;font-size:17px;font-weight:800;color:#18141d;letter-spacing:-.01em;line-height:1.15}
.cpnT small{display:block;font-size:12.5px;color:#6f6873;line-height:1.3;margin-top:3px}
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
.htI .ic{width:28px;height:28px;stroke:currentColor}
.app.edge{position:relative}
.app.edge>.status{position:absolute;top:0;left:0;right:0;z-index:40;background:transparent!important;transition:background-color .2s}
.app.edge.scrolled>.status{background:var(--stBg,var(--brand))!important}
.app.edge .body>.fz{padding-top:var(--sat,47px)!important}
.htI svg.mo{width:34px;height:34px}
.htI{display:flex;align-items:center;justify-content:center;height:36px}
.ht{font-size:12.5px}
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
.pstTy button{display:block;min-width:0;padding:0;background:none;border:0;font:inherit;color:var(--ink)}
.pstTy img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:18px;background:var(--pb);box-shadow:0 3px 10px rgba(0,0,0,.07)}
.pstTy span{display:block;width:100%;font-size:11px;font-weight:700;text-align:center;line-height:1.25;height:2.5em;overflow:hidden;overflow-wrap:anywhere;margin-top:6px}
.pstTy button.on img{outline:3px solid var(--pa);outline-offset:2px}
.pstOff{border-radius:18px;padding:14px 16px;background:linear-gradient(120deg,var(--pi),var(--pa));color:#fff;display:flex;flex-direction:column;gap:3px;box-shadow:0 8px 20px rgba(0,0,0,.12)}
.pstOff b{font-size:17px;font-weight:900}.pstOff span{font-size:12.5px;opacity:.95}
.pstN{font-size:12px;font-weight:700;color:var(--mute,#6b6470)}
.pstMore{display:block;margin:14px auto 4px;border-radius:99px;padding:11px 22px;font-weight:800;background:#fff;color:var(--ink);box-shadow:0 2px 10px rgba(0,0,0,.08);border:0}
.lEmpty{padding:30px 10px 10px;text-align:center;color:#6b6470}.lAll{margin:0 auto 20px;padding:10px 18px;border-radius:22px;border:0;background:var(--brand,#ca0914);color:#fff;font-weight:700}.pstChips button i{font-style:normal;opacity:.7;font-size:.86em;margin-left:3px}
.moreL{display:flex;justify-content:center;gap:7px;padding:22px 0 26px}
.moreL i{width:8px;height:8px;border-radius:50%;background:var(--brand,#ca0914);opacity:.25;animation:moreB 1s ease-in-out infinite}
.moreL i:nth-child(2){animation-delay:.15s}.moreL i:nth-child(3){animation-delay:.3s}
@keyframes moreB{40%{opacity:1;transform:translateY(-5px)}}
.moreEnd{text-align:center;color:#6b6470;font-size:12.5px;font-weight:600;padding:18px 0 24px}
.lcp .pstHero{min-height:132px}
.lcT{font-size:28px;line-height:1.08;font-weight:900;letter-spacing:-.5px;color:#fff;text-shadow:0 3px 12px rgba(0,0,0,.2);margin:3px 0 6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.lcp .pstT span{color:var(--pa)}
.catOpen{display:inline-flex;align-items:center;gap:4px;margin-top:8px;background:var(--brand,#ca0914);color:#fff;border:0;border-radius:99px;padding:8px 14px;font-weight:800;font-size:12.5px;position:relative;z-index:1}
.catOpen .ic{width:14px;height:14px;stroke:#fff}
.rAll .rAllI{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:#fff0f0;margin:0 auto 4px}
.rAll .rAllI .ic{stroke:var(--brand,#ca0914)}
.allH{padding:4px 2px 10px}.allH h3{font-size:18px;font-weight:800;margin:0}.allH p{font-size:12.5px;color:#6b6470;margin:2px 0 0}
.allG{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 8px}
.allG button{background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px}
.allI{width:100%;aspect-ratio:1;border-radius:16px;overflow:hidden;background:linear-gradient(160deg,#f3f6fb,#e8eef7);display:grid;place-items:center;border:1px solid #e6ebf3;position:relative}
.allI.hasI{background:#fff}.allI.hasI img{object-fit:cover}
.allI .ciSk{position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.75) 50%,transparent 70%);background-size:220% 100%;animation:ciSh 1.2s linear infinite}
@keyframes ciSh{from{background-position:120% 0}to{background-position:-120% 0}}
.allG .allT{font-size:12px;font-weight:700;line-height:1.2;color:#1c1b22;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:3px}
.allI img{width:100%;height:100%;object-fit:cover}
.allI[data-ci],.allI.cc{background:var(--cb,#f3f6fb);border:0}
.allI.cc img{position:absolute;box-sizing:border-box;object-fit:contain;background:#fff;border-radius:12px}
.allI.cc .c0{width:64%;height:64%;left:18%;top:10%;padding:5%;z-index:2;box-shadow:0 6px 14px rgba(60,20,30,.16)}
.allI.cc .c1,.allI.cc .c2{width:40%;height:40%;top:52%;padding:4%;z-index:1;box-shadow:0 3px 8px rgba(60,20,30,.12)}
.allI.cc .c1{left:4%;transform:rotate(-8deg)}.allI.cc .c2{right:4%;transform:rotate(8deg)}
.allI.cn1 .c0{width:76%;height:76%;left:12%;top:12%}
.allI.cn2 .c0{left:30%;top:14%}.allI.cn2 .c1{left:6%;top:46%}.allI b{font-size:26px;font-weight:900;color:var(--brand,#ca0914)}
.allT{font-size:11.5px;font-weight:700;line-height:1.2;color:var(--ink,#18141d);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.allG small{font-size:10.5px;color:#6b6470;font-weight:600}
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
.buyBar{background:#fff!important;border-top:0!important;box-shadow:0 -8px 24px rgba(24,20,29,.08);padding:10px 14px 24px!important}
.buyBar .btn{height:52px;border-radius:14px;font-size:16px;font-weight:800}
.buyBar .btn.p{box-shadow:0 8px 18px rgba(0,0,0,.18)}


/* ===== 26 Dec: bright festival look (themes with v2): flat bright colour, real festive art, bold round font ===== */
.fz.v2{background:var(--brand)!important}
.fz.v2::after,.fz.v2::before{display:none!important}
.fz.v2 .fzScene{height:70px;margin-top:4px}
.themeCats.v2{background:var(--brand)!important;color:#fff!important;box-shadow:0 10px 24px rgba(0,0,0,.14)}
.themeCats.v2 .tzK{color:#fff;opacity:.95;letter-spacing:.12em}
.themeCats.v2 .tzT{font:800 36px/1.05 'Baloo 2','Plus Jakarta Sans',sans-serif!important;background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;color:#fff!important;animation:none!important;text-shadow:0 3px 0 rgba(0,0,0,.12)}
.fz.v2 .fzFx{display:none}
.fz.v2 .ht.on,.fz.v2 .ht[aria-selected="true"]{font-family:var(--ff),'Plus Jakarta Sans',sans-serif;font-weight:800;font-size:14px;letter-spacing:0;opacity:1}
.themeCats.v2 .tzT{font-family:var(--ff),'Plus Jakarta Sans',sans-serif!important}
.bnX.v2{color:var(--ink)!important}
.bnX.v2 h3{font-family:var(--ff),'Plus Jakarta Sans',sans-serif;font-weight:800;font-size:26px;line-height:1;letter-spacing:0;text-shadow:none}
.bnX.v2 p{font-weight:700;font-size:12px;opacity:1}
/* Women's Day style: photos in round frames, not tilted cards */
.bnX.ring .bxS .stk{border-radius:50%;transform:none;border:4px solid #fff;box-shadow:0 8px 18px rgba(0,0,0,.18)}
.bnX.ring .bxS .s0{width:78%;right:2%;top:2px}
.bnX.ring .bxS .s1{width:46%;left:-4%;right:auto;bottom:4px;top:auto}
.bnX.ring::before{content:"";position:absolute;right:-30px;top:-30px;width:170px;height:170px;border-radius:50%;background:rgba(255,255,255,.16)}

/* ===== Blinkit-level home pass, 14 Dec ===== */
/* lively festive header: richer gradient, glow, scene at the bottom */
.fz{background:radial-gradient(120% 60% at 50% -10%,rgba(255,224,138,.35),transparent 60%),linear-gradient(180deg,var(--brand) 0%,var(--brandD) 100%);border-radius:0;padding-bottom:0}
.fzScene{display:block;width:100%;height:64px;margin-top:6px}
.fzScene .tw{animation:twk 2.2s ease-in-out infinite}.fzScene .tw:nth-child(3n){animation-delay:-.7s}.fzScene .tw:nth-child(3n+1){animation-delay:-1.4s}
@keyframes twk{0%,100%{opacity:.35}50%{opacity:1}}
.fzFx i{opacity:.9}
/* season tiles: one compact row inside a themed panel (Blinkit style) */
.tzBox{margin:12px 14px 2px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.98),#fff7f2);box-shadow:0 10px 24px rgba(0,0,0,.18);padding:10px 8px 12px;color:#1c1b1f;position:relative;overflow:hidden}
.tzBox::before{content:"";position:absolute;inset:0 0 auto;height:4px;background:repeating-linear-gradient(90deg,var(--brand) 0 14px,#f6c445 14px 28px,#1f8a4c 28px 42px)}
.tzBoxH{display:flex;align-items:center;justify-content:center;gap:10px;padding:4px 0 8px;text-align:center}
.tzBoxH small{display:block;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#6f6873;font-weight:700}
.tzBoxH b{display:block;font-size:18px;font-weight:900;color:var(--brandD);line-height:1.1}
.tzBoxH svg{width:24px;height:24px;flex:none}
.tzBox .tTiles{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 6px;padding:2px 4px 0}
.tzBox .tTiles button{gap:4px;color:#1c1b1f!important}
.tzBox .tTiles button>b{font-size:11px;font-weight:700;line-height:1.15;color:#1c1b1f;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tzBox .tTiles .tI{width:58px;height:58px;aspect-ratio:auto;border-radius:16px;background:#f3f1f4;box-shadow:none;margin:0 auto}
.tzBox .tTiles .tI img{object-fit:contain;padding:4px;mix-blend-mode:multiply}
.tTiles .tIp{display:flex!important;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,var(--brand),var(--brandD))!important;color:#fff}
.tTiles .tIp small{font-size:8.5px;font-weight:700;text-transform:uppercase;opacity:.85;line-height:1}
.tTiles .tIp b{font-size:15px;font-weight:900;line-height:1.1}
/* season product rows sit on the bright page */
.tSec{background:#fff;margin:10px 0 0;padding-top:4px}
.tSec .secH h4{display:flex;align-items:center;gap:8px;color:#1c1b1f!important;font-size:17px;font-weight:800}
.tSec .secH h4 svg{width:22px;height:22px;flex:none}
.fest .sec .secH h4::before,.tSec .secH h4::before{display:none!important}
.fz .tSec .secH button,.fest .tSec .secH button{background:none;box-shadow:none;color:var(--brand)!important;padding:0;font-weight:700}
/* festive heading with hanging decorations */
.tzHead{position:relative;padding-top:18px}
.tzHang{position:absolute;top:0;display:flex;flex-direction:column;align-items:center;animation:sway 3.2s ease-in-out infinite;transform-origin:top center}
.tzHang::before{content:"";width:1.5px;height:16px;background:currentColor;opacity:.35}
.tzHang.l{left:22px}.tzHang.r{right:22px;animation-delay:-1.6s}
.tzHang svg{width:30px;height:30px}
@keyframes sway{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}
@media (prefers-reduced-motion:reduce){.tzHang,.fzScene .tw,.tSp{animation:none}}
/* price banners: designed art, no product photos */
.tiers{gap:8px!important}
.tiers button{position:relative;overflow:hidden;border-radius:16px!important;aspect-ratio:120/150;padding:0!important;border:0!important;background:none!important;display:block!important}
.tiers .tArt{position:absolute;inset:0;width:100%;height:100%}
.tiers button>small,.tiers button>b{position:relative;z-index:1;display:block;text-align:left;padding-left:9px;color:#fff!important;text-shadow:0 1px 2px rgba(0,0,0,.18)}
.tiers button>small{font-size:8.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding-top:10px;opacity:.95;line-height:1.15;max-width:70%}
.tiers button>b{font-size:21px;font-weight:900;line-height:1.05;margin-top:2px}
.tiers button>img{display:none!important}
.tiers .tGo{background:#fff!important;color:#1c1b1f!important;z-index:1;bottom:7px!important;left:9px!important;transform:none!important}
.tSp{animation:twk 2.4s ease-in-out infinite}
/* Blinkit-style ADD on every product card */
.pc{position:relative;container-type:inline-size}
.noVoice [data-voice],.noVoice [data-voicego]{display:none!important}
.pc .dOff{position:absolute;top:0;left:10px;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;width:34px;padding:4px 0 7px;background:#256fef;color:#fff;font-size:8.5px;font-weight:800;letter-spacing:.3px;line-height:1.05;clip-path:polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);box-shadow:0 2px 4px rgba(0,0,0,.12)}
.pc .dOff b{font-size:11.5px;font-weight:900;letter-spacing:0}
.pc .pr .off{display:none!important}.pc .pr{flex-wrap:nowrap!important;white-space:nowrap;overflow:hidden}
.pc .fdM{display:none!important}
/* designed creatives */
.crB{position:relative;margin:12px 12px 4px;border-radius:24px;overflow:hidden;background:var(--crBg);padding:6px 10px 14px;isolation:isolate}
.crB>:not(.crDeco):not(.crMot):not(.crFr){position:relative;z-index:1}
.crDeco{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}
.crDeco.crTop{height:70px;bottom:auto}
.crMot{position:absolute;inset:0;z-index:0;pointer-events:none}.crMot i{position:absolute}
.crHd{position:relative;text-align:center;padding:2px 0 0}
.crL{display:block;width:100%;height:auto;max-height:78px;filter:drop-shadow(0 3px 0 rgba(0,0,0,.18))}
.crL text{font-family:"Plus Jakarta Sans",system-ui,sans-serif}
.crT{position:relative;display:flex;flex-direction:column;align-items:flex-start;text-align:left;border-radius:16px;background:linear-gradient(180deg,#fff 0%,var(--crSoft) 100%);overflow:hidden;padding:9px 8px 0;min-height:126px;box-shadow:0 2px 0 rgba(0,0,0,.12),inset 0 0 0 1.5px rgba(255,255,255,.7)}
.crTH{display:block;line-height:1.12;color:var(--crInk,#1c1b1f);position:relative;z-index:2}
.crTH b{display:block;font-size:13px;font-weight:800;letter-spacing:-.01em}
.crTH small{display:block;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;opacity:.75}
.crUp{position:relative;z-index:2;display:inline-flex;align-items:baseline;gap:3px;margin:-9px 0 5px -8px;padding:3px 8px 3px 8px;border-radius:0 0 10px 0;background:#ffd23f;color:#1c1b1f;font-size:8.5px;font-weight:700;line-height:1.1;white-space:nowrap}
.crUp b{font-size:10px;font-weight:900}
.crPP{position:relative;z-index:2;display:flex;flex-direction:column;align-items:flex-start;gap:2px;margin-top:6px}
.crPP s{font-size:11px;color:#5b5f6a;font-weight:600}
.crPP em{font-style:normal;background:#ffd23f;color:#1c1b1f;font-size:16px;font-weight:900;padding:2px 8px;border-radius:7px;box-shadow:0 1px 0 rgba(0,0,0,.18)}
.crSt{position:relative;display:block;width:100%;flex:1;min-height:64px;margin-top:auto}
.crSt .stk{position:absolute;bottom:-4px;object-fit:cover;border-radius:12px;border:2.5px solid #fff;box-shadow:0 6px 14px rgba(20,25,45,.28);background:#fff}
.crSt .s0{width:70%;aspect-ratio:1;right:-6px;transform:rotate(6deg);z-index:1}
.crSt .s1{width:56%;aspect-ratio:1;left:0;bottom:0;transform:rotate(-7deg);z-index:2}
.crSt .s2{width:44%;aspect-ratio:1;left:34%;bottom:30%;transform:rotate(3deg);z-index:0}
.crSt .tSk{position:absolute;inset:8px 6px 6px;border-radius:12px}
.crG5{display:grid;grid-template-columns:1.06fr 1fr 1fr;grid-template-rows:auto auto;gap:8px;margin-top:4px}
.crG5 .crTall{grid-row:span 2;min-height:260px;padding-top:12px}
.crTall .crTH b{font-size:15.5px}
.crTall .crSt{min-height:120px}
.crEm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:.5}.crEm svg{width:54px;height:54px}
.crTall .crSt .s0{width:92%;right:-8px;bottom:10px}
.crTall .crSt .s1{width:70%;left:-4px;bottom:-8px}
.crG3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px}
.crG3 .crT{min-height:112px}
.crStrip{position:relative;z-index:2;display:flex;align-items:center;gap:8px;width:100%;margin-top:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.95);color:#1c1b1f;text-align:left;font-size:11.5px;line-height:1.25}
.crStrip b{flex:none;font-size:15px;font-weight:900;color:var(--brand,#ca0914)}
.crStrip span{flex:1;font-weight:600;color:#3a3d46}
.crStrip svg{width:16px;height:16px;flex:none}
.crFr{position:absolute;left:0;right:0;bottom:-1px;width:100%;height:12px;transform:scaleY(-1);transform-origin:center}
.crSale{padding-bottom:22px}
/* festival style: dark velvet, gold frames */
.crFest{padding:58px 10px 14px}
.crFest .crHd small{display:block;color:var(--gold);font-size:10.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
.crFest .crHd .crL{max-height:64px;margin-top:-4px;filter:drop-shadow(0 3px 0 rgba(0,0,0,.35))}
.crHolly{position:absolute;top:-8px;left:-2px;width:54px;height:36px}.crHolly.r{left:auto;right:-2px;transform:scaleX(-1)}
.crG4{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:6px}
.crG4.c3{grid-template-columns:repeat(3,1fr);gap:9px}
.crG4.c3 .crTH b{font-size:14px}
.crG4.c3 .crT{min-height:150px}.crG4.c3 .crSt{min-height:90px}.crG4.c3 .crUp{font-size:9px;padding:3px 7px}.crG4.c3 .crUp b{font-size:10.5px}
.crG4 .crT{min-height:118px;padding:7px 5px 0;align-items:center;text-align:center;border-radius:13px;background:linear-gradient(180deg,#fff9ec 0%,var(--crSoft) 100%);box-shadow:0 0 0 2px var(--gold),0 4px 10px rgba(0,0,0,.3)}
.crG4 .crTH{color:#5a0a14}.crG4 .crTH b{font-size:11px;line-height:1.15}
.crG4 .crTH small{font-size:7.5px}
.crG4 .crPP{display:none}
.crG4 .crUp{margin:-7px 0 4px;border-radius:0 0 8px 8px;font-size:7.5px;padding:2px 5px}.crG4 .crUp b{font-size:8.5px}
.crG4 .crSt{min-height:56px}
.crG4 .crSt{min-height:66px}.crG4 .crSt .s0{width:84%;right:-6px;bottom:-6px}.crG4 .crSt .s1{width:64%;left:-4px;bottom:-2px}
.crPN{position:relative;z-index:2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:6px;font-size:10.5px;font-weight:600;line-height:1.25;color:#3a3d46}
.crG4 .crPN{display:none}
.crNote{margin:12px 0 0;text-align:center;color:var(--gold);font-size:11.5px;font-weight:700;letter-spacing:.01em}
/* pastel category tiles */
.crCats{display:flex;gap:10px;overflow-x:auto;padding:12px 14px 4px;scrollbar-width:none}
.crCats::-webkit-scrollbar{display:none}
.crCats button{flex:none;width:76px;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:11px;font-weight:700;line-height:1.2;text-align:center;color:var(--ink,#1c1b1f)}
.crCI{position:relative;display:block;width:76px;height:76px;border-radius:18px;overflow:hidden}
.crCI img{position:absolute;width:62px;height:62px;right:-4px;bottom:-4px;object-fit:cover;border-radius:13px;border:2.5px solid #fff;transform:rotate(-6deg);box-shadow:0 5px 12px rgba(20,25,45,.22)}
.crCats b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:700}
/* hero banners */
#bns .bn.bnX{background:var(--bg)!important;color:#fff!important;padding:16px 16px 14px;justify-content:flex-start}
#bns .bn.bnX .bxT{position:relative;z-index:2;max-width:56%;display:flex;flex-direction:column;align-items:flex-start;height:100%}
#bns .bn.bnX .crUp{margin:-16px 0 8px -16px;border-radius:0 0 12px 0;font-size:10px;padding:4px 10px}.bn.bnX .crUp b{font-size:12px}
#bns .bn.bnX h3{font-size:23px;font-weight:900;line-height:1.02;max-width:none;margin:0;text-shadow:0 2px 0 rgba(0,0,0,.22);letter-spacing:-.02em}
#bns .bn.bnX p{font-size:11.5px;line-height:1.3;margin:5px 0 0;max-width:none;opacity:.92;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#bns .bn.bnX .cta{margin-top:auto;display:inline-flex;align-items:center;gap:2px;background:#fff!important;color:#1c1b1f!important;font-weight:800;font-size:12px;padding:7px 10px 7px 13px;border-radius:999px;box-shadow:0 3px 0 rgba(0,0,0,.2)}
#bns .bn.bnX .cta svg{width:14px;height:14px}
#bns .bn.bnX .bxS{position:absolute;right:8px;top:12px;bottom:10px;width:44%;z-index:1}
#bns .bn.bnX .bxS .stk{position:absolute;object-fit:cover;border-radius:16px;border:3px solid #fff;box-shadow:0 10px 22px rgba(0,0,0,.3);background:#fff;animation:none}
#bns .bn.bnX .bxS .s0{width:76%;aspect-ratio:1;right:0;top:4px;transform:rotate(6deg)}
#bns .bn.bnX .bxS .s1{width:58%;aspect-ratio:1;left:-4px;bottom:0;transform:rotate(-7deg)}
#bns .bn.bnX .bxP{position:absolute;z-index:3;right:2px;bottom:4px;background:#ffd23f;color:#1c1b1f;font-size:9.5px;font-weight:700;padding:3px 8px;border-radius:8px;box-shadow:0 2px 0 rgba(0,0,0,.2)}
#bns .bn.bnX .bxP b{font-size:13px;font-weight:900}
#bns .bn.bnX .bnLogo{display:none}
#bns .bn.bnX .crDeco{z-index:0;opacity:.9}
.crB>.crDeco:not(.crTop),.crB>.crMot{-webkit-mask-image:radial-gradient(ellipse 48% 78px at 50% 64px,transparent 72%,#000 100%);mask-image:radial-gradient(ellipse 48% 78px at 50% 64px,transparent 72%,#000 100%)}
#bns .bn.bnX .crDeco,#bns .bn.bnX .crMot,#bns .bn.bnX .bxRing{-webkit-mask-image:linear-gradient(90deg,transparent 0,transparent 56%,#000 74%);mask-image:linear-gradient(90deg,transparent 0,transparent 56%,#000 74%)}
#bns .bn.bnX h3,#bns .bn.bnX p{text-shadow:0 1px 2px rgba(0,0,0,.35)}
#bns .bn.bnX .bxRing{position:absolute;z-index:0;right:-60px;top:-60px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.18) 0 40%,rgba(255,255,255,.08) 41% 62%,transparent 63%)}
@media (prefers-reduced-motion:reduce){.crT,.bnX *{animation:none!important}}

.pcIm{position:relative;display:block;width:100%;aspect-ratio:1;flex:none}.pcIm>img{display:block;width:100%;height:100%}
.pcAdd{position:absolute;right:6px;bottom:8px;z-index:2;min-width:58px;height:30px;padding:0 10px;display:flex;align-items:center;justify-content:center;border:1.5px solid #0c831f;color:#0c831f;background:#fff;border-radius:9px;font-size:12.5px;font-weight:800;letter-spacing:.02em;box-shadow:0 2px 6px rgba(0,0,0,.08)}
.pcAdd.in{background:#0c831f;color:#fff;font-size:11px}

/* 14 Dec: cart feedback, product page, orders */
.toast{left:50%!important;right:auto!important;bottom:150px!important;transform:translate(-50%,8px)!important;background:#fff!important;color:#1d1d1f!important;border-radius:999px!important;padding:9px 16px!important;font-size:12.5px!important;font-weight:600!important;box-shadow:0 6px 20px rgba(0,0,0,.16),0 0 0 1px rgba(0,0,0,.05);max-width:84%;width:max-content;text-align:center}
.toast.show{transform:translate(-50%,0)!important}
.pcStep{padding:0!important;justify-content:space-between!important;min-width:76px!important;overflow:hidden}
.pcStep i,.pcStep b{display:flex;align-items:center;justify-content:center;height:100%;font-style:normal;font-weight:800}
.pcStep i{width:26px;font-size:17px}.pcStep b{flex:1;font-size:13px}
.cBarW{flex:none;padding:0 12px 8px}.cBarW:empty{display:none}
.cBar{width:100%;display:flex;align-items:center;gap:10px;background:#0c831f;color:#fff;border-radius:16px;padding:8px 10px 8px 8px;box-shadow:0 6px 18px rgba(12,131,31,.32);animation:cbUp .28s ease-out}
@keyframes cbUp{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}
.cbI{display:flex}.cbI img{width:34px;height:34px;border-radius:9px;object-fit:cover;background:#fff;border:2px solid #0c831f;margin-left:-10px}.cbI img:first-child{margin-left:0}
.cbT{flex:1;display:flex;flex-direction:column;text-align:left;line-height:1.2}.cbT b{font-size:14px}.cbT small{font-size:12px;opacity:.9}
.cbV{display:flex;align-items:center;gap:2px;font-weight:800;font-size:14px}.cbV svg{width:16px;height:16px}
.btn.inC{border-color:#0c831f;color:#0c831f}
.buyBar .btn[hidden]{display:none!important}
.qbH{display:flex;align-items:baseline;justify-content:space-between;margin:14px 0 8px}.qbH b{font-size:14.5px}.qbH small{font-size:12px;color:var(--mute)}
.qb.qbT{display:grid!important;grid-template-columns:repeat(3,1fr)!important;gap:8px!important}
.qb.qbT button{display:flex!important;flex-direction:column;align-items:flex-start;gap:2px;padding:12px 10px 10px!important;border-radius:12px!important;min-height:0;border:1.5px solid var(--line);background:#fff;box-shadow:none!important}
.qb.qbT button.on{border-color:var(--brand);background:var(--soft)}
.qb.qbT .qbL{font-size:12px;font-weight:700;color:#5f5866}
.qb.qbT .qbP{font-size:16px;font-weight:800;color:var(--ink)}
.qb.qbT .qbS{display:flex;gap:5px;align-items:baseline;flex-wrap:wrap;font-size:11px}.qb.qbT .qbS s{color:#8a828d}.qb.qbT .qbS em{color:#0c831f;font-style:normal;font-weight:800}.qb.qbT .qbS em.n{color:#8a828d;font-weight:600}
.catHero.cH2{background:linear-gradient(135deg,var(--c1),var(--c2))!important;border-radius:20px;min-height:150px;padding:16px 16px 16px;box-shadow:0 8px 22px -10px var(--c2);isolation:isolate}
.catHero.cH2 *{color:#fff!important}
.catHero.cH2 .cHo1,.catHero.cH2 .cHo2{position:absolute;border-radius:50%;background:rgba(255,255,255,.12);z-index:-1}
.catHero.cH2 .cHo1{width:170px;height:170px;right:-50px;top:-60px}.catHero.cH2 .cHo2{width:90px;height:90px;right:70px;bottom:-45px;background:rgba(255,255,255,.08)}
.catHero.cH2 .cHk{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(255,255,255,.2);padding:3px 8px;border-radius:99px;margin-bottom:6px}
.catHero.cH2 h3{font-size:21px;max-width:58%;text-shadow:0 1px 2px rgba(0,0,0,.15)}
.catHero.cH2 p{max-width:56%}
.catHero.cH2 .catOpen{background:#fff!important;color:var(--c2)!important;box-shadow:0 3px 10px rgba(0,0,0,.15)}.catHero.cH2 .catOpen,.catHero.cH2 .catOpen *{color:var(--c2)!important}.catHero.cH2 .catOpen .ic{stroke:var(--c2)!important}
.catHero.cH2 .cHc{position:absolute;right:8px;top:14px;width:42%;height:128px}
.catHero.cH2 .cHc img{position:absolute;border-radius:14px;object-fit:cover;border:2.5px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,.22);background:#fff;transform:none}
.catHero.cH2 .cHi0{width:78px;height:78px;right:4px;top:0;transform:rotate(6deg)!important;z-index:3}
.catHero.cH2 .cHi1{width:66px;height:66px;right:52px;top:46px;transform:rotate(-7deg)!important;z-index:2}
.catHero.cH2 .cHi2{width:54px;height:54px;right:6px;top:78px;transform:rotate(3deg)!important;z-index:1}
.grid.cGrid{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important;padding:0!important}
.grid.cGrid .pc{min-width:0}.grid.cGrid .fdM,.grid.cGrid .pi>small,.grid.cGrid .pi>.fd{display:none!important}.grid.cGrid .nm{font-size:12.5px!important;line-height:1.3!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:32px}
.catHero.cH2 .catOpen{margin-top:12px}
.qb.qbT .pop.deal{margin:0!important;position:absolute!important;top:-9px!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;letter-spacing:.08em!important;background:linear-gradient(90deg,#0c831f,#14a83a)!important;color:#fff!important;box-shadow:0 2px 6px rgba(12,131,31,.3)!important;font-size:9.5px!important;font-weight:800!important;padding:2px 7px!important;border-radius:6px!important}
.qb.qbT button[data-qb="4"]{border-color:#0c831f66!important}.qb.qbT button[data-qb="4"].on{border-color:#0c831f!important;background:#effaf1!important}
.qb.qbT .pop{position:absolute;top:-9px;left:50%!important;right:auto!important;transform:translateX(-50%)!important;max-width:calc(100% - 10px);overflow:hidden;text-overflow:ellipsis;background:var(--brand);color:#fff;font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:6px;letter-spacing:.02em}
.eddB .eddH{display:flex;gap:10px;align-items:center;margin-bottom:10px}
.eddI{width:36px;height:36px;border-radius:10px;background:#e9f6ec;display:flex;align-items:center;justify-content:center;flex:none}.eddI svg{width:20px;height:20px;color:#0c831f}
.eddH b{display:block;font-size:14.5px;color:var(--ink)}.eddH small{display:block;font-size:12px;color:var(--mute);margin-top:1px}
.eddN{margin:10px 0 0;font-size:12px;color:var(--mute);line-height:1.45}
.hl{grid-template-columns:1fr!important;gap:0!important}
.hl div{background:none!important;padding:8px 0!important;border-radius:0!important;border-top:1px solid var(--line);font-weight:500!important;font-size:13.5px!important;line-height:1.4;color:#2b2530!important}
.hl div:first-child{border-top:0}
.spec:empty{display:none}
.spec div{grid-template-columns:minmax(96px,36%) minmax(0,1fr)!important;font-size:13px!important;line-height:1.45;align-items:start}
.spec div:first-child{border-top:0}
.spec b{font-weight:600;color:#2b2530;overflow-wrap:anywhere}
.pdDescB{font-size:13.5px;line-height:1.6;color:#3a3440;overflow-wrap:anywhere}
.pdDescB h4{font-size:15px;margin:14px 0 6px;color:var(--ink);text-align:left}.pdDescB h4:first-child{margin-top:0}
.pdDescB p{margin:0 0 10px}.pdDescB ul,.pdDescB ol{margin:0 0 10px;padding-left:18px}.pdDescB li{margin:3px 0}
.pdDescB img{display:block;width:100%;height:auto;border-radius:12px;margin:10px 0}
.pdDescB table{width:100%;border-collapse:collapse;margin:8px 0;font-size:12.5px}.pdDescB td{border-top:1px solid var(--line);padding:7px 4px;vertical-align:top}
.pdDescB.clip{max-height:300px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}
.pdMore{margin-top:8px;width:100%;min-height:42px;border:1.5px solid var(--line);border-radius:12px;font-weight:800;font-size:13.5px;color:var(--brand);background:#fff}
.ordIn{margin:16px;background:#fff;border-radius:18px;padding:24px 18px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;box-shadow:0 1px 0 rgba(0,0,0,.04)}
.ordInI{width:56px;height:56px;border-radius:16px;background:var(--soft);display:flex;align-items:center;justify-content:center}.ordInI svg{width:28px;height:28px;color:var(--brand)}
.ordIn b{font-size:17px;color:var(--ink)}.ordIn p{margin:0;font-size:13.5px;line-height:1.5;color:var(--mute)}
.ordIn .btn{width:100%;margin-top:8px}.ordIn small{font-size:12px;color:var(--mute)}
.ordL{margin:0 16px;background:#fff;border-radius:16px;overflow:hidden}
.acctCard{display:flex;align-items:center;gap:12px;width:calc(100% - 32px);margin:14px 16px 0;padding:14px;border:0;border-radius:16px;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.04);font:inherit;text-align:left;color:#18141d;cursor:pointer}.acctAv{width:42px;height:42px;border-radius:21px;background:#ca0914;color:#fff;font-weight:800;font-size:18px;display:grid;place-items:center;flex:none}.acctM{flex:1;display:flex;flex-direction:column;gap:2px}.acctM b{font-size:15px}.acctM small{font-size:12.5px;color:#5f5866}.acctCard>.ic{width:18px;height:18px;color:#8e8692}.ptSi{border:1px solid #ca0914;background:#fff;color:#ca0914;font:inherit;font-weight:700;font-size:13px;border-radius:9px;height:34px;padding:0 12px;flex:none}
.ordHi{margin:16px 16px 10px;font-size:13px;line-height:18px;color:var(--mute)}
.ordList{margin:0 16px 14px;display:flex;flex-direction:column;gap:10px}
.ordC{width:100%;display:flex;align-items:center;gap:12px;padding:12px;background:#fff;border-radius:14px;text-align:left;border:1px solid var(--line)}
.ordC:active{opacity:.7}.ordC>img,.ordPh{width:56px;height:56px;border-radius:10px;object-fit:cover;background:#f3f1f4;flex:none;display:flex;align-items:center;justify-content:center}
.ordPh svg{width:24px;height:24px;color:#8a828d}.ordC>svg:last-child{width:16px;height:16px;color:#8a828d;flex:none}
.ordM{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.ordTop{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ordTop b{font-size:14px;line-height:18px;color:var(--ink)}.ordIt{font-size:13px;line-height:17px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ordIt i{font-style:normal;color:var(--mute)}
.ordM small{font-size:12px;line-height:16px;color:var(--mute)}
.ordS{font-style:normal;font-size:11px;line-height:14px;font-weight:600;padding:3px 8px;border-radius:999px;white-space:nowrap;background:#fff1c9;color:#7a4b00}
.ordS.d{background:#e4f5ea;color:#14532d}.ordS.s{background:#fff1c9;color:#7a4b00}.ordS.x{background:#ffe1dc;color:#9b1c1c}
.ordL button{width:100%;display:flex;align-items:center;gap:12px;padding:14px;text-align:left;border-top:1px solid var(--line)}.ordL button:first-child{border-top:0}
.ordL button>svg:first-child{width:22px;height:22px;color:var(--brand);flex:none}.ordL button>svg:last-child{width:16px;height:16px;color:#8a828d}
.ordL span{flex:1;display:flex;flex-direction:column}.ordL b{font-size:14px;color:var(--ink)}.ordL small{font-size:12px;color:var(--mute)}
.refSoon{font-size:13px!important;letter-spacing:0!important}
.tiers{display:flex!important;overflow-x:auto;scrollbar-width:none;margin-right:-16px!important;padding-right:16px;scroll-snap-type:x proximity}.tiers::-webkit-scrollbar{display:none}
.tiers button{flex:0 0 104px;scroll-snap-align:start}
.tiers button>b{font-size:24px!important}.tiers button>small{font-size:9px!important}
.qb.qbT .qbS s,.priceBox s,.pdp .big s{color:#6f6874!important}.qb.qbT .qbS em.n{color:#6f6874!important}
</style>"""
must('</head>', APPCSS + '\n</head>')

# 6. scale the 390px design to the screen, real safe areas
must("function fit(){const ph=document.getElementById('phone');const box=ph.parentElement;const w=Math.min(box.clientWidth||410,innerWidth-24);const sc=Math.min(1,w/410,(innerHeight-32)/864>0.55?(innerHeight-32)/864:1);ph.style.transform=`scale(${sc})`;ph.style.marginBottom=`${(sc-1)*864}px`;ph.style.marginLeft=ph.style.marginRight=`${(sc-1)*205}px`}",
     "function fit(){if(/Android/i.test(navigator.userAgent))document.documentElement.classList.add('and');const ph=document.getElementById('phone');const W=innerWidth||390;const z=window.__ZOOMF||0.9;ph.style.zoom=z;ph.style.height=((innerHeight||844)/z)+'px';const st=document.documentElement.style;st.setProperty('--lw',(W/z)+'px');const ins=window.__INSETS||{top:47,bottom:22};st.setProperty('--sat',(ins.top/z)+'px');st.setProperty('--sab',Math.max(8,ins.bottom/z)+'px')}")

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
   var sn=(window.STORE&&window.STORE.name)||'',sd=(window.STORE&&window.STORE.domain)||location.host;__post({t:'share',text:(p?p.n+' at '+sn+': ':sn+': ')+'https://'+sd+'/search?q='+encodeURIComponent(p?p.n:'')});return}
 },true);
})();
(function(){
 /* Live catalogue: the store's public product list, same origin as the app page (maxsmile.in). Adds every product the bundle doesn't have, so search and product pages cover the whole store. */
 function norm(t){return String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
  var gid=function(g){return +String(g||'').replace(/\D/g,'')};var esc=function(t){return String(t||'').replace(/[&<>]/g,function(c){return c==='&'?'&amp;':c==='<'?'&lt;':'&gt;'})};
  /* Storefront API (public token from the app): only products that are for sale, 100 at a time with cursors, light fields */
  function sfMap(n){return {id:gid(n.id),title:n.title,handle:n.handle,product_type:n.productType,tags:n.tags||[],
      body_html:'<p>'+esc(n.description).replace(/\s*\n+\s*/g,'</p><p>')+'</p>',
      options:(n.options||[]).map(function(o){return {name:o.name,values:(o.optionValues||[]).map(function(v){return v.name})}}),
      images:(function(a){/* sharp first: the first picture at least 480px wide leads, else the widest */a=a.filter(function(i){return i&&i.url});var b=-1;for(var q=0;q<a.length;q++)if((a[q].width||0)>=480){b=q;break}if(b<0){var mw=-1;a.forEach(function(i,q){if((i.width||0)>mw){mw=i.width||0;b=q}})}if(b>0)a.unshift(a.splice(b,1)[0]);return a.map(function(i){return {src:i.url,w:i.width||0}})})((n.images&&n.images.nodes)||[]),
      variants:((n.variants&&n.variants.nodes)||[]).map(function(v){return {id:gid(v.id),title:v.title,available:!!v.availableForSale,price:v.price&&v.price.amount,compare_at_price:v.compareAtPrice&&v.compareAtPrice.amount}})}}
  var NF='id handle title productType tags description(truncateAt:900) options{name optionValues{name}} images(first:6){nodes{url width}} variants(first:40){nodes{id title availableForSale price{amount} compareAtPrice{amount}}}';
  /* one product by its handle, through the Storefront API (used when a link opens a product the app has not loaded yet) */
  window.__sfOne=function(h){return fetch('/api/'+(window.__SFV||'2026-10')+'/graphql.json',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Shopify-Storefront-Access-Token':window.__SFT},body:JSON.stringify({query:'query($h:String!){product(handle:$h){'+NF+'}}',variables:{h:h}})}).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(j){var n=j&&j.data&&j.data.product;if(!n)return null;var x=sfMap(n);return window.__liveReg?window.__liveReg(x):null})};
  /* one collection, 60 at a time, through the light Storefront API (far smaller than products.json) */
  window.__sfCol=function(h,c,nf,cid){var all=h==='all'||h==='all-products';var q=all?'query($c:String){products(first:60,after:$c,query:"available_for_sale:true",sortKey:BEST_SELLING){pageInfo{hasNextPage endCursor} nodes{'+NF+'}}}':'query($h:String!,$c:String){collection(handle:$h){products(first:60,after:$c'+(nf?'':',filters:[{available:true}]')+'){pageInfo{hasNextPage endCursor} nodes{'+NF+'}}}}';
   return fetch('/api/'+(window.__SFV||'2026-10')+'/graphql.json',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Shopify-Storefront-Access-Token':window.__SFT},body:JSON.stringify({query:q,variables:all?{c:c||null}:{h:h,c:c||null}})})
   .then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(j){if(j&&j.errors&&!nf&&!all)return window.__sfCol(h,c,1,cid);var d=j&&j.data&&(all?(j.data.products?{products:j.data.products}:null):j.data.collection);if(!d)return {ks:[],next:null,none:1};var ks=[];
    d.products.nodes.forEach(function(n){var x=sfMap(n);if(!x.title||!x.images.length||!x.variants.some(function(v){return v.available}))return;var kk=window.__liveReg&&window.__liveReg(x,cid);if(kk){(window.__IW=window.__IW||{})[kk]=x.images[0].w||0;ks.push(kk)}});
    return {ks:ks,next:d.products.pageInfo.hasNextPage?d.products.pageInfo.endCursor:null}})};
 function load(){if(typeof P==='undefined'||location.protocol!=='https:')return;var have={};Object.keys(P).forEach(function(k){have[norm(P[k].n)]=1});
  window.__IMG=window.__IMG||{};var added=0,page=1;
  function next(){fetch('/products.json?limit=250&page='+page,{credentials:'omit'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){var ps=(j&&j.products)||[];
    ps.forEach(function(x){if(!x||!x.title||have[norm(x.title)])return;if(window.__liveReg){var kk=window.__liveReg(x);if(kk){have[norm(x.title)]=1;added++}return}var v=(x.variants||[])[0]||{};var pr=Math.round(+v.price||0);if(!pr)return;
     var k='s'+x.id;var im=(x.images||[])[0];if(!im)return;have[norm(x.title)]=1;
     P[k]={n:x.title,p:pr,m:Math.max(pr,Math.round(+v.compare_at_price||pr)),c:'',t:'',h:x.handle,vid:v.id,oos:!(x.variants||[]).some(function(z){return z.available})};
     var u=im.src;window.__IMG['img/'+k+'.jpg']=u+(u.indexOf('?')<0?'?':'&')+'width=600';added++});
    window.__LIVE={count:Object.keys(P).length,added:added,pages:page};__post({t:'catalog',count:Object.keys(P).length,added:added});
    if(ps.length===250&&page<80){page++;setTimeout(next,120)}else if(typeof S!=='undefined'&&S.scr==='search'){var l=document.getElementById('sRes');if(l&&typeof sResults==='function')l.innerHTML=sResults()}
   }).catch(function(){window.__LIVE={count:Object.keys(P).length,added:added,pages:page,error:1};__post({t:'catalog',error:1,added:added})})}
  var SQ='query($c:String){products(first:100,after:$c,sortKey:CREATED_AT,reverse:true){pageInfo{hasNextPage endCursor} nodes{id handle title productType tags description(truncateAt:900) options{name optionValues{name}} images(first:6){nodes{url width}} variants(first:40){nodes{id title availableForSale price{amount} compareAtPrice{amount}}}}}}';
  var sfN=0,sfPage=0,sfNew=[],sfOos=0,sfNoImg=0,sfDup=0;
  function sf(c){sfPage++;fetch('/api/'+(window.__SFV||'2026-10')+'/graphql.json',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Shopify-Storefront-Access-Token':window.__SFT},body:JSON.stringify({query:SQ,variables:{c:c||null}})})
   .then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(j){var d=j&&j.data&&j.data.products;if(!d)throw 'nodata';
    d.nodes.forEach(function(n){sfN++;var x=sfMap(n);
     if(!x.title)return;if(!x.variants.some(function(v){return v.available})){sfOos++;return}if(!x.images.length){sfNoImg++;return}if(have[norm(x.title)]===1&&!P['s'+x.id]){sfDup++;return}var pre=!!P['s'+x.id];var kk=window.__liveReg&&window.__liveReg(x);if(kk)(window.__IW=window.__IW||{})[kk]=x.images[0].w||0;if(kk&&!pre){added++;if(sfNew.length<60)sfNew.push(kk)}});
    window.__SFNEW=sfNew;var lv=Object.keys(P).filter(function(k){return P[k].live&&!P[k].oos}).length;window.__LIVE={count:Object.keys(P).length,live:lv,added:added,pages:sfPage,src:'sf',seen:sfN,oos:sfOos,noimg:sfNoImg,dup:sfDup,done:!d.pageInfo.hasNextPage};
    __post({t:'catalog',count:Object.keys(P).length,live:lv,added:added,seen:sfN,pages:sfPage,src:'sf',oos:sfOos,noimg:sfNoImg,dup:sfDup,done:!d.pageInfo.hasNextPage});
    if(sfPage===1&&typeof S!=='undefined'&&S.scr==='home'&&typeof render==='function')try{render(false)}catch(e){}     if((sfPage===3||sfPage===12||!d.pageInfo.hasNextPage)&&window.__liveRefill)try{window.__liveRefill()}catch(e){}
    if(d.pageInfo.hasNextPage&&sfPage<200)setTimeout(function(){sf(d.pageInfo.endCursor)},60);else if(typeof S!=='undefined'&&S.scr==='search'){var l=document.getElementById('sRes');if(l&&typeof sResults==='function')l.innerHTML=sResults()}
   }).catch(function(e){__post({t:'catalog',error:String(e).slice(0,40),src:'sf',pages:sfPage,count:Object.keys(P).length});if(sfPage<=1)next()})}
  if(window.__SFT)sf(null);else next()}
 var started=0;function go1(){if(started||window.__noCat)return;started=1;load()}window.__catLoad=go1;if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(go1,3500)});else setTimeout(go1,3500);
})();
(function(){
 /* Per-product videos and A+ images, read live from the product's own fields in Shopify admin */
 var C={},cur=null;
 function ytId(u){u=String(u||'').trim();var m=u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/|v\/))([A-Za-z0-9_-]{11})/);return m?m[1]:(/^[A-Za-z0-9_-]{11}$/.test(u)?u:null)}
 function shuf(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a}
 function esc(t){return String(t||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
 function get(h){return fetch('/api/'+(window.__SFV||'2026-10')+'/graphql.json',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Shopify-Storefront-Access-Token':window.__SFT},
   body:JSON.stringify({query:'query($h:String!){product(handle:$h){dh:descriptionHtml v:metafield(namespace:"custom",key:"product_videos"){value} a:metafield(namespace:"custom",key:"aplus_images"){references(first:30){nodes{... on MediaImage{image{url width height altText}}}}}}}',variables:{h:h}})})
  .then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(j){var p=j&&j.data&&j.data.product;var out={v:[],a:[],dh:''};if(!p)return out;out.dh=typeof p.dh==='string'?p.dh:'';var v=[];try{v=JSON.parse((p.v&&p.v.value)||'[]')}catch(e){}
   (Array.isArray(v)?v:[]).forEach(function(u){var id=ytId(u);if(id&&out.v.indexOf(id)<0)out.v.push(id)});
   out.a=((p.a&&p.a.references&&p.a.references.nodes)||[]).map(function(n){return n&&n.image}).filter(function(im){return im&&im.url&&(im.width||0)>=600});return out})}
 function hd(e){var u='https://i.ytimg.com/vi/'+e.id+'/maxresdefault.jpg';var t=new Image();t.onload=function(){if(t.naturalWidth>=1000){e.th=u;var a=document.querySelectorAll('img[data-pvth="'+e.id+'"]');for(var i=0;i<a.length;i++)a[i].src=u}};t.src=u}
 function apply(k){var d=C[k];if(typeof VID==='undefined'||!d)return;for(var i=VID.length-1;i>=0;i--)if(VID[i].pv===k)VID.splice(i,1);
  var nm=(P[k]&&P[k].n)||'';d.ent=shuf(d.v).map(function(id){return {id:id,ks:[k],k:k,t:nm,v:'New',src:'yt',th:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',pv:k}});
  for(var i=d.ent.length-1;i>=0;i--)VID.unshift(d.ent[i]);d.ent.forEach(hd)}
 window.__pdx=function(k){var d=C[k];if(!d)return '';var h='';
  if(d.ent&&d.ent.length)h+='<div class="box pvB"><h5>Watch it in action</h5><div class="pvRow">'+d.ent.map(function(e,i){return '<button class="pvT" data-pvgo="'+k+'" data-pvi="'+i+'" aria-label="Play video '+(i+1)+'"><img data-pvth="'+e.id+'" src="'+e.th+'" alt="" loading="lazy"><span class="pvP">'+(typeof ic==='function'?ic('play'):'')+'</span>'+(d.ent.length>1?'<span class="pvN">'+(i+1)+' of '+d.ent.length+'</span>':'')+'</button>'}).join('')+'</div></div>';
  if(d.a.length){var w=Math.min(1080,Math.ceil((window.innerWidth||390)*(window.devicePixelRatio||2)))>760?1080:720;
   h+='<div class="apl">'+d.a.map(function(im,i){return '<img src="'+esc(im.url+(im.url.indexOf('?')<0?'?':'&')+'width='+w)+'" alt="'+esc(im.altText)+'" width="'+(im.width||1080)+'" height="'+(im.height||1350)+'"'+(i>1?' loading="lazy"':'')+'>'}).join('')+'</div>'}
  return h};
 function rr(k,f){var d=C[k];if(d&&(f||d.v.length||d.a.length)&&typeof S!=='undefined'&&S.scr==='prod'&&S.prod===k&&typeof render==='function')try{render(false)}catch(e){}}
 function hh(k){var p=(window.P||{})[k];if(p&&p.h)return p.h;var v=window.__VID&&Object.prototype.hasOwnProperty.call(window.__VID,k)?window.__VID[k]:null;return v&&typeof v.h==='string'?v.h:''}
 function open(k){var p=(window.P||{})[k],h=hh(k);if(!p||!h||!window.__SFT){__post({t:'pdx',k:String(k).slice(0,40),why:!p?'noP':!h?'noH':'noSFT'});return}
  if(C[k]&&C[k].done){apply(k);rr(k);return}
  if(C[k])return;C[k]={v:[],a:[],busy:1};
  get(h).then(function(d){C[k]={v:d.v,a:d.a,done:1};var dx=false;try{dx=!!(p.live&&d.dh&&window.__DXset&&window.__DXset(k,d.dh))}catch(_){}apply(k);__post({t:'pdx',k:String(k).slice(0,40),v:d.v.length,a:d.a.length,dx:dx,h:document.querySelectorAll('.pvB,.apl').length});setTimeout(function(){__post({t:'pdx',k:String(k).slice(0,40),late:document.querySelectorAll('.pvB,.apl').length,scr:typeof S!=='undefined'?S.scr+':'+S.prod:''})},1500);try{console.log('[pdx] '+h+' videos='+d.v.length+' aplus='+d.a.length+' dx='+dx)}catch(_){}rr(k,dx)}).catch(function(e){var m=String(e&&e.message||e).slice(0,80);__post({t:'pdx',k:String(k).slice(0,40),why:'fail '+m});try{console.log('[pdx] fail '+m)}catch(_){}delete C[k]})}
 function watch(){if(typeof S==='undefined')return;if(S.scr!=='videos'&&S.scr!=='prod')S.pvFront=null;
  if(S.scr==='prod'&&S.prod){if(cur!==S.prod){cur=S.prod;open(cur)}}else if(S.scr!=='videos')cur=null}
 document.addEventListener('click',function(e){if(typeof S==='undefined')return;var t=e.target.closest&&e.target.closest('[data-pvgo],.vSlide[data-vid]');if(!t)return;
  var k=t.getAttribute('data-pvgo')||t.getAttribute('data-vid');var d=C[k];if(!d||!d.ent||!d.ent.length)return;
  e.preventDefault();e.stopImmediatePropagation();var i=+(t.getAttribute('data-pvi')||0);var f=d.ent.slice(i).concat(d.ent.slice(0,i));S.pvFront=f;S.vi=VID.indexOf(f[0]);if(typeof go==='function')go('videos')},true);
 document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('app');if(a)new MutationObserver(function(){watch()}).observe(a,{childList:true});setTimeout(watch,0);setInterval(watch,700)});
})();
(function(){
 /* Real checkout: hand the cart to the store's own checkout (the same one the website uses), opened by the app in a secure sheet. */
 function lines(only){var c=(typeof S!=='undefined'&&S.cart)||{},out=[],ks=only?[only]:Object.keys(c);
  ks.forEach(function(k){var q=only?Math.max(c[k]||0,(S&&S.scr==='prod'&&S.qb)||1):c[k];var p=(window.P||{})[k]||{};var m=(window.__VID||{})[k]||{};var v=m.v||p.vid;if(q>0&&v)out.push({id:+v,quantity:Math.min(q,10),h:m.h||p.h||''})});return out}
 document.addEventListener('click',function(e){if(!window.ReactNativeWebView)return;
  var f=e.target.closest&&(e.target.closest('[data-fast]')||e.target.closest('[data-buy]')||e.target.closest('[data-place]'));if(!f)return;
  e.preventDefault();e.stopImmediatePropagation();var only=f.getAttribute('data-buy');if(only){S.cart[only]=Math.max(S.cart[only]||0,(S.scr==='prod'&&S.qb)||1);if(typeof render==='function')render()}
  var ls=lines(only);if(!ls.length){var ck=only?[only]:Object.keys((S&&S.cart)||{}).filter(function(k){return S.cart[k]>0});if(typeof toast==='function')toast(ck.length?'This item can\'t be ordered right now. Please try another.':'Your cart is empty');return}
  var A=window.__ACCT||{},pts=!only&&A.cs&&S.useP&&PBAL()>0&&(window.__ptsBase||0)>=PTS.minOrder?1:0;
  __post({t:'checkout',lines:ls.map(function(x){return {id:x.id,quantity:x.quantity,h:x.h}}),handle:ls[0].h,dc:(window.__dcProbe||(window.__firstCodeFor&&window.__firstCodeFor())||''),pts:pts,total:pts?Math.round(window.__ptsBase):0})},true);

 function sharp(){try{var w=document.querySelector('.pdTop [data-w]');if(!w)return;var k=w.getAttribute('data-w');var m=(window.__VID||{})[k];if(!m||!m.i)return;var g=document.querySelector('#gal > img');if(!g||g.dataset.hd)return;g.dataset.hd=1;var u=m.i+(m.i.indexOf('?')<0?'?':'&')+'width=1200';var t=new Image();t.onload=function(){g.src=u};t.src=u}catch(e){}}
 document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('app');if(a)new MutationObserver(function(){requestAnimationFrame(sharp)}).observe(a,{childList:true,subtree:true})});

 function pv(){if(!window.__PREVIEW||document.querySelector('.pvBtn')||typeof TH==='undefined')return;var b=document.createElement('button');b.className='pvBtn';b.textContent='Theme';document.body.appendChild(b);setInterval(function(){try{b.style.display=(typeof S!=='undefined'&&S.scr==='home')?'':'none'}catch(e){}},400);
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
PFACTS = json.load(open(os.path.join(HERE, 'product-facts.json')))
s = s.replace(BRIDGE, '<script>window.__PF=' + json.dumps(PFACTS, sort_keys=True).replace('</', '<\\/') + ';</script>\n' + BRIDGE, 1)
s = s.replace(BRIDGE, '<script>window.__IMG=' + json.dumps(imgmap, sort_keys=True) + ';</script>\n' + BRIDGE, 1)

# product questions 15 Dec: a shopper's question reaches the store. It is posted to the store's own
# Shopify contact form (Shopify emails it to the support inbox, free). If the post is refused or
# challenged (bot check), the shopper's email app opens with the question to the support address.
# The success message shows only when the store's form reports contact_posted=true.
must('<div class="qaAsk"><input id="qaIn" class="qaIn" placeholder="Ask about size, use or delivery" aria-label="Your question" maxlength="200"><button data-qaask="${k}">Ask</button></div></div>',
     '<div class="qaAsk qaAsk2"><input id="qaIn" class="qaIn" placeholder="Ask about size, use or delivery" aria-label="Your question" maxlength="300"><div class="qaRow"><input id="qaWho" class="qaIn" placeholder="Your email or mobile, for our reply" aria-label="Your email or mobile number" maxlength="80" autocomplete="email"><button data-qaask="${k}">Ask</button></div><p id="qaNote" class="qaNote" role="status" aria-live="polite"></p></div></div>')
must('No questions yet. Ask one and the MaxSmile team will answer here.', 'No questions yet. Ask one and we will reply by email or phone.')
must("if(t.dataset.qaask){const el=document.getElementById('qaIn');const q=(el&&el.value||'').trim();if(q.length<5){toast('Please type your question');return}QAQ.push({k:t.dataset.qaask,q:q.slice(0,200)});el.value='';toast('Thanks. The MaxSmile team will answer here soon');return}",
     "if(t.dataset.qaask){const el=document.getElementById('qaIn'),wh=document.getElementById('qaWho');if(window.__askQ)__askQ(t.dataset.qaask,el&&el.value,wh&&wh.value);return}")
must('</head>', '<style>.qaAsk2{flex-direction:column}.qaRow{display:flex;gap:8px}.qaRow .qaIn{flex:1}.qaAsk button:disabled{opacity:.55}'
     '.qaNote{margin:0;font-size:12.5px;line-height:1.4;color:#5c5560}.qaNote:empty{display:none}.qaNote.ok{color:#0a7a3d;font-weight:600}</style>\n</head>')
QASCRIPT = r"""<script>
window.__qaWho=function(v){v=String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,80);if(!v)return null;if(/^[^\s@<>"'(),;:\\\[\]]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i.test(v))return {email:v};var d=v.replace(/[\s().-]/g,'');if(/^(?:\+?91|0)?[6-9]\d{9}$/.test(d))return {phone:'+91'+d.slice(-10)};return null};
window.__qaMail=function(to,name,url,q,c){var body='Product: '+name+'\nLink: '+url+'\n\nQuestion: '+q+(c?'\n\nReply to: '+(c.email||c.phone):'');return 'mailto:'+to+'?subject='+encodeURIComponent(('Question about '+name).slice(0,120))+'&body='+encodeURIComponent(body)};
(function(){
 /* Product questions go to the store's own contact form; a refused or challenged post opens the shopper's email app instead. */
 var busy=0,last=0;
 function clean(v,n){return String(v==null?'':v).replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n)}
 function dom(){var d=window.STORE&&STORE.domain;return /^[a-z0-9.-]+$/.test(String(d||''))?d:'maxsmile.in'}
 function link(k){var p=(window.P||{})[k]||{},m=(window.__VID||{})[k]||{},h=String(m.h||p.h||'');
  return (window.__HOK&&__HOK.test(h))?'https://'+dom()+'/products/'+encodeURIComponent(h):'https://'+dom()+'/search?q='+encodeURIComponent(__ux(p.n||''))}
 function say(t,ok){var n=document.getElementById('qaNote');if(n){n.textContent=t;n.className='qaNote'+(ok?' ok':'')}if(typeof toast==='function')toast(t)}
 function openMail(u){if(window.ReactNativeWebView)__post({t:'open',url:u});else{try{window.open(u,'_blank')}catch(e){}}}
 window.__askQ=function(k,qRaw,cRaw){
  if(busy)return;var p=(window.P||{})[k];if(!p)return;
  var q=clean(qRaw,300);if(q.length<10){say('Please write a little more so we can answer it.');return}
  if(/https?:\/\/|www\./i.test(q)){say('Please leave out links.');return}
  var c=__qaWho(cRaw);if(!c){say('Add your email or 10-digit mobile number so we can reply.');return}
  if(Date.now()-last<20000){say('Please wait a few seconds before asking again.');return}
  var name=clean(__ux(p.n),150),url=link(k);
  var f=new URLSearchParams();f.append('form_type','contact');f.append('utf8','✓');
  if(c.email)f.append('contact[email]',c.email);if(c.phone)f.append('contact[phone]',c.phone);
  f.append('contact[body]','Product question from the MaxSmile app\nProduct: '+name+'\nLink: '+url+'\nQuestion: '+q+(c.phone?'\nReply on: '+c.phone:''));
  busy=1;last=Date.now();var btn=document.querySelector('[data-qaask]');if(btn)btn.disabled=true;
  var ac=window.AbortController?new AbortController():null,tm=setTimeout(function(){if(ac)ac.abort()},15000);
  function done(){clearTimeout(tm);busy=0;var b=document.querySelector('[data-qaask]');if(b)b.disabled=false}
  fetch('/contact',{method:'POST',body:f,credentials:'same-origin',redirect:'follow',signal:ac?ac.signal:undefined})
   .then(function(r){var u=String(r.url||'');if(!(r.ok&&r.redirected&&/[?&]contact_posted=true(?:[&#]|$)/.test(u)&&!/\/challenge/.test(u)))throw 0;
    var a=document.getElementById('qaIn');if(a)a.value='';
    say(c.email?'Question sent. We reply by email.':'Question sent. We will reply on your mobile.',1)})
   .catch(function(){openMail(__qaMail('support@'+dom(),name,url,q,c));say('We could not send it from here, so your email app is opening with your question. Press Send there to reach us.')})
   .then(done,done)};
})();
</script>"""
must('<script>\n{', QASCRIPT + '\n<script>\n{')

# App settings 15 Dec: theme, banners, home sections and festival dates from Shopify admin
# (metaobjects app_settings, app_banner, app_home_section, app_festival; see src/lib/appSettings.ts).
# The app checks and escapes every value, then passes it in window.__APPSET (before the page runs)
# or window.__applySet(...) (later). The page checks it all again here. With no settings, nothing
# changes: the built-in calendar (RAWS), the design's banners and the default section order stay.
SETFN = r"""window.__cleanSet=function(r,thk,hlk){var o={ov:null,first:false,own:false,bn:[],hl:null,fest:[]};if(!r||typeof r!=='object'||r.v!==1)return o;var D=/^\d{4}-\d{2}-\d{2}$/,K=/^[a-z]{2,14}$/,H=/^(?!__proto__$)[\p{L}\p{N}_-]{1,255}$/u,Q=/^[\p{L}\p{N} -]{1,40}$/u,IM=/^https:\/\/cdn\.shopify\.com\/[^\s"'<>()\\`]+$/;var dt=function(v){return typeof v==='string'&&D.test(v)?v:''};var key=function(v){return typeof v==='string'&&K.test(v)&&thk.indexOf(v)>=0?v:''};var tx=function(v,n){if(typeof v!=='string')return '';v=v.replace(/&#(\d{1,7});/g,function(m,c){c=+c;return c>0&&c<1114112?String.fromCodePoint(c):''});return Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,' ').replace(/\s+/g,' ').trim()).slice(0,n).join('').replace(/[&<>"'`]/g,function(c){return '&#'+c.charCodeAt(0)+';'})};var ar=function(v,n){return Array.isArray(v)?v.slice(0,n).filter(function(x){return x&&typeof x==='object'}):[]};if(r.ov&&typeof r.ov==='object'&&key(r.ov.k))o.ov={k:r.ov.k,u:dt(r.ov.u)};o.first=r.first===true;o.own=r.own===true;ar(r.bn,20).forEach(function(b){var t=tx(b.t,40),im=typeof b.img==='string'&&b.img.length<600&&IM.test(b.img)?b.img:'';if(!t&&!im)return;var on=b.on==='all'?'all':key(b.on);if(!on)return;var f=dt(b.f),e=dt(b.e);if(f&&e&&e<f)return;var lk=null,L=b.lk;if(L&&typeof L==='object'&&typeof L.v==='string'){if((L.y==='p'||L.y==='c')&&H.test(L.v))lk={y:L.y,v:L.v};else if(L.y==='t'&&key(L.v))lk={y:'t',v:L.v};else if(L.y==='q'&&Q.test(L.v))lk={y:'q',v:L.v}}o.bn.push({t:t,s:tx(b.s,90),c:tx(b.c,18),img:im,lk:lk,on:on,f:f,e:e})});var hl=ar(r.hl,60).filter(function(x){return typeof x.k==='string'&&hlk.indexOf(x.k)>=0});if(hl.length){var m={};hl.forEach(function(x){if(!m[x.k])m[x.k]={sh:x.sh!==false,o:(typeof x.o==='number'&&Math.floor(x.o)===x.o&&x.o>=0&&x.o<=9999)?x.o:-1}});o.hl=hlk.map(function(k,i){var x=m[k];return {k:k,i:i,o:x&&x.o>=0?x.o:(i+1)*10,sh:x?x.sh:true}}).sort(function(a,b){return a.o-b.o||a.i-b.i}).filter(function(x){return x.sh}).map(function(x){return x.k});o.hl=['cats','hero'].filter(function(k){return o.hl.indexOf(k)>=0}).concat(o.hl.filter(function(k){return k!=='cats'&&k!=='hero'}));if(!o.hl.length)o.hl=null}var seen={};ar(r.fest,120).forEach(function(x){var k=key(x.k),d=dt(x.d);if(!k||!d||seen[k+':'+d.slice(0,4)])return;seen[k+':'+d.slice(0,4)]=1;var s=dt(x.s),e=dt(x.e);o.fest.push({k:k,d:d,l:tx(x.l,40),s:s&&s<=d?s:'',e:e&&e>=d?e:'',sh:x.sh!==false})});return o};
window.__mergeFest=function(raws,ex){var t={};ex.forEach(function(e){t[e.k+':'+e.d.slice(0,4)]=1});var out=raws.filter(function(r){return !t[r[0]+':'+String(r[1]).slice(0,4)]});ex.forEach(function(e){if(e.sh)out.push([e.k,e.d,e.l||e.d,e.s||null,e.e||null])});return out.sort(function(a,b){return a[1]<b[1]?-1:a[1]>b[1]?1:0})};
window.__setBn=function(th){var c=window.__SET;if(!c||!c.bn.length)return [];var n=simNow(),t=n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');return c.bn.filter(function(b){return (b.on==='all'||b.on===th)&&(!b.f||b.f<=t)&&(!b.e||t<=b.e)})};
window.__bnU=function(b,i,g,th){g=g||['#ca0914','#8a0614'];var tt=b.t||b.s,mo='';if(!b.img){try{if(th&&TH[th]&&TH[th].mo)mo='<span class="bnUM" aria-hidden="true">'+motif(th,104)+'</span>'}catch(e){}mo='<span class="bxRing" aria-hidden="true"></span>'+mo}return '<div class="bn bnX bnU'+(b.img?' bnUI':'')+(tt?' bnUT':'')+'" data-sbn="'+i+'" role="button" tabindex="0" aria-label="'+(tt||'Offer')+'" style="--bg:linear-gradient(125deg,'+g[0]+' 0%,'+g[1]+' 100%)">'+(b.img?'<img class="bnUP" src="'+b.img+(b.img.indexOf('?')<0?'?':'&')+'width=900" alt="" decoding="async">':mo)+(tt?'<div class="bxT">'+(b.t?'<h3>'+b.t+'</h3>':'')+(b.s?'<p>'+b.s+'</p>':'')+(b.lk?'<span class="cta">'+(b.c||'Shop now')+ic('chev')+'</span>':'')+'</div>':'')+'</div>'};
window.__cleanCtl=function(r){if(!r||typeof r!=='object')return null;var B=['WELCOME','COMEBACK'].map(function(w){return w+'10'}),CO=/^[A-Z0-9-]{4,40}$/,H=/^(?!__proto__$)[a-z0-9][a-z0-9-]{0,99}$/,CI=/^[a-z]{2,20}$/;var n=function(v,a,b){return typeof v==='number'&&v%1===0&&v>=a&&v<=b?v:null};var tx=function(v,m){if(typeof v!=='string')return '';return Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,' ').replace(/\s+/g,' ').trim()).slice(0,m).join('').replace(/[&<>"'`]/g,function(c){return '&#'+c.charCodeAt(0)+';'})};var o={fo:typeof r.fo==='boolean'?r.fo:null,fa:n(r.fa,1,1000),fs:n(r.fs,0,100000),sf:n(r.sf,0,1000),pay:null,cp:null,best:typeof r.best==='string'&&H.test(r.best)?r.best:'',deals:typeof r.deals==='string'&&H.test(r.deals)?r.deals:'',cats:null};if(o.fo&&o.fa===null)o.fo=null;if(Array.isArray(r.pay))o.pay=r.pay.slice(0,6).filter(function(x){return Array.isArray(x)&&tx(x[0],20)&&n(x[1],0,1000)!==null}).map(function(x){return [tx(x[0],20),x[1]]});if(Array.isArray(r.cp))o.cp=r.cp.slice(0,6).filter(function(x){return Array.isArray(x)&&typeof x[0]==='string'&&CO.test(x[0])&&B.indexOf(x[0])<0&&tx(x[1],60)}).map(function(x){return [x[0],tx(x[1],60)]});if(Array.isArray(r.cats))o.cats=r.cats.slice(0,40).filter(function(x){return Array.isArray(x)&&typeof x[0]==='string'&&CI.test(x[0])}).map(function(x){return [x[0],x[1]!==false]});return o};
window.__base=window.__base||{fa:APPFIRST,fs:FREESHIP,sf:SHIPFEE,pay:PAYOFF.slice(),off:OFFERS.slice(),cp:COUPONS.slice(),cats:CATS.slice(),best:SC.bestsellers,deals:SC.deals,rows:JSON.stringify((SC.tabs&&SC.tabs.default&&SC.tabs.default.rows)||[])};
window.__applyCtl=function(c){var b=window.__base;APPFIRST=c&&c.fa!==null?c.fa:b.fa;FREESHIP=c&&c.fs!==null?c.fs:b.fs;SHIPFEE=c&&c.sf!==null?c.sf:b.sf;var col={'UPI':'#1d1d1b','Credit card':'#1a3d8f','CRED':'#111','Net banking':'#0f6b4f'};PAYOFF=c&&c.pay?c.pay.map(function(x){return [x[0],'\u20b9'+x[1]+' off',col[x[0]]||'#18141d']}):b.pay.slice();COUPONS=c&&c.cp?c.cp.map(function(x){return [x[0],x[1]]}):b.cp.slice();OFFERS=b.off.map(function(x){return x.slice()});if(c){OFFERS[0][0]='\u20b9'+APPFIRST+' off your first app order';var up=PAYOFF.filter(function(x){return x[0]==='UPI'})[0];if(up)OFFERS[1][0]=up[1]+' on UPI';else OFFERS.splice(1,1);var rest=PAYOFF.filter(function(x){return x[0]!=='UPI'});var last=OFFERS[OFFERS.length-1];if(last&&/Pay online/.test(last[0])){if(rest.length)last[1]=rest.map(function(x){return x[1].replace(' off','')+' '+(x[0]==='Credit card'?'card':x[0]==='Net banking'?'net banking':x[0])}).join(', ');else OFFERS.pop()}}var ord=c&&c.cats;var all=b.cats.slice();if(ord){var pos={};ord.forEach(function(x,i){pos[x[0]]=i});all.sort(function(p,q){return (p.id in pos?pos[p.id]:999)-(q.id in pos?pos[q.id]:999)})}CATS.splice.apply(CATS,[0,CATS.length].concat(all));var st=document.getElementById('msCtlCss');if(!st){st=document.createElement('style');st.id='msCtlCss';document.head.appendChild(st)}st.textContent=ord?ord.filter(function(x){return !x[1]}).map(function(x){return '[data-cat="'+x[0]+'"],[data-cat2="'+x[0]+'"]{display:none!important}'}).join(''):'';SC.bestsellers=c&&c.best||b.best;SC.deals=c&&c.deals||b.deals;try{var rows=JSON.parse(b.rows);rows.forEach(function(r){if(r[1]===b.best)r[1]=SC.bestsellers;else if(r[1]===b.deals)r[1]=SC.deals});if(SC.tabs&&SC.tabs.default)SC.tabs.default.rows=rows;if(TABX.default)TABX.default.secs=rows}catch(e){}};
window.__ev=function(n,o){try{__post({t:'ev',n:n,p:o})}catch(e){}};
(function(){var L={first:true,scr:'',prod:'',cart:'{}',sq:'',sqT:0,sqSent:true};
function it(k,q){var p=(typeof P!=='undefined'?P:window.P||{})[k]||{},m=(window.__VID||{})[k]||{},o={item_id:String(m.h||p.h||k).slice(0,100),item_name:String(p.n||'').slice(0,100),item_category:String(p.c||'').slice(0,60),price:+p.p||0};if(q)o.quantity=q;return o}
function cartItems(only){var c=(typeof S!=='undefined'&&S.cart)||{},ks=only?[only]:Object.keys(c),out=[];ks.forEach(function(k){var q=only?Math.max(c[k]||0,(S.scr==='prod'&&S.qb)||1):c[k];if(q>0)out.push(it(k,q))});return out}
function sum(a){return a.reduce(function(t,x){return t+x.price*(x.quantity||1)},0)}
window.__evTick=function(){try{if(typeof S==='undefined')return;var c=JSON.stringify(S.cart||{});
if(L.first){L.first=false;L.cart=c;L.scr=S.scr;L.prod=S.prod||'';L.sq=String(S.sq||'').trim();return}
if(S.scr==='prod'&&S.prod&&(L.scr!=='prod'||L.prod!==S.prod)){var x=it(S.prod);__ev('view_item',{value:x.price,items:[x]})}
if(c!==L.cart){var o={},n=S.cart||{};try{o=JSON.parse(L.cart)}catch(e){}Object.keys(n).forEach(function(k){var d=(n[k]||0)-(o[k]||0);if(d>0){var x=it(k,d);__ev('add_to_cart',{value:x.price*d,items:[x]})}});Object.keys(o).forEach(function(k){var d=(o[k]||0)-(n[k]||0);if(d>0){var x=it(k,d);__ev('remove_from_cart',{value:x.price*d,items:[x]})}});L.cart=c}
if(S.scr==='cart'&&L.scr!=='cart'){var a=cartItems();if(a.length)__ev('view_cart',{value:sum(a),items:a})}
L.scr=S.scr;L.prod=S.prod||'';
var q=String(S.sq||'').trim();if(q!==L.sq){L.sq=q;L.sqT=Date.now();L.sqSent=false}else if(!L.sqSent&&q.length>=2&&Date.now()-L.sqT>1500){L.sqSent=true;__ev('search',{search_term:q.slice(0,100)})}
}catch(e){}};setInterval(window.__evTick,700);
window.addEventListener('click',function(e){try{var f=e.target.closest&&(e.target.closest('[data-fast]')||e.target.closest('[data-buy]'));if(!f)return;var a=cartItems(f.getAttribute('data-buy')||'');if(!a.length)return;var cp=(window.__firstCodeFor&&window.__firstCodeFor())||'';var o={value:sum(a),items:a};if(cp)o.coupon=cp;__ev('begin_checkout',o)}catch(x){}},true);
window.addEventListener('click',function(e){try{var b=e.target.closest&&e.target.closest('[data-sbn]');if(!b)return;var bn=(window.__bnL||[])[+b.dataset.sbn]||{};__ev('select_promotion',{promotion_id:String(bn.id||bn.h||('banner-'+b.dataset.sbn)).slice(0,100),promotion_name:String(bn.t||bn.s||'').slice(0,100),creative_name:'home banner'})}catch(x){}},true);
})();
window.__applySet=function(raw){try{var js=JSON.stringify(raw==null?null:raw);if(js===window.__setJs)return;window.__setJs=js;var c=__cleanSet(raw,Object.keys(TH),HLDEF);c.ctl=raw&&typeof raw==='object'&&raw.v===1?__cleanCtl(raw.ctl):null;try{__applyCtl(c.ctl)}catch(e){}window.__SET=c;window.__FEST=__mergeFest(RAWS,c.fest);SCHED=[];buildSched();S.hl=c.hl||undefined;document.documentElement.classList.toggle('noFirst',!c.first);if(window.__setOn)render(false)}catch(e){}};
document.addEventListener('click',function(e){var t=e.target&&e.target.closest&&e.target.closest('[data-sbn]');var app=document.getElementById('app');if(!t||!app||!app.contains(t))return;e.preventDefault();e.stopPropagation();var b=(window.__bnL||[])[+t.dataset.sbn];if(!b||!b.lk)return;var v=b.lk.v;if(b.lk.y==='p'){if(window.__openH)__openH(v)}else if(b.lk.y==='c'){S.lc={h:v,n:b.t||''};S.lty='';S.lmax=0;S.nn={};go('lcol')}else if(b.lk.y==='t'){if(TH[v]){if(S.scr==='home'&&window.__htab)__htab(v);else{S.htab=v;go('home')}}}else if(b.lk.y==='q'){S.sq=v;go('search')}},true);
if(window.__APPSET)__applySet(window.__APPSET);try{delete window.__APPSET}catch(e){}
"""
must("window.S=S;window.TH=TH;window.render=render;\nrender(true);fit();\n}",
     "window.S=S;window.TH=TH;window.render=render;\n" + SETFN + "render(true);fit();window.__setOn=1;\n}")
# the festival calendar: built-in dates (RAWS) plus the ones added in Shopify admin
must("let SCHED=[];function buildSched(){const L=S.lead||15;SCHED=RAWS.map(",
     "let SCHED=[];function buildSched(){const L=S.lead||15;SCHED=(window.__FEST||RAWS).map(")
# "Theme to show" in Shopify admin wins over the calendar until its end date
must("function autoTheme(now){if(!SCHED.length)buildSched();const t=new Date(now.getFullYear(),now.getMonth(),now.getDate());",
     "function autoTheme(now){if(!SCHED.length)buildSched();const t=new Date(now.getFullYear(),now.getMonth(),now.getDate());"
     "{const o=window.__SET&&__SET.ov;if(o&&TH[o.k]&&(!o.u||t<=new Date(o.u+'T00:00:00')))return o.k}")
# own banners first; "Show only my banners" hides the built-in ones while one of yours is live
must("const L=banners(th&&TH[th]&&TH[th].pal?th:false);",
     "const U=window.__setBn?__setBn(th||'default'):[];window.__bnL=U;const L=U.length&&window.__SET&&__SET.own?[]:banners(th&&TH[th]&&TH[th].pal?th:false);")
must('return `<div class="banners" id="bns">${L.map((b,i)=>{',
     'return `<div class="banners" id="bns">${U.map((b,i)=>__bnU(b,i,BG[i%BG.length],th)).join(\'\')}${L.map((b,i)=>{')
must('<div class="dots" id="dots">${L.map((x,i)=>`<i class="${i===0?\'on\':\'\'}"></i>`).join(\'\')}</div>`};',
     '<div class="dots" id="dots">${U.concat(L).map((x,i)=>`<i class="${i===0?\'on\':\'\'}"></i>`).join(\'\')}</div>`};')
must('</head>', '<style id="appSet">#bns .bn.bnU .bnUP{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;border-radius:inherit}'
     '#bns .bn.bnU .bxT{max-width:72%;z-index:2}#bns .bn.bnUI.bnUT::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;'
     'background:linear-gradient(90deg,rgba(0,0,0,.5),rgba(0,0,0,.12) 62%,rgba(0,0,0,0))}#bns .bn.bnU{cursor:pointer}#bns .bn.bnU .bnUM{position:absolute;right:20px;bottom:18px;z-index:1;opacity:.95;filter:drop-shadow(0 6px 10px rgba(0,0,0,.25))}'
     '.noFirst .appStrip,.noFirst .crStrip,.noFirst .appOff{display:none!important}</style>\n</head>')

# Fresh shopper and saved shopper data 15 Dec. A new shopper starts with an empty cart, wishlist,
# recently viewed list, recent searches and no PIN code; the design's sample orders, sample order
# updates and sample return items are never shown. The shopper's own cart, wishlist, recently viewed,
# recent searches and PIN are kept in localStorage under one versioned key (ms.shopper.v1). Only
# live store products (keys 's<id>' with a store handle) are saved, as handles and quantities; on
# launch each handle is fetched again from /products/<handle>.json and registered through liveReg
# (the same escaping path as window.__openH) before it goes back in the cart, wishlist or list.
# Everything read back is checked; anything else is ignored. window.__addH(handle) adds one of a
# live product to the cart (used by the app's add= deep link for automated phone checks).
must('wish:new Set(["mug","hairoil","carbed","loafers"]),cart:{ship:1,juicer:1,hairoil:1}', 'wish:new Set(),cart:{}')
must('pin:"110017",pinOk:1', 'pin:"",pinOk:1')
must('rv:["inflator","moonlamp","juicer"]', 'rv:[],rs:[]')
# home: the location line is true for a shopper with no PIN, and tapping it opens a PIN box
must("""<div class="loc">${ic('pin','style="width:16px;height:16px"')}${T('Delivering to')} <b>${((edd(S.pin)||{}).loc||'')} ${S.pin}</b>${ic('down','style="width:14px;height:14px"')}</div>""",
     """<div class="loc" data-pined role="button" tabindex="0">${ic('pin','style="width:16px;height:16px"')}${edd(S.pin)?`${T('Delivering to')} <b>${edd(S.pin).loc} ${S.pin}</b>`:`<b>Add your PIN code for delivery dates</b>`}${ic('down','style="width:14px;height:14px"')}</div>${S.pinEd?`<div class="pinChk locPin"><input id="pinIn" inputmode="numeric" maxlength="6" value="${S.pin}" aria-label="PIN code" placeholder="6-digit PIN code"><button data-pinchk>${T('Check')}</button></div>`:''}""")
must("S.pin=v.trim();S.pinOk=1;render();", "S.pin=v.trim();S.pinOk=1;S.pinEd=0;render();")
# cart: no PIN yet means a PIN box, not "Delivering to" and an error line
must("""<div class="addr">${ic('pin')}<div><b>Delivering to ${S.pin}</b><br><span style="color:var(--mute)">Enter your full address at secure checkout</span></div><button data-go="back">Change</button></div>
 ${n?`<div class="cEdd">${ic('truck')}<span>${eddLine(S.pin)}</span></div>`:''}""",
     """<div class="addr">${ic('pin')}<div><b>${edd(S.pin)?'Delivering to '+S.pin:'Delivery address'}</b><br><span style="color:var(--mute)">${edd(S.pin)?'Enter your full address at secure checkout':'Enter your PIN code and address at secure checkout'}</span></div>${edd(S.pin)?'<button data-pined>Change</button>':''}</div>
 ${n?(edd(S.pin)&&!S.pinEd?`<div class="cEdd">${ic('truck')}<span>${eddLine(S.pin)}</span></div>`:`<div class="cEdd">${ic('truck')}<span>Add your PIN code to see the delivery date</span></div><div class="pinChk cPin"><input id="pinIn" inputmode="numeric" maxlength="6" value="${S.pin}" aria-label="PIN code" placeholder="6-digit PIN code"><button data-pinchk>${T('Check')}</button></div>`):''}""")
must(":'Please enter a valid Indian PIN code.'};", ":(pin?'Please enter a valid Indian PIN code.':'Add your PIN code to see the delivery date.')};")
must('Added on the secure checkout, PIN ${S.pin}', "Added on the secure checkout${S.pin?', PIN '+S.pin:''}")
# search: the shopper's own recent searches (none at first), with Clear
must("""<h5>Recent searches</h5><div class="sChips">${["tyre inflator","night lamp","juicer","rain poncho"].map(x=>`<button data-sq="${x}">${ic('rotate')}${x}</button>`).join('')}</div>""",
     """${(S.rs||[]).length?`<div class="sRsH"><h5>Recent searches</h5><button data-rsclear>Clear</button></div><div class="sChips">${S.rs.map(x=>`<button data-sq="${__hx(x)}">${ic('rotate')}${__hx(x)}</button>`).join('')}</div>`:''}""")
# notifications: no sample order update or sample points; an empty inbox says so
must(" const o=ORDERS[0];L.push({ic:'truck',t:'Order '+o.id+': '+o.st,m:'Arriving '+o.eta,w:'Today',go:'track'});\n", "")
must("m:'Your cart is saved. Buy 2 and get 15% off automatically.',w:'Yesterday',go:'cart'", "m:'Your cart is saved. Buy 2 and get 15% off automatically.',w:'',go:'cart'")
must(" L.push({ic:'heart',t:'Points added',m:'Points from your last order are in your account.',w:'2 Dec',go:'points'});return L}", " return L}")
must('<p class="eTxt">Messages from the last 30 days stay here.</p>',
     """${L.length?'<p class="eTxt">Messages from the last 30 days stay here.</p>':'<p class="eTxt nEmpty">No messages yet. Offers and updates will show here.</p>'}""")
must("""${S.nRead?'':'<i class="nDot"></i>'}""", """${S.nRead||!inboxItems().length?'':'<i class="nDot"></i>'}""")
# orders: the shopper's real orders are on the store's account pages. The design's sample order
# detail (track) and sample return form (ret) are replaced: track asks the shopper to sign in to
# see their orders (the same account sheet as "Sign in to see my orders"), ret shows the policy.
_a = s.find('\nfunction track(){'); _e = s.find('\nfunction mega(){', _a)
assert s.count('\nfunction track(){') == 1 and 0 < _a < _e and _e - _a < 6000, (_a, _e)
s = s[:_a] + r"""
function track(){return status()+`<div class="bar"><span class="ib" data-go="back">${ic('back')}</span><h2>Track an order</h2></div>
 <div class="body"><div class="ordIn"><span class="ordInI">${ic('truck')}</span><b>Your order status</b><p>Sign in with the email or phone you used at checkout to see each order, its courier and its delivery status.</p><button class="btn p" data-acct="/orders">See my orders</button><small>You get a one-time code. No password needed.</small></div>
 <div class="ordL"><button data-go="retpol">${ic('rotate')}<span><b>Returns and replacement</b><small>Within 5 days for a damaged or wrong item</small></span>${ic('chev')}</button><button data-wasup>${ic('chat')}<span><b>Help on WhatsApp</b><small>Send us your order number</small></span>${ic('chev')}</button></div></div>`+tabs("orders")}""" + s[_e:]
_a = s.find('\nfunction ret(){'); _e = s.find('\nfunction refer(){', _a)
assert s.count('\nfunction ret(){') == 1 and 0 < _a < _e and _e - _a < 8000, (_a, _e)
s = s[:_a] + '\nfunction ret(){return retpol()}' + s[_e:]
must('<p class="eTxt">Open the order in My Orders and tap Return or exchange, or chat with us on WhatsApp.</p>',
     '<p class="eTxt">Sign in to see your order, then chat with us on WhatsApp with your order number.</p><button class="btn o wide" data-acct="/orders" style="margin-bottom:8px">See my orders</button>')
SHOPPER = r"""(function(){
 /* the shopper's own data, kept on this phone only */
 var KEY='ms.shopper.v1',HR=/^[a-z0-9-]{2,120}$/,PR=/^[1-9][0-9]{5}$/,QR=/^[\p{L}\p{N} -]{2,40}$/u,last='',epoch=0;
 var pend={c:[],w:[],r:[]};
 function hOf(k){var p=P[k];if(/^s\d{1,20}$/.test(k)&&p&&typeof p.h==='string'&&HR.test(p.h))return p.h;var v=window.__VID&&Object.prototype.hasOwnProperty.call(window.__VID,k)?window.__VID[k]:null;return p&&v&&typeof v.h==='string'&&HR.test(v.h)?v.h:''}
 function cleanQ(q){q=String(q==null?'':q).replace(/[^\p{L}\p{N} -]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,40).trim();return QR.test(q)?q:''}
 function uniq(a,f){var o=[],m=Object.create(null);a.forEach(function(x){var t=f?f(x):x;if(!m[t]){m[t]=1;o.push(x)}});return o}
 function snap(){
  var c=[],w=[],r=[],seen=Object.create(null);
  Object.keys(S.cart||{}).forEach(function(k){var h=hOf(k),q=Math.floor(+S.cart[k]);if(h&&!seen[h]&&q>=1){seen[h]=1;c.push([h,Math.min(20,q)])}});
  pend.c.forEach(function(x){if(!seen[x[0]]){seen[x[0]]=1;c.push(x)}});
  (S.wish?Array.from(S.wish):[]).forEach(function(k){var h=hOf(k);if(h)w.push(h)});
  (S.rv||[]).forEach(function(k){var h=hOf(k);if(h)r.push(h)});
  return {v:1,c:c.slice(0,50),w:uniq(w.concat(pend.w)).slice(0,100),r:uniq(r.concat(pend.r)).slice(0,12),
   s:uniq((S.rs||[]).filter(function(q){return typeof q==='string'&&QR.test(q)}),function(q){return q.toLowerCase()}).slice(0,12),pin:PR.test(String(S.pin||''))?S.pin:''}}
 function save(){try{var j=JSON.stringify(snap());if(j!==last){localStorage.setItem(KEY,j);last=j}}catch(e){}}
 window.__saveShopper=save;
 function read(){
  var o=null;try{o=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){o=null}
  var d={c:[],w:[],r:[],s:[],pin:''};if(!o||typeof o!=='object'||Array.isArray(o)||o.v!==1)return d;
  var hs=function(a,n){return Array.isArray(a)?uniq(a.filter(function(h){return typeof h==='string'&&HR.test(h)})).slice(0,n):[]};
  if(Array.isArray(o.c))d.c=uniq(o.c.filter(function(x){return Array.isArray(x)&&x.length===2&&typeof x[0]==='string'&&HR.test(x[0])&&Number.isInteger(x[1])&&x[1]>=1&&x[1]<=20}),function(x){return x[0]}).slice(0,50);
  d.w=hs(o.w,100);d.r=hs(o.r,12);
  if(Array.isArray(o.s))d.s=uniq(o.s.filter(function(q){return typeof q==='string'&&QR.test(q)&&cleanQ(q)===q}),function(q){return q.toLowerCase()}).slice(0,12);
  if(typeof o.pin==='string'&&PR.test(o.pin))d.pin=o.pin;
  return d}
 /* fetch each saved handle again, the same way window.__openH does; a few at a time */
 var got=Object.create(null);
 function look(h){if(got[h])return got[h];return got[h]=fetch('/products/'+h+'.json',{credentials:'omit'}).then(function(r){if(r.ok)return r.json();if(r.status===404||r.status===410)return null;throw 0}).then(function(d){try{var k=d&&d.product&&typeof liveReg==='function'?liveReg(d.product):null;return k&&P[k]?k:null}catch(e){return null}},function(){delete got[h];return undefined})}
 function each(hs){var i=0,res=Object.create(null);return new Promise(function(done){var run=0;function next(){if(i>=hs.length){if(!run)done(res);return}var h=hs[i++];run++;look(h).then(function(k){res[h]=k;run--;next()},function(){res[h]=undefined;run--;next()})}if(!hs.length)return done(res);for(var n=0;n<4;n++)next()})}
 function drop(list,res,f){return list.filter(function(x){return res[f?f(x):x]===undefined})}
 function show(){try{if(window.__setOn)render(false)}catch(e){}}
 var d=read();
 pend={c:d.c.slice(),w:d.w.slice(),r:d.r.slice()};
 if(d.pin){S.pin=d.pin;S.pinOk=1}
 S.rs=d.s;
 last=JSON.stringify(snap());
 var ep=epoch;
 each(d.c.map(function(x){return x[0]})).then(function(res){
  pend.c=drop(pend.c,res,function(x){return x[0]});
  if(ep===epoch){var nc={};d.c.forEach(function(x){var k=res[x[0]];if(k)nc[k]=Math.max(x[1],Math.floor(+S.cart[k]||0))});Object.keys(S.cart||{}).forEach(function(k){if(!(k in nc))nc[k]=S.cart[k]});S.cart=nc}
  save();show();return each(d.r)}).then(function(res){
  pend.r=drop(pend.r,res);
  var ks=d.r.map(function(h){return res[h]}).filter(Boolean);S.rv=uniq((S.rv||[]).concat(ks)).slice(0,12);
  save();show();return each(d.w)}).then(function(res){
  pend.w=drop(pend.w,res);
  var ks=d.w.map(function(h){return res[h]}).filter(Boolean);S.wish=new Set(Array.from(S.wish||[]).concat(ks));
  save();show()}).catch(function(){});
 /* save when something changes: a light check every 1.5 s, and when the app goes to the background */
 setInterval(save,1500);
 document.addEventListener('visibilitychange',function(){if(document.hidden)save()});
 window.addEventListener('pagehide',save);
 var od=window.__orderDone;
 window.__orderDone=function(){epoch++;pend.c=[];var r;try{if(od)r=od.apply(this,arguments)}finally{save()}return r};
 /* add one of a live store product to the cart by its handle (the app's add= deep link) */
 window.__addH=function(h,n){if(typeof h!=='string'||!HR.test(h))return;n=n||0;look(h).then(function(k){return k?k:(window.__sfOne?window.__sfOne(h).then(function(x){return x&&P[x]?x:k},function(){return k}):k)}).then(function(k){if(k===undefined&&n<5){setTimeout(function(){window.__addH(h,n+1)},2000);return}if(!k)return;S.cart[k]=Math.min(20,(Math.floor(+S.cart[k])||0)+1);save();show()})};
 /* recent searches: kept when the shopper presses Enter, picks a suggestion or opens a result */
 function addRs(q){q=cleanQ(q);if(!q)return;S.rs=[q].concat((S.rs||[]).filter(function(x){return x.toLowerCase()!==q.toLowerCase()})).slice(0,12)}
 document.addEventListener('keydown',function(e){var t=e.target;if(e.key!=='Enter'||!t)return;if(t.id==='sQ'){addRs(t.value);if(t.blur)t.blur()}else if(t.id==='pinIn'){var p=t.parentNode&&t.parentNode.querySelector('[data-pinchk]');if(p){e.preventDefault();p.click()}}},true);
 document.addEventListener('change',function(e){var t=e.target;if(t&&t.id==='sQ')addRs(t.value)},true);
 document.addEventListener('click',function(e){var app=document.getElementById('app'),t=e.target&&e.target.closest&&e.target.closest('[data-pined],[data-rsclear],[data-sq],[data-p]');if(!t||!app||!app.contains(t))return;
  if(t.hasAttribute('data-pined')){e.preventDefault();e.stopPropagation();S.pinEd=!S.pinEd;render(false);if(S.pinEd){var i=document.getElementById('pinIn');if(i){try{i.focus()}catch(x){}}}return}
  if(t.hasAttribute('data-rsclear')){e.preventDefault();e.stopPropagation();S.rs=[];render(false);return}
  if(S.scr!=='search')return;
  if(t.hasAttribute('data-sq')){if(t.dataset.sq)addRs(t.dataset.sq)}else if(S.sq)addRs(S.sq)},true);
})();
"""
must("render(true);fit();window.__setOn=1;\n}", "render(true);fit();window.__setOn=1;\n" + SHOPPER + "}")
# wishlist: a clear empty state instead of a blank page
must('<span style="color:var(--mute);font-size:13px">${ks.length} items</span>', '<span style="color:var(--mute);font-size:13px">${ks.length} ${ks.length===1?\'item\':\'items\'}</span>')
must('<div class="body"><div class="sec wl"><div class="grid">${ks.map(k=>`<div class="pc">',
     '<div class="body">${ks.length?\'\':`<div class="ordIn wEmpty"><span class="ordInI">${ic(\'heart\')}</span><b>Your wishlist is empty</b><p>Tap the heart on a product to save it here.</p><button class="btn p" data-go="home">Start shopping</button></div>`}<div class="sec wl"><div class="grid">${ks.map(k=>`<div class="pc">')
# no "0" on the cart tab while the cart is empty
must('${s==="cart"?`<span class="badge">${cartN()}</span>`:\'\'}', '${s==="cart"?`<span class="badge">${(n=>n>99?\'99+\':n||\'\')(cartN())}</span>`:\'\'}')
must(".forEach(b=>b.textContent=cartN())};", ".forEach(b=>{const n=cartN();b.textContent=n>99?'99+':n||''})};")
must('</head>', '<style id="shopperData">.loc[data-pined]{cursor:pointer}.locPin{margin:8px 16px 0}.cPin{margin:8px 14px 0}'
     '.sRsH{display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px}.sEmpty .sRsH h5{margin:0}'
     '.sRsH button{border:0;background:none;color:var(--brand);font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:4px 0}'
     '.nEmpty{padding:6px 0 2px}.tabs .badge:empty{display:none}.tabs .badge{min-width:16px;height:16px;box-sizing:border-box;padding:0 4px;text-align:center;white-space:nowrap;font-size:10px!important;line-height:16px!important;font-weight:700;right:calc(50% - 27px)!important;top:-5px!important;border:1.5px solid #fff}.cbT{min-width:0}.cbT b,.cbT small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.cbV{flex:none;white-space:nowrap}.payPick .pl{flex:none;height:16px!important;width:auto!important;max-width:48px;object-fit:contain}.payPick .pl-upi{height:15px!important}.app:not(.fest) .ht{opacity:1;color:#4a4350}.app:not(.fest) .ht.on{color:#18141d}.app:not(.fest) .htI{width:46px;height:46px;border-radius:15px;background:#f3eee9;box-shadow:inset 0 0 0 1px rgba(24,20,29,.06)}.app:not(.fest) .ht.on .htI{background:#fde8ea;box-shadow:inset 0 0 0 1.5px var(--brand,#ca0914)}.app:not(.fest) .htI svg.mo{width:30px;height:30px;filter:saturate(1.35) contrast(1.12)}.app:not(.fest) .ht[data-htab=winter] svg.mo{filter:saturate(2.2) brightness(.72)}.app:not(.fest) .htI .ic{width:24px;height:24px}</style>\n</head>')

# AI product assistant box (16 Dec): answers come from the product's own details and the store's policies.
# Runs fully on the phone: no key, no server, no cost. Questions it can't answer go to WhatsApp.
must("""Cash on delivery orders take a little longer for a quick call to confirm.</p></div>""",
     """Cash on delivery orders take a little longer for a quick call to confirm.</p></div>${aiBox(k)}""")
must("function orders(){", r"""const AIQ=[['features','Key features'],['use','What is it used for?'],['return','Return policy'],['delivery','Delivery and COD']];
const aiEsc=t=>String(t).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const aiSpk='<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path d="M20 5l4.4 11.6L36 21l-11.6 4.4L20 37l-4.4-11.6L4 21l11.6-4.4z" fill="#fff"/><path d="M37 27l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffd35c"/></svg>';
window.__aiLog=window.__aiLog||{};
const aiBox=k=>{const L=window.__aiLog[k]||[];return `<div class="box aiA" id="aiA"><div class="aiH"><span class="aiS">${aiSpk}</span><div><b>Ask about this product</b><small>Instant answers from this product's details</small></div></div>
 <div class="aiT" id="aiT"${L.length?'':' hidden'}>${L.map(m=>`<div class="aiM ${m[0]}">${m[1]}</div>`).join('')}</div>
 <form class="aiF" data-aiform><input id="aiIn" type="text" maxlength="160" autocomplete="off" enterkeyhint="send" placeholder="Ask anything about this product" aria-label="Your question"><button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>
 <div class="aiC">${AIQ.map(([q,l])=>`<button type="button" data-aiq="${q}">${l}</button>`).join('')}</div></div>`};
const aiNorm=s=>String(s||'').replace(/ /g,' ').replace(/\s+/g,' ').trim();
const aiTxt=k=>{if(window.__aiF&&window.__aiF[k])return window.__aiF[k];
 const x=P[k]||{},D=Object.assign({},(typeof DX!=='undefined'&&DX[k])||{},(typeof DESC!=='undefined'&&DESC[k])||{});
 if(!D.bh&&window.__PF&&Array.isArray(window.__PF[k]))D.bh=window.__PF[k].map(l=>{l=aiEsc(String(l));return /:$/.test(l)&&l.length<=48?'<h3>'+l+'</h3>':'<p>'+l+'</p>'}).join('');
 const it=[];let sec='';const RW=/^([^:：–—]{2,40}?)\s*(?::|：|\s[–—-]\s)\s*(.{2,})$/;
 const add=l=>{l=aiNorm(l).replace(/^[•\-–*✓✔➤►▶·]+\s*/,'');if(l.length<3)return;const m=RW.exec(l);
  if(m&&!/^(note|tip|warning|caution|disclaimer|step \d+)$/i.test(m[1].trim())&&m[1].split(' ').length<=6)it.push({k:m[1].trim(),v:m[2].trim(),sec});
  else (l.length>220?l.split(/(?<=[.!?])\s+/):[l]).forEach(t=>{t=t.trim();if(t.length>=3&&t.length<=260)it.push({k:'',v:t,sec})})};
 try{const d=new DOMParser().parseFromString(String(D.bh||''),'text/html').body;const B='h1,h2,h3,h4,h5,h6,p,li,tr,dt,dd';
  d.querySelectorAll(B).forEach(e=>{if(e.querySelector(B)&&e.tagName!=='TR')return;const t=aiNorm(e.textContent);if(!t)return;
   if(/^H[1-6]$/.test(e.tagName)||(e.tagName==='P'&&t.length<=48&&/:$/.test(t)&&e.querySelector('strong,b'))){sec=t.replace(/[:\s]+$/,'');return}
   if(e.tagName==='TR'){const c=[...e.children].map(z=>aiNorm(z.textContent));if(c.length>=2&&c[0].length<40){it.push({k:c[0].replace(/[:\-–]+$/,''),v:c.slice(1).join(' '),sec});return}}
   const h=e.innerHTML;if(/<br/i.test(h)){const tmp=document.createElement('div');tmp.innerHTML=h.replace(/<br\s*\/?>/gi,'\n');tmp.textContent.split('\n').forEach(add)}else add(t)})}catch(e){}
 (D.spec||[]).forEach(z=>{if(Array.isArray(z)&&z.length>=2)it.push({k:aiNorm(z[0]),v:aiNorm(z[1]),sec:'Specifications'})});
 const hl=(D.hl||[]).map(z=>{const t=document.createElement('textarea');t.innerHTML=String(z).replace(/<[^>]+>/g,'');return aiNorm(t.value)}).filter(Boolean);
 if(!it.length){hl.forEach(add);String(D.ov||'').split(/(?<=[.!?])\s+/).forEach(add)}
 const seen=new Set(),I=it.filter(z=>{const t=(z.k+'|'+z.v).toLowerCase();if(seen.has(t))return false;seen.add(t);return true}).slice(0,160);
 const rows=I.filter(z=>z.k).map(z=>[z.k,z.v,z.sec]),ss=I.map(z=>z.k?z.k+': '+z.v:z.v);
 const o={x,D,I,rows:rows.slice(0,60),ss,hl,pj:(window.__PJ&&window.__PJ[k])||null};window.__aiF=window.__aiF||{};window.__aiF[k]=o;return o};
const aiSec=(I,re)=>I.filter(z=>re.test(z.sec)&&!/^["“]/.test(z.v)).map(z=>z.k?z.k+': '+z.v:z.v);
const aiList=a=>'<ul>'+a.map(s=>'<li>'+aiEsc(s)+'</li>').join('')+'</ul>';
const aiRows=a=>'<ul class="aiR">'+a.map(r=>'<li><b>'+aiEsc(r[0])+'</b> '+aiEsc(r[1])+'</li>').join('')+'</ul>';
const aiStem=t=>t.replace(/(ies)$/,'y').replace(/(ing|es|s)$/,'');
const AIGEN=new Set('feature features key special highlight highlights benefit benefits good worth best thing use used uses purpose ideal suitable help helps buy should why come comes with include includes included box package contents inside'.split(' '));
const aiHasTopic=Q=>Q.replace(/[^a-z0-9\s]/g,' ').split(/\s+/).some(t=>t.length>2&&!AISTOP.has(t)&&!AIGEN.has(t));
const AISTOP=new Set('this that with have does will what which your from there about product item can the and for are you is it a to of in on my me do any how much many tell please its it\'s get got give know want need would could should was were been has had did very really also just only more most some than then them they their our we us an or if as at by be so no not yes ok okay hi hello hey thanks thank'.split(' '));
const AISYN=[
 ['material',/material|made (of|from|with)|fabric|build|plastic|steel|metal|cotton|wood|glass|silicone|leather|rubber|ceramic|alumin/,/material|fabric|made of|body|build|composition/i,/material|made (of|from|with)|\b(abs|pp|pvc|plastic|stainless|steel|metal|alumin\w*|cotton|polyester|nylon|wood\w*|glass|silicone|rubber|ceramic|leather|bamboo)\b/i],
 ['colour',/colou?r|shade|black|white|red|blue|pink|green|grey|gray/,/colou?r|shade/i,/colou?r/i],
 ['size',/size|dimension|length|width|height|how big|measure|\bcm\b|\bmm\b|inch|fit/,/size|dimension|length|width|height|measure/i,/\d\s?(cm|mm|inch|inches|")\b|\bsizes?\b|dimension/i],
 ['weight',/weigh|heavy|light ?weight|\bkg\b|gram/,/weight/i,/\d\s?(kg|g|gm|grams?)\b|weigh/i],
 ['power',/power|watt|voltage|volt|battery|mah|charg|usb|cable|plug|electric|backup|run ?time|last/,/power|watt|volt|battery|charg|input|output|usb|backup|run ?time/i,/\d\s?(w|watts?|v|volts?|mah)\b|battery|charg|usb|rechargeable|backup/i],
 ['capacity',/capacity|litre|liter|\bml\b|volume|hold|how much (water|liquid)/,/capacity|volume/i,/\d\s?(ml|l|litre|liter|ltr)s?\b|capacity/i],
 ['warranty',/warrant|guarantee/,/warrant|guarantee/i,/warrant|guarantee/i],
 ['brand',/brand|company|manufactur|made in|origin|model/,/brand|manufactur|model|origin|country/i,/brand|manufactur|made in/i],
 ['contents',/box|package|includ|contents|comes? with|what (do|will) i get|pieces|pcs|set of|quantity/,/package|includ|contents|in the box|pieces|pcs|quantity|pack/i,/includ|package|in the box|pieces|pcs|set of|pack of/i],
 ['age',/age|kid|child|baby|years? old|toddler/,/age|years/i,/\d+\s?(\+|years?|yrs)|kids?|child|baby/i],
 ['compat',/compatib|fit my|fits|work with|works with|support|suitable for/,/compatib|suitable|fits/i,/compatib|suitable for|fits|works with|universal/i],
 ['care',/clean|wash|care|maintain|dishwasher|water ?proof|waterproof|water ?resist|sweat|rain|splash/,/care|wash|clean|waterproof/i,/\bwash|clean|wipe|waterproof|water ?resist|sweat|splash|ipx\d|dishwasher|rust/i],
 ['use',/how (to|do|does)|install|set ?up|operate|instruction|step|use it/,/usage|how to|instruction|direction/i,/how to|step|install|insert|press|switch on|plug|attach|apply|use it|simply/i]];
const aiOpts=(pj,x)=>{if(!pj||!pj.o||!pj.o.length||(pj.o.length===1&&/^title$/i.test(pj.o[0][0])))return '';
 const out=pj.o.map(([n,vals])=>{const sold=vals.filter(v=>pj.v.length&&pj.v.every(z=>!(z[0]||'').split(' / ').includes(v)||!z[1]));return `<li><b>${aiEsc(n)}:</b> ${aiEsc(vals.join(', '))}${sold.length?` <small>(sold out: ${aiEsc(sold.join(', '))})</small>`:''}</li>`});return '<ul class="aiR">'+out.join('')+'</ul>'};
/* positive fallbacks: what we always know about a product (name parts, type, price, options, delivery, returns) */
const aiBits=n=>{const out=[],par=[],seen=new Set();String(n||'').replace(/\(([^)]{3,40})\)/g,(m,a)=>{par.push(a);return ' '}).split(/\s*[|,–—]\s*|\s+-\s+|\s+\bwith\b\s+|\s+\bfor\b\s+(?=[A-Z])/i).forEach(b=>{b=b.replace(/\s+/g,' ').trim();if(b.length>=3&&b.length<=60)out.push(b)});return out.concat(par).filter(b=>{const l=b.toLowerCase();if(seen.has(l))return false;seen.add(l);return true})};
const AIUSE=[[/kitchen|cook|chopper|juicer|blender|knife|peeler|grater|kettle|lunch|tiffin|hotcook/i,'everyday cooking and kitchen jobs at home'],[/clean|brush|mop|scrub|wipe|duster/i,'quick cleaning around the house'],[/bath|shower|towel|toilet|soap/i,'the bathroom and daily routines'],[/storage|organi[sz]er|rack|hook|holder|shelf|basket/i,'keeping things tidy and easy to reach'],[/light|lamp|led|bulb/i,'lighting up your room, desk or outdoor space'],[/heater|warm|thermal|blanket|hot ?water|hotbag|knee|winter/i,'staying warm and comfortable in winter'],[/sock|heel|foot|footcare/i,'comfortable, cared-for feet every day'],[/skin|face|serum|cream|lotion|lip|makeup|beauty|hair|perfume|groom|eyebrow/i,'your daily beauty and self-care routine'],[/kid|baby|toy|child|plush|teddy|school|stationery/i,'kids, gifting and playtime'],[/car|bike|tyre|vehicle/i,'your car or bike, at home or on the road'],[/health|massag|pain|posture|fitness|gym|yoga|sport|tennis|trainer/i,'fitness, sport and everyday wellbeing'],[/phone|mobile|usb|charger|earbud|speaker|watch|gadget|electronic/i,'everyday tech at home, work or on the go'],[/gift|couple|pendant|jewel|decor|frame/i,'gifting'],[/bottle|travel|bag|flask/i,'travel, office and days out']];
const aiUseLine=x=>{const t=[x.n,x.ty,x.cl,x.c].join(' ');const u=AIUSE.find(a=>a[0].test(t));return u?u[1]:''};
const aiKnown=(k,x,pj)=>{const L=[],b=aiBits(x.n);if(b.length>1)b.slice(1,5).forEach(z=>L.push(z));if(x.ty&&!/^(default|product|others?)$/i.test(x.ty))L.push('Type: '+x.ty);
 const o=pj&&pj.o&&pj.o.filter(z=>z[1]&&z[1].length&&!(z[0]&&/^title$/i.test(z[0])));if(o&&o.length)o.slice(0,2).forEach(z=>L.push(z[0]+': '+z[1].slice(0,8).join(', ')));
 L.push('Price: '+r(x.p)+(x.m>x.p?' (MRP '+r(x.m)+', you save '+r(x.m-x.p)+')':''));L.push('Free delivery, with cash on delivery available');L.push('Return or replacement within 5 days if it arrives damaged');return L};
const aiAns=(k,q)=>{const F=aiTxt(k),{x,D,rows,ss,hl,pj}=F,Q=aiNorm(q).toLowerCase(),nm=aiEsc(x.n||'this product');
 const help='<button class="aiWa" data-wasup type="button">Ask our team on WhatsApp</button>';
 const nope=t=>`This product's details don't cover ${t}. Our team can confirm it for you on WhatsApp. `+help;
 if(!Q)return 'Type a question about this product, like what it is made of or what comes in the box.';
 if(/^(hi|hello|hey|hii+|namaste)\b/.test(Q))return `Hi! Ask me anything about ${nm}: size, material, what's in the box, delivery or returns.`;
 if(/return|refund|replace|exchange|damag|broken|wrong item|defect/.test(Q))return 'You can ask for a return or replacement within 5 days of delivery if the item arrives damaged, has missing parts or is the wrong product. Keep it unused in its original packaging, and an unboxing video makes the check faster. Refunds reach UPI or your bank in 3 to 5 working days after pickup. <button class="aiLink" data-go="retpol" type="button">Read the full policy</button>';
 if(/deliver|shipping|\bship|arriv|when will|\bcod\b|cash|pin ?code|dispatch|how (many|long) days/.test(Q)){const e=S.pinOk&&typeof edd==='function'&&edd(S.pin);return (e?`It arrives by <b>${aiEsc(e.date)}</b> at ${aiEsc(S.pin)}. `:'Enter your PIN code in the delivery box above to see the exact date. ')+'Prepaid orders ship the next working day. Cash on delivery is available, with a quick call to confirm the order first. Delivery is free.'}
 if(/price|offer|discount|deal|coupon|cheap|cost|save|how much is|rate|emi/.test(Q))return `It costs <b>${r(x.p)}</b>${x.m>x.p?` (MRP ${r(x.m)}, so you save ${r(x.m-x.p)})`:''}. Buy 2 and get 15% off, or Buy 3 Get 4 for 25% off. Paying by UPI saves ₹75 more, and FIRSTORDER takes ₹20 off your first order.`;
 if(/in stock|available|availability|out of stock|sold out|left/.test(Q)&&!/colou?r|size/.test(Q)){if(x.oos)return `${nm} is sold out right now. `+help;const o=aiOpts(pj,x);return `Yes, ${nm} is in stock and ready to ship.`+(o?' Options:'+o:'')}
 if(/variant|option|colou?rs? (do|are|available)|which colou?r|what colou?r|sizes? (do|are|available)|which size|what size/.test(Q)){const o=aiOpts(pj,x);if(o)return 'It comes in these options:'+o;}
 if(/spec|specification|technical|tech details|details|all info|full info|tell me (about|more)|describe|about (it|this)|^what is (it|this)\??$|information/.test(Q)){
  const o=aiOpts(pj,x),sp=aiSec(F.I,/spec|technical|details/i);if(sp.length)return `Here are the specifications for ${nm}:`+aiList(sp.slice(0,12))+(o?'Options:'+o:'');if(rows.length)return `Here are the specifications for ${nm}:`+aiRows(rows.slice(0,12))+(o?'Options:'+o:'');
  const h=(hl.length?hl:ss).slice(0,6);if(h.length)return `The listing doesn't have a spec table, but here are its details:`+aiList(h)+(o?'Options:'+o:'');return nope('specifications')}
 for(const [name,qre,keyre,txre] of AISYN){if(!qre.test(Q))continue;
  const SR={contents:/includ|package|in the box|what'?s in|box contents|you get/i,use:/how to use|usage|direction|instruction/i,care:/care|clean|wash/i,material:/material/i}[name];
  if(SR){const sc=aiSec(F.I,SR);if(sc.length){if(name==='contents'&&aiHasTopic(Q)){const ws=Q.replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t=>t.length>2&&!AISTOP.has(t)&&!AIGEN.has(t)).map(aiStem);const all=sc.join(' ').toLowerCase();const hit=ws.filter(t=>all.includes(t));
    if(!hit.length){const any=ss.filter(z=>ws.every(t=>z.toLowerCase().includes(t))).slice(0,3);if(any.length)return 'Here\'s what the product details say:'+aiList(any)}
    if(!hit.length)return `No ${aiEsc(ws.join(' '))} is listed in the box. The box has:`+aiList(sc.slice(0,8))+'Our team can confirm anything else. '+help;return 'Yes, it\'s listed. The box has:'+aiList(sc.slice(0,8))}
   return (name==='contents'?'In the box:':'From the product details:')+aiList(sc.slice(0,8))}}
  if(name==='colour'||name==='size'){const o=aiOpts(pj,x);const rr=rows.filter(r=>keyre.test(r[0]));if(rr.length||o)return (rr.length?aiRows(rr.slice(0,6)):'')+(o?'Available options:'+o:'');}
  const rr=rows.filter(r=>keyre.test(r[0])||txre.test(r[1])&&keyre.test(r[0]+' '+r[1]));
  const rj=new Set(rr.map(r=>r[0]+': '+r[1]));const ff=ss.filter(s=>txre.test(s)&&!rj.has(s)).slice(0,4);
  if(rr.length||ff.length){const body=(rr.length?aiRows(rr.slice(0,6)):'')+(ff.length?aiList(rr.length?ff.slice(0,2):ff):'');
   if(name==='care'&&/water ?(proof|resist)/.test(Q)&&!/water ?proof/i.test(rr.map(r=>r[1]).concat(ff).join(' '))){const rel=rr.map(r=>r[0]+': '+r[1]).concat(ff).filter(t=>/water|sweat|ipx|\bip\d\d|resist/i.test(t));return rel.length?'The details don\'t say it is waterproof. Here is what they say:'+aiList(rel.slice(0,3)):nope('whether it is waterproof')}
   return 'From the product details:'+body}
  if(name==='care'&&/water ?(proof|resist)/.test(Q))return nope('whether it is waterproof');
  if(name==='contents'&&aiHasTopic(Q)){const ws=Q.replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t=>t.length>2&&!AISTOP.has(t)&&!AIGEN.has(t));const st=ws.map(aiStem);const hit=ss.filter(z=>st.every(t=>z.toLowerCase().includes(t))).slice(0,3);if(hit.length)return 'Here\'s what the product details say:'+aiList(hit);if(ws.length)return nope('whether a '+aiEsc(ws.join(' '))+' comes with it')}
  if(name==='warranty')return 'The product details don\'t mention a warranty. If it arrives damaged or faulty, you get a replacement within 5 days of delivery. '+help;
  return nope({material:'what it is made of',colour:'colour options',size:'its size or dimensions',weight:'its weight',capacity:'its capacity',power:'power or battery details',brand:'the brand or model',contents:'what comes in the box',age:'an age range',compat:'compatibility',care:'care or cleaning steps',use:'setup or usage steps'}[name])}
 if(!aiHasTopic(Q)&&/feature|highlight|special|key|benefit|why (should|buy)|good|worth|best thing/.test(Q)){let fs=aiSec(F.I,/feature|highlight/i);if(fs.length<3)fs=fs.concat(F.I.filter(z=>!/^["“]/.test(z.v)).map(z=>z.k?z.k+': '+z.v:z.v));if(fs.length<3)fs=fs.concat(hl);fs=[...new Set(fs)];const h=(fs.length?fs:hl.length?hl:ss).slice(0,6);{const kb=aiBits(x.n).slice(1,5);const h2=h.length?h:kb.concat(aiKnown(k,x,pj).slice(kb.length?kb.length:0));return `Here's what stands out about ${h.length?nm:aiEsc(aiBits(x.n)[0]||x.n)}:`+aiList(h2.slice(0,6))}}
 if(!aiHasTopic(Q)&&/use|used for|purpose|who is it for|ideal|suitable|helps?|good for/.test(Q)){const pf=aiSec(F.I,/perfect for|ideal for|who needs|great for|use (it )?for|suitable/i);if(pf.length)return `${nm} is made for:`+aiList(pf.slice(0,6));const w=ss.filter(s=>/ideal|perfect|great for|suitable|use(d)? (for|in|to)|helps?|designed|makes? it easy|for (home|kitchen|car|office|travel|kids|daily|winter|bath|gym)/i.test(s)).slice(0,3);const v=w.length?w:ss.slice(0,2);const u=aiUseLine(x),sn=aiEsc(aiBits(x.n)[0]||x.n||'this product');return (u?`${sn} is made for ${aiEsc(u)}.`:`Here's how ${sn} helps:`)+(v.length?aiList(v):aiList(aiBits(x.n).slice(1,4).concat(['Free delivery, with cash on delivery available'])))}
 const w=Q.replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t=>t.length>2&&!AISTOP.has(t)&&!AIGEN.has(t)).map(aiStem).filter(t=>t.length>2);
 if(!w.length)return `Could you say a bit more? You can ask about size, material, what's in the box, delivery or returns.`;
 const sc=t=>{const L=t.toLowerCase();return w.reduce((a,z)=>a+(L.includes(z)?1:0),0)};
 const rr=rows.map(r=>[sc(r[0]+' '+r[1]),r]).filter(a=>a[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,4).map(a=>a[1]);
 const ff=ss.map(s=>[sc(s),s]).filter(a=>a[0]>0&&(w.length<2||a[0]>=Math.min(2,w.length))).sort((a,b)=>b[0]-a[0]).slice(0,3).map(a=>a[1]);
 if(rr.length||ff.length)return 'Here\'s what the product details say:'+(rr.length?aiRows(rr):'')+(ff.length?aiList(ff):'');
 if(/use|used for|purpose|good for|suitable|ideal/.test(Q)){const pf=aiSec(F.I,/perfect for|ideal for|who needs|great for|suitable/i);if(pf.length)return `The product details don't mention that directly. ${nm} is made for:`+aiList(pf.slice(0,6))}
 return nope(aiEsc(w.slice(0,5).join(' ')))};
const aiSay=(k,q,label)=>{const L=window.__aiLog[k]=window.__aiLog[k]||[];let A;try{A=aiAns(k,q)}catch(e){A='Sorry, I couldn\'t read this product\'s details just now. Our team can answer on WhatsApp. <button class="aiWa" data-wasup type="button">Ask our team on WhatsApp</button>'}L.push(['u',aiEsc(label||q)]);L.push(['b',A]);if(L.length>20)L.splice(0,L.length-20);
 const T=document.getElementById('aiT');if(!T)return;T.hidden=false;T.innerHTML=L.map(m=>`<div class="aiM ${m[0]}">${m[1]}</div>`).join('');T.scrollTop=T.scrollHeight;
 const last=T.lastElementChild;if(last){last.classList.add('aiNew')}};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-aiq]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const l=AIQ.find(a=>a[0]===b.dataset.aiq);aiSay(S.prod,l?l[1]:b.textContent,l&&l[1])},true);
window.__aiAsk=(k,q)=>aiAns(k,q);
window.__aiTest=h=>{const Qs=['What are the specifications?','What is it made of?','What comes in the box?','Is it waterproof?','Does it come with a remote control?'];let i=0;(function nx(){const f=document.querySelector('[data-aiform]'),inp=document.getElementById('aiIn');if(!f||!inp||(h&&!(P[S.prod]&&P[S.prod].h===h))){if(i++<80)setTimeout(nx,500);return}
 const q=Qs.shift();if(!q)return;inp.value=q;f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 /* one question every 4 s, each answer scrolled to the top of the answer list so a screenshot shows it whole */
 setTimeout(()=>{const T=document.getElementById('aiA');if(T)T.scrollIntoView({block:'start'});const L=document.querySelector('#aiA .aiT');const m=L&&L.querySelectorAll('.aiM');if(L&&m&&m.length>1)L.scrollTop+=m[m.length-2].getBoundingClientRect().top-L.getBoundingClientRect().top},700);setTimeout(nx,4000)})()};
document.addEventListener('submit',e=>{const f=e.target.closest&&e.target.closest('[data-aiform]');if(!f)return;e.preventDefault();e.stopImmediatePropagation();const i=document.getElementById('aiIn');const q=(i&&i.value||'').trim().slice(0,160);if(!q)return;i.value='';aiSay(S.prod,q)},true);
function orders(){""")
must('</head>', '<style id="aiAsk">.aiA{padding:14px;border:1.5px solid #f1d7da;background:linear-gradient(180deg,#fff7f7,#fff)}'
 '.aiH{display:flex;gap:10px;align-items:center}.aiS{width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,var(--brand,#ca0914),#8f0410);display:grid;place-items:center;flex:none}'
 '.aiH b{display:block;font-size:14.5px;color:#18141d}.aiH small{color:#5a5360;font-size:13px}'
 '.aiT{max-height:300px;overflow:auto;margin-top:12px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}'
 '.aiM{font-size:15px;line-height:1.5;padding:9px 12px;border-radius:14px;max-width:88%;word-wrap:break-word}'
 '.aiM.u{align-self:flex-end;background:var(--brand,#ca0914);color:#fff;border-bottom-right-radius:4px}'
 '.aiM.b{align-self:flex-start;background:#f4efeb;color:#18141d;border-bottom-left-radius:4px}.aiM ul{margin:6px 0;padding-left:18px}.aiM>:first-child{margin-top:0}.aiM>:last-child{margin-bottom:0}.aiM li:last-child{margin-bottom:0}.aiM li{margin:3px 0}.aiM h3{font-size:15px;font-weight:700;margin:8px 0 2px}.aiM p{margin:3px 0}'
 '.aiR{list-style:none;padding-left:0!important}.aiR li{padding:3px 0;border-bottom:1px solid rgba(24,20,29,.06)}.aiR li:last-child{border-bottom:0}.aiR b{font-weight:700}.aiR small{color:#7a727f}'
 '.aiNew{animation:aiIn .3s ease both}@keyframes aiIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
 '.aiF{display:flex;gap:8px;margin-top:12px}.aiF input{flex:1;min-width:0;height:46px;border:1.5px solid #e6dcd6;border-radius:23px;padding:0 16px;font:inherit;font-size:16px;background:#fff;color:#18141d}'
 '.aiF input:focus{outline:none;border-color:var(--brand,#ca0914)}.aiF button{width:42px;height:42px;border-radius:50%;border:0;background:var(--brand,#ca0914);display:grid;place-items:center;flex:none}'
 '.aiC{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.aiC button{border:1px solid #ecd9db;background:#fff;color:#8f0410;border-radius:18px;padding:9px 14px;font:inherit;font-size:14px;font-weight:600;min-height:40px}'
 '.aiWa,.aiLink{display:block;margin-top:8px;line-height:1.4;border:0;background:none;color:var(--brand,#ca0914);font:inherit;font-weight:700;padding:0;text-decoration:underline}'
 '/* product cards: round the picture itself instead of clipping the whole card, which stalls low-end phones on long lists */.pc{overflow:visible!important}.pc>img,.pcIm>img{border-radius:16px 16px 0 0;display:block}.wl .pc>img,.pcIm>img{border-radius:16px 16px 0 0}'
 '/* product cards and list pages: no blurred shadows, which cost a lot to draw on low-end phones */.pc .dOff,.pcAdd{box-shadow:none!important}.pcAdd{background:#fff}.pstTy img{box-shadow:none!important;outline:1px solid rgba(24,20,29,.06);outline-offset:-1px}.pstOff,.pstMore,.pstT span,.pstChips button.on{box-shadow:none!important}.pstMore{outline:1px solid #ece4e6}.pstPh img{box-shadow:0 2px 0 rgba(0,0,0,.08)!important}.pstV{text-shadow:none!important}'
 '/* category list: keep drawing memory low */.lcp .pstV,.lcp .pstPh img,.lcp .pstHead::before{animation:none!important}.lcp .pstPh img{box-shadow:0 4px 10px rgba(0,0,0,.14)}.lcp .pstV{text-shadow:none}.lcp .sec~.sec{content-visibility:auto;contain-intrinsic-size:auto 640px}'
 '</style>\n</head>')

# 8. Security (audit M1, M3, L3, L8). Runs last, on the finished page.
# M1: text from the store (product, type, tag and collection names, description text) is
# HTML-escaped once where it enters; product and collection images are taken only from
# Shopify's CDN or the store's own /cdn/ path; ids and handles must look like ids and handles.
_DOM = STORE_CFG['domain']
assert re.fullmatch(r'[a-z0-9.-]+', _DOM), _DOM
_IMG_OK = r"/^https:\/\/(cdn\.shopify\.com|(www\.)?" + _DOM.replace('.', r'\.') + r"\/cdn)\/[^\s\"'<>()\\`]+$/"
must("window.__post=function(m){try{if(window.ReactNativeWebView)",
     "window.__hx=function(v){return String(v==null?'':v).replace(/[&<>\"'`]/g,function(c){return '&#'+c.charCodeAt(0)+';'})};\n"
     "window.__ux=function(v){var d=document.createElement('textarea');d.innerHTML=String(v==null?'':v);return d.value};\n"
     "window.__okImg=function(u){u=String(u||'');if(u.indexOf('//')===0)u='https:'+u;"
     "if(" + _IMG_OK + ".test(u))return u;"
     # the local test server only; the app's page always runs as https://<store>/
     "if(location.hostname==='localhost'&&/^http:\\/\\/localhost(:\\d+)?\\/[^\\s\"'<>()\\\\`]+$/.test(u))return u;return ''};\n"
     "window.__HOK=/^(?!__proto__$)[\\p{L}\\p{N}_-]{1,255}$/u;\n"
     # M3: every message to the app carries the key only this page was given
     "(function(){var bk=window.__BK;try{delete window.__BK}catch(e){}window.__bk=function(m){if(m&&typeof m==='object')m.k=bk;return m};window.__setBK=function(v){if(!bk&&typeof v==='string'&&v)bk=v}})();\n"
     "window.__post=function(m){try{__bk(m);if(window.ReactNativeWebView)")
must("if(!v||!p.images||!p.images.length)return null;const k='s'+p.id;",
     "if(!v||!p.images||!p.images.length)return null;if(!/^\\d{1,20}$/.test(String(p.id))||!/^\\d{1,20}$/.test(String(v.id))||!__HOK.test(String(p.handle||'')))return null;const ims=p.images.slice(0,8).map(i=>__okImg(i&&i.src)).filter(Boolean);if(!ims.length)return null;const k='s'+p.id;")
must("P[k]={n:String(p.title||'').replace(/^\\d{3,5}[a-z]?\\s+/i,'').replace(/\\s+/g,' ').trim(),p:pr,m:m>pr?m:pr,c:cid||'home',t:'',ty:(p.product_type||'').trim(),tg:Array.isArray(p.tags)?p.tags.slice(0,12):String(p.tags||'').split(',').slice(0,12),u:p.images[0].src,ims:p.images.slice(0,8).map(i=>i.src),h:p.handle,vid:v.id,live:1,oos:!vs.length};",
     "const rn=String(p.title||'').replace(/^\\d{3,5}[a-z]?\\s+/i,'').replace(/\\s+/g,' ').trim(),rty=String(p.product_type||'').trim(),rtg=(Array.isArray(p.tags)?p.tags:String(p.tags||'').split(',')).slice(0,12).map(String);"
     "P[k]={n:__hx(rn),p:pr,m:m>pr?m:pr,c:cid||'home',t:'',ty:__hx(rty),tg:rtg.map(__hx),u:ims[0],ims,h:p.handle,vid:+v.id,live:1,oos:!vs.length,cl:crClass({title:rn,product_type:rty,tags:rtg})};")
must("window.__VID[k]={v:v.id,h:p.handle,i:p.images[0].src};", "window.__VID[k]={v:+v.id,h:p.handle,i:ims[0]};")
must("DX[k]={hl:li.length?li:tx.split(/(?<=[.!])\\s+/).filter(x=>x.length>12&&x.length<90).slice(0,4),ov:tx.length>460?tx.slice(0,460).replace(/\\s\\S*$/,'')+'...':tx,spec:[]",
     "DX[k]={hl:(li.length?li:tx.split(/(?<=[.!])\\s+/).filter(x=>x.length>12&&x.length<90).slice(0,4)).map(__hx),ov:__hx(tx.length>460?tx.slice(0,460).replace(/\\s\\S*$/,'')+'...':tx),spec:[]")
must("cs.forEach(c=>{COLS[c.handle]={t:c.title,n:+c.products_count||0,img:c.image&&c.image.src||''}});",
     "cs.forEach(c=>{if(!c||!__HOK.test(String(c.handle||'')))return;COLS[c.handle]={t:__hx(c.title),n:+c.products_count||0,img:__okImg(c.image&&c.image.src)}});")
# names read back from data- attributes come out unescaped: escape them again
must("if(d.lcol){S.lc={h:d.lcol,n:d.ln||''};", "if(d.lcol){S.lc={h:d.lcol,n:__hx(d.ln||'')};")
must("if(d.lty!==undefined){S.lty=d.lty;", "if(d.lty!==undefined){S.lty=__hx(d.lty);")
must("if(d.pty!==undefined){S.pty=d.pty;", "if(d.pty!==undefined){S.pty=__hx(d.pty);")
# the catalogue reader in the bridge script (it cannot see liveReg) copied raw titles and image links
must("var v=(x.variants||[])[0]||{};var pr=Math.round(+v.price||0);if(!pr)return;\n     var k='s'+x.id;var im=(x.images||[])[0];if(!im)return;have[norm(x.title)]=1;\n     P[k]={n:x.title,p:pr,m:Math.max(pr,Math.round(+v.compare_at_price||pr)),c:'',t:'',h:x.handle,vid:v.id,oos:!(x.variants||[]).some(function(z){return z.available})};\n     var u=im.src;window.__IMG['img/'+k+'.jpg']=u+(u.indexOf('?')<0?'?':'&')+'width=600';added++",
     "var v=(x.variants||[])[0]||{};var pr=Math.round(+v.price||0);if(!pr)return;\n     if(!/^\\d{1,20}$/.test(String(x.id))||!/^\\d{1,20}$/.test(String(v.id))||!__HOK.test(String(x.handle||'')))return;\n     var k='s'+x.id;var u=__okImg(((x.images||[])[0]||{}).src);if(!u)return;have[norm(x.title)]=1;\n     P[k]={n:__hx(x.title),p:pr,m:Math.max(pr,Math.round(+v.compare_at_price||pr)),c:'',t:'',h:x.handle,vid:+v.id,oos:!(x.variants||[]).some(function(z){return z.available})};\n     window.__IMG['img/'+k+'.jpg']=u+(u.indexOf('?')<0?'?':'&')+'width=600';added++")
# plain-text uses of the (now escaped) names
must("__post({t:'share',text:(p?p.n+' at '+sn+': ':sn+': ')+'https://'+sd+'/search?q='+encodeURIComponent(p?p.n:'')});",
     "__post({t:'share',text:(p?__ux(p.n)+' at '+sn+': ':sn+': ')+'https://'+sd+'/search?q='+encodeURIComponent(p?__ux(p.n):'')});")
must("e.textContent=t;e.classList.add('show');", "e.textContent=__ux(t);e.classList.add('show');")
# L3: only real screens can be opened (a bad name used to leave the app blank)
must("function go(s,push=true){ if(push&&S.scr!==s)", "function go(s,push=true){ if(!Object.prototype.hasOwnProperty.call(SCR,s))return; if(push&&S.scr!==s)")
must("\nconst NAMES=[", "\nwindow.__hasScr=s=>Object.prototype.hasOwnProperty.call(SCR,s);\nconst NAMES=[")
# L8: the internal App Manager mock and the mock sign-in screen are not part of the shopper app
_a = s.find('<section class="admWrap">'); _b = s.find('</section>', _a)
assert _a > 0 and 0 < _b - _a < 2000, (_a, _b)
s = s[:_a] + s[_b + len('</section>'):]
def _fn_seg(n):
    ms = list(re.finditer(r'\n(?:function|const) ' + re.escape(n) + r'\b', s))
    assert len(ms) == 1, (n, len(ms))
    a = ms[0].start() + 1
    for m in re.finditer(r'\n(?=\S)', s[a:]):
        e = a + m.start() + 1
        if s[e] == '}': continue
        seg = s[a:e]
        if seg.count('{') == seg.count('}') and seg.count('`') % 2 == 0: return a, e
    raise SystemExit('no end for ' + n)
_ADM = ['ADMNAV', 'admDash', 'admThemes', 'admBanners', 'admOffers', 'admPush', 'admSettings', 'admVideos', 'ADMSCR',
        'renderAdm', 'admQA', 'admTcats', 'admLayout', 'admDeals', 'admPoints', 'login']
for _n in _ADM:
    _a, _e = _fn_seg(_n)
    s = s[:_a] + ('function renderAdm(){}\nconst admVideos=()=>\'\';\n' if _n == 'renderAdm' else '') + s[_e:]
must('<div class="coBar"><div class="tt"><b>${r(tot)}</b>', '<div class="coBar"${tot>0?\'\':\' style="display:none"\'}><div class="tt"><b>${r(tot)}</b>')  # no checkout bar on an empty cart
must("cart,wish,login,orders,track}", "cart,wish,orders,track}")
must('["login","Sign in"],', '')
must('app.innerHTML=SCR[S.scr]()+\'<div class="toast" id="toast"></div>\';', 'app.innerHTML=(function(h){var n=0;return h.replace(/<img (?![^>]*loading=)/g,function(m){return ++n>6?\'<img loading="lazy" decoding="async" \':m})})(SCR[S.scr]())+\'<div class="toast" id="toast"></div>\';')
for _n in _ADM:
    if _n in ('renderAdm', 'admVideos'): continue
    assert not re.search(r'(?<![\w$.\'"-])' + _n + r'(?![\w$])', s), 'still referenced: ' + _n
assert 'App Manager, inside your Shopify admin' not in s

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
# 17 Dec: every live product gets its own description, specifications and "Why buy this"
# points, read from the product's full description in Shopify (the list query only carries
# 900 characters of plain text, so lists, tables and specs were lost and the whole block hid).
DXBUILD = r"""window.__dxBuild=function(html,title){var out={hl:[],ov:'',spec:[],bh:''};try{
 var E=function(t){return String(t).replace(/[&<>"'`]/g,function(c){return '&#'+c.charCodeAt(0)+';'})};
 var MKT=/about this item:?|[\u3010\u3011\u2122\u00ae]/gi;
 var cl=function(t){return String(t||'').replace(MKT,' ').replace(/[\u00a0\u200b\u200c\u200d\ufeff]/g,' ').replace(/\s+/g,' ').trim().replace(/^[\s\u2022\u25cf\u25aa\u25c6\u2714\u2713\u2705\u2611\u27a4\u25ba*>\u2013\u2014-]+/,'').replace(/^\d{1,2}[.)]\s+/,'').replace(/^[^\p{L}\p{N}"'(]+/u,'').replace(/([a-z])([,.;:])([A-Za-z])/g,'$1$2 $3').replace(/\s*-{2,}\s*/g,', ').replace(/(\S)\s+[-\u2013\u2014]\s+(?=\S)/g,'$1, ').trim()};
 var shout=function(t){var a=t.replace(/[^A-Za-z]/g,''),u=t.replace(/[^A-Z]/g,'');return a.length>6&&u.length/a.length>0.6?t.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g,function(m,p,c){return p+c.toUpperCase()}):t};
 var ACR=/^(LED|UV|USB|AC|DC|PP|ABS|PVC|BPA|LCD|DIY|RV|SPF|AAA|AA|PU|EVA|PEVA|TV|ML|XL|XXL|BLDC)$/;var caps=function(t){return t.replace(/\b[A-Z]{2,}(?:[\s&\/-]+[A-Z]{2,})+\b/g,function(m){return m.split(/(\s+|&|\/|-)/).map(function(x){return ACR.test(x)?x:x.toLowerCase()}).join('')})};var sc=function(t){t=caps(shout(t));t=t.charAt(0).toUpperCase()+t.slice(1);var w=t.split(' ').filter(function(x){return /^[A-Za-z]/.test(x)});if(w.length>=3&&w.filter(function(x,i){return i>0&&/^[A-Z][a-z]/.test(x)}).length/(w.length-1)>=0.34){t=t.split(' ').map(function(x,i){return i===0||/^[A-Z]{2,5}s?$/.test(x)||/\d/.test(x)||/[.!?]$/.test(t.split(' ')[i-1]||'')?x:x.replace(/^([A-Z])([a-z][a-z'-]*)$/,function(m,a,b){return a.toLowerCase()+b}).replace(/^([A-Z][a-z]+)-([A-Z])([a-z]+)$/,function(m,a,b,c){return a.toLowerCase()+'-'+b.toLowerCase()+c})}).join(' ');t=t.charAt(0).toUpperCase()+t.slice(1)}return t};
 var sk=function(k){k=k.toLowerCase().replace(/^package contain$/,'package contains').replace(/^sleeves type$/,'sleeve type').replace(/^combo(\/set of)?$/,'pack').replace(/^lxwxh$/,'dimensions (L x W x H)');return k.charAt(0).toUpperCase()+k.slice(1)};
 var BAD=/as per (stock )?availab|allow \d|manual measurement|error due|we ship|very important|while ordering|correct size|https?:|www\.|click|buy now|add to cart|whatsapp|call us|discount|coupon|\boffer\b|maxsmile|indiamart|amazon|flipkart|meesho|\brs\.?\s?\d|\u20b9|\bprice\b|cash on delivery|\bcod\b|disclaimer|note:|please note|we are|our store|seller|shipping|delivery/i;
 var URG=/limited (period|stock|time|offer)|limited stocks?|order (fast|now|today)|stock out|hurry|grab (this|it|yours)|this week|!!|only \u20b9|\u20b9\s?\d|before it/i;
 var FLUFF=/imagine|revolution|experience (the|limitless|ultimate)|crafted with|trusted provider|thousands|latest and greatest|look no further|perfect gift|must[- ]have|\bgrab\b|don'?t miss|many (people )?don'?t realize|isn'?t just|\bdelve|\belevate|\bunleash|game[- ]?changer|head[- ]turner|amazing|bull'?s[- ]eye|best quality|high[- ]quality materials?|top[- ]notch|second to none|eye catchy|step into|you deserve|say goodbye|why wait|allure/i;
 var HOWTO=/^(how to|step \d|slide|apply|wear (it|the|during|for|on)|use (it|the|on|this)|put|adjust|wash|clean (it|the)|insert|place|attach|press|turn (on|off)|open|take|fill|pour|spray|rub|massage|wipe|connect|plug|hold|remove|tighten|simply|first|then|after)\b/i;
 var SKIPK=/^(product name|name|title|sku|model no|item code|hsn|gst|additional information|additional info|features?|key features|description|product description|note|disclaimer|highlights?|specifications?|details|product details|about|about this item|why choose.*|benefits?|how to use|directions?)$/i;
 var KNOWN=/material|fabric|colou?r|size|weight|dimension|lxwxh|length|breadth|width|height|depth|capacity|volume|voltage|power|watt|battery|charging|adapter|runtime|warranty|pattern|fit|sleeve|neck|occasion|combo|pack|set of|ideal|suitable|package|contain|box|brand|model|type|shape|origin|closure|sole|usage|assembly|age|care|finish|mount|quantity|count|pieces|form|scent|flavou?r|handle|bristle|sponge|blade|motor|speed|range|display|connectivity|compatib/i;
 var VAGUE=/^(others?|na|n\/a|none|-|as per (availability|image|picture)|colou?r as per availability|multi ?colou?r|assorted|standard|free size)$/i;
 var VERB=/\b(is|are|stays|keeps|makes|helps|provides|allows|choose|designed|ensures|can|will|lets|gives|moves)\b/i;
 html=String(html||'');var isH=/<[a-z][^>]*>/i.test(html);
 var d=new DOMParser().parseFromString(isH?html:'<p>'+html.replace(/[<>]/g,function(c){return {'<':'&lt;','>':'&gt;'}[c]}).replace(/\r?\n/g,'<br>')+'</p>','text/html').body;
 d.querySelectorAll('script,style,iframe,svg,noscript,video').forEach(function(e){e.remove()});
 var imgs=[];d.querySelectorAll('img').forEach(function(im){var u=im.getAttribute('src')||'';if(/^https:\/\//.test(u)&&imgs.length<6){imgs.push(u);im.replaceWith('\n\u00a7I'+(imgs.length-1)+'\n')}else im.remove()});
 var seenK={},spec=[],feats=[],used={},lis=[];
 var addSpec=function(k,v){k=cl(k).replace(/[:\-\u2013]+$/,'').trim();v=cl(v).replace(/^it\s+(has|contains)\s+/i,'').replace(/[,.;:\s]+$/,'');if(!k||!v||SKIPK.test(k)||VAGUE.test(v)||k.split(' ').length>4||v.length>60||BAD.test(v)||BAD.test(k)||URG.test(k+' '+v))return false;
  var nw=v.split(' ').length;if(nw>(/package|contain|box|ideal|suitable/i.test(k)?8:6))return false;if(nw>3&&VERB.test(v))return false;if(nw>=4&&!/\d/.test(v)&&!/package|contain|box|ideal|suitable|material|fabric|colou?r|pattern|occasion/i.test(k))return false;if(!KNOWN.test(k)&&nw>=3)return false;var kk=sk(k).toLowerCase();if(seenK[kk])return true;
  v=v.replace(/^others?\s*\((.+)\)$/i,'$1').replace(/\b(\d+(\.\d+)?)\s*(gms?|gm|grams?)\b/gi,'$1 g').replace(/\b(\d+(\.\d+)?)\s*kgs\b/gi,'$1 kg');
  if(/weight/i.test(k)&&/^\d+(\.\d+)?$/.test(v))v+=' g';if(/dimension|size|lxwxh/i.test(k))v=v.replace(/\s*[*x\u00d7]\s*/gi,' x ');
  v=/brand|model|name/i.test(k)?v:sc(v).replace(/(\s)([A-Z])([a-z][a-z'-]*)/g,function(m,s1,a,b){return s1+a.toLowerCase()+b}).replace(/-([A-Z])([a-z])/g,function(m,a,b){return '-'+a.toLowerCase()+b});if(/^[a-z]/.test(v))v=v.charAt(0).toUpperCase()+v.slice(1);seenK[kk]=1;spec.push([sk(k),v]);return true};
 d.querySelectorAll('tr').forEach(function(tr){var c=[].slice.call(tr.children).map(function(x){return cl(x.textContent)}).filter(Boolean);if(c.length>=2)addSpec(c[0],c.slice(1).join(' '));tr.remove()});
 d.querySelectorAll('li').forEach(function(li){var t=cl(li.textContent.replace(/\u00a7I\d+/g,' '));var im=(li.textContent.match(/\u00a7I\d+/g)||[]).join('\n');if(t){lis.push(t);li.replaceWith('\n\u00a7L'+(lis.length-1)+'\n'+im+'\n')}else li.replaceWith('\n'+im+'\n')});
 d.querySelectorAll('br').forEach(function(b){b.replaceWith('\n')});
 d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,section').forEach(function(e){e.append('\n')});
 var LB=/\s((?:Product Name|Package Contains?|Package Contents?|In The Box|Material|Fabric|Colou?r|Pattern|Net Weight|Weight|Size|Fit|Sleeves? Type|Sleeve Length|Neck Type|Occasion|Combo(?:\/Set Of)?|Set Of|Pack Of|Ideal For|Suitable For|Length|Breadth|Width|Height|LxWxH|Dimensions?|Capacity|Brand|Power|Voltage|Wattage|Battery|Warranty|Country Of Origin|Additional Information|Shape|Model|Usage|Type)\s*[:\-\u2013])/g;
 var lines=(' '+d.textContent).replace(LB,'\n$1').split(/\n+/).map(function(t){return /^\s*\u00a7[IL]\d+\s*$/.test(t)?t.trim():cl(t)}).filter(Boolean);
 var TT=String(title||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(function(w){return w.length>2});
 var wds=function(t){return t.toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(function(x){return x.length>3})};
 var likeTitle=function(t){var w=t.toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(function(x){return x.length>2});if(!w.length||!TT.length)return false;var n=w.filter(function(x){return TT.indexOf(x)>=0}).length;return n/w.length>=0.7};
 var dup=function(t){var a=wds(t);if(!a.length)return false;return feats.some(function(f){var b=wds(f),n=a.filter(function(x){return b.indexOf(x)>=0}).length;return n/Math.min(a.length,b.length||1)>=0.6})};
 var specLike=function(t){var u=(t.match(/\d+(\.\d+)?\s*(mm|cm|m|g|kg|gm|gms|nm|w|v|mah|ml|l|inch|inches|°\s?[cf])\b/gi)||[]).length;return u>=3||(u>=2&&t.split(' ').length<14)};
 var take=function(t,src){t=sc(cl(t)).replace(/^[^:.!?]{2,40}:\s+(?=\S+(?:\s+\S+){3})/,'');t=t.charAt(0).toUpperCase()+t.slice(1);t=t.replace(/^([^\u2013:]{3,40}?)\s[\u2013\u2014-]\s+/,'$1: ').replace(/^([A-Z][A-Z' &]{3,40}[A-Z])(?=[:\s])/,function(m){return m.charAt(0)+m.slice(1).toLowerCase()});
  if(/^(combo|dimensions?|colou?r|weight|size|package|set of|pack of|in the box|made of|material|ingredients?|functions?)\b/i.test(t)||/\?/.test(t))return;var sg=t.replace(/^[^:]{2,40}:\s*/,'').split(',');if(sg.length>=4&&sg.filter(function(x){return x.trim().split(' ').length<=3}).length>=sg.length-1)return;
  if(t.length>150){var m=t.match(/^.{25,150}?[.!;](?=\s|$)/);if(m)t=m[0];else return}t=t.replace(/[.;,\s]+$/,'');
  if(t.length<18||t.length>150||BAD.test(t)||URG.test(t)||FLUFF.test(t)||HOWTO.test(t)||specLike(t)||/[?!:]$/.test(t)||/^[a-z]/.test(t)||likeTitle(t)||/^(welcome|introducing|discover|presenting)\b/i.test(t)||dup(t))return;
  feats.push(t);if(src!=null)used[src]=1};
 var lead=function(k,v,src){k=shout(cl(k));v=shout(cl(v));if(VAGUE.test(v)||BAD.test(k)||HOWTO.test(v))return;var m=v.match(/^.{12,140}?[.!;](?=\s|$)/);v=(m?m[0]:v).replace(/[.\s]+$/,'');if(v.split(' ').length>=4){take(v.charAt(0).toUpperCase()+v.slice(1),src);return}if(likeTitle(k))return;if(k.split(' ').length<=6&&v.length>=12)take(k.charAt(0).toUpperCase()+k.slice(1).toLowerCase()+' '+v.charAt(0).toLowerCase()+v.slice(1),src)};
 var cons={},prose=[],howto=false;
 lis.forEach(function(t,i){var m=t.match(/^([^:]{2,40}?)\s*[:\-\u2013]\s+(.+)$/);if(m&&m[2].length<=40&&addSpec(m[1],m[2])){cons['L'+i]=1;return}if(m&&m[2].length>40)lead(m[1],m[2],'L'+i);else take(t,'L'+i)});
 lines.forEach(function(t,i){if(/^\u00a7/.test(t))return;if(/^how to use|^directions/i.test(t))howto=true;
  var m=t.match(/^([A-Za-z][A-Za-z0-9 \/&()'.,]{1,40}?)\s*(?::|\s[-\u2013]\s)\s*(.*)$/);
  if(m){var k=m[1],v=m[2];if(!v){if(SKIPK.test(cl(k)))cons[i]=1;return}if(VAGUE.test(cl(v).replace(/[,.;\s]+$/,''))||(BAD.test(v)&&k.split(' ').length<=4)){cons[i]=1;return}if(v.length<=60&&k.split(' ').length<=4&&addSpec(k,v)){cons[i]=1;return}if(SKIPK.test(cl(k))){if(/^product name|^name|^title/i.test(cl(k))){cons[i]=1;return}if(v.length>40)prose.push([i,v]);return}if(v.length>30){lead(k,v,i);prose.push([i,t]);return}}
  if(URG.test(t)){cons[i]=1;return}if(t.length>=25)prose.push([i,t])});
 if(feats.length<5)prose.forEach(function(p){p[1].split(/(?<=[.!])\s+/).forEach(function(x){if(feats.length<5)take(x)})});
 out.hl=feats.length>=2?feats.slice(0,5).map(E):[];out.spec=spec.slice(0,12).map(function(p){return [E(p[0]),E(p[1])]});
 var hlSet=feats.map(function(f){return f.toLowerCase().replace(/[^a-z0-9]+/g,'')});
 var inHl=function(s){var z=s.toLowerCase().replace(/[^a-z0-9]+/g,'');return z.length>10&&hlSet.some(function(h){return h&&(z.indexOf(h)>=0||h.indexOf(z)>=0)})};
 var HSKIP=/^(product name|name|title|sku|features?|key features|description|product description|highlights?|specifications?|details|product details|about this item|additional information)$/i;var build=function(skipUsed){var o=[],txt=0,ul=[],hd='';var put=function(x){if(hd){o.push(hd);hd=''}o.push(x)};var flush=function(){if(ul.length){put('<ul>'+ul.join('')+'</ul>');ul=[]}};
  lines.forEach(function(t,i){var mm=t.match(/^\u00a7([IL])(\d+)$/);
   if(mm&&mm[1]==='I'){flush();var iu=imgs[+mm[2]];if(/cdn\.shopify\.com|\/cdn\/shop\//.test(iu)&&!/[?&]width=/.test(iu))iu+=(iu.indexOf('?')<0?'?':'&')+'width=900';o.push('<img src="'+E(iu)+'" alt="" loading="lazy" onload="if(this.naturalWidth&lt;480)this.remove()" onerror="this.remove()">');return}
   if(mm){var li=lis[+mm[2]];if(cons['L'+mm[2]]||URG.test(li)||FLUFF.test(li))return;if(skipUsed&&(used['L'+mm[2]]||inHl(li)))return;li=sc(li).replace(/^([^:\u2013]{2,40}?)\s[\u2013\u2014-]\s+/,'$1: ');ul.push('<li>'+E(li.replace(/[,;\s]+$/,''))+'</li>');txt+=li.length;return}
   flush();if(cons[i])return;var s=sc(t);if(URG.test(s))return;
   s=s.replace(/:\s*it (contains|has)\s+/i,': ').replace(/^(additional information|additional info|about|description|product description|key features|features|details)\s*:\s*/i,'');if(s.length<=40&&(/:$/.test(s)||s.split(' ').length<=4&&!/[.!,]/.test(s)&&/^[A-Z]/.test(s)&&t===lines[i]&&!/\d/.test(s))){hd=HSKIP.test(s.replace(/:$/,'').trim())?'':'<h4>'+E(s.replace(/:$/,''))+'</h4>';return}
   if(s.split(' ').length<3&&!/[.!]$/.test(s))return;
   if(!/[.,!;:]/.test(s)&&s.split(' ').length>=10)return;var parts=s.split(/(?<=[.!])\s+/).filter(function(x){return !URG.test(x)&&!FLUFF.test(x)&&!(skipUsed&&inHl(x))});if(!parts.length)return;var p=parts.join(' ').replace(/[,;\s]+$/,'');put('<p>'+E(p)+'</p>');txt+=p.length});
  flush();return [o.join(''),txt]};
 var r=build(true);if(r[1]<60&&!/<img/.test(r[0])&&feats.length<2)r=build(false);
 if(r[1]<30){var bits=[],g=function(re){var p=spec.filter(function(x){return re.test(x[0])})[0];return p?p[1]:''};
  var pk=g(/^pack|set of|package|in the box/i),mt=g(/^material|^fabric/i),ft=g(/^fit$/i),sl=g(/sleeve/i),nk=g(/neck/i),oc=g(/occasion/i),id=g(/ideal|suitable/i),wt=g(/weight/i),dm=g(/dimension|size/i);var L1=g(/^length$/i),B1=g(/^breadth$|^width$/i),H1=g(/^height$/i);if(!dm&&L1&&B1&&H1&&/cm|inch|mm/.test(L1+B1+H1))dm=[L1,B1,H1].map(function(x){return x.replace(/\s*(cm|mm|inch(es)?)$/i,'')}).join(' x ')+' '+((L1.match(/cm|mm|inch/i)||['cm'])[0]);
  if(pk)bits.push(/pack|set|piece/i.test(pk)?pk:'Pack of '+pk.toLowerCase());if(mt)bits.push('Made of '+mt.toLowerCase());var st=[ft&&ft.toLowerCase()+' fit',sl&&sl.toLowerCase(),nk&&nk.toLowerCase()].filter(Boolean);if(st.length)bits.push(st.join(', ').replace(/^./,function(c){return c.toUpperCase()}));if(id)bits.push('Made for '+id.toLowerCase());if(oc)bits.push('Good for '+oc.toLowerCase()+' use');if(wt)bits.push('Weighs '+wt.toLowerCase());if(dm)bits.push('Size '+dm);
  if(bits.length>=2)r=['<p>'+E(bits.join('. ')+'.')+'</p>'+r[0],99]}
 out.bh=r[1]>=30||/<img/.test(r[0])?r[0]:'';
 if(!out.hl.length&&!out.bh&&!out.spec.length){var tx=cl(d.textContent.replace(/\u00a7[IL]\d+/g,' '));if(tx.length>20)out.ov=E(tx.length>460?tx.slice(0,460).replace(/\s\S*$/,'')+'...':tx)}
}catch(e){}return out};
window.__DXset=function(k,h){if(typeof P==='undefined'||!P[k]||!P[k].live||!h)return false;var x=window.__dxBuild(h,P[k].n);if(!x.hl.length&&!x.spec.length&&!x.bh&&!x.ov)return false;DX[k]=x;return true};"""
must("const descBox=h=>", DXBUILD + "const descBox=h=>")
_n = len(re.findall(r"DX\[k\]=\{hl:\(li\.length\?li:.*?bh:String\(p\.body_html\|\|''\)\.slice\(0,60000\)\}", s))
assert _n == 1, ('dx line', _n)
s = re.sub(r"DX\[k\]=\{hl:\(li\.length\?li:.*?bh:String\(p\.body_html\|\|''\)\.slice\(0,60000\)\}", "DX[k]=window.__dxBuild(p.body_html||'',p.title)", s)
must("(DX[k]&&DX[k].hl.length?Object.assign({story:[]},DX[k]):null)",
     "(DX[k]&&(DX[k].hl.length||DX[k].spec.length||DX[k].bh||DX[k].ov)?Object.assign({story:[]},DX[k]):null)")
must("""${D?`<div class="box"><h5>Highlights</h5><div class="hl">${D.hl.map(h=>`<div>${ic('check')}<span>${h}</span></div>`).join('')}</div>
  ${D.bh?'':(D.ov?`<p class="ov">${D.ov}</p>`:'')}<div class="spec">${D.spec.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>""",
     """${D?`${D.hl.length?`<div class="box"><h5>Why buy this</h5><div class="hl">${D.hl.map(h=>`<div>${ic('check')}<span>${h}</span></div>`).join('')}</div>${!D.bh&&D.ov?`<p class="ov">${D.ov}</p>`:''}</div>`:(!D.bh&&D.ov?`<div class="box"><h5>About this product</h5><p class="ov">${D.ov}</p></div>`:'')}
  ${D.spec.length?`<div class="box"><h5>Specifications</h5><div class="spec">${D.spec.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>`:''}""")
# description pictures: store pictures only, asked at full width, and dropped when they would look soft
must("""return /^https:\\/\\/[^"'\\s<>]+$/.test(u)?`<img src="${u}" alt="" loading="lazy">`:''}""",
     """if(!/^https:\\/\\/(cdn\\.shopify\\.com|maxsmile\\.in\\/cdn)\\/[^"'\\s<>]+$/.test(u))return '';const u2=u.replace(/_(\\d+x\\d*|\\d*x\\d+)(?=\\.[a-z]{3,4}(\\?|$))/i,'').replace(/([?&])width=\\d+/,'$1');return `<img src="${u2}${u2.indexOf('?')<0?'?':'&'}width=1080" alt="" loading="lazy" data-dimg>`}""")
must("const descBox=h=>", """document.addEventListener('load',e=>{const t=e.target;if(t&&t.hasAttribute&&t.hasAttribute('data-dimg')&&t.naturalWidth<500)t.remove()},true);document.addEventListener('error',e=>{const t=e.target;if(t&&t.hasAttribute&&t.hasAttribute('data-dimg'))t.remove()},true);
const descBox=h=>""")

# 17 Dec QA pass 2: clean title separators, readable spec and description text
must("const rn=String(p.title||'').replace(/^\\d{3,5}[a-z]?\\s+/i,'').replace(/\\s+/g,' ').trim(),", "const rn=String(p.title||'').replace(/^\\d{3,5}[a-z]?\\s+/i,'').replace(/\\s+/g,' ').trim().replace(/\\s+[-\\u2013\\u2014]\\s*|\\s*[-\\u2013\\u2014]\\s+/g,', ').replace(/^[a-z]/,c=>c.toUpperCase()),")
must(".spec b{font-weight:600;color:#2b2530;overflow-wrap:anywhere}", ".spec b{font-weight:600;color:#2b2530;overflow-wrap:anywhere}.spec div{font-size:14px!important}.spec span{color:#5b5360!important}.hl div{font-size:14px!important}.pdDescB{font-size:14.5px!important;color:#2f2a35!important}.pdDescB img{display:block;max-width:100%;height:auto;margin:10px auto;border-radius:10px}.pdDescB p:empty,.pdDescB li:empty{display:none}")


# 17 Dec QA: Similar products from the same kind of product (Shopify's related picks, then same class and shared words), never a fixed list
must('const sim=Object.keys(P).filter(j=>P[j].c===x.c&&j!==k).concat(["mug","lamp","teeth","juicer"]).filter((j,i,a)=>j!==k&&a.indexOf(j)===i).slice(0,5);', 'const sim=window.__simPick?__simPick(k):[];')
must('<div class="box" style="margin-bottom:10px"><h5>Similar products</h5><div class="row" style="padding:0">${sim.map(j=>card(j)).join(\'\')}</div></div>', '${sim.length<2?\'\':`<div class="box" style="margin-bottom:10px"><h5>Similar products</h5><div class="row" style="padding:0">${sim.map(j=>card(j)).join(\'\')}</div></div>`}')
SIMJS=r"""(function(){var SC={},SP={},STOP={with:1,for:1,and:1,the:1,pack:1,set:1,pcs:1,piece:1,pieces:1,new:1,best:1,premium:1,quality:1,from:1,your:1,this:1,that:1,size:1,free:1,combo:1,women:1,womens:1,men:1,mens:1,kids:1,unisex:1,black:1,white:1,blue:1,red:1,green:1,pink:1,grey:1,gray:1};
 function W(n){return String(n||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(function(w){return w.length>=4&&!STOP[w]&&!/^\d+$/.test(w)})}
 function inS(j){var b=P[j];return b&&!b.oos&&(typeof crInStock!=='function'||crInStock(j))}
 function cls(x){try{return window.__CR?__CR.crClass(x):''}catch(e){return ''}}
 function rank(k,ks){var a=P[k];if(!a)return [];var wa=W(a.n),ca=cls(a),ta=(a.tg||[]).map(function(t){return String(t).toLowerCase().trim()}).filter(function(t){return t&&t.length>2&&!/sale|new|offer|^\d+$|christmas|winter|deal/.test(t)});
  var seen={};seen[String(a.n).toLowerCase().slice(0,40)]=1;var out=[];
  ks.forEach(function(j){if(j===k||!inS(j))return;var b=P[j],sc=0,wb=W(b.n);
   wa.forEach(function(w){if(wb.indexOf(w)>=0)sc+=2});
   if(ca&&ca!=='other'&&cls(b)===ca)sc+=3;
   if(a.ty&&b.ty&&a.ty.toLowerCase()===b.ty.toLowerCase())sc+=2;
   (b.tg||[]).forEach(function(t){if(ta.indexOf(String(t).toLowerCase().trim())>=0)sc+=1});
   if(sc>=4){var nm=String(b.n).toLowerCase().slice(0,40);if(seen[nm])return;seen[nm]=1;out.push({j:j,s:sc})}});
  return out.sort(function(x,y){return y.s-x.s}).map(function(x){return x.j})}
 window.__simPick=function(k){if(SC[k])return SC[k];var now=rank(k,Object.keys(P)).slice(0,8);var a=P[k];
  if(a&&a.live&&!SP[k]){var id=String(k).replace(/^s/,'');
   SP[k]=fetch('/recommendations/products.json?product_id='+id+'&limit=10&intent=related',{credentials:'omit'}).then(function(r){return r.ok?r.json():{}}).then(function(d){
     var rec=(d.products||[]).map(function(p){try{return window.__CR?__CR.reg(__CR.crAdapt(p)):null}catch(e){return null}}).filter(Boolean);
     var r=rec.filter(function(j){return j!==k&&inS(j)}).concat(rank(k,Object.keys(P))).filter(function(j,i,x){return x.indexOf(j)===i}).slice(0,8);SC[k]=r;
     if(typeof S!=='undefined'&&S.scr==='prod'&&S.prod===k&&r.join()!==now.join()){try{render(false)}catch(e){}}return r}).catch(function(){SC[k]=now;return now})}
  return now}})();
"""
must("const descBox=h=>", SIMJS + "const descBox=h=>")

# Readability (16 Dec QA, read as a 50-year-old buyer would): only the smallest text grows a
# little; text of 12px and up is left exactly as designed.
def _fs(m):
    v = float(m.group(1))
    n = 10.5 if v < 10 else 11 if v < 11 else 11.5 if v < 11.5 else 12 if v < 12 else v
    return 'font-size:%gpx' % n
s = re.sub(r'(<style[^>]*>)(.*?)(</style>)', lambda m: m.group(1) + re.sub(r'font-size:\s*([\d.]+)px', _fs, m.group(2)) + m.group(3), s, flags=re.S)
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
