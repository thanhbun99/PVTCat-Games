"""Original medieval architecture kit for Thanh Lang.
Run: blender -b --factory-startup --python-exit-code 1 --python build_kit.py -- --game PATH --review PATH
Blender metres, Z up; glTF export Y up, front faces game +Z.
Source .blend files are editable. Only optimized GLBs are shipped to browsers.
"""
import argparse, hashlib, json, math, random, struct, sys
from pathlib import Path
import bpy
import bmesh
import numpy as np
from mathutils import Vector

SPECS = [
    ("house", "a", 6, 8), ("house", "b", 6, 8),
    ("hall", "a", 9, 11), ("barracks", "a", 8, 10),
    ("tower", "a", 4.5, 4.5), ("wall", "a", 4, .65),
    ("lumber", "a", 7, 8), ("quarry", "a", 8, 8), ("farm", "a", 10, 13),
]
MAX_BYTES = 4 * 1024 * 1024
MAX_TRIANGLES = 40000
rng = random.Random(731)
M = {}
TEXTURE_LIMIT = 512

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1

def noise(n, cells, seed):
    r = np.random.default_rng(seed)
    grid = r.random((cells, cells)).astype(np.float32)
    a = np.arange(n, dtype=np.float32) * cells / n
    i = a.astype(int)
    t = a - i
    t = t*t*(3-2*t)
    j = (i+1) % cells
    return ((1-t[:,None])*(grid[i[:,None],i[None,:]]*(1-t[None,:]) + grid[i[:,None],j[None,:]]*t[None,:])
            + t[:,None]*(grid[j[:,None],i[None,:]]*(1-t[None,:]) + grid[j[:,None],j[None,:]]*t[None,:]))

def packed_image(name, rgb, noncolor=False):
    n = rgb.shape[0]
    rgba = np.ones((n,n,4), dtype=np.float32)
    rgba[:,:,:3] = np.clip(rgb,0,1)
    im = bpy.data.images.new(name, width=n, height=n, alpha=False)
    if noncolor:
        im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(rgba.ravel())
    im.update()
    im.pack()
    return im

def material(name, color, kind=None, rough=.85, metal=0, seed=1):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    p = nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color,1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if not kind:
        return m
    n = min(TEXTURE_LIMIT, 512 if kind in ('thatch','wood','slate') else 256)
    v,u = np.mgrid[0:n,0:n].astype(np.float32)/n
    f = noise(n,5,seed)*.50 + noise(n,17,seed+1)*.28 + noise(n,61,seed+2)*.16
    fine = noise(n,128,seed+3)
    h = f*.7 + fine*.15
    value = .70 + f*.53
    if kind == 'wood':
        grain = np.sin(2*np.pi*(u*47 + noise(n,5,seed+5)*1.8))*.5+.5
        h = f*.25 + grain*.4 + fine*.12
        value = .68 + f*.45 + grain*.12
    elif kind == 'thatch':
        # Thin straw fibers run from eave to ridge (V). Avoid the checkerboard
        # appearance of broad sinusoidal bands on the first review.
        bend = noise(n,11,seed+7)
        grain = .5+.5*np.sin(2*np.pi*(u*91+bend*.55))
        finegrain = .5+.5*np.sin(2*np.pi*(u*169+noise(n,19,seed+11)*.7))
        fiber = grain*.62 + finegrain*.38
        courses = v*3 + (noise(n,12,seed+9)-.5)*.24
        ends = np.clip((courses%1)*8,0,1)
        h = f*.23 + fiber*.40 + ends*.15 + fine*.08
        value = (.72+f*.43+fiber*.15)*(.79+ends*.21)
    elif kind in ('stone','slate'):
        rows = 4 if kind=='stone' else 6
        cols = 4 if kind=='stone' else 5
        yy = v*rows + (noise(n,8,seed+6)-.5)*.10
        xx = u*cols + (np.floor(yy)%2)*.5
        ed = np.minimum.reduce([xx%1,1-xx%1,yy%1,1-yy%1])
        edge = np.clip(ed*22,0,1)
        h = edge*.58 + f*.24 + fine*.08
        value = (.72+f*.42)*(.55+edge*.45)
    base = np.asarray(color,dtype=np.float32)
    rgb = value[:,:,None]*base[None,None,:]
    # Preserve physically plausible muted colors; grayscale relief is independent.
    rgb = np.clip(rgb + (fine[:,:,None]-.5)*.035,0,1)
    image = packed_image(name+'_albedo',rgb)
    im = nodes.new('ShaderNodeTexImage'); im.image=image
    m.node_tree.links.new(im.outputs['Color'],p.inputs['Base Color'])
    # Periodic central difference prevents normal-map seams on tiled surfaces.
    dx=(np.roll(h,-1,axis=1)-np.roll(h,1,axis=1))*1.6
    dy=(np.roll(h,-1,axis=0)-np.roll(h,1,axis=0))*1.6
    norm = np.stack([-dx,-dy,np.ones_like(h)],axis=-1)
    norm /= np.linalg.norm(norm,axis=-1,keepdims=True)
    normal = nodes.new('ShaderNodeTexImage')
    normal.image=packed_image(name+'_normal',norm*.5+.5,True)
    conv=nodes.new('ShaderNodeNormalMap')
    conv.inputs['Strength'].default_value=.65
    m.node_tree.links.new(normal.outputs['Color'],conv.inputs['Color'])
    m.node_tree.links.new(conv.outputs['Normal'],p.inputs['Normal'])
    return m

