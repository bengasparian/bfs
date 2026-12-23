# The objects at the top of the site's pages, made from nothing in Blender: a basketball, a football, a baseball, a soccer ball, a puck with a
# stick, a boxing glove, a football helmet and a trophy. Each one is modelled in fine detail, photographed under stadium lights (a still that
# shows at once, and is all a phone, a slow line or somebody who wants no motion ever gets), and baked down to a small model that can turn.
#   blender --background --factory-startup --python-exit-code 1 --python research/hero_blender.py -- <out folder> <name> [still|model|both]
# The helmet and the glove start from the players' own models (assets3d/pro_football.glb, pro_boxing.glb).
import bpy, sys, os, math
import numpy as np
from mathutils import Vector, Matrix, Euler
A = sys.argv[sys.argv.index('--') + 1:]; OUT, NAME, WHAT = A[0], A[1], (A + ['both'])[2]; HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; rng = np.random.default_rng(7)
if not S.world: S.world = bpy.data.worlds.new('w')


# ---------------------------------------------------------------- materials
def mat(name, col, rough=.5, metal=0, bump=None, coat=0, attr=None, rough_attr=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if attr: a = N.new('ShaderNodeVertexColor'); a.layer_name = attr; L.new(a.outputs['Color'], b.inputs['Base Color'])
    if bump:   # [(kind, size, strength in object units), ...] one on top of the other
        last = None
        for kind, sc, dist in bump:
            c = N.new('ShaderNodeTexCoord'); t = N.new('ShaderNodeTexVoronoi' if kind != 'noise' else 'ShaderNodeTexNoise'); t.inputs['Scale'].default_value = sc; L.new(c.outputs['Object'], t.inputs['Vector'])
            h = t.outputs['Distance'] if kind != 'noise' else t.outputs[0]
            if kind == 'pebble':
                r = N.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; r.inputs['From Min'].default_value = .62; r.inputs['From Max'].default_value = .18; L.new(h, r.inputs['Value']); h = r.outputs['Result']
            else: t.inputs['Detail'].default_value = 6
            q = N.new('ShaderNodeBump'); q.inputs['Distance'].default_value = dist; q.inputs['Strength'].default_value = 1; L.new(h, q.inputs['Height'])
            if last: L.new(last.outputs['Normal'], q.inputs['Normal'])
            last = q
        L.new(last.outputs['Normal'], b.inputs['Normal'])
    return m


def obj(name, V, F, m=None, col=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]) if not isinstance(V, bpy.types.Mesh) else None
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if smooth: me.shade_smooth()
    if m: me.materials.append(m)
    if col is not None: paint(o, col)
    return o


def paint(o, col):
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(o.data.vertices), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel())


def sphere(sub, m):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.object; o.data.shade_smooth(); o.data.materials.append(m); return o


def pts(o): p = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', p); return p.reshape(-1, 3).astype(float)
def put(o, p): o.data.vertices.foreach_set('co', p.astype(np.float32).ravel()); o.data.update()
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def capsule(a, b, r, m, seg=10, flat=1.0, up=None):
    a, b = Vector(a), Vector(b); d = b - a; bpy.ops.mesh.primitive_uv_sphere_add(segments=seg * 2, ring_count=seg, radius=1); o = bpy.context.object; p = pts(o); l = d.length
    p[:, 2] = p[:, 2] * r + np.sign(np.round(p[:, 2], 5)) * l / 2; p[:, 0] *= r; p[:, 1] *= r * flat
    z = d.normalized(); y = (Vector(up) if up is not None else Vector((0, 0, 1))); y = (y - z * y.dot(z)).normalized(); x = y.cross(z); M = np.array(Matrix((x, y, z)).transposed()); put(o, p @ M.T + np.array((a + b) / 2)); o.data.shade_smooth(); o.data.materials.append(m); return o


def lathe(prof, n, m, name='lathe'):
    V, F = [], []; k = len(prof)
    for i in range(n):
        a = i / n * 2 * math.pi; V += [(r * math.cos(a), r * math.sin(a), z) for r, z in prof]
    for i in range(n):
        for j in range(k - 1): a, b = i * k + j, (i + 1) % n * k + j; F.append((a, b, b + 1, a + 1))
    return obj(name, V, F, m)


