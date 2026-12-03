import bpy, math, sys
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
CONCEPT, OUT, SIZE, SAMPLES = args[0], args[1], int(args[2]), int(args[3])

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1,)

def mat(name, color, rough=0.3, coat=0.0, metal=0.0, sheen=0.0, aniso=0.0, bump=0.0):
    m = bpy.data.materials.new(name)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Anisotropic'].default_value = aniso
    if bump:
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60; n.inputs['Detail'].default_value = 6
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
        nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def obj_mat(ob, m):
    ob.data.materials.clear(); ob.data.materials.append(m)

def curve(name, pts, cyclic, radius, m, fill2d=False, extrude=0.0, res=12):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D' if fill2d else '3D'
    if fill2d: cu.fill_mode = 'BOTH'
    cu.bevel_depth = radius; cu.bevel_resolution = res; cu.extrude = extrude; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (q[0], q[1], q[2], 1) if len(q) == 3 else (q[0], 0, q[1], 1)
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu); sc.collection.objects.link(ob); obj_mat(ob, m)
    return ob

def rounded(corners, radii, n=24):
    out = []; k = len(corners)
    for i in range(k):
        p = Vector(corners[i]); a = Vector(corners[i - 1]); b = Vector(corners[(i + 1) % k])
        u = (a - p).normalized(); v = (b - p).normalized()
        ang = math.acos(max(-1, min(1, u.dot(v)))); r = radii[i] if isinstance(radii, list) else radii
        d = r / math.tan(ang / 2); s, e = p + u * d, p + v * d
        c = p + (u + v).normalized() * (r / math.sin(ang / 2))
        a0 = math.atan2(s.y - c.y, s.x - c.x); a1 = math.atan2(e.y - c.y, e.x - c.x)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [(c.x + r * math.cos(a0 + da * j / n), c.y + r * math.sin(a0 + da * j / n)) for j in range(n + 1)]
    return out

def hook_pts(H, r, bottom, start=-35, end=200):
    pts = [(r * math.cos(math.radians(start + (end - start) * i / 60)), H + r * math.sin(math.radians(start + (end - start) * i / 60))) for i in range(61)]
    P = Vector(pts[-1]); d = Vector((-math.sin(math.radians(end)), math.cos(math.radians(end))))
    Q = Vector((0, H - 1.25 * r)); C1 = P + d * 0.45 * r; C2 = Q + Vector((0, 0.45 * r))
    for i in range(1, 25):
        s = i / 24; q = (1-s)**3*P + 3*(1-s)**2*s*C1 + 3*(1-s)*s*s*C2 + s**3*Q; pts.append((q.x, q.y))
    pts += [(0, Q.y + (bottom - Q.y) * i / 8) for i in range(1, 9)]
    return pts

def hanger(m_body, m_hook, A=0.5, W=1.8, B=-0.62, T=0.075, H=1.42, r=0.33, xoff=0):
    body = [(x + xoff, z) for x, z in rounded([(0, A), (-W, B), (W, B)], [0.18, 0.17, 0.17], 40)]
    o1 = curve('Body', body, True, T, m_body)
    o2 = curve('Hook', [(x + xoff, z) for x, z in hook_pts(H, r, A - 0.06)], False, T * 0.92, m_hook)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=T * 1.75, depth=0.3, location=(xoff, 0, A + 0.13))
    c = bpy.context.object; obj_mat(c, m_body); b = c.modifiers.new('b', 'BEVEL'); b.width = 0.035; b.segments = 5
    bpy.ops.object.shade_smooth()
    return [o1, o2, c]

def backdrop(color, y=0.45, rough=0.85):
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, y, 0), rotation=(math.radians(90), 0, 0))
    obj_mat(bpy.context.object, mat('Backdrop', color, rough))

