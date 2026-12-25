"""Builds the street people: MakeHuman bodies in clothes (CC0), reduced in
Blender, one small atlas each, skinned to a 31-joint rig, and walked by loops
cut from CMU motion capture. Takes about ten minutes with three jobs at once.

  python3 src/people/build.py WORK_DIR                     bodies and motion
  python3 src/people/build.py WORK_DIR hero,girl           only these people
  python3 src/people/build.py WORK_DIR export data/people  files for the site

Needs bpy, numpy and Pillow, and a folder named by PEOPLE_SOURCES
(work/sources unless set) with
  HumanGenWeb/  https://github.com/NastyFFM/HumanGenWeb
  mpfb2/        https://github.com/makehumancommunity/mpfb2
  bvh/          the files named in CLIPS, such as data/002/02_01.bvh, from
                https://github.com/una-dinosauria/cmu-mocap"""
import sys,os,json,gzip,math
import numpy as np, bpy, bmesh
from PIL import Image
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import body as mh, motion as mc
OUT=sys.argv[1] if __name__=='__main__' and len(sys.argv)>1 else 'out'
ONLY=sys.argv[2].split(',') if __name__=='__main__' and len(sys.argv)>2 else None
os.makedirs(OUT,exist_ok=True)
SKIN,HAIR,TOP,BOTTOM,SHOE,EYE,PROP=range(7)
# ---- who walks the street ---------------------------------------------------
M=dict(gender=1.,muscle=.55,weight=.45,height=.62,proportions=.72)
F=dict(gender=0.,muscle=.42,weight=.36,height=.62,proportions=.75,cupsize=.42,firmness=.6)
def d(**k):return [('/'.join(n.split('__')),w) for n,w in k.items()]
PEOPLE=[
 # id, macros, skin, brow, hair, clothes, shoes, triangles, atlas, clips
 dict(id='hero',m={**M,'age':.5,'muscle':.66,'weight':.46,'height':.61},skin='young_asian_male',brow='eyebrow001',hair='short02',wear=['male_casualsuit05'],shoes='shoes04',tris=26000,atlas=2048,walk='walk',idle='wait',run='run'),
 dict(id='youth',carry='phone',m={**M,'age':.46,'weight':.4},skin='young_asian_male',brow='eyebrow007',hair='short02',wear=['male_casualsuit06'],shoes='shoes04',walk='walk',idle='phone'),
 dict(id='clerk',m={**M,'age':.62,'weight':.6,'muscle':.5},skin='middleage_asian_male',brow='eyebrow002',hair='short01',wear=['male_casualsuit01'],shoes='shoes01',walk='stroll',idle='bus'),
 dict(id='sales',m={**M,'age':.55,'height':.58},skin='young_asian_male',brow='eyebrow001',hair='short03',wear=['male_elegantsuit01'],shoes='shoes03',walk='walk',idle='talk'),
 dict(id='worker',m={**M,'age':.6,'muscle':.7,'weight':.52,'height':.56},skin='middleage_asian_male',brow='eyebrow005',hair='short01',wear=['male_worksuit01'],shoes='shoes02',walk='stroll',idle='bus'),
 dict(id='uncle',m={**M,'age':.9,'muscle':.38,'weight':.55,'height':.5},skin='old_asian_male',brow='eyebrow003',hair='short01',wear=['male_casualsuit03'],shoes='shoes05',walk='old',idle='wait'),
 dict(id='student',carry='phone',m={**F,'age':.47},skin='young_asian_female',brow='eyebrow010',hair='ponytail01',wear=['female_casualsuit01'],shoes='shoes04',walk='lady',idle='phone'),
 dict(id='girl',m={**F,'age':.5,'height':.66},skin='young_asian_female',brow='eyebrow011',hair='long01',wear=['female_casualsuit02'],shoes='shoes04',walk='lady',idle='grace'),
 dict(id='office',m={**F,'age':.56,'weight':.42},skin='middleage_asian_female',brow='eyebrow010',hair='bob02',wear=['female_elegantsuit01'],shoes='shoes03',walk='lady',idle='listen'),
 dict(id='auntie',carry='bag',m={**F,'age':.84,'weight':.66,'height':.5,'proportions':.6},skin='old_asian_female',brow='eyebrow012',hair='short01',wear=['female_casualsuit01'],shoes='shoes05',walk='old',idle='grace'),
]
for p in PEOPLE:p.setdefault('tris',5200);p.setdefault('atlas',1024)
# ---- texture preparation ----------------------------------------------------
def lin(a):return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def enc(a):a=np.clip(a,0,1);return np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)
def load(kind,name):
    f=mh.H+('textures/eye_brown.png' if kind=='eyes' else f'proxies/{kind}/{name}.webp' if kind!='skin' else f'skins/{name}.jpg')
    im=Image.open(f).convert('RGBA');return im
def shaded(kind,name,im,flat=False):
    """Bake the garment's normal map in as soft cavity shading."""
    f=mh.H+f'proxies/{kind}/{name}_normal.webp'
    if not os.path.exists(f):return im
    n=np.asarray(Image.open(f).convert('RGB').resize(im.size),np.float32)/127.5-1
    a=np.asarray(im,np.float32)/255
    if flat:a=a.copy();a[...,:3]=.62
    k=np.clip(.62+.38*n[...,2]**2+.16*n[...,1],.45,1.18)[...,None]
    a[...,:3]=np.clip(a[...,:3]*k,0,1);return Image.fromarray((a*255+.5).astype(np.uint8))
