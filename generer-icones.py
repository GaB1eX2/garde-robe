# Génère les icônes PNG de l'app (cintre stylisé sur fond uni).
# Usage : python3 generer-icones.py   (nécessite Pillow)
from PIL import Image, ImageDraw

FOND = (11, 95, 209)  # même bleu que la couleur d'accent
TRAIT = (255, 255, 255)


def icone(taille):
    s = 4  # suréchantillonnage pour des bords lisses
    T = taille * s
    img = Image.new('RGB', (T, T), FOND)
    d = ImageDraw.Draw(img)
    e = T / 512
    w = int(26 * e)
    # Crochet
    d.arc([206 * e, 96 * e, 306 * e, 196 * e], start=150, end=400, fill=TRAIT, width=w)
    # Tige
    d.line([256 * e, 196 * e, 256 * e, 236 * e], fill=TRAIT, width=w)
    # Épaules du cintre
    pts = [(256 * e, 236 * e), (88 * e, 352 * e), (424 * e, 352 * e)]
    d.line([pts[0], pts[1]], fill=TRAIT, width=w, joint='curve')
    d.line([pts[0], pts[2]], fill=TRAIT, width=w, joint='curve')
    d.line([pts[1], pts[2]], fill=TRAIT, width=w)
    for x, y in pts:
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=TRAIT)
    return img.resize((taille, taille), Image.LANCZOS)


for t in (180, 192, 512):
    icone(t).save(f'icon-{t}.png', optimize=True)
    print('icon-%d.png' % t)