def light(name, loc, energy, size, color='#ffffff', target=(0, 0, 0.2)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.size = size; l.color = lin(color)[:3]
    o = bpy.data.objects.new(name, l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False

def studio(key=700, rim='#ffb489', rimE=400, fill=140):
    light('Key', (-3.0, -4.5, 4.0), key, 2.6, '#fff3e4')
    light('Rim', (3.5, 1.2, 2.5), rimE, 2.0, rim)
    light('Fill', (2.5, -5, -1.5), fill, 5, '#e8ecff')

def camera(dist=11.2, z=0.3, lens=85, rx=90, x=0, rz=0):
    cd = bpy.data.cameras.new('Cam'); cd.lens = lens
    cam = bpy.data.objects.new('Cam', cd); sc.collection.objects.link(cam)
    cam.location = (x, -dist, z); cam.rotation_euler = (math.radians(rx), 0, math.radians(rz)); sc.camera = cam

def group(objs, rot=(0, 0, 0), loc=(0, 0, 0), scale=1):
    bpy.ops.object.empty_add(location=(0, 0, 0)); rig = bpy.context.object
    for o in objs: o.parent = rig
    rig.rotation_euler = tuple(math.radians(a) for a in rot); rig.location = loc; rig.scale = (scale,) * 3
    return rig

world_color = '#15120f'


def emit(name, color, strength):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Emission Color'].default_value = lin(color)
    b.inputs['Emission Strength'].default_value = strength
    return m

def glass(name, color='#ffffff', ior=1.45):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Transmission Weight'].default_value = 1
    b.inputs['Roughness'].default_value = 0.02; b.inputs['IOR'].default_value = ior
    return m

def box(name, loc, dims, m, bevel=0.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = bevel; bv.segments = 4
    obj_mat(o, m); return o

def star(name, loc, R, m, rot=0):
    pts = [((R if k % 2 == 0 else R * 0.22) * math.cos(math.radians(k * 45 + rot)), (R if k % 2 == 0 else R * 0.22) * math.sin(math.radians(k * 45 + rot))) for k in range(8)]
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = 0.02; cu.bevel_depth = 0.015
    sp = cu.splines.new('POLY'); sp.points.add(7)
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); obj_mat(o, m)
    o.rotation_euler = (math.radians(90), 0, 0); o.location = loc
    return o

def meshes():
    return [o for o in sc.objects if o.type in {'MESH', 'CURVE'} and not o.hide_render and o.name != 'Plane']

C = CONCEPT
if C == 'heart':
    # The hanger's body bent into a heart: love what you already own.
    world_color = '#f6e1da'
    pink = mat('Blush', '#e0675a', 0.18, coat=1); brass = mat('Brass', '#d8b274', 0.2, metal=1)
    s = 0.095
    pts = [(s * 16 * math.sin(t) ** 3, s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) - 0.45)
           for t in [2 * math.pi * i / 240 for i in range(240)]]
    h = curve('Heart', pts, True, 0.1, pink)
    k = curve('Hook', hook_pts(0.95, 0.3, 5 * s - 0.45 + 0.02), False, 0.075, brass)
    group([h, k], rot=(4, 0, -12), loc=(0, 0, -0.05))
    backdrop('#f5dcd3', y=0.5); studio(key=800, rim='#ffd0c0', rimE=420, fill=170); camera(dist=11.0, z=0.1)

elif C == 'sparkle':
    # A hanger with three stars: the AI stylist in one picture.
    world_color = '#141a30'
    cream = mat('Cream', '#f3e9d7', 0.16, coat=1); brass = mat('Brass', '#d4ae72', 0.22, metal=1)
    gold = emit('Star', '#ffd38a', 9)
    objs = hanger(cream, brass, xoff=-0.25)
    objs += [star('S1', (1.35, -0.05, 1.35), 0.42, gold), star('S2', (1.95, -0.05, 0.7), 0.22, gold), star('S3', (1.05, -0.05, 0.62), 0.14, gold)]
    group(objs, rot=(4, 0, -10), loc=(-0.15, 0, -0.15))
    backdrop('#1a2240', y=0.5); light('Key', (-3, -4.5, 4), 650, 2.6, '#fff1e0'); light('Rim', (3.5, 1.2, 2.5), 350, 2, '#9db6ff'); light('Fill', (2.5, -5, -1.5), 90, 5, '#ffe2c0')
    camera(dist=11.6, z=0.2)

elif C == 'wardrobe':
    # A little armoire with its doors open and a warm light inside.
    world_color = '#d3dccd'
    wood = mat('Wood', '#f1e4cf', 0.3, coat=0.6); inside = mat('Inside', '#c9603a', 0.6); brass = mat('Brass', '#d4ae72', 0.2, metal=1)
    W, H, D = 2.0, 2.5, 0.9; t = 0.08
    parts = [box('Back', (0, D / 2, 0), (W, t, H), inside, 0.01), box('L', (-W / 2, 0, 0), (t, D, H), wood), box('R', (W / 2, 0, 0), (t, D, H), wood),
             box('Top', (0, 0, H / 2), (W + 0.16, D + 0.12, t * 1.6), wood), box('Bot', (0, 0, -H / 2), (W + 0.16, D + 0.12, t * 1.6), wood)]
    for sgn in (-1, 1):
        a = math.radians(58); hx, hy = sgn * W / 2, -D / 2
        dx, dy = -sgn * math.cos(a), -math.sin(a)
        d = box('Door', (hx + dx * W / 4, hy + dy * W / 4, 0), (W / 2 - 0.02, 0.07, H - 0.08), wood, rot=(0, 0, math.atan2(dy, dx)))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.07, location=(hx + dx * (W / 2 - 0.15) - 0.06 * math.sin(a) * 0, hy + dy * (W / 2 - 0.15) - 0.07, 0))
        bpy.ops.object.shade_smooth(); obj_mat(bpy.context.object, brass); parts += [d, bpy.context.object]
    bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=W - 0.1, location=(0, 0.05, 0.85), rotation=(0, math.radians(90), 0))
    obj_mat(bpy.context.object, brass); bpy.ops.object.shade_smooth(); parts.append(bpy.context.object)
    cream = mat('Cream', '#fbf5ea', 0.2, coat=1); sage = mat('Sage', '#93a98a', 0.3, coat=0.5)
    for i, (xo, m) in enumerate([(-0.45, cream), (0.0, sage), (0.45, cream)]):
        hs = hanger(m, brass, xoff=0)
        g = group(hs, loc=(xo, 0.05 + i * 0.02, 0.85 - 1.62 * 0.3 + 0.03), scale=0.3, rot=(0, 0, 25)); parts.append(g)
    l = bpy.data.lights.new('In', 'POINT'); l.energy = 60; l.color = lin('#ffb070')[:3]; l.shadow_soft_size = 0.3
    lo = bpy.data.objects.new('In', l); lo.location = (0, 0.0, 1.0); sc.collection.objects.link(lo)
    group([o for o in parts], rot=(0, 0, -14), loc=(0, 0.6, -0.15))
    backdrop('#d3ddcc', y=2.0); studio(key=700, rim='#fff2dc', rimE=350, fill=170); camera(dist=9.6, z=1.0, rx=84.5)

