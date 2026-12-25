"""Builds the street vehicles in Blender: a sedan, an SUV, a van and a small
box truck, generic shapes of no particular make. Bodies are smooth lofts with
cut wheel arches; windows, seams, lamps and grilles are painted on planar
projections of the same lofts. Usage: python3 src/cars/build.py WORK_DIR data/cars"""
import sys,os,math,json,gzip,pickle
import numpy as np, bpy, bmesh
from PIL import Image,ImageDraw,ImageFilter
from mathutils import Vector
from mathutils.bvhtree import BVHTree
OUT,DST=sys.argv[1],sys.argv[2];os.makedirs(OUT,exist_ok=True);os.makedirs(DST,exist_ok=True)
# Model space: +X forward, +Y up, +Z right, metres, wheels touch y = 0.
# Stations from nose to tail: x, top height, belt height, half width, top half width.
SEDAN=dict(zb=.19,wheels=(1.46,-1.45),r=.335,arch=.385,cowl=.97,roof=(.02,-1.0),tail=-1.72,rows=[
 (2.295,.60,.56,.60,.44),(2.25,.70,.66,.76,.58),(2.08,.785,.735,.86,.68),(1.74,.862,.80,.905,.74),(1.32,.922,.86,.915,.765),(.97,.975,.90,.918,.755),
 (.50,1.215,.925,.92,.675),(.05,1.402,.94,.92,.595),(-.45,1.452,.95,.92,.575),(-.98,1.418,.965,.918,.565),(-1.38,1.275,.985,.914,.60),(-1.74,1.105,1.01,.90,.68),(-2.05,1.055,1.0,.868,.70),(-2.24,1.02,.95,.80,.64),(-2.295,.88,.84,.68,.54)])
SUV=dict(zb=.23,wheels=(1.46,-1.45),r=.365,arch=.415,cowl=1.00,roof=(.20,-1.75),tail=None,rows=[
 (2.295,.70,.66,.62,.46),(2.25,.84,.79,.78,.60),(2.08,.945,.885,.875,.70),(1.74,1.01,.945,.918,.755),(1.32,1.055,.985,.928,.78),(1.00,1.095,1.01,.93,.765),
 (.58,1.35,1.025,.932,.70),(.18,1.575,1.035,.932,.635),(-.35,1.655,1.045,.932,.615),(-.95,1.655,1.055,.93,.61),(-1.50,1.625,1.075,.925,.605),(-1.92,1.545,1.10,.91,.60),(-2.13,1.30,1.10,.875,.655),(-2.25,1.04,.99,.82,.70),(-2.295,.86,.81,.70,.58)])
VAN=dict(zb=.21,wheels=(1.46,-1.45),r=.335,arch=.385,cowl=1.40,roof=(.72,-1.95),tail=None,rows=[
 (2.295,.68,.64,.64,.50),(2.26,.84,.79,.79,.62),(2.12,.965,.90,.875,.72),(1.80,1.045,.965,.91,.77),(1.42,1.12,1.0,.918,.775),(1.08,1.38,1.02,.92,.735),
 (.68,1.655,1.03,.92,.685),(.15,1.765,1.035,.92,.665),(-.45,1.785,1.04,.92,.665),(-1.05,1.785,1.04,.92,.665),(-1.60,1.77,1.045,.918,.66),(-2.02,1.725,1.05,.91,.645),(-2.20,1.45,1.05,.885,.70),(-2.27,1.05,.99,.84,.74),(-2.295,.84,.79,.74,.64)])
TRUCK=dict(zb=.36,wheels=(1.46,-1.45),r=.36,arch=.40,cowl=2.10,roof=(1.78,.98),tail=None,rows=[
 (2.295,1.02,.96,.80,.66),(2.27,1.20,1.10,.90,.74),(2.17,1.40,1.17,.93,.76),(2.03,1.68,1.20,.94,.745),(1.86,1.94,1.22,.94,.72),(1.60,2.05,1.22,.94,.715),
 (1.30,2.065,1.22,.94,.715),(1.02,2.05,1.22,.94,.71),(.90,1.99,1.22,.93,.70),(.86,1.80,1.20,.90,.70)])
TYPES=dict(sedan=SEDAN,suv=SUV,van=VAN,truck=TRUCK)
# Vans and trucks are longer than the 4.6 m the tables describe.
STRETCH=dict(sedan=1.,suv=1.,van=1.12,truck=1.32)
for k,t in TYPES.items():
    t['name']=k;t['sx']=STRETCH[k];t['at']=[x*t['sx'] for x in t['wheels']]
