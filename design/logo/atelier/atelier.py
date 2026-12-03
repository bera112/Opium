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

C = CONCEPT
gold = mat('Gold', '#eec27c', 0.16, metal=1); steel = mat('Steel', '#e8e9ec', 0.1, metal=1)
red = mat('Thread', '#d23a2f', 0.5, sheen=0.7)

if C == 'needle':  # 1. Gold serif A, threaded by a needle
    world_color = '#16141a'
    a = text('A', 'caladea', gold, extrude=0.3, bevel=0.025, size=3.4, loc=(0, 0, -0.1))
    parts = [a] + needle((-1.5, -0.45, -1.15), (1.55, -0.45, 1.25), steel)
    th = [(-1.38, -0.45, -1.05), (-1.6, -0.3, -0.7), (-1.3, 0.2, -0.3), (-0.6, 0.25, -0.35), (0.0, -0.35, -0.42), (0.6, -0.4, -0.35), (1.2, 0.25, -0.25), (1.5, 0.2, -0.65), (1.3, -0.4, -1.1)]
    from mathutils import geometry
    pts = []
    for i in range(len(th) - 1):
        p0, p1 = Vector(th[max(i - 1, 0)]), Vector(th[i]); p2, p3 = Vector(th[i + 1]), Vector(th[min(i + 2, len(th) - 1)])
        for k in range(12):
            t = k / 12; t2, t3 = t * t, t * t * t
            pts.append(tuple(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)))
    parts.append(curve('Thread', pts, False, 0.028, red))
    softboxes(); tilt(parts, -10); backdrop('#1b1920', 0.7); light('Rim', (3.5, 1.2, 2.5), 350, 2, '#ffd29a'); camera(8.2)

elif C == 'form':  # 2. Dress form
    world_color = '#c9603a'
    prof = [(0.0, 1.55), (0.13, 1.55), (0.15, 1.35), (0.2, 1.22), (0.62, 1.08), (0.72, 0.85), (0.7, 0.55), (0.62, 0.2), (0.48, -0.15), (0.5, -0.35), (0.68, -0.7), (0.72, -0.95), (0.66, -1.12), (0.0, -1.12)]
    verts, faces = [], []; seg = 96
    for r, z in prof:
        for k in range(seg):
            t = 2 * math.pi * k / seg; verts.append((r * math.cos(t), r * 0.72 * math.sin(t), z))
    for j in range(len(prof) - 1):
        for k in range(seg):
            a = j * seg + k; b = j * seg + (k + 1) % seg; faces.append((a, b, b + seg, a + seg))
    me = bpy.data.meshes.new('Form'); me.from_pydata(verts, [], faces)
    for p in me.polygons: p.use_smooth = True
    form = bpy.data.objects.new('Form', me); sc.collection.objects.link(form); ss = form.modifiers.new('ss', 'SUBSURF'); ss.levels = 2; ss.render_levels = 2
    obj_mat(form, mat('Linen', '#efe4d2', 0.75, sheen=0.5, bump=0.15))
    wood = mat('Walnut', '#5a3a26', 0.3, coat=0.6)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.17, location=(0, 0, 1.62)); bpy.ops.object.shade_smooth(); obj_mat(bpy.context.object, wood); knob = bpy.context.object
    bpy.ops.mesh.primitive_cylinder_add(radius=0.05, depth=1.2, location=(0, 0, -1.65)); obj_mat(bpy.context.object, gold); pole = bpy.context.object
    legs = []
    for ang in (90, 210, 330):
        a = math.radians(ang); end = Vector((0.75 * math.cos(a), 0.75 * math.sin(a), -2.45))
        legs.append(curve('Leg', [(0, 0, -2.2), tuple(end)], False, 0.04, gold))
    tp = curve('Tape', [(-0.58 * math.cos(math.radians(t)) * 1.0, -0.72 * 0.58 * math.sin(math.radians(t)) - 0.02, -0.15 + 0.05 * math.sin(math.radians(t * 2))) for t in range(0, 181, 4)], False, 0.025, mat('TapeY', '#f2c94c', 0.4))
    grp = tilt([form, knob, pole, tp] + legs, -25, 3); grp.location.z = 0.45; grp.scale = (0.95,) * 3
    backdrop('#c75e39', 0.9); studio(key=850, rim='#ffe2c4', rimE=420, fill=170); camera(11.2, z=0.1, x=-0.3)

