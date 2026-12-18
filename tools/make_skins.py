# Erzeugt fehlende Skins aus einem fertigen Skin (Standard: ginger) per Farbübertragung.
# Skins mit eigenem importierten Sheet (sheets/<skin>.*) werden nicht überschrieben.
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from recolor import transfer
ROOT = os.path.join(os.path.dirname(__file__), '..')
base = sys.argv[1] if len(sys.argv) > 1 else 'ginger'
skins = ['calico', 'tuxedo', 'siamese', 'fluffy', 'midnight', 'tortie', 'adventurer']
have_sheet = {os.path.splitext(f)[0] for f in os.listdir(os.path.join(ROOT, 'sheets'))}
src_dir = os.path.join(ROOT, 'assets', 'cats', base)
for sk in skins:
    if sk in have_sheet: print('übersprungen (eigenes Sheet):', sk); continue
    ref = Image.open(os.path.join(ROOT, 'tools', 'skin_refs', f'skin_{sk}.png'))
    out = os.path.join(ROOT, 'assets', 'cats', sk); os.makedirs(out, exist_ok=True)
    for f in os.listdir(src_dir):
        if f.endswith('.png'):
            transfer(Image.open(os.path.join(src_dir, f)), ref, sk).save(os.path.join(out, f))
    print('ok', sk)
