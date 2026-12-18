# Schneidet Katzen aus der Vorlage aus: Hintergrund weg, größte Form behalten.
import sys, json
import numpy as np
from PIL import Image
from collections import deque

SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else "."
im = np.array(Image.open(SRC).convert('RGB')).astype(np.int32)
S = 1184/919
ROWS = {'skins': (25, 750, 895, 852), 'actions': (25, 895, 895, 990), 'inter': (25, 1040, 895, 1140)}

def bg_mask(c):
    h, w, _ = c.shape
    # Hintergrundfarbe pro Zeile aus den Rändern schätzen
    border = np.concatenate([c[:, :3].reshape(-1, 3), c[:, -3:].reshape(-1, 3)])
    ref = np.median(border, axis=0)
    d = np.sqrt(((c - ref) ** 2).sum(-1))
    lum = c.mean(-1)
    bluish = (c[..., 2] > c[..., 0] + 8)
    cand = (d < 34) | (bluish & (np.abs(lum - ref.mean()) < 40) & (c.std(-1) < 30))
    # Flutfüllung vom Rand
    m = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x]: m[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not m[y, x]: m[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            Y, X = y + dy, x + dx
            if 0 <= Y < h and 0 <= X < w and not m[Y, X] and cand[Y, X]:
                m[Y, X] = True; q.append((Y, X))
    return m

def components(fg):
    h, w = fg.shape
    lab = np.zeros((h, w), np.int32); n = 0; out = []
    for y in range(h):
        for x in range(w):
            if fg[y, x] and not lab[y, x]:
                n += 1; q = deque([(y, x)]); lab[y, x] = n; pts = []
                while q:
                    a, b = q.popleft(); pts.append((a, b))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            Y, X = a + dy, b + dx
                            if 0 <= Y < h and 0 <= X < w and fg[Y, X] and not lab[Y, X]:
                                lab[Y, X] = n; q.append((Y, X))
                ys = [p[0] for p in pts]; xs = [p[1] for p in pts]
                out.append(dict(id=n, area=len(pts), x0=min(xs), x1=max(xs), y0=min(ys), y1=max(ys)))
    return lab, out

if __name__ == '__main__':
    res = {}
    for name, (x0, y0, x1, y1) in ROWS.items():
        X0, Y0, X1, Y1 = int(x0 * S), int(y0 * S), int(x1 * S), int(y1 * S)
        c = im[Y0:Y1, X0:X1]
        m = bg_mask(c)
        lab, comps = components(~m)
        big = sorted([k for k in comps if k['area'] > 300], key=lambda k: k['x0'])
        res[name] = [dict(k, X0=X0, Y0=Y0) for k in big]
        print(name, [(k['x0'], k['x1'], k['y0'], k['y1'], k['area']) for k in big])
        vis = c.copy().astype(np.uint8); vis[m] = [255, 0, 255]
        Image.fromarray(vis).save(f"{OUT}/mask_{name}.png")
    json.dump(res, open(f"{OUT}/boxes.json", 'w'))
