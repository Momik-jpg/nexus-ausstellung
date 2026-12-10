// Die Insel als Three.js-Szene: Gelände, Wasser, Himmel, Licht und die Rohstoffknoten.
import * as THREE from 'three';
import { heightAt, biomeAt, generateNodes, WORLD_SIZE, WATER_LEVEL, type ResourceNode, type NodeKind } from '../logic/terrain.ts';
import { sunElevation } from '../logic/survival.ts';
import { nodeGeometry, flatMat } from './models.ts';
import { propGeometry } from './assets.ts';

const SEGMENTS = 200;
const STEP = WORLD_SIZE / SEGMENTS;

const BIOME_COLOR = {
  wasser: 0xb9a77a,
  strand: 0xd8c690,
  wiese: 0x7aa04a,
  wald: 0x4f7a37,
  fels: 0x8a857a,
  gipfel: 0xb8b5ad
};

/** Treffer-Punkte je Knotenart (Schläge bis erschöpft) und Nachwachszeit in Sekunden */
export const NODE_HITS: Record<NodeKind, number> = { baum: 6, busch: 2, faser: 1, stein: 5, erz: 6 };
export const NODE_REGROW: Record<NodeKind, number> = { baum: 240, busch: 120, faser: 90, stein: 300, erz: 420 };

