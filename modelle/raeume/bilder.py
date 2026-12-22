# Zeichnet den Bilderbogen der Räume: 4 x 4 Felder zu 384 px mit Skizzen, Plänen und Bildschirmen.
#   python3 modelle/raeume/bilder.py     → public/textures/raum_bilder.webp
# Reine Gestaltung ohne Text und ohne Messwerte: Die Bilder behaupten nichts über die Projekte.
import math, os
import numpy as np
from PIL import Image, ImageDraw
Z, Q = 384, 3
F = Z * Q
bogen = Image.new('RGB', (4 * Z, 4 * Z))
PAPIER, BLAU, NACHT = '#e9e1cd', '#1f4368', '#10141c'
def kreis(d, x, y, r, **k): d.ellipse([x - r, y - r, x + r, y + r], **k)
def linie(d, p, f, w=3, zu=False): d.line(p + ([p[0], p[1]] if zu else []), fill=f, width=w * Q // 1, joint='curve')
def feld(nr, grund, f):
    im = Image.new('RGB', (F, F), grund); f(ImageDraw.Draw(im), np.random.default_rng(nr + 40)); bogen.paste(im.resize((Z, Z), Image.LANCZOS), (nr % 4 * Z, nr // 4 * Z))
def gitter(d, f, n=16, w=1):
    for i in range(1, n): d.line([i * F / n, 0, i * F / n, F], fill=f, width=w * Q); d.line([0, i * F / n, F, i * F / n], fill=f, width=w * Q)

def netz(d, r):
    p = [(F * .5, F * .5)] + [(F * (.5 + .34 * math.cos(a)), F * (.5 + .3 * math.sin(a))) for a in np.arange(6) * math.pi / 3 + .3] + [(F * (.1 + .8 * r.random()), F * (.08 + .84 * r.random())) for _ in range(9)]
    for i in range(1, 7): linie(d, [*p[0], *p[i]], '#5f86d8', 3); linie(d, [*p[i], *p[i % 6 + 1]], '#31487c', 2)
    for i in range(7, 16): linie(d, [*p[i], *p[1 + i % 6]], '#2a3a60', 2)
    for i, (x, y) in enumerate(p): R = F * (.055 if i == 0 else .034 if i < 7 else .014); kreis(d, x, y, R, fill='#d9e5ff' if i == 0 else '#7aa2ff' if i < 7 else '#4a639e'); kreis(d, x, y, R * 1.5, outline='#4a68aa', width=2 * Q)
feld(0, NACHT, netz)

def kreatur(d, r):
    gitter(d, '#d8ceb6'); m = F / 2; t = '#3d4a44'
    for i in range(9):
        y = F * (.2 + i * .074); w = F * [.1, .15, .19, .2, .19, .165, .13, .095, .055][i]; d.rounded_rectangle([m - w, y, m + w, y + F * .062], F * .018, outline=t, width=3 * Q, fill='#cfc9b4')
        for s in (-1, 1):
            if i < 7: linie(d, [m + s * w, y + F * .03, m + s * (w + F * .07), y + F * .012, m + s * (w + F * .11), y + F * .07], t, 3)
        d.line([m, y + F * .008, m, y + F * .054], fill=t, width=Q)
    for s in (-1, 1): kreis(d, m + s * F * .045, F * .228, F * .012, fill='#7a3f7f'); linie(d, [m + s * F * .05, F * .2, m + s * F * .12, F * .1, m + s * F * .1, F * .06], t, 3)
    linie(d, [F * .1, F * .2, F * .1, F * .85], '#9b4b3a', 2); [linie(d, [F * .08, y, F * .12, y], '#9b4b3a', 2) for y in (F * .2, F * .85)]
feld(1, PAPIER, kreatur)

def chip(d, r):
    gitter(d, '#2a5480', 24); c = '#cfe2f5'; d.rectangle([F * .08, F * .08, F * .92, F * .92], outline=c, width=4 * Q)
    for i in range(3):
        for k in range(4):
            x, y = F * (.14 + k * .185), F * (.14 + i * .17); d.rectangle([x, y, x + F * .16, y + F * .14], outline=c, width=2 * Q); [d.rectangle([x + F * (.014 + q * .034), y + F * .02, x + F * (.036 + q * .034), y + F * .12], fill='#7fa8cf') for q in range(4)]
    d.rectangle([F * .14, F * .66, F * .53, F * .86], outline=c, width=2 * Q); [d.line([F * .14, F * (.68 + q * .02), F * .53, F * (.68 + q * .02)], fill='#7fa8cf', width=Q) for q in range(9)]
    d.rectangle([F * .57, F * .66, F * .86, F * .86], outline='#e39a6b', width=3 * Q)
    for i in range(20): [d.rectangle([F * (.1 + i * .041), y, F * (.12 + i * .041), y + F * .025], fill=c) for y in (F * .035, F * .94)]
feld(2, BLAU, chip)

def sterne(d, r):
    m = F / 2
    for R in (.44, .33, .22, .11): kreis(d, m, m, F * R, outline='#4a5f94', width=2 * Q)
    for a in np.arange(12) * math.pi / 6: d.line([m + math.cos(a) * F * .11, m + math.sin(a) * F * .11, m + math.cos(a) * F * .44, m + math.sin(a) * F * .44], fill='#33456f', width=Q)
    for _ in range(7):
        a, R = r.random() * 6.28, r.random() * .26 + .08; x, y = m + math.cos(a) * F * R, m + math.sin(a) * F * R; p = [x, y]
        for _ in range(4): x += (r.random() - .5) * F * .2; y += (r.random() - .5) * F * .2; p += [x, y]
        linie(d, p, '#8fa9dc', 2); [kreis(d, p[i], p[i + 1], F * (.006 + r.random() * .007), fill='#ffe9b0') for i in range(0, 10, 2)]
    for _ in range(150): kreis(d, r.random() * F, r.random() * F, F * r.random() * .0035, fill='#c6d4f5')
feld(3, '#18213d', sterne)

def mond(d, r):
    m = F / 2; g = '#d9b36c'
    for R in (.42, .4, .2): kreis(d, m, m, F * R, outline=g, width=3 * Q)
    for i in range(60): a = i * math.pi / 30; q = .36 if i % 5 == 0 else .38; d.line([m + math.cos(a) * F * q, m + math.sin(a) * F * q, m + math.cos(a) * F * .4, m + math.sin(a) * F * .4], fill=g, width=(4 if i % 5 == 0 else 2) * Q)
    for i in range(8):
        a = i * math.pi / 4 - math.pi / 2; x, y, R = m + math.cos(a) * F * .29, m + math.sin(a) * F * .29, F * .05; kreis(d, x, y, R, fill='#efe3c4' if i == 4 else '#2b3a33', outline=g, width=2 * Q)
        if i not in (0, 4): d.chord([x - R, y - R, x + R, y + R], -90 if i < 4 else 90, 90 if i < 4 else 270, fill='#efe3c4'); w = R * [0, .7, .0, .7, 0, .7, 0, .7][i]; d.ellipse([x - w, y - R * .98, x + w, y + R * .98], fill='#2b3a33' if i in (1, 7) else '#efe3c4')
    for i in range(16): a = i * math.pi / 8; q = .17 if i % 2 == 0 else .1; d.polygon([(m + math.cos(a) * F * q, m + math.sin(a) * F * q), (m + math.cos(a + .2) * F * .06, m + math.sin(a + .2) * F * .06), (m + math.cos(a - .2) * F * .06, m + math.sin(a - .2) * F * .06)], fill=g)
    kreis(d, m, m, F * .05, fill='#efe3c4', outline=g, width=3 * Q)
feld(4, '#26352e', mond)

def baum(d, r):
    gitter(d, '#d8ceb6', 12); t = '#39424e'
    def ast(x, y, b, k):
        if k: 
            for s in (-1, 1): linie(d, [x, y, x + s * b, y + F * .19], t, 3); ast(x + s * b, y + F * .19, b * .5, k - 1)
        d.rounded_rectangle([x - F * .05, y - F * .03, x + F * .05, y + F * .03], F * .012, fill='#8aa0bd' if k else ['#7f9a8f', '#d7a95b', '#b9654a'][int(r.random() * 3)], outline=t, width=2 * Q)
    ast(F / 2, F * .16, F * .21, 3)
    linie(d, [F * .1, F * .93, F * .9, F * .93], t, 2)
feld(5, PAPIER, baum)

def rad(d, r):
    gitter(d, '#2a5480', 20); c = '#cfe2f5'
    for x, y, R, n in ((.36, .4, .25, 18), (.7, .68, .175, 13)):
        p = []
        for i in range(n):
            for a, q in ((-.3, .85), (-.2, 1), (.2, 1), (.3, .85)): w = (i + a) / n * 6.283; p += [F * (x + math.cos(w) * R * q), F * (y + math.sin(w) * R * q)]
        linie(d, p, c, 3, True); [kreis(d, F * x, F * y, F * R * q, outline=c, width=2 * Q) for q in (.2, .7)]; d.line([F * (x - R * 1.15), F * y, F * (x + R * 1.15), F * y], fill='#e39a6b', width=Q); d.line([F * x, F * (y - R * 1.15), F * x, F * (y + R * 1.15)], fill='#e39a6b', width=Q)
feld(6, BLAU, rad)

def zweige(d, r):
    f = ['#bfe6ff', '#7fd0a0', '#e8b06a']
    for i, x in enumerate((.3, .5, .7)):
        linie(d, [F * x, F * (.08 + i * .12), F * x, F * (.92 - i * .07)], f[i], 4)
        for y in np.arange(.12 + i * .13, .9 - i * .07, .11): kreis(d, F * x, F * y, F * .02, fill=NACHT, outline=f[i], width=4 * Q)
    for a, b, y in ((.3, .5, .2), (.5, .7, .33), (.7, .5, .72), (.5, .3, .8)): linie(d, [F * a, F * y, F * (a + b) / 2, F * (y + .03), F * b, F * (y + .07)], '#7d8896', 3)
feld(7, NACHT, zweige)

def welle(d, r):
    gitter(d, '#1c4038', 10); x = np.linspace(0, 1, 300); linie(d, [q for a in x for q in (a * F, F * (.5 - .3 * math.sin(a * 19) * math.exp(-((a - .5) * 2.2) ** 2)))], '#7dffb8', 4)
    linie(d, [q for i in range(9) for q in (i / 8 * F, F * (.86 if i % 2 else .74), (i + 1) / 8 * F, F * (.86 if i % 2 else .74))], '#ffb86a', 3)
feld(8, '#0b1a17', welle)

def zeilen(d, r):
    f = ['#7aa2ff', '#c4cde0', '#7fd0a0', '#e8b06a', '#56627c']; y = .07
    d.rectangle([0, 0, F * .2, F], fill='#171d29'); [d.rectangle([F * .03, F * (.07 + i * .07), F * (.1 + r.random() * .07), F * (.09 + i * .07)], fill='#3a4762') for i in range(11)]
    while y < .94:
        x = .24 + .04 * int(r.random() * 4)
        while x < .8 and r.random() < .86: w = .04 + r.random() * .13; d.rounded_rectangle([F * x, F * y, F * min(.95, x + w), F * (y + .018)], F * .006, fill=f[int(r.random() * 5)]); x += w + .018
        y += .042
feld(9, NACHT, zeilen)

def karte(d, r):
    yy, xx = np.mgrid[0:F // 4, 0:F // 4] / (F / 4); h = sum(a * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / s) for x, y, s, a in ((.35, .4, .05, 1), (.68, .62, .04, .8), (.7, .25, .02, .5), (.2, .8, .02, .45))); l = (h * 9) % 1; kante = (l < .1) & (h > .06)
    im = Image.fromarray((np.dstack([np.where(kante, k, g) for k, g in ((122, 233), (92, 225), (66, 205))])).astype(np.uint8)).resize((F, F), Image.LANCZOS); d._image.paste(im); gitter(d, '#cfc4a8', 6); linie(d, [F * .05, F * .95, F * .3, F * .7, F * .5, F * .55, F * .62, F * .3, F * .95, F * .1], '#4f7f9b', 5)
feld(10, PAPIER, karte)

def theater(d, r):
    for i in range(14): a = -math.pi / 2 + (i - 6.5) * .16; d.polygon([(F * .5, F * .5), (F * (.5 + math.cos(a - .04) * .8), F * (.5 + math.sin(a - .04) * .8)), (F * (.5 + math.cos(a + .04) * .8), F * (.5 + math.sin(a + .04) * .8))], fill='#5e1a20')
    kreis(d, F * .5, F * .46, F * .3, fill='#e3c48d'); d.rectangle([0, F * .82, F, F], fill='#2a1012'); d.polygon([(F * .5, F * .4), (F * .32, F * .7), (F * .68, F * .7)], fill='#1c1315'); d.rectangle([F * .47, F * .28, F * .53, F * .45], fill='#1c1315'); kreis(d, F * .5, F * .24, F * .035, fill='#1c1315'); linie(d, [F * .47, F * .31, F * .34, F * .24, F * .3, F * .16], '#1c1315', 5); linie(d, [F * .53, F * .31, F * .66, F * .36, F * .72, F * .3], '#1c1315', 5); linie(d, [F * .49, F * .7, F * .49, F * .83], '#1c1315', 5)
feld(11, '#3f1216', theater)

def rakete(d, r):
    for _ in range(70): kreis(d, r.random() * F, r.random() * F, F * r.random() * .006, fill='#e8ecff')
    kreis(d, F * .8, F * .2, F * .13, fill='#e08a5a'); d.ellipse([F * .6, F * .16, F, F * .25], outline='#ffd9a0', width=5 * Q); kreis(d, F * .12, F * 1.02, F * .34, fill='#3a6fc4')
    p = lambda u, v: (F * (.47 + (u * .82 + v * .57)), F * (.52 + (u * .57 - v * .82))); d.polygon([p(-.09, -.16), p(-.09, .14), p(0, .33), p(.09, .14), p(.09, -.16)], fill='#f0f3fa'); d.polygon([p(-.09, .14), p(0, .33), p(.09, .14)], fill='#d8496f'); [d.polygon([p(s * .09, -.02), p(s * .19, -.2), p(s * .09, -.16)], fill='#d8496f') for s in (-1, 1)]; d.polygon([p(-.06, -.16), p(0, -.38), p(.06, -.16)], fill='#ffd24f'); kreis(d, *p(0, .08), F * .042, fill='#3a6fc4', outline='#8c97b5', width=4 * Q)
feld(12, '#201b4a', rakete)

def blatt(d, r):
    t = '#4d6b3c'; linie(d, [F * .5, F * .95, F * .52, F * .6, F * .5, F * .1], t, 5)
    for i in range(6):
        for s in (-1, 1):
            y, l = .8 - i * .12, .34 - i * .04; a = [(.51, y), (.51 + s * l * .4, y - .11), (.51 + s * l, y - .13), (.51 + s * l * .55, y - .01)]; d.polygon([(F * x, F * q) for x, q in a], fill=['#7f9a5e', '#6b8a50'][i % 2], outline=t); linie(d, [F * .51, F * y, F * (.51 + s * l * .96), F * (y - .125)], t, 2)
feld(13, PAPIER, blatt)
def bahnen(d, r):
    m = F / 2; kreis(d, m, m, F * .07, fill='#ffd98a')
    for i, (f, s) in enumerate((('#b0b6c4', .012), ('#e0b070', .02), ('#6fa0e0', .022), ('#d0705a', .016), ('#d8b48a', .042))): R = F * (.13 + i * .075); kreis(d, m, m, R, outline='#44527c', width=2 * Q); a = i * 2.1 + .6; kreis(d, m + math.cos(a) * R, m + math.sin(a) * R, F * s, fill=f)
feld(14, '#141a33', bahnen)
def skizze(d, r):
    gitter(d, '#dcd2ba', 18); t = '#4b4238'; linie(d, [F * .1, F * .85, F * .9, F * .85], t, 3)
    for x, w, h in ((.14, .2, .26), (.38, .16, .42), (.58, .28, .2)): linie(d, [F * x, F * .85, F * x, F * (.85 - h), F * (x + w / 2), F * (.85 - h - w * .5), F * (x + w), F * (.85 - h), F * (x + w), F * .85], t, 3); linie(d, [F * x, F * (.85 - h), F * (x + w), F * (.85 - h)], t, 2); d.rectangle([F * (x + w * .2), F * (.85 - h * .75), F * (x + w * .42), F * (.85 - h * .4)], outline='#b9654a', width=3 * Q)
feld(15, PAPIER, skizze)
bogen.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'textures', 'raum_bilder.webp'), quality=86, method=6)