# The MakeHuman logo and orange trim on the shirts are painted out.
def plain(im):
    a=np.asarray(im,np.float32)/255;r,g,b=a[...,0],a[...,1],a[...,2]
    lum=a[...,:3]@[.3,.59,.11];a[...,:3]=lum[...,None];return a,r,g,b
def eyes(a):
    """Smaller iris, lighter white and brown, and a painted catchlight."""
    out=a.copy();out[...,3]=1;h,w=a.shape[:2];yy,xx=np.mgrid[0:h,0:w]
    for cx,cy in((725,302),(297,727)):
        dx,dy=xx-cx,yy-cy;r=np.hypot(dx,dy)+1e-6;m=r<250;R=120.
        # Inside r<96 show the iris scaled by .8; stretch the ring outside it.
        q=np.where(r<R*.8,r/.8,R+(r-R*.8)*(250-R)/(250-R*.8));sx=np.clip(cx+dx/r*q,0,w-1).astype(int);sy=np.clip(cy+dy/r*q,0,h-1).astype(int)
        c=lin(a[sy,sx,:3]);white=(r>R*.8)[...,None];c=np.where(white,np.clip(c*1.45,0,.82),c*1.7+.012)
        c+=(np.hypot(xx-cx-30,yy-cy+34)<15)[...,None]*.9;out[m,:3]=enc(c)[m]
    return out
def components(quads,n):
    p=np.arange(n)
    def find(i):
        while p[i]!=i:p[i]=p[p[i]];i=p[i]
        return i
    for q in quads:
        r=find(q[0])
        for k in q[1:]:p[find(k)]=r
    return np.array([find(i) for i in range(n)])
def islands(uv,quads,merge=True):
    c=components(quads,len(uv));boxes={}
    for i in np.unique(quads):
        u,v=uv[i];b=boxes.setdefault(c[i],[u,v,u,v]);b[0]=min(b[0],u);b[1]=min(b[1],v);b[2]=max(b[2],u);b[3]=max(b[3],v)
    keys={k:k for k in boxes};b={k:list(v) for k,v in boxes.items()}
    pad=.004;merged=merge
    while merged:
        merged=False;ks=list(b)
        for i in range(len(ks)):
            for j in range(i+1,len(ks)):
                A,B=b.get(ks[i]),b.get(ks[j])
                if A is None or B is None:continue
                if A[0]<B[2]+pad and B[0]<A[2]+pad and A[1]<B[3]+pad and B[1]<A[3]+pad:
                    b[ks[i]]=[min(A[0],B[0]),min(A[1],B[1]),max(A[2],B[2]),max(A[3],B[3])];del b[ks[j]]
                    for k in keys:
                        if keys[k]==ks[j]:keys[k]=ks[i]
                    merged=True
    return {i:keys[c[i]] for i in np.unique(quads)},b
def shelf(rects,W,H):
    """Pack (w,h) rects into W×H on a skyline, tallest first."""
    order=sorted(range(len(rects)),key=lambda i:(-rects[i][1],-rects[i][0]));out=[None]*len(rects);sky=np.zeros(W,int)
    for i in order:
        w,h=rects[i]
        if w>W:return None
        t=np.lib.stride_tricks.sliding_window_view(sky,w)[::1].max(1) if w<400 else np.array([sky[x:x+w].max() for x in range(0,W-w+1)])
        x=int(t.argmin());y=int(t[x])
        if y+h>H:return None
        out[i]=(x,y);sky[x:x+w]=y+h
    return out
# ---- geometry ---------------------------------------------------------------
def mesh(name,pos,vmap,uv,quads,w,slot,names):
    me=bpy.data.meshes.new(name);me.from_pydata(pos[vmap].tolist(),[],[tuple(dict.fromkeys(q)) for q in quads.tolist()])
    u=me.uv_layers.new(name='uv');li=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',li);u.data.foreach_set('uv',uv[li].ravel())
    s=me.attributes.new('slot','FLOAT','FACE');me.polygons.foreach_get
    s.data.foreach_set('value',np.array([slot[q].min() if slot[q[0]]!=slot[q[1]] or slot[q[0]]!=slot[q[2]] else slot[q[0]] for q in quads],float))
    ob=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(ob)
    for n in names:ob.vertex_groups.new(name=n)
    bm=bmesh.new();bm.from_mesh(me);dl=bm.verts.layers.deform.verify();bm.verts.ensure_lookup_table()
    for i,v in enumerate(bm.verts):
        for j in np.nonzero(w[vmap[i]]>.004)[0]:v[dl][int(j)]=float(w[vmap[i]][j])
    loose=[v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm,geom=loose,context='VERTS')
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-6);bm.to_mesh(me);bm.free()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));return ob
def tris(ob):return sum(len(p.vertices)-2 for p in ob.data.polygons)
def reduce(ob,target):
    n=tris(ob)
    m=ob.modifiers.new('tri','TRIANGULATE');bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=m.name)
    if n>target:
        m=ob.modifiers.new('dec','DECIMATE');m.ratio=target/n;bpy.ops.object.modifier_apply(modifier=m.name)
