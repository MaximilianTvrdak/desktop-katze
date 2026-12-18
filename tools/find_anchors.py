# Findet pro Bild Ohren (rosa Innenohr) und Augen -> Anker für Accessoires.
import os, json, colorsys
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'cats')

def clusters(pts, maxn=2):
    if len(pts) == 0: return []
    pts = sorted(pts, key=lambda p: p[0])
    xs = [p[0] for p in pts]
    gaps = [(xs[i + 1] - xs[i], i) for i in range(len(xs) - 1)]
    if maxn == 2 and gaps:
        g, i = max(gaps)
        if g >= 3:
            a, b = pts[:i + 1], pts[i + 1:]
            return [tuple(np.mean(a, 0)), tuple(np.mean(b, 0))]
    return [tuple(np.mean(pts, 0))]

def anchors(path):
    a = np.array(Image.open(path).convert('RGBA'))
    h, w, _ = a.shape
    pink, green = [], []
    for y in range(h):
        for x in range(w):
            if a[y, x, 3] == 0: continue
            r, g, b = a[y, x, :3] / 255
            H, S, V = colorsys.rgb_to_hsv(r, g, b); H *= 360
            if (H >= 335 or H <= 14) and 0.18 < S < 0.62 and V > 0.72: pink.append((x, y))
            elif 55 < H < 170 and S > 0.2 and V > 0.2: green.append((x, y))
    # Ohren: nur obere Kopfhälfte (oberste rosa Pixel)
    ears = []
    if pink:
        ymin = min(p[1] for p in pink)
        ears = clusters([p for p in pink if p[1] <= ymin + 7])
    eyes = clusters(green) if green else []
    return {'ears': [[round(e[0], 1), round(e[1], 1)] for e in ears], 'eyes': [[round(e[0], 1), round(e[1], 1)] for e in eyes]}

if __name__ == '__main__':
    out = {}
    d = os.path.join(ROOT, 'ginger')
    for f in sorted(os.listdir(d)):
        if f.endswith('.png'): out[f[:-4]] = anchors(os.path.join(d, f))
    json.dump(out, open(os.path.join(ROOT, 'anchors.json'), 'w'), indent=1)
    for k, v in out.items(): print(k, v)