def smooth_curve(P, n):   # a rounded line through a list of points
    P = np.array(P, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; q = np.linspace(0, t[-1], n); o = np.stack([np.interp(q, t, P[:, i]) for i in range(P.shape[1])], 1)
    for _ in range(int(n / len(P) * 1.2)): o[1:-1] = o[1:-1] * .5 + (o[:-2] + o[2:]) * .25
    return [tuple(x) for x in o]


# ---------------------------------------------------------------- the things themselves (about one unit in radius, z up, the front toward -y)
def basketball():
    o = sphere(8, mat('leather', (.5, .15, .04), .52, bump=[('pebble', 46, .0075), ('noise', 9, .010)], attr='Col')); p = pts(o)
    seam = np.minimum(np.abs(np.arcsin(np.clip(p[:, 0], -1, 1))), np.abs(np.arcsin(np.clip(p[:, 2], -1, 1))))
    for s in (1, -1):   # the two curved channels: rounder than circles, flatter at the middle
        a = np.arccos(np.clip(p[:, 1] * s, -1, 1)); az = np.arctan2(p[:, 2], p[:, 0]); seam = np.minimum(seam, np.abs(a - (.88 + .10 * np.cos(2 * az))))
    w = 1 - ss(.012, .034, seam); put(o, p * (1 - .020 * w)[:, None]); n = np.sin(p[:, 0] * 5 + 1) * np.sin(p[:, 1] * 4) * np.sin(p[:, 2] * 6 + 2); c = np.array([.56, .165, .040]) * (1 + n * .10)[:, None]; k = ss(.35, .75, w)[:, None]; paint(o, c * (1 - k) + np.array([.012, .010, .010]) * k)
    return [o]


def soccer():
    o = sphere(8, mat('panel', (.8, .8, .8), .34, bump=[('pebble', 90, .0016), ('noise', 14, .004)], coat=.35, attr='Col')); p = pts(o); f = (1 + 5 ** .5) / 2; ico = np.array([(0, a, b * f) for a in (1, -1) for b in (1, -1)] + [(a, b * f, 0) for a in (1, -1) for b in (1, -1)] + [(b * f, 0, a) for a in (1, -1) for b in (1, -1)]); ico /= np.linalg.norm(ico[0])
    T = []
    for i in range(12):
        for j in range(i):
            for k in range(j):
                if ico[i] @ ico[j] > .4 and ico[j] @ ico[k] > .4 and ico[i] @ ico[k] > .4: v = ico[i] + ico[j] + ico[k]; T.append(v / np.linalg.norm(v))
    C = np.r_[ico, T]; five = np.arange(len(C)) < 12; D = p @ C.T; D[:, 12:] += .0405; q = np.argsort(-D, 1)[:, :2]; r = np.arange(len(p)); gap = D[r, q[:, 0]] - D[r, q[:, 1]]; w = 1 - ss(.004, .040, gap)
    put(o, p * (1 - .024 * w ** 1.6)[:, None]); blk = five[q[:, 0]][:, None]; c = np.where(blk, [.014, .015, .019], [.80, .80, .79]); s = ss(.6, .98, w)[:, None]; paint(o, c * (1 - s) + np.array([.10, .10, .10]) * s); return [o]


def baseball():
    lea = mat('hide', (.8, .76, .68), .55, bump=[('noise', 26, .006), ('pebble', 130, .0012)], attr='Col'); red = mat('thread', (.42, .012, .016), .6, bump=[('noise', 120, .004)]); o = sphere(8, lea); p = pts(o)
    t = np.linspace(0, 2 * math.pi, 1200, endpoint=False); a, b = 1.0, .0; k = .40; c = np.stack([np.cos(t) * (1 - k) + k * np.cos(3 * t), np.sin(t) * (1 - k) - k * np.sin(3 * t), 2 * math.sqrt(k * (1 - k)) * np.sin(2 * t)], 1); c /= np.linalg.norm(c, axis=1)[:, None]
    from scipy_free import nearest_line
    d = nearest_line(p, c); w = 1 - ss(.006, .030, d); ridge = np.exp(-((d - .075) / .035) ** 2); put(o, p * (1 - .016 * w + .007 * ridge)[:, None]); n = np.sin(p[:, 0] * 7 + 2) * np.sin(p[:, 1] * 5 + 1) * np.sin(p[:, 2] * 6); base = np.array([.80, .765, .69]) * (1 + n * .05)[:, None]; m = ss(.5, 1, w)[:, None]; paint(o, base * (1 - m) + np.array([.30, .25, .20]) * m); L = [o]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[c, c[:1]], axis=0), axis=1))]; at = lambda u: np.array([np.interp(u % s[-1], s, np.r_[c[:, i], c[:1, i]]) for i in range(3)])
    for i in range(108):   # a hundred and eight pairs of stitches, each a V that lies across the seam
        u = i / 108 * s[-1]; q = at(u); q /= np.linalg.norm(q); tg = at(u + .01) - at(u - .01); tg /= np.linalg.norm(tg); sd = np.cross(q, tg)
        for e in (1, -1): a0 = q * .996 - tg * .012; a1 = q + sd * e * .082 + tg * .030; a1 = a1 / np.linalg.norm(a1) * 1.006; L.append(capsule(a0, a1, .0115, red, 5, up=q))
    return L