# ---- texture layout, per type, pixels ---------------------------------------
PX=209.;TW,TH=1024,1184
SIDE=(0,0,1024,384);TOP=(0,384,1024,400);FRONT=(0,784,400,400);REAR=(400,784,400,400);WHEEL=(804,788,216,216)
# The truck's box uses the rear panel: its long side above, its doors below.
BOX=(-2.27,.80,.92,2.72);CRATE=(400,784,400,200);DOORS=(400,984,222,200)
# Texture positions take x before stretching.
def side_uv(x,y):return SIDE[0]+512+x*PX,SIDE[1]+384-y*PX
def top_uv(x,z):return TOP[0]+512+x*PX,TOP[1]+200+z*PX
def front_uv(z,y,R):return R[0]+200+z*PX,R[1]+398-y*PX
# ---- bodies -----------------------------------------------------------------
def fresh():bpy.ops.wm.read_factory_settings(use_empty=True)
def obj(name,V,F):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,v)) for v in V],[],[tuple(f) for f in F]);o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o);return o
def apply(o,kind,**k):
    m=o.modifiers.new(kind,kind)
    for a,b in k.items():setattr(m,a,b)
    bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=m.name)
def section(t,row):
    x,top,belt,w,wt=row;zb=t['zb'];nose=abs(x)>2.2;cab=top-belt>.13
    low=zb+(.09 if nose else 0);mid=low+(belt-low)*.52
    P=[(0,low),(.62*w,low),(.93*w,low+.045),(w*.995,mid),(w*.985,belt-.085)]
    P+=[(w*.93,belt),(wt,top-(.060 if cab else .022)),(wt*.58,top-.008),(0,top+.006)]
    return [(x,y,z) for z,y in P]
def body(t):
    """Half sections mirrored into rings, closed at both ends, subdivided."""
    rows=t['rows'];V=[];n=9;ring=2*(n-1)
    for r in rows:
        s=[(x*t['sx'],y,z) for x,y,z in section(t,r)];V+=s+[(x,y,-z) for x,y,z in s[-2:0:-1]]
    F=[]
    for i in range(len(rows)-1):
        for k in range(ring):a,b=i*ring+k,i*ring+(k+1)%ring;F.append((a,b,b+ring,a+ring))
    for i,flip in((0,1),(len(rows)-1,0)):
        # Cap: quads between mirrored points.
        q=[i*ring+k for k in range(ring)]
        for k in range(n-1):
            a,b=q[k],q[k+1];c,d=q[(ring-k-1)%ring],q[(ring-k)%ring]
            f=[a,b,c,d] if k else [a,b,q[ring-1]]
            f=list(dict.fromkeys(f))
            if len(f)>2:F.append(f[::-1] if flip else f)
    o=obj('body',V,F);me=o.data
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    cr=bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge');bm.verts.ensure_lookup_table()
    for e in bm.edges:
        a,b=sorted(v.index for v in e.verts)
        ka,kb=a%ring,b%ring;same=ka==kb;r=min(ka,ring-ka)
        if same and r==5:e[cr]=.55
        if same and r in(1,2):e[cr]=.45
        if same and r==6:e[cr]=.30
    bm.to_mesh(me);bm.free();return o
def wells(o,t):
    for x in t['at']:
        for s in(-1,1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=28,radius=t['arch'],depth=.62,location=(x,t['r']+.012,s*.90),rotation=(0,0,0));c=bpy.context.object
            apply(o,'BOOLEAN',operation='DIFFERENCE',object=c,solver='EXACT');bpy.data.objects.remove(c,do_unlink=True)
def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def wheel(t,seg,x,s,part):
    """Tyre and rim turned from a profile; the spokes are painted."""
    r=t['r'];P=[(.0,.052),(.42,.050),(.60,.035),(.655,.0),(.70,-.004),(.86,.006),(.955,.020),(1.,.05),(1.,.165),(.95,.20),(.66,.205)] if seg>14 else [(0,.045),(.64,.03),(.68,0),(.96,.02),(1,.10),(.66,.205)]
    V=[];N=[];U=[];I=[];cx,cy=WHEEL[0]+WHEEL[2]/2,WHEEL[1]+WHEEL[3]/2;R=WHEEL[2]/2-3
    for i,(q,d) in enumerate(P):
        for k in range(seg+1):
            a=k*2*math.pi/seg;V.append((x+math.cos(a)*q*r,r+math.sin(a)*q*r,s*(.918-d)))
            j,l=max(0,i-1),min(len(P)-1,i+1);dq,dd=P[l][0]-P[j][0],P[l][1]-P[j][1];nx,nz=dd,dq*r;m=math.hypot(nx,nz)+1e-9;N.append((math.cos(a)*nx/m,math.sin(a)*nx/m,s*nz/m))
            u=min(q,.995);U.append(((cx+math.cos(a)*u*R),(cy-math.sin(a)*u*R)))
    m=seg+1
    for i in range(len(P)-1):
        for k in range(seg):
            a=i*m+k;f=[a,a+m,a+1,a+1,a+m,a+m+1];I+=f if s>0 else [f[0],f[2],f[1],f[3],f[5],f[4]]
    return np.array(V),np.array(N),np.array(U),np.array(I),np.full(len(V),part)