def gather(obs,names):
    """Unique (position, normal, uv, slot) vertices with four weights."""
    P,N,U,S,W,I=[],[],[],[],[],[];seen={}
    for ob in obs:
        me=ob.data;nv=len(me.vertices);co=np.empty(nv*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
        no=np.empty(nv*3);me.vertices.foreach_get('normal',no);no=no.reshape(-1,3)
        ww=np.zeros((nv,len(names)))
        for v in me.vertices:
            for g in v.groups:ww[v.index,g.group]=g.weight
        uv=me.uv_layers[0].data;sl=me.attributes['slot'].data;seen={}
        for p in me.polygons:
            for li in p.loop_indices:
                vi=me.loops[li].vertex_index;q=uv[li].uv;k=(vi,round(q[0]*8192),round(q[1]*8192),int(sl[p.index].value))
                if k not in seen:
                    seen[k]=len(P);P.append(co[vi]);N.append(no[vi]);U.append((q[0],q[1]));S.append(k[3]);W.append(ww[vi])
                I.append(seen[k])
    return [np.array(a) for a in (P,N,U,S,W,I)]
def occlusion(P,N,I,rays=72,reach=.42):
    t=BVHTree.FromPolygons([Vector(p) for p in P],I.reshape(-1,3).tolist());rng=np.random.default_rng(3);out=np.ones(len(P));cache={}
    dirs=rng.normal(size=(rays,3));dirs/=np.linalg.norm(dirs,axis=1,keepdims=True)
    for i,(p,n) in enumerate(zip(P,N)):
        k=tuple((p*2000).round().astype(int))
        if k in cache:out[i]=cache[k];continue
        s=t0=0.
        for q in dirs:
            c=q@n
            if c<.05:continue
            t0+=c;h=t.ray_cast(Vector(p+n*.004),Vector(q),reach)
            if h[0] is not None:s+=c*(1-h[3]/reach)**.6
        out[i]=cache[k]=1-s/t0
    return out
def relax(v):
    """Curl and close the fingers of the MakeHuman rest pose before fitting."""
    g=mh.rig(v,'game_engine');n=g['names'];h=g['head'];W=g['w']/np.maximum(g['w'].sum(1,keepdims=True),1e-6);out=v.copy()
    for s_ in 'lr':
        w=h[n.index('hand_'+s_)];a=h[n.index('index_01_'+s_)];b=h[n.index('pinky_01_'+s_)]
        palm=np.cross(a-w,b-w);palm/=np.linalg.norm(palm)
        if s_=='r':palm=-palm
        X=np.zeros_like(v);T=np.zeros(len(v))
        mid=h[n.index('middle_01_'+s_)]-w;mid/=np.linalg.norm(mid)
        for f,c0,c in (('index',.22,(.30,.42,.3)),('middle',.0,(.42,.5,.35)),('ring',.0,(.5,.55,.4)),('pinky',.0,(.55,.6,.4)),('thumb',.0,(.12,.2,.2))):
            R=np.eye(3);p=None
            for k in range(3):
                j=n.index(f'{f}_0{k+1}_{s_}');d_=(h[n.index(f'{f}_0{min(3,k+2)}_{s_}')]-h[n.index(f'{f}_0{min(2,k+1)}_{s_}')]);d_/=np.linalg.norm(d_)
                ax=np.cross(d_,-palm);ax/=np.linalg.norm(ax);t=c[k];K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]])
                C=np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
                if k==0 and f!='thumb':
                    # Close the gap between spread fingers.
                    q=mc.align(d_,d_*.45+mid*.55);C=C@q
                pos=h[j] if p is None else p+R@(h[j]-pj)
                R=R@C;pj=h[j];p=pos
                X+=W[:,j,None]*((v-h[j])@R.T+pos);T+=W[:,j]
        m=T>0;out[m]=v[m]*(1-T[m,None])+X[m]
    return out