def football(stripes=True):
    lea = mat('pigskin', (.2, .06, .025), .50, bump=[('pebble', 50, .0070), ('noise', 8, .012)], attr='Col'); wh = mat('lace', (.72, .70, .66), .62, bump=[('noise', 60, .006)]); o = sphere(8, lea); p = pts(o); x = p[:, 0]; L_, R_ = 1.42, .86
    z = np.sign(x) * np.abs(x) ** .92; r = np.sqrt(np.clip(1 - np.abs(x) ** 1.72, 0, 1)); rr = np.hypot(p[:, 1], p[:, 2]) + 1e-9; q = np.stack([z * L_, p[:, 1] / rr * r * R_, p[:, 2] / rr * r * R_], 1); an = np.arctan2(p[:, 2], p[:, 1]); seam = np.min([np.abs((an - k * math.pi / 2 - math.pi / 2 + math.pi) % (2 * math.pi) - math.pi) for k in range(4)], 0) * r * R_
    w = 1 - ss(.004, .026, seam); q[:, 1:] *= (1 - .020 * w)[:, None]; col = np.array([.225, .068, .028]) * (1 + .16 * np.sin(p[:, 0] * 5) * np.sin(p[:, 1] * 6 + 1) * np.sin(p[:, 2] * 5))[:, None]
    if stripes: b = (ss(.700, .706, np.abs(z)) * (1 - ss(.790, .796, np.abs(z))))[:, None]; col = col * (1 - b) + np.array([.74, .73, .70]) * b
    put(o, q); paint(o, col * (1 - .55 * w)[:, None]); L = [o]; h = lambda u: math.sqrt(max(0, 1 - abs(u / L_) ** (1.72 / .92))) * R_
    for i in range(9): u = -.40 + i * .10; z0 = h(u); L.append(capsule((u, -.115, z0 * .985 + .016), (u, .115, z0 * .985 + .016), .026, wh, 8, .75, up=(0, 0, 1)))
    for e in (1, -1):
        for i in range(8): u = -.40 + i * .10; L.append(capsule((u, e * .030, h(u) + .012), (u + .1, e * .030, h(u + .1) + .012), .020, wh, 6))
    return L


def tube(P, r, m, n=12, close=False):   # a round bar along a line
    P = np.array(P); k = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; u = np.cross(T[0], [0, 0, 1.0]); u = u if np.linalg.norm(u) > .1 else np.cross(T[0], [0, 1.0, 0]); V, F = [], []; R = r if hasattr(r, '__len__') else [r] * k
    for i in range(k):
        u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); v = np.cross(T[i], u)
        V += [P[i] + (u * math.cos(a) + v * math.sin(a)) * R[i] for a in np.arange(n) / n * 2 * math.pi]
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)] + [tuple(range(n))[::-1], tuple((k - 1) * n + j for j in range(n))]; return obj('tube', V, F, m)


