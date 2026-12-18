# Importiert ein Nano-Banana-Sprite-Sheet (7 Zeilen x 6 Spalten, Magenta-Hintergrund)
# und erzeugt saubere Pixel-Art-Einzelbilder in assets/cats/<skin>/.
#   python3 tools/import_sheet.py <bild> <skin> [--target 52]
import sys, os, json, argparse
import numpy as np
from PIL import Image
from collections import deque

NAMES = [
    ['walk_0', 'walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5'],
    ['run_0', 'run_1', 'run_2', 'run_3', 'run_4', 'run_5'],
    ['jump_crouch', 'jump_takeoff', 'jump_fly', 'jump_fall', 'jump_land', 'jump_recover'],
    ['sit', 'sit_blink', 'sit_tail', 'sit_lick', 'sit_yawn', 'sit_purr'],
    ['loaf', 'loaf_blink', 'sleep_0', 'sleep_1', 'belly', 'stretch'],
    ['cheer_0', 'cheer_1', 'hiss', 'grumpy', 'startled', 'dangle'],
    ['climb_0', 'climb_1', 'hang', 'peek', 'eat', 'swat'],
]

def key_mask(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    mag = np.minimum(r, b) - g          # "Magenta-heit"
    return mag < 70                      # True = Vordergrund

def components(fg):
    h, w = fg.shape
    lab = np.zeros((h, w), np.int32); comps = []; n = 0
    for y in range(h):
        for x in range(w):
            if fg[y, x] and not lab[y, x]:
                n += 1; q = deque([(y, x)]); lab[y, x] = n; cnt = 0
                x0 = x1 = x; y0 = y1 = y
                while q:
                    a, b = q.popleft(); cnt += 1
                    x0 = min(x0, b); x1 = max(x1, b); y0 = min(y0, a); y1 = max(y1, a)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            Y, X = a + dy, b + dx
                            if 0 <= Y < h and 0 <= X < w and fg[Y, X] and not lab[Y, X]:
                                lab[Y, X] = n; q.append((Y, X))
                comps.append(dict(id=n, area=cnt, x0=x0, x1=x1, y0=y0, y1=y1, cx=(x0 + x1) / 2, cy=(y0 + y1) / 2))
    return lab, comps

def despill(rgb, fg):
    """Magenta-Saum an Kanten entfernen (JPEG-Ränder)."""
    out = rgb.copy().astype(int)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    spill = (np.minimum(r, b) - g) > 8
    # nur in Kantennähe (2px zum Hintergrund) als Saum behandeln
    near = np.zeros_like(fg)
    bgm = ~fg
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            near |= np.roll(np.roll(bgm, dy, 0), dx, 1)
    spill &= near
    # Kantenpixel mit Magenta-Stich -> Farbe des dunkelsten Nachbarn im Inneren
    h, w = fg.shape
    ys, xs = np.where(fg & spill)
    for y, x in zip(ys, xs):
        best = None
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                Y, X = y + dy, x + dx
                if 0 <= Y < h and 0 <= X < w and fg[Y, X] and not spill[Y, X]:
                    c = out[Y, X]
                    if best is None or c.sum() < best.sum(): best = c
        if best is not None: out[y, x] = best
        else:
            m = min(r[y, x], b[y, x])
            out[y, x] = [min(r[y, x], g[y, x] + 30), g[y, x], min(b[y, x], g[y, x] + 20)]
    return out.clip(0, 255).astype(np.uint8)

def pixelize(rgba, factor, colors=64):
    from PIL import ImageFilter
    a = rgba.copy()
    sharp = np.array(Image.fromarray(a[..., :3]).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2)))
    a[..., :3] = sharp
    im = Image.fromarray(a)
    W, H = max(1, round(im.width * factor)), max(1, round(im.height * factor))
    pre = a.astype(float); pre[..., :3] *= pre[..., 3:4] / 255
    sm = np.array(Image.fromarray(pre.clip(0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)
    al = np.array(Image.fromarray(a[..., 3]).resize((W, H), Image.BOX)).astype(float)
    rgb = np.where(al[..., None] > 0, sm[..., :3] * 255 / np.maximum(al[..., None], 1), 0).clip(0, 255)
    alpha = (al > 105).astype(np.uint8) * 255
    q = Image.fromarray(rgb.astype(np.uint8)).quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGB')
    out = np.zeros((H, W, 4), np.uint8); out[..., :3] = np.array(q); out[..., 3] = alpha
    # helle Randpixel abdunkeln -> durchgehende Kontur
    m = alpha > 0
    lumv = out[..., :3].astype(int).mean(-1)
    if m.sum():
        dark = out[..., :3][m][np.argsort(lumv[m])[:max(1, m.sum() // 40)]].astype(float).mean(0)
        edge = np.zeros_like(m)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            edge |= m & ~np.roll(np.roll(m, dy, 0), dx, 1)
        for y, x in zip(*np.where(edge)):
            if lumv[y, x] > 100: out[y, x, :3] = (out[y, x, :3] * 0.4 + dark * 0.6).astype(np.uint8)
    # Rest-Saum: lila/magenta Pixel durch dunkelsten Nachbarn ersetzen
    import colorsys
    for y, x in zip(*np.where(out[..., 3] > 0)):
        r, g, b = [v / 255 for v in out[y, x, :3]]
        hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
        on_edge = any(not (0 <= y + dy < H and 0 <= x + dx < W) or out[y + dy, x + dx, 3] == 0 for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if ((hh * 360 > 280 or hh * 360 < 2) and ss > 0.3 and b > g + 0.08) or (on_edge and (hh * 360 > 330 or hh * 360 < 6) and ss > 0.5 and r > 0.55):
            best = None
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    Y, X = y + dy, x + dx
                    if 0 <= Y < H and 0 <= X < W and out[Y, X, 3] and (Y, X) != (y, x):
                        c = out[Y, X, :3].astype(int)
                        if c[2] <= c[1] + 10 and (best is None or c.sum() < best.sum()): best = c
            out[y, x, :3] = best if best is not None else (out[y, x, :3] * np.array([0.6, 0.5, 0.4])).astype(np.uint8)
    return out

def strip_lines(rgba, vertical=True, horizontal=True):
    """Dünne Linien (Wand beim Spähen, Stange beim Hängen) entfernen."""
    a = rgba.copy(); m = a[..., 3] > 0
    h, w = m.shape
    if vertical:
        colsum = m.sum(0)
        for x in range(w):
            thin = all(colsum[k] < h * 0.45 for k in (x - 3, x + 3) if 0 <= k < w)
            if colsum[x] > h * 0.75 and thin:
                a[:, max(0, x - 1):x + 2, 3] = 0
    if horizontal:
        rowsum = m.sum(1)
        for y in range(min(10, h)):
            if rowsum[y] > w * 0.75:
                a[y, :, 3] = 0
    return a

def crop(a):
    ys, xs = np.where(a[..., 3] > 0)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('image'); ap.add_argument('skin')
    ap.add_argument('--target', type=float, default=60, help='Höhe der sitzenden Katze in Pixeln')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'assets', 'cats'))
    ap.add_argument('--preview', default=None)
    args = ap.parse_args()
    src = np.array(Image.open(args.image).convert('RGB'))
    fg = key_mask(src)
    lab, comps = components(fg)
    big = [c for c in comps if c['area'] > 400 and (c['x1'] - c['x0']) > 6]
    small = [c for c in comps if c not in big and c['area'] >= 4]
    # kleine Teile (Schnurrhaare, Krümel, Zzz) dem nächsten großen zuordnen
    owner = {c['id']: c['id'] for c in big}
    for s in small:
        best, bd = None, 1e9
        for b in big:
            dx = max(b['x0'] - s['x1'], s['x0'] - b['x1'], 0); dy = max(b['y0'] - s['y1'], s['y0'] - b['y1'], 0)
            d = (dx * dx + dy * dy) ** 0.5
            if d < bd: bd, best = d, b
        if best is not None and bd <= 8: owner[s['id']] = best['id']
    # Zeilen bilden
    big.sort(key=lambda c: c['cy'])
    rows = []
    for c in big:
        if rows and abs(rows[-1][-1]['cy'] - c['cy']) < (c['y1'] - c['y0']) * 0.6 + 10: rows[-1].append(c)
        else: rows.append([c])
    # Zeilen über die Mittelpunkte robuster trennen
    rows = [sorted(r, key=lambda c: c['cx']) for r in rows]
    print('Gefundene Zeilen:', [len(r) for r in rows])
    if len(rows) != 7 or any(len(r) != 6 for r in rows):
        print('WARNUNG: erwartet 7x6 Bilder – prüfe das Vorschaubild.')
    # Skalierung aus der Sitz-Zeile
    sit_h = np.median([c['y1'] - c['y0'] + 1 for c in rows[3]]) if len(rows) > 3 else 110
    factor = args.target / sit_h
    outdir = os.path.join(args.out, args.skin); os.makedirs(outdir, exist_ok=True)
    rgb = despill(src, fg)
    frames = {}
    for ri, row in enumerate(rows[:7]):
        for ci, c in enumerate(row[:6]):
            name = NAMES[ri][ci]
            ids = [k for k, v in owner.items() if v == c['id']]
            sel = np.isin(lab, ids)
            ys, xs = np.where(sel)
            y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
            a = np.zeros((y1 - y0 + 1, x1 - x0 + 1, 4), np.uint8)
            a[..., :3] = rgb[y0:y1 + 1, x0:x1 + 1]
            a[..., 3] = sel[y0:y1 + 1, x0:x1 + 1] * 255
            if name == 'peek': a = crop(strip_lines(a, True, False))
            if name == 'hang': a = crop(strip_lines(a, False, True))
            p = crop(pixelize(a, factor))
            Image.fromarray(p).save(os.path.join(outdir, name + '.png'))
            frames[name] = p
    print('Gespeichert:', len(frames), 'Bilder in', outdir, '(Faktor %.3f)' % factor)
    if args.preview:
        sc = 3; cw, ch = 70 * sc, 64 * sc
        out = Image.new('RGBA', (6 * cw, 7 * ch), (58, 106, 168, 255))
        for ri in range(7):
            for ci in range(6):
                n = NAMES[ri][ci]
                if n not in frames: continue
                im = Image.fromarray(frames[n]); im = im.resize((im.width * sc, im.height * sc), Image.NEAREST)
                out.alpha_composite(im, (ci * cw + (cw - im.width) // 2, ri * ch + ch - im.height - 4))
        out.save(args.preview)

if __name__ == '__main__':
    main()