def project(P,Nf,t,kind):
    """Texture position of a face corner from the way its face points."""
    x,y,z=P[0]/t['sx'],P[1],P[2]
    if kind=='paint':return top_uv(1.55,.2)
    if kind=='crate':
        a,b,lo,hi=BOX;return CRATE[0]+4+(x-a)/(b-a)*392,CRATE[1]+196-(y-lo)/(hi-lo)*192
    if kind=='doors':
        a,b,lo,hi=BOX;return DOORS[0]+4+(z+1)/2*214,DOORS[1]+196-(y-lo)/(hi-lo)*192
    if kind=='side':return side_uv(x,y)
    if kind=='top':return top_uv(x,z)
    return front_uv(-z,y,FRONT) if kind=='front' else front_uv(z,y,REAR)
def facing(c,n,t):
    x,y,z=c[0]/t['sx'],c[1],c[2];nx,ny,nz=n
    top_at=np.interp(-x,[-r[0] for r in t['rows']],[r[1] for r in t['rows']]);belt=np.interp(-x,[-r[0] for r in t['rows']],[r[2] for r in t['rows']])
    steep=abs(nx)>.62 and abs(nx)>abs(nz)*1.05
    if steep and nx>0 and x>1.9 and y<top_at and ny<.72 and t is not TRUCK:return 'front'
    if steep and nx>0 and t is TRUCK and x>1.6:return 'front'
    if steep and nx<0 and x<-1.9 and ny<.70:return 'rear'
    if t is TRUCK and nx<-.6:return 'rear'
    if abs(nz)>max(.42,abs(ny)*.75):return 'side'
    return 'top' if ny>0 else 'side'
def mirror(s,t):
    """Door mirror: a small rounded housing on a stalk."""
    x=t['cowl']-.20;b,w=(np.interp(-x,[-r[0] for r in t['rows']],[r[k] for r in t['rows']]) for k in(2,3));tall=t is TRUCK
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x*t['sx']+.02,b+(.36 if tall else .095),s*(w+.115)));o=bpy.context.object;o.scale=(.10,.36 if tall else .13,.19)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    # Pull the front in so that the housing tapers against the wind.
    for v in o.data.vertices:
        if v.co.x>x*t['sx']+.02:v.co.y=(v.co.y-b-.095)*.72+b+.095 if not tall else v.co.y;v.co.z=s*(abs(v.co.z)-.02)
    apply(o,'BEVEL',width=.032,segments=2)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x*t['sx']+.03,b+.03,s*(w-.005)));q=bpy.context.object;q.scale=(.07,.035,.16);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o.select_set(True);q.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.join();return o
def read(o,t,part,flat=None):
    me=o.data;me.calc_loop_triangles();V=[];N=[];U=[];I=[];seen={};cn=me.corner_normals
    for tr in me.loop_triangles:
        f=me.polygons[tr.polygon_index];c=np.mean([me.vertices[i].co for i in tr.vertices],0);kind=flat or facing(c,f.normal,t)
        if flat=='box':kind='doors' if f.normal[0]<-.6 else 'crate'
        for vi,li in zip(tr.vertices,tr.loops):
            p=np.array(me.vertices[vi].co);n=np.array(cn[li].vector);uv=project(p,n,t,kind) if kind!='solid' else (WHEEL[0]+4,WHEEL[1]+2)
            k=(vi,kind,tuple((n*24).round().astype(int)))
            if k not in seen:seen[k]=len(V);V.append(p);N.append(n);U.append(uv)
            I.append(seen[k])
    return np.array(V),np.array(N),np.array(U),np.array(I),np.full(len(V),part)
def smooth(o,angle):
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.shade_smooth_by_angle(angle=angle);o.select_set(False)
def box(lo,hi,bev):
    bpy.ops.mesh.primitive_cube_add(size=1,location=tuple((a+b)/2 for a,b in zip(lo,hi)));o=bpy.context.object;o.scale=tuple(b-a for a,b in zip(lo,hi));bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if bev:apply(o,'BEVEL',width=bev,segments=1)
    return o
