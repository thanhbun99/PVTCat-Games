"""Blender living-world assets, metric scale, independently rebuilt.
No external models. Characters use a real armature and weighted meshes;
game drives joint poses from simulation time, preserving pause/speed.
"""
import argparse, json, math, random, struct, hashlib, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build_kit as B

rng=random.Random(582)
SPECS=('civil','guard','enemy','oak','pine')
LIMIT=4*1024*1024

def palette(kind):
    colors={
        'skin':(.55,.36,.23),'hair':(.105,.075,.045),'eye':(.055,.042,.032),
        'cloth':{'civil':(.31,.27,.15),'guard':(.15,.26,.30),'enemy':(.38,.16,.12)}.get(kind,(.31,.27,.15)),
        'trim':(.40,.32,.19),'leather':(.16,.105,.065),'pants':(.20,.20,.16),
        'iron':(.34,.35,.32),'wood':(.31,.22,.14),
        'bark':(.24,.18,.12),'bark2':(.31,.23,.15),
        'leaf1':(.15,.245,.085),'leaf2':(.225,.335,.12),'leaf3':(.30,.39,.15),
    }
    B.M={k:B.material(k,c,rough=.56 if k=='iron' else .94,metal=.5 if k=='iron' else 0) for k,c in colors.items()}
    for k in ('leaf1','leaf2','leaf3'):
        B.M[k].use_backface_culling=False
    if kind in ('civil','guard','enemy'):
        # A small woven-cloth color map replaces the plastic uniform surface.
        n=128
        y,x=np.mgrid[0:n,0:n]
        noise=np.random.default_rng(832).random((n,n))
        weave=.91+.08*np.sin(x*np.pi/2)*np.sin(y*np.pi/2)+.07*(noise-.5)
        rgb=np.asarray(colors['cloth'],dtype=np.float32)[None,None,:]*weave[:,:,None]
        image=B.packed_image('Woven wool',rgb)
        m=B.M['cloth'];node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=image
        m.node_tree.links.new(node.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    else:
        foliage_atlas(kind)

def foliage_atlas(kind):
    # Original RGBA twig/leaf cluster. Many little leaves share one polygon card.
    # This avoids the oversized solid diamonds of the previous tree canopy.
    n=256; yy,xx=np.mgrid[0:n,0:n].astype(np.float32)/n-.5
    rgba=np.zeros((n,n,4),dtype=np.float32);rgba[:,:,:3]=(.20,.30,.10)
    r=random.Random(995 if kind=='oak' else 413)
    def paint(cx,cy,a,length,width,col):
        u=(xx-cx)*math.cos(a)+(yy-cy)*math.sin(a)
        v=-(xx-cx)*math.sin(a)+(yy-cy)*math.cos(a)
        # Tapered leaf silhouette, subtly lobed oak edge and a lighter vein.
        lobes=1+.12*np.cos(u/length*math.pi*6) if kind=='oak' else 1
        shape=(u/length)**2+(v/(width*lobes))**2
        alpha=np.clip((1-shape)*12,0,1)
        vein=np.exp(-np.abs(v)/.003)*.10
        shade=np.clip(.87+.16*np.cos(u/length*2)+vein,.65,1.18)
        hit=alpha>rgba[:,:,3]
        rgba[hit,:3]=np.asarray(col)[None,:]*shade[hit,None]
        rgba[:,:,3]=np.maximum(rgba[:,:,3],alpha)
    for i in range(7):
        a=i*math.tau/7+.25
        for j in range(1,5):
            dist=.065+j*.058;cx=math.cos(a)*dist;cy=math.sin(a)*dist
            for sign in (-1,1):
                angle=a+sign*(.7 if kind=='oak' else 1.12)
                col=r.choice(((.24,.39,.115),(.32,.44,.17),(.17,.30,.095),(.36,.46,.18)))
                paint(cx+math.cos(angle)*.026,cy+math.sin(angle)*.026,angle,r.uniform(.055,.078),r.uniform(.022,.035) if kind=='oak' else .012,col)
    # Keep transparent borders and the original diamond card corners.
    rgba[:,:,3]*=np.clip((.49-np.abs(xx)-np.abs(yy))*55,0,1)
    image=bpy.data.images.new('Oak foliage atlas' if kind=='oak' else 'Pine needle atlas',width=n,height=n,alpha=True)
    image.alpha_mode='STRAIGHT';image.pixels.foreach_set(np.clip(rgba,0,1).ravel());image.update();image.pack()
    for k in ('leaf1','leaf2','leaf3'):
        m=B.M[k];nodes=m.node_tree.nodes;bsdf=nodes.get('Principled BSDF')
        node=nodes.new('ShaderNodeTexImage');node.image=image
        m.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Base Color'])
        m.node_tree.links.new(node.outputs['Alpha'],bsdf.inputs['Alpha'])
        m.blend_method='CLIP';m.alpha_threshold=.38


def ellipsoid(name,center,scale,mat,n=12,rings=8):
    cx,cy,cz=center;rx,ry,rz=scale
    v=[(cx,cy,cz-rz)]
    for j in range(1,rings):
        t=-math.pi/2+math.pi*j/rings
        for i in range(n):
            a=2*math.pi*i/n
            v.append((cx+rx*math.cos(t)*math.cos(a),cy+ry*math.cos(t)*math.sin(a),cz+rz*math.sin(t)))
    top=len(v);v.append((cx,cy,cz+rz))
    f=[(0,1+(i+1)%n,1+i) for i in range(n)]
    for j in range(rings-2):
        for i in range(n):
            a=1+j*n+i;b=1+j*n+(i+1)%n
            f.append((a,b,b+n,a+n))
    f += [(top,1+(rings-2)*n+i,1+(rings-2)*n+(i+1)%n) for i in range(n)]
    o=B.mesh(name,v,f,mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def tube(name,points,radii,mat,n=9):
    verts=[]
    for i,(p,r) in enumerate(zip(points,radii)):
        p=Vector(p)
        d=Vector(points[min(i+1,len(points)-1)])-Vector(points[max(i-1,0)])
        q=Vector((0,0,1)).rotation_difference(d.normalized())
        for j in range(n):
            a=j*2*math.pi/n;verts.append(p+q@Vector((r*math.cos(a),r*math.sin(a),0)))
    f=[tuple(range(n-1,-1,-1)),tuple(range((len(points)-1)*n,len(points)*n))]
    for k in range(len(points)-1):
        for j in range(n):
            a=k*n+j;b=k*n+(j+1)%n;f.append((a,b,b+n,a+n))
    o=B.mesh(name,verts,f,mat)
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return o

def garment():
    v=[];n=20
    # Bell-shaped hem, waist, chest, shoulder and neck; seams are geometry, not cubes.
    for z,rx,ry in ((.69,.235,.145),(.84,.192,.127),(1.04,.158,.113),(1.21,.213,.137),(1.35,.20,.105),(1.42,.09,.080)):
        for i in range(n):
            a=2*math.pi*i/n
            fold=1+.035*math.cos(a*7) if z<1.04 else 1
            v.append((rx*math.cos(a)*fold,ry*math.sin(a)*fold,z+.009*math.cos(a*5)))
    f=[tuple(range(n-1,-1,-1)),tuple(range(5*n,6*n))]
    for j in range(5):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;f.append((a,b,b+n,a+n))
    o=B.mesh('Tailored tunic',v,f,'cloth')
    for p in o.data.polygons:p.use_smooth=True
    return o

def person(kind):
    # Front = -Y in Blender (+Z after glTF Y-up export).
    arm=bpy.data.armatures.new('Human rig');rig=bpy.data.objects.new('Human rig',arm)
    bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    def bone(name,head,tail,parent=None):
        b=arm.edit_bones.new(name);b.head=head;b.tail=tail
        if parent:b.parent=arm.edit_bones[parent]
        return b
    bone('body',(0,0,.94),(0,0,1.43))
    bone('head',(0,0,1.43),(0,0,1.72),'body')
    for sign,side in ((-1,'L'),(1,'R')):
        x=sign
        bone('arm_'+side,(x*.205,0,1.32),(x*.255,0,1.06),'body')
        bone('forearm_'+side,(x*.255,0,1.06),(x*.27,-.015,.83),'arm_'+side)
        bone('leg_'+side,(x*.102,0,.78),(x*.104,0,.43),'body')
        bone('shin_'+side,(x*.104,0,.43),(x*.104,0,.105),'leg_'+side)
    bpy.ops.object.mode_set(mode='OBJECT')
    def bind(o,b):
        g=o.vertex_groups.new(name=b);g.add(list(range(len(o.data.vertices))),1,'REPLACE')
        o.parent=rig
        m=o.modifiers.new('Skin','ARMATURE');m.object=rig
    def shape(name,c,s,m,b,n=12,r=8):bind(ellipsoid(name,c,s,m,n,r),b)
    def joint(name,c,s,m,upper,lower):
        o=ellipsoid(name,c,s,m,12,8)
        a=o.vertex_groups.new(name=upper);b=o.vertex_groups.new(name=lower)
        for v in o.data.vertices:
            w=max(0,min(1,.5+(v.co.z-c[2])/(2*s[2])))
            if w>0:a.add([v.index],w,'REPLACE')
            if w<1:b.add([v.index],1-w,'REPLACE')
        o.parent=rig;mod=o.modifiers.new('Skin','ARMATURE');mod.object=rig
    def rod(name,a,b,r1,r2,m,j):bind(tube(name,[a,b],[r1,r2],m,10),j)
    bind(garment(),'body')
    shape('Neck',(0,0,1.43),(.057,.062,.105),'skin','head')
    shape('Face',(0,-.013,1.60),(.103,.087,.135),'skin','head',16,10)
    shape('Nose',(0,-.100,1.59),(.025,.037,.036),'skin','head',8,5)
    for sign in (-1,1):
        shape('Ear',(sign*.101,0,1.59),(.022,.031,.042),'skin','head',8,5)
        shape('Eye',(sign*.038,-.092,1.628),(.016,.006,.008),'eye','head',8,5)
    if kind=='civil':
        shape('Wool cap',(0,.003,1.683),(.115,.102,.069),'trim','head')
        shape('Hair at nape',(0,.039,1.594),(.103,.060,.094),'hair','head')
    else:
        shape('Iron helmet',(0,.004,1.684),(.122,.108,.086),'iron','head',16,8)
        bind(B.box('Nasal guard',(0,-.11,1.623),(.031,.029,.125),'iron',.007),'head')
        shape('Padded collar',(0,0,1.365),(.139,.102,.055),'leather','body')
    shape('Belt',(0,0,1.015),(.168,.126,.040),'leather','body')
    bind(B.box('Belt buckle',(0,-.127,1.016),(.064,.021,.047),'iron',.005),'body')
    for sign,side in ((-1,'L'),(1,'R')):
        x=sign
        rod('Upper sleeve',(x*.205,0,1.32),(x*.255,0,1.06),.076,.054,'cloth','arm_'+side)
        joint('Tailored shoulder',(x*.205,0,1.30),(.074,.073,.092),'cloth','body','arm_'+side)
        rod('Lower sleeve',(x*.255,0,1.06),(x*.269,-.012,.885),.055,.043,'cloth','forearm_'+side)
        joint('Sleeve elbow',(x*.255,0,1.06),(.058,.055,.070),'cloth','arm_'+side,'forearm_'+side)
        shape('Hand',(x*.27,-.015,.84),(.038,.030,.059),'skin','forearm_'+side)
        rod('Thigh',(x*.102,0,.78),(x*.104,0,.43),.085,.057,'pants','leg_'+side)
        rod('Calf',(x*.104,0,.43),(x*.104,0,.11),.055,.043,'leather','shin_'+side)
        joint('Knee seam',(x*.104,0,.43),(.057,.054,.066),'pants','leg_'+side,'shin_'+side)
        shape('Ankle boot',(x*.104,-.035,.10),(.061,.108,.075),'leather','shin_'+side)
        shape('Boot toe',(x*.104,-.103,.055),(.062,.076,.036),'leather','shin_'+side)
    if kind!='civil':
        # Small round shield and one-handed sword, attached to the forearm.
        c=Vector((-.295,-.13,1.05));r=.235;n=18
        v=[tuple(c+Vector((0,-.055,0)))]
        for i in range(n):
            a=i*math.tau/n;v.append(tuple(c+Vector((r*math.cos(a),0,r*math.sin(a)))))
        f=[(0,i+1,(i+1)%n+1) for i in range(n)]
        bind(B.mesh('Round shield',v,f,'wood'),'forearm_L')
        shape('Shield boss',(-.295,-.195,1.05),(.068,.045,.068),'iron','forearm_L')
        bind(B.box('Sword grip',(.27,-.025,.84),(.033,.035,.16),'leather',.006),'forearm_R')
        bind(B.box('Crossguard',(.27,-.025,.74),(.20,.035,.028),'iron',.004),'forearm_R')
        bind(B.mesh('Tapered blade',[(.239,-.035,.72),(.301,-.035,.72),(.27,-.035,.15),(.27,-.06,.70)],[(0,1,2),(0,3,1),(0,2,3),(1,3,2)],'iron'),'forearm_R')
    # Join by material: one weighted mesh per material; preserve the real rig.
    # Joining keeps vertex group names and transforms on the same armature.
    groups={}
    for o in bpy.context.scene.objects:
        if o.type=='MESH':groups.setdefault(o.data.materials[0].name,[]).append(o)
    for group in groups.values():
        B.select_only(group)
        if len(group)>1:bpy.ops.object.join()
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active=rig

def tree(kind):
    h=10.4 if kind=='oak' else 12.0
    tube('Tapered trunk',[(0,0,0),(.09,-.03,h*.24),(-.13,.08,h*.49),(.13,.01,h*.75),(0,0,h*.95)],[.36,.27,.20,.10,.018],'bark',12)
    for i in range(5):
        a=i*math.tau/5+.3
        tube('Exposed root',[(.95*math.cos(a),.95*math.sin(a),.01),(.40*math.cos(a),.40*math.sin(a),.14),(0,0,.52)],[.065,.13,.21],'bark',7)
    centers=[]
    if kind=='oak':
        for i in range(10):
            a=i*2.399; z=h*(.41+.037*i);r=rng.uniform(1.7,2.6)
            end=(math.cos(a)*r,math.sin(a)*r,z+rng.uniform(1.55,2.45))
            tube('Forked oak limb',[(0,0,z),(.6*end[0],.6*end[1],z+.65),end],[.12,.068,.015],'bark',8)
            centers.append((*end,rng.uniform(1.05,1.55)))
        centers.append((0,0,h*.89,1.5))
    else:
        for i in range(6):
            z=3.0+i*1.35;r=2.30-i*.30
            for j in range(5):
                a=j*math.tau/5+i*1.04
                end=(math.cos(a)*r,math.sin(a)*r,z+.42)
                tube('Pine bough',[(0,0,z),end],[.09,.018],'bark',6)
                centers.append((*end,max(.46,r*.48)))
        centers.append((0,0,h*.94,.48))
    # Clusters of actual overlapping irregular leaf planes; varied density,
    # color and orientation, not crossed billboard trees or solid spheres.
    groups={k:([],[]) for k in ('leaf1','leaf2','leaf3')}
    for x,y,z,r in centers:
        for i in range(64 if kind=='oak' else 27):
            a=rng.uniform(0,math.tau);u=rng.uniform(-1,1);rad=r*rng.random()**(1/3)
            p=Vector((x+rad*math.sqrt(1-u*u)*math.cos(a),y+rad*math.sqrt(1-u*u)*math.sin(a),z+rad*u*.75))
            w=rng.uniform(.29,.49) if kind=='oak' else rng.uniform(.25,.42)
            l=w*rng.uniform(1.2,1.8)
            normal=Vector((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(.1,1))).normalized()
            q=Vector((0,0,1)).rotation_difference(normal)
            key=rng.choices(list(groups),weights=[4,5,2])[0];v,f=groups[key];k=len(v)
            v.extend(p+q@Vector(t) for t in ((-w,0,0),(0,-l,0),(w,0,0),(0,l,0),(0,0,w*.16)))
            f.extend((k+a,k+b,k+4) for a,b in ((0,1),(1,2),(2,3),(3,0)))
    corners=((0,.5),(.5,0),(1,.5),(.5,1),(.5,.5))
    for k,(v,f) in groups.items():
        o=B.mesh('Foliage '+k,v,f,k);uv=o.data.uv_layers.active
        for loop in o.data.loops:uv.data[loop.index].uv=corners[loop.vertex_index%5]
    B.optimize()

def export_one(kind,out,review):
    B.reset();palette(kind)
    isperson=kind in ('civil','guard','enemy')
    if isperson:person(kind)
    else:tree(kind)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(review/(kind+'.blend')),compress=True)
    file=out/(kind+'.glb')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',use_selection=True,export_yup=True,export_animations=False)
    data=file.read_bytes();magic,version,length=struct.unpack_from('<4sII',data)
    assert magic==b'glTF' and version==2 and length==len(data)
    n,tag=struct.unpack_from('<I4s',data,12);assert tag==b'JSON'
    doc=json.loads(data[20:20+n])
    tris=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
    assert 0<tris<12000,(kind,tris)
    assert len(data)<1024*1024,(kind,len(data))
    if not isperson:
        assert any(m.get('alphaMode')=='MASK' for m in doc.get('materials',[])),(kind,'missing foliage cutout')
    if isperson:
        assert len(doc.get('skins',[]))>=1,kind
        assert len(doc['skins'][0]['joints'])>=10,kind
        assert any('JOINTS_0' in p['attributes'] for m in doc['meshes'] for p in m['primitives'])
    return dict(file=file.name,kind=kind,bytes=len(data),triangles=tris,sha256=hashlib.sha256(data).hexdigest(),rigged=isperson)

def review_scene(out,review,entries):
    B.reset()
    # Dedicated human closeup with both trees separately visible in a second view.
    for i,e in enumerate(entries):
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(out/e['file']))
        imported=set(bpy.data.objects)-before
        x,y=[(-1.1,0),(0,0),(1.1,0),(-5,5),(5,5)][i]
        for o in imported:
            if o.parent is None:o.location+=Vector((x,y,0))
    B.M['ground']=B.material('Earth',(.23,.27,.17))
    B.box('Ground',(0,0,-.1),(26,26,.2),'ground',0)
    s=bpy.context.scene
    s.world=bpy.data.worlds.new('Sky');s.world.use_nodes=True
    s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.65,.73,.85,1)
    s.world.node_tree.nodes.get('Background').inputs[1].default_value=.55
    light=bpy.data.lights.new('Sun','SUN');light.energy=2.5;light.angle=.12
    o=bpy.data.objects.new('Sun',light);s.collection.objects.link(o)
    o.rotation_euler=Vector((.45,.4,-1)).to_track_quat('-Z','Y').to_euler()
    data=bpy.data.cameras.new('Review camera');data.type='ORTHO'
    cam=bpy.data.objects.new('Review camera',data);s.collection.objects.link(cam);s.camera=cam
    s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=32;s.cycles.use_denoising=False
    for layer in s.view_layers:
        if hasattr(layer.cycles,'use_denoising'):layer.cycles.use_denoising=False
    s.render.resolution_x=1280;s.render.resolution_y=900;s.render.resolution_percentage=100
    s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=90
    for filename,location,target,scale in [('people-review.jpg',(3,-9,3),(0,0,.95),4.3),('trees-review.jpg',(19,-22,17),(0,4,5),22)]:
        cam.location=location;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();data.ortho_scale=scale
        s.render.filepath=str(out/filename);bpy.ops.render.render(write_still=True)
        assert (out/filename).stat().st_size>10000
    bpy.ops.wm.save_as_mainfile(filepath=str(review/'living-review.blend'),compress=True)


