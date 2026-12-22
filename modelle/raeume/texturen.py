# Zeichnet die kachelbaren Oberflächen der Räume (Farbe, Normalen, Rauheit in einem Schritt) und den Bilderbogen.
#   python3 modelle/raeume/texturen.py
# Alles entsteht aus Rauschen und Formeln, keine fremden Vorlagen. Ausgabe: public/textures/raum_*.webp
import math, os
import numpy as np
from PIL import Image, ImageDraw
S = 512
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'textures')
yy, xx = np.mgrid[0:S, 0:S] / S

def rauschen(p, oktaven=4, seed=0):
    """Kachelbares Wertrauschen, Periode p, -0.5 bis 0.5"""
    r = np.random.default_rng(seed); out = np.zeros((S, S)); amp, tot = 1, 0
    for _ in range(oktaven):
        g = r.random((p, p)); u, v = xx * p, yy * p; i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); q = lambda y, x: g[y % p, x % p]
        out += amp * ((q(j, i) * (1 - a) + q(j, i + 1) * a) * (1 - b) + (q(j + 1, i) * (1 - a) + q(j + 1, i + 1) * a) * b); tot += amp; amp *= .5; p = min(p * 2, S)
    return out / tot - .5

def normal(h, staerke):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * staerke; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * staerke
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5

def speichern(name, farbe, h, staerke, rau):
    f = farbe if farbe.ndim == 3 else np.repeat(farbe[..., None], 3, 2)
    b = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    b(f).save(f'{OUT}/raum_{name}_color.webp', quality=84, method=6)
    # Normale in Rot und Grün, Rauheit in Blau: eine Datei statt zwei (die Tiefe der Normalen rechnet der Shader aus)
    n = normal(h, staerke); n[..., 2] = np.clip(rau, 0, 1); b(n).save(f'{OUT}/raum_{name}_relief.webp', quality=74, method=6)

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def bloecke(reihen, spalten, fuge, seed, versatz=.5, unruhe=0.0):
    """Abstand zur Fuge und Zufallswert je Stein, im Verband"""
    r = np.random.default_rng(seed); zufall = r.random((reihen, spalten)); v = yy * reihen; j = v.astype(int) % reihen; u = (xx * spalten + (j % 2) * versatz) % spalten; i = u.astype(int) % spalten
    fu, fv = u - np.floor(u), v - np.floor(v); w = fuge
    # Abstand in Kacheleinheiten, damit Fugen in beiden Richtungen gleich breit sind
    d = np.minimum(np.minimum(fu, 1 - fu) / spalten, np.minimum(fv, 1 - fv) / reihen) + unruhe
    return ss(w * .4, w, d), zufall[j, i], d

