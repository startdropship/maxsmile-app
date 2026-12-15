"""Make the seasonal app icons (home-screen icon that changes with the festival or season).
usage: python3 tools/make-seasonal-icons.py
Writes assets/icons/seasonal/<id>.png (iOS, 1024x1024, no transparency),
<id>-fg.png (Android adaptive foreground) and <id>-bg.png (Android adaptive background).
The white MaxSmile logo comes unchanged from assets/android-icon-foreground.png; each icon gets the
theme's colours (src/data/catalog.json) and one small mark drawn with vector shapes at 4x, then
reduced once, so edges stay crisp. See docs/seasonal-icons.md."""
import json, math, os
from PIL import Image, ImageDraw, ImageFilter

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(root, 'assets')
OUT = os.path.join(A, 'icons', 'seasonal')
os.makedirs(OUT, exist_ok=True)
themes = json.load(open(os.path.join(root, 'src', 'data', 'catalog.json')))['themes']

N = 1024          # icon size
S = 4             # supersampling for the mark
LOGO_SHIFT = 30   # logo moves down a little so logo + mark sit centred together
MC = (512, 322)   # mark centre (1024 units), inside Android's 66/108 safe circle
K = 1.12          # mark scale: the shapes below are drawn in a box about 200 units wide


def hx(c):
    c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def bg(top, bottom):
    """Same depth as the default icon: vertical blend plus a soft top-left glow."""
    im = Image.new('RGB', (N, N), top); d = ImageDraw.Draw(im)
    for y in range(N):
        t = y / N; d.line([(0, y), (N, y)], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))
    glow = Image.new('L', (N, N), 0); ImageDraw.Draw(glow).ellipse([-N * .3, -N * .45, N * .9, N * .55], fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(N // 8))
    im.paste((255, 255, 255), (0, 0), glow.point(lambda v: v // 3))
    return im


# ---- vector helpers, all in 1024 units relative to the mark centre ----
class Pen:
    def __init__(self):
        self.im = Image.new('RGBA', (N * S, N * S), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)

    def p(self, x, y): return ((MC[0] + x * K) * S, (MC[1] + y * K) * S)

    def circle(self, x, y, r, fill):
        cx, cy = self.p(x, y); r *= K * S; self.d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)

    def ring(self, x, y, r, w, col):
        cx, cy = self.p(x, y); r *= K * S; self.d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=round(w * K * S))

    def poly(self, pts, fill): self.d.polygon([self.p(x, y) for x, y in pts], fill=fill)

    def line(self, x1, y1, x2, y2, w, col):
        self.d.line([self.p(x1, y1), self.p(x2, y2)], fill=col, width=round(w * K * S))
        self.circle(x1, y1, w / 2, col); self.circle(x2, y2, w / 2, col)

    def rect(self, x1, y1, x2, y2, fill, rad=0):
        self.d.rounded_rectangle([*self.p(x1, y1), *self.p(x2, y2)], radius=rad * K * S, fill=fill)

    def done(self): return self.im.resize((N, N), Image.LANCZOS)


def rot(x, y, a):
    c, s = math.cos(a), math.sin(a); return x * c - y * s, x * s + y * c


def star(cx, cy, ro, ri, n=5, a0=-math.pi / 2):
    return [(cx + (ro if i % 2 == 0 else ri) * math.cos(a0 + i * math.pi / n),
             cy + (ro if i % 2 == 0 else ri) * math.sin(a0 + i * math.pi / n)) for i in range(2 * n)]


def drop(cx, cy, r, h):
    """Teardrop pointing up: round bottom of radius r centred at (cx, cy), tip h above that centre."""
    f = math.acos(r / h)
    a0, a1 = -math.pi / 2 + f, 3 * math.pi / 2 - f   # tangent points, arc runs round the bottom
    return [(cx, cy - h)] + [(cx + r * math.cos(a0 + (a1 - a0) * i / 48), cy + r * math.sin(a0 + (a1 - a0) * i / 48)) for i in range(49)]


W = (255, 255, 255, 255)


def m_christmas(p, gold):
    for i, (y, w) in enumerate([(-30, 54), (12, 72), (54, 92)]):
        p.poly([(0, y - 62 + i * 6), (-w, y + 12), (w, y + 12)], W)
    p.rect(-13, 66, 13, 92, W, 3)
    p.poly(star(0, -82, 24, 10), gold)


def m_newyear(p, gold):
    for i in range(12):
        a = i * math.pi / 6; L = 88 if i % 2 == 0 else 62
        x1, y1 = rot(0, -26, a); x2, y2 = rot(0, -L, a)
        p.line(x1, y1, x2, y2, 12, gold if i % 2 == 0 else W)
    p.circle(0, 0, 16, W)


def m_winter(p, gold):
    for i in range(6):
        a = i * math.pi / 3
        x, y = rot(0, -90, a); p.line(0, 0, x, y, 13, W)
        for d, b in [(46, 32), (70, 20)]:
            bx, by = rot(0, -d, a)
            for sgn in (-1, 1):
                vx, vy = rot(0, -b, a + sgn * math.pi / 3)
                p.line(bx, by, bx + vx, by + vy, 10, W)
    p.circle(0, 0, 14, W)


def m_diwali(p, gold):
    # flame first, then the clay bowl in front of its base
    p.poly(drop(0, -14, 30, 96), (255, 196, 60, 255))
    p.poly(drop(0, -8, 15, 52), (255, 246, 214, 255))
    pts = [(-92, 14), (92, 14)]
    for i in range(41):
        t = math.pi * i / 40; pts.append((92 * math.cos(t), 14 + 70 * math.sin(t)))
    p.poly(pts, (240, 134, 44, 255))
    p.rect(-96, 6, 96, 24, (255, 214, 120, 255), 9)


def m_holi(p, gold):
    for x, y, r, c in [(-34, -30, 42, '#ff4fa3'), (36, -34, 36, '#ffc531'), (32, 36, 44, '#22b8cf'),
                       (-38, 40, 34, '#7cd147')]:
        p.circle(x, y, r, hx(c) + (255,))
    p.circle(0, 2, 22, W)


def m_onam(p, gold):
    for i in range(12):  # pookalam: petal ring, then rings of colour
        a = i * math.pi / 6; x, y = rot(0, -70, a); p.circle(x, y, 24, (255, 205, 40, 255))
    p.circle(0, 0, 70, (255, 140, 26, 255))
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 8; x, y = rot(0, -40, a); p.circle(x, y, 17, W)
    p.circle(0, 0, 28, (214, 40, 40, 255))
    p.circle(0, 0, 11, (255, 205, 40, 255))


def m_independence(p, gold):
    p.line(-86, -88, -86, 92, 12, W)
    x1, x2, y0, h = -76, 96, -82, 40
    p.rect(x1 - 6, y0 - 6, x2 + 6, y0 + 3 * h + 6, W, 10)
    p.rect(x1, y0, x2, y0 + h, hx('#ff9933') + (255,), 5)
    p.rect(x1, y0 + h, x2, y0 + 2 * h, W)
    p.rect(x1, y0 + 2 * h, x2, y0 + 3 * h, hx('#138808') + (255,), 5)
    cx = (x1 + x2) / 2; p.ring(cx, y0 + 1.5 * h, 15, 5, hx('#0b3d91') + (255,)); p.circle(cx, y0 + 1.5 * h, 4, hx('#0b3d91') + (255,))


def m_rakhi(p, gold):
    p.line(-96, 0, 96, 0, 10, W)
    for i in range(8):
        a = i * math.pi / 4; x, y = rot(0, -44, a); p.circle(x, y, 26, hx('#ffb703') + (255,))
    p.circle(0, 0, 40, W)
    p.circle(0, 0, 26, hx('#d81b60') + (255,))
    p.circle(0, 0, 10, hx('#ffb703') + (255,))


def m_navratri(p, gold):
    for sgn in (-1, 1):  # two crossed dandiya sticks
        a = sgn * math.pi / 4
        x1, y1 = rot(0, -98, a); x2, y2 = rot(0, 98, a)
        p.line(x1, y1, x2, y2, 22, hx('#ffb300') + (255,))
        for d in (-62, 62):
            bx, by = rot(0, d, a); ex, ey = rot(0, d + 12, a); p.line(bx, by, ex, ey, 24, W)
    p.circle(0, 0, 14, W)


def m_valentine(p, gold):
    pts = []
    for i in range(120):
        t = 2 * math.pi * i / 120
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((x * 5.6, y * 5.6 + 6))
    p.poly(pts, hx('#ff8fab') + (255,))
    p.line(-48, -36, -30, -52, 10, (255, 255, 255, 230))


def m_summer(p, gold):
    for i in range(12):
        a = i * math.pi / 6
        p.poly([rot(-12, -58, a), rot(12, -58, a), rot(0, -96, a)], hx('#ffc93c') + (255,))
    p.circle(0, 0, 50, hx('#ffc93c') + (255,))
    p.circle(0, 0, 36, (255, 228, 120, 255))


def m_monsoon(p, gold):
    blue = hx('#9be3ee') + (255,)
    for x in (-44, 4, 52):
        p.poly(drop(x, 74, 13, 34), blue)
    p.circle(-42, -6, 36, W); p.circle(8, -30, 48, W); p.circle(54, 0, 32, W)
    p.rect(-78, -6, 86, 32, W, 18)


MARKS = {
    'christmas': (m_christmas, '#ffd54a'), 'newyear': (m_newyear, '#f2c14e'), 'winter': (m_winter, None),
    'diwali': (m_diwali, None), 'holi': (m_holi, None), 'onam': (m_onam, None),
    'independence': (m_independence, None), 'rakhi': (m_rakhi, None), 'navratri': (m_navratri, None),
    'valentine': (m_valentine, None), 'summer': (m_summer, None), 'monsoon': (m_monsoon, None),
}

logo = Image.open(os.path.join(A, 'android-icon-foreground.png')).convert('RGBA')
shifted = Image.new('RGBA', (N, N), (0, 0, 0, 0)); shifted.paste(logo, (0, LOGO_SHIFT), logo)

for tid, (fn, gold) in MARKS.items():
    pal = themes[tid]['palette']
    top, bottom = hx(pal['brand']), hx(pal['brandDark'])
    pen = Pen(); fn(pen, hx(gold or pal['gold']) + (255,)); mark = pen.done()
    fg = Image.alpha_composite(shifted, mark)
    back = bg(top, bottom)
    ios = back.convert('RGBA'); ios = Image.alpha_composite(ios, fg).convert('RGB')
    ios.save(os.path.join(OUT, f'{tid}.png'))
    fg.save(os.path.join(OUT, f'{tid}-fg.png'))
    back.save(os.path.join(OUT, f'{tid}-bg.png'))
    print(tid, pal['brand'])
