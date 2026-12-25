"""Builds the street trees: leaf sprays modelled and rendered in Blender into
one atlas, and tree bodies grown by space colonisation, reduced to two levels
of detail. Usage: python3 src/plants/build.py WORK_DIR data/plants"""
import sys,os,math,json,gzip
import numpy as np, bpy
from PIL import Image
OUT,DST=sys.argv[1],sys.argv[2];STEPS=sys.argv[3].split(',') if len(sys.argv)>3 else ['leaves','trees']
os.makedirs(OUT,exist_ok=True);os.makedirs(DST,exist_ok=True)
W,H=2048,1024
# Atlas tiles in pixels: x, y, width, height (top-left origin).
TILES=dict(ficus=(0,0,512,512),bauhinia=(512,0,512,512),mango=(0,512,512,512),bush=(512,512,512,512),
    frond=(1024,0,1024,384),bark=(1024,384,512,512),smooth=(1536,384,512,512),grass=(1024,896,1024,128))
# ---- leaf sprays ------------------------------------------------------------
def leaf(kind,rng):
    """Outline points along the leaf as (along, half width), length 1."""
    t=np.linspace(0,1,9)
    if kind=='ficus':w=.27*np.sin(np.pi*t**.85)**.8*(1-.25*t)
    elif kind=='mango':w=.145*np.sin(np.pi*t**.9)**.75
    elif kind=='bush':w=.30*np.sin(np.pi*t**.8)**.7
    else:w=.42*np.sin(np.pi*(.12+.80*t))**.7
    return t,w
def leafmesh(kind,rng):
    t,w=leaf(kind,rng);V=[];F=[]
    bend=rng.uniform(.05,.35);fold=rng.uniform(.15,.5)
    for a,b in zip(t,w):
        y=a;z=-bend*a*a
        if kind=='bauhinia' and a>.8:  # the two lobes of a butterfly leaf
            V+=[(-b,y,z+fold*b),(0,.80+(a-.8)*.15,z),(b,y,z+fold*b)]
        else:V+=[(-b,y,z+fold*b),(0,y,z),(b,y,z+fold*b)]
    for i in range(len(t)-1):
        k=i*3;F+=[(k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)]
    return np.array(V),F
def rotation(d,up,roll):
    d=d/np.linalg.norm(d);s=np.cross(d,up);s/=np.linalg.norm(s)+1e-9;n=np.cross(s,d)
    c,q=math.cos(roll),math.sin(roll);s2=s*c+n*q;n2=n*c-s*q
    return np.stack([s2,d,n2],1)
def scene(res):
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=48;s.cycles.use_denoising=False
    s.render.film_transparent=True;s.render.resolution_x,s.render.resolution_y=res;s.view_settings.view_transform='Raw';s.render.image_settings.color_mode='RGBA';s.render.image_settings.color_depth='16'
    s.cycles.filter_width=1.2;return s
def leafmat(name,cols,vein,flower=False):
    """Emission of leaf colour × ambient occlusion: albedo with soft depth."""
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;n.nodes.clear();L=n.links.new
    out=n.nodes.new('ShaderNodeOutputMaterial');em=n.nodes.new('ShaderNodeEmission');L(em.outputs[0],out.inputs[0])
    a=n.nodes.new('ShaderNodeAttribute');a.attribute_name='tone'
    ao=n.nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.16;ao.samples=8
    mul=n.nodes.new('ShaderNodeVectorMath');mul.operation='MULTIPLY';L(a.outputs['Color'],mul.inputs[0])
    r=n.nodes.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.22;L(ao.outputs['AO'],r.inputs['Value'])
    L(r.outputs[0],mul.inputs[1]);L(mul.outputs[0],em.inputs['Color']);return m
def addmesh(name,V,F,C,mt):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(v) for v in V],[],F)
    a=me.attributes.new('tone','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.concatenate([np.array(C),np.ones((len(C),1))],1).ravel())
    me.materials.append(mt);me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o);return o
