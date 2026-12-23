// Fahrzeuge aus der eigenen Mod des Modpacks Create Vanilla Plus für Raum 09. Herkunft und Lizenz: public/models/cvp/HERKUNFT.txt,
// erzeugt mit modelle/cvp.mjs. Fehlt die Datei, liefert vehicle() null und der Raum bleibt ohne Fahrzeug.
import * as THREE from 'three';

type Num3 = [number, number, number];
interface Part { b: number[]; at?: Num3; rot?: Num3; c?: Part[] }
interface Wheel { quads: number[][]; hub: Part }
interface Data { parts: Record<string, Part>; wheels: Record<'rear' | 'front', Wheel> }
export type VehicleId = 'farm' | 'field' | 'haul' | 'cargo' | 'animal';
export type ToolId = 'none' | 'plow' | 'seeder' | 'harvester';

const BASE = `${import.meta.env.BASE_URL}models/cvp/`;
const S = 1 / 16;
const FRAME = 0x343c3c, STEEL = 0xa7aaa0, SEAT = 0x433a31, LAMP = 0xf4dfaa, TRIM = 0xc2b798;
/** Massstab, Sitzhöhe und Pedale der drei Traktoren wie in VehicleSpec und TractorDimensions der Mod */
const SPEC = { farm: { scale: 1.25, leg: 1.05 }, field: { scale: 2, leg: 0.82 }, haul: { scale: 2.2, leg: 0.76 } };
const HIP = 0.9375;

let data: Data | null = null, loading: Promise<void> | null = null, map: THREE.Texture | null = null;

/** Lädt die Masse vorab; schlägt nie fehl */
export function preloadVehicles(): Promise<void> {
  loading ??= fetch(`${BASE}fahrzeuge.json`)
    .then((r) => { if (!r.ok) throw new Error(`fahrzeuge.json: ${r.status}`); return r.json(); })
    .then((j) => { data = j; })
    .catch((e) => console.warn('Fahrzeuge nicht geladen', e));
  return loading;
}

/** Sammelt Quader und Vierecke in einem Netz; die Farbe steckt in den Eckpunkten */
class Builder {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private index: number[] = [];
  private c = new THREE.Color(); private v = new THREE.Vector3(); private n = new THREE.Vector3(); private nm = new THREE.Matrix3();

  private quad(p: number[][], n: Num3, uv: number[], m: THREE.Matrix4): void {
    const i = this.pos.length / 3;
    this.nm.getNormalMatrix(m);
    this.n.set(...n).applyMatrix3(this.nm).normalize();
    p.forEach((q, k) => {
      this.v.fromArray(q).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.nor.push(this.n.x, this.n.y, this.n.z);
      this.uv.push(uv[k * 2] / 64, 1 - uv[k * 2 + 1] / 64);
      this.col.push(this.c.r, this.c.g, this.c.b);
    });
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Texturlage je Seite wie bei Quadern in Minecraft (texOffs 0, 0; Textur 64 × 64, wiederholt) */
  private box(x: number, y: number, z: number, w: number, h: number, l: number, m: THREE.Matrix4): void {
    const X = x + w, Y = y + h, Z = z + l;
    const f = (p: number[][], n: Num3, u1: number, v1: number, u2: number, v2: number) => this.quad(p, n, [u2, v1, u1, v1, u1, v2, u2, v2], m);
    f([[X, y, Z], [x, y, Z], [x, y, z], [X, y, z]], [0, -1, 0], l, 0, l + w, l);
    f([[X, Y, z], [x, Y, z], [x, Y, Z], [X, Y, Z]], [0, 1, 0], l + w, l, l + w * 2, 0);
    f([[x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z]], [-1, 0, 0], 0, l, l, l + h);
    f([[X, y, z], [x, y, z], [x, Y, z], [X, Y, z]], [0, 0, -1], l, l, l + w, l + h);
    f([[X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z]], [1, 0, 0], l + w, l, l * 2 + w, l + h);
    f([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], [0, 0, 1], l * 2 + w, l, l * 2 + w * 2, l + h);
  }

  part(p: Part, colour: number, base = new THREE.Matrix4()): this {
    const m = base.clone();
    if (p.at) m.multiply(new THREE.Matrix4().makeTranslation(...p.at));
    if (p.rot) m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot, 'ZYX')));
    this.c.set(colour);
    for (let i = 0; i < p.b.length; i += 6) this.box(p.b[i], p.b[i + 1], p.b[i + 2], p.b[i + 3], p.b[i + 4], p.b[i + 5], m);
    p.c?.forEach((q) => this.part(q, colour, m));
    return this;
  }

  add(names: string[], colour: number, base?: THREE.Matrix4): this {
    for (const n of names) this.part(data!.parts[n], colour, base);
    return this;
  }

  wheel(w: Wheel): this {
    const m = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const q of w.quads) {
      const p = [q.slice(0, 3), q.slice(3, 6), q.slice(6, 9), q.slice(9, 12)];
      a.fromArray(p[2]).sub(b.fromArray(p[0]));
      b.fromArray(p[3]).sub(new THREE.Vector3().fromArray(p[1]));
      this.c.set(q[12]);
      this.quad(p, a.cross(b).toArray() as Num3, [0, 0, 8, 0, 8, 8, 0, 8], m);
    }
    return this.part(w.hub, STEEL);
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.index);
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = !material.transparent;
    return m;
  }
}

