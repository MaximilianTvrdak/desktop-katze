# Schneidet einzelne Katzen-Sprites aus der Vorlage (RGBA, freigestellt, ohne Schatten).
import sys, json, os
import numpy as np
from PIL import Image
from collections import deque
sys.path.insert(0, os.path.dirname(__file__))
from extract_ref import bg_mask, components, ROWS, S, im  # noqa (lädt Bild über argv)

OUTDIR = sys.argv[3]
os.makedirs(OUTDIR, exist_ok=True)
# name: (zeile, komponenten-index, optional: y-Grenze (crop-relativ), x-Grenze, spiegeln)
SPR = {
  'skin_ginger': ('skins', 0), 'skin_calico': ('skins', 1), 'skin_tuxedo': ('skins', 2), 'skin_siamese': ('skins', 3),
  'skin_fluffy': ('skins', 4), 'skin_midnight': ('skins', 5), 'skin_tortie': ('skins', 6), 'skin_adventurer': ('skins', 7),
  'idle_purr': ('actions', 0), 'walk': ('actions', 1), 'crouch': ('actions', 2), 'leap': ('actions', 3),
  'land': ('actions', 5), 'sleep': ('actions', 6), 'climb': ('actions', 7),
  'lie_chrome': ('inter', 0), 'trot': ('inter', 1), 'perch': ('inter', 2), 'leap2': ('inter', 6),
  'cheer': ('inter', 7), 'angry': ('inter', 8), 'cuddle': ('inter', 9), 'peek': ('inter', 10),
}
cache = {}
meta = {}
for name, (row, idx) in SPR.items():
    if row not in cache:
        x0, y0, x1, y1 = ROWS[row]
        X0, Y0, X1, Y1 = int(x0 * S), int(y0 * S), int(x1 * S), int(y1 * S)
        c = im[Y0:Y1, X0:X1]
        m = bg_mask(c)
        lab, comps = components(~m)
        big = sorted([k for k in comps if k['area'] > 300 and (k['y1'] - k['y0']) > 6], key=lambda k: k['x0'])
        cache[row] = (c, m, lab, big)
    c, m, lab, big = cache[row]
    k = big[idx]
    pad = 2
    ys, xs = slice(max(0, k['y0'] - pad), k['y1'] + pad + 1), slice(max(0, k['x0'] - pad), k['x1'] + pad + 1)
    sub = c[ys, xs]
    keep = (lab[ys, xs] == k['id'])
    rgba = np.zeros(sub.shape[:2] + (4,), np.uint8)
    rgba[..., :3] = sub.clip(0, 255)
    rgba[..., 3] = keep * 255
    Image.fromarray(rgba).save(f"{OUTDIR}/{name}.png")
    meta[name] = dict(w=int(rgba.shape[1]), h=int(rgba.shape[0]))
    print(name, rgba.shape[1], rgba.shape[0])
json.dump(meta, open(f"{OUTDIR}/meta.json", 'w'), indent=1)