def carry(sp,rg,names,A):
    """A phone in the right palm or a carrier bag below the left hand."""
    what=sp.get('carry')
    if not what:return None
    h=lambda n:rg['head'][names.index(n)]
    S='Right' if what=='phone' else 'Left';w=h(S+'Hand');d_=h(S+'HandFinger1')-w;d_/=np.linalg.norm(d_)
    out=np.array([0,0,1.])-d_*d_[2];out/=np.linalg.norm(out);side=np.cross(d_,out)
    palm=np.array([-1. if S=='Left' else 1.,0,0]);palm=palm-d_*(palm@d_);palm/=np.linalg.norm(palm)
    V=[];Fc=[];Uv=[]
    def swatch(k):return ((k*16+8)/A,(6)/A)
    if what=='phone':
        c=w+d_*.095+palm*.034;e=np.cross(palm,d_)
        for x in(-1,1):
            for y in(-1,1):
                for z in(-1,1):V.append(c+e*x*.036+d_*y*.076+palm*z*.0045)
        Fc=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)];Uv=[swatch(0)]*5+[swatch(1)]
        # A second, slightly raised quad is the lit screen.
        k=len(V)
        for x,y in((-1,-1),(1,-1),(1,1),(-1,1)):V.append(c+e*x*.033+d_*y*.071+palm*.0052)
        Fc.append((k,k+1,k+2,k+3));Uv.append(swatch(1));Uv[5]=swatch(0)
    else:
        fore=w-h(S+'ForeArm');fore/=np.linalg.norm(fore);e=np.cross(fore,np.array([0,0,1.]));e/=np.linalg.norm(e);f=np.cross(e,fore)
        rng=np.random.default_rng(5);rows=[(.07,.012,.02),(.13,.05,.035),(.2,.115,.05),(.3,.13,.07),(.4,.125,.065),(.43,.09,.045)]
        for y,a_,b_ in rows:
            for k in range(10):
                t=k*math.pi/5;j=1+rng.uniform(-.09,.09);V.append(w+fore*y+f*math.cos(t)*a_*j+e*math.sin(t)*b_*j)
        for r in range(len(rows)-1):
            for k in range(10):Fc.append((r*10+k,r*10+(k+1)%10,r*10+10+(k+1)%10,r*10+10+k))
        Fc.append(tuple(range(50,60)));Uv=[swatch(2)]*len(Fc)
    me=bpy.data.meshes.new(what);me.from_pydata([v.tolist() for v in V],[],Fc);u=me.uv_layers.new(name='uv')
    for p in me.polygons:
        for l in p.loop_indices:u.data[l].uv=Uv[p.index]
    s_=me.attributes.new('slot','FLOAT','FACE');s_.data.foreach_set('value',[float(PROP)]*len(Fc))
    o=bpy.data.objects.new(what,me);bpy.context.scene.collection.objects.link(o)
    import bmesh as bm_
    b=bm_.new();b.from_mesh(me);bm_.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(me);b.free()
    for n in names:o.vertex_groups.new(name=n)
    o.vertex_groups[S+'Hand'].add(list(range(len(V))),1.,'REPLACE');reduce(o,10**9)
    if what=='bag':me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def build(sp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    v=relax(mh.body(sp['m'],details=sp.get('d',[])));rg=mh.rig(v);names=rg['names'];W=rg['w']/np.maximum(rg['w'].sum(1,keepdims=True),1e-6)
    parts=[];hidden=np.zeros(len(v),bool)
    for kind,name in [('clothes',c) for c in sp['wear']]+[('clothes',sp['shoes']),('hair',sp['hair']),('eyebrows',sp['brow']),('eyelashes','eyelashes02'),('eyes','eyes')]:
        p=mh.proxy(kind,name,v);h=p['hide']
        for i in range(0,len(h),2):hidden[h[i]:h[i+1]+1]=True
        pw=(W[p['fi']]*p['fw'][:,:,None]).sum(1);pw=np.maximum(pw,0);pw/=pw.sum(1,keepdims=True)
        parts.append((kind,name,p['pos'],p['map'],p['uv'],p['quads'],pw))
    q=mh.QUADS[~hidden[mh.RVMAP[mh.QUADS]].all(1)]
    parts.append(('skin',sp['skin'],v,mh.RVMAP,mh.RVUV,q,W))
    # Skin just under cloth is removed; skin near a hem is tucked in 9 mm so it
    # cannot show through once the meshes are reduced. Skin under hair is
    # coloured as hair.
    V3=[];Q3=[];HV=[];HQ=[]
    for kind,name,pos,vmap,uv,quads,pw in parts:
        if kind=='clothes':Q3+=(vmap[quads]+sum(map(len,V3))).tolist();V3.append(pos)
        if kind=='hair':HQ+=(vmap[quads]).tolist();HV.append(pos)
    cloth=BVHTree.FromPolygons([Vector(p) for p in np.concatenate(V3)],[tuple(dict.fromkeys(x)) for x in Q3])
    wig=BVHTree.FromPolygons([Vector(p) for p in np.concatenate(HV)],[tuple(dict.fromkeys(x)) for x in HQ])
    for pi,(kind,name,pos,vmap,uv,quads,pw) in enumerate(parts):
        if not name.startswith('shoes'):continue
        cut_=[(p_[3][p_[5]],p_[2]) for p_ in parts if p_[0]=='clothes' and not p_[1].startswith('shoes')]
        leg_=BVHTree.FromPolygons([Vector(p) for p in np.concatenate([c[1] for c in cut_])],[tuple(dict.fromkeys(x)) for x in sum([(c[0]+sum(len(e[1]) for e in cut_[:k])).tolist() for k,c in enumerate(cut_)],[])])
        pos=pos.copy()
        for sd in(-1,1):
            ii=np.nonzero(pos[:,0]*sd>0)[0];ank=rg['head'][names.index('LeftFoot' if rg['head'][names.index('LeftFoot')][0]*sd>0 else 'RightFoot')]
            for i in ii:
                r_=np.array([pos[i][0]-ank[0],0,pos[i][2]-ank[2]]);L_=np.linalg.norm(r_)
                if pos[i][1]<ank[1]-.03 or L_<.01:continue
                hit=leg_.ray_cast(Vector(ank*[1,0,1]+[0,pos[i][1],0]),Vector(r_/L_),.3)
                if hit[0] is not None and L_>hit[3]-.012:pos[i]-=r_/L_*min(L_*.5,L_-hit[3]+.012)
        parts[pi]=(kind,name,pos,vmap,uv,quads,pw)
    kind,name,pos,vmap,uv,quads,pw=parts[-1];bq=vmap[quads]
    n_=np.zeros_like(v);fn=np.cross(v[bq[:,1]]-v[bq[:,0]],v[bq[:,3]]-v[bq[:,0]])
    for k in range(4):np.add.at(n_,bq[:,k],fn)
    n_/=np.maximum(np.linalg.norm(n_,axis=1,keepdims=True),1e-12)
    used=np.unique(bq);cov=np.zeros(len(v),bool);scalp=np.zeros(len(v),bool);neck=rg['head'][names.index('Neck1')]
    for i in used:
        o=Vector(v[i]-n_[i]*.004);dr=Vector(n_[i])
        if v[i][1]<neck[1]+.05 and cloth.ray_cast(o,dr,.05)[0] is not None:cov[i]=True
        if v[i][1]>neck[1]+.03 and wig.ray_cast(o,dr,.06)[0] is not None and not(v[i][2]>neck[2]+.075 and v[i][1]<neck[1]+.17):scalp[i]=True
    deep=cov.copy()
    for _ in range(2):
        edge=np.zeros(len(v),bool);m=~deep[bq].all(1);edge[bq[m]]=True;deep&=~edge
    v=v.copy();v[cov]-=n_[cov]*.009
    quads=quads[~deep[bq].all(1)];parts[-1]=(kind,name,v,vmap,uv,quads,pw);skull=scalp
    # Slots and colour preparation; garments split into top and bottom by piece.
    tiles=[];obs=[]
    waist=rg['head'][names.index('Hips')][1]
    for kind,name,pos,vmap,uv,quads,pw in parts:
        im=load(kind,name);slot=np.zeros(len(vmap),int)
        if kind=='clothes' and name.startswith('shoes'):slot[:]=SHOE
        elif kind=='clothes':
            # Pieces joined by position, not UV, so seams do not split a garment.
            key={};ids=np.array([key.setdefault(tuple((pos[i]*4000).round().astype(int)),len(key)) for i in vmap])
            c=components(ids[quads],len(key))[ids]
            for k in np.unique(c):
                y=pos[vmap[c==k]][:,1];slot[c==k]=TOP if y.max()>waist+.12 or y.min()>waist+.02 else BOTTOM
                # Shirt and trousers modelled in one piece part at the belt.
                if y.max()>waist+.12 and y.min()<waist-.35 and 'worksuit' not in name:slot[(c==k)&(pos[vmap][:,1]<waist+.03)]=BOTTOM
        else:slot[:]={'hair':HAIR,'eyebrows':HAIR,'eyelashes':HAIR,'eyes':EYE,'skin':SKIN}[kind]
        if kind=='skin':slot[skull[vmap]]=HAIR
        cloth_=shaded(kind,name,im,True) if kind=='clothes' else im
        if kind=='clothes':im=shaded(kind,name,im)
        a=np.asarray(im,np.float32)/255
        if kind=='skin':
            # Bring each skin to a natural warm albedo: match the cheek and
            # forehead average, keep the painted detail.
            l=lin(a[...,:3]);A3=np.array({'young_asian_male':(.45,.27,.18),'young_asian_female':(.54,.34,.24),'middleage_asian_male':(.40,.235,.15),'middleage_asian_female':(.50,.305,.21),'old_asian_male':(.37,.22,.145),'old_asian_female':(.44,.27,.185)}[name],np.float32)
            h_,w_=a.shape[:2];nk=rg['head'][names.index('Neck1')]
            fc=[i for i in np.unique(quads) if nk[1]+.03<pos[vmap[i]][1]<nk[1]+.17 and pos[vmap[i]][2]>nk[2]+.07 and not skull[vmap[i]]]
            me_=l[np.clip(((1-uv[fc][:,1])*h_).astype(int),0,h_-1),np.clip((uv[fc][:,0]*w_).astype(int),0,w_-1)];me_=me_[me_.sum(1)>.2].mean(0);g=l@np.array([.3,.59,.11],np.float32);sat=.70
            l=(g[...,None]*(1-sat)+l*sat);me_=me_@np.array([.3,.59,.11])*(1-sat)+me_*sat
            k_=np.array([.3,.59,.11]);a=a.copy();a[...,:3]=enc(l*(A3@k_)/(me_@k_))
        if kind in('eyebrows','eyelashes'):a=a.copy();a[...,:3]=.5 if kind=='eyebrows' else .2
        if kind=='hair':
            l=lin(a[...,:3])@[.3,.59,.11];m=a[...,3]>.5;g=l/max(1e-4,l[m].mean())
            a=a.copy();a[...,:3]=enc(np.clip(.5*g**.8,0,1))[...,None]
        if kind in('eyes','skin'):
            h_,w_=a.shape[:2];ow,bx=islands(uv,quads,False);bad=set()
            for k in bx:
                e=[i for i in ow if ow[i]==k];c=a[np.clip(((1-uv[e][:,1])*h_).astype(int),0,h_-1),np.clip((uv[e][:,0]*w_).astype(int),0,w_-1)].mean(0)
                if kind=='eyes' and c[3]<.6 or kind=='skin' and c[0]>c[1]*1.55 and np.ptp(pos[vmap[e]],axis=0).max()<.12 and pos[vmap[e]][:,1].min()>rg['head'][names.index('Neck1')][1]:bad.add(k)
            print(kind,len(bx),'islands, dropped',len(bad))
            quads=quads[[ow[q[0]] not in bad for q in quads]]
            if kind=='eyes':a=eyes(a)
        obs.append((kind,name,mesh(name,pos,vmap,uv,quads,pw,slot,names)))
        fl=np.asarray(cloth_,np.float32)/255 if kind=='clothes' else a
        owner,boxes=islands(uv,quads,kind!='skin')
        head=v[mh.QUADS].mean(1)
        for k,b in boxes.items():
            vs=[i for i in owner if owner[i]==k]
            s3=np.ptp(pos[vmap[vs]],axis=0);area=np.linalg.norm(s3)/max(1e-3,math.hypot(b[2]-b[0],b[3]-b[1]))
            top=pos[vmap[vs]][:,1].mean()>rg['head'][names.index('Neck1')][1]-.03
            dens={'eyes':2.6,'eyebrows':1.6,'eyelashes':1.,'hair':.8,'clothes':1.}.get(kind,2.8 if top else .8)*area
            if kind=='clothes' and name.startswith('shoes'):dens*=.8
            tiles.append(dict(part=len(obs)-1,owner=k,box=b,dens=dens,img=a,kind=kind,flat=fl))
        obs[-1]=(*obs[-1],owner,uv)
    # Atlas: shrink every crop by one common factor until the shelves fit.
    A=sp['atlas'];lo,hi=10,4000
    for _ in range(30):
        s=(lo+hi)/2;r=[(int((t['box'][2]-t['box'][0])*t['dens']*s)+6,int((t['box'][3]-t['box'][1])*t['dens']*s)+6) for t in tiles]
        if shelf(r,A,A-16):lo=s;best=(r,shelf(r,A,A-16))
        else:hi=s
    sheet=np.zeros((A,A,4),np.float32);sheet[...,:3]=.5;flat=sheet.copy()
    for t,(w,h),(x,y) in zip(tiles,*best):
        im=t['img'];H,Wd=im.shape[:2];b=t['box'];cw,ch=w-6,h-6
        # Include a gutter of three pixels sampled from the source image.
        px=(b[2]-b[0])/max(1,cw);py=(b[3]-b[1])/max(1,ch)
        for dst,im in ((sheet,t['img']),(flat,t['flat'])):
         src=Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8))
         crop=((b[0]-3*px)*Wd,(1-b[3]-3*py)*H,(b[2]+3*px)*Wd,(1-b[1]+3*py)*H)
         c=src.transform((w*2,h*2),Image.EXTENT,crop,Image.BICUBIC) if (crop[2]-crop[0])<w*3 else src.crop(tuple(int(round(z)) for z in crop)).resize((w*2,h*2),Image.LANCZOS)
         dst[y:y+h,x:x+w]=np.asarray(c.resize((w,h),Image.BOX),np.float32)/255
        t['at']=((x+3)/A,(y+3)/A,cw/A,ch/A)
    # Swatches for things people carry: phone body, lit screen, red carrier bag.
    for k,c in enumerate([(.03,.03,.035),(.55,.75,1.),(.72,.05,.06),(.9,.9,.88)]):sheet[A-14:A,k*16:k*16+16,:3]=c;sheet[A-14:A,k*16:k*16+16,3]=1
    # Move the UVs onto the atlas (v up).
    for pi,(kind,name,ob,owner,uv) in enumerate(obs):
        mine={t['owner']:t for t in tiles if t['part']==pi};uvl=ob.data.uv_layers[0].data
        look={(round(float(uv[i][0])*2e4)+p,round(float(uv[i][1])*2e4)+q):o for p in(-1,1,0) for q in(-1,1,0) for i,o in owner.items()}
        for l in uvl:
            u,w=l.uv;bt=mine[look[(round(u*2e4),round(w*2e4))]]
            b=bt['box'];x,y,cw,ch=bt['at'];fu=(u-b[0])/max(1e-9,b[2]-b[0]);fv=(w-b[1])/max(1e-9,b[3]-b[1])
            l.uv=(x+fu*cw,1-(y+(1-fv)*ch))
    # Reduce: faces, hands and hair keep more triangles than cloth.
    total={k:tris(o) for k,o in enumerate(o for _,_,o,_,_ in obs)}
    weight={'skin':.8,'clothes':.8,'hair':1.2,'eyes':.12,'eyebrows':.6,'eyelashes':.35}
    lods=[]
    for li,budget in enumerate([sp['tris'],1600] if sp['id']!='hero' else [sp['tris']]):
        want={k:total[k]*weight[obs[k][0]]*(1 if li==0 or obs[k][0] in('skin','clothes','hair') else 0) for k in total}
        f=budget/sum(want.values())
        copies=[]
        for k,(kind,name,ob,_,_) in enumerate(obs):
            if not want[k]:continue
            o=ob.copy();o.data=ob.data.copy();bpy.context.scene.collection.objects.link(o)
            reduce(o,max(30,want[k]*f));copies.append(o)
        if li==0 or sp.get('carry')=='bag':
            c_=carry(sp,rg,names,A)
            if c_:copies.append(c_)
        g=gather(copies,names);ao=occlusion(g[0],g[1],g[5]) if li==0 else None
        if li==0:ao=np.where(g[3]==EYE,np.maximum(ao,.95),ao);first=(g[0],ao)
        else:
            from mathutils.kdtree import KDTree
            kd=KDTree(len(first[0]));[kd.insert(Vector(p),i) for i,p in enumerate(first[0])];kd.balance()
            ao=np.array([np.mean([first[1][i] for _,i,_ in kd.find_n(Vector(p),3)]) for p in g[0]])
        lods.append((*g,ao))
    ground=min(p[2][:,1].min() for p in parts if p[1].startswith('shoes'))
    return dict(sp=sp,rig=rg,lods=lods,sheet=sheet,flat=flat,ground=ground)
