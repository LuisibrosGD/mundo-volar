"""Cuerpos de los tres héroes. Se corre con:
blender --background --factory-startup --python models/heroes.py

Todo se escribe con los ejes del juego (x a la derecha, y arriba, -z al frente) y en metros,
relativo a la articulación de cada pieza. Deja un GLB por héroe en src/heroes.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'heroes')
MATS = ['armor', 'dark', 'accent', 'glow', 'core', 'void']


def P(x, y, z):
    """Del juego a Blender."""
    return Vector((x, -z, y))


def G(v):
    return v.x, v.z, -v.y


def curve(rings, count):
    """Suaviza una lista de anillos con Catmull-Rom."""
    out = []
    n = len(rings) - 1
    for i in range(count + 1):
        t = i / count * n
        k = min(int(t), n - 1)
        f = t - k
        a, b, c, d = (rings[max(0, min(n, j))] for j in (k - 1, k, k + 1, k + 2))
        out.append(tuple(0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f ** 3)
                         for p, q, r, s in zip(a, b, c, d)))
    return out


def inside(x, y, poly):
    hit = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


class Part:
    """Una pieza rígida: todo lo que se mueve junto con una articulación."""

    def __init__(self, name, at=(0, 0, 0), parent=None):
        self.name, self.at, self.parent = name, at, parent
        self.bm = bmesh.new()

    def absorb(self, bm, mat, flat=False, sharp=38):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.material_index == 0:
                f.material_index = MATS.index(mat)
            f.smooth = not flat
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp):
                e.smooth = False
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)

    def loft(self, mat, rings, n=36, steps=0, p=2.2, fn=None, axis='y', flat=False, jitter=0.0, seed=1, turn=0.0, cap=True, void=None):
        """Piel sobre anillos (posición, medio ancho, fondo al frente, fondo atrás, centro x, centro del fondo)."""
        rnd = random.Random(seed)
        full = [tuple(r) + (0,) * (6 - len(r)) if len(r) > 3 else (r[0], r[1], r[2] if len(r) > 2 else r[1], r[2] if len(r) > 2 else r[1], 0, 0) for r in rings]
        if steps:
            full = curve(full, steps)
        bm = bmesh.new()
        rows = []
        for t, rx, front, back, cx, cz in full:
            row = []
            for i in range(n):
                a = (i + turn) / n * math.tau
                c, s = math.cos(a), math.sin(a)
                k = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
                u, v = cx + max(rx, 0.001) * k * c, cz + max(back if s > 0 else front, 0.001) * k * s
                x, y, z = (u, t, v) if axis == 'y' else (u, v, t)
                if jitter:
                    x, y, z = (q + rnd.uniform(-jitter, jitter) for q in (x, y, z))
                if fn:
                    x, y, z = fn(x, y, z)
                row.append(bm.verts.new(P(x, y, z)))
            rows.append(row)
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(n):
                f = bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
                if void:
                    x, y, z = G(f.calc_center_median())
                    if z < 0.02 and inside(x, y, void):
                        f.material_index = MATS.index('void')
        if cap:
            for row in (rows[0], rows[-1]):
                bm.faces.new(row)
        self.absorb(bm, mat, flat)

    def chunk(self, mat, at, size, seed, points=16, p=3.2, bevel=0.006):
        """Un pedazo de roca: la envolvente de puntos al azar."""
        rnd = random.Random(seed)
        bm = bmesh.new()
        for i in range(points):
            y = 1 - 2 * (i + 0.5) / points
            a = i * 2.39996 + rnd.uniform(-0.25, 0.25)
            r = math.sqrt(1 - y * y)
            v = [r * math.cos(a), y, r * math.sin(a)]
            k = sum(abs(q) ** p for q in v) ** (-1 / p) * rnd.uniform(0.86, 1.06)
            bm.verts.new(P(*(at[j] + v[j] * k * size[j] for j in range(3))))
        res = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=[g for g in res['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(9), verts=bm.verts, edges=bm.edges)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', profile=0.5)
        self.absorb(bm, mat, flat=True)

    def spike(self, mat, base, tip, r, seed=1, n=5):
        rnd = random.Random(seed)
        b, t = P(*base), P(*tip)
        axis = (t - b).normalized()
        side = axis.orthogonal().normalized()
        other = axis.cross(side)
        bm = bmesh.new()
        ring = []
        for i in range(n):
            a, k = i / n * math.tau, r * rnd.uniform(0.75, 1.15)
            ring.append(bm.verts.new(b + side * math.cos(a) * k + other * math.sin(a) * k))
        top = bm.verts.new(t)
        for i in range(n):
            bm.faces.new((ring[i], ring[(i + 1) % n], top))
        bm.faces.new(ring)
        self.absorb(bm, mat, flat=True)

    def panel(self, mat, poly, face='front', thick=0.012, lift=0.0, fine=0.03, bevel=0.003, flat=False, sink=0.02):
        """Placa pegada a lo que ya hay. `poly` va en (x, y), o en (z, y) para los costados."""
        tree = BVHTree.FromBMesh(self.bm)
        to_game = {'front': lambda u, y, d: (u, y, -d), 'back': lambda u, y, d: (u, y, d),
                   'right': lambda u, y, d: (d, y, u), 'left': lambda u, y, d: (-d, y, u)}[face]
        ray = P(*to_game(0, 0, -1))
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((u, y, 0)) for u, y in poly])
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for _ in range(7):
            long = [e for e in bm.edges if e.calc_length() > fine]
            if not long:
                break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
            bmesh.ops.triangulate(bm, faces=bm.faces)
        depth = {}
        for v in bm.verts:
            at, _, _, _ = tree.ray_cast(P(*to_game(v.co.x, v.co.y, 1)), ray)
            if at is None:
                at, _, _, _ = tree.find_nearest(P(*to_game(v.co.x, v.co.y, 0.1)))
            x, _, z = G(at)
            depth[v] = {'front': -z, 'back': z, 'right': x, 'left': -x}[face]
        base = list(bm.verts)
        faces = list(bm.faces)
        ext = bmesh.ops.extrude_face_region(bm, geom=faces)
        tops = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]
        flatpos = {(round(v.co.x, 6), round(v.co.y, 6)): depth[v] for v in base}
        for v in tops:
            u, y = v.co.x, v.co.y
            v.co = P(*to_game(u, y, flatpos[(round(u, 6), round(y, 6))] + lift + thick))
        for v in base:
            u, y = v.co.x, v.co.y
            v.co = P(*to_game(u, y, depth[v] - sink))
        if bevel:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            rim = [e for e in bm.edges if e.verts[0] in tops and e.verts[1] in tops and len(e.link_faces) == 2 and e.calc_face_angle(0) > 1.0]
            if rim:
                bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=1, affect='EDGES', profile=0.5)
        self.absorb(bm, mat, flat)

    def stroke(self, mat, pts, width, face='front', thick=0.006, **kw):
        """Una línea quebrada, por ejemplo una grieta o una costura de luz."""
        for a, b in zip(pts, pts[1:]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            l = math.hypot(dx, dy) or 1
            nx, ny, ex, ey = -dy / l * width / 2, dx / l * width / 2, dx / l * width * 0.35, dy / l * width * 0.35
            self.panel(mat, [(a[0] + nx - ex, a[1] + ny - ey), (b[0] + nx + ex, b[1] + ny + ey), (b[0] - nx + ex, b[1] - ny + ey), (a[0] - nx - ex, a[1] - ny - ey)],
                       face, thick, bevel=0, **kw)

    def ridge(self, mat, center, angles, widths, thick=0.01):
        """Franja que recorre la cabeza de la frente a la nuca."""
        tree = BVHTree.FromBMesh(self.bm)
        bm = bmesh.new()
        rows = []
        for a, w in zip(angles, widths):
            d = (0, math.sin(a), -math.cos(a))
            row = []
            for s, up in ((-1, -0.012), (-1, thick * 0.4), (0, thick), (1, thick * 0.4), (1, -0.012)):
                o = P(center[0] + s * w / 2, center[1] + d[1] * 0.6, center[2] + d[2] * 0.6)
                at, _, _, _ = tree.ray_cast(o, -P(*d))
                row.append(bm.verts.new((at if at else P(*center)) + P(*d) * up))
            rows.append(row)
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mid = rows[len(rows) // 2][2]
        if sum((f.normal.dot(mid.co - P(*center)) for f in mid.link_faces)) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        for f in bm.faces:
            f.material_index = MATS.index(mat)
            f.smooth = True
        mesh = bpy.data.meshes.new('tmp')
        bm.to_mesh(mesh)
        bm.free()
        self.bm.from_mesh(mesh)

    def torus(self, mat, at, r, thick, tilt=0.0, n=40, m=8):
        """Aro en el plano xy."""
        bm = bmesh.new()
        rows = []
        for i in range(n):
            a = i / n * math.tau
            row = []
            for j in range(m):
                b = j / m * math.tau
                q = r + thick * math.cos(b)
                x, y, z = q * math.cos(a), q * math.sin(a), thick * math.sin(b)
                y, z = y * math.cos(tilt) - z * math.sin(tilt), y * math.sin(tilt) + z * math.cos(tilt)
                row.append(bm.verts.new(P(at[0] + x, at[1] + y, at[2] + z)))
            rows.append(row)
        for i in range(n):
            for j in range(m):
                bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % m], rows[i][(j + 1) % m]))
        self.absorb(bm, mat)

    def fin(self, mat, poly, x, thick):
        """Aleta en el plano (z, y)."""
        bm = bmesh.new()
        a = [bm.verts.new(P(x - thick / 2, y, z)) for z, y in poly]
        b = [bm.verts.new(P(x + thick / 2, y, z)) for z, y in poly]
        bm.faces.new(a)
        bm.faces.new(b)
        for i in range(len(poly)):
            j = (i + 1) % len(poly)
            bm.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        self.absorb(bm, mat, flat=True)

    def mirrored(self, name, parent):
        out = Part(name, (-self.at[0], self.at[1], self.at[2]), parent)
        out.bm = self.bm.copy()
        for v in out.bm.verts:
            v.co.x *= -1
        bmesh.ops.reverse_faces(out.bm, faces=out.bm.faces)
        return out


def save(hero, parts):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    made = {}
    for part in parts:
        mesh = bpy.data.meshes.new(part.name)
        bmesh.ops.triangulate(part.bm, faces=part.bm.faces)
        part.bm.to_mesh(mesh)
        for m in MATS:
            mesh.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        obj = bpy.data.objects.new(part.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = P(*part.at)
        if part.parent:
            obj.parent = made[part.parent]
        made[part.name] = obj
    path = os.path.normpath(os.path.join(OUT, hero + '.glb'))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_texcoords=False, export_apply=True)
    # Los nombres quedan libres para el siguiente.
    for o in made.values():
        bpy.data.objects.remove(o)
    print('LISTO', hero, sum(len(p.bm.faces) for p in parts), 'caras', os.path.getsize(path) // 1024, 'KB')


def bump(x, y, z, items):
    """Músculos: bultos que se suman hacia el frente (-1) o hacia atrás (1)."""
    for side, bx, by, wx, wy, k in items:
        if (z > 0) == (side > 0):
            z += side * k * math.exp(-((abs(x) - bx) / wx) ** 2 - ((y - by) / wy) ** 2)
    return x, y, z


def limbs(arm, fore, leg, shin):
    return [arm, fore, arm.mirrored('armL', 'torso'), fore.mirrored('armL2', 'armL'), leg, shin, leg.mirrored('legL', None), shin.mirrored('legL2', 'legL')]


def fist(part, mat, y, k=1.0):
    part.loft(mat, [(y + 0.02, 0.036 * k, 0.034 * k), (y - 0.005, 0.043 * k, 0.05 * k), (y - 0.05 * k, 0.043 * k, 0.054 * k), (y - 0.085 * k, 0.036 * k, 0.046 * k), (y - 0.1 * k, 0.018 * k, 0.026 * k)], n=20, steps=10, p=3)
    # Pulgar y nudillos.
    part.loft(mat, [(y - 0.02 * k, 0.012 * k, 0.012 * k, 0.012 * k, -0.034 * k, -0.045 * k), (y - 0.045 * k, 0.016 * k, 0.016 * k, 0.016 * k, -0.036 * k, -0.052 * k), (y - 0.072 * k, 0.012 * k, 0.012 * k, 0.012 * k, -0.02 * k, -0.056 * k)], n=10, steps=6)


def foot(part, mat, y, k=1.0, toe=0.2):
    sole = y - 0.045
    part.loft(mat, [(0.085, 0.022, 0.03, 0.03, 0, y), (0.06, 0.045 * k, 0.045, 0.05, 0, y), (0.0, 0.05 * k, 0.045, 0.06, 0, y + 0.005), (-0.08, 0.052 * k, 0.04, 0.03, 0, y - 0.005), (-toe * 0.8, 0.045 * k, 0.035, 0.012, 0, y - 0.015), (-toe, 0.015 * k, 0.02, 0.002, 0, y - 0.025)],
              n=22, steps=14, p=2.6, axis='z', fn=lambda a, b, c: (a, max(b, sole), c))


# ---------- Eclipse: imponente, armadura lisa ----------
def eclipse():
    torso = Part('torso', (0, 0.02, 0))
    muscles = [(-1, 0.1, 0.42, 0.075, 0.06, 0.03), (-1, 0.045, 0.26, 0.03, 0.028, 0.008), (-1, 0.045, 0.19, 0.03, 0.028, 0.008), (-1, 0.045, 0.12, 0.03, 0.028, 0.006),
               (1, 0.1, 0.43, 0.07, 0.09, 0.022), (1, 0.05, 0.2, 0.035, 0.12, 0.012), (1, 0.0, 0.3, 0.016, 0.25, -0.012), (-1, 0.0, 0.42, 0.012, 0.07, -0.012)]
    torso.loft('armor', [(-0.13, 0.07, 0.06, 0.06), (-0.07, 0.145, 0.1, 0.11), (0.02, 0.165, 0.108, 0.115), (0.1, 0.148, 0.1, 0.1), (0.18, 0.16, 0.106, 0.1), (0.28, 0.2, 0.122, 0.115),
                         (0.38, 0.24, 0.135, 0.13), (0.46, 0.256, 0.138, 0.138), (0.53, 0.235, 0.12, 0.13), (0.58, 0.15, 0.09, 0.105), (0.62, 0.065, 0.065, 0.07)],
               n=52, steps=44, p=2.35, fn=lambda x, y, z: bump(x, y, z, muscles))
    # Costados más oscuros, cinturón y calzón de armadura.
    for s in (-1, 1):
        torso.panel('dark', [(s * 0.215, 0.36), (s * 0.15, 0.2), (s * 0.145, 0.1), (s * 0.075, 0.1), (s * 0.09, 0.22)], 'front', 0.006)
        torso.panel('dark', [(s * 0.225, 0.4), (s * 0.15, 0.2), (s * 0.145, 0.1), (s * 0.08, 0.1), (s * 0.1, 0.25)], 'back', 0.006)
    torso.loft('accent', [(0.045, 0.172, 0.116, 0.122), (0.055, 0.178, 0.122, 0.128), (0.095, 0.166, 0.118, 0.12), (0.105, 0.158, 0.11, 0.112)], n=44, p=2.35)
    for side in ('front', 'back'):
        torso.panel('accent', [(-0.055, 0.09), (0.055, 0.09), (0.0, -0.045)], side, 0.012)
    # El eclipse, al frente y en la espalda.
    for side, z, tilt in (('front', -1, 0.1), ('back', 1, -0.06)):
        disc = [(0.066 * math.cos(i / 24 * math.tau), 0.385 + 0.066 * math.sin(i / 24 * math.tau)) for i in range(24)]
        torso.panel('dark', disc, side, 0.014, bevel=0.004)
        ring = [(math.cos(i / 40 * math.tau), math.sin(i / 40 * math.tau)) for i in range(41)]
        torso.stroke('glow', [(0.071 * a, 0.385 + 0.071 * b) for a, b in ring], 0.013, side, 0.012, fine=0.05)
        for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            torso.stroke('glow', [(dx * 0.088, 0.385 + dy * 0.088), (dx * 0.106, 0.385 + dy * 0.106)], 0.007, side, 0.008)
    # Manto sobre los hombros con cuello alto.
    torso.loft('dark', [(0.455, 0.285, 0.15, 0.165), (0.5, 0.29, 0.152, 0.172), (0.545, 0.235, 0.135, 0.16), (0.59, 0.135, 0.105, 0.13), (0.635, 0.1, 0.092, 0.11), (0.675, 0.1, 0.085, 0.115)], n=48, steps=20, p=2.1,
               fn=lambda x, y, z: (x, y + (0.05 * min(1, abs(x) / 0.12) - 0.06 * max(0, 1 - abs(x) / 0.14) * (1 if z < 0 else 0)) * max(0, 1 - (y - 0.44) / 0.12) + (0.03 if z > 0 else -0.02) * max(0, (y - 0.62) / 0.055), z))

    head = Part('head', (0, 0.62, 0), 'torso')
    head.loft('dark', [(-0.05, 0.055, 0.055), (0.03, 0.052, 0.05), (0.09, 0.055, 0.052)], n=20)
    head.loft('armor', [(0.035, 0.03, 0.05, 0.02, 0, -0.03), (0.055, 0.052, 0.075, 0.04, 0, -0.015), (0.1, 0.07, 0.092, 0.075), (0.15, 0.081, 0.098, 0.096), (0.2, 0.086, 0.1, 0.104), (0.25, 0.078, 0.088, 0.096), (0.288, 0.052, 0.06, 0.068), (0.305, 0.012, 0.014, 0.016)],
              n=40, steps=26, p=2.15, fn=lambda x, y, z: bump(x, y, z, [(-1, 0.035, 0.165, 0.028, 0.02, -0.012), (-1, 0.0, 0.15, 0.014, 0.05, 0.01), (-1, 0.05, 0.12, 0.02, 0.02, 0.005)]))
    head.ridge('accent', (0, 0.17, 0), [math.radians(a) for a in range(14, 176, 9)], [0.004, 0.012, 0.022, 0.03, 0.034, 0.036, 0.036, 0.035, 0.034, 0.032, 0.03, 0.027, 0.024, 0.02, 0.016, 0.012, 0.008, 0.004], 0.012)
    for s in (-1, 1):
        head.panel('glow', [(s * 0.068, 0.195), (s * 0.014, 0.158), (s * 0.05, 0.152)], 'front', 0.006, bevel=0, fine=0.015)

    arm = Part('armR', (0.31, 0.5, 0), 'torso')
    arm.loft('armor', [(0.085, 0.025, 0.03, 0.03, -0.02), (0.06, 0.066, 0.072, 0.072, -0.012), (0.005, 0.086, 0.09, 0.09), (-0.06, 0.08, 0.084, 0.084), (-0.13, 0.064, 0.072, 0.068, 0, -0.004), (-0.19, 0.062, 0.07, 0.064, 0, -0.004), (-0.26, 0.052, 0.054, 0.056), (-0.31, 0.049, 0.05, 0.052)], n=30, steps=26, p=2.1)
    arm.panel('dark', [(-0.085, 0.05), (0.0, 0.1), (0.085, 0.05), (0.06, -0.045), (0.0, -0.1), (-0.06, -0.045)], 'right', 0.014, bevel=0.005)
    fore = Part('armR2', (0, -0.3, 0), 'armR')
    fore.loft('armor', [(0.045, 0.044, 0.046), (0.0, 0.052, 0.054), (-0.06, 0.056, 0.058), (-0.12, 0.05, 0.052)], n=26, steps=10)
    fore.loft('dark', [(-0.055, 0.058, 0.06), (-0.06, 0.07, 0.072), (-0.12, 0.066, 0.068), (-0.2, 0.055, 0.057), (-0.262, 0.05, 0.052), (-0.268, 0.043, 0.045)], n=28, steps=0)
    fore.loft('glow', [(-0.09, 0.066, 0.068), (-0.092, 0.0725, 0.0745), (-0.102, 0.0718, 0.0738), (-0.104, 0.066, 0.068)], n=30)
    fore.fin('dark', [(0.05, -0.08), (0.115, -0.03), (0.1, -0.09), (0.052, -0.2)], 0.0, 0.014)
    fist(fore, 'dark', -0.27)

    leg = Part('legR', (0.092, 0, 0))
    leg.loft('armor', [(0.05, 0.055, 0.06, 0.07), (0.0, 0.088, 0.092, 0.105), (-0.08, 0.094, 0.1, 0.104), (-0.2, 0.082, 0.092, 0.084), (-0.32, 0.066, 0.074, 0.066), (-0.4, 0.06, 0.064, 0.06), (-0.46, 0.054, 0.056, 0.056)], n=32, steps=24, p=2.15)
    leg.panel('dark', [(-0.05, -0.02), (0.04, -0.02), (0.035, -0.3), (0.0, -0.36), (-0.03, -0.3)], 'right', 0.007)
    shin = Part('legR2', (0, -0.44, 0), 'legR')
    shin.loft('armor', [(0.05, 0.05, 0.052), (0.0, 0.057, 0.06), (-0.07, 0.056, 0.056, 0.076), (-0.15, 0.056, 0.054, 0.082), (-0.25, 0.046, 0.048, 0.06)], n=28, steps=14)
    shin.loft('dark', [(-0.1, 0.058, 0.058, 0.082), (-0.104, 0.069, 0.069, 0.094), (-0.18, 0.066, 0.064, 0.088), (-0.3, 0.05, 0.052, 0.058), (-0.4, 0.05, 0.053, 0.056), (-0.45, 0.053, 0.06, 0.062)], n=30, steps=0,
              fn=lambda x, y, z: (x, y + (0.1 * max(0, 1 - abs(x) / 0.055) if z < 0 and y > -0.11 else 0), z))
    shin.loft('glow', [(-0.17, 0.063, 0.062, 0.085), (-0.172, 0.0705, 0.0695, 0.0925), (-0.182, 0.0698, 0.0688, 0.0915), (-0.184, 0.062, 0.061, 0.084)], n=30)
    foot(shin, 'dark', -0.452)
    save('eclipse', [torso, head] + limbs(arm, fore, leg, shin))


# ---------- Espectro: delgado, encapuchado, sin rostro ----------
def espectro():
    torso = Part('torso', (0, 0.02, 0))
    lean = [(-1, 0.07, 0.42, 0.06, 0.06, 0.012), (1, 0.07, 0.42, 0.05, 0.08, 0.01), (1, 0.0, 0.25, 0.014, 0.25, -0.008)]
    torso.loft('armor', [(-0.13, 0.055, 0.05, 0.05), (-0.07, 0.115, 0.08, 0.09), (0.02, 0.13, 0.086, 0.094), (0.11, 0.112, 0.08, 0.08), (0.2, 0.122, 0.084, 0.082), (0.3, 0.152, 0.096, 0.094),
                         (0.4, 0.185, 0.106, 0.108), (0.47, 0.2, 0.106, 0.112), (0.53, 0.185, 0.094, 0.106), (0.58, 0.12, 0.075, 0.09), (0.62, 0.05, 0.05, 0.06)],
               n=46, steps=40, p=2.25, fn=lambda x, y, z: bump(x, y, z, lean))
    # Solapas cruzadas al frente; en la espalda, una costura de luz.
    for s in (-1, 1):
        torso.panel('accent', [(s * 0.19, 0.5), (s * 0.115, 0.5), (s * 0.014, 0.12), (s * 0.02, -0.06), (s * 0.115, -0.06), (s * 0.12, 0.12)], 'front', 0.012)
        torso.panel('accent', [(s * 0.185, 0.5), (s * 0.03, 0.5), (s * 0.02, 0.1), (s * 0.03, -0.08), (s * 0.115, -0.08), (s * 0.115, 0.12)], 'back', 0.01)
    torso.loft('dark', [(0.075, 0.126, 0.092, 0.092), (0.08, 0.134, 0.1, 0.1), (0.115, 0.13, 0.098, 0.098), (0.12, 0.122, 0.09, 0.09)], n=40, p=2.25)
    gem = [(0, 0.455), (0.036, 0.385), (0.043, 0.34), (0.03, 0.285), (0, 0.21), (-0.03, 0.285), (-0.043, 0.34), (-0.036, 0.385)]
    torso.panel('glow', gem, 'front', 0.014, bevel=0.005)
    torso.panel('core', [(x * 0.42, 0.335 + (y - 0.335) * 0.5) for x, y in gem], 'front', 0.006, bevel=0)
    for i in range(6):
        y = 0.42 - i * 0.062
        torso.stroke('glow', [(-0.02 + i * 0.002, y + 0.014), (0, y), (0.02 - i * 0.002, y + 0.014)], 0.008, 'back', 0.008)
    # Esclavina en picos.
    torso.loft('accent', [(0.4, 0.25, 0.135, 0.15), (0.47, 0.245, 0.132, 0.15), (0.54, 0.19, 0.115, 0.135), (0.59, 0.115, 0.095, 0.11), (0.64, 0.09, 0.09, 0.1)], n=48, steps=16, p=2.0,
               fn=lambda x, y, z: (x, y + (0.13 * max(0, 1 - abs(x) / 0.13) * max(0, 1 - (y - 0.4) / 0.12) if z < 0 else 0) - (z > 0) * max(0, 1 - (y - 0.4) / 0.08) * (0.07 * max(0, 1 - abs(x) / 0.12) + 0.03 * abs(math.sin(math.atan2(z, x) * 6))), z))

    head = Part('head', (0, 0.6, 0), 'torso')
    void = [(0, 0.295), (0.045, 0.262), (0.066, 0.2), (0.064, 0.12), (0.045, 0.055), (0, 0.02), (-0.045, 0.055), (-0.064, 0.12), (-0.066, 0.2), (-0.045, 0.262)]

    def hollow(x, y, z):
        if z < 0:
            k = max(0.0, 1 - (x / 0.07) ** 2 - ((y - 0.16) / 0.142) ** 2)
            z += 0.085 * min(1, k * 3.2)
        return x, y, z
    head.loft('accent', [(-0.03, 0.1, 0.095, 0.115), (0.03, 0.105, 0.108, 0.12), (0.1, 0.113, 0.122, 0.132), (0.18, 0.115, 0.128, 0.146, 0, 0.004), (0.25, 0.1, 0.116, 0.148, 0, 0.012), (0.305, 0.068, 0.082, 0.12, 0, 0.03), (0.34, 0.032, 0.04, 0.072, 0, 0.068), (0.352, 0.006, 0.008, 0.012, 0, 0.125)],
              n=64, steps=48, p=2.0, fn=hollow, void=void)
    head.stroke('dark', void + void[:1], 0.013, 'front', 0.008, fine=0.03)
    for s in (-1, 1):
        head.panel('glow', [(s * 0.046, 0.196), (s * 0.012, 0.164), (s * 0.034, 0.158)], 'front', 0.01, bevel=0, fine=0.015)
    # Costura de la capucha.
    head.ridge('dark', (0, 0.17, 0.02), [math.radians(a) for a in range(62, 178, 8)], [0.01] * 15, 0.006)

    arm = Part('armR', (0.235, 0.5, 0), 'torso')
    arm.loft('armor', [(0.06, 0.02, 0.024, 0.024, -0.01), (0.04, 0.046, 0.05, 0.05), (0.0, 0.055, 0.058, 0.058), (-0.08, 0.048, 0.05, 0.05), (-0.18, 0.042, 0.045, 0.043), (-0.32, 0.036, 0.037, 0.038)], n=24, steps=18)
    arm.loft('accent', [(0.02, 0.058, 0.062), (0.03, 0.066, 0.07), (-0.09, 0.068, 0.072), (-0.16, 0.06, 0.064), (-0.165, 0.05, 0.052)], n=26, fn=lambda x, y, z: (x, y - (0.03 * abs(math.sin(math.atan2(z, x) * 2.5)) if y < -0.14 else 0), z))
    fore = Part('armR2', (0, -0.3, 0), 'armR')
    fore.loft('armor', [(0.035, 0.034, 0.036), (0.0, 0.039, 0.041), (-0.08, 0.042, 0.043), (-0.2, 0.034, 0.035)], n=22, steps=10)
    fore.loft('accent', [(-0.09, 0.044, 0.045), (-0.092, 0.054, 0.056), (-0.2, 0.046, 0.048), (-0.245, 0.044, 0.046), (-0.25, 0.034, 0.036)], n=24)
    for i in range(3):
        fore.stroke('glow', [(-0.03, -0.12 - i * 0.035), (0.03, -0.13 - i * 0.035)], 0.007, 'right', 0.005)
    fist(fore, 'glow', -0.255, 0.86)

    leg = Part('legR', (0.075, 0, 0))
    leg.loft('armor', [(0.05, 0.04, 0.045, 0.05), (0.0, 0.066, 0.07, 0.078), (-0.09, 0.068, 0.074, 0.074), (-0.22, 0.058, 0.064, 0.06), (-0.36, 0.047, 0.05, 0.048), (-0.46, 0.041, 0.043, 0.043)], n=28, steps=20)
    shin = Part('legR2', (0, -0.44, 0), 'legR')
    shin.loft('armor', [(0.045, 0.038, 0.04), (0.0, 0.043, 0.045), (-0.09, 0.043, 0.042, 0.06), (-0.17, 0.041, 0.04, 0.058), (-0.32, 0.033, 0.035, 0.038), (-0.44, 0.035, 0.038, 0.04)], n=26, steps=18)
    shin.loft('accent', [(-0.05, 0.045, 0.045, 0.062), (-0.055, 0.053, 0.053, 0.07), (-0.2, 0.048, 0.047, 0.064), (-0.36, 0.04, 0.042, 0.046), (-0.45, 0.042, 0.046, 0.048)], n=28,
              fn=lambda x, y, z: (x, y + (0.07 * max(0, 1 - abs(x) / 0.045) if z < 0 and y > -0.06 else 0), z))
    for i in range(3):
        for side in ('front', 'back'):
            shin.stroke('glow', [(-0.03, -0.12 - i * 0.05), (0, -0.135 - i * 0.05), (0.03, -0.12 - i * 0.05)], 0.008, side, 0.005)
    foot(shin, 'accent', -0.452, 0.8, 0.21)
    save('espectro', [torso, head] + limbs(arm, fore, leg, shin))


# ---------- Obsidiana: roca con grietas de luz ----------
def obsidiana():
    torso = Part('torso', (0, 0.02, 0))
    torso.loft('dark', [(-0.13, 0.12, 0.1), (-0.04, 0.19, 0.14), (0.08, 0.18, 0.135), (0.2, 0.225, 0.155), (0.36, 0.31, 0.18), (0.5, 0.33, 0.185), (0.58, 0.23, 0.165), (0.65, 0.1, 0.1)], n=12, p=2.8, flat=True, jitter=0.01, seed=4, turn=0.5)
    # Losas: pecho, vientre, lomo.
    for s in (-1, 1):
        torso.panel('armor', [(s * 0.3, 0.53), (s * 0.02, 0.56), (s * 0.018, 0.34), (s * 0.15, 0.29), (s * 0.27, 0.33)], 'front', 0.05, flat=True, fine=0.3, bevel=0.012)
        torso.panel('armor', [(s * 0.16, 0.25), (s * 0.02, 0.27), (s * 0.018, 0.12), (s * 0.135, 0.1)], 'front', 0.03, flat=True, fine=0.3, bevel=0.01)
        torso.panel('armor', [(s * 0.31, 0.56), (s * 0.03, 0.58), (s * 0.022, 0.4), (s * 0.12, 0.3), (s * 0.28, 0.34)], 'back', 0.05, flat=True, fine=0.3, bevel=0.012)
        torso.panel('armor', [(s * 0.17, 0.27), (s * 0.03, 0.34), (s * 0.022, 0.1), (s * 0.15, 0.08)], 'back', 0.035, flat=True, fine=0.3, bevel=0.01)
    torso.chunk('armor', (0, -0.05, -0.02), (0.12, 0.075, 0.14), 21)
    # La grieta principal, con el corazón encendido, y la de la espalda.
    torso.stroke('glow', [(0.005, 0.56), (-0.02, 0.47), (0.012, 0.41), (-0.014, 0.33), (0.01, 0.24), (-0.004, 0.1)], 0.026, 'front', 0.012)
    torso.stroke('glow', [(0.012, 0.41), (0.1, 0.375), (0.16, 0.4), (0.235, 0.37)], 0.018, 'front', 0.01)
    torso.stroke('glow', [(-0.02, 0.47), (-0.1, 0.475), (-0.16, 0.43)], 0.018, 'front', 0.01)
    torso.chunk('core', (0, 0.42, -0.215), (0.035, 0.04, 0.03), 5, points=12, bevel=0)
    torso.stroke('glow', [(0.0, 0.59), (0.02, 0.5), (-0.014, 0.42), (0.012, 0.33), (-0.01, 0.22), (0.004, 0.08)], 0.026, 'back', 0.012)
    torso.stroke('glow', [(-0.014, 0.42), (-0.1, 0.45), (-0.17, 0.4), (-0.25, 0.43)], 0.017, 'back', 0.01)
    torso.stroke('glow', [(0.02, 0.5), (0.12, 0.49), (0.2, 0.53)], 0.017, 'back', 0.01)
    for x, z, h, sd in ((-0.13, 0.15, 0.17, 2), (0.15, 0.15, 0.15, 3), (-0.05, 0.17, 0.1, 6)):
        torso.spike('armor', (x, 0.52, z - 0.03), (x * 1.35, 0.56 + h, z + 0.07), 0.05, sd)

    head = Part('head', (0, 0.62, -0.01), 'torso')
    head.loft('dark', [(-0.05, 0.09, 0.08), (0.07, 0.08, 0.075)], n=8, flat=True, turn=0.5)
    head.loft('armor', [(0.02, 0.055, 0.085, 0.05), (0.06, 0.082, 0.105, 0.08), (0.135, 0.095, 0.1, 0.098), (0.155, 0.1, 0.118, 0.1), (0.22, 0.09, 0.1, 0.098), (0.275, 0.05, 0.055, 0.062)], n=9, p=2.7, flat=True, jitter=0.007, seed=11, turn=0.5)
    for s in (-1, 1):
        head.panel('glow', [(s * 0.076, 0.14), (s * 0.016, 0.118), (s * 0.06, 0.106)], 'front', 0.014, bevel=0, fine=0.02)
    head.stroke('glow', [(0.03, 0.27), (0.012, 0.22), (0.034, 0.17)], 0.012, 'front', 0.008)
    head.stroke('glow', [(-0.02, 0.27), (0.015, 0.2), (-0.012, 0.13), (0.01, 0.05)], 0.014, 'back', 0.01)

    arm = Part('armR', (0.385, 0.5, 0), 'torso')
    arm.loft('dark', [(0.05, 0.08, 0.085), (-0.05, 0.1, 0.1), (-0.18, 0.088, 0.092), (-0.33, 0.075, 0.078)], n=8, p=2.4, flat=True, jitter=0.006, seed=8, turn=0.5)
    arm.chunk('armor', (0.035, 0.035, 0), (0.165, 0.13, 0.17), 31, points=20)
    arm.stroke('glow', [(-0.11, 0.09), (-0.03, 0.03), (0.03, 0.06), (0.1, -0.02)], 0.018, 'right', 0.012)
    arm.stroke('glow', [(0.1, 0.1), (0.05, 0.03), (0.09, -0.04)], 0.018, 'back', 0.012)
    arm.stroke('glow', [(0.1, 0.1), (0.06, 0.02), (0.1, -0.05)], 0.018, 'front', 0.012)
    for x, z, dx, dz, h, sd in ((0.05, 0.05, 0.05, 0.06, 0.13, 1), (0.12, -0.03, 0.09, -0.02, 0.1, 4), (-0.01, -0.05, 0.0, -0.05, 0.08, 7)):
        arm.spike('armor', (x, 0.1, z), (x + dx, 0.14 + h, z + dz), 0.045, sd)
    fore = Part('armR2', (0, -0.3, 0), 'armR')
    fore.loft('dark', [(0.05, 0.068, 0.07), (-0.08, 0.075, 0.078)], n=8, flat=True, turn=0.5)
    fore.chunk('armor', (0.012, -0.15, 0), (0.118, 0.155, 0.125), 42, points=20)
    fore.chunk('armor', (0.0, -0.335, -0.012), (0.09, 0.085, 0.1), 57, points=16)
    for side, m in (('right', 1), ('back', 1), ('front', -1)):
        fore.stroke('glow', [(m * 0.03, -0.04), (m * -0.03, -0.11), (m * 0.025, -0.17), (m * -0.01, -0.25)], 0.018, side, 0.012)
    fore.stroke('glow', [(-0.05, -0.33), (0.0, -0.31), (0.05, -0.34)], 0.014, 'back', 0.01)

    leg = Part('legR', (0.14, 0, 0))
    leg.loft('dark', [(0.06, 0.08, 0.09), (-0.03, 0.128, 0.13), (-0.2, 0.115, 0.12), (-0.46, 0.085, 0.09)], n=8, p=2.4, flat=True, jitter=0.006, seed=13, turn=0.5)
    leg.panel('armor', [(-0.09, 0.0), (0.09, -0.02), (0.075, -0.24), (0.0, -0.31), (-0.075, -0.25)], 'front', 0.035, flat=True, fine=0.3, bevel=0.01)
    leg.panel('armor', [(-0.09, 0.0), (0.09, -0.02), (0.075, -0.24), (0.0, -0.31), (-0.075, -0.25)], 'back', 0.03, flat=True, fine=0.3, bevel=0.01)
    leg.stroke('glow', [(0.03, -0.03), (-0.02, -0.12), (0.03, -0.19), (0.0, -0.28)], 0.016, 'back', 0.01)
    shin = Part('legR2', (0, -0.44, 0), 'legR')
    shin.loft('dark', [(0.05, 0.08, 0.085), (-0.1, 0.085, 0.09)], n=8, flat=True, turn=0.5)
    shin.chunk('armor', (0, -0.01, -0.06), (0.075, 0.07, 0.06), 61, points=14)
    shin.loft('armor', [(-0.055, 0.09, 0.09, 0.1), (-0.13, 0.125, 0.115, 0.135), (-0.26, 0.108, 0.105, 0.115), (-0.4, 0.122, 0.125, 0.125), (-0.495, 0.13, 0.135, 0.13)], n=9, p=2.6, flat=True, jitter=0.008, seed=17, turn=0.5)
    shin.chunk('armor', (0, -0.455, -0.13), (0.11, 0.045, 0.12), 71, points=16)
    for side in ('front', 'back'):
        shin.stroke('glow', [(0.03, -0.1), (-0.035, -0.18), (0.03, -0.27), (-0.02, -0.38)], 0.02, side, 0.012)
    save('obsidiana', [torso, head] + limbs(arm, fore, leg, shin))


want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['eclipse', 'espectro', 'obsidiana']
for hero in want:
    globals()[hero]()