def stick(V,F,C,a,b,ra,rb,col,sides=5):
    a,b=np.array(a,float),np.array(b,float);d=b-a;d/=np.linalg.norm(d)+1e-9;u=np.cross(d,[.1,.2,1]);u/=np.linalg.norm(u);w=np.cross(d,u);k=len(V)
    for p,r in((a,ra),(b,rb)):
        for i in range(sides):
            t=i*2*math.pi/sides;V.append(p+u*math.cos(t)*r+w*math.sin(t)*r);C.append(col)
    for i in range(sides):F.append((k+i,k+(i+1)%sides,k+sides+(i+1)%sides,k+sides+i))
SPRAY=dict( # leaf length (in tile units), leaves, base colour, young colour, twig colour
    ficus=(.115,360,(.040,.112,.022),(.115,.235,.045),(.13,.09,.06)),
    bauhinia=(.15,170,(.075,.165,.045),(.15,.27,.075),(.15,.11,.08)),
    mango=(.21,190,(.055,.125,.028),(.16,.22,.055),(.14,.10,.07)),
    bush=(.095,430,(.10,.20,.025),(.30,.36,.04),(.12,.09,.05)))
def spray(kind,seed):
    """A flat fan of twigs seen from above, filled with single leaves."""
    rng=np.random.default_rng(seed);size,count,c0,c1,ct=SPRAY[kind];V=[];F=[];C=[];tips=[]
    def grow(p,ang,l,r,depth):
        q=p+np.array([math.cos(ang)*l,math.sin(ang)*l,rng.uniform(-.02,.05)]);stick(V,F,C,p,q,r,r*.7,ct);tips.append((p,q,depth))
        if depth:
            for s in rng.permutation([-1,1,0])[:rng.integers(2,4)]:grow(q,ang+s*rng.uniform(.35,.85)+rng.uniform(-.15,.15),l*rng.uniform(.62,.86),r*.66,depth-1)
    for a in range(5):grow(np.array([.5,.5,0.]),a*2*math.pi/5+rng.uniform(-.3,.3),.13,.0075,3)
    n=0
    while n<count:
        p,q,depth=tips[rng.integers(len(tips))];f=rng.uniform(.1,1.05);o=p+(q-p)*f
        if n%3==0:  # fill the middle of the fan
            r,t=.36*math.sqrt(rng.random()),rng.uniform(0,6.283);o=np.array([.5+r*math.cos(t),.5+r*math.sin(t),0]);q=o+(o-[.5,.5,0]);p=o
        if np.hypot(*(o[:2]-.5))>.43:continue
        d=(q-p)[:2];a=math.atan2(d[1],d[0])+rng.choice([-1,1])*rng.uniform(.25,1.25);l=size*rng.uniform(.65,1.12)
        tip=o[:2]+np.array([math.cos(a),math.sin(a)])*l
        if tip.min()<.015 or tip.max()>.985:continue
        dv=np.array([math.cos(a),math.sin(a),rng.uniform(-.55,.35)]);R=rotation(dv,np.array([0,0,1.]),rng.uniform(-.7,.7));v,f_=leafmesh(kind,rng)
        young=rng.random()<.16+.25*(np.hypot(*(o[:2]-.5))>.3);tone=np.array(c1 if young else c0)*rng.uniform(.72,1.32)*np.array([rng.uniform(.85,1.2),1,rng.uniform(.8,1.2)])
        k=len(V);z=rng.uniform(0,.16)
        for i,x in enumerate(v):V.append(o+np.array([0,0,z])+R@(x*l));C.append(tone*(1.28 if i%3==1 else 1.))
        F+=[tuple(k+j for j in f) for f in f_];n+=1
    if kind=='bauhinia':
        for _ in range(13):
            p,q,_d=tips[rng.integers(len(tips))];o=q.copy()
            if np.hypot(*(o[:2]-.5))>.37:continue
            o[2]=.2+rng.uniform(0,.05);base=rng.uniform(0,6);col=np.array((.62,.07,.36))*rng.uniform(.75,1.25)
            for j in range(5):
                a=base+j*2*math.pi/5;R=rotation(np.array([math.cos(a),math.sin(a),.25]),np.array([0,0,1.]),0);l=.078*rng.uniform(.85,1.1);k=len(V);v,f_=leafmesh('mango',rng);v=v*np.array([1.75,1,1])
                for i,x in enumerate(v):V.append(o+R@(x*l));C.append(col*(.55 if i<6 else 1.05))
                F+=[tuple(k+m for m in f) for f in f_]
    return V,F,C
