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


def ribbon(name, path, w, m, thick=0.012, uvscale=1.0):
    """Flat strip following a 2D path in the x-z plane, broad face toward the camera."""
    verts, faces, uvs = [], [], []
    acc = 0
    for i, (x, z) in enumerate(path):
        a = Vector(path[max(i - 1, 0)]); b = Vector(path[min(i + 1, len(path) - 1)]); d = (b - a).normalized(); n = Vector((-d.y, d.x))
        if i: acc += (Vector(path[i]) - Vector(path[i - 1])).length
        verts += [(x + n.x * w / 2, 0, z + n.y * w / 2), (x - n.x * w / 2, 0, z - n.y * w / 2)]; uvs += [(acc * uvscale, 1), (acc * uvscale, 0)]
    for i in range(len(path) - 1):
        faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(); 
    for poly in me.polygons:
        for li in poly.loop_indices: uv.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); obj_mat(o, m)
    so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = thick
    return o

def tape_mat():
    m = bpy.data.materials.new('Tape'); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['UV'], sep.inputs[0])
    def ticks(scale, width, ymin):
        mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = scale; nt.links.new(sep.outputs['X'], mm.inputs[0])
        fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'; nt.links.new(mm.outputs[0], fr.inputs[0])
        lt = nt.nodes.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = width; nt.links.new(fr.outputs[0], lt.inputs[0])
        gy = nt.nodes.new('ShaderNodeMath'); gy.operation = 'GREATER_THAN'; gy.inputs[1].default_value = ymin; nt.links.new(sep.outputs['Y'], gy.inputs[0])
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; nt.links.new(lt.outputs[0], mul.inputs[0]); nt.links.new(gy.outputs[0], mul.inputs[1])
        return mul
    small, big = ticks(20, 0.12, 0.72), ticks(4, 0.05, 0.45)
    mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; nt.links.new(small.outputs[0], mx.inputs[0]); nt.links.new(big.outputs[0], mx.inputs[1])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = lin('#f2c94c'); mix.inputs['B'].default_value = lin('#1d1b18')
    nt.links.new(mx.outputs[0], mix.inputs['Factor']); nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.4; b.inputs['Coat Weight'].default_value = 0.5
    return m

def needle(start, end, m):
    s, e = Vector(start), Vector(end); d = e - s; L = d.length
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.045, radius2=0.004, depth=L, location=(s + e) / 2)
    n = bpy.context.object; n.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); bpy.ops.object.shade_smooth(); obj_mat(n, m)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.06, minor_radius=0.018, location=s + d.normalized() * 0.12)
    eye = bpy.context.object; eye.rotation_euler = n.rotation_euler; eye.rotation_euler.rotate_axis('X', math.radians(90)); eye.scale = (0.7, 1.6, 1); bpy.ops.object.shade_smooth(); obj_mat(eye, m)
    return [n, eye]


C = CONCEPT  # 'dark' or 'light' colourway
steel = mat('Steel', '#eef0f3', 0.07, metal=1)
sb = steel.node_tree.nodes['Principled BSDF']; sb.inputs['Anisotropic'].default_value = 0.6
gold = mat('Gold', '#f0c47c', 0.14, metal=1)
red = mat('Thread', '#6e0710', 0.55, sheen=0.0, bump=0.3)

PIV = Vector((0, 0.78))

def blade(sgn, y):
    """Shear blade: straight cutting edge on the inside, gently curved spine outside."""
    tip = Vector((sgn * 1.22, -1.62)); base_in = PIV + Vector((-sgn * 0.02, -0.12))
    pts = []
    n = 40
    for i in range(n + 1):  # cutting edge, pivot -> tip
        t = i / n; pts.append(base_in.lerp(tip, t))
    spine_base = PIV + Vector((sgn * 0.3, 0.02))
    for i in range(1, n):  # spine, tip -> pivot, bowed outward
        t = i / n; p = tip.lerp(spine_base, t)
        d = (spine_base - tip).normalized(); nrm = Vector((d.y, -d.x)) * (-sgn if sgn > 0 else 1)
        nrm = Vector((-d.y, d.x)); nrm = nrm if nrm.x * sgn > 0 else -nrm
        w = 0.13 * math.sin(math.pi * t) ** 0.8 * (1 - 0.55 * (1 - t))
        pts.append(p + nrm * w)
    pts += [PIV + Vector((sgn * 0.26, 0.16)), PIV + Vector((0, 0.2)), PIV + Vector((-sgn * 0.12, 0.08))]
    cu = bpy.data.curves.new('Blade', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = 0.03; cu.bevel_depth = 0.022; cu.bevel_resolution = 0  # chamfer = ground edge
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q.x, q.y, 0, 1)
    sp.use_cyclic_u = True
    o = bpy.data.objects.new('Blade', cu); sc.collection.objects.link(o); obj_mat(o, steel)
    o.rotation_euler = (math.radians(90), 0, 0); o.location.y = y
    return o

