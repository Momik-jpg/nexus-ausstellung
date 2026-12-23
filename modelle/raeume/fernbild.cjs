// Zeichnet jeden Raum durch seine Türöffnung, von der Mitte des Gangs aus gesehen. Braucht den Entwicklungsserver:
//   npm run dev -- --port 5181;  node modelle/raeume/fernbild.cjs /tmp/fern;  python3 modelle/raeume/fernbild.py /tmp/fern
const { chromium } = require('playwright'), fs = require('node:fs');
const D = 13, H = 5.33;
(async () => {
  const [aus, nur] = process.argv.slice(2); fs.mkdirSync(aus, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 460 } });
  p.on('pageerror', (e) => console.log('Fehler', e.message));
  await p.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.addInitScript(() => { localStorage.setItem('nexus.view', '3d'); localStorage.setItem('nexus.quality', 'medium'); localStorage.setItem('nexus.motion', 'reduced'); const real = performance.now.bind(performance); window.__off = 0; performance.now = () => real() + window.__off; });
  await p.goto(process.env.URL || 'http://localhost:5181/');
  await p.waitForFunction(() => window.__nexus && document.querySelector('.intro .btn-primary') && !document.querySelector('.intro .btn-primary').disabled, null, { timeout: 180000, polling: 500 });
  await p.evaluate(() => {
    const n = window.__nexus, hid = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
    hid(true); n.renderer.setAnimationLoop = (f) => { if (f) window.__frame = f; }; hid(false);
    window.__step = (k, ms) => { for (let i = 0; i < k; i++) { window.__off += ms; window.__frame(performance.now()); } };
    n.engine.enter(null); window.__step(3, 100);
  });
  const ids = nur ? nur.split(',') : await p.evaluate(() => window.__nexus.hall.bays.map((x) => x.project.id));
  for (const id of ids) {
    const url = await p.evaluate(async ([key, D, H]) => {
      const n = window.__nexus, V = n.camera.position.constructor; delete n.director.update; n.engine.enter(key); window.__step(6, 250);
      // Die Ausstattung kommt nach: erst zeichnen, wenn sie da ist
      const bay = n.hall.bays.find((x) => x.project.id === key);
      for (let i = 0; i < 100 && !bay.group.getObjectByName('interior'); i++) { await new Promise((r) => setTimeout(r, 200)); window.__step(1, 50); }
      if (!bay.group.getObjectByName('interior')) throw new Error(`${key}: Ausstattung nicht geladen`);
      const g = bay.group, a = g.localToWorld(new V(0, H / 2, D - 0.66)), f = g.localToWorld(new V(0, H / 2, -5));
      // Nahe Schnittebene in der Türöffnung: alles davor fällt weg
      n.director.update = () => { const c = n.camera; c.position.copy(a); c.lookAt(f); c.clearViewOffset(); c.setViewOffset = () => undefined; c.near = D; c.fov = 2 * Math.atan(H / 2 / D) * 180 / Math.PI; c.updateProjectionMatrix(); c.updateMatrixWorld(); };
      // Shader und Bilder kommen einzeln nach. Zeitliche Glättung danach neu beginnen, sonst steckt das Bild der vorigen Kamera noch darin; 16 Bilder sind eine volle Runde
      for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); window.__step(1, 100); }
      n.temporal.reset(); window.__step(16, 4); return n.renderer.domElement.toDataURL('image/png');
    }, [id, D, H]);
    fs.writeFileSync(`${aus}/${id}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(id);
  }
  await b.close();
})();
