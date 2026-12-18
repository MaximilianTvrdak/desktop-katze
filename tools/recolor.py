# Überträgt Fellfarben eines Skins auf eine Pose (Perzentil-Farbübertragung),
# Augen/Nase/Ohren werden erkannt und passend umgefärbt.
import sys, os, colorsys
import numpy as np
from PIL import Image

EYE = {  # dunkel -> hell
  'ginger': ['#2a3a14', '#5f8a2a', '#9cc44a', '#d8f08a'],
  'calico': ['#3a3410', '#8a7a1c', '#c8b23a', '#f0e08a'],
  'tuxedo': ['#3a2c08', '#9a7410', '#e0b42a', '#fff09a'],
  'siamese': ['#0e2440', '#2a5aa0', '#5aa0e8', '#bfe4ff'],
  'fluffy': ['#0e2440', '#2a5aa0', '#5aa0e8', '#bfe4ff'],
  'midnight': ['#3a2c08', '#a07a10', '#e8bc2a', '#fff4a0'],
  'tortie': ['#3a1c08', '#9a4e12', '#e08a2a', '#ffd08a'],
  'adventurer': ['#2e3410', '#6e7a24', '#b0b844', '#eef08a'],
}

def hsv(rgb):
    r, g, b = [c / 255 for c in rgb]
    return colorsys.rgb_to_hsv(r, g, b)

def classify(a):
    """0 = transparent, 1 = Fell, 2 = Augen, 3 = Rosa (Nase/Ohren)"""
    h, w, _ = a.shape
    cls = np.zeros((h, w), np.uint8)
    for y in range(h):
        for x in range(w):
            if a[y, x, 3] == 0: continue
            H, Sa, V = hsv(a[y, x, :3])
            deg = H * 360
            if 65 <= deg <= 250 and Sa > 0.22 and V > 0.25: cls[y, x] = 2
            elif (deg >= 335 or deg <= 6) and 0.15 < Sa < 0.55 and V > 0.72: cls[y, x] = 3
            else: cls[y, x] = 1
    # Randpixel (an Transparenz) sind immer Kontur/Fell
    edge = np.zeros((h, w), bool)
    m = a[..., 3] > 0
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        edge |= m & ~np.roll(np.roll(m, dy, 0), dx, 1)
    cls[edge & (cls > 1)] = 1
    return cls

def lum(a):
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114

def hex2rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

def transfer(src, tgt, skin):
    src = np.array(src.convert('RGBA')).astype(float)
    tgt = np.array(tgt.convert('RGBA')).astype(float)
    cs, ct = classify(src), classify(tgt)
    Ls, Lt = lum(src), lum(tgt)
    # Zielfarben nach Helligkeit sortiert
    # Schal/Halsband (kräftiges Rot) nicht als Fellfarbe verwenden
    tr = tgt[..., 0]; tg = tgt[..., 1]; tb = tgt[..., 2]
    red = (tr > tg + 45) & (tr > tb + 45)
    sel = (ct == 1) & ~red
    tf = tgt[sel][:, :3]; tl = Lt[sel]
    order = np.argsort(tl); tf = tf[order]; tl = tl[order]
    # Quell-Perzentile
    sl = Ls[cs == 1]; s_sorted = np.sort(sl)
    out = src.copy()
    ys, xs = np.where(cs == 1)
    for y, x in zip(ys, xs):
        p = np.searchsorted(s_sorted, Ls[y, x]) / max(1, len(s_sorted) - 1)
        i = int(min(len(tf) - 1, max(0, p * (len(tf) - 1))))
        # lokaler Mittelwert der Zielfarbe um das Perzentil (glättet Rauschen)
        j0, j1 = max(0, i - 6), min(len(tf), i + 7)
        out[y, x, :3] = tf[j0:j1].mean(0)
    # Augen
    ramp = [hex2rgb(c) for c in EYE.get(skin, EYE['ginger'])]
    ey, ex = np.where(cs == 2)
    if len(ey):
        el = Ls[cs == 2]; lo, hi = el.min(), el.max() + 1e-6
        for y, x in zip(ey, ex):
            t = (Ls[y, x] - lo) / (hi - lo) * (len(ramp) - 1)
            k = int(min(len(ramp) - 2, t)); f = t - k
            out[y, x, :3] = ramp[k] * (1 - f) + ramp[k + 1] * f
    # Rosa: Ohren/Nase vom Ziel übernehmen (Mittelwert), Helligkeit behalten
    py, px = np.where(cs == 3)
    tp = tgt[ct == 3][:, :3]
    if len(py) and len(tp):
        pm = tp.mean(0); pl = lum(pm[None, None, :])[0, 0]
        for y, x in zip(py, px):
            out[y, x, :3] = np.clip(pm * (Ls[y, x] / max(pl, 1)), 0, 255)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))

if __name__ == '__main__':
    src_dir, out_dir = sys.argv[1], sys.argv[2]
    skins = ['ginger', 'calico', 'tuxedo', 'siamese', 'fluffy', 'midnight', 'tortie', 'adventurer']
    poses = [f[:-4] for f in os.listdir(src_dir) if f.endswith('.png') and not f.startswith('skin_')]
    for sk in skins:
        os.makedirs(f'{out_dir}/{sk}', exist_ok=True)
        tgt = Image.open(f'{src_dir}/skin_{sk}.png')
        tgt.save(f'{out_dir}/{sk}/sit.png')
        for p in poses:
            transfer(Image.open(f'{src_dir}/{p}.png'), tgt, sk).save(f'{out_dir}/{sk}/{p}.png')
        print('ok', sk)
