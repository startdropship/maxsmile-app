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
  sec.querySelector('.rlSnd').textContent=muted?'Tap for sound':'Sound on';__post({t:'video',id:id})}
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
   muted=!muted;var f=sec.querySelector('.rlFrame');if(f){if(f.tagName==='VIDEO'){f.muted=muted;if(f.paused)f.play()}else cmd(f,muted?'mute':'unMute')}var b=sec.querySelector('.rlSnd');if(b)b.textContent=muted?'Tap for sound':'Sound on';return}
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
