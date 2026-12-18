# Sprite-Sheets mit Nano Banana erstellen

So bekommt jede Katze echte, flüssige Animationen im Stil deiner Vorlage.

## Ablauf

1. Öffne Gemini (Nano Banana) und **hänge deine Vorlage an** (das Bild „Desktop Pet Cat – Variations & Animations“).
2. Kopiere **Prompt 1** hinein. Ergebnis: das Sprite-Sheet der **Ginger-Tabby-Katze**.
3. Für jeden weiteren Skin: Lass das fertige Ginger-Sheet im Chat und schick **Prompt 2** mit dem Namen des Skins. So bleiben Posen und Größen identisch, nur das Fell ändert sich.
4. **Wichtig:** Lade jedes Bild über **„Herunterladen“** in voller Auflösung herunter. Bitte keinen Screenshot machen, der ist zu unscharf.
5. Schick mir die Bilder hier in den Chat. Ich schneide sie automatisch zu, mache sie pixelscharf und baue sie ein.

Wenn ein Bild nicht exakt im Raster ist, ist das kein Problem. Ich erkenne die Katzen automatisch. Es sollten nur **alle 42 Bilder** da sein und die Katze überall **gleich groß** sein.

---

## Prompt 1 – Ginger Tabby (Basis-Sheet)

```
Create a pixel art SPRITE SHEET for a desktop pet game, using exactly the art style and the
"Ginger Tabby" cat from the attached reference image (same colors, same face, same stripes,
same white chest, same green eyes, same dark brown pixel outline).

STRICT RULES:
- Solid flat MAGENTA background (#FF00FF) everywhere. No gradient, no floor, no shadows,
  no text, no labels, no grid lines, no frames, no UI, no props.
- Exactly 7 rows x 6 columns = 42 frames, evenly spaced, generous empty space between frames.
- The SAME cat in every frame, at the SAME size/scale, side view FACING RIGHT unless stated.
- In every frame the paws stand on the same invisible baseline (bottom of the cell).
- Crisp pixel art, hard edges, no anti-aliasing, no blur.

ROW 1 – WALK cycle, 6 frames (smooth loop, legs alternating, tail up and gently swaying)
ROW 2 – RUN / gallop cycle, 6 frames (stretched and gathered body, ears slightly back)
ROW 3 – JUMP: 1 crouch before jump, 2 take-off, 3 flying stretched out, 4 falling with front
        paws reaching down, 5 landing (absorbing impact), 6 recovering
ROW 4 – SITTING (3/4 view facing the viewer, like the reference):
        1 sitting neutral, 2 sitting eyes closed (blink), 3 sitting tail moved to other side,
        4 licking raised front paw, 5 big yawn, 6 purring happily with closed smiling eyes
ROW 5 – RESTING: 1 loaf pose (lying, paws tucked, eyes open), 2 loaf with eyes closed,
        3 curled up sleeping, 4 curled up sleeping (breathing, slightly bigger),
        5 lying on its back showing belly, 6 big stretch (front legs forward, butt up)
ROW 6 – EMOTIONS: 1 celebrating standing on hind legs with front paws up,
        2 celebration jump with paws up, 3 angry hissing with arched back and puffed tail,
        4 grumpy annoyed sitting with flat ears, 5 startled jump with fur standing up,
        6 being picked up by the scruff, body and legs dangling down (facing the viewer)
ROW 7 – SPECIAL: 1 climbing up a vertical edge (paws on an invisible wall on the right, looking up),
        2 climbing frame 2 (other paws), 3 hanging from an edge with front paws,
        4 peeking: only head and front paws visible coming from the right side,
        5 eating from the ground (head down), 6 swatting with one raised front paw
```

## Prompt 2 – weitere Skins (im selben Chat, nach Prompt 1)

Ersetze `SKIN` durch einen der Namen unten:

```
Recreate this EXACT sprite sheet with the exact same 42 poses, positions, sizes and the same
magenta #FF00FF background, but change the cat to the "SKIN" cat from the reference image
(its fur colors, pattern, eye color and markings). Keep everything else identical.
Crisp pixel art, no text, no grid lines.
```

Skins aus deiner Vorlage:
- `Calico`
- `Tuxedo`
- `Siamese`
- `Fluffy White` (mit rotem Halsband und Glöckchen)
- `Midnight Black`
- `Tortoiseshell / Tortie`
- `Scarf / Adventurer` (grau getigert mit rotem Schal)

Du kannst auch eigene Ideen ausprobieren, zum Beispiel `"a lavender pastel cat with a tiny crown"`.