elif C == 'bag':
    # A shopping bag whose handle is a hanger hook: shopping and wardrobe together.
    world_color = '#d8e2ec'
    paper = mat('Paper', '#c9603a', 0.65, sheen=0.2, bump=0.05); cream = mat('Cream', '#fbf5ea', 0.2, coat=1)
    b = box('Bag', (0, 0, -0.5), (1.75, 0.8, 2.1), paper, 0.02)
    for x in (-0.8, 0.8):
        box('Gusset', (x * 1.0, 0, -0.5), (0.02, 0.6, 2.06), mat('Crease', '#b4512f', 0.6), 0)
    fold = box('Fold', (0, -0.41, 0.4), (1.75, 0.02, 0.2), mat('Fold', '#b5512f', 0.6), 0.01)
    k = curve('Hook', [(x, 0.0, z) for x, z in hook_pts(1.3, 0.42, 0.55)], False, 0.09, cream)
    tag = box('Tag', (0.45, -0.42, -0.6), (0.55, 0.02, 0.55), cream, 0.02)
    hh = curve('Mini', [(x * 0.22 + 0.45, -0.45, z * 0.22 - 0.67) for x, z in rounded([(0, 0.5), (-1.8, -0.62), (1.8, -0.62)], [0.18, 0.17, 0.17], 12)], True, 0.022, paper)
    group(meshes(), rot=(0, 0, -32), loc=(0, 0, -0.1))
    backdrop('#d6e1ec', y=1.4); studio(key=850, rim='#ffffff', rimE=380, fill=180); camera(dist=11.6, z=0.35, rx=89)