# Colour of garments: greyscale with mean 0.5 where a tint is applied. Done on
# the finished atlas using the triangles of each slot as a mask.
def raster(U,I,S,A,slot,grow=5):
    from PIL import ImageDraw
    m=Image.new('L',(A,A));dr=ImageDraw.Draw(m)
    for t in I.reshape(-1,3):
        if S[t[0]]==slot:
            p=[(U[i][0]*A,(1-U[i][1])*A) for i in t];dr.polygon(p,fill=255,outline=255)
    from PIL import ImageFilter
    return np.asarray(m.filter(ImageFilter.MaxFilter(grow)))>0
def grey(ch):
    P,N,U,S,W,I,ao=ch['lods'][0];A=ch['sp']['atlas'];s=ch['sheet']
    for slot in (TOP,BOTTOM,SHOE):
        m=raster(U,I,S,A,slot)
        if not m.any():continue
        c=s[...,:3];l=lin(c)@np.array([.25,.6,.15],np.float32)
        if slot==TOP and ch['sp']['wear'][0] in('male_casualsuit04','male_casualsuit06','female_casualsuit01','female_casualsuit02'):l=lin(ch['flat'][...,:3])@np.array([.25,.6,.15],np.float32)
        g=np.clip(l/l[m].mean()*.5,0,1)
        s[m,:3]=enc(g)[m][:,None]
    # Bleed every opaque island outwards so that mipmaps stay clean.
    m=np.zeros((A,A),bool)
    for slot in range(7):
        if slot==HAIR:continue
        m|=raster(U,I,S,A,slot,3)
    hairy=raster(U,I,S,A,HAIR,1);src=s[...,:3];ok=m.copy();free=~hairy&~m
    for _ in range(14):
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):
            ok[-16:]=False
            r=np.roll(ok,(dy,dx),(0,1));t=r&free&~ok
            src[t]=np.roll(src,(dy,dx),(0,1))[t];ok|=t
    s[:-16,:,3]=np.where(m|(ok&free),1,s[...,3])[:-16]
