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


import random
F = {
 'interblack': '/usr/share/fonts/opentype/inter/Inter-Black.otf', 'interbold': '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf',
 'interxb': '/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf', 'intermed': '/usr/share/fonts/opentype/inter/InterDisplay-Medium.otf',
 'caladea': '/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf', 'dvserif': '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
 'libserif': '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 'jbmono': '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-ExtraBold.ttf',
 'serifital': '/usr/share/fonts/truetype/freefont/FreeSerifBoldItalic.ttf',
}
def text(ch, font, m, size=2.7, extrude=0.18, bevel=0.03, res=4, loc=(0, 0, 0), mesh=False):
    cu = bpy.data.curves.new('T', 'FONT'); cu.body = ch; cu.font = bpy.data.fonts.load(F[font])
    cu.size = size; cu.extrude = extrude; cu.bevel_depth = bevel; cu.bevel_resolution = res
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    o = bpy.data.objects.new('T', cu); sc.collection.objects.link(o); obj_mat(o, m)
    o.rotation_euler = (math.radians(90), 0, 0); o.location = loc
    return o

def softboxes():
    for nm, loc, s, st in [('SB1', (-4, -6, 4), 6, 12), ('SB2', (4.5, -4, 1), 4, 8), ('SB3', (0, -5, -4), 7, 5), ('SB4', (0, 3, 6), 6, 4), ('SB5', (-5, -1, -1), 4, 5)]:
        bpy.ops.mesh.primitive_plane_add(size=s, location=loc); p = bpy.context.object
        p.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('Z', 'Y').to_euler()
        p.data.materials.append(emit(nm, '#ffffff', st)); p.visible_camera = False

def ramp_mat(name, tex, stops, rough=0.3, scale=3, distortion=4, coat=0.0, bump=0.0):
    m = bpy.data.materials.new(name); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexWave' if tex in ('wave', 'bands') else 'ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = scale; t.inputs['Distortion'].default_value = distortion
    if tex in ('wave', 'bands'): t.inputs['Detail'].default_value = 8; t.wave_type = 'RINGS' if tex == 'wave' else 'BANDS'
    r = nt.nodes.new('ShaderNodeValToRGB'); el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], lin(stops[0][1]); el[1].position, el[1].color = stops[-1][0], lin(stops[-1][1])
    for pos, col in stops[1:-1]:
        e = el.new(pos); e.color = lin(col)
    nt.links.new(t.outputs['Fac'], r.inputs['Fac']); nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    if bump:
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
        nt.links.new(t.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def tilt(objs, z=-12, x=4):
    return group(objs, rot=(x, 0, z))

C = CONCEPT
if C == 'A':  # Polished chrome, heavy sans, deep blue
    world_color = '#0c1530'
    t = text('A', 'interblack', mat('Chrome', '#f4f6fa', 0.06, metal=1), extrude=0.3, bevel=0.04)
    softboxes(); tilt([t], -14); backdrop('#13214a', 0.6); light('Rim', (3.5, 1.2, 2.5), 400, 2, '#6aa8ff'); light('Key', (-3, -4.5, 4), 300, 3); camera(10.5)
elif C == 'B':  # Gold serif on black velvet: luxury house
    world_color = '#0b0a09'
    t = text('B', 'caladea', mat('Gold', '#f0c67a', 0.18, metal=1), extrude=0.25, bevel=0.025)
    softboxes(); tilt([t], -10); backdrop('#141210', 0.6, rough=1); light('Rim', (3, 1.5, 2.5), 350, 2, '#ffcf8a'); camera(10.5)
elif C == 'C':  # Neon outline
    world_color = '#0d0a14'
    arc = [(1.0 * math.cos(math.radians(a)), 1.05 * math.sin(math.radians(a))) for a in range(40, 321, 3)]
    t = curve('Neon', arc, False, 0.085, emit('Neon', '#29e7ff', 12))
    for ang in (40, 320):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.09, depth=0.1, location=(1.0 * math.cos(math.radians(ang)), 0, 1.05 * math.sin(math.radians(ang))), rotation=(math.radians(90), 0, 0))
        obj_mat(bpy.context.object, mat('Cap', '#333333', 0.4, metal=1))
    wall = mat('Wall', '#221c2c', 0.9, bump=0.5)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0.25, 0), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, wall)
    t.rotation_euler.z = math.radians(-5); light('Key', (-3, -5, 3), 30, 4, '#ff6ab0'); camera(10.3)
