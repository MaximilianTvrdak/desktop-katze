# Macht aus unscharfen Ausschnitten saubere Pixel Art: verkleinern, Farben reduzieren,
# harte Alpha-Kante, dunkle 1px-Kontur ergänzen, Schatten/Linien unten entfernen.
import sys, os, json
import numpy as np
from PIL import Image

def remove_shadow(a):
    # bläulich-dunkle Pixel im unteren Bereich (Bodenschatten) entfernen
    h, w, _ = a.shape
    rgb = a[..., :3].astype(int)
    lum = rgb.mean(-1)
    bluish = (rgb[..., 2] > rgb[..., 0] + 6) & (lum < 120) & (rgb[..., 2] - rgb[..., 1] > -4)
    ys = np.where(a[..., 3].any(1))[0]
    if len(ys) == 0: return a
    y0, y1 = ys[0], ys[-1]
    lim = y1 - (y1 - y0) * 0.16
    for y in range(int(lim), y1 + 1):
        a[y, bluish[y], 3] = 0
    return a

def crop_alpha(a):
    ys, xs = np.where(a[..., 3] > 0)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def largest_blob(a):
    from collections import deque
    h, w, _ = a.shape
    m = a[..., 3] > 0
    seen = np.zeros((h, w), bool); best = None
    for y in range(h):
        for x in range(w):
            if m[y, x] and not seen[y, x]:
                q = deque([(y, x)]); seen[y, x] = True; pts = []
                while q:
                    p = q.popleft(); pts.append(p)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            Y, X = p[0] + dy, p[1] + dx
                            if 0 <= Y < h and 0 <= X < w and m[Y, X] and not seen[Y, X]:
                                seen[Y, X] = True; q.append((Y, X))
                if best is None or len(pts) > len(best): best = pts
    out = np.zeros_like(a)
    for y, x in best: out[y, x] = a[y, x]
    return out

def pixelize(img, factor=0.5, colors=28):
    a = np.array(img.convert('RGBA'))
    a = remove_shadow(a)
    a = largest_blob(a)
    a = crop_alpha(a)
    im = Image.fromarray(a)
    W, H = max(1, round(im.width * factor)), max(1, round(im.height * factor))
    # Farbe: vormultipliziert verkleinern, damit Ränder nicht ausbluten
    pre = a.astype(float); pre[..., :3] *= pre[..., 3:4] / 255
    sm = np.array(Image.fromarray(pre.clip(0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)
    al = np.array(Image.fromarray(a[..., 3]).resize((W, H), Image.BOX)).astype(float)
    rgb = np.where(al[..., None] > 0, sm[..., :3] * 255 / np.maximum(al[..., None], 1), 0).clip(0, 255)
    alpha = (al > 110).astype(np.uint8) * 255
    q = Image.fromarray(rgb.astype(np.uint8)).quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = np.zeros((H, W, 4), np.uint8)
    out[..., :3] = np.array(q); out[..., 3] = alpha
    # Kontur ergänzen: transparente Nachbarn von Randpixeln dunkel färben, wo die Kante hell ist
    rgbf = out[..., :3].astype(int)
    lum = rgbf.mean(-1)
    darkest = rgbf[alpha > 0][np.argsort(lum[alpha > 0])[:max(1, (alpha > 0).sum() // 50)]].mean(0)
    edge = np.zeros((H, W), bool)
    m = alpha > 0
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        sh = np.roll(np.roll(m, dy, 0), dx, 1)
        edge |= m & ~sh
    for y, x in zip(*np.where(edge)):
        if lum[y, x] > 95:
            out[y, x, :3] = (out[y, x, :3] * 0.35 + darkest * 0.65).astype(np.uint8)
    return Image.fromarray(out)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    factor = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        if not f.endswith('.png'): continue
        im = Image.open(os.path.join(src, f))
        pixelize(im, factor).save(os.path.join(dst, f))