# ---- motion -----------------------------------------------------------------
CLIPS=[ # id, file, first frame, loop length (120 fps), frames kept, blend, travelling
 ('walk','02_01',104,134,32,.15,True),
 ('stroll','35_01',124,136,32,.15,True),
 ('lady','136_22',188,150,32,.15,True),
 ('old','37_01',240,152,32,.15,True),
 ('run','104_37',21,88,24,.22,True),
 ('wait','82_08',300,470,64,.15,False),
 ('bus','77_02',160,480,64,.15,False),
 ('grace','137_23',4000,480,64,.15,False),
 ('listen','18_08',288,600,72,.15,False),
 ('talk','18_08',1360,480,72,.15,False),
 ('phone','82_08',300,470,48,.15,False),
]
def aim(a,b):return mc.align(np.array(a,float),np.array(b,float))
def holding(rg,G):
    """Reading a phone: right hand raised in front, head bent to it."""
    n=rg['names'];h=rg['head'];i=n.index;chest=G[:,i('Spine1')]
    def set_(bone,child,want,kids):
        rest=h[i(child)]-h[i(bone)]
        for f in range(len(G)):
            R=chest[f]@aim(rest,want)
            for k in kids:G[f,i(k)]=R
    set_('RightArm','RightForeArm',(-.16,-.95,.24),['RightArm'])
    hand=[k for k in n if k.startswith(('RightHand','RThumb','RightFinger'))]
    set_('RightForeArm','RightHand',(.42,.5,.78),['RightForeArm']+hand)
    # Turn the forearm so the palm faces the eyes.
    ax=np.array([.42,.5,.78]);ax/=np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);t=1.15
    T=np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
    for f in range(len(G)):
        for k in ['RightForeArm']+hand:G[f,i(k)]=chest[f]@T@chest[f].T@G[f,i(k)]
        for k,a in (('Neck',.12),('Neck1',.28),('Head',.5)):G[f,i(k)]=G[f,i(k)]@mc.rot('X',np.array(a))
    return G