elif C == 'mirror':
    # An arched full-length mirror: see the outfit on you before you wear it.
    world_color = '#e6dcf0'
    gold = mat('Gold', '#e2bd7c', 0.16, metal=1); mir = mat('Mirror', '#cdbfe6', 0.12, coat=1)
    w, h = 0.95, 1.7
    arch = [(w, -h)] + [(w * math.cos(math.radians(a)), h * 0.35 + w * math.sin(math.radians(a))) for a in range(0, 181, 3)] + [(-w, -h)]
    fr = curve('Frame', arch, True, 0.1, gold)
    cu = bpy.data.curves.new('Glass', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    sp = cu.splines.new('POLY'); sp.points.add(len(arch) - 1)
    for p, (x, y) in zip(sp.points, arch): p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True; g = bpy.data.objects.new('Glass', cu); sc.collection.objects.link(g); obj_mat(g, mir)
    g.rotation_euler = (math.radians(90), 0, 0); g.location = (0, 0.03, 0)
    sp1 = star('S1', (0.55, -0.12, 0.95), 0.3, emit('Spark', '#fff6e6', 6)); sp2 = star('S2', (0.25, -0.12, 0.55), 0.13, emit('Spark2', '#fff6e6', 6))
    for nm, loc, col in [('Peach', (-2.5, -8, 2.5), '#ff9e7a'), ('Lilac', (2.5, -8, -1.5), '#9d8cff')]:
        bpy.ops.mesh.primitive_plane_add(size=5, location=loc, rotation=(math.radians(90), 0, 0)); bpy.context.object.data.materials.append(emit(nm, col, 3))
        bpy.context.object.visible_camera = False
    group([fr, g, sp1, sp2], rot=(0, 0, -14), loc=(0, 0, 0.05))
    backdrop('#e7dcf1', y=0.6); studio(key=700, rim='#ffe0d0', rimE=350, fill=150); camera(dist=11.4, z=0.1)

elif C == 'spool':
    # A spool of thread whose loose end curls up into a hanger hook.
    world_color = '#efe5d6'
    wood = mat('Wood', '#e0bd8f', 0.45, bump=0.05); thread = mat('Thread', '#c9603a', 0.55, sheen=0.6)
    nt = thread.node_tree; b = nt.nodes['Principled BSDF']
    wv = nt.nodes.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 40
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35
    nt.links.new(wv.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    parts = []
    for z in (-1.0, 0.55):
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.95, depth=0.18, location=(0, 0, z)); o = bpy.context.object
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.05; bv.segments = 5; obj_mat(o, wood); bpy.ops.object.shade_smooth(); parts.append(o)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.72, depth=1.38, location=(0, 0, -0.225)); o = bpy.context.object; obj_mat(o, thread); bpy.ops.object.shade_smooth(); parts.append(o)
    end = [(0.72 * math.cos(math.radians(a)), 0.72 * math.sin(math.radians(a)) - 0.0, 0.4) for a in range(-110, -60, 5)]
    rise = [(x, -0.3, z) for x, z in reversed(hook_pts(1.35, 0.33, 0.62))]
    path = end + [(0.2, -0.6, 0.55)] + [(p[0] + 0.15 * (1 - i / len(rise)), p[1], p[2]) for i, p in enumerate(reversed(rise))][::-1]
    th = curve('End', [(-0.25, -0.69, 0.4), (-0.05, -0.75, 0.55), (0.02, -0.6, 0.72)] + [(x, -0.3 - 0.3 * max(0, 1 - (z - 0.62) / 1.2), z) for x, z in reversed(hook_pts(1.35, 0.33, 0.62))][::-1][::-1], False, 0.04, thread)
    parts.append(th)
    group(parts, rot=(0, 0, -15), loc=(0, 0, -0.1))
    backdrop('#efe4d4', y=1.4); studio(key=850, rim='#ffd7b8', rimE=380, fill=170); camera(dist=11.2, z=1.4, rx=83)