def puck():
    rub = mat('rubber', (.012, .012, .014), .46, bump=[('noise', 40, .006)]); pr = mat('print', (.70, .05, .42), .42); e = .035
    prof = smooth_curve([(0, .30), (.6, .30), (.955, .30), (.99, .285), (1.0, .25), (1.0, 0), (1.0, -.25), (.99, -.285), (.955, -.30), (.6, -.30), (0, -.30)], 160); o = lathe(prof, 360, rub, 'puck'); p = pts(o); a = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1]); s = ss(.985, .999, r) * (1 - ss(.19, .23, np.abs(p[:, 2]))); kn = np.maximum(np.abs(np.sin(a * 60 + p[:, 2] * 24)), np.abs(np.sin(a * 60 - p[:, 2] * 24))); put(o, p * np.stack([1 - .012 * s * ss(.75, 1, kn)] * 2 + [np.ones(len(p))], 1)); L = [o]
    ring = lathe([(.72, .3005), (.72, .304), (.76, .304), (.76, .3005)], 200, pr, 'ring'); L.append(ring)
    bpy.ops.object.text_add(location=(0, 0, .3005)); t = bpy.context.object; t.data.body = 'BFS'; t.data.align_x = t.data.align_y = 'CENTER'; t.data.size = .62; t.data.extrude = .004; f = 'C:/Windows/Fonts/ariblk.ttf'
    if os.path.exists(f): t.data.font = bpy.data.fonts.load(f)
    bpy.ops.object.convert(target='MESH'); t.data.materials.append(pr); L.append(t)
    # the stick: a taped, curved blade standing behind it, and the shaft going up out of the picture
    tape = mat('tape', (.035, .035, .040), .78, bump=[('noise', 90, .004)]); carbon = mat('carbon', (.020, .021, .026), .22, coat=.8); n, k = 90, 26; V, F = [], []; bx = np.linspace(0, 1, n)
    for sd in (0, 1):
        for i, u in enumerate(bx):
            top = .46 - .10 * u ** 3 - .26 * ss(.86, 1.0, u); bot = -.30 + .22 * ss(.80, 1, u) ** 2
            for j in range(k): v = j / (k - 1); th = .058 * (1 - abs(2 * v - 1) ** 6) ** .5 * (1 - .4 * u) * (1 + .10 * (abs((u * 21) % 1 - .5) < .43)); V.append((-1.75 + 2.75 * u, 1.38 - .42 * u ** 2 + (th if sd else -th), bot + (top - bot) * v))
    I = lambda s, i, j: s * n * k + i * k + j
    for s in (0, 1):
        for i in range(n - 1):
            for j in range(k - 1): q = (I(s, i, j), I(s, i + 1, j), I(s, i + 1, j + 1), I(s, i, j + 1)); F.append(q if s == 0 else q[::-1])
    L.append(obj('blade', V, F, tape)); L.append(tube(smooth_curve([(-1.55, 1.38, .05), (-1.80, 1.38, .30), (-2.25, 1.42, 1.1), (-3.6, 1.6, 3.6)], 60), .10, carbon, 4)); L[-1].data.shade_flat(); return L