def cards(game,out):
    # Render the actual existing Blender buildings, not new models or mock icons.
    root=game/'assets'/'blender';target=out/'cards';target.mkdir(parents=True,exist_ok=True)
    files={'house':'house-a','farm':'farm-a','lumber':'lumber-a','quarry':'quarry-a','barracks':'barracks-a','tower':'tower-a','wall':'wall-a'}
    for key,stem in files.items():
        B.reset();bpy.ops.import_scene.gltf(filepath=str(root/(stem+'.glb')))
        s=bpy.context.scene
        vertices=[o.matrix_world@Vector(v) for o in s.objects if o.type=='MESH' for v in o.bound_box]
        lo=Vector(tuple(min(v[i] for v in vertices) for i in range(3)))
        hi=Vector(tuple(max(v[i] for v in vertices) for i in range(3)))
        center=(lo+hi)*.5
        s.world=bpy.data.worlds.new('Card daylight');s.world.use_nodes=True
        s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.75,.82,.92,1)
        s.world.node_tree.nodes.get('Background').inputs[1].default_value=.9
        sun=bpy.data.lights.new('Sun','SUN');sun.energy=3.;sun.angle=.12
        o=bpy.data.objects.new('Sun',sun);s.collection.objects.link(o)
        o.rotation_euler=Vector((.4,.5,-1)).to_track_quat('-Z','Y').to_euler()
        data=bpy.data.cameras.new('Card');data.type='ORTHO'
        cam=bpy.data.objects.new('Card',data);s.collection.objects.link(cam);s.camera=cam
        scale=max(hi[i]-lo[i] for i in range(3))
        cam.location=center+Vector((1,-1.65,1.25)).normalized()*scale*3
        cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler();data.ortho_scale=scale*1.6
        s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=12;s.cycles.use_denoising=False
        for layer in s.view_layers:
            if hasattr(layer.cycles,'use_denoising'):layer.cycles.use_denoising=False
        s.render.resolution_x=256;s.render.resolution_y=192;s.render.resolution_percentage=100
        s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
        s.render.filepath=str(target/(key+'.png'));bpy.ops.render.render(write_still=True)
        assert 1000<(target/(key+'.png')).stat().st_size<250000
    assert sum(p.stat().st_size for p in target.glob('*.png'))<1024*1024

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--game',type=Path,required=True);p.add_argument('--review',type=Path,required=True)
    a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    out=a.game.resolve()/'assets'/'living';review=a.review.resolve()
    out.mkdir(parents=True,exist_ok=True);review.mkdir(parents=True,exist_ok=True)
    entries=[export_one(k,out,review) for k in SPECS]
    assert sum(e['bytes'] for e in entries)<=LIMIT
    (out/'manifest.json').write_text(json.dumps({'schema':1,'generator':'Blender '+bpy.app.version_string,'models':entries},indent=2)+'\n')
    print('Living kit verified',sum(e['bytes'] for e in entries),'bytes',flush=True)
    review_scene(out,review,entries)
    cards(a.game.resolve(),out)