def render(kind,seed=3):
    x,y,w,h=TILES[kind];s=scene((w,h));mt=leafmat(kind,None,None)
    if kind=='frond':
        rng=np.random.default_rng(5);V=[];F=[];C=[];asp=w/h
        stick(V,F,C,(0,.5,0),(asp*.985,.5,0),.012,.003,(.16,.22,.07))
        for i in range(118):
            f=(i+.5)/118;xx=.10+f*(asp-.13)
            for s_ in(-1,1):
                L=(.47*math.sin(math.pi*(.10+.80*f))**.62)*rng.uniform(.9,1.04);a=(1.05-.62*f)+rng.uniform(-.09,.09)
                d=np.array([math.cos(a),s_*math.sin(a),0]);n=np.array([-d[1],d[0],0]);o=np.array([xx+rng.uniform(-.006,.006),.5,rng.uniform(0,.03)])
                tone=np.array((.070,.165,.030))*rng.uniform(.7,1.35)*np.array([1+.5*(rng.random()<.12),1,1]);k=len(V)
                for t,ww in((0,.35),(.25,1.),(.6,.9),(1.,.05)):
                    p=o+d*L*t+np.array([.10*t*t*L,0,-.05*t*t]);
                    if not(.004<p[1]<.996):p[1]=min(.996,max(.004,p[1]))
                    for q,sh in((-1,.85),(1,1.15)):V.append(p+n*q*.0088*ww);C.append(tone*sh)
                for j in range(3):F.append((k+j*2,k+j*2+1,k+j*2+3,k+j*2+2))
        W_=asp
    elif kind=='grass':
        rng=np.random.default_rng(9);V=[];F=[];C=[];W_=w/h
        for i in range(620):
            x0=rng.uniform(.02,W_-.02);L=rng.uniform(.3,.95);lean=rng.normal(0,.22);tone=np.array((.085,.17,.03))*rng.uniform(.6,1.5)*np.array([rng.uniform(.8,1.5),1,1]);k=len(V);z=rng.uniform(0,.1)
            for t,ww in((0,1.),(.5,.8),(1,.08)):
                for q in(-1,1):V.append(np.array([x0+lean*t*t*L+q*.011*ww,L*t,z]));C.append(tone*(.35+.75*t))
            F+=[(k,k+1,k+3,k+2),(k+2,k+3,k+5,k+4)]
    else:V,F,C=spray(kind,seed);W_=1.
    addmesh(kind,V,F,C,mt)
    c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=W_ if W_>=1 else 1;o=bpy.data.objects.new('c',c);o.location=(W_/2,.5,5);bpy.context.scene.collection.objects.link(o);s.camera=o
    s.render.filepath=f'{OUT}/{kind}.png';bpy.ops.render.render(write_still=True)
def enc(a):a=np.clip(a,0,1);return np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)
def noise(w,h,fx,fy,rng):
    """Tileable value noise."""
    g=rng.random((fy,fx));y=np.arange(h)/h*fy;x=np.arange(w)/w*fx;yi,xi=y.astype(int),x.astype(int);yf,xf=(y-yi)[:,None],(x-xi)[None]
    yf,xf=yf*yf*(3-2*yf),xf*xf*(3-2*xf);a=g[yi%fy][:,xi%fx];b=g[yi%fy][:,(xi+1)%fx];c=g[(yi+1)%fy][:,xi%fx];e=g[(yi+1)%fy][:,(xi+1)%fx]
    return (a*(1-xf)+b*xf)*(1-yf)+(c*(1-xf)+e*xf)*yf