def motions(ref):
    rg=ref;out=[]
    leg=np.linalg.norm(rg['head'][rg['names'].index('LeftLeg')]-rg['head'][rg['names'].index('LeftUpLeg')])+np.linalg.norm(rg['head'][rg['names'].index('LeftFoot')]-rg['head'][rg['names'].index('LeftLeg')])
    for id,f,s,L,n,bl,tr in CLIPS:
        b=mc.bvh(mh.SOURCES+'bvh/'+f+'.bvh');i=b['names'].index
        bl_=np.linalg.norm(b['off'][i('LeftLeg')])+np.linalg.norm(b['off'][i('LeftFoot')])
        R,hip,dist=mc.cut(b,s,L,n,bl,tr)
        G=mc.retarget(b,R,rg);k=leg/bl_;e=0
        if id=='phone':G=holding(rg,G)
        if id=='talk':
            c_=rg['names'].index('Spine1')
            for k_ in [i_ for i_,n_ in enumerate(rg['names']) if any(t in n_ for t in('Shoulder','Arm','Hand','Thumb','Finger'))]:
                rel=mc.quat(np.einsum('fba,fbc->fac',G[:,c_],G[:,k_]));rel*=np.sign((rel*rel[:1]).sum(1,keepdims=True));m_=rel.mean(0);m_/=np.linalg.norm(m_)
                q_=rel*.55+m_*.45;q_/=np.linalg.norm(q_,axis=1,keepdims=True);G[:,k_]=np.einsum('fab,fbc->fac',G[:,c_],mc.mat(q_))
        if id=='bus':
            for q,a in(('Neck1',-.15),('Head',-.3)):G[:,rg['names'].index(q)]=G[:,rg['names'].index(q)]@mc.rot('X',np.array(a))
        # Hip height as a fraction of leg length; each body applies its own.
        out.append(dict(id=id,n=n,seconds=L/120,stride=dist*k/leg,G=G,hip=hip/bl_,err=e))
        print('clip',id,f,'err %.1f start %d len %d stride %.2f m speed %.2f'%(e,s,L,dist*k,dist*k/(L/120)))
    return out,leg
def leglen(rg):
    h=lambda n:rg['head'][rg['names'].index(n)]
    return np.linalg.norm(h('LeftLeg')-h('LeftUpLeg'))+np.linalg.norm(h('LeftFoot')-h('LeftLeg'))
