# Bogen der Fernbilder: rechnet die Tonwertkurve (ACES, Belichtung 1.02) zurück, weil die Ausstellung sie noch anwendet.
import sys, numpy as np
from PIL import Image
IDS = ['umr', 'ferrum', 'agentdock', 'orbit', 'server', 'countdown', 'classroom', 'ml', 'cvp', 'befund', 'umbra']
W, H, WEIT = 512, 232, 1.5
A = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]])
B = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])
x = np.linspace(0, 12, 20000); y = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081)
bogen = Image.new('RGB', (3 * W, 4 * H))
for i, name in enumerate(IDS):
    b = np.asarray(Image.open(f'{sys.argv[1]}/{name}.png').convert('RGB').resize((W, H), Image.LANCZOS), np.float32) / 255
    l = np.where(b <= 0.04045, b / 12.92, ((b + 0.055) / 1.055) ** 2.4)
    v = np.interp(np.clip(l @ np.linalg.inv(B).T, 0, 0.97), y, x) @ np.linalg.inv(A).T * 0.6 / 1.02
    v = np.clip(v / WEIT, 0, 1); s = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
    bogen.paste(Image.fromarray((s * 255 + 0.5).astype(np.uint8)), (i % 3 * W, i // 3 * H))
bogen.save('public/raeume/fern.webp', quality=82, method=6)