elif C == 'D':  # Glass letter over colour stripes
    world_color = '#f4efe8'
    t = text('D', 'interblack', glass('Glass', '#e8f6ff', 1.52), extrude=0.5, bevel=0.08, res=6, loc=(0, -0.3, 0))
    cols = ['#ff5a5f', '#ffb347', '#ffe66d', '#4ecdc4', '#5b8cff', '#a66cff']
    for i, c in enumerate(cols):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(-2.5 + i * 1.0, 0.8, 0), rotation=(math.radians(90), 0, 0)); p = bpy.context.object
        p.scale = (1.0, 12, 1); p.rotation_euler.y = math.radians(25); p.data.materials.append(emit('S' + c, c, 1.6))
    t.rotation_euler.z = math.radians(-8); studio(key=600, rim='#ffffff', rimE=300, fill=100); camera(10.5)
elif C == 'E':  # Puffy balloon letter
    world_color = '#ffd6e0'
    t = text('E', 'interblack', mat('Balloon', '#ff3b5c', 0.12, coat=1), extrude=0.05, bevel=0.17, res=10, size=2.9)
    tilt([t], -14); backdrop('#ffd3de', 0.6); studio(key=850, rim='#ffffff', rimE=420, fill=200); camera(10.8)
elif C == 'F':  # Carved walnut serif
    world_color = '#efe6d8'
    wood = ramp_mat('Wood', 'wave', [(0, '#5a3820'), (0.5, '#8a5a35'), (1, '#c08a5a')], rough=0.45, scale=2.5, distortion=6, coat=0.4, bump=0.05)
    t = text('F', 'libserif', wood, extrude=0.35, bevel=0.02, size=3.0)
    tilt([t], -14); backdrop('#efe5d6', 0.6); studio(key=900, rim='#ffe2c0', rimE=380, fill=170); camera(10.8)
elif C == 'G':  # Marble serif on sage
    world_color = '#c8d8c8'
    marble = ramp_mat('Marble', 'bands', [(0, '#7d7770'), (0.06, '#e9e5de'), (0.5, '#faf8f4'), (0.94, '#e9e5de'), (1, '#8a847c')], rough=0.12, scale=1.6, distortion=14, coat=1)
    t = text('G', 'dvserif', marble, extrude=0.35, bevel=0.03, size=3.0)
    tilt([t], -12); backdrop('#c7d9c7', 0.6); studio(key=850, rim='#ffffff', rimE=350, fill=170); camera(10.8)
elif C == 'H':  # Stacked colour layers
    world_color = '#1c1a2e'
    cols = ['#ffd166', '#ffa94d', '#ff7b54', '#f2545b', '#c03a6b', '#7a2a7a']
    objs = []
    for i, c in enumerate(cols):
        objs.append(text('H', 'interblack', mat('L' + c, c, 0.4, coat=0.3), extrude=0.06, bevel=0.01, loc=(i * 0.07, i * 0.16, -i * 0.07)))
    tilt(objs, -16, 6); backdrop('#1f1c33', 1.6); studio(key=800, rim='#ffd7a0', rimE=300, fill=140); camera(11.2)
elif C == 'I':  # Dotless i with a glowing ball
    world_color = '#ffd84a'
    t = text('ı', 'interblack', mat('Ink', '#151515', 0.15, coat=1), extrude=0.3, bevel=0.03, size=3.2, loc=(0, 0, -0.15))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=0.36, location=(0, 0, 1.5)); bpy.ops.object.shade_smooth()
    obj_mat(bpy.context.object, mat('Ball', '#ff4d1a', 0.12, coat=1)); b = bpy.context.object
    tilt([t, b], -12); backdrop('#ffd84a', 0.6); studio(key=800, rim='#fff2c8', rimE=300, fill=160); camera(10.5)
elif C == 'J':  # Soft clay mono letter
    world_color = '#f7cbd6'
    clay = mat('Clay', '#7fb6ff', 0.75, sheen=0.4, bump=0.12)
    t = text('J', 'jbmono', clay, extrude=0.25, bevel=0.09, res=8, size=3.0)
    tilt([t], -16); backdrop('#f6cbd5', 0.6); studio(key=900, rim='#ffffff', rimE=360, fill=200); camera(10.8)
