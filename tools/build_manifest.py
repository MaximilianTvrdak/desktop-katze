# Erzeugt assets/cats/manifest.json: Skins, Posen, Größen und Ankerpunkte.
import os, json, base64
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'cats')
NAMES = {'ginger': 'Ginger Tabby', 'calico': 'Calico', 'tuxedo': 'Tuxedo', 'siamese': 'Siam',
         'fluffy': 'Fluffy White', 'midnight': 'Midnight Black', 'tortie': 'Tortie', 'adventurer': 'Adventurer'}
FACING = {'hiss': -1, 'startled': -1, 'peek': -1}           # Blickrichtung der Vorlage (1 = rechts)
ANCHOR = {'climb_0': 'right', 'climb_1': 'right', 'peek': 'right', 'hang': 'top', 'dangle': 'top'}  # Sonderanker
man = {'skins': {}, 'order': list(NAMES.keys())}
for sk in sorted(os.listdir(ROOT)):
    d = os.path.join(ROOT, sk)
    if not os.path.isdir(d): continue
    poses = {}
    for f in sorted(os.listdir(d)):
        if not f.endswith('.png'): continue
        name = f[:-4]
        a = np.array(Image.open(os.path.join(d, f)).convert('RGBA'))
        ys, xs = np.where(a[..., 3] > 0)
        bottom = int(ys.max())
        # Fußpunkte: unterste 3 Zeilen -> horizontale Mitte
        feet = xs[ys >= bottom - 2]
        ax = int(round(xs.mean())) if ANCHOR.get(name) is None else int(xs.max())
        data = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(d, f), 'rb').read()).decode()
        poses[name] = {'w': int(a.shape[1]), 'h': int(a.shape[0]), 'ax': ax, 'ay': bottom + 1, 'src': data,
                       'facing': FACING.get(name, 1), 'anchor': ANCHOR.get(name, 'feet')}
    man['skins'][sk] = {'name': NAMES.get(sk, sk), 'poses': poses}

with open(os.path.join(ROOT, 'manifest.js'), 'w') as f:
    f.write('window.CAT_MANIFEST = ' + json.dumps(man) + ';\n')
print('Skins:', list(man['skins'].keys()))
