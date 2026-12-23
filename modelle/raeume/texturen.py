# Zeichnet die kachelbaren Oberflächen der Räume (Farbe, Normalen, Rauheit in einem Schritt) und den Bilderbogen.
#   python3 modelle/raeume/texturen.py
# Alles entsteht aus Rauschen und Formeln, keine fremden Vorlagen. Ausgabe: public/textures/raum_*.webp
import math, os
import numpy as np
from PIL import Image, ImageDraw
S = 1024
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
    n = normal(h, staerke * S / 512); n[..., 2] = np.clip(rau, 0, 1); b(n).save(f'{OUT}/raum_{name}_relief.webp', quality=74, method=6)

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def bloecke(reihen, spalten, fuge, seed, versatz=.5, unruhe=0.0):
    """Abstand zur Fuge und Zufallswert je Stein, im Verband"""
    r = np.random.default_rng(seed); zufall = r.random((reihen, spalten)); v = yy * reihen; j = v.astype(int) % reihen; u = (xx * spalten + (j % 2) * versatz) % spalten; i = u.astype(int) % spalten
    fu, fv = u - np.floor(u), v - np.floor(v); w = fuge
    # Abstand in Kacheleinheiten, damit Fugen in beiden Richtungen gleich breit sind
    d = np.minimum(np.minimum(fu, 1 - fu) / spalten, np.minimum(fv, 1 - fv) / reihen) + unruhe
    return ss(w * .4, w, d), zufall[j, i], d

n1, n2, n3 = rauschen(4, 6, 1), rauschen(16, 5, 2), rauschen(64, 4, 3)
koernung = rauschen(256, 2, 31)
def flecken(schwelle, weich, p, seed): return ss(schwelle, schwelle + weich, rauschen(p, 4, seed))
# Fliesen 15 cm: 8 je 1,2 m. Glasur leicht wellig, jede Fliese minim verkippt und anders im Ton, Fuge sandig
m, z, d = bloecke(8, 8, .006, 4, 0)
kipp = np.random.default_rng(41).random((8, 8, 2)) - .5; j, i = (yy * 8).astype(int), (xx * 8).astype(int)
schraeg = kipp[j, i, 0] * (xx * 8 % 1 - .5) + kipp[j, i, 1] * (yy * 8 % 1 - .5)
glas = .9 + (z - .5) * .09 + n1 * .05 + n2 * .03 - flecken(.3, .04, 128, 42) * .05
fuge = .56 + koernung * .16 + n2 * .1
speichern('fliese', glas * m * (.93 + .07 * ss(0, .012, d)) + fuge * (1 - m), m * .8 + ss(0, .03, d) * .18 + schraeg * .5 * m + n1 * .08 + n2 * .035 * m + koernung * .12 * (1 - m), 5, .2 + (1 - m) * .66 + n2 * .1 + n1 * .06)
# Ziegel im Verband: 1,6 m breit und hoch. Kanten ausgebrochen, Poren, einzelne dunkel gebrannte Steine
m, z, d = bloecke(20, 6, .0055, 9, .5, n3 * .0045 + n2 * .0025)
z2 = np.random.default_rng(91).random((20, 6)); v_ = yy * 20; j = v_.astype(int) % 20; i = ((xx * 6 + (j % 2) * .5) % 6).astype(int) % 6; z2 = z2[j, i]
poren = flecken(.22, .08, 128, 92) * m; schlieren = rauschen(8, 5, 93)
c = np.dstack([.88 + (z - .5) * .26, .83 + (z - .5) * .32, .81 + (z - .5) * .32]) + (n2 * .2 + n3 * .2 + koernung * .16 + schlieren * .14)[..., None]
c = c * (1 - ss(.8, .95, z2) * .26)[..., None] * (1 - poren * .3)[..., None] * (.82 + .18 * ss(0, .02, d))[..., None]
fuge = np.dstack([.74, .72, .69]) * np.ones((S, S, 3)) * .82 + (n3 * .16 + koernung * .3)[..., None]
speichern('ziegel', c * m[..., None] + fuge * (1 - m[..., None]), m * (.85 + (z - .5) * .16 + n2 * .5) + n3 * .32 + koernung * .22 - poren * .35, 6, .88 + n2 * .1 + koernung * .08)
# Quader: 4 Lagen auf 2,4 m, bossiert, mit Meisselspuren und Adern
m, z, d = bloecke(4, 2, .006, 12, .5, n2 * .004 + n3 * .0012)
kante = ss(0, .035, d); hieb = np.abs(np.sin((xx * 38 + yy * 22 + n2 * 2.4 + z * 9) * math.pi)) ** 3 * (.5 + n1); ader = 1 - ss(0, .035, np.abs(rauschen(6, 6, 121)))
c = np.dstack([.78 + (z - .5) * .16, .765 + (z - .5) * .15, .74 + (z - .5) * .13]) + (n1 * .26 + n2 * .2 + n3 * .18 + koernung * .2 - ader * .07)[..., None]
speichern('stein', c * (.5 + .5 * m)[..., None] * (.84 + .16 * kante)[..., None], m * .6 + kante * .7 + n1 * .5 + n2 * .6 + n3 * .3 + koernung * .16 + hieb * .14 * kante - ader * .1, 9, .9 + n2 * .1)
# Lochblech: 40 cm, 10 x 10 Löcher, gebördelter Rand, gebürsteter Lack
u, v = (xx * 10) % 1 - .5, (yy * 10) % 1 - .5; q = np.hypot(u, v); loch = ss(.24, .27, q)
speichern('loch', (.92 + n3 * .05 + n1 * .05 + koernung * .03) * (.05 + .95 * loch) * (.94 + .06 * ss(.27, .34, q)), loch * 1.0 + ss(.27, .36, q) * -.2 + koernung * .02, 3.2, .44 + (1 - loch) * .4 + n2 * .14)
# Stoff und Filz: Köperbindung, einzelne Garne unterschiedlich dick und hell
G1 = 160; gx, gy = xx * G1, yy * G1; ix, iy = gx.astype(int), gy.astype(int); r = np.random.default_rng(23)
oben = ((ix + iy) % 4) < 2; kette, schuss = r.random(G1), r.random(G1)
garn = np.where(oben, np.sin((gx % 1) * math.pi) * (.93 + kette[ix] * .12), np.sin((gy % 1) * math.pi) * (.8 + schuss[iy] * .12)); f = rauschen(128, 3, 21)
speichern('stoff', .66 + garn * .26 + np.where(oben, kette[ix], schuss[iy]) * .035 + f * .14 + n1 * .07, garn + f * .4, 2.0, .95 + f * .05)
# Teppich: Schlingen, einzelne plattgetreten, Fasern
L = 64; ux = xx * L; k = ux.astype(int); uy = yy * L + (k % 2) * .5; sx, sy = ux % 1, uy % 1; tuft = np.random.default_rng(24).random((L, L))[uy.astype(int) % L, k]
s = np.sqrt(np.clip(1 - ((sx - .5) ** 2 + (sy - .5) ** 2) * (3.0 + tuft), 0, 1)); f = rauschen(256, 2, 22); faser = np.sin((sx * 3 + sy * 2 + tuft) * 2 * math.pi) * .5
speichern('teppich', .48 + s * .36 + (tuft - .5) * .14 + f * .2 + faser * .05 + n1 * .1, s * (.8 + tuft * .3) + f * .4 + faser * .12, 2.4, .96 + f * .04)
# Feinzeichnung für alles ohne eigene Textur (Lack, Kunststoff, Metall, Blätter): Normale in Rot und Grün, Ton und Glanz in Blau
kratzer = Image.new('L', (S * 2, S * 2)); dr = ImageDraw.Draw(kratzer); r = np.random.default_rng(77)
for _ in range(150):
    x, y, w, l = r.random() * S * 2, r.random() * S * 2, r.random() * 6.28, 30 + r.random() ** 2 * 260
    for ox in (-S * 2, 0, S * 2):
        for oy in (-S * 2, 0, S * 2): dr.line([x + ox, y + oy, x + ox + math.cos(w) * l, y + oy + math.sin(w) * l], fill=int(60 + r.random() * 120), width=1)
