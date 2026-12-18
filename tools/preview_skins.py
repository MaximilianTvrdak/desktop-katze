from PIL import Image, ImageDraw, ImageFont
import json, sys
import re; man=json.loads(re.sub(r'^window.CAT_MANIFEST = |;\s*$','',open('assets/cats/manifest.js').read().strip()))
order=['ginger','calico','tuxedo','siamese','fluffy','midnight','tortie','adventurer']
poses=[('sit','Sitzen'),('walk_2','Laufen'),('run_2','Rennen'),('jump_fly','Springen'),('loaf','Liegen'),('sleep_0','Schlafen'),('cheer_0','Jubeln'),('hiss','Fauchen'),('grumpy','Beleidigt'),('climb_0','Klettern'),('peek','Spähen'),('eat','Fressen')]
sc=3; cw=72*sc; ch=74*sc; lw=230
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26)
f2=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
W=lw+len(poses)*cw; H=90+len(order)*ch
out=Image.new('RGBA',(W,H),(28,44,72,255)); d=ImageDraw.Draw(out)
d.text((24,26),'Desktop-Katze – alle Fellfarben',font=F,fill=(255,255,255))
for i,(p,lab) in enumerate(poses):
    d.text((lw+i*cw+cw//2-d.textlength(lab,font=f2)//2,62),lab,font=f2,fill=(190,205,230))
for j,s in enumerate(order):
    y0=90+j*ch
    d.rounded_rectangle([12,y0+6,W-12,y0+ch-6],radius=14,fill=(74,108,158,255) if j%2==0 else (66,98,146,255))
    d.text((28,y0+ch//2-14),man['skins'][s]['name'],font=F,fill=(255,255,255))
    for i,(p,lab) in enumerate(poses):
        im=Image.open(f'assets/cats/{s}/{p}.png').convert('RGBA'); im=im.resize((im.width*sc,im.height*sc),Image.NEAREST)
        out.alpha_composite(im,(lw+i*cw+(cw-im.width)//2, y0+ch-im.height-14))
out.convert('RGB').save(sys.argv[1] if len(sys.argv)>1 else 'previews/1_fellfarben.png')