def trophy():
    gold = mat('gold', (.86, .52, .13), .17, 1, bump=[('noise', 3, .006)]); dark = mat('base', (.012, .012, .018), .22, coat=1); pl = mat('plate', (.86, .52, .13), .30, 1)
    cup = [(0, -.42), (.10, -.42), (.13, -.36), (.105, -.28), (.10, -.18), (.16, -.10), (.36, .02), (.56, .22), (.66, .50), (.70, .82), (.745, 1.10), (.79, 1.16), (.80, 1.20), (.765, 1.21), (.72, 1.16), (.675, .84), (.63, .52), (.53, .26), (.33, .07), (0, 0)]
    L = [lathe(smooth_curve(cup, 260), 200, gold, 'cup'), lathe(smooth_curve([(0, -.40), (.14, -.40), (.18, -.46), (.30, -.52), (.40, -.60), (.42, -.66), (0, -.66)], 120), 160, gold, 'foot')]
    for i, (r0, z0, z1) in enumerate([(.56, -.66, -.78), (.52, -.78, -1.10), (.62, -1.10, -1.24)]): L.append(lathe([(0, z0), (r0 - .02, z0), (r0, z0 - .02), (r0, z1 + .02), (r0 - .02, z1), (0, z1)], 160, dark, 'plinth')); L[-1].data.shade_flat() if False else None
    for s in (1, -1): L.append(tube(smooth_curve([(s * .72, 0, 1.02), (s * .92, 0, 1.12), (s * 1.10, 0, .98), (s * 1.08, 0, .70), (s * .86, 0, .44), (s * .70, 0, .30), (s * .55, 0, .24)], 90), .044 + .016 * np.sin(np.linspace(0, math.pi, 90)), gold, 20))
    for i in range(16):   # leaves round the bottom of the bowl
        a = i / 16 * 2 * math.pi; r = [(.155, -.098), (.36, .012), (.545, .19), (.615, .33)]; q = smooth_curve([(x * 1.012 * math.cos(a), x * 1.012 * math.sin(a), z) for x, z in r], 24); L.append(tube(q, .030 * np.sin(np.linspace(.35, math.pi, 24)) + .002, gold, 10))
    bpy.ops.object.text_add(location=(0, -.735, .70), rotation=(math.radians(86), 0, 0)); t = bpy.context.object; t.data.body = 'BFS'; t.data.align_x = t.data.align_y = 'CENTER'; t.data.size = .42; t.data.extrude = .03; t.data.bevel_depth = .006; f = 'C:/Windows/Fonts/ariblk.ttf'
    if os.path.exists(f): t.data.font = bpy.data.fonts.load(f)
    bpy.ops.object.convert(target='MESH'); p = pts(t); p2 = np.array([(t.matrix_world @ Vector(v))[:] for v in p]); r = .690 + (-(p2[:, 1]) - .735); a = p2[:, 0] / .70; put(t, np.stack([np.sin(a) * r, -np.cos(a) * r, p2[:, 2]], 1)); t.matrix_world = Matrix(); t.data.materials.append(pl); L.append(t); return L


def worn(glb, names, mats, side=None):   # a piece of a player's own uniform, taken off him, smoothed and made life-like
    bpy.ops.import_scene.gltf(filepath=glb); L = []
    for o in list(S.objects):
        if o.type == 'MESH' and o.name.split('.')[0] in names:
            W = o.matrix_world.copy(); me = o.data.copy(); me.transform(W); k = bpy.data.objects.new('p_' + o.name, me); S.collection.objects.link(k); k['part'] = o.name.split('.')[0]; L.append(k)
    for o in list(S.objects):
        if o not in L: bpy.data.objects.remove(o, do_unlink=True)
    for o in L:
        p = pts(o)
        if side: # only one of a pair
            import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.x * side < 0], context='VERTS'); b.to_mesh(o.data); b.free()
        import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0004); b.to_mesh(o.data); b.free(); o.data.materials.clear(); o.data.materials.append(mats[o['part']]); o.data.shade_smooth()
        for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); o.select_set(False)
    P = np.concatenate([pts(o) for o in L]); c = (P.max(0) + P.min(0)) / 2; k = 2.1 / (P.max(0) - P.min(0)).max()
    for o in L: put(o, (pts(o) - c) * k)
    return L


def helmet():
    sh = mat('shell', (.62, .02, .30), .20, coat=1, attr='Col'); L = worn(HERE + '/assets3d/pro_football.glb', ('helmet', 'mask'), {'helmet': sh, 'mask': mat('steel', (.62, .64, .68), .24, .95)})
    for o in L:
        if o['part'] == 'helmet': p = pts(o); n = np.empty(len(p) * 3, np.float32); o.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3); inn = (np.sum(n * p, 1) / np.maximum(np.linalg.norm(p, axis=1), 1e-6)) < .1; x = np.abs(p[:, 0]); st = (x < .07)[:, None]; e = ((x >= .07) & (x < .11))[:, None]; c = np.where(st, [.78, .78, .80], np.where(e, [.012, .30, .38], [.36, .012, .17])); c[inn] = [.02, .02, .024]; paint(o, c)
    return L


