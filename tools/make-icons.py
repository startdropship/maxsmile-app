"""Make the app icons and store artwork from stores/<id>/store.json (brand colour + white logo).
usage: python3 tools/make-icons.py <store-id>   writes assets/*.png and store-listing/<id>/*.png
The logo is never scaled up, so nothing turns soft."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sid = sys.argv[1] if len(sys.argv) > 1 else 'maxsmile'
cfg = json.load(open(os.path.join(root, 'stores', sid, 'store.json')))
red = cfg['brand']['primary']
def hx(c): c = c.lstrip('#'); return tuple(int(c[i:i+2], 16) for i in (0, 2, 4))
R = hx(red)
dark = tuple(max(0, int(v * .72)) for v in R)
logo = Image.open(os.path.join(root, 'assets', 'logo-w.png')).convert('RGBA')
logo = logo.crop(logo.getbbox())
def bg(w, h):
    im = Image.new('RGB', (w, h), R); px = ImageDraw.Draw(im)
    for y in range(h):  # soft top-left to bottom-right depth
        t = y / h; c = tuple(int(R[i] * (1 - t * .28) + dark[i] * t * .28) for i in range(3)); px.line([(0, y), (w, y)], fill=c)
    glow = Image.new('L', (w, h), 0); ImageDraw.Draw(glow).ellipse([-w*.3, -h*.45, w*.9, h*.55], fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(w // 8)); im.paste((255, 255, 255), (0, 0), glow.point(lambda v: v // 3))
    return im
def place(canvas, maxw):
    lg = logo if logo.width <= maxw else logo.resize((maxw, round(logo.height * maxw / logo.width)), Image.LANCZOS)
    canvas.paste(lg, ((canvas.width - lg.width) // 2, (canvas.height - lg.height) // 2), lg); return canvas
A = os.path.join(root, 'assets')
place(bg(1024, 1024), 640).save(os.path.join(A, 'icon.png'))
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); place(fg, 600).save(os.path.join(A, 'android-icon-foreground.png'))
bg(1024, 1024).save(os.path.join(A, 'android-icon-background.png'))
mono = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); place(mono, 600).save(os.path.join(A, 'android-icon-monochrome.png'))
sp = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); place(sp, 600).save(os.path.join(A, 'splash-icon.png'))
place(bg(48 * 8, 48 * 8), 300).resize((48, 48), Image.LANCZOS).save(os.path.join(A, 'favicon.png'))
out = os.path.join(root, 'store-listing', sid); os.makedirs(out, exist_ok=True)
place(bg(512, 512), 330).save(os.path.join(out, 'play-icon-512.png'))
place(bg(1024, 500), 600).save(os.path.join(out, 'play-feature-graphic-1024x500.png'))
print('icons written for', cfg.get('name', sid), 'colour', red)