def palette(seed):
    global M
    M = {
      'oak':material('Weathered oak',(.37,.27,.18),'wood',seed=seed),
      'plaster':material('Lime and clay plaster',(.76,.71,.58),'plaster',seed=seed+3),
      'stone':material('Irregular fieldstone',(.52,.51,.44),'stone',seed=seed+6),
      'thatch':material('Aged rye thatch',(.43,.36,.225),'thatch',seed=seed+9),
      'slate':material('Weathered shingles',(.34,.32,.28),'slate',seed=seed+12),
      'dark':material('Recessed interior',(.055,.042,.029)),
      'iron':material('Forged iron',(.25,.26,.24),rough=.48,metal=.6),
      'cloth':material('Faded indigo cloth',(.18,.28,.32)),
    }

def mesh(name, verts, faces, mat, tile=1.6, bevel=0):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    bm=bmesh.new(); bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(data); bm.free(); data.update()
    uv=data.uv_layers.new(name='UVMap')
    for f in data.polygons:
        axis=max(range(3),key=lambda a:abs(f.normal[a]))
        axes=[a for a in range(3) if a!=axis]
        for l in f.loop_indices:
            p=data.vertices[data.loops[l].vertex_index].co
            uv.data[l].uv=(p[axes[0]]/tile,p[axes[1]]/tile)
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(M[mat])
    if bevel:
        b=o.modifiers.new('Worn edges','BEVEL');b.width=bevel;b.segments=2
    return o