elif C == 'origami':
    # A folded-paper hanger: low-poly facets, crisp and modern.
    world_color = '#dde7f1'
    paper = mat('Paper', '#e46c4b', 0.7, sheen=0.1); paper2 = mat('Paper2', '#2f4a7a', 0.7)
    def prism(name, pts, w, h, m):
        verts, faces = [], []
        for i, (x, z) in enumerate(pts):
            a = Vector(pts[max(i - 1, 0)]); b = Vector(pts[min(i + 1, len(pts) - 1)]); d = (b - a).normalized(); n = Vector((-d.y, d.x))
            verts += [(x + n.x * w / 2, 0, z + n.y * w / 2), (x - n.x * w / 2, 0, z - n.y * w / 2), (x, -h, z)]
        for i in range(len(pts) - 1):
            a, b = 3 * i, 3 * i + 3
            faces += [(a, b, b + 2, a + 2), (a + 1, a + 2, b + 2, b + 1), (a, a + 1, b + 1, b)]
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); obj_mat(o, m); return o
    A, W, B = 0.5, 1.85, -0.62
    tri = [(0, A), (-W, B), (W, B), (0, A)]
    o1 = prism('Tri', tri, 0.3, 0.16, paper)
    hk = [(r * math.cos(math.radians(a)), 1.42 + 0.36 * math.sin(math.radians(a))) for a, r in [(-30, 0.36), (40, 0.36), (110, 0.36), (180, 0.36), (240, 0.36)]] + [(0, 0.95), (0, A)]
    o2 = prism('Hook', hk, 0.16, 0.1, paper2)
    group([o1, o2], rot=(6, 0, -16), loc=(0, 0, -0.2))
    backdrop('#dce6f1', y=0.45); studio(key=950, rim='#ffffff', rimE=300, fill=120); camera(dist=11.4, z=0.25)

elif C == 'neon':
    # A neon-sign hanger glowing on a dark wall: night-out energy.
    world_color = '#0d0b12'
    pink = emit('Neon', '#ff4f8b', 14); orange = emit('Neon2', '#ffa24a', 12)
    body = [(x, z) for x, z in rounded([(0, 0.5), (-1.8, -0.62), (1.8, -0.62)], [0.18, 0.17, 0.17], 40)]
    o1 = curve('Body', body, True, 0.055, pink)
    o2 = curve('Hook', hook_pts(1.42, 0.33, 0.44), False, 0.055, orange)
    clip = mat('Clip', '#bbbbbb', 0.3, metal=1); cl = []
    for x, z in [(-1.2, -0.62), (1.2, -0.62), (0, 0.7)]:
        cl.append(box('Clip', (x, 0.06, z), (0.07, 0.12, 0.16), clip, 0.01))
    group([o1, o2] + cl, rot=(0, 0, -6), loc=(0, 0, -0.1))
    wall = mat('Wall', '#2a2430', 0.9, bump=0.4)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0.2, 0), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, wall)
    light('Key', (-3, -5, 3), 40, 4, '#8f86ff'); camera(dist=10.8, z=0.25)