def bark(kind):
    rng=np.random.default_rng(8);w=h=512
    if kind=='bark':  # ficus: grey-brown, vertical ridges, lichen
        n=.45*noise(w,h,26,5,rng)+.3*noise(w,h,60,14,rng)+.25*noise(w,h,120,60,rng);n=np.clip((n-.25)*1.9,0,1)
        c=np.stack([.085+.17*n,.068+.14*n,.050+.105*n],-1);l=np.clip((noise(w,h,7,6,rng)*.6+noise(w,h,40,40,rng)*.4-.56)*7,0,1)[...,None]
        c=c*(1-l*.55)+np.array([.24,.25,.19])*l*.55
    else:  # royal palm: smooth pale grey with rings
        y=np.arange(h)/h;ring=np.clip(1-np.abs((y*9)%1-.5)*13,0,1)[:,None]*(.55+.45*noise(w,h,12,9,rng));n=.6*noise(w,h,18,9,rng)+.4*noise(w,h,90,90,rng)
        c=np.stack([.27+.16*n,.255+.15*n,.225+.135*n],-1)*(1-.42*ring[...,None])
    return np.dstack([enc(c),np.ones((h,w))])
def leaves():
    A=np.zeros((H,W,4),np.float32)
    for k,(x,y,w,h) in TILES.items():
        if k in('bark','smooth'):A[y:y+h,x:x+w]=bark(k);continue
        render(k);im=np.asarray(Image.open(f'{OUT}/{k}.png').convert('RGBA'),np.float32)/255
        # Blender wrote premultiplied linear values; divide, fill outwards, encode.
        a=im[...,3:];c=np.where(a>.01,im[...,:3]/np.maximum(a,.01),0);ok=a[...,0]>.25
        for r in(1,1,2,2,4,4,8,8,16,16,32):
            for ax,d in((0,r),(0,-r),(1,r),(1,-r)):
                m=np.roll(ok,d,ax)&~ok;c[m]=np.roll(c,d,ax)[m];ok|=m
        c[~ok]=c[ok].mean(0) if ok.any() else 0
        A[y:y+h,x:x+w]=np.dstack([enc(c),im[...,3]]);print(k,'cover %.2f'%(a>.5).mean(),'mean',c[a[...,0]>.5].mean(0).round(3))
    im=Image.fromarray((np.clip(A,0,1)*255+.5).astype(np.uint8));im.save(OUT+'/plants.png');im.save(DST+'/plants.webp',quality=84,method=6,exact=True);print('atlas',os.path.getsize(DST+'/plants.webp'))
# ---- trees ------------------------------------------------------------------
# Heights are normalised to 1; the viewer scales each tree.
KINDS=dict(
    ficus=dict(spray='ficus',bark='bark',trunk=.24,crown=((0,.66,0),(.47,.31,.47)),lobes=7,tip=.0021,cards=(620,150),size=(.092,.175),roots=9),
    bauhinia=dict(spray='bauhinia',bark='bark',trunk=.30,crown=((0,.65,0),(.37,.33,.37)),lobes=6,tip=.0020,cards=(520,130),size=(.094,.175),roots=0),
    mango=dict(spray='mango',bark='bark',trunk=.27,crown=((0,.63,0),(.35,.36,.35)),lobes=5,tip=.0022,cards=(560,140),size=(.098,.18),roots=0))