def skinned(rg,G,hip,P,W4,J4):
    J=mc.pose(rg,G,hip);out=np.zeros((len(G),)+P.shape)
    for k in range(4):
        j=J4[:,k];d_=P-rg['head'][j]
        out+=W4[:,k][None,:,None]*(np.einsum('fvab,vb->fva',G[:,j],d_)+J[:,j])
    return out
def top4(W):
    j=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,j,1);return j,w/w.sum(1,keepdims=True)
def export(dst):
    """Quantised vertices, joints and motion in one gzip file, atlases as WebP."""
    import pickle
    os.makedirs(dst,exist_ok=True);clips=pickle.load(open(OUT+'/clips.pkl','rb'));blob=bytearray();head=dict(clips=[],people=[])
    def put(a):
        while len(blob)%4:blob.append(0)
        o=len(blob);blob.extend(a.tobytes());return o
    for c in clips:
        q=mc.quat(c['G'])
        for f in range(1,len(q)):q[f]*=np.where((q[f]*q[f-1]).sum(-1,keepdims=True)<0,-1,1)
        head['clips'].append(dict(id=c['id'],frames=c['n'],seconds=round(c['seconds'],4),stride=round(float(c['stride']),4),
            quats=put(np.round(q*32767).astype('<i2')),hip=put(c['hip'].astype('<f4'))))
    for sp in PEOPLE:
        ch=pickle.load(open(OUT+f"/{sp['id']}.pkl",'rb'));rg=ch['rig'];leg=leglen(rg);P,N,U,S,W,I,ao=ch['lods'][0]
        j,w=top4(W);foot=np.isin(j[:,0],[rg['names'].index(n) for n in rg['names'] if 'Foot' in n or 'Toe' in n]);lift={}
        use=[sp['walk'],sp['idle']]+(['run'] if 'run' in sp else ['talk','listen'])
        for c in clips:
            if c['id'] not in use:continue
            y=skinned(rg,c['G'],c['hip']*leg,P[foot],w[foot],j[foot])[:,:,1].min(1)
            if c['id']=='run':l=np.full(c['n'],-np.percentile(y,8))
            elif c['stride']:
                k=np.stack([np.roll(-y,s_) for s_ in(-1,0,1)]).mean(0);l=np.maximum(k,-y-.004)
            else:l=np.full(c['n'],-np.median(y))
            lift[c['id']]=[round(float(x),4) for x in l]
        lo,hi=P.min(0),P.max(0)
        for L in ch['lods'][1:]:lo=np.minimum(lo,L[0].min(0));hi=np.maximum(hi,L[0].max(0))
        lods=[]
        for P,N,U,S,W,I,ao in ch['lods']:
            j,w=top4(W);v=np.zeros(len(P),dtype=[('p','<u2',3),('ao','u1'),('slot','u1'),('n','i1',3),('x','i1'),('uv','<u2',2),('j','u1',4),('w','u1',4)])
            v['p']=np.round((P-lo)/(hi-lo)*65535);v['ao']=np.round(np.clip(ao,0,1)*255);v['slot']=S;v['n']=np.round(np.clip(N,-1,1)*127)
            v['uv']=np.round(np.clip(U,0,1)*65535);v['j']=j;q=np.round(w*255).astype(int);q[:,0]+=255-q.sum(1);v['w']=q
            lods.append(dict(verts=put(v),count=len(P),index=put(I.astype('<u2')),tris=len(I)//3))
        head['people'].append(dict(id=sp['id'],walk=sp['walk'],idle=sp['idle'],run=sp.get('run'),atlas=sp['id']+'.webp',leg=round(float(leg),4),lift=lift,
            lo=lo.round(5).tolist(),hi=hi.round(5).tolist(),joints=rg['head'].round(5).tolist(),lods=lods))
        im=Image.open(OUT+f"/{sp['id']}.png");im.save(dst+f"/{sp['id']}.webp",quality=82,method=6,exact=False)
    head['parent']=rg['parent'];head['names']=rg['names'];h=json.dumps(head,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
    raw=len(h).to_bytes(4,'little')+h+bytes(blob);open(dst+'/people.bin','wb').write(gzip.compress(raw,9,mtime=0));print('people.bin',len(raw),os.path.getsize(dst+'/people.bin'))
if __name__=='__main__':
    import pickle,subprocess
    if ONLY and ONLY[0]=='export':export(sys.argv[3])
    elif ONLY and ONLY!=['clips']:
        for sp in PEOPLE:
            if sp['id'] not in ONLY:continue
            ch=build(sp);grey(ch);ch.pop('flat')
            Image.fromarray((np.clip(ch.pop('sheet'),0,1)*255+.5).astype(np.uint8)).save(OUT+f"/{sp['id']}.png")
            pickle.dump(ch,open(OUT+f"/{sp['id']}.pkl",'wb'))
            print(sp['id'],[(len(l[0]),len(l[5])//3) for l in ch['lods']],'height %.2f'%(ch['lods'][0][0][:,1].max()-ch['ground']))
    elif ONLY:
        clips,_=motions(mh.rig(relax(mh.body(PEOPLE[0]['m']))));pickle.dump(clips,open(OUT+'/clips.pkl','wb'))
    else:
        jobs=[['clips'],['hero']]+[[p['id']] for p in PEOPLE[1:]]
        run=[]
        while jobs or run:
            while jobs and len(run)<3:run.append(subprocess.Popen([sys.executable,__file__,OUT,jobs.pop(0)[0]]))
            run[0].wait();run=[r for r in run if r.poll() is None]