def box(name, center, size, mat='oak', bevel=.018, rotation=None):
    a,b,c=(v/2 for v in size)
    v=[(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]
    if rotation is not None:
        v=[rotation@Vector(x) for x in v]
    v=[Vector(x)+Vector(center) for x in v]
    return mesh(name,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,bevel=bevel)

def beam(name,a,b,width=.16,mat='oak',depth=None):
    a,b=Vector(a),Vector(b)
    v=b-a
    return box(name,(a+b)*.5,(width,depth or width,v.length),mat,.012,Vector((0,0,1)).rotation_difference(v.normalized()))

def log(name,x,y,r,h,point=False):
    n=10
    v=[]
    for z,rad in [(0,r),(h-.24 if point else h,r*.86)]:
        for i in range(n):
            angle=2*math.pi*i/n
            v.append((x+rad*math.cos(angle),y+rad*math.sin(angle),z))
    faces=[tuple(range(n-1,-1,-1))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    if point:
        v.append((x+.025,y,h))
        faces += [(i+n,(i+1)%n+n,2*n) for i in range(n)]
    else:
        faces.append(tuple(range(n,2*n)))
    return mesh(name,v,faces,'oak',bevel=.008)

def gable(w,d,z,rise,mat):
    v=[(-w/2,-d/2,z),(w/2,-d/2,z),(0,-d/2,z+rise),
       (-w/2,d/2,z),(w/2,d/2,z),(0,d/2,z+rise)]
    mesh('Gable infill',v,[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],mat)

def roof(w,d,z,rise,mat):
    # One closed shell with continuous ridge and a metric, continuous UV layout.
    # No coincident faces at the peak. Thick thatch rounds over the ridge;
    # shingles have a separate overlapping, curved ridge flashing.
    across, along = 32, 24
    is_thatch = mat == 'thatch'
    thickness = .22 if is_thatch else .105
    half = w/2
    rounding = .105 if is_thatch else .018
    def surface(x,y):
        a=abs(x)/half
        softened=a*a/(2*rounding) if a<rounding else a-rounding/2
        t=max(0,1-softened/(1-rounding/2))
        wear=(.027*math.sin(y*2.7+x*.8)+.018*math.cos(y*4.3+x*1.9))
        # A soft sag plus extra irregularity along exposed thatch eaves.
        return z+rise*t+(.12 if is_thatch else .055)*math.sin(math.pi*t)+wear*(.55+.45*(1-t))
    def shell(name,xs,ys,top,depth):
        v=[]
        for layer in (0,1):
            for x in xs:
                for y in ys:
                    v.append((x,y,top(x,y)-layer*depth))
        stride=len(ys);count=len(xs)*stride;faces=[]
        for i in range(len(xs)-1):
            for j in range(len(ys)-1):
                a=i*stride+j;b=a+stride
                faces.extend([(a,b,b+1,a+1),(a+count,a+count+1,b+count+1,b+count)])
        top_bottom=len(faces)
        for i in range(len(xs)-1):
            for j in (0,len(ys)-1):
                a=i*stride+j;b=a+stride
                faces.append((a,a+count,b+count,b))
        for i in (0,len(xs)-1):
            for j in range(len(ys)-1):
                a=i*stride+j
                faces.append((a,a+1,a+count+1,a+count))
        o=mesh(name,v,faces,mat)
        uv=o.data.uv_layers.active
        slope=math.hypot(half,rise)/half
        for f in o.data.polygons:
            f.use_smooth=f.index<top_bottom
            for li in f.loop_indices:
                p=o.data.vertices[o.data.loops[li].vertex_index].co
                uv.data[li].uv=(p.y/1.7,p.x*slope/1.7)
        return o
    xs=[-half+w*i/across for i in range(across+1)]
    ys=[-d/2+d*j/along for j in range(along+1)]
    shell('Continuous rounded roof' if is_thatch else 'Continuous shingle roof',xs,ys,surface,thickness)
    if not is_thatch:
        capw=min(.25,half*.12)
        capxs=[capw*i/4 for i in range(-4,5)]
        capys=[-d/2+.025+(d-.05)*j/along for j in range(along+1)]
        def cap(x,y):
            return surface(x,y)+.045+.115*max(0,1-(x/capw)**2)
        shell('Overlapping curved ridge shingles',capxs,capys,cap,.14)
    for s in (-1,1):
        for y in (-d/2+.13,d/2-.13):
            beam('Bargeboard under eave',(s*(half-.08),y,z-thickness-.035),
                 (0,y,z+rise-thickness-.035),.10)
        for j in range(1,11):
            y=-d/2+j*d/12
            beam('Exposed rafter tail',(s*(half-.08),y,z-thickness-.06),
                 (s*(half-.43),y,z+.15),.075)

def foundation(w,d):
    box('Stone foundation',(0,0,.15),(w,d,.3),'stone',.045)
    for s in (-1,1):
        n=max(3,round(w/.56))
        for i in range(n):
            x=-w/2+(i+.5)*w/n
            box('Foundation facing',(x,s*(d/2-.035),.16),(w/n*.94,.13,.26),'stone',.025)
        n=max(3,round(d/.56))
        for i in range(n):
            y=-d/2+(i+.5)*d/n
            box('Foundation facing',(s*(w/2-.035),y,.16),(.13,d/n*.94,.26),'stone',.025)

def window(x,y,z,sign,wide=.65):
    box('Dark window recess',(x,y+sign*.025,z),(wide,.085,.75),'dark',.006)
    for dx in (-wide/2,wide/2):
        box('Window jamb',(x+dx,y+sign*.085,z),(.095,.12,.87))
    for dz in (-.38,.38):
        box('Window lintel',(x,y+sign*.085,z+dz),(wide+.13,.12,.105))
    box('Window crossbar',(x,y+sign*.1,z),(.065,.10,.75))
    box('Window crossbar',(x,y+sign*.1,z),(wide,.10,.06))
    for s in (-1,1):
        sx=x+s*(wide*.75+.07)
        box('Open plank shutter',(sx,y+sign*.10,z),(.30,.09,.83))
        for zz in (-.25,.25):
            box('Shutter hinge',(sx,y+sign*.15,z+zz),(.26,.022,.035),'iron',.003)
    box('Weathered sill',(x,y+sign*.11,z-.45),(wide+.25,.25,.10))

def cottage(w,d,variant,role):
    # Collision footprint includes eaves and steps; decorations stay inside it.
    bw,bd=w-.72,d-(1.65 if role=='house' and variant=='b' else .85)
    hall=role=='hall'
    h=4.65 if hall else (3.25 if role=='barracks' else (2.48 if variant=='a' else 3.25))
    rise=2.65 if hall else (1.72 if role=='barracks' else (2.65 if variant=='a' else 1.72))
    roofmat='thatch' if role=='house' and variant=='a' else 'slate'
    foundation(bw,bd)
    if hall:
        box('Lower stone storey',(0,0,1.52),(bw,bd,2.44),'stone',.045)
        box('Upper timber storey',(0,0,(2.74+h+.30)/2),(bw,bd,h+.30-2.74),'plaster',.025)
    else:
        box('Lime infill walls',(0,0,.30+h/2),(bw,bd,h),'plaster',.03)
    top=.30+h
    gable(bw,bd,top,rise,'plaster')
    roof(w-.06,d-.06,top+.015,rise,roofmat)
    for sign in (-1,1):
        y=sign*(bd/2+.015)
        for x in (-bw/2,-bw*.24,bw*.24,bw/2):
            box('Structural post',(x,y,.30+h/2),(.17,.18,h))
        for z in (.36,top-.08)+( (2.74,) if hall else () ):
            box('Sill and wall plate',(0,y,z),(bw+.13,.17,.16))
        beam('Left gable brace',(-bw/2,y,top),(0,y,top+rise),.14)
        beam('Right gable brace',(bw/2,y,top),(0,y,top+rise),.14)
        beam('King post',(0,y,top),(0,y,top+rise),.13)
        for x in (-bw*.28,bw*.28):
            window(x,y,1.82 if not hall else 3.55,sign,.66 if not hall else .85)
        if hall:
            for x in (-bw*.33,bw*.33):
                box('Stone slit window',(x,y+sign*.035,1.68),(.34,.095,.64),'dark')
    for sign in (-1,1):
        x=sign*(bw/2+.01)
        for i in range(4):
            y=-bd/2+i*bd/3
            box('Side upright',(x,y,.30+h/2),(.18,.17,h))
            if i<3:
                beam('Diagonal wall brace',(x,y,.45),(x,y+bd/3,top-.13),.105)
        for z in (.36,top-.08)+( (2.74,) if hall else () ):
            box('Side wall plate',(x,0,z),(.17,bd,.16))
        for y in (-bd*.23,bd*.23):
            box('Side recessed window',(x+sign*.075,y,1.86 if not hall else 3.55),(.12,.7,.7),'dark')
            for dz in (-.40,.40):
                box('Side window frame',(x+sign*.085,y,(1.86 if not hall else 3.55)+dz),(.15,.83,.10))
    # Front door is 2.03 m high. Front = negative Blender Y.
    y=-bd/2-.08
    dw=1.72 if role=='barracks' else 1.18
    box('Door reveal',(0,y,1.315),(dw,.15,2.03),'dark')
    planks=9 if role=='barracks' else 6
    for i in range(planks):
        box('Hand-hewn door plank',(-dw/2+(i+.5)*dw/planks,y-.07,1.31),(dw/planks-.008,.10,1.98))
    for z in (.65,1.95):
        box('Door iron strap',(0,y-.13,z),(dw-.16,.024,.065),'iron',.003)
    for x in (-dw/2,dw/2):
        box('Door jamb',(x,y,1.38),(.14,.20,2.16))
    box('Door lintel',(0,y,2.44),(dw+.19,.20,.16))
    box('Door threshold',(0,y-.10,.12),(dw+.20,.37,.24),'stone',.035)
    box('Latch',(dw*.34,y-.15,1.31),(.14,.045,.045),'iron',.006)
    if role=='house' and variant=='b':
        front=-bd/2
        for x in (-.99,.99):
            box('Porch footing',(x,front-.60,.12),(.25,.25,.24),'stone')
            box('Porch post',(x,front-.60,1.19),(.12,.12,2.20))
            beam('Porch knee brace',(x,front-.60,1.80),(x*.70,front-.60,2.25),.09)
        box('Porch canopy',(0,front-.37,2.35),(2.28,.78,.13),'slate',.012)
        box('Porch beam',(0,front-.60,2.25),(2.22,.13,.13))
    if hall:
        for x in (-bw/2+.08,bw/2-.08):
            for sy in (-1,1):
                for i in range(5):
                    box('Stone corner quoin',(x,sy*(bd/2+.015),.53+i*.44),(.37 if i%2 else .48,.16,.40),'stone',.028)
    cx=bw*.24;cy=bd*.25;cz=top+rise*.82
    box('Masonry chimney',(cx,cy,cz),(.68,.65,1.75),'stone',.04)
    box('Chimney crown',(cx,cy,cz+.87),(.85,.82,.16),'stone',.025)
    box('Chimney opening',(cx,cy,cz+.96),(.43,.42,.015),'dark',0)
    if role=='barracks':
        box('Banner pole',(-bw*.36,-bd/2-.12,2.35),(.075,.075,2.4))
        box('Indigo banner',(-bw*.36+.37,-bd/2-.16,2.79),(.62,.035,1.03),'cloth',.006)
        box('Banner crossbar',(-bw*.36+.32,-bd/2-.14,3.35),(.82,.07,.07))

def tower():
    for x in (-1.68,1.68):
        for y in (-1.68,1.68):
            box('Stone pier',(x,y,.24),(.48,.48,.48),'stone',.035)
            box('Tower post',(x,y,3.44),(.29,.29,6.45))
    for s in (-1,1):
        y=s*1.68;x=s*1.68
        beam('Cross brace',(-1.68,y,.6),(1.68,y,4.8),.19)
        beam('Cross brace',(x,-1.68,4.8),(x,1.68,.6),.19)
        for z in (4.72,5.75):
            box('Platform rail',(0,y,z),(3.68,.17,.19))
            box('Platform rail',(x,0,z),(.17,3.68,.19))
        for j in range(10):
            a=-1.52+j*.338
            box('Parapet plank',(a,y,5.19),(.31,.10,.76))
            box('Parapet plank',(x,a,5.19),(.10,.31,.76))
    for j in range(12):
        box('Platform floor',(-1.81+j*.33,0,4.78),(.32,3.96,.14))
    for x in (-.45,.45):
        beam('Ladder upright',(x,-2.05,.08),(x,-1.65,4.7),.12)
    for j in range(13):
        z=.26+j*.34;y=-2.05+.4*z/4.7
        box('Ladder rung',(0,y,z),(.98,.11,.08))
    gable(3.55,3.55,6.58,1.5,'plaster')
    roof(4.44,4.44,6.58,1.5,'slate')

def wall():
    for i in range(10):
        log('Split oak palisade',-1.80+i*.4,0,.185,2.8+rng.uniform(-.13,.14),True)
    for z in (.75,1.92):
        box('Horizontal fastening rail',(0,.238,z),(3.97,.145,.16))
    for x in (-1.66,1.66):
        box('Iron fastening plate',(x,.31,1.92),(.21,.02,.22),'iron',.004)

def economy_palette(typ):
    global M
    if typ=='farm':
        M={
            'oak':material('Field fence oak',(.36,.26,.16),'wood',seed=418),
            'soil':material('Cultivated earth',(.34,.235,.145),'plaster',seed=420),
            'stalk':material('Wheat stalk',(.49,.45,.18)),
            'grain':material('Ripe golden grain',(.72,.58,.29)),
            'leaf':material('Dry wheat leaves',(.45,.40,.18)),
        }
    else:
        M={
            'oak':material('Rough-sawn workshop timber',(.36,.265,.17),'wood',seed=411),
            'plaster':material('Workshop infill',(.68,.62,.48),'plaster',seed=412),
            'stone':material('Workshop foundation',(.48,.47,.42),'stone',seed=413),
            'rubble':material('Quarried rock',(.51,.49,.43),'plaster',seed=414),
            'thatch':material('Workshop thatch',(.44,.37,.23),'thatch',seed=415),
            'slate':material('Workshop shingles',(.34,.32,.28),'slate',seed=416),
            'dark':material('Dark end grain',(.20,.145,.09),'wood',seed=417),
            'iron':material('Workshop metal',(.26,.26,.24),metal=.45,rough=.58),
        }

def round_timber(name,a,b,r):
    a,b=Vector(a),Vector(b)
    axis=b-a; rot=Vector((0,0,1)).rotation_difference(axis.normalized())
    n=10;verts=[]
    for p,radius in ((a,r),(b,r*.94)):
        for k in range(n):
            angle=2*math.pi*k/n
            verts.append(p+rot@Vector((radius*math.cos(angle),radius*math.sin(angle),0)))
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(k,(k+1)%n,(k+1)%n+n,k+n) for k in range(n)]
    o=mesh(name,verts,faces,'oak',bevel=.012)
    o.data.materials.append(M['dark'])
    for f in o.data.polygons:
        if len(f.vertices)==n: f.material_index=1
    # Keep one material per object for the material-group optimizer.
    # A separate end disk provides readable sawn log end grain.
    return o

def rubble(x,y,z,rx,ry,rz):
    v=[]
    for ring,level,rad in ((0,-.8,.66),(1,-.1,1),(2,.75,.70)):
        for i in range(7):
            a=2*math.pi*i/7+.24*(ring%2)
            j=rng.uniform(.84,1.12)
            v.append((x+rx*rad*j*math.cos(a),y+ry*rad*j*math.sin(a),z+rz*(level+rng.uniform(-.12,.12))))
    faces=[tuple(range(6,-1,-1)),tuple(range(14,21))]
    for j in range(2):
        for i in range(7):
            a=j*7+i;b=j*7+(i+1)%7
            faces.append((a,b,b+7,a+7))
    return mesh('Irregular quarried rock',v,faces,'rubble',bevel=.025)

def workshop(typ):
    # Open-sided workplaces, not house variants. Everything fits the DEF footprint.
    lumber=typ=='lumber'
    sw,sd=(3.9,4.2) if lumber else (4.4,4.0)
    h=2.65 if lumber else 2.45
    for sx in (-1,1):
        for sy in (-1,1):
            x=sx*(sw/2-.32);y=sy*(sd/2-.27)
            box('Stone foot',(x,y,.15),(.39,.39,.30),'stone',.035)
            box('Shed post',(x,y,h/2+.11),(.19,.19,h))
            beam('Shed knee brace',(x,y,h-.58),(x*.68,y,h-.04),.12)
    for sx in (-1,1):
        box('Eave timber',(sx*(sw/2-.32),0,h),( .22,sd-.15,.19))
    for sy in (-1,1):
        box('Gable tie beam',(0,sy*(sd/2-.27),h),(sw-.15,.19,.19))
    roof(sw,sd,h+.08,1.08 if lumber else .94,'thatch' if lumber else 'slate')
    for i in range(12):
        box('Rear weatherboard',(-sw/2+.25+i*(sw-.50)/12,sd/2-.27,1.12),((sw-.50)/12-.025,.11,1.9))
    if lumber:
        for layer in range(2):
            for i in range(3-layer):
                x=2.34+i*.31+layer*.15
                y=.05+rng.uniform(-.15,.15)
                z=.19+layer*.28
                round_timber('Stacked timber',(x,y-1.42,z),(x,y+1.24,z),.165)
        for sy in (-1,1):
            y=sy*.65-2.7
            for sx in (-1,1):
                beam('Sawhorse leg',(sx*.52,y,.03),(-sx*.16,y,.82),.11)
        round_timber('Log on sawbench',(0,-3.47,.78),(0,-1.95,.78),.17)
        box('Workbench top',(-1.0,.22,.93),(1.35,.67,.14))
        for x in (-1.50,-.50):
            for y in (-.01,.45):
                box('Workbench leg',(x,y,.42),(.11,.11,.84))
    else:
        for sx in (-1,1):
            for j in range(7):
                x=sx*(2.70+rng.uniform(-.24,.38))
                y=-2.2+j*.64+rng.uniform(-.18,.18)
                r=rng.uniform(.27,.48)
                rubble(x,y,r*.79,r*.89,r*.73,r*.83)
        for i in range(3):
            box('Cut blocks ready for hauling',(-.83+i*.83,-2.84,.28),(.72,.68,.56),'stone',.035)
        box('Stonecutter table',(0,.05,.79),(1.80,.75,.16))
        for x in (-.76,.76):
            for y in (-.23,.33):
                box('Stonecutter trestle',(x,y,.34),(.15,.16,.68))
        beam('Mallet handle',(-.35,.0,.91),(-.08,.14,1.05),.06)
        box('Mallet head',(-.03,.15,1.07),(.22,.11,.11),'iron')

def farm():
    # A single batched wheat mesh per material, no individual plant objects.
    box('Farm soil',(0,0,.045),(9.65,12.6,.09),'soil',.04)
    for j in range(12):
        x=-4.42+j*.80
        box('Raised furrow',(x,0,.086),(.49,12.02,.115),'soil',.04)
    groups={k:([],[]) for k in ('stalk','grain','leaf')}
    def poly(k,points,faces):
        v,f=groups[k];offset=len(v);v.extend(points)
        f.extend(tuple(offset+i for i in face) for face in faces)
    for j in range(12):
        for i in range(25):
            for stem in range(3):
                x=-4.42+j*.80+rng.uniform(-.20,.20)
                y=-5.85+i*.48+rng.uniform(-.13,.13)
                h=rng.uniform(.61,.92);lean=rng.uniform(-.09,.09);base=.13
                p=(x+lean,y+.035,base+h)
                poly('stalk',[(x-.012,y,base),(x+.012,y,base),(p[0]+.009,p[1],p[2]),(p[0]-.009,p[1],p[2]),
                              (x,y-.012,base),(x,y+.012,base),(p[0],p[1]+.009,p[2]),(p[0],p[1]-.009,p[2])],
                              [(0,1,2,3),(4,5,6,7)])
                # Wheat heads have a tapered grain cluster rather than cone crops.
                a,b,c=p; r=rng.uniform(.027,.039);k=.13
                poly('grain',[(a-r,b,c-k*.3),(a,b-r,c-k*.3),(a+r,b,c-k*.3),(a,b+r,c-k*.3),(a,b,c+k),
                              (a,b,c-k)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)])
                s=-1 if stem%2 else 1
                poly('leaf',[(x,y,base+h*.38),(x+s*.16,y+.045,base+h*.56),(x+s*.08,y-.01,base+h*.43)],
                     [(0,1,2)])
    for k,(v,f) in groups.items():mesh('Batched crop '+k,v,f,k)
    for sx in (-1,1):
        x=sx*4.88
        for i in range(7):
            y=-5.85+i*1.95
            box('Field boundary post',(x,y,.37),(.11,.11,.74))
        for z in (.26,.52):
            box('Field rail',(x,0,z),(.075,11.8,.075))