elif C == 'tape':  # 3. A folded from a tailor's tape measure
    world_color = '#203a33'
    path = [(-1.25, -1.35), (-0.05, 1.35), (0.05, 1.35), (1.25, -1.35)]
    def dense(p):
        out = []
        for i in range(len(p) - 1):
            for k in range(20): out.append((p[i][0] + (p[i + 1][0] - p[i][0]) * k / 20, p[i][1] + (p[i + 1][1] - p[i][1]) * k / 20))
        return out + [p[-1]]
    t1 = ribbon('Tape', dense(path), 0.42, tape_mat(), 0.02, 1.0)
    t2 = ribbon('Bar', dense([(-0.78, -0.3), (0.78, -0.3)]), 0.36, tape_mat(), 0.02, 1.0); t2.location.y = -0.05
    bpy.ops.mesh.primitive_cylinder_add(radius=0.09, depth=0.1, location=(0, -0.1, -0.3), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, gold); pin = bpy.context.object
    tilt([t1, t2, pin], -12, 6); backdrop('#1f3a32', 0.5); studio(key=850, rim='#fff0d0', rimE=380, fill=170); camera(8.6)

elif C == 'shears':  # 4. Tailor's shears forming an A, with a thread crossbar
    world_color = '#efe7da'
    def blade(sgn, y):
        pts = [(0, 0.98), (sgn * 0.26, 0.86), (sgn * 1.2, -1.45), (sgn * 1.08, -1.52), (sgn * -0.1, 0.7)]
        cu = bpy.data.curves.new('Blade', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = 0.025; cu.bevel_depth = 0.012
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, (x, z) in zip(sp.points, pts): p.co = (x, z, 0, 1)
        sp.use_cyclic_u = True; o = bpy.data.objects.new('Blade', cu); sc.collection.objects.link(o); obj_mat(o, steel)
        o.rotation_euler = (math.radians(90), 0, 0); o.location.y = y; return o
    ink = mat('Handle', '#1a1a1d', 0.25, coat=1)
    parts = [blade(-1, -0.03), blade(1, 0.03)]
    for sgn in (-1, 1):
        parts.append(curve('Stem', [(0, 0, 0.95), (sgn * 0.3, 0, 1.3)], False, 0.07, ink))
        bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.075, location=(sgn * 0.48, 0, 1.55), rotation=(math.radians(90), 0, 0))
        bpy.ops.object.shade_smooth(); obj_mat(bpy.context.object, ink); parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.08, depth=0.16, location=(0, 0, 0.9), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, gold); parts.append(bpy.context.object)
    parts.append(curve('Thread', [(-0.62 + 1.24 * k / 30, -0.07, -0.42 - 0.06 * math.sin(math.pi * k / 30)) for k in range(31)], False, 0.03, red))
    g = tilt(parts, -10, 4); g.location.z = -0.1
    backdrop('#efe6d8', 0.5); studio(key=850, rim='#ffe0c8', rimE=380, fill=170); camera(9.8)

