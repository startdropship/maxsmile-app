# Free cut-outs (rembg) of real product photos + two free Unsplash scenes, for banner mock-ups only.
import io, sys, urllib.request, numpy as np
from PIL import Image
from rembg import remove, new_session
from scipy import ndimage
C = 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/'
P = {
  'belt': C + 'rechargeable-menstrual-heating-belt-electronics-650.webp',
  'ebag': C + 'electric-rechargeable-hot-water-bag-health-beauty-722.webp',
  'duck': C + 'yellow-duck-hot-water-bag-with-cover-health-personal-care-192.webp',
}
BG = {'bgA': 'https://unsplash.com/photos/F42o5XAMOnI/download?force=true&w=1800',
      'bgB': 'https://unsplash.com/photos/VSRjzIj0148/download?force=true&w=1800'}
def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60)
    return Image.open(io.BytesIO(r.read())).convert('RGB')
s = new_session('isnet-general-use')
for k, u in P.items():
    im = get(u); out = remove(im, session=s)
    a = np.asarray(out)[:, :, 3]
    lab, n = ndimage.label(a > 40)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1)); keep = 1 + int(np.argmax(sizes))
        m = lab == keep; arr = np.asarray(out).copy(); arr[~m, 3] = 0; out = Image.fromarray(arr)
    out = out.crop(out.getbbox()); out.save(f'/tmp/art/{k}.png'); print(k, out.size)
for k, u in BG.items():
    im = get(u); im.thumbnail((1800, 1800)); im.save(f'/tmp/art/{k}.jpg', quality=90); print(k, im.size)