def select_only(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects: obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0] if objects else None

def optimize():
    objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
    select_only(objects)
    bpy.ops.object.convert(target='MESH')
    groups={}
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH':
            groups.setdefault(o.data.materials[0].name,[]).append(o)
    for name,group in groups.items():
        select_only(group)
        if len(group)>1:
            bpy.ops.object.join()
        bpy.context.object.name=name
    select_only([o for o in bpy.context.scene.objects if o.type=='MESH'])

def validate_glb(path,w,d):
    data=path.read_bytes()
    magic,version,length=struct.unpack_from('<4sII',data)
    assert magic==b'glTF' and version==2 and length==len(data),path
    n,kind=struct.unpack_from('<I4s',data,12)
    assert kind==b'JSON'
    doc=json.loads(data[20:20+n])
    assert not any('uri' in b for b in doc.get('buffers',[]))
    assert not any('uri' in i for i in doc.get('images',[]))
    tri=0
    for m in doc.get('meshes',[]):
        for p in m['primitives']:
            assert p.get('mode',4)==4
            idx=p.get('indices')
            tri += doc['accessors'][idx if idx is not None else p['attributes']['POSITION']]['count']//3
    assert 0<tri<=MAX_TRIANGLES,(path,tri)
    assert 0<len(data)<=MAX_BYTES,(path,len(data))
    # Bounds are measured in Blender world space before exporting (Z up).
    vertices=[o.matrix_world@Vector(v) for o in bpy.context.scene.objects if o.type=='MESH' for v in o.bound_box]
    lo=[min(v[i] for v in vertices) for i in range(3)]
    hi=[max(v[i] for v in vertices) for i in range(3)]
    assert lo[0]>=-w/2-.035 and hi[0]<=w/2+.035,(path,lo,hi)
    assert lo[1]>=-d/2-.035 and hi[1]<=d/2+.035,(path,lo,hi)
    assert lo[2]>=-.03 and hi[2]<13,(path,lo,hi)
    return dict(file=path.name,bytes=len(data),triangles=tri,sha256=hashlib.sha256(data).hexdigest(),
                footprint=[w,d],height=round(hi[2],3))