export class World {
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4030, 0.9);
  readonly nodes: ResourceNode[];
  /** Restliche Schläge pro Knoten; 0 = abgebaut */
  readonly hits: number[];
  /** Sekunden bis zum Nachwachsen pro abgebautem Knoten */
  readonly regrow = new Map<number, number>();
  private heights: Float32Array;
  private instanced = new Map<string, { mesh: THREE.InstancedMesh; index: Map<number, number> }>();
  /** Modellvariante je Knoten (Laubbaum, zweiter Laubbaum, Tanne …) */
  private variant: string[] = [];
  /** Raster für Kollisionen mit Stämmen und Felsen: Zelle → Knoten-IDs */
  private grid = new Map<number, number[]>();
  private radius: number[] = [];
  private sky: THREE.Mesh;
  private stars: THREE.Points;
  private water: THREE.Mesh;
  private skyColor = new THREE.Color();
  private fog: THREE.Fog;

  constructor(readonly seed: number) {
    // Höhenraster einmal berechnen; Spielerphysik und Mesh nutzen dieselben Werte
    this.heights = new Float32Array((SEGMENTS + 1) * (SEGMENTS + 1));
    for (let j = 0; j <= SEGMENTS; j++) for (let i = 0; i <= SEGMENTS; i++) this.heights[j * (SEGMENTS + 1) + i] = heightAt(-WORLD_SIZE / 2 + i * STEP, -WORLD_SIZE / 2 + j * STEP, seed);

    this.fog = new THREE.Fog(0xa9c4dc, 60, 320);
    this.scene.fog = this.fog;
    this.scene.add(this.buildTerrain());
    this.water = this.buildWater();
    this.scene.add(this.water);
    this.sky = this.buildSky();
    this.scene.add(this.sky);
    this.stars = this.buildStars();
    this.scene.add(this.stars);

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -45;
    cam.right = cam.top = 45;
    cam.near = 1;
    cam.far = 260;
    this.scene.add(this.sun, this.sun.target, this.hemi);

    this.nodes = generateNodes(seed);
    this.hits = this.nodes.map((n) => NODE_HITS[n.kind]);
    this.buildNodes();
  }

  /** Bodenhöhe genau so, wie das Mesh sie zeigt (Dreiecke des Rasters interpoliert) */
  groundAt(x: number, z: number): number {
    const fx = (x + WORLD_SIZE / 2) / STEP;
    const fz = (z + WORLD_SIZE / 2) / STEP;
    const i = Math.min(SEGMENTS - 1, Math.max(0, Math.floor(fx)));
    const j = Math.min(SEGMENTS - 1, Math.max(0, Math.floor(fz)));
    const u = Math.min(1, Math.max(0, fx - i));
    const v = Math.min(1, Math.max(0, fz - j));
    const W = SEGMENTS + 1;
    const h00 = this.heights[j * W + i];
    const h10 = this.heights[j * W + i + 1];
    const h01 = this.heights[(j + 1) * W + i];
    const h11 = this.heights[(j + 1) * W + i + 1];
    // PlaneGeometry teilt jedes Feld entlang der Diagonale von (i, j+1) nach (i+1, j)
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }

  private buildTerrain(): THREE.Mesh {
    const g = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      // Zeilen der PlaneGeometry laufen nach dem Drehen von -z nach +z, Spalten von -x nach +x
      const i = Math.round((x + WORLD_SIZE / 2) / STEP);
      const j = Math.round((z + WORLD_SIZE / 2) / STEP);
      const h = this.heights[j * (SEGMENTS + 1) + i];
      pos.setY(k, h);
      c.setHex(BIOME_COLOR[biomeAt(x, z, this.seed)]);
      const shade = 0.9 + ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) * 0.08;
      colors[k * 3] = c.r * shade;
      colors[k * 3 + 1] = c.g * shade;
      colors[k * 3 + 2] = c.b * shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, flatMat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  private buildWater(): THREE.Mesh {
    const g = new THREE.PlaneGeometry(WORLD_SIZE * 3, WORLD_SIZE * 3, 1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: 0x2c6e8a, transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.1 });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = WATER_LEVEL;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildSky(): THREE.Mesh {
    // Himmelskuppel mit Verlauf vom Horizont zum Zenit; die Farben setzt updateSky
    const g = new THREE.SphereGeometry(900, 24, 12);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 glow; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 col = mix(horizon, top, pow(h, 0.6));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += glow * (pow(s, 8.0) * 0.5 + pow(s, 400.0) * 2.0);
          gl_FragColor = vec4(col, 1.0); }`
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildStars(): THREE.Points {
    const n = 900;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      p.set([Math.cos(t) * r * 850, Math.abs(u) * 850, Math.sin(t) * r * 850], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }

  private buildNodes(): void {
    const byVariant = new Map<string, ResourceNode[]>();
    for (const n of this.nodes) {
      let v: string = n.kind;
      if (n.kind === 'baum') {
        const b = biomeAt(n.x, n.z, this.seed);
        v = b === 'fels' || b === 'gipfel' ? 'tanne' : n.id % 3 === 0 ? 'baum2' : 'baum';
      }
      if (!propGeometry(v)) v = n.kind;
      this.variant[n.id] = v;
      if (!byVariant.has(v)) byVariant.set(v, []);
      byVariant.get(v)!.push(n);
      // Hindernis: Stamm oder Fels; Büsche und Fasern lassen sich durchqueren
      const r = v === 'tanne' ? 0.32 : v === 'baum' || v === 'baum2' ? 0.42 : n.kind === 'stein' ? 0.95 : n.kind === 'erz' ? 1.0 : 0;
      this.radius[n.id] = r * n.scale;
      if (r > 0) {
        const key = this.cell(n.x, n.z);
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key)!.push(n.id);
      }
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const [v, list] of byVariant) {
      const prop = propGeometry(v);
      const kind = list[0].kind;
      const mesh = new THREE.InstancedMesh(prop?.geometry ?? nodeGeometry(kind), prop?.material ?? flatMat, list.length);
      mesh.castShadow = kind === 'baum' || kind === 'stein' || kind === 'erz';
      mesh.receiveShadow = true;
      const index = new Map<number, number>();
      list.forEach((n, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.rot);
        m.compose(new THREE.Vector3(n.x, this.groundAt(n.x, n.z) - 0.1, n.z), q, new THREE.Vector3(n.scale, n.scale, n.scale));
        mesh.setMatrixAt(i, m);
        index.set(n.id, i);
      });
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      this.instanced.set(v, { mesh, index });
    }
  }

  private cell(x: number, z: number): number {
    return Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  }

  /**
   * Stamm oder Fels, der einen Kreis (Mitte x/z, Radius r) überlappt: Knoten-ID oder -1.
   * Abgebaute Knoten zählen nicht.
   */
  blockingNode(x: number, z: number, r: number): number {
    const cx = Math.floor(x / 8);
    const cz = Math.floor(z / 8);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++) {
        const ids = this.grid.get(i * 4096 + j);
        if (!ids) continue;
        for (const id of ids) {
          if (this.hits[id] <= 0) continue;
          const n = this.nodes[id];
          const rr = this.radius[id] + r;
          const dx = x - n.x;
          const dz = z - n.z;
          if (dx * dx + dz * dz < rr * rr) return id;
        }
      }
    return -1;
  }

  nodeRadius(id: number): number {
    return this.radius[id];
  }

  /** Blendet einen Knoten ein oder aus (abgebaut / nachgewachsen) */
  setNodeVisible(id: number, visible: boolean): void {
    const n = this.nodes[id];
    const inst = this.instanced.get(this.variant[id])!;
    const i = inst.index.get(id)!;
    const m = new THREE.Matrix4();
    const s = visible ? n.scale : 0.0001;
    m.compose(new THREE.Vector3(n.x, this.groundAt(n.x, n.z) - 0.1, n.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.rot), new THREE.Vector3(s, s, s));
    inst.mesh.setMatrixAt(i, m);
    inst.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Ein Schlag auf einen Knoten. Gibt true zurück, wenn er dabei erschöpft wurde. */
  hitNode(id: number): boolean {
    if (this.hits[id] <= 0) return false;
    this.hits[id] -= 1;
    if (this.hits[id] > 0) return false;
    this.regrow.set(id, NODE_REGROW[this.nodes[id].kind]);
    this.setNodeVisible(id, false);
    return true;
  }

  depleteNode(id: number, seconds: number): void {
    this.hits[id] = 0;
    this.regrow.set(id, seconds);
    this.setNodeVisible(id, false);
  }

  tickRegrow(dt: number): void {
    for (const [id, t] of this.regrow) {
      const left = t - dt;
      if (left > 0) this.regrow.set(id, left);
      else {
        this.regrow.delete(id);
        this.hits[id] = NODE_HITS[this.nodes[id].kind];
        this.setNodeVisible(id, true);
      }
    }
  }

  /** Himmel, Sonne, Nebel und Sterne passend zur Tageszeit; `center` ist die Spielerposition */
  updateSky(time: number, center: THREE.Vector3, viewDistance: number): void {
    const el = sunElevation(time);
    const ang = (time - 0.25) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(ang) * 0.85, Math.sin(ang), 0.45).normalize();
    // Nachts übernimmt der Mond (gegenüber) mit kühlem, schwachem Licht
    const lightDir = el > -0.05 ? dir : dir.clone().multiplyScalar(-1);
    this.sun.position.copy(center).addScaledVector(lightDir, 120);
    this.sun.target.position.copy(center);
    const day = THREE.MathUtils.smoothstep(el, -0.15, 0.25);
    const dusk = Math.max(0, 1 - Math.abs(el) * 4);
    this.sun.intensity = el > -0.05 ? 0.2 + day * 2.6 : 0.55;
    this.sun.color.setHex(el > -0.05 ? 0xfff1d6 : 0x9fb4ff).lerp(new THREE.Color(0xff9a5a), el > -0.05 ? dusk * 0.6 : 0);
    this.hemi.intensity = 0.45 + day * 0.55;
    this.hemi.color.setHex(0x6f86c8).lerp(new THREE.Color(0xbfd8ff), day);

    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    const dayTop = new THREE.Color(0x3f7fc8);
    const nightTop = new THREE.Color(0x050914);
    const dayHor = new THREE.Color(0xa9c4dc);
    const nightHor = new THREE.Color(0x0d1526);
    u.top.value.copy(nightTop).lerp(dayTop, day);
    u.horizon.value.copy(nightHor).lerp(dayHor, day).lerp(new THREE.Color(0xe08a5a), dusk * 0.55);
    u.sunDir.value.copy(dir);
    u.glow.value.setHex(0xffd9a0).multiplyScalar(el > -0.2 ? 1 : 0);
    this.sky.position.copy(center);
    this.stars.position.copy(center);
    (this.stars.material as THREE.PointsMaterial).opacity = 1 - THREE.MathUtils.smoothstep(el, -0.2, 0.05);

    this.skyColor.copy(u.horizon.value);
    this.fog.color.copy(this.skyColor);
    this.fog.far = viewDistance;
    this.fog.near = viewDistance * 0.25;
    this.water.position.x = center.x;
    this.water.position.z = center.z;
  }
}
