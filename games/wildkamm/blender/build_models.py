"""WILDKAMM: alle 3D-Modelle aus einem Blender-Skript.

Baut die Spielfigur, die fünf Tierarten (mit Skelett und Animationen) sowie Bäume, Felsen, Erz, Büsche und
Fasergras und speichert sie als glTF (.glb) nach public/models/. Alles entsteht hier aus Code: keine
Fremdmodelle, keine Texturen, nur Formen und Vertexfarben. Eigene Gestalten, keine Vorlage aus einem anderen Spiel.

Ausführen (Blender als Python-Modul, ohne Fenster):
    python -m venv .bvenv && .bvenv/bin/pip install bpy
    .bvenv/bin/python blender/build_models.py public/models
Oder mit installiertem Blender:
    blender -b -P blender/build_models.py -- public/models

Koordinaten: Die Masse unten sind in Spielkoordinaten angegeben (y nach oben, +z = vorne, Meter).
V() rechnet in Blender-Koordinaten um (z nach oben, −y = vorne); der glTF-Export dreht sie zurück.
"""
import math
import os
import random
import sys

import bpy  # noqa: F401  (muss vor bmesh geladen werden)
import bmesh
from mathutils import Matrix, Quaternion, Vector, noise


def V(x, y, z):
    """Spielkoordinaten (y oben, +z vorne) → Blender (z oben, −y vorne)"""
    return Vector((x, -z, y))


def hexcol(h, k=1.0):
    return Vector((((h >> 16) & 255) / 255 * k, ((h >> 8) & 255) / 255 * k, (h & 255) / 255 * k))