def build(name):
    t=TYPES[name];lods=[]
    for lod in(0,1):
        fresh();o=body(t);apply(o,'SUBSURF',levels=2 if lod==0 else 1,subdivision_type='CATMULL_CLARK');wells(o,t);n=tris(o);want=4300 if lod==0 else 900
        if n>want:apply(o,'DECIMATE',ratio=want/n)
        smooth(o,math.radians(38 if lod==0 else 50));parts=[read(o,t,0)]
        if lod==0:
            for s in(-1,1):
                m=mirror(s,t);smooth(m,math.radians(50));parts.append(read(m,t,5,'paint' if name!='truck' else 'solid'))
        if name=='truck':
            a,b_,lo_,hi_=BOX
            for lo,hi,flat in(((a,lo_,-1.0),(b_,hi_,1.0),'box'),((-2.24,.52,-.42),(.95,.93,.42),'solid')):
                b=box((lo[0]*t['sx'],*lo[1:]),(hi[0]*t['sx'],*hi[1:]),.03 if lod==0 else 0);smooth(b,math.radians(30));q=read(b,t,6 if flat=='box' else 7,flat);parts.append(q)
        for i,x in enumerate(t['at']):
            for s in(-1,1):parts.append(wheel(t,22 if lod==0 else 10,x,s,1 if i==0 else 2))
        P=[];N=[];U=[];K=[];I=[];b=0
        for v,n_,u,ix,k in parts:P.append(v);N.append(n_);U.append(u);K.append(k);I.append(ix+b);b+=len(v)
        P,N,U,K,I=np.concatenate(P),np.concatenate(N),np.concatenate(U),np.concatenate(K),np.concatenate(I)
        # Contact shade from the vehicle itself and the road under it.
        ground=[(-6,-.0,-6),(6,-.0,-6),(6,-.0,6),(-6,-.0,6)];T=BVHTree.FromPolygons([tuple(p) for p in P]+ground,I.reshape(-1,3).tolist()+[(len(P),len(P)+1,len(P)+2),(len(P),len(P)+2,len(P)+3)])
        rng=np.random.default_rng(2);D=rng.normal(size=(56,3));D/=np.linalg.norm(D,axis=1,keepdims=True);A=np.ones(len(P));cache={}
        for i,(p,n) in enumerate(zip(P,N)):
            q=tuple((p*300).round().astype(int))+tuple((n*3).round().astype(int))
            if q in cache:A[i]=cache[q];continue
            a=w=0.
            for d_ in D:
                c=d_@n
                if c<.06:continue
                w+=c;h=T.ray_cast(Vector(p+n*.012),Vector(d_),.8)
                if h[0] is not None:a+=c*(1-h[3]/.8)**.7
            A[i]=cache[q]=1-a/w
        lods.append((P,N,U,K,A,I))
    return lods
# ---- paint ------------------------------------------------------------------
SS=2
class Sheet:
    """Colour and mask (paint, glass, lamp) drawn together at double size."""
    def __init__(s):
        s.c=Image.new('RGB',(TW*SS,TH*SS),(255,255,255));s.m=Image.new('RGB',(TW*SS,TH*SS),(255,0,0));s.dc=ImageDraw.Draw(s.c);s.dm=ImageDraw.Draw(s.m)
    def poly(s,pts,col,mask):
        p=[(x*SS,y*SS) for x,y in pts];s.dc.polygon(p,fill=col);s.dm.polygon(p,fill=mask)
    def line(s,pts,col,mask=(0,0,0),w=1.6):
        p=[(x*SS,y*SS) for x,y in pts];s.dc.line(p,fill=col,width=max(1,int(w*SS)),joint='curve');s.dm.line(p,fill=mask,width=max(1,int(w*SS)),joint='curve')
    def disc(s,x,y,r,col,mask,sx=1):
        b=[(x-r/sx)*SS,(y-r)*SS,(x+r/sx)*SS,(y+r)*SS];s.dc.ellipse(b,fill=col);s.dm.ellipse(b,fill=mask)
    def save(s):return s.c.resize((TW,TH),Image.LANCZOS),s.m.resize((TW,TH),Image.LANCZOS)
GLASS=((16,20,24),(0,255,0));BLACK=((13,13,14),(0,0,0));SEAM=((38,38,40),(60,0,0));CHROME=((188,192,196),(0,120,0));HEAD=((232,240,248),(0,90,255));TAIL=((170,10,12),(0,70,255));AMBER=((226,120,20),(0,60,120));SHADOW=((150,150,150),(210,0,0))
def rounded(pts,r=.05,n=5):
    """Round the corners of a polygon."""
    out=[];m=len(pts)
    for i in range(m):
        a,b,c=np.array(pts[i-1],float),np.array(pts[i],float),np.array(pts[(i+1)%m],float);u,v=a-b,c-b;lu,lv=np.linalg.norm(u),np.linalg.norm(v);k=min(r,lu*.45,lv*.45);p,q=b+u/lu*k,b+v/lv*k
        for j in range(n+1):f=j/n;out.append(tuple((1-f)**2*p+2*f*(1-f)*b+f*f*q))
    return out