def build(game,review):
    global TEXTURE_LIMIT
    out=game/'assets'/'blender'
    out.mkdir(parents=True,exist_ok=True)
    review.mkdir(parents=True,exist_ok=True)
    entries=[]
    for i,(typ,variant,w,d) in enumerate(SPECS):
        reset()
        TEXTURE_LIMIT=256 if typ in ('lumber','quarry','farm') else 512
        if typ in ('lumber','quarry','farm'):
            economy_palette(typ)
            if typ=='farm': farm()
            else: workshop(typ)
        else:
            palette(100+i*13)
            if typ=='tower': tower()
            elif typ=='wall': wall()
            else: cottage(w,d,variant,typ)
        stem=typ+'-'+variant
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(review/(stem+'.blend')),compress=True)
        optimize()
        bpy.context.view_layer.update()
        path=out/(stem+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True)
        entry=validate_glb(path,w,d)
        entry.update(type=typ,variant=variant)
        entries.append(entry)
    assert sum(e['bytes'] for e in entries)<=20*1024*1024
    (out/'manifest.json').write_text(json.dumps({'schema':1,'generator':'Blender '+bpy.app.version_string,'models':entries},indent=2)+'\n')
    return out,entries

def preview(out,entries,review):
    reset()
    locations=[(-13,-12),(0,-12),(14,-12),(-13,1),(0,1),(13,1),(-13,15),(0,15),(14,15)]
    for e,(x,y) in zip(entries,locations):
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(out/e['file']))
        imported=set(bpy.data.objects)-before
        for o in imported:
            if o.parent is None: o.location+=Vector((x,y,0))
    M['ground']=material('Review ground',(.23,.27,.18),rough=1)
    box('Ground',(0,0,-.17),(61,56,.3),'ground',0)
    s=bpy.context.scene
    s.world=bpy.data.worlds.new('Overcast blue sky')
    s.world.use_nodes=True
    s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.53,.66,.82,1)
    s.world.node_tree.nodes.get('Background').inputs[1].default_value=.48
    data=bpy.data.lights.new('Afternoon sun','SUN');data.energy=2.8;data.angle=.10
    light=bpy.data.objects.new('Afternoon sun',data);s.collection.objects.link(light)
    light.rotation_euler=Vector((.5,.4,-1)).to_track_quat('-Z','Y').to_euler()
    data=bpy.data.cameras.new('Review camera');data.type='ORTHO';data.ortho_scale=52
    cam=bpy.data.objects.new('Review camera',data);s.collection.objects.link(cam);cam.location=(30,-54,42)
    cam.rotation_euler=(Vector((0,0,2.2))-cam.location).to_track_quat('-Z','Y').to_euler()
    s.camera=cam
    # Ubuntu's Blender package is built without OpenImageDenoise.
    # Use a portable CPU render without optional denoising libraries.
    s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=32;s.cycles.use_denoising=False
    for layer in s.view_layers:
        if hasattr(layer.cycles,'use_denoising'):
            layer.cycles.use_denoising=False
    s.render.resolution_x=1536;s.render.resolution_y=1080;s.render.resolution_percentage=100
    s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=91
    s.render.filepath=str(out/'review.jpg')
    bpy.ops.render.render(write_still=True)
    assert (out/'review.jpg').stat().st_size>10000
    bpy.ops.wm.save_as_mainfile(filepath=str(review/'kit-review.blend'),compress=True)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--game',required=True,type=Path)
    args.add_argument('--review',required=True,type=Path)
    p=args.parse_args(sys.argv[sys.argv.index('--')+1:])
    out,entries=build(p.game.resolve(),p.review.resolve())
    print('Blender asset kit verified:',len(entries),'models',sum(e['bytes'] for e in entries),'bytes',flush=True)
    preview(out,entries,p.review.resolve())
    print('Blender review render verified',flush=True)