kratzer = np.asarray(kratzer.resize((S, S), Image.LANCZOS)) / 255.
haut = rauschen(96, 3, 78); wolke = rauschen(5, 6, 79); staub = flecken(.2, .05, 200, 80)
n = normal(haut * .5 + koernung * .12 - kratzer * .5, 3.2); n[..., 2] = np.clip(.5 + wolke * .75 + haut * .2 + kratzer * .35 - staub * .12, 0, 1)
Image.fromarray((n * 255).astype(np.uint8)).save(f'{OUT}/raum_fein_relief.webp', quality=82, method=6)
# Spielhallenteppich: dunkler Grund, Planeten, Sterne, Bahnen; kachelt durch neunfaches Zeichnen
G = 2048; im = Image.new('RGB', (G, G), '#1d1830'); dr = ImageDraw.Draw(im); r = np.random.default_rng(54); far = ['#a65fd0', '#3fa9cc', '#cc5485', '#cfae48', '#58c493']
dinge = []
for _ in range(900):
    x, y, R = r.random() * G, r.random() * G, [32, 48, 80, 124][int(r.random() ** 1.8 * 4)]
    if all(min(abs(x - a), G - abs(x - a)) ** 2 + min(abs(y - b), G - abs(y - b)) ** 2 > (R + c + 20) ** 2 for a, b, c in dinge): dinge.append((x, y, R))
for x, y, R in dinge:
    f, g, art, a = far[int(r.random() * 5)], far[int(r.random() * 5)], r.random(), r.random() * 6.28
    for ox in (-G, 0, G):
        for oy in (-G, 0, G):
            X, Y = x + ox, y + oy
            if not (-180 < X < G + 180 and -180 < Y < G + 180): continue
            if R >= 80:
                dr.ellipse([X - R * .55, Y - R * .55, X + R * .55, Y + R * .55], fill=f); dr.arc([X - R, Y - R * .32, X + R, Y + R * .32], 0, 360, fill=g, width=14); dr.chord([X - R * .55, Y - R * .55, X + R * .55, Y + R * .55], 200, 340, fill=f)
            elif art < .4: dr.polygon([(X + math.cos(a + k * math.pi / 4) * R * (.95 if k % 2 == 0 else .28), Y + math.sin(a + k * math.pi / 4) * R * (.95 if k % 2 == 0 else .28)) for k in range(8)], fill=f)
            elif art < .7: dr.arc([X - R, Y - R, X + R, Y + R], math.degrees(a), math.degrees(a) + 200, fill=f, width=12)
            else: dr.ellipse([X - R * .3, Y - R * .3, X + R * .3, Y + R * .3], fill=f)
c = np.asarray(im.resize((S, S), Image.LANCZOS)) / 255.
# Die Schlingen sind so gross wie im einfachen Teppich: 2,2 m statt 0,5 m je Kachel
c = c * (.9 + rauschen(256, 2, 5) * .34 + n1 * .08)[..., None]
# Das Relief ist dasselbe wie beim Teppich
Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/raum_spielteppich_color.webp', quality=84, method=6)