def paint(name):
    t=TYPES[name];S=Sheet();xs=[r[0] for r in t['rows']];f=lambda k:(lambda x:float(np.interp(-x,[-a for a in xs],[r[k] for r in t['rows']])))
    top,belt,wide,wt=f(1),f(2),f(3),f(4);sv=lambda pts:[side_uv(x,y) for x,y in pts];tv=lambda pts:[top_uv(x,z) for x,z in pts];zb=t['zb'];truck=name=='truck'
    cowl,(r0,r1)=t['cowl'],t['roof']
    # Under-trim, sills and wheel-arch lips.
    S.poly(sv([(-2.4,0),(2.4,0),(2.4,zb+.075),(-2.4,zb+.075)]),*BLACK)
    if name in('suv','truck'):S.poly(sv([(-2.4,0),(2.4,0),(2.4,zb+.13),(1.98,zb+.16),(.95,zb+.12),(-.95,zb+.12),(-1.95,zb+.16),(-2.4,zb+.16)]),(24,24,26),(0,0,0))
    for x in t['wheels']:
        cx,cy=side_uv(x,t['r']+.012)
        if name=='suv':S.disc(cx,cy,(t['arch']+.052)*PX,(24,24,26),(0,0,0),t['sx'])
        S.disc(cx,cy,(t['arch']+.006)*PX,(20,20,21),(0,0,0),t['sx'])
    # Side windows: along the belt, up the front pillar and under the roof rail.
    end=dict(sedan=-1.50,suv=-1.90,van=-2.05,truck=1.06)[name];lead=cowl-.20 if not truck else 1.98
    a=[(x,belt(x)+.030) for x in np.linspace(lead,end,12)]
    rail=.125 if not truck else .16;start=r0-.10 if not truck else 1.70
    b=[(x,top(x)-rail) for x in np.linspace(end+(.30 if name=='sedan' else .10 if not truck else 0),start,14)]
    dlo=rounded([p for p in a+b],.035)
    S.line(sv(dlo+[dlo[0]]),*CHROME,w=3.4 if name!='truck' else 0.1);S.poly(sv(dlo),*GLASS)
    posts=dict(sedan=[-.20,-1.05],suv=[-.10,-1.02],van=[.38,-.62,-1.48],truck=[])[name]
    for i,x in enumerate(posts):S.poly(sv([(x-.035,belt(x)),(x+.045,belt(x)),(x+.02,top(x)-.08),(x-.05,top(x)-.08)]),(10,10,11),(0,60,0))
    # A pale band of reflected sky inside the glass.
    # Doors: seams, handles, lower crease.
    doors=dict(sedan=[(.86,-.17),(-.17,-1.20)],suv=[(.90,-.06),(-.06,-1.14)],van=[(1.22,.40),(.40,-.62),(-.62,-1.60)],truck=[(1.92,1.0)])[name];low=zb+.12
    for i,(u,v) in enumerate(doors):
        cut=t['wheels'][1]+t['arch']+.03
        back=[(v,belt(v)+.02),(v,.62)]+([(v+.10,.47),(v+.20,low)] if v<cut and not truck and i==len(doors)-1 else [(v,low)])
        front=[(u,belt(u)+.0),(u+.02,.60),(u,low)]
        S.line(sv(front),*SEAM);S.line(sv(back),*SEAM);S.line(sv([front[-1],back[-1]]),*SEAM)
        hx=v+.20;hy=belt(hx)-.115;S.poly(sv(rounded([(hx-.10,hy),(hx+.10,hy),(hx+.10,hy+.036),(hx-.10,hy+.036)],.015)),(120,120,122),(170,0,0));S.poly(sv([(hx-.095,hy+.016),(hx+.095,hy+.016),(hx+.095,hy+.034),(hx-.095,hy+.034)]),(236,238,240),(200,40,0))
    if not truck:
        for x in np.linspace(1.98,-2.0,26):pass
        S.line(sv([(x,zb+.27+.02*math.sin(x)) for x in np.linspace(1.0,-1.0,12)]),*SHADOW,w=2.2)
        S.line(sv([(x,belt(x)-.165) for x in np.linspace(1.75,-1.95,20)]),(205,205,205),(235,0,0),w=1.8)
        # Bumper seams, filler door.
        S.line(sv([(1.90,belt(1.9)-.10),(1.86,.60),(1.87,.46)]),*SEAM);S.line(sv([(-1.90,.80),(-1.88,.60),(-1.86,.46)]),*SEAM)
        S.line(sv(rounded([(-1.62,.80),(-1.80,.80),(-1.80,.94),(-1.62,.94)],.04)),*SEAM,w=1.1)
    # Lamps where they wrap round the corners.
    hy=dict(sedan=.665,suv=.775,van=.80,truck=.80)[name]
    if not truck:
        S.poly(sv(rounded([(2.32,hy-.045),(2.32,hy+.075),(1.93,hy+.135),(2.02,hy+.02)],.02)),(38,42,46),(0,220,0));S.line(sv([(2.30,hy+.045),(1.98,hy+.11)]),*HEAD,w=4)
        ty=dict(sedan=.86,suv=.93,van=.98)[name];S.poly(sv(rounded([(-2.32,ty-.07),(-2.32,ty+.08),(-1.96,ty+.075),(-2.04,ty-.045)],.02)),*TAIL);S.line(sv([(-2.30,ty+.03),(-2.0,ty+.035)]),(255,60,50),(0,60,255),w=5)
    # Top view: hood seams, windscreen, roof, rear window.
    if not truck:
        hood=[(2.17,0),(2.12,.44),(1.92,.68),(1.4,.735),(cowl+.10,.70)];S.line(tv(hood)[::1],*SEAM);S.line(tv([(x,-z) for x,z in hood]),*SEAM)
        for s in(-1,1):S.line(tv([(cowl+.10,s*.42),(2.02,s*.30)]),(214,214,214),(235,0,0),w=2)
    base,upper=(cowl-.02,r0+.04) if not truck else (2.20,1.80)
    ws=[(base,-wt(base)+.015),(base+.03,0),(base,wt(base)-.015),(upper,wt(upper)-.045),(upper-.03,0),(upper,-wt(upper)+.045)]
    S.poly(tv(rounded(ws,.05)),(9,9,10),(0,70,0));k=.045;S.poly(tv(rounded([(base-k,-wt(base)+.075),(base-k+.03,0),(base-k,wt(base)-.075),(upper+k,wt(upper)-.10),(upper+k-.03,0),(upper+k,-wt(upper)+.10)],.05)),*GLASS)
    S.line(tv([(base+.0,-.60),(base-.09,-.02)]),(5,5,5),(0,0,0),w=3);S.line(tv([(base+.0,.05),(base-.09,.58)]),(5,5,5),(0,0,0),w=3)
    if name=='sedan':
        a,b=r1-.05,t['tail']-.02;S.poly(tv(rounded([(a,-wt(a)+.05),(a,wt(a)-.05),(b,wt(b)-.05),(b,-wt(b)+.05)],.05)),*GLASS);S.line(tv([(-1.80,-.60),(-2.22,-.58)]),*SEAM);S.line(tv([(-1.80,.60),(-2.22,.58)]),*SEAM)
        for j in range(5):x=a-.12-j*.09;S.line(tv([(x,-.42),(x,.42)]),(34,30,28),(0,235,0),w=.8)
    if name in('suv','sedan'):S.poly(tv(rounded([(r0-.22,-.40),(r0-.22,.40),(r0-1.0,.40),(r0-1.0,-.40)],.05)),(12,14,16),(0,210,0))
    if name in('suv','van'):
        for s in(-1,1):S.line(tv([(r0-.2,s*.545),(r1+.1,s*.53)]),(30,30,32),(0,60,0),w=5)
    # Front.
    F=lambda pts:[front_uv(z,y,FRONT) for z,y in pts];both=lambda pts,*q,**k:(S.poly(F(rounded(pts,.02)),*q),S.poly(F(rounded([(-z,y) for z,y in pts],.02)),*q))
    if truck:
        S.poly(F(rounded([(-.80,1.245),(.80,1.245),(.70,1.90),(-.70,1.90)],.06)),*GLASS);S.poly(F([(-.78,.93),(.78,.93),(.78,1.12),(-.78,1.12)]),(30,32,34),(0,40,0));S.poly(F([(-.95,.0),(.95,.0),(.95,.62),(-.95,.62)]),(34,35,37),(0,0,0))
        both([(.52,.70),(.86,.70),(.86,.86),(.52,.86)],*HEAD);both([(.87,.70),(.92,.70),(.92,.86),(.87,.86)],*AMBER);S.poly(F([(-.45,.70),(.45,.70),(.45,.86),(-.45,.86)]),(20,20,22),(0,40,0));S.line(F([(-.70,1.26),(0,1.36)]),(5,5,5),(0,0,0),w=3);S.line(F([(.02,1.26),(.70,1.36)]),(5,5,5),(0,0,0),w=3)
    else:
        S.poly(F(rounded([(-.50,zb+.10),(.50,zb+.10),(.56,zb+.02),(-.56,zb+.02)],.02)),*BLACK);S.poly(F([(-1,0),(1,0),(1,zb+.05),(-1,zb+.05)]),*BLACK)
        gy=hy-.03;wideg=dict(sedan=.50,suv=.52,van=.50)[name];lowg=dict(sedan=.30,suv=.36,van=.34)[name]
        S.poly(F(rounded([(-wideg+.05,lowg),(wideg-.05,lowg),(wideg,gy),(wideg-.04,gy+.035),(-wideg+.04,gy+.035),(-wideg,gy)],.04)),(17,18,20),(0,50,0))
        for j in range(9):y=lowg+.03+j*(gy-lowg)/9;S.line(F([(-wideg+.05,y),(wideg-.05,y)]),(74,78,82),(0,90,0),w=1.4)
        S.line(F([(-wideg+.03,gy+.03),(wideg-.03,gy+.03)]),*CHROME,w=2.6);S.disc(*front_uv(0,gy-.01,FRONT),9,*CHROME)
        both([(wideg+.02,hy-.05),(.90,hy-.035),(.90,hy+.09),(wideg-.02,hy+.045)],(30,34,38),(0,230,0));both([(wideg+.03,hy+.022),(.90,hy+.06),(.90,hy+.082),(wideg+.0,hy+.040)],*HEAD)
        for s in(-1,1):
            for q in(.62,.74):S.disc(*front_uv(s*q,hy-.0,FRONT),8,(150,160,170),(0,140,190))
        both([(.62,lowg-.02),(.84,lowg+.02),(.82,lowg+.13),(.66,lowg+.10)],(20,21,23),(0,40,0))
    # Rear.
    G=lambda pts:[front_uv(z,y,REAR) for z,y in pts];two=lambda pts,*q:(S.poly(G(rounded(pts,.02)),*q),S.poly(G(rounded([(-z,y) for z,y in pts],.02)),*q))
    if not truck:
        S.poly(G([(-1,0),(1,0),(1,zb+.10),(-1,zb+.10)]),*BLACK);S.poly(G(rounded([(-.60,zb+.0),(.60,zb+.0),(.52,zb+.17),(-.52,zb+.17)],.03)),(22,22,24),(0,0,0))
        two([(.36,ty-.055),(.88,ty-.075),(.90,ty+.075),(.36,ty+.045)],*TAIL);S.poly(G([(-.37,ty-.02),(.37,ty-.02),(.37,ty+.018),(-.37,ty+.018)]),(120,8,10),(0,60,190));S.line(G([(-.86,ty+.01),(.86,ty+.01)]),(255,58,48),(0,50,255),w=4);two([(.78,ty-.055),(.88,ty-.06),(.88,ty-.02),(.78,ty-.02)],*AMBER)
        S.line(G([(-.80,ty-.12),(-.74,.62),(.74,.62),(.80,ty-.12)]),*SEAM);S.poly(G(rounded([(-.27,.60),(.27,.60),(.27,.76),(-.27,.76)],.02)),(228,228,228),(235,0,0));S.disc(*front_uv(0,ty+.075 if name=='sedan' else ty+.08,REAR),7,*CHROME)
        if name!='sedan':
            h=dict(suv=(1.13,1.50,.66,.56),van=(1.09,1.62,.70,.61))[name];S.poly(G(rounded([(-h[2],h[0]),(h[2],h[0]),(h[3],h[1]),(-h[3],h[1])],.07)),*GLASS);S.line(G([(0,h[0]+.02),(.34,h[0]+.10)]),(5,5,5),(0,0,0),w=2.6);S.line(G([(-.40,h[1]+.055),(.40,h[1]+.055)]),(120,10,12),(0,40,180),w=3)
        two([(.58,zb+.19),(.76,zb+.19),(.76,zb+.225),(.58,zb+.225)],(150,16,16),(0,60,60))
    if truck:
        # Aluminium box: ribs, a reflective strip and a rusty sill; rear doors with bars and lamps.
        x0,y0,w,h=CRATE;S.poly([(x0,y0),(x0+w,y0),(x0+w,y0+h),(x0,y0+h)],(206,210,212),(0,36,0))
        for j in range(1,14):x=x0+4+j*28;S.line([(x,y0+6),(x,y0+h-12)],(172,177,180),(0,40,0),w=2);S.line([(x+2,y0+6),(x+2,y0+h-12)],(226,229,230),(0,40,0),w=1.4)
        for y,c in((y0+7,(150,154,157)),(y0+h-9,(120,122,124))):S.line([(x0,y),(x0+w,y)],c,(0,40,0),w=5)
        for j in range(15):S.poly([(x0+6+j*27,y0+h-24),(x0+19+j*27,y0+h-24),(x0+19+j*27,y0+h-17),(x0+6+j*27,y0+h-17)],(196,40,34) if j%2 else (236,236,232),(0,60,0))
        x0,y0,w,h=DOORS;S.poly([(x0,y0),(x0+w,y0),(x0+w,y0+h),(x0,y0+h)],(198,202,204),(0,36,0));S.line([(x0+w/2,y0+6),(x0+w/2,y0+h-22)],(60,62,64),(0,0,0),w=2.4)
        for q in(.34,.66):S.line([(x0+w*q,y0+8),(x0+w*q,y0+h-24)],(140,144,147),(0,120,0),w=3);S.poly([(x0+w*q-8,y0+h*.6),(x0+w*q+8,y0+h*.6),(x0+w*q+8,y0+h*.6+5),(x0+w*q-8,y0+h*.6+5)],(90,93,96),(0,90,0))
        for q in(.04,.96):
            for j in range(4):S.poly([(x0+w*q-6,y0+22+j*42),(x0+w*q+6,y0+22+j*42),(x0+w*q+6,y0+28+j*42),(x0+w*q-6,y0+28+j*42)],(130,134,137),(0,60,0))
        S.poly([(x0,y0+h-20),(x0+w,y0+h-20),(x0+w,y0+h),(x0,y0+h)],(40,41,43),(0,0,0))
        for q in(.10,.80):S.poly([(x0+w*q,y0+h-17),(x0+w*(q+.10),y0+h-17),(x0+w*(q+.10),y0+h-5),(x0+w*q,y0+h-5)],*TAIL)
        S.poly([(x0+w*.38,y0+h-18),(x0+w*.62,y0+h-18),(x0+w*.62,y0+h-4),(x0+w*.38,y0+h-4)],(228,200,40),(0,20,0))
    # Wheel: tyre, five double spokes, hub.
    cx,cy=WHEEL[0]+108,WHEEL[1]+108;R=105;S.poly([(WHEEL[0]-4,WHEEL[1]-4),(TW,WHEEL[1]-4),(TW,WHEEL[1]+400),(WHEEL[0]-4,WHEEL[1]+400)],(17,17,18),(0,0,0));S.disc(cx,cy,R,(17,17,18),(0,0,0));S.disc(cx,cy,R*.66,(172,176,180),(0,150,0));S.disc(cx,cy,R*.61,(14,14,16),(0,0,0))
    n=7 if name=='suv' else 5 if name!='truck' else 9
    for i in range(n):
        a=i*2*math.pi/n+.3
        for d in((-.13,.13) if n==5 else (0,)):
            u=[(cx+R*.60*math.cos(a+d+e),cy+R*.60*math.sin(a+d+e)) for e in(-.075,.075)]+[(cx+R*.14*math.cos(a+e),cy+R*.14*math.sin(a+e)) for e in(.5,-.5)];S.poly(u,(182,186,190),(0,140,0))
    S.disc(cx,cy,R*.17,(150,154,158),(0,130,0));S.disc(cx,cy,R*.075,(30,32,34),(0,60,0))
    for i in range(5):a=i*2*math.pi/5;S.disc(cx+R*.115*math.cos(a),cy+R*.115*math.sin(a),2.2,(40,40,42),(0,0,0))
    return S.save()