def skeleton(k,rng):
    """Space colonisation: twigs grow towards points scattered in the crown."""
    c,r=np.array(k['crown'][0]),np.array(k['crown'][1])
    # A crown is a few overlapping lobes, which gives an uneven outline.
    L=[(c,r*.80)]
    for i in range(k['lobes']):
        a=i*2*math.pi/k['lobes']+rng.uniform(-.35,.35);L.append((c+r*np.array([math.cos(a)*.55,rng.uniform(-.35,.45),math.sin(a)*.55]),r*rng.uniform(.40,.56)))
    P=[]
    while len(P)<1500:
        q=c+r*rng.uniform(-1.08,1.08,3)
        m=min((((q-o)/e)**2).sum() for o,e in L)
        if m<1 and rng.random()<.25+.75*m:P.append(q)
    P=np.array(P);N=[np.zeros(3)];up=[-1];step=.028;d=np.array([rng.normal(0,.05),1,rng.normal(0,.05)])
    while N[-1][1]<k['trunk']:
        d=d+np.array([rng.normal(0,.09),.25,rng.normal(0,.09)]);d/=np.linalg.norm(d);up.append(len(N)-1);N.append(N[-1]+d*step)
    alive=np.ones(len(P),bool)
    for _ in range(140):
        if not alive.any():break
        A=np.array(N);D=P[alive][:,None]-A[None];q=np.linalg.norm(D,axis=2);j=q.argmin(1);m=q[np.arange(len(j)),j]
        grown=False
        for n in np.unique(j[m<.42]):
            v=(D[np.arange(len(j)),j][(j==n)&(m<.42)]);v=(v/np.linalg.norm(v,axis=1,keepdims=True)).sum(0)+np.array([0,.12,0])+rng.normal(0,.12,3)
            v/=np.linalg.norm(v)+1e-9;t=A[n]+v*step
            if np.linalg.norm(A-t,axis=1).min()<step*.45:continue
            up.append(int(n));N.append(t);grown=True
        A=np.array(N);q=np.linalg.norm(P[:,None]-A[None],axis=2).min(1);alive&=q>.052
        if not grown:break
    N=np.array(N);up=np.array(up);R=np.zeros(len(N));kids=[[] for _ in N]
    for i in range(len(N)-1,0,-1):kids[up[i]].append(i)
    for i in range(len(N)-1,-1,-1):R[i]=k['tip'] if not kids[i] else sum(R[j]**2.25 for j in kids[i])**(1/2.25)
    R*=min(1,.024/R[0]);R=np.maximum(R,k['tip']*.7);R[:3]*=np.array([1.5,1.22,1.08]);return N,up,R,kids
class Out:
    def __init__(s):s.P=[];s.N=[];s.U=[];s.A=[];s.S=[];s.L=[];s.I=[]
    def v(s,p,n,u,ao,sway,leaf):s.P.append(p);s.N.append(n);s.U.append(u);s.A.append(ao);s.S.append(sway);s.L.append(leaf);return len(s.P)-1
    def data(s):return [np.array(a,float) for a in(s.P,s.N,s.U,s.A,s.S,s.L)]+[np.array(s.I,int)]
def tube(o,pts,rad,sides,sway,shade,rep=9.,u0=0.):
    pts=np.array(pts);n=len(pts);run=0;prev=None;u=np.array([1.,0,0])
    for i in range(n):
        d=pts[min(n-1,i+1)]-pts[max(0,i-1)];d/=np.linalg.norm(d)+1e-9;u=u-d*(u@d);u/=np.linalg.norm(u)+1e-9;w=np.cross(d,u)
        if i:run+=np.linalg.norm(pts[i]-pts[i-1])
        ring=[]
        for k in range(sides+1):
            t=k*2*math.pi/sides;m=u*math.cos(t)+w*math.sin(t);ring.append(o.v(pts[i]+m*rad[i],m,(u0+k/sides*(2 if rad[0]>.012 else 1),run*rep/2),shade(pts[i]),sway(pts[i]),0))
        if prev:
            for k in range(sides):o.I+=[prev[k],prev[k+1],ring[k],prev[k+1],ring[k+1],ring[k]]
        prev=ring
