# Five logo concepts for Hanger, rendered in Blender (bpy 5.3).
# Usage: python concepts.py -- monogram|rack|button|tee|scarf OUT.png SIZE SAMPLES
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

# ---------------------------------------------------------------- concepts
if CONCEPT == 'scarf':
    # A silk scarf draped over the hanger bar, simulated as real cloth.
    world_color = '#e9dccb'
    cream = mat('Cream', '#f6efe3', 0.16, coat=1); brass = mat('Brass', '#d4ae72', 0.22, metal=1)
    silk = mat('Silk', '#c4532f', 0.32, sheen=0.6, aniso=0.5)
    objs = hanger(cream, brass)
    for o in objs[:1]:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.select_all(action='DESELECT')
    # A hand-shaped silk scarf over the bottom bar: front and back panels with soft folds.
    B, T = -0.62, 0.075; R = T + 0.018; x0, w = 0.55, 0.95
    nu, nv = 40, 140
    verts, faces = [], []
    def pt(u, v):
        x = x0 + (u - 0.5) * w
        # v in [-1, 1]: -1 end of back panel, 0 top of bar, 1 end of front panel
        L = 1.9 if v > 0 else 1.2
        side = -1 if v > 0 else 1
        av = abs(v)
        wrap = 0.12
        if av < wrap:
            th = (av / wrap) * math.pi / 2
            y = side * R * math.sin(th); z = B + R * math.cos(th); depth = 0
        else:
            d = (av - wrap) / (1 - wrap) * L
            y = side * R; z = B - d; depth = d
        fold = 0.07 * math.sin(u * 13 + depth * 1.4) * min(1, depth * 1.2) + 0.03 * math.sin(u * 29) * min(1, depth)
        y += side * fold
        x += 0.06 * depth * (u - 0.5) + 0.05 * math.sin(depth * 2.1)  # flares and sways
        if v > 0 and av >= wrap: z += 0.25 * (u - 0.5) * min(1, depth / 1.9) * 1.2  # angled hem
        return (x, y, z)
    for j in range(nv + 1):
        v = -1 + 2 * j / nv
        for i in range(nu + 1): verts.append(pt(i / nu, v))
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i; faces.append((k, k + 1, k + nu + 2, k + nu + 1))
    me = bpy.data.meshes.new('Scarf'); me.from_pydata(verts, [], faces)
    cl = bpy.data.objects.new('Scarf', me); sc.collection.objects.link(cl)
    so = cl.modifiers.new('s', 'SOLIDIFY'); so.thickness = 0.012
    ss = cl.modifiers.new('ss', 'SUBSURF'); ss.levels = 1; ss.render_levels = 2
    for p in me.polygons: p.use_smooth = True
    obj_mat(cl, silk)
    backdrop('#ead9c4', y=1.6)
    group(objs + [cl], rot=(4, 0, -18), loc=(0, 0, 0.3))
    light('Key', (-3.5, -4.5, 4.5), 900, 3, '#fff6ea'); light('Rim', (3.5, 2.5, 2.5), 500, 2.5, '#ffd2b0'); light('Fill', (3, -5, -1), 160, 5)
    camera(dist=13.2, z=-0.2, lens=85, rx=90)

elif CONCEPT == 'monogram':
    # An "H" whose crossbar grows a hanger hook: the name and the object in one mark.
    world_color = '#0f2a22'
    gold = mat('Gold', '#e6bf7a', 0.18, metal=1)
    T = 0.16
    legs = [curve('L', [(-0.85, -1.1), (-0.85, 0.95)], False, T, gold), curve('R', [(0.85, -1.1), (0.85, 0.95)], False, T, gold),
            curve('X', [(-0.85, -0.12), (0.85, -0.12)], False, T * 0.85, gold)]
    hk = curve('Hook', hook_pts(1.05, 0.44, -0.12, start=-40, end=200), False, T * 0.62, gold)
    caps = []
    for x, z, rr in [(-0.85, -1.1, T), (-0.85, 0.95, T), (0.85, -1.1, T), (0.85, 0.95, T)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=rr, location=(x, 0, z)); bpy.ops.object.shade_smooth()
        obj_mat(bpy.context.object, gold); caps.append(bpy.context.object)
    a = 1.05 + 0.44 * math.cos(math.radians(-40))
    group(legs + [hk] + caps, rot=(0, 0, -9), loc=(0, 0, -0.15))
    backdrop('#123a2e', y=0.6, rough=0.95)
    light('Key', (-3.0, -4.5, 4.0), 700, 2.2, '#fff1dc'); light('Rim', (3.5, 1.5, 2.5), 600, 2, '#9fffd8'); light('Fill', (2.5, -5, -1.5), 120, 5, '#ffe3c0')
    light('Glow', (0, 0.3, 0.2), 30, 3.5, '#3ad49a', target=(0, 3, 0.2))
    camera(dist=10.5, z=0.25)

elif CONCEPT == 'rack':
    # Three hangers on a rail, seen at an angle: a whole wardrobe in one glance.
    world_color = '#f1d9cf'
    cols = [('#f4ecdf', 'Cream'), ('#c9603a', 'Clay'), ('#93a98a', 'Sage')]
    chrome = mat('Chrome', '#e9e9ea', 0.08, metal=1)
    allo = []
    for i, (c, n) in enumerate(cols):
        m = mat(n, c, 0.2, coat=1)
        os_ = hanger(m, chrome)
        rig = group(os_, rot=(0, 0, 0), loc=(0, i * 0.8, 0))
        allo.append(rig)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.06, depth=3.6, location=(0, 0.8, 1.42 + 0.33 - 0.07 - 0.06), rotation=(math.radians(90), 0, 0))
    obj_mat(bpy.context.object, chrome); bpy.ops.object.shade_smooth()
    rail = bpy.context.object
    top = group(allo + [rail], rot=(0, 0, -42), loc=(-0.15, 0, -0.45))
    backdrop('#f3d6c9', y=2.4)
    studio(key=900, rim='#ffffff', rimE=450, fill=200)
    camera(dist=8.4, z=0.95, lens=80, rx=85)