def export(done):
    """data/cars/cars.bin: gzipped header and vertices of 16 bytes (place in
    the bounding box, part, shade, normal, texture position); two pictures."""
    W,H=TW*2,TH*2;colour=Image.new('RGB',(W,H));mask=Image.new('RGB',(W,H));head=dict(size=[W,H],kinds=[]);blob=bytearray()
    for i,(name,(lods,c,m)) in enumerate(done.items()):
        ox,oy=(i%2)*TW,(i//2)*TH;colour.paste(c,(ox,oy));mask.paste(m,(ox,oy));t=TYPES[name];P=lods[0][0];lo,hi=P.min(0)-.01,P.max(0)+.01;k=dict(id=name,lo=lo.round(4).tolist(),hi=hi.round(4).tolist(),wheels=[round(x,4) for x in t['at']],r=t['r'],lods=[])
        # Where the number plates sit: the furthest point of the body at plate height.
        for y,front in((dict(sedan=.40,suv=.46,van=.44,truck=.50)[name],1),(.68 if name!='truck' else .985,-1)):
            q=P[(abs(P[:,1]-y)<.14)&(abs(P[:,2])<.5)];x=q[:,0].max() if front>0 else q[:,0].min();k.setdefault('plates',[]).append([round(float(x),3),y])
        for V,N,U,K,A,I in lods:
            n=len(V);rec=np.zeros(n,dtype=[('p','<u2',3),('k','u1'),('a','u1'),('n','i1',3),('_','u1'),('t','<u2',2)])
            rec['p']=np.round((V-lo)/(hi-lo)*65535);rec['k']=K;rec['a']=np.round(A*255);rec['n']=np.round(N/np.linalg.norm(N,axis=1,keepdims=True)*127);rec['t']=np.round((U+(ox,oy))/(W,H)*65535)
            while len(blob)%4:blob+=b'\0'
            v=len(blob);blob+=rec.tobytes()
            while len(blob)%4:blob+=b'\0'
            j=len(blob);blob+=I.astype('<u2').tobytes();k['lods'].append(dict(count=n,verts=v,index=j,tris=len(I)//3))
        head['kinds'].append(k)
    h=json.dumps(head,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
    raw=len(h).to_bytes(4,'little')+h+bytes(blob);open(DST+'/cars.bin','wb').write(gzip.compress(raw,9,mtime=0))
    colour.save(DST+'/cars.webp',quality=90,method=6);mask.resize((TW,TH),Image.LANCZOS).save(DST+'/cars-mask.webp',quality=88,method=6)
    print({f:os.path.getsize(DST+'/'+f) for f in sorted(os.listdir(DST))})
if __name__=='__main__':
    done={}
    for name in TYPES:
        lods=build(name);c,m=paint(name);c.save(f'{OUT}/{name}-colour.png');m.save(f'{OUT}/{name}-mask.png');done[name]=(lods,c,m);print(name,[(len(l[0]),len(l[5])//3) for l in lods],'size',np.ptp(lods[0][0],axis=0).round(2))
    pickle.dump({k:v[0] for k,v in done.items()},open(OUT+'/cars.pkl','wb'));export(done)