def card(o,p,n,up,size,tile,centre,aof,sway,jit,rng):
    """A quad with a raised middle: four triangles that catch light unevenly."""
    n=n/np.linalg.norm(n);s=np.cross(up,n);s/=np.linalg.norm(s)+1e-9;t=np.cross(n,s);a=rng.uniform(0,2*math.pi);s,t=s*math.cos(a)+t*math.sin(a),t*math.cos(a)-s*math.sin(a)
    x,y,w,h=tile;ids=[];e=6
    for u,v in((-1,-1),(1,-1),(1,1),(-1,1)):
        q=p+(s*u+t*v)*size*.5-n*size*.10;m=q-centre;m/=np.linalg.norm(m)+1e-9;m=m*.8+n*.35*np.sign(n@m+1e-9);m/=np.linalg.norm(m)
        ids.append(o.v(q,m,((x+e+(w-2*e)*(u*.5+.5))/W,(y+e+(h-2*e)*(.5-v*.5))/H),aof(q),sway(q),1))
    q=p+n*size*.05;m=q-centre;m/=np.linalg.norm(m)+1e-9;c=o.v(q,m,((x+w/2)/W,(y+h/2)/H),aof(q),sway(q),1)
    for i in range(4):o.I+=[ids[i],ids[(i+1)%4],c]
def tree(name,seed):
    k=KINDS[name];rng=np.random.default_rng(seed);N,up,R,kids=skeleton(k,rng);c,r=np.array(k['crown'][0]),np.array(k['crown'][1]);out=[]
    core=c-np.array([0,r[1]*.45,0]);tips=[i for i in range(len(N)) if not kids[i]];thin=[i for i in range(len(N)) if R[i]<.0042]
    depth=lambda p:np.sqrt((((p-c)/r)**2).sum())
    aof=lambda p:float(np.clip(.26+.74*np.clip((depth(p)-.35)/.62,0,1)**1.2,0,1)*np.clip(.72+.5*(p[1]-c[1])/r[1],.5,1))
    sway=lambda p:float(np.clip(np.hypot(p[0],p[2])/r[0]*.6+max(0,p[1]-.3)*.6,0,1))
    bark=lambda p:float(np.clip(1-.62*np.clip((p[1]-k['trunk'])/.16,0,1),0,1)*np.clip(.55+p[1]*9,0,1))
    for lod in(0,1):
        o=Out();least=.0032 if lod==0 else .0085
        # Chains of nodes from each fork along the thickest child.
        start=[(0,None)]
        while start:
            i,before=start.pop();pts=[N[before]] if before is not None else [];rad=[min(R[before],R[i]*1.15)] if before is not None else []
            chain=[i]
            while True:
                kk=sorted(kids[chain[-1]],key=lambda j:-R[j])
                for j in kk[1:]:start.append((j,chain[-1]))
                if not kk:break
                chain.append(kk[0])
            chain=[j for j in chain if R[j]>=least]
            if len(chain)<2:continue
            if lod or len(chain)>7:chain=chain[:3]+chain[3:-1:3 if lod else 2]+[chain[-1]]
            pts+=[N[j] for j in chain];rad+=[R[j] for j in chain];big=rad[0]
            tube(o,pts,rad,(9 if big>.014 else 5 if big>.007 else 3) if lod==0 else (6 if big>.014 else 3),sway,bark)
        if lod==0:
            for _ in range(k['roots']):  # aerial roots of an old ficus
                i=rng.choice([j for j in range(len(N)) if .006<R[j]<.018 and N[j][1]>k['trunk']*.9]);p=N[i];L=rng.uniform(.06,.19);tube(o,[p,p-[.004,L*.5,0],p-[0,L,0]],[.0016,.0012,.0008],3,sway,bark)
        pool=np.array(tips+list(rng.choice(thin,max(0,k['cards'][0]*2-len(tips)))));rng.shuffle(pool);made=0
        while made<k['cards'][lod]:
            i=pool[rng.integers(len(pool))] if lod or made>=len(tips) else tips[made];p=N[i]+rng.normal(0,.018 if lod==0 else .03,3);m=(p-core);m/=np.linalg.norm(m)+1e-9
            n=m+rng.normal(0,.55,3)+np.array([0,.35,0]);card(o,p,n,np.array([0.,1,.01]),k['size'][lod]*rng.uniform(.78,1.25),TILES[k['spray']],core,aof,sway,0,rng);made+=1
        out.append(o.data())
    return out,k['bark']