def tapered(name, pts, radii, m):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 10; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q, r in zip(sp.points, pts, radii): p.co = (q[0], q[1], q[2], 1); p.radius = r
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); obj_mat(o, m); return o

def loop(name, c, rx, rz, thick, m, y=0.0, tang=False):
    pts = [(c[0] + rx * math.cos(math.radians(a)), y, c[1] + rz * math.sin(math.radians(a))) for a in range(0, 360, 4)]
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = thick; cu.bevel_resolution = 10
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q[0], q[1], q[2], 1)
    sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); obj_mat(o, m); return o

parts = [blade(-1, -0.035), blade(1, 0.035)]
# Shanks cross over at the pivot and run up to the opposite handle.
for sgn, y in ((-1, 0.035), (1, -0.035)):
    path = [(PIV.x + sgn * 0.02 * k, y, PIV.y + 0.1 + 0.06 * k) for k in range(2)] + \
           [(sgn * (0.12 + 0.2 * t ** 1.3), y, PIV.y + 0.2 + 0.42 * t) for t in [i / 12 for i in range(1, 13)]]
    parts.append(tapered('Shank', path, [0.085, 0.08] + [0.08 - 0.022 * (i / 12) for i in range(1, 13)], gold))
# Handles: a round thumb ring and a larger oval finger loop with a finger rest.
parts.append(loop('Thumb', (-0.5, PIV.y + 0.92), 0.27, 0.3, 0.068, gold, 0.035))
parts.append(loop('Finger', (0.55, PIV.y + 0.95), 0.33, 0.36, 0.068, gold, -0.035))
pass  # ( [(0.82, -0.035, PIV.y + 0.72), (1.02, -0.035, PIV.y + 0.55), (1.08, -0.035, PIV.y + 0.36), (1.0, -0.035, PIV.y + 0.28)], [0.05, 0.045, 0.04, 0.035], gold))  #)
# Pivot screw with a slot.
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.1, location=(PIV.x, -0.08, PIV.y)); sc_ = bpy.context.object
sc_.scale = (1, 0.45, 1); bpy.ops.object.shade_smooth(); obj_mat(sc_, gold); parts.append(sc_)
slot = box('Slot', (PIV.x, -0.125, PIV.y), (0.16, 0.03, 0.022), mat('Dark', '#3a2a12', 0.4, metal=1), 0.004, rot=(0, math.radians(35), 0)); parts.append(slot)

# Thread: wrapped twice around each blade, a taut crossbar, and a loose tail.
def on_blade(sgn, z):
    tip = Vector((sgn * 1.22, -1.62)); base = PIV
    t = (z - base.y) / (tip.y - base.y); return base.x + (tip.x - base.x) * t + sgn * 0.06
zc = -0.42
pts = []
xl, xr = on_blade(-1, zc), on_blade(1, zc)
for k in range(0, 49):  # wraps on the left blade
    a = 2 * math.pi * 2 * k / 48
    pts.append((xl + 0.13 * math.cos(a) - 0.02, -0.13 * math.sin(a), zc + 0.09 - 0.09 * k / 48))
for k in range(1, 30):  # crossbar
    t = k / 30; pts.append((xl + (xr - xl) * t, -0.1, zc - 0.03 * math.sin(math.pi * t)))
for k in range(0, 49):  # wraps on the right blade
    a = math.pi / 2 + 2 * math.pi * 2 * k / 48
    pts.append((xr + 0.13 * math.sin(a) + 0.02, -0.13 * math.cos(a), zc - 0.09 * k / 48))
for k in range(1, 40):  # tail
    t = k / 40; pts.append((xr + 0.14 + 0.28 * math.sin(t * 3.4) * t, -0.13 - 0.1 * t, zc - 0.09 - 0.6 * t))
parts.append(curve('Thread', pts, False, 0.04, red))

g = group(parts, rot=(5, 0, -7), loc=(0, 0, -0.12), scale=0.98)
if C == 'dark':
    red = red
    world_color = '#0f241f'
    backdrop('#08261e', 1.2, rough=0.95); softboxes()
    light('Rim', (3.5, 1.5, 2.5), 450, 2, '#ffd9a0'); light('Glow', (0, 0.3, 0.4), 22, 3.5, '#3fd1a0', target=(0, 3, 0.4))
else:
    world_color = '#c75e39'
    backdrop('#7d2e15', 1.2, rough=0.9); softboxes(); light('Rim', (3.5, 1.5, 2.5), 350, 2, '#fff0d8')
camera(11.6, z=0.12)
w = bpy.data.worlds.new('W'); sc.world = w
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin(world_color)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