def lin(c):
    """sRGB → linear (Blender speichert Farbattribute linear)"""
    return Vector(tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return a * (1 - t) + b * t


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------------------------------------------
# Geometrie-Bausteine. Jeder Baustein liefert (bmesh, bone, farbfunktion) und wird später zusammengeführt.
# ---------------------------------------------------------------------------------------------------------------

class Builder:
    """Sammelt Teile in einem bmesh. Pro Vertex: Farbe und (optional) feste Knochenzuordnung."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.verts.layers.float_color.new('col')
        self.bone = self.bm.verts.layers.int.new('bone')
        self.bones = ['']  # Index 0 = automatisch zuordnen

    def bone_index(self, name):
        if not name:
            return 0
        if name not in self.bones:
            self.bones.append(name)
        return self.bones.index(name)

    def add_bm(self, src, color, bone=None, matrix=None, smooth=True):
        """Fügt ein bmesh ein. color: Vector oder Funktion(pos_spiel, normal_spiel) → Vector"""
        if matrix is not None:
            bmesh.ops.transform(src, matrix=matrix, verts=src.verts)
        src.normal_update()
        mapping = {}
        bi = self.bone_index(bone)
        for v in src.verts:
            nv = self.bm.verts.new(v.co)
            p = Vector((v.co.x, v.co.z, -v.co.y))
            n = Vector((v.normal.x, v.normal.z, -v.normal.y))
            c = color(p, n) if callable(color) else color
            nv[self.col] = (*lin(c), 1.0)
            nv[self.bone] = bi
            mapping[v] = nv
        for f in src.faces:
            try:
                nf = self.bm.faces.new([mapping[v] for v in f.verts])
                nf.smooth = smooth
            except ValueError:
                pass
        src.free()

    def add_mesh(self, me, color, bone=None, matrix=None, smooth=True):
        src = bmesh.new()
        src.from_mesh(me)
        self.add_bm(src, color, bone, matrix, smooth)

    def to_object(self, name, material):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        obj = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(obj)
        # Farben als Eckpunkt-Attribut, das der glTF-Export als COLOR_0 schreibt
        src = me.attributes['col']
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        for i, d in enumerate(src.data):
            ca.data[i].color = d.color
        me.attributes.remove(me.attributes['col'])
        me.color_attributes.active_color = ca
        me.materials.append(material)
        return obj


def ico(r=1.0, sub=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return bm


def uvsphere(r=1.0, seg=12, rings=8):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    return bm


def cone(r1, r2, depth, seg=8):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)
    return bm


def cube(sx, sy, sz):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    return bm


def tube(points, radii, seg=7, cap=True):
    """Röhre entlang einer Punktfolge (Blender-Koordinaten) mit Radius je Punkt: Hörner, Schwänze, Halme, Flammen"""
    bm = bmesh.new()
    rings = []
    n = len(points)
    for i, p in enumerate(points):
        a = points[max(0, i - 1)]
        b = points[min(n - 1, i + 1)]
        t = (b - a).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        x = t.cross(up).normalized()
        y = t.cross(x).normalized()
        ring = []
        for k in range(seg):
            ang = 2 * math.pi * k / seg
            ring.append(bm.verts.new(p + (x * math.cos(ang) + y * math.sin(ang)) * max(radii[i], 0.002)))
        rings.append(ring)
    for i in range(n - 1):
        for k in range(seg):
            a, b = rings[i][k], rings[i][(k + 1) % seg]
            c, d = rings[i + 1][(k + 1) % seg], rings[i + 1][k]
            bm.faces.new([a, b, c, d])
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        tip = bm.verts.new(points[-1] + (points[-1] - points[-2]).normalized() * radii[-1])
        for k in range(seg):
            bm.faces.new([rings[-1][k], rings[-1][(k + 1) % seg], tip])
    return bm


def displace(bm, amount, scale, seed=0.0):
    """Unregelmässige Oberfläche (Fels, Laub): entlang der Normalen mit Rauschen verschieben"""
    bm.normal_update()
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for v in bm.verts:
        n = noise.noise(v.co * scale + off)
        v.co += v.normal * n * amount
    return bm


def T(pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    """Transformationsmatrix aus Spielkoordinaten: Position, Drehung (Euler in Spielachsen), Skalierung"""
    # Achsen in Blender: Spiel-x = x, Spiel-y = z, Spiel-z = −y
    rx = Matrix.Rotation(rot[0], 4, 'X')
    ry = Matrix.Rotation(rot[1], 4, 'Z')
    rz = Matrix.Rotation(-rot[2], 4, 'Y')
    s = Matrix.Diagonal((scale[0], scale[2], scale[1], 1.0))
    return Matrix.Translation(V(*pos)) @ ry @ rx @ rz @ s


# ---------------------------------------------------------------------------------------------------------------
# Skinning-Körper aus einem Skelett: Skin-Modifikator + Unterteilung ergibt weiche, organische Formen
# ---------------------------------------------------------------------------------------------------------------

class Joint:
    def __init__(self, name, parent, pos, r, skin=True, tag='body'):
        self.name, self.parent, self.pos, self.r, self.skin, self.tag = name, parent, Vector(pos), r, skin, tag


def skin_body(joints, subdiv=2):
    """Erzeugt ein Mesh aus den Gelenken (Spielkoordinaten) mit Skin-Modifikator; gibt bpy-Mesh zurück"""
    idx = {}
    verts, edges, radii = [], [], []
    for j in joints:
        if not j.skin:
            continue
        idx[j.name] = len(verts)
        verts.append(V(*j.pos))
        r = j.r if isinstance(j.r, tuple) else (j.r, j.r)
        radii.append(r)
    for j in joints:
        if j.skin and j.parent in idx:
            edges.append((idx[j.parent], idx[j.name]))
    me = bpy.data.meshes.new('skin')
    me.from_pydata(verts, edges, [])
    obj = bpy.data.objects.new('skin', me)
    bpy.context.scene.collection.objects.link(obj)
    sk = obj.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    sk.branch_smoothing = 0.6
    for i, r in enumerate(radii):
        me.skin_vertices[0].data[i].radius = (r[0], r[1])
    me.skin_vertices[0].data[0].use_root = True
    ss = obj.modifiers.new('sub', 'SUBSURF')
    ss.levels = subdiv
    ss.render_levels = subdiv
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(me)
    return out


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (a + ab * t - p).length, t


# ---------------------------------------------------------------------------------------------------------------
# Rig: Knochen aus den Gelenken, Gewichte nach Abstand, Animationen als Keyframes
# ---------------------------------------------------------------------------------------------------------------

class Rig:
    def __init__(self, name, joints):
        self.name = name
        self.joints = {j.name: j for j in joints}
        self.order = joints
        arm = bpy.data.armatures.new(name + '_skelett')
        self.obj = bpy.data.objects.new(name, arm)
        bpy.context.scene.collection.objects.link(self.obj)
        bpy.context.view_layer.objects.active = self.obj
        bpy.ops.object.mode_set(mode='EDIT')
        eb = arm.edit_bones
        root = joints[0]
        b = eb.new(root.name)
        b.head = V(*root.pos)
        b.tail = V(*(root.pos + Vector((0, 0, 0.25))))
        b.roll = 0
        for j in joints[1:]:
            p = self.joints[j.parent]
            b = eb.new(j.name)
            b.head = V(*p.pos)
            b.tail = V(*j.pos)
            if (b.tail - b.head).length < 1e-3:
                b.tail = b.head + Vector((0, -0.05, 0))
            b.parent = eb[p.name] if p.name != root.name or True else None
            b.use_connect = False
        bpy.ops.object.mode_set(mode='OBJECT')
        self.rest = {pb.name: pb.bone.matrix_local.to_quaternion() for pb in self.obj.pose.bones}
        for pb in self.obj.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        self.segments = {}
        for j in joints[1:]:
            self.segments[j.name] = (V(*self.joints[j.parent].pos), V(*j.pos))

    def bind(self, obj, bone_names, skin_bones):
        """Gewichte: feste Zuordnung aus dem Bauteil, sonst die nächsten Knochen nach Abstand (weich gemischt)"""
        me = obj.data
        groups = {name: obj.vertex_groups.new(name=name) for name in self.joints}
        battr = me.attributes.get('bone')
        for v in me.vertices:
            fixed = battr.data[v.index].value if battr else 0
            if fixed:
                groups[bone_names[fixed]].add([v.index], 1.0, 'REPLACE')
                continue
            ds = []
            for name in skin_bones:
                a, b = self.segments[name]
                d, _ = seg_dist(v.co, a, b)
                ds.append((d, name))
            ds.sort()
            best = ds[:3]
            ws = [1.0 / (d + 0.03) ** 4 for d, _ in best]
            s = sum(ws)
            for w, (_, name) in zip(ws, best):
                if w / s > 0.04:
                    groups[name].add([v.index], w / s, 'REPLACE')
        if battr:
            me.attributes.remove(battr)
        mod = obj.modifiers.new('rig', 'ARMATURE')
        mod.object = self.obj
        obj.parent = self.obj

    def pose(self, rots):
        """rots: Knochen → (Achse in Spielkoordinaten, Winkel) oder Liste davon; Drehung um den Knochenkopf"""
        for pb in self.obj.pose.bones:
            pb.rotation_quaternion = Quaternion()
            pb.location = Vector()
        for name, spec in rots.items():
            if name not in self.rest:
                continue
            if name.startswith('@'):
                continue
            specs = spec if isinstance(spec, list) else [spec]
            q = Quaternion()
            for axis, ang in specs:
                q = Quaternion(V(*axis).normalized(), ang) @ q
            r = self.rest[name]
            self.obj.pose.bones[name].rotation_quaternion = r.inverted() @ q @ r

    def action(self, name, frames, fn, step=2):
        act = bpy.data.actions.new(name)
        ad = self.obj.animation_data or self.obj.animation_data_create()
        ad.action = act
        for f in list(range(0, frames, step)) + [frames]:
            t = f / frames
            rots = fn(t)
            self.pose(rots)
            lift = rots.get('@lift', 0.0)
            root = self.obj.pose.bones[self.order[0].name]
            # Anheben des ganzen Körpers in Spiel-y (Blender-z), im Raum des Wurzelknochens
            r = self.rest[self.order[0].name]
            root.location = r.inverted() @ Vector((0, 0, lift))
            for pb in self.obj.pose.bones:
                pb.keyframe_insert('rotation_quaternion', frame=f)
            root.keyframe_insert('location', frame=f)
        track = ad.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, act)
        track.mute = True
        ad.action = None
        return act


X = (1, 0, 0)  # Nicken (positiv = vorne nach unten)
Y = (0, 1, 0)  # Gieren
Z = (0, 0, 1)  # Rollen


def S(t, k=1.0, ph=0.0):
    return math.sin(2 * math.pi * (t * k + ph))


# ---------------------------------------------------------------------------------------------------------------
# Material: eines für alles, Grundfarbe aus den Vertexfarben
# ---------------------------------------------------------------------------------------------------------------

def vc_material(name, rough=0.82, emissive=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    if emissive is not None:
        nt.links.new(attr.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = strength
    return m


def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        for c in o.children:
            c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=True,
        export_animation_mode='ACTIONS', export_skins=True, export_yup=True, export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_morph=False, export_force_sampling=True,
        export_optimize_animation_size=True, export_materials='EXPORT', export_image_format='NONE'
    )
    print('geschrieben', path, os.path.getsize(path) // 1024, 'KB')


# ---------------------------------------------------------------------------------------------------------------
# Farbmuster
# ---------------------------------------------------------------------------------------------------------------

def fur(base, belly, dark=None, stripes=0.0, stripe_col=None, spots=0.0, seed=1.0, belly_y=None):
    """Fellfarbe: Rücken dunkler, Bauch heller, leichtes Rauschen, optional Streifen/Flecken"""
    b0, b1 = hexcol(base), hexcol(belly)
    d0 = hexcol(dark) if dark else b0 * 0.6

    def f(p, n):
        c = mix(b0, b1, (-n.y) * 1.4 + 0.15) if n.y < 0.2 else mix(b0, d0, n.y * 0.7)
        if belly_y is not None and p.y < belly_y:
            c = mix(c, b1, 0.5)
        k = 0.9 + 0.2 * noise.noise(p * 6 + Vector((seed, 0, 0)))
        c = c * k
        if stripes > 0 and stripe_col is not None and n.y > -0.3:
            s = math.sin(p.z * stripes + noise.noise(p * 3) * 2)
            if s > 0.75:
                c = mix(c, hexcol(stripe_col), (s - 0.75) * 4)
        if spots > 0:
            s = noise.noise(p * spots + Vector((0, seed, 0)))
            if s > 0.35:
                c = c * 0.7
        return c
    return f


# ---------------------------------------------------------------------------------------------------------------
# Tiere
# ---------------------------------------------------------------------------------------------------------------

def quad_legs(fl, fr, bl, br, lower_names):
    """Gangzyklus für Vierbeiner: Diagonalgang beim Gehen, Galopp beim Rennen"""

    def walk(t, amp=0.45, run=False):
        out = {}
        ph = {fl: 0.0, br: 0.0 if not run else 0.1, fr: 0.5, bl: 0.5 if not run else 0.6}
        if run:
            ph = {fl: 0.0, fr: 0.08, bl: 0.5, br: 0.58}
        for leg, p in ph.items():
            sw = S(t, 1, p)
            out[leg] = (X, -sw * amp)
            low = lower_names.get(leg)
            if low:
                lift = max(0.0, S(t, 1, p + 0.25))
                out[low] = (X, (lift * amp * 1.4) * (1 if leg in (fl, fr) else -1))
        return out
    return walk


def build_creature(name, joints, extras, colorf, anims, out_dir, subdiv=2, emissive_parts=None):
    reset()
    mat = vc_material(name + '_fell', 0.85)
    body = Builder()
    skin_me = skin_body([j for j in joints if j.skin], subdiv)
    body.add_mesh(skin_me, colorf)
    for ex in extras:
        bm, col, bone = ex[:3]
        body.add_bm(bm, col, bone, smooth=ex[3] if len(ex) > 3 else True)
    rig = Rig(name, joints)
    obj = body.to_object(name + '_koerper', mat)
    skin_bones = [j.name for j in joints[1:] if j.skin or True]
    rig.bind(obj, body.bones, skin_bones)
    objs = [rig.obj]
    if emissive_parts:
        for pname, (parts, emis_hex, strength) in emissive_parts.items():
            eb = Builder()
            for bm, col, bone in parts:
                eb.add_bm(bm, col, bone)
            em = vc_material(name + '_' + pname, 0.6, emissive=True, strength=strength)
            eo = eb.to_object(pname, em)
            rig.bind(eo, eb.bones, skin_bones)
    for aname, (frames, fn) in anims.items():
        rig.action(aname, frames, fn)
    export(os.path.join(out_dir, name + '.glb'), objs)


def eyes_pair(x, y, z, r, color=0x111111):
    return [(ico(r, 2), hexcol(color), 'head') for _ in range(0)] + [
        (_at(ico(r, 2), (x, y, z)), hexcol(color), 'head'),
        (_at(ico(r, 2), (-x, y, z)), hexcol(color), 'head')]


def _at(bm, pos, rot=(0, 0, 0), scale=(1, 1, 1)):
    bmesh.ops.transform(bm, matrix=T(pos, rot, scale), verts=bm.verts)
    return bm


def spiral_horn(side, base, length=1.0, r0=0.09, turns=0.85, seg=14):
    pts, rs = [], []
    for i in range(seg + 1):
        t = i / seg
        a = t * turns * 2 * math.pi
        rad = 0.32 * (1 - t * 0.35) * length
        # Spiel: nach hinten, aussen und unten eingerollt
        p = Vector((side * (0.05 + t * 0.22 * length), math.sin(a) * rad, -(1 - math.cos(a)) * rad * 0.9 - t * 0.05))
        p = Vector(base) + Vector((p.x, p.y + 0.0, p.z))
        pts.append(V(*p))
        rs.append(r0 * (1 - t * 0.85))
    return tube(pts, rs, 7)


def moosbock(out):
    J = Joint
    joints = [
        J('hips', None, (0, 1.2, -0.55), (0.42, 0.45)),
        J('chest', 'hips', (0, 1.28, 0.5), (0.47, 0.5)),
        J('neck', 'chest', (0, 1.55, 0.92), (0.26, 0.28)),
        J('head', 'neck', (0, 1.62, 1.22), (0.23, 0.25)),
        J('snout', 'head', (0, 1.47, 1.52), (0.15, 0.13)),
        J('tail', 'hips', (0, 1.3, -0.98), 0.07),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('upFront' + s, 'chest', (0.27 * sx, 1.05, 0.58), 0.17),
            J('lowFront' + s, 'upFront' + s, (0.29 * sx, 0.55, 0.63), 0.1),
            J('footFront' + s, 'lowFront' + s, (0.29 * sx, 0.06, 0.62), 0.085),
            J('upBack' + s, 'hips', (0.27 * sx, 1.05, -0.62), 0.2),
            J('lowBack' + s, 'upBack' + s, (0.29 * sx, 0.55, -0.74), 0.1),
            J('footBack' + s, 'lowBack' + s, (0.29 * sx, 0.06, -0.64), 0.085),
        ]
    base = fur(0x7a6f4c, 0xb8aa82, 0x4e4632, seed=2)

    def col(p, n):
        c = base(p, n)
        if p.y < 0.16:
            c = hexcol(0x2a2420)  # Hufe
        return c
    moss = []
    rnd = random.Random(3)
    for i in range(16):
        x = rnd.uniform(-0.28, 0.28)
        z = rnd.uniform(-0.75, 0.6)
        y = 1.62 + 0.08 * math.cos(z * 1.3) - abs(x) * 0.35
        bm = displace(ico(rnd.uniform(0.16, 0.26), 2), 0.05, 6, i)
        moss.append((_at(bm, (x, y, z), scale=(1.2, 0.55, 1.3)), lambda p, n, i=i: hexcol(0x4f7a37) * (0.8 + 0.35 * noise.noise(p * 9)), 'chest' if z > 0 else 'hips'))
    extras = moss + [
        (spiral_horn(1, (0.13, 1.78, 1.15)), lambda p, n: mix(hexcol(0xe3d8b8), hexcol(0x8f8466), abs(math.sin(p.length * 40)) * 0.5), 'head'),
        (spiral_horn(-1, (-0.13, 1.78, 1.15)), lambda p, n: mix(hexcol(0xe3d8b8), hexcol(0x8f8466), abs(math.sin(p.length * 40)) * 0.5), 'head'),
        (_at(cone(0.09, 0.0, 0.3, 6), (0, 1.32, 1.42), (0.4, 0, 0)), hexcol(0x5a5238), 'snout'),  # Bart
        (_at(ico(0.045, 2), (0.15, 1.68, 1.38)), hexcol(0x101010), 'head'),
        (_at(ico(0.045, 2), (-0.15, 1.68, 1.38)), hexcol(0x101010), 'head'),
        (_at(cone(0.08, 0.02, 0.22, 6), (0.24, 1.7, 1.12), (0, 0, -1.2)), hexcol(0x6a6040), 'head'),  # Ohren
        (_at(cone(0.08, 0.02, 0.22, 6), (-0.24, 1.7, 1.12), (0, 0, 1.2)), hexcol(0x6a6040), 'head'),
    ]
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(walk, head='head', neck='neck', tail='tail')
    build_creature('moosbock', joints, extras, col, anims, out)


def quad_anims(walk, head, neck, tail, chest='chest', jaw_attack='ram', tail2=None):
    def idle(t):
        r = {neck: (X, 0.06 * S(t, 1)), head: [(Y, 0.25 * S(t, 0.5)), (X, 0.05 * S(t, 1, 0.3))], chest: (X, 0.015 * S(t, 2))}
        if tail:
            r[tail] = (Y, 0.25 * S(t, 2))
        r['@lift'] = 0.01 * S(t, 2)
        return r

    def walk_a(t):
        r = walk(t, 0.42)
        r[neck] = (X, 0.06 * S(t, 2))
        r[head] = (X, -0.05 * S(t, 2))
        if tail:
            r[tail] = (Y, 0.3 * S(t, 1))
        r['@lift'] = 0.03 * abs(S(t, 1))
        return r

    def run_a(t):
        r = walk(t, 0.75, run=True)
        r[chest] = (X, 0.1 * S(t, 1))
        r[neck] = (X, -0.12 + 0.1 * S(t, 1, 0.2))
        if tail:
            r[tail] = [(X, -0.4), (Y, 0.2 * S(t, 1))]
        r['@lift'] = 0.1 * max(0.0, S(t, 1, 0.1))
        return r

    def attack(t):
        k = math.sin(min(1.0, t * 1.6) * math.pi)
        r = {neck: (X, 0.5 * k), head: (X, 0.35 * k), chest: (X, 0.12 * k)}
        if jaw_attack == 'swipe':
            r = {neck: (X, -0.2 * k), head: (X, 0.3 * k), 'upFrontL': (X, -1.1 * k), 'lowFrontL': (X, 0.6 * k), chest: (X, -0.15 * k)}
        r['@lift'] = 0.05 * k
        return r
    return {'stehen': (48, idle), 'gehen': (24, walk_a), 'rennen': (16, run_a), 'angriff': (18, attack)}


def stelzhuhn(out):
    J = Joint
    joints = [
        J('hips', None, (0, 1.32, -0.12), (0.34, 0.36)),
        J('chest', 'hips', (0, 1.4, 0.22), (0.33, 0.33)),
        J('neck', 'chest', (0, 1.75, 0.4), 0.09),
        J('head', 'neck', (0, 2.02, 0.5), 0.13),
        J('tail', 'hips', (0, 1.5, -0.48), (0.12, 0.08)),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('thigh' + s, 'hips', (0.14 * sx, 1.15, 0.0), 0.11),
            J('shin' + s, 'thigh' + s, (0.15 * sx, 0.68, -0.14), 0.045),
            J('foot' + s, 'shin' + s, (0.15 * sx, 0.1, 0.0), 0.035),
            J('toe' + s, 'foot' + s, (0.15 * sx, 0.03, 0.16), 0.03),
        ]
    feathers = fur(0xd9b27a, 0xf0dcb4, 0xa77a48, seed=4)

    def col(p, n):
        if p.y < 1.02:
            return hexcol(0xe0a030) * (0.9 + 0.1 * noise.noise(p * 20))
        return feathers(p, n)
    extras = []
    # Schwanzfächer
    for i in range(7):
        a = (i - 3) * 0.28
        pts = [V(math.sin(a) * 0.05, 1.5, -0.45), V(math.sin(a) * 0.3, 1.85 + math.cos(a) * 0.1, -0.85), V(math.sin(a) * 0.45, 2.05, -1.0)]
        extras.append((tube(pts, [0.06, 0.05, 0.01], 5), lambda p, n: mix(hexcol(0x8c5a3c), hexcol(0x3b2a1a), p.y - 1.5), 'tail'))
    # Flügel angelegt
    for sx in (1, -1):
        extras.append((_at(displace(uvsphere(0.32, 10, 7), 0.02, 5), (0.28 * sx, 1.42, 0.0), (0.2, 0, 0.1 * sx), (0.35, 0.65, 1.15)), lambda p, n: mix(hexcol(0xb08550), hexcol(0x6e4a2c), (0.1 - p.z) * 2), 'chest'))
    extras += [
        (_at(cone(0.07, 0.005, 0.26, 6), (0, 2.0, 0.7), (math.pi / 2 + 0.2, 0, 0)), hexcol(0xe0a030), 'head'),  # Schnabel
        (_at(ico(0.03, 2), (0.09, 2.07, 0.58)), hexcol(0x101010), 'head'),
        (_at(ico(0.03, 2), (-0.09, 2.07, 0.58)), hexcol(0x101010), 'head'),
    ]
    # Kamm
    for i in range(3):
        extras.append((_at(cone(0.04, 0.01, 0.12, 5), (0, 2.16 - i * 0.01, 0.53 - i * 0.07)), hexcol(0xc0402a), 'head'))

    def walk(t, amp=0.55):
        r = {}
        for s, p in (('L', 0.0), ('R', 0.5)):
            r['thigh' + s] = (X, -S(t, 1, p) * amp)
            r['shin' + s] = (X, -max(0.0, S(t, 1, p + 0.25)) * amp * 1.2)
        r['neck'] = (X, 0.25 * S(t, 2))
        r['head'] = (X, -0.2 * S(t, 2))
        r['@lift'] = 0.04 * abs(S(t, 1))
        return r

    def idle(t):
        peck = max(0.0, S(t, 1)) ** 6
        return {'neck': (X, 0.9 * peck), 'head': [(Y, 0.4 * S(t, 0.5)), (X, 0.4 * peck)], 'tail': (X, 0.1 * S(t, 2)), '@lift': 0.01 * S(t, 2)}

    def run(t):
        r = walk(t, 0.9)
        r['chest'] = (X, 0.2)
        r['neck'] = (X, -0.3)
        r['@lift'] = 0.08 * abs(S(t, 1))
        return r

    def attack(t):
        k = math.sin(min(1.0, t * 1.6) * math.pi)
        return {'neck': (X, 1.0 * k), 'head': (X, 0.4 * k), 'chest': (X, 0.15 * k)}
    build_creature('stelzhuhn', joints, extras, col, {'stehen': (48, idle), 'gehen': (20, walk), 'rennen': (12, run), 'angriff': (16, attack)}, out)


def grathund(out):
    J = Joint
    joints = [
        J('hips', None, (0, 0.92, -0.5), (0.27, 0.3)),
        J('chest', 'hips', (0, 0.98, 0.38), (0.32, 0.36)),
        J('neck', 'chest', (0, 1.08, 0.72), (0.2, 0.22)),
        J('head', 'neck', (0, 1.12, 0.98), (0.19, 0.2)),
        J('snout', 'head', (0, 1.02, 1.38), (0.09, 0.08)),
        J('tail', 'hips', (0, 0.98, -0.92), 0.08),
        J('tail2', 'tail', (0, 0.82, -1.38), 0.045),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('upFront' + s, 'chest', (0.2 * sx, 0.82, 0.45), 0.12),
            J('lowFront' + s, 'upFront' + s, (0.21 * sx, 0.42, 0.5), 0.065),
            J('footFront' + s, 'lowFront' + s, (0.21 * sx, 0.05, 0.56), 0.065),
            J('upBack' + s, 'hips', (0.2 * sx, 0.82, -0.52), 0.14),
            J('lowBack' + s, 'upBack' + s, (0.21 * sx, 0.42, -0.68), 0.065),
            J('footBack' + s, 'lowBack' + s, (0.21 * sx, 0.05, -0.56), 0.06),
        ]
    col = fur(0x4a4f5c, 0x8a8f98, 0x2a2d34, stripes=9, stripe_col=0x23262d, seed=5)
    extras = []
    # Knochenkamm entlang des Rückens
    for i, z in enumerate([0.72, 0.45, 0.18, -0.1, -0.38, -0.65]):
        h = 0.32 - abs(z - 0.1) * 0.15
        y = 1.22 if z > 0 else 1.15
        extras.append((_at(cone(0.07, 0.0, h, 5), (0, y + h / 2 - 0.05, z), (-0.35, 0, 0)), lambda p, n: mix(hexcol(0xc9ccd4), hexcol(0x6f7686), (1.6 - p.y) * 2.5), 'chest' if z > -0.05 else 'hips', False))
    extras += [
        (_at(cone(0.08, 0.01, 0.24, 5), (0.12, 1.32, 0.92), (-0.3, 0, -0.25)), hexcol(0x2e3139), 'head'),
        (_at(cone(0.08, 0.01, 0.24, 5), (-0.12, 1.32, 0.92), (-0.3, 0, 0.25)), hexcol(0x2e3139), 'head'),
        (_at(ico(0.04, 2), (0, 1.0, 1.47)), hexcol(0x111111), 'snout'),
    ]
    # Zähne
    for sx in (1, -1):
        extras.append((_at(cone(0.018, 0.0, 0.07, 4), (0.05 * sx, 0.93, 1.38), (math.pi, 0, 0)), hexcol(0xe8e4d8), 'snout'))
    glow = {'eyes': ([(_at(ico(0.035, 2), (0.1, 1.17, 1.16)), hexcol(0xffb347), 'head'), (_at(ico(0.035, 2), (-0.1, 1.17, 1.16)), hexcol(0xffb347), 'head')], 0xffb347, 4.0)}
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(walk, 'head', 'neck', 'tail')

    def bite(t):
        k = math.sin(min(1.0, t * 1.7) * math.pi)
        return {'neck': (X, 0.25 * k), 'head': (X, 0.25 * k), 'chest': (X, -0.1 * k), 'upFrontL': (X, -0.3 * k), 'upFrontR': (X, -0.3 * k), '@lift': 0.12 * k}
    anims['angriff'] = (14, bite)
    build_creature('grathund', joints, extras, col, anims, out, emissive_parts=glow)


def panzerschnecke(out):
    J = Joint
    joints = [
        J('foot', None, (0, 0.22, -0.2), (0.42, 0.2)),
        J('footBack', 'foot', (0, 0.17, -0.95), (0.28, 0.14)),
        J('footFront', 'foot', (0, 0.25, 0.6), (0.36, 0.2)),
        J('neck', 'footFront', (0, 0.55, 1.0), (0.24, 0.22)),
        J('head', 'neck', (0, 0.72, 1.2), (0.2, 0.18)),
        J('shell', 'foot', (0, 0.95, -0.25), 0.1, skin=False),
        J('stalkL', 'head', (0.12, 1.15, 1.35), 0.03, skin=False),
        J('stalkR', 'head', (-0.12, 1.15, 1.35), 0.03, skin=False),
    ]
    skin = fur(0xb09a78, 0xd2c2a0, 0x8a7656, spots=5, seed=6)
    extras = []
    # Gehäuse: logarithmische Spirale, die zur Mitte hin enger wird
    # Start unten auf dem Körper (grösste Windung), dann über vorne/oben nach hinten einrollen; leicht seitlich
    # versetzt, damit es wie ein echtes Schneckenhaus wirkt.
    pts, rs = [], []
    nseg = 70
    cy, cz = 1.0, -0.2
    for i in range(nseg + 1):
        t = i / nseg
        a = t * 2.7 * math.pi
        rad = 0.42 * math.exp(-0.3 * a)
        pts.append(V(0.16 * t, cy - math.cos(a) * rad, cz - math.sin(a) * rad))
        rs.append(0.4 * math.exp(-0.3 * a) + 0.02)
    shell = tube(pts, rs, 16)

    def shellcol(p, n):
        ang = math.atan2(p.y - cy, p.z - cz)
        band = 0.5 + 0.5 * math.sin(ang * 6 + p.length * 8)
        c = mix(hexcol(0x9a6b4f), hexcol(0x5c3a26), band)
        c = mix(c, hexcol(0x7f8a78), max(0.0, noise.noise(p * 5)) * 0.8)  # Gesteinsplatten
        return c * (0.85 + 0.25 * noise.noise(p * 12))
    extras.append((shell, shellcol, 'shell'))
    # Gesteinsplatten auf dem Haus (Panzer)
    rnd = random.Random(7)
    for i in range(10):
        a = rnd.uniform(0.15, 1.3) * math.pi
        rad = 0.42 * math.exp(-0.3 * a)
        tr = 0.4 * math.exp(-0.3 * a)
        side = rnd.choice([-1, 1])
        # auf die Aussenseite der grossen Windung setzen
        p = Vector((side * tr * 0.75 + 0.08, cy - math.cos(a) * (rad + tr * 0.55), cz - math.sin(a) * (rad + tr * 0.55)))
        bm = displace(ico(rnd.uniform(0.08, 0.13), 1), 0.025, 7, i)
        extras.append((_at(bm, tuple(p), scale=(0.55, 1, 1)), hexcol(0x8b8f86) * rnd.uniform(0.8, 1.1), 'shell', False))
    for s, sx in (('L', 1), ('R', -1)):
        pts = [V(0.06 * sx, 0.78, 1.24), V(0.1 * sx, 1.0, 1.31), V(0.12 * sx, 1.15, 1.35)]
        extras.append((tube(pts, [0.035, 0.028, 0.024], 6), hexcol(0xc4b08c), 'stalk' + s))
        extras.append((_at(ico(0.05, 2), (0.12 * sx, 1.19, 1.37)), hexcol(0x1a1410), 'stalk' + s))

    def wave(t, amp):
        return {'footBack': (X, amp * S(t, 1)), 'footFront': (X, -amp * S(t, 1, 0.3)), 'neck': (X, amp * 0.8 * S(t, 1, 0.5)),
                'stalkL': (X, 0.2 * S(t, 2)), 'stalkR': (X, 0.2 * S(t, 2, 0.5)), 'shell': (Z, 0.03 * S(t, 1))}

    def idle(t):
        return {'stalkL': [(X, 0.25 * S(t, 1)), (Y, 0.2 * S(t, 0.5))], 'stalkR': [(X, 0.25 * S(t, 1, 0.3)), (Y, -0.2 * S(t, 0.5))], 'neck': (Y, 0.15 * S(t, 0.5)), 'shell': (X, 0.01 * S(t, 1))}

    def attack(t):
        k = math.sin(min(1.0, t * 1.4) * math.pi)
        return {'neck': (X, -0.4 * k), 'head': (X, 0.3 * k), 'shell': (X, 0.08 * k)}
    build_creature('panzerschnecke', joints, extras, skin, {'stehen': (60, idle), 'gehen': (40, lambda t: wave(t, 0.08)), 'rennen': (24, lambda t: wave(t, 0.14)), 'angriff': (20, attack)}, out)


def glutmaehne(out):
    J = Joint
    joints = [
        J('hips', None, (0, 1.15, -0.75), (0.36, 0.4)),
        J('chest', 'hips', (0, 1.25, 0.45), (0.42, 0.48)),
        J('neck', 'chest', (0, 1.45, 0.95), (0.3, 0.3)),
        J('head', 'neck', (0, 1.55, 1.3), (0.29, 0.27)),
        J('snout', 'head', (0, 1.42, 1.72), (0.16, 0.13)),
        J('tail', 'hips', (0, 1.28, -1.25), 0.1),
        J('tail2', 'tail', (0, 1.12, -1.85), 0.075),
        J('tail3', 'tail2', (0, 1.25, -2.4), 0.055),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('upFront' + s, 'chest', (0.3 * sx, 1.02, 0.58), 0.2),
            J('lowFront' + s, 'upFront' + s, (0.31 * sx, 0.5, 0.62), 0.12),
            J('footFront' + s, 'lowFront' + s, (0.31 * sx, 0.08, 0.72), 0.12),
            J('upBack' + s, 'hips', (0.3 * sx, 1.02, -0.78), 0.24),
            J('lowBack' + s, 'upBack' + s, (0.31 * sx, 0.55, -0.6), 0.13),
            J('footBack' + s, 'lowBack' + s, (0.31 * sx, 0.08, -0.9), 0.1),
        ]
    base = fur(0x6b3020, 0x9a5a3a, 0x2e130c, stripes=8, stripe_col=0x1c0b07, seed=8)

    def col(p, n):
        c = base(p, n)
        # Glutrisse: schmale glühende Linien an den Flanken
        crack = abs(noise.noise(p * Vector((3, 6, 2.5))))
        if crack < 0.04 and abs(n.x) > 0.4 and p.y > 0.8:
            c = mix(c, hexcol(0xff6a20, 1.2), 1 - crack / 0.04)
        if p.y < 0.13:
            c = hexcol(0x1a0c08)
        return c
    extras = [
        (_at(cone(0.11, 0.02, 0.32, 6), (0.2, 1.88, 1.18), (-0.2, 0, -0.35)), hexcol(0x2a120a), 'head'),
        (_at(cone(0.11, 0.02, 0.32, 6), (-0.2, 1.88, 1.18), (-0.2, 0, 0.35)), hexcol(0x2a120a), 'head'),
        (_at(ico(0.045, 2), (0, 1.43, 1.88)), hexcol(0x140806), 'snout'),
    ]
    for sx in (1, -1):
        extras.append((_at(cone(0.025, 0.0, 0.12, 4), (0.07 * sx, 1.3, 1.78), (math.pi, 0, 0)), hexcol(0xeae0cc), 'snout'))
        for k in range(3):  # Krallen
            extras.append((_at(cone(0.02, 0.0, 0.08, 4), (0.31 * sx + (k - 1) * 0.06, 0.05, 0.84), (math.pi / 2, 0, 0)), hexcol(0xd8cfbf), 'footFront' + ('L' if sx > 0 else 'R')))
    # Mähne aus Glutzungen: gebogene Röhren rund um Hals und Kopf, dazu die Schwanzflamme
    flames = []
    rnd = random.Random(9)
    for i in range(26):
        a = (i / 26) * math.pi * 2
        if math.sin(a) < -0.55:
            continue  # nicht unter dem Kinn
        base_p = Vector((math.cos(a) * 0.36, 1.55 + math.sin(a) * 0.34, 1.0 + rnd.uniform(-0.18, 0.12)))
        out_dir = Vector((math.cos(a), math.sin(a) * 0.9 + 0.35, -0.6)).normalized()
        L = rnd.uniform(0.45, 0.75)
        pts, rs = [], []
        for k in range(6):
            t = k / 5
            p = base_p + out_dir * L * t + Vector((0, 0.12 * t * t, -0.25 * t * t))
            pts.append(V(*p))
            rs.append(0.09 * (1 - t) + 0.005)
        flames.append((tube(pts, rs, 6), lambda p, n: mix(hexcol(0xffd060), hexcol(0xd8380c), min(1.0, (p - Vector((0, 1.55, 1.0))).length * 1.3)), 'neck' if base_p.z < 0.98 else 'head'))
    for k in range(5):
        a = k / 5 * math.pi * 2
        pts = [V(math.cos(a) * 0.05, 1.25, -2.4), V(math.cos(a) * 0.08, 1.45, -2.5), V(math.cos(a) * 0.03, 1.7, -2.55)]
        flames.append((tube(pts, [0.07, 0.05, 0.005], 5), lambda p, n: mix(hexcol(0xffd060), hexcol(0xd8380c), (p.y - 1.25) * 2.5), 'tail3'))
    eyes = [(_at(ico(0.045, 2), (0.15, 1.64, 1.55)), hexcol(0xffd15a), 'head'), (_at(ico(0.045, 2), (-0.15, 1.64, 1.55)), hexcol(0xffd15a), 'head')]
    glow = {'mane': (flames, 0xff6a20, 3.0), 'eyes': (eyes, 0xffd15a, 4.0)}
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(walk, 'head', 'neck', 'tail', jaw_attack='swipe')
    base_idle = anims['stehen'][1]
    anims['stehen'] = (48, lambda t: {**base_idle(t), 'tail2': (Y, 0.35 * S(t, 2, 0.2)), 'tail3': (X, -0.3 + 0.2 * S(t, 2, 0.4))})

    def breath(t):
        k = min(1.0, t * 3)
        return {'neck': (X, -0.15 * k), 'head': (X, -0.25 * k), 'chest': (X, -0.06 * k)}
    anims['feuer'] = (24, breath)
    build_creature('glutmaehne', joints, extras, col, anims, out, emissive_parts=glow)


# ---------------------------------------------------------------------------------------------------------------
# Spielfigur
# ---------------------------------------------------------------------------------------------------------------

def spieler(out):
    J = Joint
    joints = [
        J('hips', None, (0, 0.98, 0), (0.17, 0.12)),
        J('spine', 'hips', (0, 1.2, 0.0), (0.16, 0.12)),
        J('chest', 'spine', (0, 1.42, 0.0), (0.2, 0.13)),
        J('neck', 'chest', (0, 1.58, 0.01), 0.06),
        J('head', 'neck', (0, 1.66, 0.02), 0.06, skin=False),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('shoulder' + s, 'chest', (0.17 * sx, 1.5, 0.0), 0.07),
            J('upperArm' + s, 'shoulder' + s, (0.25 * sx, 1.47, 0.0), 0.06),
            J('lowerArm' + s, 'upperArm' + s, (0.33 * sx, 1.2, -0.02), 0.048),
            J('hand' + s, 'lowerArm' + s, (0.37 * sx, 0.96, 0.02), 0.04),
            J('fingers' + s, 'hand' + s, (0.38 * sx, 0.86, 0.04), 0.035),
            J('thigh' + s, 'hips', (0.1 * sx, 0.92, 0.0), 0.095),
            J('shin' + s, 'thigh' + s, (0.11 * sx, 0.5, 0.02), 0.07),
            J('foot' + s, 'shin' + s, (0.11 * sx, 0.09, -0.01), 0.06),
            J('toe' + s, 'foot' + s, (0.11 * sx, 0.05, 0.14), 0.05),
        ]

    def col(p, n):
        ax = abs(p.x)
        if p.y < 0.2:
            return hexcol(0x3b2a1e) * (0.9 + 0.1 * noise.noise(p * 20))  # Stiefel
        if ax > 0.3 and p.y < 1.02:
            return hexcol(0xd2a07a)  # Hände
        if p.y < 0.98:
            return hexcol(0x4a5240) * (0.9 + 0.12 * noise.noise(p * 14))  # Hose
        if 0.98 <= p.y < 1.05 and ax < 0.25:
            return hexcol(0x5a3a22)  # Gürtel
        if ax > 0.27 and p.y < 1.25:
            return hexcol(0xd2a07a)  # Unterarme
        if p.y > 1.55 and ax < 0.1:
            return hexcol(0xd2a07a)  # Hals
        return hexcol(0x8c6a48) * (0.9 + 0.12 * noise.noise(p * 10))  # Lederhemd
    skin_c = hexcol(0xd2a07a)
    extras = [
        (_at(uvsphere(0.12, 14, 10), (0, 1.73, 0.02), scale=(0.95, 1.1, 1.05)), lambda p, n: hexcol(0x4a3020) if (p.y > 1.76 and n.z < 0.6) or (n.z < -0.3 and p.y > 1.66) else skin_c, 'head'),
        (_at(ico(0.018, 2), (0.045, 1.75, 0.13)), hexcol(0x1a1410), 'head'),
        (_at(ico(0.018, 2), (-0.045, 1.75, 0.13)), hexcol(0x1a1410), 'head'),
        (_at(cone(0.02, 0.012, 0.05, 6), (0, 1.71, 0.14), (math.pi / 2, 0, 0)), skin_c * 0.95, 'head'),
        # Rucksack aus Fell und Riemen
        (_at(displace(cube(0.26, 0.16, 0.34), 0.01, 8), (0, 1.3, -0.17)), hexcol(0x6e5236), 'chest'),
        (_at(uvsphere(0.11, 10, 6), (0, 1.5, -0.17), scale=(1.4, 0.7, 0.7)), hexcol(0xb8a888), 'chest'),
        (_at(cube(0.03, 0.03, 0.5), (0.1, 1.4, 0.0), (0.1, 0, 0)), hexcol(0x3a2616), 'chest'),
        (_at(cube(0.03, 0.03, 0.5), (-0.1, 1.4, 0.0), (0.1, 0, 0)), hexcol(0x3a2616), 'chest'),
        # Kragen
        (tube([V(math.cos(a) * 0.14, 1.55, math.sin(a) * 0.1) for a in [i / 12 * 2 * math.pi for i in range(13)]], [0.03] * 13, 5, cap=False), hexcol(0x6a4a30), 'chest'),
    ]

    def legs(t, amp, p0=0.0):
        r = {}
        for s, p in (('L', 0.0), ('R', 0.5)):
            r['thigh' + s] = (X, -S(t, 1, p + p0) * amp)
            # Knochen 'foot' führt vom Knie zum Knöchel: dort beugt sich das Knie
            r['foot' + s] = (X, max(0.0, S(t, 1, p + p0 + 0.3)) * amp * 1.5)
            r['upperArm' + s] = (X, S(t, 1, p) * amp * 0.8)
            r['lowerArm' + s] = (X, -0.25 - 0.2 * max(0.0, S(t, 1, p)))
        return r

    def idle(t):
        return {'chest': (X, 0.02 * S(t, 1)), 'upperArmL': [(Z, 0.05 * S(t, 1)), (X, 0.04)], 'upperArmR': [(Z, -0.05 * S(t, 1)), (X, 0.04)],
                'lowerArmL': (X, -0.12), 'lowerArmR': (X, -0.12), 'head': (Y, 0.15 * S(t, 0.5)), '@lift': 0.005 * S(t, 1)}

    def walk(t):
        r = legs(t, 0.5)
        r['spine'] = (Y, 0.08 * S(t, 1))
        r['@lift'] = 0.025 * abs(S(t, 1))
        return r

    def run(t):
        r = legs(t, 0.95)
        r['spine'] = [(X, -0.15), (Y, 0.12 * S(t, 1))]
        for s in 'LR':
            r['lowerArm' + s] = (X, -1.2)
        r['@lift'] = 0.06 * abs(S(t, 1))
        return r

    def swing(t):
        # Ausholen über die Schulter, dann kräftig nach vorne unten
        k = min(1.0, t / 0.35)
        h = min(1.0, max(0.0, (t - 0.35) / 0.25))
        back = math.sin(k * math.pi / 2) * (1 - h)
        return {'upperArmR': [(X, -2.3 * back + 0.8 * h * (1 - max(0.0, (t - 0.75) / 0.25))), (Z, -0.2 * back)],
                'lowerArmR': (X, -0.6 * back - 0.2), 'spine': [(Y, 0.35 * back - 0.25 * h), (X, 0.12 * h)],
                'chest': (Y, 0.15 * back - 0.15 * h), 'thighL': (X, -0.2), 'footL': (X, 0.2)}

    def jump(t):
        k = math.sin(t * math.pi)
        return {'thighL': (X, -0.7 * k), 'footL': (X, 1.1 * k), 'thighR': (X, -0.3 * k), 'footR': (X, 0.6 * k),
                'upperArmL': (Z, 0.6 * k), 'upperArmR': (Z, -0.6 * k)}

    def swim(t):
        r = {}
        for s, p in (('L', 0.0), ('R', 0.5)):
            r['upperArm' + s] = (X, -1.4 - 0.8 * S(t, 1, p))
            r['thigh' + s] = (X, 0.3 * S(t, 2, p))
        r['spine'] = (X, 0.5)
        return r
    def ride(t):
        r = {'spine': (X, 0.12 + 0.03 * S(t, 2)), '@lift': 0.0}
        for s, sx in (('L', 1), ('R', -1)):
            r['thigh' + s] = [(X, -1.4), (Z, 0.3 * sx)]
            r['foot' + s] = (X, 1.45)
            r['upperArm' + s] = (X, -0.55)
            r['lowerArm' + s] = (X, -0.7)
        return r
    build_creature('spieler', joints, extras, col, {'stehen': (60, idle), 'gehen': (26, walk), 'rennen': (16, run), 'schlag': (14, swing), 'sprung': (20, jump), 'schwimmen': (30, swim), 'reiten': (40, ride)}, out, subdiv=2)


# ---------------------------------------------------------------------------------------------------------------
# Pflanzen und Gestein (ohne Skelett, als Instanzen im Spiel)
# ---------------------------------------------------------------------------------------------------------------

# ---------------------------------------------------------------------------------------------------------------
# Dinosaurier: nach Fossilbefunden proportioniert (Skelettmasse grob nach Lehrbuch), Farben und Details frei erfunden.
# Eigene Gestaltung, keine Vorlage aus einem Spiel.
# ---------------------------------------------------------------------------------------------------------------

def teeth_row(x0, y, z0, z1, n, h, side_bone='head', down=True, col=0xece4cc):
    out = []
    for i in range(n):
        t = i / max(1, n - 1)
        z = z0 + (z1 - z0) * t
        for sx in (1, -1):
            rot = (math.pi, 0, 0) if down else (0, 0, 0)
            out.append((_at(cone(h * 0.32, 0.0, h, 4), (x0 * sx * (1 - t * 0.35), y, z), rot), hexcol(col), side_bone))
    return out


def theropod(name, s, H, colorf, extras_fn, out, arm=1.0, neck_up=0.35, skull=(0.13, 0.12), snout_len=0.34,
             tail_len=2.0, stride=0.5, emissive_parts=None, leg=1.0):
    """Zweibeiner (Raubsaurier, Entenschnabelsaurier): Körper waagrecht, Schwanz als Gegengewicht.
    s = Massstab, H = Hüfthöhe (Meter), Länge ungefähr 2.2·s + Schwanz."""
    J = Joint
    joints = [
        J('hips', None, (0, H, 0), (0.22 * s, 0.27 * s)),
        J('chest', 'hips', (0, H + 0.02 * s, 0.5 * s), (0.25 * s, 0.3 * s)),
        J('neck', 'chest', (0, H + neck_up * s, 0.82 * s), (0.13 * s, 0.15 * s)),
        J('head', 'neck', (0, H + (neck_up + 0.18) * s, 1.0 * s), (skull[0] * s, skull[1] * s)),
        J('snout', 'head', (0, H + (neck_up + 0.12) * s, (1.0 + snout_len) * s), (skull[0] * 0.55 * s, skull[1] * 0.55 * s)),
        J('jaw', 'head', (0, H + (neck_up + 0.03) * s, (1.0 + snout_len * 0.9) * s), 0.02, skin=False),
        J('tail', 'hips', (0, H + 0.04 * s, -0.5 * s * tail_len / 2), (0.17 * s, 0.2 * s)),
        J('tail2', 'tail', (0, H + 0.02 * s, -1.05 * s * tail_len / 2), (0.1 * s, 0.12 * s)),
        J('tail3', 'tail2', (0, H - 0.02 * s, -1.6 * s * tail_len / 2), (0.055 * s, 0.065 * s)),
        J('tail4', 'tail3', (0, H - 0.06 * s, -2.15 * s * tail_len / 2), (0.018 * s, 0.02 * s)),
    ]
    for side, sx in (('L', 1), ('R', -1)):
        joints += [
            J('thigh' + side, 'hips', (0.17 * s * sx, H - 0.05 * s, 0.02 * s), 0.16 * s * leg),
            J('knee' + side, 'thigh' + side, (0.2 * s * sx, H * 0.56, 0.2 * s), 0.1 * s * leg),
            J('ankle' + side, 'knee' + side, (0.2 * s * sx, H * 0.19, -0.1 * s), 0.055 * s * leg),
            J('toe' + side, 'ankle' + side, (0.2 * s * sx, 0.035 * s, 0.14 * s), 0.04 * s * leg),
        ]
        if arm > 0:
            joints += [
                J('arm' + side, 'chest', (0.17 * s * sx, H - 0.08 * s, 0.68 * s), 0.055 * s * arm),
                J('hand' + side, 'arm' + side, (0.2 * s * sx, H - 0.08 * s - 0.28 * s * arm, 0.82 * s), 0.035 * s * arm),
            ]
    extras = extras_fn(joints)

    def legs(t, amp, run=False):
        r = {}
        for side, p in (('L', 0.0), ('R', 0.5)):
            sw = S(t, 1, p)
            r['knee' + side] = (X, -sw * amp)
            r['ankle' + side] = (X, max(0.0, S(t, 1, p + 0.25)) * amp * 1.3)
            r['toe' + side] = (X, -max(0.0, S(t, 1, p + 0.35)) * amp * 0.8)
        return r

    def idle(t):
        return {'neck': [(X, 0.04 * S(t, 1)), (Y, 0.2 * S(t, 0.5))], 'head': (X, 0.06 * S(t, 1, 0.3)),
                'tail': (Y, 0.08 * S(t, 0.5)), 'tail2': (Y, 0.12 * S(t, 0.5, 0.15)), 'tail3': (Y, 0.16 * S(t, 0.5, 0.3)),
                'jaw': (X, -0.05 * max(0.0, S(t, 1)) ** 4), '@lift': 0.012 * s * S(t, 2), 'chest': (X, 0.012 * S(t, 2))}

    def walk(t):
        r = legs(t, stride)
        r.update({'hips': (Z, 0.04 * S(t, 1)), 'neck': (X, 0.05 * S(t, 2)), 'head': (X, -0.04 * S(t, 2)),
                  'tail': (Y, 0.1 * S(t, 1)), 'tail2': (Y, 0.12 * S(t, 1, 0.12)), 'tail3': (Y, 0.15 * S(t, 1, 0.25)),
                  '@lift': 0.035 * s * abs(S(t, 1))})
        return r

    def run(t):
        r = legs(t, stride * 1.6, True)
        r.update({'chest': (X, 0.12), 'neck': (X, -0.15 + 0.06 * S(t, 2)), 'tail': (X, -0.08), 'tail2': (Y, 0.08 * S(t, 1)),
                  'tail3': (Y, 0.12 * S(t, 1, 0.2)), 'jaw': (X, -0.15), '@lift': 0.08 * s * max(0.0, S(t, 2, 0.1))})
        for side in ('L', 'R'):
            if arm > 0:
                r['arm' + side] = (X, -0.4)
        return r

    def attack(t):
        k = math.sin(min(1.0, t * 1.5) * math.pi)
        r = {'neck': (X, 0.35 * k), 'head': (X, 0.25 * k), 'chest': (X, 0.18 * k), 'jaw': (X, -0.55 * k),
             'tail': (X, -0.15 * k), '@lift': 0.04 * s * k}
        if arm > 0:
            for side in ('L', 'R'):
                r['arm' + side] = (X, -0.8 * k)
        return r

    def roar(t):
        k = math.sin(min(1.0, t * 1.2) * math.pi)
        return {'neck': (X, -0.35 * k), 'head': [(X, -0.25 * k), (Y, 0.15 * S(t, 3) * k)], 'jaw': (X, -0.7 * k), 'chest': (X, -0.08 * k),
                'tail': (X, 0.12 * k)}
    anims = {'stehen': (60, idle), 'gehen': (28, walk), 'rennen': (16, run), 'angriff': (20, attack), 'bruellen': (48, roar)}
    build_creature(name, joints, extras, colorf, anims, out, emissive_parts=emissive_parts)


def raptor(out):
    """Dromaeosaurier: schlank, Federn an Armen, Kopf und Schwanz, Sichelkralle an der zweiten Zehe."""
    s, H = 1.0, 0.95
    base = fur(0xa8673a, 0xe8d2aa, 0x5b351e, stripes=9, stripe_col=0x3a2414, seed=11)

    def col(p, n):
        if p.y < 0.1:
            return hexcol(0x3a2c22)
        return base(p, n)

    def ex(joints):
        e = []
        # Kopf: Augen, Zähne, Unterkiefer
        e += [(_at(ico(0.03, 2), (0.085, H + 0.6, 1.08)), hexcol(0xd8b030), 'head'), (_at(ico(0.03, 2), (-0.085, H + 0.6, 1.08)), hexcol(0xd8b030), 'head')]
        e += [(_at(ico(0.016, 1), (0.105, H + 0.6, 1.095)), hexcol(0x0a0a0a), 'head'), (_at(ico(0.016, 1), (-0.105, H + 0.6, 1.095)), hexcol(0x0a0a0a), 'head')]
        e.append((_at(displace(uvsphere(0.06, 8, 6), 0.005, 9), (0, H + 0.43, 1.18), scale=(1.1, 0.55, 2.6)), lambda p, n: mix(hexcol(0xd8bc94), hexcol(0x8a5a34), n.y + 0.4), 'jaw'))
        e += teeth_row(0.055, H + 0.45, 1.1, 1.33, 7, 0.035)
        # Federn: Kopfkamm, Armschwingen, Schwanzfächer
        for i in range(6):
            e.append((tube([V(0, H + 0.66 - i * 0.04, 0.98 - i * 0.07), V(0, H + 0.78 - i * 0.05, 0.92 - i * 0.09), V(0, H + 0.8 - i * 0.05, 0.84 - i * 0.1)], [0.02, 0.014, 0.002], 4),
                      lambda p, n: mix(hexcol(0x2a6a5a), hexcol(0xc8402a), (p.y - H - 0.6) * 4), 'head' if i < 3 else 'neck'))
        for side, sx in (('L', 1), ('R', -1)):
            for i in range(6):
                z = 0.7 + i * 0.03
                e.append((tube([V(0.19 * sx, H - 0.1 - i * 0.04, z), V(0.24 * sx, H - 0.3 - i * 0.05, z - 0.18)], [0.03, 0.003], 4),
                          lambda p, n: mix(hexcol(0x4a2c18), hexcol(0x2a6a5a), max(0.0, min(1.0, (H - p.y) * 3))), 'hand' + side))
            # Sichelkralle und Handkrallen
            e.append((_at(cone(0.025, 0.0, 0.11, 5), (0.22 * sx, 0.1, 0.06), (0.9, 0, 0)), hexcol(0x1a1410), 'toe' + side))
            for k in range(3):
                e.append((_at(cone(0.012, 0.0, 0.05, 4), ((0.2 + k * 0.015) * sx, H - 0.38, 0.86), (2.3, 0, 0)), hexcol(0x1a1410), 'hand' + side))
        for i in range(9):
            a = (i - 4) * 0.22
            z0 = -1.4 - abs(i - 4) * 0.02
            e.append((tube([V(0, H - 0.02, -0.9 - i % 3 * 0.15), V(math.sin(a) * 0.22, H + 0.0, z0), V(math.sin(a) * 0.3, H - 0.01, z0 - 0.35)], [0.03, 0.03, 0.004], 4),
                      lambda p, n: mix(hexcol(0x5b351e), hexcol(0x2a6a5a), min(1.0, (-p.z - 1.0) * 1.5)), 'tail3' if i % 2 else 'tail2'))
        return e
    theropod('raptor', s, H, col, ex, out, arm=1.0, neck_up=0.4, skull=(0.1, 0.1), snout_len=0.32, tail_len=2.0, stride=0.55)


def trex(out):
    """Grosser Raubsaurier: massiger Schädel, winzige zweifingrige Arme, schwerer Schwanz."""
    s, H = 3.2, 2.7
    base = fur(0x5e5a3a, 0xc2b48a, 0x34321f, spots=3, seed=21)

    def col(p, n):
        if p.y < 0.25:
            return hexcol(0x2f2a22)
        c = base(p, n)
        # dunkle Querbänder über Rücken und Schwanz
        if n.y > 0.1 and math.sin(p.z * 2.2 + noise.noise(p) * 1.5) > 0.7:
            c = c * 0.7
        return c

    def ex(joints):
        e = []
        hy, hz = H + 0.53 * s, 1.0 * s
        e += [(_at(ico(0.07, 2), (0.3, hy + 0.12, hz + 0.18)), hexcol(0xe0a030), 'head'), (_at(ico(0.07, 2), (-0.3, hy + 0.12, hz + 0.18)), hexcol(0xe0a030), 'head')]
        e += [(_at(ico(0.04, 1), (0.355, hy + 0.12, hz + 0.2)), hexcol(0x0a0a0a), 'head'), (_at(ico(0.04, 1), (-0.355, hy + 0.12, hz + 0.2)), hexcol(0x0a0a0a), 'head')]
        # Brauenwülste
        e += [(_at(displace(uvsphere(0.11, 8, 6), 0.02, 6), (0.28 * sx, hy + 0.25, hz + 0.18), scale=(0.8, 0.45, 1.6)), hexcol(0x45422a), 'head') for sx in (1, -1)]
        # massiger Unterkiefer
        e.append((_at(displace(uvsphere(0.2, 10, 8), 0.02, 5), (0, hy - 0.42, hz + 0.6), scale=(1.15, 0.55, 2.5)), lambda p, n: mix(hexcol(0xd2c49a), hexcol(0x4e4a30), n.y + 0.3), 'jaw'))
        e += teeth_row(0.22, hy - 0.3, hz + 0.25, hz + 1.05, 9, 0.12)
        for side, sx in (('L', 1), ('R', -1)):
            for k in range(2):
                e.append((_at(cone(0.02, 0.0, 0.08, 4), ((0.62 + k * 0.04) * sx, H - 0.26 * s - 0.02, 0.82 * s + 0.05), (2.4, 0, 0)), hexcol(0x1a1410), 'hand' + side))
            for k in range(3):
                e.append((_at(cone(0.06, 0.0, 0.22, 5), ((0.64 + (k - 1) * 0.12) * sx, 0.09, 0.14 * s + 0.2), (math.pi / 2, 0, 0)), hexcol(0x1a1410), 'toe' + side))
        # Rückenschuppen-Höcker
        rnd = random.Random(4)
        for i in range(18):
            z = rnd.uniform(-2.5, 2.0)
            y = H + 0.75 - abs(z + 0.2) * 0.12 + (0.35 if z > 1.2 else 0)
            e.append((_at(displace(ico(rnd.uniform(0.07, 0.12), 1), 0.02, 8, i), (rnd.uniform(-0.15, 0.15), y, z)), hexcol(0x2e2c1c), 'chest' if z > 0.6 else ('hips' if z > -1.2 else 'tail')))
        return e
    theropod('trex', s, H, col, ex, out, arm=0.55, neck_up=0.3, skull=(0.15, 0.17), snout_len=0.32, tail_len=2.3, stride=0.42, leg=1.35)


def parasaurolophus(out):
    """Entenschnabelsaurier mit langem, nach hinten gebogenem Röhrenkamm; geht meist auf zwei Beinen."""
    s, H = 2.0, 2.0
    base = fur(0x5f7a3a, 0xe2d6a0, 0x34472a, stripes=5, stripe_col=0xd8b040, seed=31)

    def col(p, n):
        if p.y < 0.15:
            return hexcol(0x3a3226)
        return base(p, n)

    def ex(joints):
        e = []
        hy, hz = H + 0.58 * s, 1.0 * s
        crest = [V(0, hy + 0.1, hz + 0.05), V(0, hy + 0.45, hz - 0.3), V(0, hy + 0.62, hz - 0.85), V(0, hy + 0.6, hz - 1.3)]
        e.append((tube(crest, [0.12, 0.11, 0.09, 0.05], 8), lambda p, n: mix(hexcol(0xc8402a), hexcol(0xf0c060), max(0.0, min(1.0, (hz - p.z) * 0.9))), 'head'))
        e += [(_at(ico(0.05, 2), (0.2 * sx, hy + 0.06, hz + 0.18)), hexcol(0x101010), 'head') for sx in (1, -1)]
        # Entenschnabel
        e.append((_at(displace(uvsphere(0.14, 10, 6), 0.01, 7), (0, hy - 0.06, hz + 0.52), scale=(1.25, 0.45, 1.5)), hexcol(0xb8a070), 'snout'))
        e.append((_at(displace(uvsphere(0.12, 10, 6), 0.01, 7), (0, hy - 0.2, hz + 0.45), scale=(1.15, 0.4, 1.6)), hexcol(0xa89060), 'jaw'))
        for side, sx in (('L', 1), ('R', -1)):
            e.append((_at(cone(0.06, 0.03, 0.12, 5), (0.4 * sx, 0.04, 0.14 * s + 0.08)), hexcol(0x2a241c), 'toe' + side))
        return e
    theropod('parasaurolophus', s, H, col, ex, out, arm=1.3, neck_up=0.45, skull=(0.12, 0.13), snout_len=0.3, tail_len=2.0, stride=0.4)


def quad_dino(name, joints, extras, colorf, out, head='head', neck='neck', tail='tail', stride=0.38, extra_anims=None):
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(lambda t, amp=0.42, run=False: walk(t, stride * (1.6 if run else 1.0), run), head, neck, tail)
    if extra_anims:
        anims.update(extra_anims)
    build_creature(name, joints, extras, colorf, anims, out)


def quad_legs_joints(fx, fz, bx, bz, fy, by, rf, rb, s=1.0, elbow_back=0.0):
    J = Joint
    j = []
    for side, sx in (('L', 1), ('R', -1)):
        j += [
            J('upFront' + side, 'chest', (fx * sx, fy, fz), rf),
            J('lowFront' + side, 'upFront' + side, (fx * 1.05 * sx, fy * 0.5, fz + elbow_back), rf * 0.7),
            J('footFront' + side, 'lowFront' + side, (fx * 1.05 * sx, 0.06 * s, fz + 0.05 * s), rf * 0.75),
            J('upBack' + side, 'hips', (bx * sx, by, bz), rb),
            J('lowBack' + side, 'upBack' + side, (bx * 1.05 * sx, by * 0.5, bz - 0.12 * s), rb * 0.7),
            J('footBack' + side, 'lowBack' + side, (bx * 1.05 * sx, 0.06 * s, bz - 0.02 * s), rb * 0.75),
        ]
    return j


def triceratops(out):
    """Hornsaurier: breiter Rumpf, Nackenschild, zwei lange Brauenhörner und ein Nasenhorn, Hornschnabel."""
    J = Joint
    joints = [
        J('hips', None, (0, 2.0, -0.9), (0.8, 0.85)),
        J('chest', 'hips', (0, 1.85, 0.8), (0.78, 0.8)),
        J('neck', 'chest', (0, 1.6, 1.65), (0.5, 0.5)),
        J('head', 'neck', (0, 1.45, 2.15), (0.42, 0.45)),
        J('snout', 'head', (0, 1.05, 2.85), (0.2, 0.24)),
        J('tail', 'hips', (0, 1.6, -2.1), (0.4, 0.42)),
        J('tail2', 'tail', (0, 1.25, -3.2), 0.2),
        J('tail3', 'tail2', (0, 0.9, -4.1), 0.06),
    ] + quad_legs_joints(0.62, 1.0, 0.68, -1.0, 1.4, 1.6, 0.3, 0.42, 1.6)
    base = fur(0x8a6a42, 0xd8c49a, 0x4a3a26, spots=2.5, seed=41)

    def col(p, n):
        if p.y < 0.18:
            return hexcol(0x2a2420)
        return base(p, n)
    e = []
    # Nackenschild: flache, gebogene Scheibe mit Randzacken und Muster
    frill = cone(1.05, 0.35, 0.18, 24)
    for v in frill.verts:
        ang = math.atan2(v.co.y, v.co.x)
        if (v.co.x ** 2 + v.co.y ** 2) > 0.8:
            v.co.z += 0.08 * (1 if int((ang + 4) * 3) % 2 else -1)
    def frillcol(p, n):
        r = (Vector((p.x, p.y - 2.25, 0))).length
        c = mix(hexcol(0xd8a040), hexcol(0x8a3a20), 0.5 + 0.5 * math.sin(r * 9))
        return mix(c, hexcol(0x2a1a10), max(0.0, r - 0.9) * 4)
    e.append((_at(frill, (0, 2.25, 1.75), (1.15, 0, 0), (1.0, 1.0, 1.0)), frillcol, 'head'))
    hornc = lambda p, n: mix(hexcol(0xe8dcbc), hexcol(0x5a4a34), max(0.0, min(1.0, 1.2 - (p.z - 2.2) * 0.8)))
    for sx in (1, -1):
        e.append((_at(cone(0.13, 0.01, 1.1, 8), (0.3 * sx, 2.15, 2.6), (0.95, 0, -0.15 * sx)), hornc, 'head'))
        e.append((_at(ico(0.07, 2), (0.36 * sx, 1.62, 2.42)), hexcol(0x141010), 'head'))
    e.append((_at(cone(0.12, 0.01, 0.45, 8), (0, 1.38, 2.9), (0.5, 0, 0)), hornc, 'snout'))
    e.append((_at(cone(0.16, 0.02, 0.35, 8), (0, 0.85, 3.05), (2.2, 0, 0)), hexcol(0x2a2420), 'snout'))
    quad_dino('triceratops', joints, e, col, out, stride=0.32)


def stegosaurus(out):
    """Plattensaurier: kleiner Kopf tief, hoher Rücken mit zwei Reihen versetzter Platten, Stachelschwanz."""
    J = Joint
    joints = [
        J('hips', None, (0, 2.2, -0.4), (0.7, 0.85)),
        J('chest', 'hips', (0, 1.75, 0.9), (0.6, 0.7)),
        J('neck', 'chest', (0, 1.25, 1.8), (0.28, 0.3)),
        J('head', 'neck', (0, 0.95, 2.35), (0.17, 0.17)),
        J('snout', 'head', (0, 0.82, 2.7), (0.09, 0.09)),
        J('tail', 'hips', (0, 2.1, -1.7), (0.4, 0.42)),
        J('tail2', 'tail', (0, 1.7, -2.8), 0.2),
        J('tail3', 'tail2', (0, 1.35, -3.8), 0.08),
    ] + quad_legs_joints(0.45, 1.0, 0.55, -0.55, 1.0, 1.75, 0.2, 0.34, 1.4)
    base = fur(0x6a7452, 0xcfc8a0, 0x3c4430, spots=2.0, seed=51)

    def col(p, n):
        if p.y < 0.15:
            return hexcol(0x2a2420)
        return base(p, n)
    e = []
    # Plattenreihen entlang einer Rückenkurve (Höhe aus der Gelenklinie geschätzt)
    def back_y(z):
        if z > 0.9:
            return 1.75 + 0.6 - (z - 0.9) * 0.55
        if z > -0.4:
            return 2.2 + 0.75 - (z + 0.4) * 0.25
        return 2.2 + 0.75 - (-0.4 - z) * 0.35
    for i in range(15):
        z = 1.8 - i * 0.36
        side = 1 if i % 2 else -1
        size = 0.25 + 0.55 * math.sin(min(1.0, (i + 1) / 13) * math.pi) ** 1.5
        plate = cone(size * 0.7, 0.0, size * 1.3, 6)
        for v in plate.verts:
            v.co.y *= 0.12
        bone = 'chest' if z > 0.3 else ('hips' if z > -1.4 else ('tail' if z > -2.5 else 'tail2'))
        e.append((_at(displace(plate, 0.01, 5, i), (0.1 * side, back_y(z) - 0.05 + size * 0.45, z), (0, 0, 0.12 * side)),
                  lambda p, n: mix(hexcol(0xd88a40), hexcol(0x9a2a1e), min(1.0, max(0.0, (p.y - 2.3) * 1.3))), bone))
    for k, (sx, z) in enumerate([(1, -3.5), (-1, -3.5), (1, -3.9), (-1, -3.9)]):
        e.append((_at(cone(0.06, 0.0, 0.8, 6), (0.12 * sx, 1.35, z), (0.4, 0, -1.1 * sx)), hexcol(0xe2d6b4), 'tail3'))
    e += [(_at(ico(0.04, 2), (0.13 * sx, 1.02, 2.45)), hexcol(0x101010), 'head') for sx in (1, -1)]
    quad_dino('stegosaurus', joints, e, col, out, stride=0.3)


def brachiosaurus(out):
    """Langhals-Riese: Vorderbeine länger als Hinterbeine, Hals steil nach oben, kleiner Kopf mit Nasenbogen."""
    J = Joint
    joints = [
        J('hips', None, (0, 4.2, -1.8), (1.35, 1.45)),
        J('chest', 'hips', (0, 5.0, 1.0), (1.45, 1.5)),
        J('neck', 'chest', (0, 7.0, 2.6), (0.55, 0.62)),
        J('neck2', 'neck', (0, 9.4, 3.5), (0.38, 0.42)),
        J('head', 'neck2', (0, 11.2, 4.1), (0.32, 0.34)),
        J('snout', 'head', (0, 11.0, 4.85), (0.2, 0.2)),
        J('tail', 'hips', (0, 4.0, -3.8), (0.7, 0.75)),
        J('tail2', 'tail', (0, 3.0, -6.0), 0.35),
        J('tail3', 'tail2', (0, 1.8, -8.2), 0.1),
    ] + quad_legs_joints(1.0, 1.4, 1.05, -2.1, 3.6, 3.0, 0.55, 0.65, 2.0)
    base = fur(0x6f7f88, 0xd6d2c0, 0x3e4a52, stripes=1.4, stripe_col=0x4a3a5a, seed=61)

    def col(p, n):
        if p.y < 0.25:
            return hexcol(0x2a2626)
        return base(p, n)
    e = [(_at(displace(uvsphere(0.3, 10, 8), 0.03, 4), (0, 11.38, 4.3), scale=(0.85, 0.8, 1.1)), hexcol(0x5a6a72), 'head')]
    e += [(_at(ico(0.08, 2), (0.3 * sx, 11.3, 4.25)), hexcol(0x101010), 'head') for sx in (1, -1)]
    extra = {}

    def graze(t):
        k = math.sin(t * math.pi)
        return {'neck': (X, 0.55 * k), 'neck2': (X, 0.45 * k), 'head': (X, 0.2 * k + 0.08 * S(t, 4) * k), 'tail': (Y, 0.15 * S(t, 1))}
    extra['fressen'] = (90, graze)
    quad_dino('brachiosaurus', joints, e, col, out, neck='neck2', stride=0.22, extra_anims=extra)


# ---------------------------------------------------------------------------------------------------------------
# Wesen nach Sagen der Azteken und Inka: frei nacherzählt, eigene Gestalten und Farben (keine Vorlage aus Spielen).
# ---------------------------------------------------------------------------------------------------------------

def feather(root, direction, length, width, n_seg=4):
    """Eine Feder als flaches, gebogenes Band (Röhre mit flach gedrücktem Querschnitt)"""
    pts, rs = [], []
    for i in range(n_seg + 1):
        t = i / n_seg
        p = Vector(root) + Vector(direction).normalized() * length * t + Vector((0, -0.08 * length * t * t, 0))
        pts.append(V(*p))
        rs.append(width * (0.35 + 0.65 * math.sin(min(1.0, t * 1.15) * math.pi * 0.9 + 0.15)) * (1 - t * 0.6) + 0.004)
    bm = tube(pts, rs, 6)
    # Flach und breit wie eine Feder: Abstand zur Mittellinie senkrecht (Blender z) stauchen, waagrecht dehnen
    for v in bm.verts:
        best, bp = 1e9, None
        for a, b in zip(pts[:-1], pts[1:]):
            d, t = seg_dist(v.co, a, b)
            if d < best:
                best, bp = d, a + (b - a) * t
        off = v.co - bp
        v.co = bp + Vector((off.x * 2.6, off.y * 2.6, off.z * 0.3))
    return bm


def wing_extras(side, shoulder, mid, tip, cols, n=9, plen=1.0, bones=('wing', 'wingTip')):
    """Flügel aus Armknochen und Schwungfedern; innere Federn am Oberarm, äussere an der Spitze"""
    sx = 1 if side == 'L' else -1
    e = []
    sh, md, tp = Vector(shoulder), Vector(mid), Vector(tip)
    e.append((tube([V(*sh), V(*md)], [0.09 * plen, 0.06 * plen], 6), cols[0], bones[0] + side))
    e.append((tube([V(*md), V(*tp)], [0.06 * plen, 0.02 * plen], 6), cols[0], bones[1] + side))
    for i in range(n):
        t = i / (n - 1)
        root = sh.lerp(md, t * 2) if t < 0.5 else md.lerp(tp, (t - 0.5) * 2)
        back = Vector((sx * (0.15 + 0.5 * t * t), -0.05, -1.0)).normalized()
        L = plen * (0.7 + 0.6 * t)
        col = (lambda c0, c1: (lambda p, n: mix(c0, c1, min(1.0, abs(p.x) / max(0.5, abs(tp.x))))))(cols[1], cols[2])
        e.append((feather(tuple(root), tuple(back), L, 0.09 * plen), col, (bones[0] if t < 0.5 else bones[1]) + side))
    return e


def federschlange(out):
    """Gefiederte Schlange (nach der aztekischen Sage): langer Leib mit Smaragdfedern, Federkrone, zwei Schwingen."""
    J = Joint
    y0 = 0.5
    joints = [
        J('hips', None, (0, y0, 0), (0.28, 0.26)),
        J('chest', 'hips', (0, y0 + 0.05, 0.75), (0.29, 0.27)),
        J('neck', 'chest', (0, y0 + 0.2, 1.4), (0.21, 0.2)),
        J('head', 'neck', (0, y0 + 0.3, 1.85), (0.22, 0.19)),
        J('snout', 'head', (0, y0 + 0.24, 2.2), (0.11, 0.09)),
        J('jaw', 'head', (0, y0 + 0.14, 2.15), 0.02, skin=False),
        J('tail', 'hips', (0, y0 - 0.02, -0.85), (0.25, 0.24)),
        J('tail2', 'tail', (0, y0 - 0.04, -1.7), (0.2, 0.19)),
        J('tail3', 'tail2', (0, y0 - 0.06, -2.5), (0.14, 0.13)),
        J('tail4', 'tail3', (0, y0 - 0.08, -3.2), (0.08, 0.08)),
        J('tail5', 'tail4', (0, y0 - 0.1, -3.8), 0.03),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('shoulder' + s, 'chest', (0.28 * sx, y0 + 0.15, 0.8), 0.05, skin=False),
            J('wing' + s, 'shoulder' + s, (1.3 * sx, y0 + 0.3, 0.75), 0.05, skin=False),
            J('wingTip' + s, 'wing' + s, (2.6 * sx, y0 + 0.25, 0.45), 0.05, skin=False),
        ]

    def col(p, n):
        # Rücken smaragdgrün geschuppt, Bauch golden, dazwischen ein Band aus Türkis
        scale = 0.5 + 0.5 * math.sin(p.z * 26) * math.sin(math.atan2(n.y, n.x) * 10)
        back = mix(hexcol(0x0f6a4a), hexcol(0x23a27a), scale * 0.6 + 0.2 * noise.noise(p * 4))
        belly = mix(hexcol(0xd8a83a), hexcol(0xf0d070), scale)
        c = mix(back, belly, max(0.0, min(1.0, -n.y * 1.6 + 0.2)))
        if 0.05 < n.y < 0.25:
            c = mix(c, hexcol(0x30c8c8), 0.6)
        return c
    e = []
    hy, hz = y0 + 0.3, 1.85
    # Federkrone und Schnabelkante in Gold
    for i in range(9):
        a = (i - 4) * 0.2
        e.append((feather((math.sin(a) * 0.1, hy + 0.15, hz - 0.05), (math.sin(a) * 0.6, 1.0, -0.9), 0.75, 0.07),
                  lambda p, n: mix(hexcol(0x1fa070), hexcol(0xd8302a), max(0.0, min(1.0, (p.y - hy - 0.2) * 1.5))), 'head'))
    e.append((_at(cone(0.12, 0.0, 0.3, 8), (0, hy - 0.05, hz + 0.5), (math.pi / 2, 0, 0), (1.0, 0.55, 1.0)), hexcol(0xe0b040), 'snout'))
    e += teeth_row(0.07, hy - 0.12, hz + 0.15, hz + 0.4, 5, 0.06, 'head')
    e += [(_at(ico(0.045, 2), (0.15 * sx, hy + 0.06, hz + 0.12)), hexcol(0x101010), 'head') for sx in (1, -1)]
    # Federkamm den Rücken entlang und Schwanzfächer aus langen Prachtfedern
    for i in range(14):
        z = 1.2 - i * 0.33
        bone = 'chest' if z > 0.35 else ('hips' if z > -0.4 else ('tail' if z > -1.25 else ('tail2' if z > -2.1 else 'tail3')))
        e.append((feather((0, y0 + 0.22 - i * 0.008, z), (0, 0.8, -1.0), 0.35 - i * 0.012, 0.05), hexcol(0x30c8c8) if i % 2 else hexcol(0x1fa070), bone))
    for k in range(5):
        a = (k - 2) * 0.25
        e.append((feather((0, y0 - 0.1, -3.7), (math.sin(a), 0.15, -1.0), 1.4, 0.08),
                  lambda p, n: mix(hexcol(0x1fa070), hexcol(0x30c8c8), max(0.0, min(1.0, (-p.z - 3.7) * 0.8))), 'tail5'))
    for s in ('L', 'R'):
        sx = 1 if s == 'L' else -1
        e += wing_extras(s, (0.28 * sx, y0 + 0.15, 0.8), (1.3 * sx, y0 + 0.3, 0.75), (2.6 * sx, y0 + 0.25, 0.45),
                         (hexcol(0x0f6a4a), hexcol(0x23a27a), hexcol(0x30c8c8)), n=9, plen=0.9)
    glow = {'eyes': ([(_at(ico(0.05, 2), (0.15 * sx, hy + 0.07, hz + 0.13)), hexcol(0x7ff0d0), 'head') for sx in (1, -1)], 0x7ff0d0, 3.0)}

    def undulate(t, amp, k=1.0):
        r = {}
        chain = ['neck', 'chest', 'hips', 'tail', 'tail2', 'tail3', 'tail4', 'tail5']
        for i, b in enumerate(chain):
            r[b] = (Y, amp * S(t, k, -i * 0.12))
        return r

    def flap(t, amp, k=1.0):
        r = {}
        for s, sx in (('L', 1), ('R', -1)):
            r['wing' + s] = (Z, sx * (0.15 + amp * S(t, k)))
            r['wingTip' + s] = (Z, sx * amp * 0.7 * S(t, k, -0.12))
        return r

    def idle(t):
        r = undulate(t, 0.08)
        r.update(flap(t, 0.35))
        r['head'] = (X, 0.05 * S(t, 1))
        r['@lift'] = 0.08 * S(t, 1, 0.25)
        return r

    def fly(t):
        r = undulate(t, 0.12)
        r.update(flap(t, 0.6))
        r['@lift'] = 0.12 * S(t, 1, 0.25)
        return r

    def fast(t):
        r = undulate(t, 0.16, 2)
        r.update(flap(t, 0.75, 2))
        r['neck'] = (X, 0.15)
        r['@lift'] = 0.1 * S(t, 2, 0.25)
        return r

    def strike(t):
        k = math.sin(min(1.0, t * 1.6) * math.pi)
        r = flap(t, 0.4)
        r.update({'neck': (X, 0.45 * k), 'head': (X, 0.2 * k), 'jaw': (X, -0.6 * k), 'chest': (X, 0.15 * k)})
        return r
    build_creature('federschlange', joints, e, col, {'stehen': (48, idle), 'gehen': (32, fly), 'rennen': (20, fast), 'angriff': (20, strike)}, out, emissive_parts=glow)


def kondor(out):
    """Riesenkondor der Anden (nach der Inka-Sage vom Kondor als Bote): schwarz, weisse Halskrause,
    Sonnenscheiben in Gold auf den Schwingen."""
    J = Joint
    joints = [
        J('hips', None, (0, 1.05, -0.35), (0.34, 0.36)),
        J('chest', 'hips', (0, 1.2, 0.25), (0.4, 0.42)),
        J('neck', 'chest', (0, 1.6, 0.55), 0.13),
        J('head', 'neck', (0, 1.82, 0.72), (0.15, 0.14)),
        J('snout', 'head', (0, 1.76, 0.95), 0.06),
        J('tail', 'hips', (0, 1.0, -0.85), 0.1, skin=False),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('thigh' + s, 'hips', (0.18 * sx, 0.82, -0.1), 0.13),
            J('shin' + s, 'thigh' + s, (0.2 * sx, 0.42, -0.05), 0.06),
            J('foot' + s, 'shin' + s, (0.2 * sx, 0.06, 0.08), 0.05),
            J('shoulder' + s, 'chest', (0.34 * sx, 1.42, 0.35), 0.05, skin=False),
            J('wing' + s, 'shoulder' + s, (1.6 * sx, 1.52, 0.2), 0.05, skin=False),
            J('wingTip' + s, 'wing' + s, (3.1 * sx, 1.45, -0.15), 0.05, skin=False),
        ]

    def col(p, n):
        if p.y > 1.62:
            return mix(hexcol(0xb04a3a), hexcol(0x6a2a22), 0.5 + 0.5 * noise.noise(p * 8))  # kahler Kopf
        if p.y < 0.5:
            return hexcol(0x5a5a5a)
        return hexcol(0x16161a) * (0.9 + 0.15 * noise.noise(p * 9))
    e = []
    # Halskrause
    for i in range(18):
        a = i / 18 * math.pi * 2
        e.append((feather((math.cos(a) * 0.12, 1.56, 0.5 + math.sin(a) * 0.1), (math.cos(a), -0.3, math.sin(a) - 0.4), 0.22, 0.06), hexcol(0xf2efe6), 'neck'))
    e.append((_at(cone(0.06, 0.005, 0.2, 6), (0, 1.74, 1.0), (math.pi / 2 + 0.5, 0, 0)), hexcol(0xe8dcb0), 'snout'))
    e.append((_at(cone(0.05, 0.0, 0.12, 5), (0, 1.9, 0.82), (0.3, 0, 0)), hexcol(0x8a2a22), 'head'))  # Kamm
    e += [(_at(ico(0.03, 2), (0.11 * sx, 1.86, 0.82)), hexcol(0x101010), 'head') for sx in (1, -1)]
    for k in range(7):
        a = (k - 3) * 0.16
        e.append((feather((0, 1.0, -0.75), (math.sin(a), -0.1, -1.0), 0.75, 0.09), hexcol(0x1c1c20), 'tail'))
    for s in ('L', 'R'):
        sx = 1 if s == 'L' else -1
        e += wing_extras(s, (0.34 * sx, 1.42, 0.35), (1.6 * sx, 1.52, 0.2), (3.1 * sx, 1.45, -0.15),
                         (hexcol(0x1a1a1e), hexcol(0x202024), hexcol(0x2a2a30)), n=11, plen=1.15)
        # Sonnenscheibe auf dem Flügel (aufgemalt, eigenes Muster)
        e.append((_at(cylinder_disc(0.32, 0.03, 16), (1.5 * sx, 1.56, -0.2)), lambda p, n: mix(hexcol(0xf0c040), hexcol(0xc07a18), min(1.0, Vector((p.x - 1.5 * (1 if p.x > 0 else -1), 0, p.z + 0.2)).length * 3)), 'wing' + s))
        for k in range(3):
            e.append((_at(cone(0.025, 0.0, 0.11, 4), ((0.2 + (k - 1) * 0.05) * sx, 0.04, 0.22), (math.pi / 2, 0, 0)), hexcol(0x2a2622), 'foot' + s))

    def flap(t, amp, k=1.0, fold=0.0):
        r = {}
        for s, sx in (('L', 1), ('R', -1)):
            r['wing' + s] = [(Z, sx * (0.1 + amp * S(t, k) - fold * 0.9)), (Y, -sx * fold * 1.1)]
            r['wingTip' + s] = [(Z, sx * (amp * 0.6 * S(t, k, -0.15) - fold * 1.2)), (Y, -sx * fold * 1.6)]
        return r

    def rest_wings(t):
        # Kondore sonnen sich gern mit halb offenen Schwingen
        r = {}
        for s, sx in (('L', 1), ('R', -1)):
            r['wing' + s] = [(Z, -sx * (0.35 + 0.03 * S(t, 1))), (Y, -sx * 0.5)]
            r['wingTip' + s] = [(Z, -sx * 0.5), (Y, -sx * 0.6)]
        return r

    def idle(t):
        r = rest_wings(t)
        r.update({'neck': [(Y, 0.4 * S(t, 0.5)), (X, 0.1)], 'head': (X, 0.15 * S(t, 1)), '@lift': 0.0})
        return r

    def walk(t):
        r = rest_wings(t)
        for s, p in (('L', 0.0), ('R', 0.5)):
            r['thigh' + s] = (X, -0.4 * S(t, 1, p))
            r['foot' + s] = (X, 0.5 * max(0.0, S(t, 1, p + 0.25)))
        r['hips'] = (Z, 0.08 * S(t, 1))
        return r

    def fly(t):
        r = flap(t, 0.55, 1)
        for s in 'LR':
            r['thigh' + s] = (X, 0.9)
        r['@lift'] = 0.15 * S(t, 1, 0.25)
        return r

    def strike(t):
        k = math.sin(min(1.0, t * 1.6) * math.pi)
        r = flap(t, 0.3, 1)
        for s in 'LR':
            r['thigh' + s] = (X, -0.9 * k)
            r['foot' + s] = (X, -0.4 * k)
        r['neck'] = (X, 0.4 * k)
        return r
    build_creature('kondor', joints, e, col, {'stehen': (60, idle), 'gehen': (24, walk), 'rennen': (26, fly), 'fliegen': (26, fly), 'angriff': (20, strike)}, out)


def cylinder_disc(r, h, seg):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=h)
    return bm


def jaguargeist(out):
    """Jaguargeist (nach Erzählungen von Jaguar-Kriegern): Raubkatze aus Obsidian, Rosetten aus Gold, die
    Augen und einige Flecken glimmen türkis in der Nacht."""
    J = Joint
    joints = [
        J('hips', None, (0, 0.85, -0.6), (0.26, 0.3)),
        J('chest', 'hips', (0, 0.9, 0.35), (0.3, 0.34)),
        J('neck', 'chest', (0, 1.05, 0.72), (0.2, 0.21)),
        J('head', 'neck', (0, 1.12, 0.95), (0.21, 0.19)),
        J('snout', 'head', (0, 1.03, 1.2), (0.12, 0.1)),
        J('tail', 'hips', (0, 0.92, -1.0), 0.075),
        J('tail2', 'tail', (0, 0.72, -1.55), 0.055),
        J('tail3', 'tail2', (0, 0.82, -2.05), 0.035),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('upFront' + s, 'chest', (0.2 * sx, 0.68, 0.42), 0.15),
            J('lowFront' + s, 'upFront' + s, (0.21 * sx, 0.34, 0.46), 0.085),
            J('footFront' + s, 'lowFront' + s, (0.21 * sx, 0.05, 0.52), 0.09),
            J('upBack' + s, 'hips', (0.2 * sx, 0.7, -0.62), 0.18),
            J('lowBack' + s, 'upBack' + s, (0.21 * sx, 0.37, -0.78), 0.085),
            J('footBack' + s, 'lowBack' + s, (0.21 * sx, 0.05, -0.64), 0.09),
        ]

    def col(p, n):
        c = mix(hexcol(0x1c1c26), hexcol(0x343448), 0.5 + 0.5 * noise.noise(p * 3))
        # Rosetten: Ringe aus Gold
        r = noise.noise(Vector((p.x * 7, p.y * 7, p.z * 7)))
        if 0.18 < r < 0.32:
            c = mix(c, hexcol(0xc89a3a), 0.85)
        if n.y < -0.5:
            c = mix(c, hexcol(0x5a5a6a), 0.4)
        if p.y < 0.1:
            c = hexcol(0x101016)
        return c
    e = [
        (_at(cone(0.08, 0.02, 0.16, 6), (0.15, 1.3, 0.9), (-0.25, 0, -0.3)), hexcol(0x1c1c26), 'head'),
        (_at(cone(0.08, 0.02, 0.16, 6), (-0.15, 1.3, 0.9), (-0.25, 0, 0.3)), hexcol(0x1c1c26), 'head'),
        (_at(ico(0.04, 2), (0, 1.06, 1.28)), hexcol(0x08080c), 'snout'),
    ]
    for sx in (1, -1):
        e.append((_at(cone(0.022, 0.0, 0.11, 4), (0.06 * sx, 0.98, 1.22), (math.pi, 0, 0)), hexcol(0xeae4d0), 'snout'))
    # Kopfschmuck: Federn wie ein Kriegerhelm, Jadeband
    for i in range(7):
        a = (i - 3) * 0.22
        e.append((feather((math.sin(a) * 0.1, 1.28, 0.88), (math.sin(a) * 0.5, 1.0, -0.6), 0.45, 0.05),
                  lambda p, n: mix(hexcol(0x1fa070), hexcol(0xe0b040), max(0.0, min(1.0, (p.y - 1.3) * 3))), 'head'))
    glowing = [(_at(ico(0.04, 2), (0.12 * sx, 1.18, 1.1)), hexcol(0x50f0e0), 'head') for sx in (1, -1)]
    rnd = random.Random(12)
    for i in range(12):
        z = rnd.uniform(-0.8, 0.6)
        sx = rnd.choice([1, -1])
        y = rnd.uniform(0.8, 1.05)
        glowing.append((_at(ico(0.04, 1), (sx * 0.27, y, z), scale=(0.35, 1, 1)), hexcol(0x3ad8c8), ''))
    glow = {'eyes': (glowing, 0x50f0e0, 3.0)}
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(walk, 'head', 'neck', 'tail', jaw_attack='swipe')
    build_creature('jaguargeist', joints, e, col, anims, out, emissive_parts=glow)


def ahuizotl(out):
    """Wasserwesen aus der aztekischen Sage: otterartig, nasses Fell mit Stacheln, am Schwanzende eine Hand."""
    J = Joint
    joints = [
        J('hips', None, (0, 0.5, -0.35), (0.18, 0.2)),
        J('chest', 'hips', (0, 0.52, 0.2), (0.2, 0.22)),
        J('neck', 'chest', (0, 0.62, 0.45), 0.13),
        J('head', 'neck', (0, 0.68, 0.62), (0.15, 0.13)),
        J('snout', 'head', (0, 0.62, 0.8), (0.075, 0.065)),
        J('tail', 'hips', (0, 0.55, -0.65), 0.075),
        J('tail2', 'tail', (0, 0.75, -1.0), 0.055),
        J('tail3', 'tail2', (0, 1.0, -1.12), 0.045),
        J('tailHand', 'tail3', (0, 1.06, -1.1), 0.03, skin=False),
    ]
    for s, sx in (('L', 1), ('R', -1)):
        joints += [
            J('upFront' + s, 'chest', (0.13 * sx, 0.38, 0.25), 0.08),
            J('lowFront' + s, 'upFront' + s, (0.14 * sx, 0.2, 0.28), 0.05),
            J('footFront' + s, 'lowFront' + s, (0.14 * sx, 0.03, 0.33), 0.055),
            J('upBack' + s, 'hips', (0.13 * sx, 0.38, -0.4), 0.1),
            J('lowBack' + s, 'upBack' + s, (0.14 * sx, 0.2, -0.48), 0.05),
            J('footBack' + s, 'lowBack' + s, (0.14 * sx, 0.03, -0.4), 0.055),
        ]
    base = fur(0x233848, 0x6a8090, 0x101c26, seed=14)

    def col(p, n):
        c = base(p, n)
        c = mix(c, hexcol(0x2a8a8a), max(0.0, n.y) * 0.25)  # nasser Glanz
        return c
    e = []
    rnd = random.Random(15)
    for i in range(22):
        z = rnd.uniform(-0.6, 0.5)
        x = rnd.uniform(-0.1, 0.1)
        bone = 'chest' if z > 0.0 else 'hips'
        e.append((_at(cone(0.025, 0.0, 0.16, 4), (x, 0.7 - abs(x), z), (-0.6, 0, x * 3)), hexcol(0x0e161e), bone))
    # Hand am Schwanzende: Handfläche und fünf Finger
    hand = Vector((0, 1.06, -1.1))
    e.append((_at(uvsphere(0.09, 8, 6), tuple(hand), scale=(1.1, 0.55, 1.2)), hexcol(0x3a4a50), 'tailHand'))
    for k in range(5):
        a = (k - 2) * 0.35
        tip = hand + Vector((math.sin(a) * 0.18, 0.03, math.cos(a) * 0.2 + 0.03))
        e.append((tube([V(*hand), V(*(hand.lerp(tip, 0.6) + Vector((0, 0.05, 0)))), V(*tip)], [0.028, 0.022, 0.014], 4), hexcol(0x3a4a50), 'tailHand'))
    e.append((_at(cone(0.04, 0.01, 0.1, 5), (0.1, 0.8, 0.58), (-0.3, 0, -0.4)), hexcol(0x182830), 'head'))
    e.append((_at(cone(0.04, 0.01, 0.1, 5), (-0.1, 0.8, 0.58), (-0.3, 0, 0.4)), hexcol(0x182830), 'head'))
    for sx in (1, -1):
        e.append((_at(cone(0.015, 0.0, 0.06, 4), (0.035 * sx, 0.59, 0.81), (math.pi, 0, 0)), hexcol(0xeae4d0), 'snout'))
    glow = {'eyes': ([(_at(ico(0.03, 2), (0.08 * sx, 0.72, 0.74)), hexcol(0xffb040), 'head') for sx in (1, -1)], 0xffb040, 3.0)}
    walk = quad_legs('upFrontL', 'upFrontR', 'upBackL', 'upBackR', {'upFrontL': 'lowFrontL', 'upFrontR': 'lowFrontR', 'upBackL': 'lowBackL', 'upBackR': 'lowBackR'})
    anims = quad_anims(walk, 'head', 'neck', 'tail')

    def grab(t):
        k = math.sin(min(1.0, t * 1.5) * math.pi)
        return {'tail': (X, -0.5 * k), 'tail2': (X, -0.6 * k), 'tail3': (X, -0.5 * k), 'tailHand': (X, 0.6 * k), 'neck': (X, 0.3 * k), 'head': (X, 0.2 * k), '@lift': 0.04 * k}
    anims['angriff'] = (18, grab)
    base_idle = anims['stehen'][1]
    anims['stehen'] = (48, lambda t: {**base_idle(t), 'tailHand': [(X, 0.3 * S(t, 1)), (Y, 0.4 * S(t, 0.5))], 'tail3': (Y, 0.2 * S(t, 0.5))})
    build_creature('ahuizotl', joints, e, col, anims, out, emissive_parts=glow)


def amaru(out):
    """Amaru (nach Inka-Erzählungen): riesige Bergschlange mit Pumakopf, Steinschuppen und einem Federkamm."""
    J = Joint
    y0 = 0.62
    chain = [('hips', None, 0.0, 0.62), ('chest', 'hips', 1.4, 0.6), ('neck', 'chest', 2.6, 0.46), ('head', 'neck', 3.5, 0.48),
             ('snout', 'head', 4.15, 0.26), ('tail', 'hips', -1.5, 0.58), ('tail2', 'tail', -3.0, 0.48), ('tail3', 'tail2', -4.5, 0.36),
             ('tail4', 'tail3', -5.9, 0.22), ('tail5', 'tail4', -7.1, 0.06)]
    joints = []
    for name, parent, z, r in chain:
        y = y0 + (0.5 if name == 'neck' else 0.75 if name == 'head' else 0.62 if name == 'snout' else 0.0) - (0.05 * max(0.0, -z))
        joints.append(J(name, parent, (0, max(r * 0.95, y), z), (r, r * 0.9)))
    joints.append(J('jaw', 'head', (0, 1.05, 4.05), 0.02, skin=False))

    def col(p, n):
        cell = abs(noise.noise(Vector((p.x * 3, p.y * 3, p.z * 3))))
        c = mix(hexcol(0x6e6a62), hexcol(0x8a7a58), 0.5 + 0.5 * noise.noise(p * 1.5))
        if cell < 0.05:
            c = hexcol(0x2a2622)  # Fugen zwischen Steinschuppen
        if n.y < -0.4:
            c = mix(c, hexcol(0xc8a860), 0.6)
        # Zickzackband wie auf Webmustern der Anden
        zz = abs(((p.z * 0.9) % 2.0) - 1.0)
        if abs(n.x) > 0.6 and abs(p.y - (0.75 + zz * 0.35)) < 0.07:
            c = hexcol(0xb0402a)
        return c
    e = []
    hy, hz = y0 + 0.75, 3.5
    e += [(_at(cone(0.14, 0.02, 0.32, 6), (0.32 * sx, hy + 0.42, hz - 0.1), (-0.3, 0, -0.35 * sx)), hexcol(0x5a564e), 'head') for sx in (1, -1)]
    e += teeth_row(0.2, hy - 0.25, hz + 0.3, hz + 0.75, 5, 0.16, 'head')
    e.append((_at(displace(uvsphere(0.25, 10, 8), 0.02, 5), (0, hy - 0.32, hz + 0.45), scale=(1.1, 0.45, 1.6)), hexcol(0x8a7a58), 'jaw'))
    for i in range(16):
        z = 3.2 - i * 0.62
        bone = 'head' if z > 3.0 else 'neck' if z > 2.0 else 'chest' if z > 0.7 else 'hips' if z > -0.75 else 'tail' if z > -2.2 else 'tail2' if z > -3.7 else 'tail3'
        e.append((feather((0, 1.2 - max(0.0, -z) * 0.06 + (0.4 if z > 2.0 else 0), z), (0, 1.0, -0.8), 0.7 - i * 0.025, 0.09),
                  lambda p, n: mix(hexcol(0xb0402a), hexcol(0xe0b040), max(0.0, min(1.0, (p.y - 1.2) * 1.4))), bone))
    glow = {'eyes': ([(_at(ico(0.08, 2), (0.28 * sx, hy + 0.15, hz + 0.25)), hexcol(0xffd040), 'head') for sx in (1, -1)], 0xffd040, 3.0)}
    tail_chain = ['neck', 'chest', 'hips', 'tail', 'tail2', 'tail3', 'tail4', 'tail5']

    def wave(t, amp, k=1.0):
        return {b: (Y, amp * S(t, k, -i * 0.13)) for i, b in enumerate(tail_chain)}

    def idle(t):
        r = wave(t, 0.06, 0.5)
        r.update({'head': [(Y, 0.25 * S(t, 0.5)), (X, -0.08)], 'jaw': (X, -0.1 * max(0.0, S(t, 1)) ** 3)})
        return r

    def strike(t):
        k = math.sin(min(1.0, t * 1.4) * math.pi)
        return {'neck': (X, -0.35 + 0.8 * k), 'head': (X, 0.3 * k), 'jaw': (X, -0.7 * k), 'chest': (X, -0.15 * k)}
    build_creature('amaru', joints, e, col, {'stehen': (72, idle), 'gehen': (36, lambda t: wave(t, 0.22)), 'rennen': (22, lambda t: wave(t, 0.3)), 'angriff': (24, strike)}, out, emissive_parts=glow)


# ---------------------------------------------------------------------------------------------------------------
# Bauwerke im Stil mittel- und südamerikanischer Hochkulturen (frei gestaltet). Masse wie src/logic/landmarks.ts.
# ---------------------------------------------------------------------------------------------------------------

def gbox(cx, y0, cz, hx, h, hz, rot=0.0):
    return _at(cube(2 * hx, 2 * hz, h), (cx, y0 + h / 2, cz), (0, rot, 0))


def frustum(s0, s1, h, y0):
    """Quadratischer Stumpf (Böschung), Kantenlänge 2·s0 unten, 2·s1 oben"""
    bm = cone(s0 * math.sqrt(2), s1 * math.sqrt(2), h, 4)
    return _at(bm, (0, y0 + h / 2, 0), (0, math.pi / 4, 0))


def stone(base, var=0.12, sc=3.0):
    b = hexcol(base)
    return lambda p, n: b * (1 - var + var * 2 * (0.5 + 0.5 * noise.noise(p * sc))) * (0.92 if n.y < 0.5 else 1.0)


def pyramide(out):
    P_TIERS, TIER_H, STAIR_HALF, STEPS, STEP_H = [11, 8.8, 6.6, 4.4], 2.4, 2.0, 24, 0.4
    lime = stone(0xd4c6a6)
    parts = []
    for i, s in enumerate(P_TIERS):
        y0 = i * TIER_H
        talud = TIER_H * 0.55
        parts.append((frustum(s + 0.05, s - 0.45, talud, y0), lime))
        # Tafel mit Rahmen (Tablero) und vertiefter, rot bemalter Fläche
        parts.append((gbox(0, y0 + talud, 0, s - 0.35, TIER_H - talud, s - 0.35), lime))
        for side in range(4):
            a = side * math.pi / 2
            dx, dz = math.sin(a), math.cos(a)
            parts.append((_at(cube(2 * (s - 0.7), 0.08, (TIER_H - talud) * 0.55), ((s - 0.33) * dx, y0 + talud + (TIER_H - talud) / 2, (s - 0.33) * dz), (0, a, 0)), hexcol(0xa8402a)))
    top = len(P_TIERS) * TIER_H
    run = (P_TIERS[0] - P_TIERS[-1]) / STEPS
    for k in range(STEPS):
        h = (k + 1) * STEP_H
        z = P_TIERS[0] + 0.6 - (k + 0.5) * run
        parts.append((gbox(0, h - STEP_H, z, STAIR_HALF, STEP_H, run / 2 + 0.01), stone(0xc8b896, 0.08)))
    # Wangen der Treppe mit Schlangenköpfen am Fuss (eigene, vereinfachte Form)
    for sx in (1, -1):
        L = math.hypot(P_TIERS[0] - P_TIERS[-1] + 0.6, top)
        ang = math.atan2(top, P_TIERS[0] - P_TIERS[-1] + 0.6)
        mid = (P_TIERS[0] + 0.6 + P_TIERS[-1]) / 2
        parts.append((_at(cube(0.6, L, 0.6), ((STAIR_HALF + 0.3) * sx, top / 2 + 0.25, mid), (ang, 0, 0)), stone(0xbcae8e, 0.08)))
        head = displace(uvsphere(0.55, 10, 8), 0.05, 4, sx)
        parts.append((_at(head, ((STAIR_HALF + 0.3) * sx, 0.5, P_TIERS[0] + 1.1), scale=(0.8, 0.8, 1.3)), stone(0x9a8e70, 0.15)))
        for k in range(2):
            parts.append((_at(cone(0.06, 0.0, 0.25, 4), ((STAIR_HALF + 0.3 + (k - 0.5) * 0.3) * sx, 0.25, P_TIERS[0] + 1.75), (math.pi, 0, 0)), hexcol(0xece4cc)))
        parts.append((_at(ico(0.12, 1), ((STAIR_HALF + 0.3 + 0.28) * sx, 0.8, P_TIERS[0] + 1.5)), hexcol(0x3aa8a0)))
        parts.append((_at(ico(0.12, 1), ((STAIR_HALF + 0.3 - 0.28) * sx, 0.8, P_TIERS[0] + 1.5)), hexcol(0x3aa8a0)))
        # Federkranz um den Kopf
        for k in range(7):
            a = (k - 3) * 0.35
            parts.append((feather(((STAIR_HALF + 0.3) * sx, 0.6, P_TIERS[0] + 0.7), (math.sin(a) * 0.9, math.cos(a), -0.3), 0.7, 0.12), hexcol(0x2a9a7a)))
    # Tempelhaus oben
    tz, thx, thz, th, wall, door = -0.6, 3.0, 2.5, 3.2, 0.35, 0.9
    white = stone(0xe8e0cc, 0.06)
    parts.append((gbox(0, top, tz - thz + wall / 2, thx, th, wall / 2), white))
    parts.append((gbox(thx - wall / 2, top, tz, wall / 2, th, thz), white))
    parts.append((gbox(-thx + wall / 2, top, tz, wall / 2, th, thz), white))
    sw = (thx - door) / 2
    parts.append((gbox(door + sw, top, tz + thz - wall / 2, sw, th, wall / 2), white))
    parts.append((gbox(-door - sw, top, tz + thz - wall / 2, sw, th, wall / 2), white))
    parts.append((gbox(0, top + th - 0.7, tz + thz - wall / 2, door, 0.7, wall / 2), white))
    parts.append((gbox(0, top + th, tz, thx + 0.3, 0.5, thz + 0.3), hexcol(0xa8402a)))
    # Stufenfries in Türkis und Zinnen auf dem Dach
    for k in range(13):
        x = -thx + 0.25 + k * (2 * thx - 0.5) / 12
        hk = 0.25 + 0.25 * (k % 2)
        parts.append((gbox(x, top + th - 0.65 - (0.25 if k % 2 else 0), tz + thz + 0.02, 0.2, hk, 0.06), hexcol(0x3aa8a0)))
    for k in range(7):
        x = -thx + 0.3 + k * (2 * thx - 0.6) / 6
        parts.append((frustum(0.28, 0.12, 0.7, top + th + 0.5), hexcol(0xd4c6a6)))
        last = parts[-1][0]
        bmesh.ops.translate(last, vec=Vector((x, -(tz + thz), 0)), verts=last.verts)
        parts.append((frustum(0.28, 0.12, 0.7, top + th + 0.5), hexcol(0xd4c6a6)))
        last = parts[-1][0]
        bmesh.ops.translate(last, vec=Vector((x, -(tz - thz), 0)), verts=last.verts)
    # Feuerschalen an der Tür
    for sx in (1, -1):
        parts.append((_at(cone(0.35, 0.2, 0.4, 8), (1.6 * sx, top + 0.2, tz + thz + 0.9)), hexcol(0x6a5a44)))
    static_export('pyramide', parts, out, rough=0.92)


def inka_wall(parts, x0, z0, x1, z1, h, thick, rnd, col):
    """Mauer aus unregelmässigen, dicht gefügten Blöcken (vieleckig wie bei Inka-Mauern), leicht nach innen geneigt"""
    L = math.hypot(x1 - x0, z1 - z0)
    ang = math.atan2(x1 - x0, z1 - z0)
    rows = max(1, int(h / 0.55))
    for r_ in range(rows):
        y = r_ * h / rows
        rh = h / rows
        pos = 0.0
        while pos < L - 0.05:
            w = min(L - pos, rnd.uniform(0.5, 1.1) * (1.0 - r_ * 0.05))
            t = (pos + w / 2) / L
            cx, cz = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
            blk = displace(cube(thick * (1 - r_ * 0.03), w - 0.03, rh - 0.03), 0.03, 4, rnd.random() * 10)
            # Ecken leicht abgerundet: Blöcke etwas aufblähen
            for v in blk.verts:
                v.co *= 1.0 + 0.02 * rnd.random()
            parts.append((_at(blk, (cx, y + rh / 2, cz), (0, ang, 0)), col))
            pos += w


def ruine(out):
    HALF, WALL, HEIGHTS, GATE = 6.0, 0.5, [2.6, 1.4, 3.0, 2.2], 1.0
    rnd = random.Random(21)
    parts = []
    grey = stone(0x8f8a7e, 0.18, 2.0)
    seg = (HALF - GATE) / 2
    front, right, back, left = HEIGHTS
    inka_wall(parts, GATE, HALF, HALF, HALF, front, WALL, rnd, grey)
    inka_wall(parts, -HALF, HALF, -GATE, HALF, front, WALL, rnd, grey)
    inka_wall(parts, HALF, -HALF, HALF, HALF, right, WALL, rnd, grey)
    inka_wall(parts, -HALF, -HALF, HALF, -HALF, back, WALL, rnd, grey)
    inka_wall(parts, -HALF, -HALF, -HALF, HALF, left, WALL, rnd, grey)
    # Trapezförmiges Tor: zwei geneigte Pfosten und ein Sturz
    for sx in (1, -1):
        parts.append((_at(cube(0.5, 0.6, 3.0), (sx * (GATE - 0.05), 1.5, HALF), (0, 0, sx * 0.08)), stone(0x9a9488, 0.1)))
    parts.append((gbox(0, 3.0, HALF, GATE + 0.4, 0.5, 0.35), stone(0x9a9488, 0.1)))
    # Trapeznischen in der Rückwand
    for k in range(3):
        x = -3 + k * 3
        nb = cone(0.45, 0.3, 1.1, 4)
        parts.append((_at(nb, (x, 1.3, -HALF + 0.28), (0, math.pi / 4, 0), (1, 1, 0.4)), hexcol(0x3a3630)))
    # Umgestürzte Blöcke, Moos und eine Steinscheibe mit eigenem Sonnenmuster
    for i in range(9):
        a = rnd.uniform(0, math.pi * 2)
        d = rnd.uniform(3, 9)
        blk = displace(cube(rnd.uniform(0.5, 1.0), rnd.uniform(0.6, 1.2), rnd.uniform(0.4, 0.7)), 0.04, 3, i)
        parts.append((_at(blk, (math.cos(a) * d, 0.2, math.sin(a) * d), (rnd.uniform(-0.3, 0.3), a, rnd.uniform(-0.3, 0.3))), grey))
    for i in range(14):
        a = rnd.uniform(0, math.pi * 2)
        parts.append((_at(displace(ico(rnd.uniform(0.2, 0.4), 1), 0.05, 5, i), (math.cos(a) * HALF, rnd.uniform(1.0, 2.4), math.sin(a) * HALF), scale=(1.2, 0.4, 1.2)), hexcol(0x4f7a37)))
    disc = cylinder_disc(1.4, 0.35, 24)
    parts.append((_at(disc, (0, 1.6, -HALF + 0.6), (math.pi / 2, 0, 0)), lambda p, n: mix(hexcol(0xb8a070), hexcol(0x6a5a40), 0.5 + 0.5 * math.sin(math.hypot(p.x, p.y - 1.6) * 14))))
    for k in range(12):
        a = k / 12 * math.pi * 2
        parts.append((_at(cone(0.16, 0.0, 0.5, 4), (math.cos(a) * 1.65, 1.6 + math.sin(a) * 1.65, -HALF + 0.6), (0, 0, -a + math.pi / 2)), hexcol(0xb8a070)))
    static_export('ruine', parts, out, rough=0.95)


def farn(out):
    rnd = random.Random(31)
    parts = []
    for i in range(9):
        a = i / 9 * math.pi * 2 + rnd.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), 0.9, math.sin(a)))
        L = rnd.uniform(0.8, 1.2)
        parts.append((feather((0, 0.05, 0), tuple(d), L, 0.16), lambda p, n: mix(hexcol(0x2f6a2a), hexcol(0x6aa84a), min(1.0, p.length * 0.8))))
    static_export('farn', parts, out)


def blattpflanze(out):
    rnd = random.Random(32)
    parts = []
    for i in range(6):
        a = i / 6 * math.pi * 2 + rnd.uniform(-0.3, 0.3)
        h = rnd.uniform(0.7, 1.3)
        tip = Vector((math.cos(a) * 0.5, h, math.sin(a) * 0.5))
        parts.append((tube([V(0, 0, 0), V(*(tip * 0.5 + Vector((0, 0.1, 0)))), V(*tip)], [0.03, 0.025, 0.02], 5), hexcol(0x3a6a2a)))
        leaf = uvsphere(0.55, 12, 8)
        for v in leaf.verts:
            v.co.z *= 0.08
            v.co.z += 0.12 * (v.co.x ** 2 + v.co.y ** 2) ** 0.5
        parts.append((_at(leaf, tuple(tip + Vector((math.cos(a) * 0.35, 0.05, math.sin(a) * 0.35))), (0.5, -a + math.pi / 2, 0), (0.6, 1, 1.1)),
                      lambda p, n: mix(hexcol(0x1f5a2a), hexcol(0x4c9a40), 0.5 + 0.5 * noise.noise(p * 4))))
    static_export('blattpflanze', parts, out)


def blumen(out):
    """Büschel orangegelber Blumen (wie Studentenblumen auf Märkten der Anden und Mexikos)"""
    rnd = random.Random(33)
    parts = []
    for i in range(7):
        a = rnd.uniform(0, math.pi * 2)
        d = rnd.uniform(0, 0.3)
        h = rnd.uniform(0.35, 0.6)
        base = Vector((math.cos(a) * d, 0, math.sin(a) * d))
        top = base + Vector((0, h, 0))
        parts.append((tube([V(*base), V(*top)], [0.012, 0.01], 4), hexcol(0x3a6a2a)))
        parts.append((_at(displace(ico(0.07, 2), 0.02, 30, i), tuple(top), scale=(1, 0.7, 1)), hexcol(0xf09a20) if i % 3 else hexcol(0xe8c030)))
    for i in range(5):
        a = i / 5 * math.pi * 2
        parts.append((feather((0, 0.02, 0), (math.cos(a), 0.5, math.sin(a)), 0.3, 0.08), hexcol(0x3f7a32)))
    static_export('blumen', parts, out)


def mais(out):
    """Maisstauden für die Terrassenfelder"""
    rnd = random.Random(34)
    parts = []
    for i in range(4):
        x, z = rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4)
        h = rnd.uniform(1.6, 2.1)
        parts.append((tube([V(x, 0, z), V(x, h, z)], [0.03, 0.015], 5), hexcol(0x6a8a3a)))
        for k in range(5):
            a = rnd.uniform(0, math.pi * 2)
            y = 0.4 + k * (h - 0.5) / 5
            parts.append((feather((x, y, z), (math.cos(a), 0.6, math.sin(a)), 0.7, 0.07), lambda p, n: mix(hexcol(0x4a7a2a), hexcol(0x9ab04a), 0.4)))
        parts.append((_at(uvsphere(0.05, 6, 5), (x + 0.04, h * 0.6, z), scale=(1, 3, 1)), hexcol(0xe8c040)))
        for k in range(4):
            parts.append((tube([V(x, h, z), V(x + rnd.uniform(-0.15, 0.15), h + 0.25, z + rnd.uniform(-0.15, 0.15))], [0.01, 0.004], 3), hexcol(0xd8b860)))
    static_export('mais', parts, out)


def static_export(name, parts, out, rough=0.88):
    reset()
    mat = vc_material(name, rough)
    b = Builder()
    for bm, colf, *_ in parts:
        b.add_bm(bm, colf, None)
    obj = b.to_object(name, mat)
    export(os.path.join(out, name + '.glb'), [obj])


def tree(seed, height=3.6):
    """Laubbaum: Stamm mit Ästen als Röhren, Krone aus verbeulten Laubballen"""
    rnd = random.Random(seed)
    parts = []
    bark = lambda p, n: hexcol(0x5b4129) * (0.75 + 0.35 * abs(noise.noise(Vector((p.x * 4, p.y * 1.2, p.z * 4)) * 3)))
    # Stamm leicht gebogen, unten mit Wurzelansatz
    pts, rs = [], []
    lean = Vector((rnd.uniform(-0.15, 0.15), 0, rnd.uniform(-0.15, 0.15)))
    for i in range(7):
        t = i / 6
        p = Vector((0, t * height, 0)) + lean * t * t * height * 0.3
        pts.append(V(*p))
        rs.append(0.36 * (1 - t * 0.6) + (0.15 if i == 0 else 0))
    parts.append((tube(pts, rs, 9, cap=False), bark))
    for k in range(4):
        a = rnd.uniform(0, math.pi * 2)
        pts = [V(math.cos(a) * 0.18, 0.05, math.sin(a) * 0.18), V(math.cos(a) * 0.55, -0.05, math.sin(a) * 0.55)]
        parts.append((tube(pts, [0.16, 0.04], 6), bark))
    crowns = []
    for k in range(5):
        a = k / 5 * math.pi * 2 + rnd.uniform(-0.3, 0.3)
        y = height * rnd.uniform(0.62, 0.85)
        end = Vector((math.cos(a) * 1.3, y + 0.8, math.sin(a) * 1.3)) + lean * height * 0.3
        start = Vector((0, y - 0.2, 0)) + lean * (y / height) ** 2 * height * 0.3
        parts.append((tube([V(*start), V(*((start + end) / 2 + Vector((0, 0.25, 0)))), V(*end)], [0.13, 0.08, 0.03], 6), bark))
        crowns.append(end)
    top = Vector((0, height + 1.0, 0)) + lean * height * 0.3
    crowns.append(top)
    leaf0, leaf1 = hexcol(0x2f5d34), hexcol(0x4c8445)
    for i, c in enumerate(crowns):
        r = rnd.uniform(1.0, 1.35) if i < len(crowns) - 1 else 1.55
        bm = displace(ico(r, 2), 0.28, 1.6, seed * 10 + i)
        parts.append((_at(bm, tuple(c), scale=(1, 0.82, 1)), lambda p, n, c=c: mix(leaf0, leaf1, 0.5 + n.y * 0.5 + 0.25 * noise.noise(p * 2.5)) * (0.85 + 0.25 * noise.noise(p * 7))))
    return parts


def pine(seed, height=6.0):
    """Nadelbaum für Grat und Höhen: geschichtete, gezackte Kegel"""
    rnd = random.Random(seed)
    parts = [(tube([V(0, 0, 0), V(0, height * 0.5, 0), V(0, height, 0)], [0.3, 0.2, 0.05], 8), lambda p, n: hexcol(0x4a3426) * (0.8 + 0.3 * noise.noise(p * 6)))]
    layers = 6
    for i in range(layers):
        t = i / layers
        y = 1.2 + t * (height - 1.6)
        r = 1.7 * (1 - t * 0.8)
        bm = cone(r, 0.0, 1.6 - t * 0.6, 12)
        for v in bm.verts:
            if v.co.z < 0:  # untere Kante zackig
                ang = math.atan2(v.co.y, v.co.x)
                v.co.z += 0.18 * math.sin(ang * 6 + i)
        displace(bm, 0.12, 2.0, seed + i)
        parts.append((_at(bm, (0, y + 0.6, 0), (0, rnd.uniform(0, 3), 0)), lambda p, n: mix(hexcol(0x1f3d2a), hexcol(0x3d6a45), 0.4 + n.y * 0.6) * (0.85 + 0.2 * noise.noise(p * 5))))
    return parts


def rock(seed, ore=False):
    rnd = random.Random(seed)
    parts = []
    stone = lambda p, n: mix(hexcol(0x8a8780), hexcol(0x6a6762), 0.5 + 0.5 * noise.noise(p * 3)) * (0.85 + 0.2 * noise.noise(p * 11))

    def mossy(p, n):
        c = stone(p, n)
        if n.y > 0.55 and not ore:
            c = mix(c, hexcol(0x4c6a35), (n.y - 0.55) * 2.5)
        return c
    main = displace(ico(1.0, 3), 0.22, 1.4, seed)
    for v in main.verts:  # flach gedrückt, mit Kanten
        v.co.z *= 0.65
        if v.co.z < -0.2:
            v.co.z = -0.2 + (v.co.z + 0.2) * 0.3
    parts.append((_at(main, (0, 0.38, 0), (0, rnd.uniform(0, 3), 0), (1.15, 1.0, 1.0)), mossy))
    for k in range(2):
        a = rnd.uniform(0, math.pi * 2)
        bm = displace(ico(rnd.uniform(0.35, 0.5), 2), 0.12, 2.2, seed + k + 3)
        parts.append((_at(bm, (math.cos(a) * 0.95, 0.18, math.sin(a) * 0.95), scale=(1, 0.7, 1)), mossy))
    if ore:
        for k in range(7):
            a = rnd.uniform(0, math.pi * 2)
            e = rnd.uniform(0.2, 1.0)
            pos = (math.cos(a) * 0.75 * (1.1 - e * 0.3), 0.3 + e * 0.5, math.sin(a) * 0.75 * (1.1 - e * 0.3))
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.12, radius2=0.0, depth=rnd.uniform(0.3, 0.55))
            parts.append((_at(bm, pos, (rnd.uniform(-0.8, 0.8), rnd.uniform(0, 3), rnd.uniform(-0.8, 0.8))), lambda p, n: mix(hexcol(0xe0904a), hexcol(0x9a4f20), 0.5 + 0.5 * noise.noise(p * 9))))
    return parts


def bush(seed):
    rnd = random.Random(seed)
    parts = []
    for k in range(5):
        a = k / 5 * math.pi * 2
        bm = displace(ico(rnd.uniform(0.45, 0.6), 2), 0.12, 3, seed + k)
        parts.append((_at(bm, (math.cos(a) * 0.4, 0.55 + rnd.uniform(0, 0.2), math.sin(a) * 0.4), scale=(1, 0.8, 1)), lambda p, n: mix(hexcol(0x355e2d), hexcol(0x5c8a45), 0.5 + n.y * 0.5) * (0.85 + 0.25 * noise.noise(p * 6))))
    for k in range(14):  # Dämmerbeeren
        a = rnd.uniform(0, math.pi * 2)
        h = rnd.uniform(0.4, 1.05)
        r = 0.75 - abs(h - 0.7) * 0.6
        parts.append((_at(ico(0.06, 1), (math.cos(a) * r, h, math.sin(a) * r)), hexcol(0x5a2d82)))
    return parts


def fiber(seed):
    rnd = random.Random(seed)
    parts = []
    for k in range(14):
        a = rnd.uniform(0, math.pi * 2)
        lean = rnd.uniform(0.15, 0.5)
        h = rnd.uniform(0.7, 1.25)
        base = Vector((math.cos(a) * 0.12, 0, math.sin(a) * 0.12))
        d = Vector((math.cos(a) * lean, 1, math.sin(a) * lean))
        pts = [V(*(base + d * h * t + Vector((0, -0.15 * t * t * lean * 2, 0)))) for t in (0, 0.4, 0.75, 1)]
        parts.append((tube(pts, [0.04, 0.035, 0.02, 0.003], 4), lambda p, n: mix(hexcol(0x6d8c3a), hexcol(0xb8c46a), p.y)))
    return parts


def grass_tuft(seed):
    rnd = random.Random(seed)
    parts = []
    for k in range(9):
        a = rnd.uniform(0, math.pi * 2)
        lean = rnd.uniform(0.1, 0.35)
        h = rnd.uniform(0.25, 0.45)
        base = Vector((math.cos(a) * 0.08, 0, math.sin(a) * 0.08))
        d = Vector((math.cos(a) * lean, 1, math.sin(a) * lean))
        pts = [V(*(base + d * h * t)) for t in (0, 0.5, 1)]
        parts.append((tube(pts, [0.025, 0.018, 0.002], 3), lambda p, n: mix(hexcol(0x4f7a32), hexcol(0x9ab85a), p.y * 2.2)))
    return parts


def main():
    argv = sys.argv
    out = argv[argv.index('--') + 1] if '--' in argv else (argv[1] if len(argv) > 1 else 'public/models')
    os.makedirs(out, exist_ok=True)
    only = set(argv[argv.index('--only') + 1].split(',')) if '--only' in argv else None
    jobs = {
        'spieler': lambda: spieler(out),
        'moosbock': lambda: moosbock(out),
        'stelzhuhn': lambda: stelzhuhn(out),
        'grathund': lambda: grathund(out),
        'panzerschnecke': lambda: panzerschnecke(out),
        'glutmaehne': lambda: glutmaehne(out),
        'raptor': lambda: raptor(out),
        'trex': lambda: trex(out),
        'parasaurolophus': lambda: parasaurolophus(out),
        'triceratops': lambda: triceratops(out),
        'stegosaurus': lambda: stegosaurus(out),
        'brachiosaurus': lambda: brachiosaurus(out),
        'federschlange': lambda: federschlange(out),
        'kondor': lambda: kondor(out),
        'jaguargeist': lambda: jaguargeist(out),
        'ahuizotl': lambda: ahuizotl(out),
        'amaru': lambda: amaru(out),
        'baum': lambda: static_export('baum', tree(1), out),
        'baum2': lambda: static_export('baum2', tree(5, 4.2), out),
        'tanne': lambda: static_export('tanne', pine(3), out),
        'stein': lambda: static_export('stein', rock(2), out),
        'erz': lambda: static_export('erz', rock(4, ore=True), out, 0.7),
        'busch': lambda: static_export('busch', bush(6), out),
        'faser': lambda: static_export('faser', fiber(8), out),
        'gras': lambda: static_export('gras', grass_tuft(9), out),
        'pyramide': lambda: pyramide(out),
        'ruine': lambda: ruine(out),
        'farn': lambda: farn(out),
        'blattpflanze': lambda: blattpflanze(out),
        'blumen': lambda: blumen(out),
        'mais': lambda: mais(out),
    }
    for name, job in jobs.items():
        if only is None or name in only:
            job()


main()