def palm(seed=4):
    rng=np.random.default_rng(seed);out=[];x,y,w,h=TILES['frond']
    for lod in(0,1):
        rng=np.random.default_rng(seed);o=Out();sway=lambda p:float(np.clip((p[1]-.5)*1.4+np.hypot(p[0],p[2])*1.5,0,1));n=11 if lod==0 else 5
        ys=np.linspace(0,.64,n);tube(o,[(0,t,0) for t in ys],[.0205+.0075*math.exp(-((t-.30)/.16)**2)+.009*math.exp(-t/.018) for t in ys],10 if lod==0 else 6,sway,lambda p:float(np.clip(.6+p[1]*8,0,1)),rep=3.4)
        base=len(o.P);tube(o,[(0,.635,0),(0,.67,0),(0,.74,0),(0,.775,0)],[.0225,.0195,.0145,.008],8 if lod==0 else 5,sway,lambda p:.8)
        for i in range(base,len(o.P)):o.L[i]=2   # green crown shaft
        count=17 if lod==0 else 14;seg=9 if lod==0 else 4
        for i in range(count):
            a=i*2.39996+rng.uniform(-.12,.12);f=i/(count-1);el=1.32-1.62*f**.9;L=.36*rng.uniform(.92,1.06)*(.82+.25*math.sin(math.pi*min(1,f+.25)));p=np.array([0,.765-.02*f,0.]);prev=None;H_=np.array([math.cos(a),0,math.sin(a)]);S=np.array([-math.sin(a),0,math.cos(a)])
            for j in range(seg+1):
                t=j/seg;e=el-1.55*t**1.55*(.62+.38*(1-f));d=H_*math.cos(e)+np.array([0,1.,0])*math.sin(e)
                if j:p=p+d*L/seg
                nrm=np.cross(S,d);nrm*=np.sign(nrm[1]+.2*(1 if math.cos(e)>0 else -1)+1e-6);half=L*h/w*.52;row=[]
                for q,fold in((-1,-.30),(0,0.),(1,-.30)):
                    m=nrm*.75+S*q*.35+np.array([0,.35,0]);m/=np.linalg.norm(m);row.append(o.v(p+S*q*half*.96+nrm*fold*half*(1+.5*t),m,((x+4+(w-8)*t)/W,(y+3+(h-6)*(q*.5+.5))/H),float(np.clip(.45+.55*t+.15*(1-f),0,1)),float(np.clip(.3+t,0,1)),1))
                if prev:
                    for q in(0,1):o.I+=[prev[q],row[q],prev[q+1],prev[q+1],row[q],row[q+1]]
                prev=row
        out.append(o.data())
    return out,'smooth'