export interface Vehicle {
  root: THREE.Group;
  tool(id: ToolId): void;
  /** 0 = Transportstellung (Gerät gehoben, Rampe zu), 1 = Arbeitsstellung */
  lower(k: number): void;
  steer(angle: number): void;
  /** Dreht die Haspel des Erntevorsatzes */
  spin(angle: number): void;
}

/** Lack und Anbauteile aller Fahrzeuge teilen sich zwei Werkstoffe; der Lack bekommt die gewählte Farbe */
export function vehicleMaterials(): { paint: THREE.MeshStandardMaterial; fixed: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial } {
  if (!map) {
    map = new THREE.TextureLoader().load(`${BASE}farm_vehicle.png`);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestMipmapLinearFilter;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const base = { map, vertexColors: true, side: THREE.DoubleSide };
  return {
    paint: new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, metalness: 0.05 }),
    fixed: new THREE.MeshStandardMaterial({ ...base, roughness: 0.68, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ ...base, color: 0x9bc9d4, transparent: true, opacity: 0.2, roughness: 0.15, depthWrite: false })
  };
}

const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(sx, sy, sz));

function tractor(id: 'farm' | 'field' | 'haul', M: ReturnType<typeof vehicleMaterials>): Vehicle {
  const { scale, leg } = SPEC[id], root = new THREE.Group();
  const paint = new Builder().add(['paint'], 0xffffff).add(['firewall'], 0xffffff, at(0, 0, id === 'farm' ? -0.9 : 0));
  const fixed = new Builder().add(['frame', 'details', 'rear_mount'], FRAME).add(['steel', 'mount_pins'], STEEL).add(['paint_trim'], TRIM)
    .add(['grille_recess'], 0x141c1e).add(['grille_rim'], 0x283334).add([`${id}_grille`], 0x55615d).add(['tail_lights'], 0x9d3728).add(['lamps'], LAMP);
  // Sitz, Lenksäule und Pedale haben in jeder Traktorgrösse Menschenmass (Rechnung wie im Renderer der Mod)
  const seatY = 0.875 * scale, rear = 0.36 * scale + (id === 'farm' ? 0.205 : 0), floor = (7.3 / 16) * scale, k = 1 / scale;
  const pedalY = seatY - (HIP * (12.25 * Math.cos(leg) + 2.25 * Math.sin(leg))) / 16, pedalZ = rear - (HIP * 12 * Math.sin(leg)) / 16;
  const px = (m: number) => (m / scale) * 16;
  fixed.add(['seat'], SEAT, at(0, px(seatY - 0.875), px(rear - 0.36), k, k, k))
    .add(['steering_base'], FRAME, at(0, px(floor), px(rear - 0.575625), k, (seatY - 0.11875 - floor + 0.01) / scale, k))
    .add(['seat_support'], FRAME, at(0, px(floor), px(rear + 0.011875), k, (seatY - 0.09375 - floor) / scale, k))
    .add(['pedals'], FRAME, at(0, px(pedalY), px(pedalZ), k, k, k));
  if (pedalY - 0.04 > floor) fixed.add(['pedal_supports'], STEEL, at(0, px(floor), px(pedalZ), k, (pedalY - 0.04 - floor) / scale, k));
  if (id === 'farm') fixed.add(['farm_details'], FRAME);
  if (id === 'field') { paint.add(['cab'], 0xffffff); fixed.add(['cab_details'], FRAME); }
  if (id === 'haul') fixed.add(['reinforced', 'haul_details'], FRAME);
  root.add(paint.mesh(M.paint), fixed.mesh(M.fixed));
  if (id !== 'farm') { const g = new Builder().add([id === 'field' ? 'glass' : 'haul_glass'], 0xffffff).mesh(M.glass); g.renderOrder = 3; root.add(g); }

  const wheels = (['rear', 'front'] as const).flatMap((kind) => {
    const proto = new Builder().wheel(data!.wheels[kind]).mesh(M.fixed);
    return [-1, 1].map((s) => {
      const w = s < 0 ? proto : proto.clone();
      w.position.set(...(kind === 'rear' ? [s * 8.7, 6.55, 4.7] : [s * 8, 4.4, -7]) as Num3);
      root.add(w);
      return w;
    });
  });

  // Anbaugeräte drehen beim Heben um ihre Bolzen
  const rearTool = new THREE.Group(), front = new THREE.Group(), header = new THREE.Group();
  rearTool.position.set(0, 7.4, 10.5);
  const plow = new Builder().add(['plow'], STEEL).mesh(M.fixed), seeder = new Builder().add(['seeder'], 0xffffff).mesh(M.paint);
  rearTool.add(plow, seeder);
  front.position.set(0, 6.2, -10.5);
  header.position.set(0, -6.2, 15);
  header.scale.x = 0.85;
  const { at: axle, ...drum } = data!.parts.header_reel;
  const reel = new Builder().part(drum, STEEL).mesh(M.fixed);
  reel.position.set(...axle!);
  header.add(new Builder().add(['header_paint'], 0xffffff).mesh(M.paint), new Builder().add(['header_frame'], FRAME).add(['header_steel'], STEEL).mesh(M.fixed), reel);
  front.add(header);
  root.add(rearTool, front);
  root.scale.setScalar(scale * S);
  const RAD = Math.PI / 180;
  const v: Vehicle = {
    root,
    tool(t) { plow.visible = t === 'plow'; seeder.visible = t === 'seeder'; front.visible = t === 'harvester'; },
    lower(q) { rearTool.rotation.x = -18 * RAD * (1 - q); front.rotation.x = 12 * RAD * (1 - q); },
    steer(a) { wheels[2].rotation.y = wheels[3].rotation.y = a; },
    spin(a) { reel.rotation.x = -a; }
  };
  v.tool('none');
  v.lower(0);
  return v;
}