elif C == 'peg':
    # A wooden clothes peg holding a scrap of fabric: handmade, warm, simple.
    world_color = '#cfe3dc'
    wood = mat('Wood', '#e2bf8e', 0.5, bump=0.06); steel = mat('Steel', '#d9d9d9', 0.15, metal=1)
    fab = mat('Fabric', '#c9603a', 0.7, sheen=0.8, bump=0.1)
    parts = []
    for sgn in (-1, 1):
        o = box('Half', (sgn * 0.2, 0, 0.35), (0.34, 0.32, 3.0), wood, 0.08, rot=(0, math.radians(-sgn * 3), 0)); parts.append(o)
    pts = [(-0.42 + 0.84 * (t / (10 * math.pi)), 0.2 * math.cos(t), 0.55 + 0.2 * math.sin(t)) for t in [10 * math.pi * i / 300 for i in range(301)]]
    parts.append(curve('Spring', pts, False, 0.028, steel))
    verts, faces = [], []; nu, nv = 30, 40
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu; x = (u - 0.5) * 1.9; z = -1.0 - v * 1.3
            verts.append((x + 0.05 * math.sin(v * 5), 0.08 * math.sin(u * 10 + v * 3) * v, z + 0.12 * math.sin(u * 6) * v))
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i; faces.append((k, k + 1, k + nu + 2, k + nu + 1))
    me = bpy.data.meshes.new('Fab'); me.from_pydata(verts, [], faces); fo = bpy.data.objects.new('Fab', me); sc.collection.objects.link(fo)
    fo.modifiers.new('s', 'SOLIDIFY').thickness = 0.02; fo.modifiers.new('ss', 'SUBSURF').levels = 2
    for p in me.polygons: p.use_smooth = True
    obj_mat(fo, fab); parts.append(fo)
    group(parts, rot=(0, 0, -18), loc=(0, 0, 0.35), scale=0.85)
    backdrop('#cfe3dc', y=0.6); studio(key=850, rim='#fff0d8', rimE=380, fill=170); camera(dist=11.2, z=0.1)

elif C == 'lens':
    # A magnifying glass over a hanger: search stores, find the piece.
    world_color = '#c9603a'
    cream = mat('Cream', '#f6eee0', 0.18, coat=1); gold = mat('Gold', '#e8c487', 0.18, metal=1); handle = mat('Handle', '#2a211c', 0.35, coat=0.7)
    hs = hanger(cream, cream); group(hs, loc=(-0.15, 0.35, 0.0), scale=0.78)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.95, minor_radius=0.1, major_segments=128, minor_segments=24, location=(-0.35, -0.6, 0.35), rotation=(math.radians(90), 0, 0))
    ring = bpy.context.object; obj_mat(ring, gold); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1, location=(-0.35, -0.6, 0.35)); ln = bpy.context.object
    ln.scale = (0.93, 0.12, 0.93); bpy.ops.object.shade_smooth(); obj_mat(ln, glass('Lens'))
    a = math.radians(-45); cx, cz = -0.35 + 1.55 * math.cos(a), 0.35 + 1.55 * math.sin(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.13, depth=1.1, location=(cx, -0.6, cz), rotation=(0, math.radians(45), 0))
    hd = bpy.context.object; bv = hd.modifiers.new('b', 'BEVEL'); bv.width = 0.05; bv.segments = 5; obj_mat(hd, handle); bpy.ops.object.shade_smooth()
    cx2, cz2 = -0.35 + 1.0 * math.cos(a), 0.35 + 1.0 * math.sin(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.1, depth=0.2, location=(cx2, -0.6, cz2), rotation=(0, math.radians(45), 0))
    obj_mat(bpy.context.object, gold); bpy.ops.object.shade_smooth()
    backdrop('#c75e39', y=1.0); studio(key=850, rim='#ffe3c8', rimE=420, fill=160); camera(dist=11.6, z=0.1)

w = bpy.data.worlds.new('W'); sc.world = w
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin(world_color)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