def bush(box,seed=2):
    """A clipped hedge segment (box) or a round shrub, one unit across."""
    out=[];tile=TILES['bush']
    for lod in(0,1):
        rng=np.random.default_rng(seed);o=Out();n=(150 if box else 74)//(1 if lod==0 else 3);size=(.34 if box else .52)*(1 if lod==0 else 1.65);c=np.array([0,.25,0.])
        sway=lambda p:.12;aof=lambda p:float(np.clip(.38+.75*p[1],0,1))
        # A dark core stops the light from shining through.
        k=.36 if box else .30;hh=.80 if box else .66
        q=[(-k*(1.38 if box else 1),k),(k*(1.38 if box else 1),k),(k*(1.38 if box else 1),-k),(-k*(1.38 if box else 1),-k)];x,y,w,h=TILES['bush']
        for (ax,az),(bx,bz) in zip(q,q[1:]+q[:1]):
            m=np.array([bz-az,0,ax-bx]);m=m/np.linalg.norm(m);m=-m if m@np.array([ax+bx,0,az+bz])<0 else m
            i=[o.v(p,m,(0,0),.20,0,3) for p in((ax,0,az),(bx,0,bz),(bx*.9,hh,bz*.9),(ax*.9,hh,az*.9))];o.I+=[i[0],i[1],i[2],i[0],i[2],i[3]]
        i=[o.v((a*.9,hh,b*.9),(0,1,0),(0,0),.3,0,3) for a,b in q];o.I+=[i[0],i[1],i[2],i[0],i[2],i[3]]
        for j in range(n):
            if box:
                f=rng.random();u=rng.uniform(-.5,.5)*1.30
                if f<.46:p,m=np.array([u,.86+rng.normal(0,.03),rng.uniform(-.38,.38)]),np.array([0,1.,0])
                else:s_=rng.choice([-1,1]);p,m=np.array([u,rng.uniform(.10,.82),s_*(.42+rng.normal(0,.025))]),np.array([0,.25,s_])
            else:
                a,e=j*2.39996,math.asin(rng.uniform(.05,1.));m=np.array([math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e)]);p=m*np.array([.40,.78,.40])*rng.uniform(.88,1.08)+np.array([0,.04,0])
            card(o,p,m+rng.normal(0,.35,3),np.array([0,1.,.02]),size*rng.uniform(.8,1.2),tile,c,aof,sway,0,rng)
        out.append(o.data())
    return out,'bark'
def trees():
    blob=bytearray();head=dict(size=[W,H],tiles=TILES,kinds=[])
    def put(a):
        while len(blob)%4:blob.append(0)
        o=len(blob);blob.extend(a.tobytes());return o
    made=[('ficus',tree('ficus',3)),('ficus2',tree('ficus',14)),('bauhinia',tree('bauhinia',5)),('mango',tree('mango',7)),('palm',palm()),('bush',bush(False)),('hedge',bush(True))]
    for name,(lods,bark) in made:
        lo=np.min([l[0].min(0) for l in lods],0);hi=np.max([l[0].max(0) for l in lods],0);rows=[]
        for P,N,U,A,S,L,I in lods:
            v=np.zeros(len(P),dtype=[('p','<u2',3),('ao','u1'),('sway','u1'),('n','i1',3),('leaf','i1'),('uv','<u2',2)])
            v['p']=np.round((P-lo)/(hi-lo)*65535);v['ao']=np.round(np.clip(A,0,1)*255);v['sway']=np.round(np.clip(S,0,1)*255);v['n']=np.round(np.clip(N,-1,1)*127);v['leaf']=L
            # Bark repeats: stored in eighths, so up to eight turns fit.
            uv=np.where((L==1)[:,None],U,np.clip(U/8,0,1));v['uv']=np.round(np.clip(uv,0,1)*65535)
            assert len(P)<65536;rows.append(dict(verts=put(v),count=len(P),index=put(I.astype('<u2')),tris=len(I)//3))
        head['kinds'].append(dict(id=name,bark=bark,lo=lo.round(5).tolist(),hi=hi.round(5).tolist(),lods=rows));print(name,[(r['count'],r['tris']) for r in rows],'height %.2f width %.2f'%(hi[1],hi[0]-lo[0]))
    h=json.dumps(head,separators=(',',':')).encode();h+=b' '*(-len(h)%4);raw=len(h).to_bytes(4,'little')+h+bytes(blob);open(DST+'/plants.bin','wb').write(gzip.compress(raw,9,mtime=0));print('plants.bin',len(raw),os.path.getsize(DST+'/plants.bin'))
    import pickle;pickle.dump(made,open(OUT+'/trees.pkl','wb'))
if __name__=='__main__':
    if 'leaves' in STEPS:leaves()
    if 'trees' in STEPS:trees()