n1, n2, n3 = rauschen(4, 5, 1), rauschen(16, 4, 2), rauschen(64, 3, 3)
# Fliesen 15 cm: 8 je 1,2 m, leicht gewölbt, jede minim anders im Ton
m, z, d = bloecke(8, 8, .006, 4, 0)
speichern('fliese', (.9 + (z - .5) * .06 + n1 * .05) * (.62 + .38 * m), m * .8 + ss(0, .05, d) * .15 + n1 * .05, 5, .26 + (1 - m) * .6 + n2 * .1)
# Ziegel im Verband: 1,6 m breit und hoch
m, z, d = bloecke(20, 6, .0055, 9, .5, n3 * .0035 + n2 * .002)
c = np.dstack([.86 + (z - .5) * .3, .82 + (z - .5) * .34, .8 + (z - .5) * .34]) + (n2 * .24 + n3 * .16)[..., None]
fuge = np.dstack([.74, .72, .69]) * np.ones((S, S, 3)) + n3[..., None] * .2
speichern('ziegel', c * m[..., None] + fuge * (1 - m[..., None]) * .82, m * (.8 + n2 * .5) + n3 * .35, 6, .88 + n2 * .1)
# Quader: 3 Lagen auf 2,4 m, bossiert
m, z, d = bloecke(4, 2, .006, 12, .5, n2 * .004)
kante = ss(0, .035, d)
c = np.dstack([.78 + (z - .5) * .16, .765 + (z - .5) * .15, .74 + (z - .5) * .13]) + (n1 * .3 + n2 * .2 + n3 * .16)[..., None]
speichern('stein', c * (.5 + .5 * m)[..., None] * (.86 + .14 * kante)[..., None], m * .6 + kante * .7 + n1 * .5 + n2 * .6 + n3 * .25, 9, .9 + n2 * .1)
# Lochblech: 40 cm, 10 x 10 Löcher
u, v = (xx * 10) % 1 - .5, (yy * 10) % 1 - .5; q = np.hypot(u, v); loch = ss(.24, .3, q)
speichern('loch', (.93 + n3 * .04) * (.05 + .95 * loch), loch * 1.0, 3.2, .46 + (1 - loch) * .4)
# Stoff und Filz
f = rauschen(128, 2, 21) * .5 + rauschen(256, 1, 22) * .8
speichern('stoff', .86 + f * .22 + n1 * .07, f, 2.2, .95 + f * .05)
# Teppich: Schlingen
sx, sy = (xx * 64) % 1, (yy * 64 + (np.floor(xx * 64) % 2) * .5) % 1; s = np.sqrt(np.clip(1 - ((sx - .5) ** 2 + (sy - .5) ** 2) * 3.4, 0, 1))
speichern('teppich', .52 + s * .4 + f * .3 + n1 * .1, s + f * .6, 2.4, .96 + f * .04)
# Spielhallenteppich: dunkler Grund, Planeten, Sterne, Bahnen; kachelt durch neunfaches Zeichnen
G = 1024; im = Image.new('RGB', (G, G), '#1d1830'); dr = ImageDraw.Draw(im); r = np.random.default_rng(54); far = ['#a65fd0', '#3fa9cc', '#cc5485', '#cfae48', '#58c493']
dinge = []
for _ in range(900):
    x, y, R = r.random() * G, r.random() * G, [16, 24, 40, 62][int(r.random() ** 1.8 * 4)]
    if all(min(abs(x - a), G - abs(x - a)) ** 2 + min(abs(y - b), G - abs(y - b)) ** 2 > (R + c + 10) ** 2 for a, b, c in dinge): dinge.append((x, y, R))
for x, y, R in dinge:
    f, g, art, a = far[int(r.random() * 5)], far[int(r.random() * 5)], r.random(), r.random() * 6.28
    for ox in (-G, 0, G):
        for oy in (-G, 0, G):
            X, Y = x + ox, y + oy
            if not (-90 < X < G + 90 and -90 < Y < G + 90): continue
            if R >= 40:
                dr.ellipse([X - R * .55, Y - R * .55, X + R * .55, Y + R * .55], fill=f); dr.arc([X - R, Y - R * .32, X + R, Y + R * .32], 0, 360, fill=g, width=7); dr.chord([X - R * .55, Y - R * .55, X + R * .55, Y + R * .55], 200, 340, fill=f)
            elif art < .4: dr.polygon([(X + math.cos(a + k * math.pi / 4) * R * (.95 if k % 2 == 0 else .28), Y + math.sin(a + k * math.pi / 4) * R * (.95 if k % 2 == 0 else .28)) for k in range(8)], fill=f)
            elif art < .7: dr.arc([X - R, Y - R, X + R, Y + R], math.degrees(a), math.degrees(a) + 200, fill=f, width=6)
            else: dr.ellipse([X - R * .3, Y - R * .3, X + R * .3, Y + R * .3], fill=f)
c = np.asarray(im.resize((S, S), Image.LANCZOS)) / 255.
c = c * (.86 + s * .18 + rauschen(256, 1, 5) * .16)[..., None]
# Das Relief ist dasselbe wie beim Teppich
Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/raum_spielteppich_color.webp', quality=84, method=6)