elif C == 'K':  # Glitch: split colour channels
    world_color = '#050507'
    objs = [text('K', 'interblack', emit('Cy', '#00f0ff', 4), extrude=0.04, bevel=0, loc=(-0.09, 0.1, 0.02)),
            text('K', 'interblack', emit('Mg', '#ff1f8f', 4), extrude=0.04, bevel=0, loc=(0.09, 0.1, -0.02)),
            text('K', 'interblack', mat('Wh', '#f4f4f4', 0.3), extrude=0.12, bevel=0.01, loc=(0, -0.05, 0))]
    for i in range(7):
        z = random.Random(i).uniform(-1.3, 1.3)
        box('Bar', (random.Random(i + 9).uniform(-1.6, 1.6), -0.2, z), (random.Random(i + 3).uniform(0.4, 1.6), 0.02, 0.035), emit('B%d' % i, ['#00f0ff', '#ff1f8f', '#ffffff'][i % 3], 3), 0)
    backdrop('#08080b', 0.4); light('Key', (-3, -4.5, 4), 300, 3); camera(10.5)
elif C == 'L':  # Iridescent chrome
    world_color = '#e5dcf5'
    m = mat('Irid', '#c9ccd4', 0.1, metal=1); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Thin Film Thickness'].default_value = 330; b.inputs['Thin Film IOR'].default_value = 1.6
    t = text('L', 'interblack', m, extrude=0.3, bevel=0.05, res=6)
    softboxes(); tilt([t], -14); backdrop('#e4dbf5', 0.6); studio(key=500, rim='#c9b8ff', rimE=300, fill=120); camera(10.5)
elif C == 'M':  # Faceted gem-cut gold
    world_color = '#101833'
    t = text('M', 'interblack', mat('Facet', '#f3c66b', 0.12, metal=1), extrude=0.16, bevel=0.07, res=0, size=2.6)
    softboxes(); tilt([t], -16, 8); backdrop('#141d3d', 0.6); light('Rim', (3.5, 1.2, 2.5), 400, 2, '#7aa2ff'); camera(10.8)
elif C == 'N':  # Brutalist concrete in hard sunlight
    world_color = '#e2652f'
    conc = mat('Concrete', '#bdb7ae', 0.9, bump=0.6)
    t = text('N', 'interxb', conc, extrude=0.5, bevel=0.01, size=2.8)
    tilt([t], -20, 4); backdrop('#e0632e', 0.7, rough=0.95)
    s = bpy.data.lights.new('Sun', 'SUN'); s.energy = 4.5; s.angle = math.radians(2)
    so = bpy.data.objects.new('Sun', s); sc.collection.objects.link(so); so.rotation_euler = (math.radians(55), math.radians(-35), math.radians(-30))
    light('Fill', (2.5, -5, -1.5), 150, 5, '#ffd9c0'); camera(10.8)
elif C == 'O':  # Glazed donut O with sprinkles
    world_color = '#bfe7e0'
    R, r = 0.95, 0.46
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=48, rotation=(math.radians(90), 0, 0))
    dough = bpy.context.object; bpy.ops.object.shade_smooth(); obj_mat(dough, mat('Dough', '#e0a86a', 0.6, bump=0.15))
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r + 0.03, major_segments=128, minor_segments=48, rotation=(math.radians(90), 0, 0))
    ice = bpy.context.object; bpy.ops.object.shade_smooth(); obj_mat(ice, mat('Icing', '#ff7eb6', 0.15, coat=1))
    cut = box('Cut', (0, 1.5 - 0.12, 0), (4, 3, 4), mat('x', '#000000'), 0); cut.hide_render = True; cut.hide_viewport = True
    bo = ice.modifiers.new('c', 'BOOLEAN'); bo.object = cut; bo.operation = 'DIFFERENCE'
    rnd = random.Random(4); cols = ['#ffffff', '#ffd23f', '#3bceac', '#5b8cff', '#ee4266']; sp = []
    for i in range(140):
        u = rnd.uniform(0, 2 * math.pi); v = rnd.uniform(-1.0, 1.0)
        d = Vector((math.cos(u), 0, math.sin(u)))
        p = Vector((R * math.cos(u), 0, R * math.sin(u))) + (r + 0.035) * (math.cos(v) * d + math.sin(abs(v) + 0.25) * Vector((0, -1, 0)) * 0 + Vector((0, -math.sin(math.acos(math.cos(v))) , 0)))
        nrm = (p - Vector((R * math.cos(u), 0, R * math.sin(u)))).normalized()
        if nrm.y > -0.25: continue
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.025, depth=0.14, location=p)
        s = bpy.context.object; s.rotation_euler = (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3))
        obj_mat(s, mat('Sp%d' % (i % 5), cols[i % 5], 0.3)); sp.append(s)
    tilt([dough, ice] + sp, -10, 8); backdrop('#bde6df', 0.9); studio(key=850, rim='#ffffff', rimE=380, fill=190); camera(10.5)

if C != 'O': sc.camera.location.y *= 0.72
w = bpy.data.worlds.new('W'); sc.world = w
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin(world_color)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
