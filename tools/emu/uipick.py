"""Reads a uiautomator dump for tools/emu/check.sh (checkout look).

  uipick.py DUMP W H tap REGEX page|native   prints "x y" of a visible node whose text or
                                             description matches (page: inside the shop page,
                                             the widest match; native: outside any web page)
  uipick.py DUMP W H sheet                    exit 0 if the checkout sheet's own title shows
  uipick.py DUMP W H pay                      exit 0 if the checkout page shows payment choices
It only reads; check.sh decides what to tap.
"""
import re
import sys
import xml.etree.ElementTree as ET

PAY = re.compile(r'\bUPI\b|Cash on delivery|\bCOD\b|Net ?banking|\bWallets?\b|Credit card|Debit card|Payment (method|option)s?|Pay (via|using|with)', re.I)


def nodes(path):
    root = ET.parse(path).getroot()
    out, n_wv = [], [-1]

    def walk(n, wv):
        if n.get('class') == 'android.webkit.WebView':
            n_wv[0] += 1
            wv = n_wv[0]
        out.append((n, wv))
        for c in n:
            walk(c, wv)

    walk(root, -1)
    return out


def centre(n, W, H):
    b = [int(x) for x in re.findall(r'\d+', n.get('bounds', ''))]
    if len(b) != 4 or b[2] <= b[0] or b[3] <= b[1]:
        return None
    x, y = (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
    return (x, y, b[2] - b[0]) if 0 <= x < W and 0 < y < H else None


def labels(n):
    return [(n.get('text') or '').strip(), (n.get('content-desc') or '').strip()]


def main():
    path, W, H, cmd = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    try:
        ns = nodes(path)
    except Exception:
        return 1
    title = next((i for i, (n, wv) in enumerate(ns) if wv < 0 and n.get('text') == 'Checkout'), None)
    if cmd == 'tap':
        rx, where = re.compile(sys.argv[5]), sys.argv[6]
        hits = []
        for n, wv in ns:
            if (where == 'page' and wv != 0) or (where == 'native' and wv >= 0):
                continue
            c = centre(n, W, H)
            if c and any(t and rx.search(t) for t in labels(n)):
                hits.append(c)
        if not hits:
            return 1
        # in the shop page the widest match wins (the product page's own button, not a small ADD chip)
        x, y, _ = max(hits, key=lambda c: (c[2], c[1])) if where == 'page' else hits[0]
        print(x, y)
        return 0
    if cmd == 'sheet':
        return 0 if title is not None else 1
    if cmd == 'pay':
        if title is None:
            return 1
        for n, wv in ns[title + 1:]:
            if wv >= 0 and centre(n, W, H) and any(t and PAY.search(t) for t in labels(n)):
                print('payment choice:', (labels(n)[0] or labels(n)[1])[:60])
                return 0
        return 1
    return 2


if __name__ == '__main__':
    sys.exit(main())
