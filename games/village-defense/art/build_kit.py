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
]
MAX_BYTES = 4 * 1024 * 1024
MAX_TRIANGLES = 40000
rng = random.Random(731)
M = {}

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
    n = 512 if kind in ('thatch','wood','slate') else 256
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
        grain = np.sin(2*np.pi*(v*83 + noise(n,7,seed+7)*2.1))*.5+.5
        band = np.clip(np.sin(2*np.pi*(u*5+noise(n,7,seed)*.06))*.6+.6,0,1)
        h = f*.22 + grain*.35 + band*.22
        value = .65 + f*.42 + grain*.13 + band*.14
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
      'thatch':material('Aged rye thatch',(.48,.40,.25),'thatch',seed=seed+9),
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
    # Thick, continuous curved roof surfaces with softly uneven eaves and ridge.
    rows=14; along=18
    for s in (-1,1):
        v=[]
        for layer in (0,1):
            for i in range(rows+1):
                t=i/rows
                x=s*w/2*(1-t)
                for j in range(along+1):
                    y=-d/2+j*d/along
                    h=z+rise*t+.12*math.sin(math.pi*t)
                    h+=.035*math.sin(y*2.7+t*4)+.022*math.cos(y*4.3)
                    v.append((x,y,h-layer*(.15 if mat=='thatch' else .095)))
        stride=along+1; count=(rows+1)*stride; faces=[]
        for i in range(rows):
            for j in range(along):
                a=i*stride+j;b=a+stride
                faces.extend([(a,a+1,b+1,b),(a+count,b+count,b+count+1,a+count+1)])
        for i in range(rows):
            for j in (0,along):
                a=i*stride+j;b=a+stride
                faces.append((a,b,b+count,a+count))
        for i in (0,rows):
            for j in range(along):
                a=i*stride+j
                faces.append((a,a+count,a+count+1,a+1))
        o=mesh('Curved roof '+str(s),v,faces,mat,tile=1.5)
        for f in o.data.polygons: f.use_smooth=True
        for y in (-d/2+.12,d/2-.12):
            beam('Bargeboard',(s*(w/2-.05),y,z-.11),(0,y,z+rise-.09),.13)
        for j in range(1,11):
            y=-d/2+j*d/12
            beam('Exposed rafter tail',(s*(w/2-.04),y,z-.14),(s*(w/2-.43),y,z+.15),.085)
    beam('Ridge cap',(0,-d/2+.08,z+rise+.04),(0,d/2-.08,z+rise+.04),.13,mat)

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
    bw,bd=w-.72,d-.85
    hall=role=='hall'
    h=4.65 if hall else (3.15 if role=='barracks' else (2.78 if variant=='a' else 3.05))
    rise=2.65 if hall else (2.30 if variant=='a' else 1.94)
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
    box('Door reveal',(0,y,1.315),(1.2,.15,2.03),'dark')
    for i in range(6):
        box('Hand-hewn door plank',(-.49+i*.196,y-.07,1.31),(.19,.10,1.98))
    for z in (.65,1.95):
        box('Door iron strap',(0,y-.13,z),(1.02,.024,.065),'iron',.003)
    for x in (-.61,.61):
        box('Door jamb',(x,y,1.38),(.14,.20,2.16))
    box('Door lintel',(0,y,2.44),(1.39,.20,.16))
    box('Door threshold',(0,y-.10,.12),(1.4,.37,.24),'stone',.035)
    box('Latch',(.39,y-.15,1.31),(.14,.045,.045),'iron',.006)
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
    out=game/'assets'/'blender'
    out.mkdir(parents=True,exist_ok=True)
    review.mkdir(parents=True,exist_ok=True)
    entries=[]
    for i,(typ,variant,w,d) in enumerate(SPECS):
        reset()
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
    locations=[(-10,-8), (0,-8),(11,-6),(-10,6),(2,7),(11,6)]
    for e,(x,y) in zip(entries,locations):
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(out/e['file']))
        imported=set(bpy.data.objects)-before
        for o in imported:
            if o.parent is None: o.location+=Vector((x,y,0))
    M['ground']=material('Review ground',(.23,.27,.18),rough=1)
    box('Ground',(0,0,-.17),(55,48,.3),'ground',0)
    s=bpy.context.scene
    s.world=bpy.data.worlds.new('Overcast blue sky')
    s.world.use_nodes=True
    s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.53,.66,.82,1)
    s.world.node_tree.nodes.get('Background').inputs[1].default_value=.48
    data=bpy.data.lights.new('Afternoon sun','SUN');data.energy=2.8;data.angle=.10
    light=bpy.data.objects.new('Afternoon sun',data);s.collection.objects.link(light)
    light.rotation_euler=Vector((.5,.4,-1)).to_track_quat('-Z','Y').to_euler()
    data=bpy.data.cameras.new('Review camera');data.type='ORTHO';data.ortho_scale=39
    cam=bpy.data.objects.new('Review camera',data);s.collection.objects.link(cam);cam.location=(30,-46,35)
    cam.rotation_euler=(Vector((0,0,2.2))-cam.location).to_track_quat('-Z','Y').to_euler()
    s.camera=cam
    # Ubuntu's Blender package is built without OpenImageDenoise.
    # Use a portable CPU render without optional denoising libraries.
    s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=32;s.cycles.use_denoising=False
    for layer in s.view_layers:
        if hasattr(layer.cycles,'use_denoising'):
            layer.cycles.use_denoising=False
    s.render.resolution_x=1280;s.render.resolution_y=900;s.render.resolution_percentage=100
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
