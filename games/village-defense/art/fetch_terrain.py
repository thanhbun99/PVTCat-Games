"""Download two CC0 terrain surfaces once, with bounded transfers and provenance.
No API or third-party requests at runtime. Existing verified files are reused.
"""
import argparse, hashlib, io, json, time, urllib.request, zipfile
from pathlib import Path

MAPS={'color':'diff','normal':'nor_gl','roughness':'rough'}
ASSETS={'grass':('leafy_grass','Ground037',2.0,2.1),'road':('grass_path_2','Ground048',1.0,1.4)}
BUDGET=6*1024*1024
def get(url,limit):
    last=None
    for attempt in range(2):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'PVTCat-Game-Asset-Preparation/0.5.3'})
            with urllib.request.urlopen(req,timeout=25) as r:
                data=r.read(limit+1)
            assert 0<len(data)<=limit,'Download size limit'
            return data
        except Exception as e:
            last=e
            if attempt==0:time.sleep(1)
    raise RuntimeError(f'{url}: {last}')

def jpeg(data):
    assert data[:3]==b'\xff\xd8\xff' and data[-2:]==b'\xff\xd9','Invalid JPEG'
    assert len(data)<=2*1024*1024,'Texture too large'
    return data

def fetch_surface(key):
    asset,fallback,metres,altmetres=ASSETS[key]
    try:
        blobs={k:jpeg(get(f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{v}_1k.jpg',2*1024*1024)) for k,v in MAPS.items()}
        return blobs,dict(provider='Poly Haven',asset=asset,source='https://polyhaven.com/a/'+asset,license='CC0-1.0',licenseUrl='https://polyhaven.com/license',metres=metres)
    except Exception as e:
        print('Primary source unavailable; using documented CC0 fallback:',e,flush=True)
        url='https://ambientcg.com/get?file='+fallback+'_1K-JPG.zip'
        data=get(url,30*1024*1024)
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names=z.namelist()
            blobs={}
            for key,tag in {'color':'Color','normal':'NormalGL','roughness':'Roughness'}.items():
                found=[n for n in names if n.lower().endswith(('_'+tag+'.jpg').lower())]
                assert len(found)==1,(tag,found)
                assert z.getinfo(found[0]).file_size<=2*1024*1024
                blobs[key]=jpeg(z.read(found[0]))
        return blobs,dict(provider='ambientCG',asset=fallback,source='https://ambientcg.com/view?id='+fallback,license='CC0-1.0',licenseUrl='https://docs.ambientcg.com/license/',metres=altmetres)

def verified(out):
    try:
        m=json.loads((out/'manifest.json').read_text())
        assert m['schema']==1 and set(m['surfaces'])==set(ASSETS)
        total=0
        for kind,s in m['surfaces'].items():
            assert s['license']=='CC0-1.0' and set(s['maps'])==set(MAPS)
            for k,e in s['maps'].items():
                assert e['file']==kind+'-'+k+'.jpg'
                b=jpeg((out/e['file']).read_bytes())
                assert len(b)==e['bytes'] and hashlib.sha256(b).hexdigest()==e['sha256']
                total+=len(b)
        assert total<=BUDGET
        return True
    except Exception:return False

def main(out):
    out.mkdir(parents=True,exist_ok=True)
    if verified(out):
        print('Reused verified CC0 terrain maps',flush=True);return
    surfaces={};allbytes={}
    for key in ASSETS:
        blobs,info=fetch_surface(key)
        info['maps']={}
        for k,b in blobs.items():
            name=key+'-'+k+'.jpg';allbytes[name]=b
            info['maps'][k]=dict(file=name,bytes=len(b),sha256=hashlib.sha256(b).hexdigest())
        surfaces[key]=info
    total=sum(map(len,allbytes.values()))
    assert total<=BUDGET, total
    for name,b in allbytes.items():(out/name).write_bytes(b)
    (out/'manifest.json').write_text(json.dumps(dict(schema=1,surfaces=surfaces),indent=2)+'\n')
    assert verified(out)
    print('Verified CC0 terrain maps:',total,'bytes',flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True)
    main(p.parse_args().out)