/** Masse der Anhänger in Blöcken wie in TrailerDimensions der Mod */
const TRAILER = { cargo: { kind: 1, w: 2.4, l: 4.8, y: 0.59, h: 1.35, r: 0.4, axles: [-0.68, 0.68] }, animal: { kind: 2, w: 2.2, l: 4.2, y: 0.53, h: 2.25, r: 0.36, axles: [0.25] } };

function trailer(id: 'cargo' | 'animal', M: ReturnType<typeof vehicleMaterials>): Vehicle {
  const d = TRAILER[id], t = (n: string) => `t${d.kind}_${n}`, root = new THREE.Group(), body = new THREE.Group();
  body.add(new Builder().add([t('bed')], 0xffffff).mesh(M.paint));
  body.add(new Builder().add([t('chassis')], 0x424b48).add([t('trim')], 0x9ca79a).add([t('cage')], 0xa2b19f).add([t('lamps')], 0xab2923).add([t('bar')], 0x515c58).add([t('pin')], 0xb6b8a6).mesh(M.fixed));
  const tyre = new Builder().wheel(data!.wheels.front).mesh(M.fixed), s = (d.r * 16) / 4.05;
  for (const z of d.axles) for (const side of [-1, 1]) {
    const w = tyre.clone();
    w.position.set(side * (d.w / 2 + 0.14) * 16, (d.r + 0.015) * 16, z * 16);
    w.scale.set(1.2, s, s);
    body.add(w);
  }
  // Heckklappe: bei Frachtanhängern mit ausklappbarer Verlängerung
  const len = d.h - d.y, ramp = new Builder().add([t('ramp')], 0xffffff).mesh(M.paint);
  ramp.position.set(0, d.y * 16, d.l * 8);
  const leaf = d.kind === 1 ? ramp.clone() : null;
  if (leaf) { leaf.position.set(0, len * 16, 1.28); ramp.add(leaf); }
  const open = Math.acos(-Math.min(0.95, d.y / (len * (leaf ? 2 : 1))));
  body.add(ramp);
  root.add(body);
  root.scale.setScalar(S);
  // Die Deichsel ragt nach vorn: um die Mitte des ganzen Gespanns drehen
  body.position.z = d.kind === 1 ? 8 : 9;
  const v: Vehicle = { root, tool() {}, lower(q) { ramp.rotation.x = open * q; if (leaf) leaf.rotation.x = Math.PI * (1 - q); }, steer() {}, spin() {} };
  v.lower(0);
  return v;
}

/** Baut ein Fahrzeug in Spielgrösse (1 Block = 1 m), Bug nach -z. @returns null, wenn die Daten fehlen */
export function vehicle(id: VehicleId, mats: ReturnType<typeof vehicleMaterials>): Vehicle | null {
  if (!data) return null;
  return id === 'cargo' || id === 'animal' ? trailer(id, mats) : tractor(id, mats);
}