elif CONCEPT == 'button':
    # A sewing button whose stitch draws the hanger: three holes, one thread.
    world_color = '#e7e1d6'
    clay = mat('Clay', '#c9603a', 0.25, coat=1); thread = mat('Thread', '#f6efe2', 0.6, sheen=0.8, bump=0.25)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.6, depth=0.34, location=(0, 0, 0), rotation=(math.radians(90), 0, 0))
    btn = bpy.context.object; obj_mat(btn, clay)
    bv = btn.modifiers.new('b', 'BEVEL'); bv.width = 0.12; bv.segments = 8
    # dish in the middle
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=4.5, location=(0, -4.5 - 0.17 + 0.07, 0))
    dish = bpy.context.object; dish.hide_render = True; dish.hide_viewport = True
    bo = btn.modifiers.new('dish', 'BOOLEAN'); bo.object = dish; bo.operation = 'DIFFERENCE'
    # rim ring
    bpy.ops.mesh.primitive_torus_add(major_radius=1.38, minor_radius=0.07, location=(0, -0.13, 0), rotation=(math.radians(90), 0, 0))
    obj_mat(bpy.context.object, clay); bpy.ops.object.shade_smooth()
    holes = [(0, 0.55), (-0.62, -0.42), (0.62, -0.42)]
    for i, (x, z) in enumerate(holes):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.15, depth=1.2, location=(x, 0, z), rotation=(math.radians(90), 0, 0))
        h = bpy.context.object; h.hide_render = True; h.hide_viewport = True
        b = btn.modifiers.new(f'h{i}', 'BOOLEAN'); b.object = h; b.operation = 'DIFFERENCE'
    bpy.context.view_layer.objects.active = btn; btn.select_set(True); bpy.ops.object.shade_smooth()
    # thread: triangle stitched between the holes, sitting on the dish, plus a hook loop from the top hole
    tri = []
    for i in range(3):
        a, b = holes[i], holes[(i + 1) % 3]
        for k in range(21):
            t = k / 20; x = a[0] + (b[0] - a[0]) * t; z = a[1] + (b[1] - a[1]) * t
            tri.append((x, -0.11 - 0.05 * math.sin(math.pi * t), z))
    curve('Stitch', tri, True, 0.055, thread)
    curve('Loop', [(x * 0.75, -0.13 - 0.04 * math.sin(math.pi * i / 84), z * 0.75 + 0.42) for i, (x, z) in enumerate(hook_pts(0.95, 0.34, 0.2)[:85])], False, 0.05, thread)
    group([o for o in sc.objects if o.type in {'MESH', 'CURVE'} and not o.hide_render], rot=(8, 0, -10), loc=(0, 0, 0))
    backdrop('#e9e2d6', y=0.3)
    studio(key=800, rim='#ffd9bf', rimE=300, fill=160)
    camera(dist=10.6, z=0.0)

elif CONCEPT == 'tee':
    # A chunky clay T-shirt on a hanger: friendly, toy-like, unmistakably clothes.
    world_color = '#cfe0d3'
    clayT = mat('Clay tee', '#e0714a', 0.55, sheen=0.3, bump=0.08)
    cream = mat('Cream', '#fbf5ea', 0.3, coat=0.5)
    s = 1.0
    tee = [(-0.55, 0.95), (-1.55, 0.55), (-1.95, -0.1), (-1.2, -0.42), (-1.0, -0.15), (-1.0, -1.55), (1.0, -1.55), (1.0, -0.15), (1.2, -0.42), (1.95, -0.1), (1.55, 0.55), (0.55, 0.95), (0.0, 0.62)]
    pts = rounded(tee, [0.18, 0.25, 0.18, 0.12, 0.02, 0.2, 0.2, 0.02, 0.12, 0.18, 0.25, 0.18, 0.02], 14)
    cu = bpy.data.curves.new('Tee', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = 0.1; cu.bevel_depth = 0.14; cu.bevel_resolution = 10
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    teeo = bpy.data.objects.new('Tee', cu); sc.collection.objects.link(teeo); obj_mat(teeo, clayT)
    teeo.rotation_euler = (math.radians(90), 0, 0); teeo.location = (0, 0, -0.35)
    # collar band and hanger hook
    neck = [(0.56 * math.cos(math.radians(a)), 0.98 + 0.4 * math.sin(math.radians(a))) for a in range(200, 341, 5)]
    curve('Collar', [(x, -0.27, y - 0.35) for x, y in neck], False, 0.07, cream)
    hk = curve('Hook', [(x, -0.02, z) for x, z in hook_pts(1.25, 0.32, 0.45)], False, 0.075, cream)
    group([teeo, hk, sc.objects['Collar']], rot=(0, 0, -14), loc=(0, 0, -0.05))
    backdrop('#cfe1d3', y=0.5)
    studio(key=850, rim='#fff0d8', rimE=380, fill=180)
    camera(dist=12.4, z=0.0)

w = bpy.data.worlds.new('W'); sc.world = w
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin(world_color)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
