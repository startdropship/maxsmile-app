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
must("const img=k=>`img/${k}.jpg`;", "const img=k=>__R('img/'+k+'.jpg');")
must('th:"img/v/"+v.ks[0]+".jpg"', 'th:__R("img/v/"+v.ks[0]+".jpg")')
must('src="img/pay/${k}.${["visa","mastercard","phonepe","paytm"].includes(k)?"svg":"png"}"',
     'src="${__R("img/pay/"+k+"."+(["visa","mastercard","phonepe","paytm"].includes(k)?"svg":"png"))}"')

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
.phone{width:390px!important;border-radius:0!important;padding:0!important;box-shadow:none!important;transform:none!important;margin:0!important;background:transparent!important}
.screen{width:390px!important;height:100%!important;border-radius:0!important}
.status{height:var(--sat,47px)!important;padding:0!important;min-height:0!important}
.status>*{display:none!important}
.tabs{padding-bottom:var(--sab,22px)!important}
.rlFrame{position:absolute;inset:0;width:100%;height:100%;border:0;z-index:3;background:#000}
.rlClose{position:absolute;right:12px;top:calc(var(--sat,47px) + 56px);z-index:4;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font:700 18px/36px 'Plus Jakarta Sans',sans-serif}
*{-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}
</style>"""
must('</head>', APPCSS + '\n</head>')

# 6. scale the 390px design to the screen, real safe areas
must("function fit(){const ph=document.getElementById('phone');const box=ph.parentElement;const w=Math.min(box.clientWidth||410,innerWidth-24);const sc=Math.min(1,w/410,(innerHeight-32)/864>0.55?(innerHeight-32)/864:1);ph.style.transform=`scale(${sc})`;ph.style.marginBottom=`${(sc-1)*864}px`;ph.style.marginLeft=ph.style.marginRight=`${(sc-1)*205}px`}",
     "function fit(){const ph=document.getElementById('phone');const z=(innerWidth||390)/390;ph.style.zoom=z;ph.style.height=((innerHeight||844)/z)+'px';const st=document.documentElement.style;const ins=window.__INSETS||{top:47,bottom:22};st.setProperty('--sat',(ins.top/z)+'px');st.setProperty('--sab',Math.max(8,ins.bottom/z)+'px')}")

# 7. inline video play
must('<button class="rlPlay" data-toastmsg="In the app this plays the YouTube Short right here">',
     '<button class="rlPlay" data-play="${v.id}" data-psrc="${v.src||\'yt\'}">')

BRIDGE = r"""<script>
window.__R=function(p){return (window.__IMG&&window.__IMG[p])||p};
window.__post=function(m){try{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(m));else if(window.parent&&window.parent!==window)window.parent.postMessage(JSON.stringify(m),'*')}catch(e){}};
window.addEventListener('error',function(e){__post({t:'error',m:String(e.message),l:e.lineno})});
(function(){
 function stopAll(){document.querySelectorAll('.rlFrame,.rlClose').forEach(function(x){x.remove()})}
 window.__stopVideo=stopAll;
 document.addEventListener('click',function(e){
  var pb=e.target.closest&&e.target.closest('[data-play]');
  if(pb){e.preventDefault();e.stopImmediatePropagation();stopAll();
   var id=pb.getAttribute('data-play'),src=pb.getAttribute('data-psrc'),sec=pb.closest('.rl');
   var u=src==='ig'?'https://www.instagram.com/reel/'+id+'/embed/':'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&rel=0&modestbranding=1&controls=1&loop=1&playlist='+id;
   var f=document.createElement('iframe');f.className='rlFrame';f.src=u;f.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');f.setAttribute('allowfullscreen','');f.setAttribute('playsinline','');f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
   var c=document.createElement('button');c.className='rlClose';c.setAttribute('aria-label','Close video');c.textContent='×';c.onclick=function(ev){ev.stopPropagation();stopAll()};
   sec.appendChild(f);sec.appendChild(c);__post({t:'video',id:id});return}
  var wa=e.target.closest&&e.target.closest('[data-wa]');
  if(wa){e.preventDefault();e.stopImmediatePropagation();var k=wa.getAttribute('data-wa'),p=(window.P||{})[k];
   __post({t:'share',text:(p?p.n+' at MaxSmile: ':'MaxSmile: ')+'https://maxsmile.in/search?q='+encodeURIComponent(p?p.n:'')});return}
 },true);
 document.addEventListener('scroll',function(e){if(e.target&&e.target.id==='reel'){var f=document.querySelector('.rlFrame');if(f){var s=f.closest('.rl');var r=document.getElementById('reel');if(Math.abs(s.offsetTop-r.scrollTop)>r.clientHeight/2)stopAll()}}},true);
})();
(function(){var last='';function bar(){var st=document.querySelector('#app .status');var c=st?getComputedStyle(st).backgroundColor:'rgb(255,255,255)';var m=c.match(/\d+(\.\d+)?/g)||[255,255,255];var L=(0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255;var v=L<0.6?'light':'dark';if(v+c!==last){last=v+c;__post({t:'bar',style:v,color:c})}}
 document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('app');if(a){new MutationObserver(function(){requestAnimationFrame(bar)}).observe(a,{childList:true});bar()}});})();
window.__back=function(){if(document.querySelector('.rlFrame')){__stopVideo();return true}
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