def glove():
    lea = mat('glove', (.46, .012, .018), .30, bump=[('noise', 60, .010), ('noise', 12, .030)], coat=.6); L = worn(HERE + '/assets3d/pro_boxing.glb', ('glove', 'cuff'), {'glove': lea, 'cuff': mat('cuff', (.72, .70, .67), .5, bump=[('noise', 40, .014)], coat=.2)}, side=1); return L


# nearest distance from points to a closed line of points, without scipy (Blender's Python has none)
import types; sf = types.ModuleType('scipy_free')
def nearest_line(p, c, cut=60000):
    from mathutils.kdtree import KDTree
    t = KDTree(len(c)); [t.insert(tuple(v), i) for i, v in enumerate(c)]; t.balance(); return np.array([t.find(tuple(v))[2] for v in p])
sf.nearest_line = nearest_line; sys.modules['scipy_free'] = sf

POSE = {'basketball': (18, -14, 24), 'soccer': (12, 8, 18), 'baseball': (20, -20, 38), 'football': (-26, -26, 28), 'puck': (0, 0, -24), 'trophy': (0, 0, -10), 'helmet': (0, 0, 34), 'glove': (0, -62, 28)}
L = globals()[NAME](); root = bpy.data.objects.new('root', None); S.collection.objects.link(root)
for o in L: o.parent = root
print(NAME, sum(len(o.data.vertices) for o in L), 'points', flush=True)


def light(kind, loc, power, size, col, at=(0, 0, 0), sy=None):
    d = bpy.data.lights.new('l', kind); d.energy = power; d.color = col; d.size = size
    if sy: d.shape = 'RECTANGLE'; d.size_y = sy
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); return o


def gpu():
    S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences
    for k in ('OPTIX', 'CUDA'):
        try:
            pr.compute_device_type = k; pr.get_devices()
            for d in pr.devices: d.use = d.type == k
            S.cycles.device = 'GPU'; return
        except Exception: pass


