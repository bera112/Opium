# Renders the Hanger app icon in Blender (bpy 5.3).
# Usage: python logo.py -- OUT.png SIZE SAMPLES [clear]
# e.g.   python logo.py -- icon-1024.png 1024 256   (clear = transparent background)
import bpy, math, sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = int(sys.argv[sys.argv.index('--') + 2])
SAMPLES = int(sys.argv[sys.argv.index('--') + 3])
TRANSPARENT = len(sys.argv) > sys.argv.index('--') + 4 and sys.argv[sys.argv.index('--') + 4] == 'clear'

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1,)

def mat(name, color, rough=0.3, coat=0.0, metal=0.0, sheen=0.0, sss=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.05
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.3, 0.2, 0.15)
        b.inputs['Subsurface Scale'].default_value = 0.02
    return m

def poly_curve(name, pts, cyclic, radius, material):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = radius; cu.bevel_resolution = 12; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, (x, z) in zip(sp.points, pts): p.co = (x, 0, z, 1)
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu); sc.collection.objects.link(ob)
    ob.data.materials.append(material)
    return ob

def rounded_polygon(corners, radii, n=40):
    out = []
    k = len(corners)
    for i in range(k):
        p = Vector(corners[i]); a = Vector(corners[i - 1]); b = Vector(corners[(i + 1) % k])
        u = (a - p).normalized(); v = (b - p).normalized()
        ang = math.acos(max(-1, min(1, u.dot(v))))
        r = radii[i]; d = r / math.tan(ang / 2)
        s, e = p + u * d, p + v * d
        bis = (u + v).normalized(); c = p + bis * (r / math.sin(ang / 2))
        a0 = math.atan2(s.y - c.y, s.x - c.x); a1 = math.atan2(e.y - c.y, e.x - c.x)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        for j in range(n + 1):
            t = a0 + da * j / n
            out.append((c.x + r * math.cos(t), c.y + r * math.sin(t)))
    return out

T = 0.075  # tube radius
cream = mat('Cream lacquer', '#f3e9d7', rough=0.16, coat=1.0, sss=0.15)
clay = mat('Terracotta', '#c9603a', rough=0.28, coat=0.8)
brass = mat('Brass', '#c9a36a', rough=0.25, metal=1.0)

# Body: a rounded triangle.
A, W, B = 0.5, 1.8, -0.62
body = rounded_polygon([(0, A), (-W, B), (W, B)], [0.18, 0.17, 0.17])
poly_curve('Body', body, True, T, cream)

# Hook and neck: an open loop over the top, curving down into the neck.
H, r = 1.42, 0.33
pts = []
for i in range(0, 61):
    t = math.radians(-35 + (200 + 35) * i / 60)
    pts.append((r * math.cos(t), H + r * math.sin(t)))
P = Vector(pts[-1]); d = Vector((-math.sin(math.radians(200)), math.cos(math.radians(200))))
Q = Vector((0, H - 1.25 * r)); C1 = P + d * 0.45 * r; C2 = Q + Vector((0, 0.45 * r))
for i in range(1, 25):
    s = i / 24
    q = (1 - s) ** 3 * P + 3 * (1 - s) ** 2 * s * C1 + 3 * (1 - s) * s * s * C2 + s ** 3 * Q
    pts.append((q.x, q.y))
for i in range(1, 9):
    pts.append((0, Q.y + (A - 0.06 - Q.y) * i / 8))
poly_curve('Hook', pts, False, T * 0.92, brass)

# Collar where the hook meets the body.
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=T * 1.75, depth=0.3, location=(0, 0, A + 0.13))
col = bpy.context.object; col.data.materials.append(cream)
bev = col.modifiers.new('bevel', 'BEVEL'); bev.width = 0.035; bev.segments = 6
bpy.ops.object.shade_smooth()

# The accent: a terracotta bead, from the old logo's dot.
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=0.2, location=(1.0, 0, 1.22))
bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(clay)

# Tilt the whole mark a touch so the tubes read as 3D.
bpy.ops.object.empty_add(location=(0, 0, 0)); rig = bpy.context.object
for ob in sc.objects:
    if ob is not rig and ob.type in {'CURVE', 'MESH'}: ob.parent = rig
rig.rotation_euler = (math.radians(4), 0, math.radians(-14))
rig.location = (0, 0, -0.18)

# Backdrop: warm charcoal, just behind so the hanger casts a soft shadow.
if not TRANSPARENT:
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0.45, 0), rotation=(math.radians(90), 0, 0))
    bg = mat('Backdrop', '#1f1b17', rough=0.85); bpy.context.object.data.materials.append(bg)

def light(name, loc, energy, size, color='#ffffff', target=(0, 0, 0.2)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.size = size; l.color = srgb(color)[:3]
    o = bpy.data.objects.new(name, l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
light('Key', (-3.0, -4.5, 4.0), 700, 2.6, '#fff3e4')
light('Rim', (3.5, 1.2, 2.5), 450, 2.0, '#ffb489')
light('Fill', (2.5, -5, -1.5), 140, 5, '#dfe6ff')
light('Glow', (0, 0.2, 0.3), 18, 3.5, '#ff9b6a', target=(0, 3, 0.3))  # warm halo on the backdrop

w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = srgb('#15120f')
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4

cd = bpy.data.cameras.new('Cam'); cd.lens = 85
cam = bpy.data.objects.new('Cam', cd); sc.collection.objects.link(cam)
cam.location = (0, -11.2, 0.3); cam.rotation_euler = (math.radians(90), 0, 0); sc.camera = cam

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.render.film_transparent = TRANSPARENT
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA' if TRANSPARENT else 'RGB'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