elif C == 'label':  # 5. A woven clothing label stitched onto wool
    world_color = '#2a3346'
    nu, nv = 60, 16; verts, faces = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            x = -1.9 + 3.8 * i / nu; z = -0.55 + 1.1 * j / nv
            verts.append((x, -0.02 * math.sin(i / nu * math.pi * 3) - 0.03 * math.sin(i / nu * math.pi), z))
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i; faces.append((k, k + 1, k + nu + 2, k + nu + 1))
    me = bpy.data.meshes.new('Label'); me.from_pydata(verts, [], faces)
    for p in me.polygons: p.use_smooth = True
    lab = bpy.data.objects.new('Label', me); sc.collection.objects.link(lab)
    lab.modifiers.new('s', 'SOLIDIFY').thickness = 0.03; lab.modifiers.new('ss', 'SUBSURF').levels = 1
    obj_mat(lab, mat('Woven', '#f3ecdf', 0.8, sheen=0.6, bump=0.25))
    word = text('Atelier', 'serifital', mat('Ink', '#22304f', 0.6, sheen=0.4), size=0.95, extrude=0.015, bevel=0.004, loc=(0, -0.1, -0.02))
    st = []
    for x in (-1.72, 1.72):
        for k in range(5):
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.018, depth=0.13, location=(x, -0.06, -0.38 + k * 0.19))
            obj_mat(bpy.context.object, mat('St', '#c9a36a', 0.5)); st.append(bpy.context.object)
    g = tilt([lab, word] + st, -10, 8); g.location.z = 0.05
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0.25, 0), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, mat('Wool', '#2b3448', 0.95, sheen=1, bump=0.5))
    studio(key=900, rim='#ffe0b8', rimE=380, fill=150); camera(11.8)

elif C == 'hangerA':  # 6. A hanger with a crossbar: it's an A
    world_color = '#14302a'
    cream = mat('Cream', '#f5ecdc', 0.16, coat=1)
    objs = hanger(cream, gold, A=0.6, W=1.35, B=-1.25, T=0.085, H=1.48, r=0.3)
    objs.append(curve('Bar', [(-0.78, -0.35), (0.78, -0.35)], False, 0.075, gold))
    g = tilt(objs, -12, 4); g.location.z = -0.05
    backdrop('#16342d', 0.5); light('Key', (-3, -4.5, 4), 700, 2.6, '#fff3e4'); light('Rim', (3.5, 1.2, 2.5), 400, 2, '#ffd29a'); light('Fill', (2.5, -5, -1.5), 120, 5); camera(8.6)

elif C == 'button':  # 7. A navy button with a raised gold A
    world_color = '#e9e2d6'
    navy = mat('Navy', '#22304f', 0.22, coat=1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.55, depth=0.3, rotation=(math.radians(90), 0, 0)); btn = bpy.context.object; obj_mat(btn, navy)
    bv = btn.modifiers.new('b', 'BEVEL'); bv.width = 0.12; bv.segments = 8; bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_torus_add(major_radius=1.3, minor_radius=0.06, major_segments=128, location=(0, -0.15, 0), rotation=(math.radians(90), 0, 0)); obj_mat(bpy.context.object, gold); bpy.ops.object.shade_smooth(); ring = bpy.context.object
    a = text('A', 'caladea', gold, size=1.9, extrude=0.06, bevel=0.015, loc=(0, -0.2, 0.02))
    holes = []
    for x, z in []:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.11, depth=0.6, location=(x, 0, z), rotation=(math.radians(90), 0, 0)); h = bpy.context.object; h.hide_render = True; h.hide_viewport = True
        bo = btn.modifiers.new('h', 'BOOLEAN'); bo.object = h; bo.operation = 'DIFFERENCE'
    tilt([btn, ring, a], -14, 8); backdrop('#e8e0d3', 0.35); studio(key=850, rim='#ffe0c8', rimE=380, fill=150); camera(10.8)

elif C == 'wordmark':  # 8. The full name in gold, underlined by a threaded needle
    world_color = '#16141a'
    w = text('Atelier', 'caladea', gold, size=1.35, extrude=0.14, bevel=0.012, loc=(0, 0, 0.3))
    parts = [w] + needle((-2.0, -0.2, -0.45), (2.0, -0.2, -0.45), steel)
    pts = [(-1.88 - 0.35 * math.sin(math.pi * k / 40), -0.2 + 0.05 * math.cos(k / 6), -0.45 - 0.55 * (k / 40) + 0.25 * math.sin(math.pi * k / 20)) for k in range(41)]
    softboxes(); tilt(parts, -8); backdrop('#1b1920', 0.7); light('Rim', (3.5, 1.2, 2.5), 350, 2, '#ffd29a'); camera(11.5)

w = bpy.data.worlds.new('W'); sc.world = w
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin(world_color)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