gpu()
if WHAT != 'model':
    root.rotation_euler = Euler([math.radians(a) for a in POSE[NAME]])
    # stadium light: banks of small lamps high on both sides, a soft key, and BFS pink and cyan along the edges
    for sx in (1, -1):
        for i in range(4):
            for j in range(2): light('AREA', (sx * (3.4 + i * .55), -1.6 + i * .5, 4.6 + j * .6), 60, .34, (1, .96, .90))
    light('AREA', (-2.5, -6, 3.2), 170, 3.2, (1, .97, .93)); light('AREA', (4.4, 2.6, .6), 420, 1.2, (1, .16, .66), sy=4); light('AREA', (-4.4, 2.8, .4), 330, 1.2, (.08, .72, 1), sy=4); light('AREA', (0, 5, 4), 160, 2, (.8, .9, 1))
    S.world.use_nodes = True; bg = S.world.node_tree.nodes.get('Background') or S.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (.020, .026, .052, 1); bg.inputs[1].default_value = 1
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 85; cam.location = (0, -8.6, 1.15 if NAME == 'puck' else .55); at = Vector((0, 0, .15 if NAME in ('trophy', 'puck') else 0)); cam.location.z = 3.0 if NAME == 'puck' else cam.location.z
    cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (at - cam.location).length - .8; cam.data.dof.aperture_fstop = 1.6
    S.render.resolution_x = 1120; S.render.resolution_y = 1120; S.render.film_transparent = True; S.cycles.samples = 200; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Punchy'; S.view_settings.exposure = .35
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = os.path.join(OUT, NAME + '.png'); bpy.ops.render.render(write_still=True); root.rotation_euler = (0, 0, 0)
if WHAT != 'still':
    bpy.context.view_layer.update(); S.cycles.samples = 24; S.cycles.use_denoising = False
    if NAME == 'trophy':   # metal needs no pictures, only its shape
        for o in L:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, {'cup': 5200, 'foot': 1500, 'plinth': 640}.get(o.name.split('.')[0], 700 if o.name.startswith('tube') else 2600) / max(1, sum(len(f.vertices) - 2 for f in o.data.polygons)))
        for m in bpy.data.materials:
            for n in list(m.node_tree.nodes) if m.node_tree else []:
                if n.type == 'BUMP': m.node_tree.nodes.remove(n)
        low = L
    else:
        # one simple shape under all of it, with one picture each for colour, surface and shine
        if NAME in ('basketball', 'soccer', 'baseball', 'football'):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=72, ring_count=40, radius=1); low = bpy.context.object; p = pts(low)
            if NAME == 'football': x = p[:, 2]; r = np.sqrt(np.clip(1 - np.abs(x) ** 1.72, 0, 1)); rr = np.hypot(p[:, 0], p[:, 1]) + 1e-9; put(low, np.stack([np.sign(x) * np.abs(x) ** .92 * 1.42, p[:, 1] / rr * r * .86, -p[:, 0] / rr * r * .86], 1))
            low.data.shade_smooth()
        else:
            for o in bpy.context.selected_objects: o.select_set(False)
            C = []
            for o in L:
                k = o.copy(); k.data = o.data.copy(); S.collection.objects.link(k); C.append(k)
            for k in C: k.parent = None; k.select_set(True)
            bpy.context.view_layer.objects.active = C[0]; bpy.ops.object.join(); low = bpy.context.object; m = low.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 9000 / sum(len(f.vertices) - 2 for f in low.data.polygons)); bpy.ops.object.modifier_apply(modifier='d'); low.data.materials.clear()
            for a in list(low.data.color_attributes): low.data.color_attributes.remove(a)
            while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
            low.data.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
        low.name = NAME; low.data.materials.clear(); M = bpy.data.materials.new('baked'); M.use_nodes = True; low.data.materials.append(M); N = M.node_tree.nodes; K = M.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); W = 1024; im = {}
        for k, sp in (('col', 'sRGB'), ('nor', 'Non-Color'), ('rgh', 'Non-Color')): im[k] = N.new('ShaderNodeTexImage'); im[k].image = bpy.data.images.new(NAME + '_' + k, W, W if NAME in ('puck', 'helmet', 'glove') else W // 2); im[k].image.colorspace_settings.name = sp
        S.render.bake.use_selected_to_active = True; S.render.bake.cage_extrusion = .10; S.render.bake.max_ray_distance = .22; S.render.bake.margin = 8; S.render.bake.use_pass_direct = S.render.bake.use_pass_indirect = False
        met = {}   # (a metal has no plain colour of its own to bake)
        for m in bpy.data.materials:
            q = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
            if q and m is not M: met[m.name] = q.inputs['Metallic'].default_value; q.inputs['Metallic'].default_value = 0
        for o in bpy.context.selected_objects: o.select_set(False)
        for o in L: o.select_set(True)
        low.select_set(True); bpy.context.view_layer.objects.active = low
        for k, t in (('col', 'DIFFUSE'), ('nor', 'NORMAL'), ('rgh', 'ROUGHNESS')): N.active = im[k]; bpy.ops.object.bake(type=t, pass_filter={'COLOR'} if t == 'DIFFUSE' else set())
        K.new(im['col'].outputs[0], b.inputs['Base Color']); nm = N.new('ShaderNodeNormalMap'); K.new(im['nor'].outputs[0], nm.inputs['Color']); K.new(nm.outputs[0], b.inputs['Normal']); K.new(im['rgh'].outputs[0], b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = {'soccer': .35, 'helmet': 1, 'glove': .6}.get(NAME, 0); b.inputs['Coat Roughness'].default_value = .12
        for i in im.values(): i.image.pack()
        low = [low]
    for o in S.objects: o.select_set(o in low)
    for o in low: o.parent = None
    bpy.context.view_layer.objects.active = low[0]; bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, NAME + '.glb'), use_selection=True, export_format='GLB', export_apply=True, export_image_format='WEBP', export_image_quality=82, export_yup=True, export_animations=False, export_skins=False, export_morph=False)
print(NAME, 'done', flush=True)
