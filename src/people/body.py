"""MakeHuman body, clothes and rig as numpy arrays (metres, Y up, facing +Z)."""
import json, os, struct
import numpy as np
# Folder with the source material, see build.py.
SOURCES=os.environ.get('PEOPLE_SOURCES','work/sources')+'/'
H=SOURCES+'HumanGenWeb/data/'
M=SOURCES+'mpfb2/src/mpfb/data/'
info=json.load(open(H+'mesh.json'))
raw=open(H+'mesh.bin','rb').read()
o=0
def take(t,n):
    global o
    a=np.frombuffer(raw,t,n,o);o+=a.nbytes;return a
BASE=take('<f4',info['vertexCount']*3).reshape(-1,3).astype(float)
RVMAP=take('<u4',info['renderCount']).astype(int)
RVUV=take('<f4',info['renderCount']*2).reshape(-1,2)
QUADS=take('<u4',info['quadCornerCount']).astype(int).reshape(-1,4)
META=json.load(open(H+'targets.json'))
MACROS=['gender','age','muscle','weight','proportions','height','cupsize','firmness']
def interp(k,v):
    out=[]
    for p in META['macro'][k]['parts'] if 'parts' in META['macro'][k] else META['macro'][k]:
        if p['lowest']<v<p['highest']:
            f=(v-p['lowest'])/(p['highest']-p['lowest'])
            if p['low']:out.append((p['low'],1-f))
            if p['high']:out.append((p['high'],f))
    return out
def stack(m,race):
    c={k:interp(k,m.get(k,.5)) for k in MACROS};out=[]
    for r,rw in race.items():
        for a,aw in c['age']:
            for g,gw in c['gender']:out.append((f'macrodetails/{r}-{g}-{a}',rw*aw*gw))
    for g,gw in c['gender']:
        for a,aw in c['age']:
            for mu,mw in c['muscle']:
                for w,ww in c['weight']:
                    b=f'{g}-{a}-{mu}-{w}';bw=gw*aw*mw*ww
                    out.append((f'macrodetails/universal-{b}',bw))
                    for h,hw in c['height']:out.append((f'macrodetails/height/{b}-{h}',bw*hw))
                    for p,pw in c['proportions']:out.append((f'macrodetails/proportions/{b}-{p}',bw*pw))
                    if g=='female':
                        for cu,cw in c['cupsize']:
                            for f,fw in c['firmness']:
                                if (cu,f)!=('averagecup','averagefirmness'):out.append((f'breast/{b}-{cu}-{f}',aw*mw*ww*cw*fw))
    return [(n,w) for n,w in out if w>.01]
def target(n):
    b=open(H+'targets/'+n+'.bin','rb').read();k=struct.unpack('<I',b[:4])[0]
    return np.frombuffer(b,'<u2',k,4).astype(int),np.frombuffer(b,'<i2',k*3,4+2*k).reshape(-1,3)*.001
def body(macro,race={'asian':1.},details=()):
    v=BASE.copy()
    for n,w in stack(macro,race)+list(details):
        i,d=target(n);v[i]+=d*w
    return v*.1
def proxy(kind,name,v):
    """-> dict(pos per fit vertex, map, uv, quads, hide, fit)"""
    p=json.load(open(H+('eye.json' if kind=='eyes' else f'proxies/{kind}/{name}.json')))
    f=np.array(p['fit'],float);i=f[:,:3].astype(int);w=f[:,3:6];off=f[:,6:9]
    s=np.ones(3)
    for k,ax in enumerate('xyz'):
        if ax in p['scale']:
            a,b,ref=p['scale'][ax];s[k]=abs(v[a][k]-v[b][k])/ref
    pos=(v[i]*w[:,:,None]).sum(1)+off*s
    return dict(pos=pos,map=np.array(p['map']),uv=np.array(p['uv']).reshape(-1,2),quads=np.array(p['quads']).reshape(-1,4),
        hide=p.get('hide',[]),fi=i,fw=w)
VG=json.load(open(M+'mesh_metadata/basemesh_vertex_groups.json'))
def rig(v,name='cmu_mb'):
    r=json.load(open(M+f'rigs/standard/rig.{name}.json'))
    def at(s):
        if s['strategy']=='CUBE':
            a,b=VG[s['cube_name']][0];return v[a:b+1].mean(0)
        if s['strategy']=='MEAN':return v[s['vertex_indices']].mean(0)
        if s['strategy']=='VERTEX':return v[s['vertex_index']]
        raise ValueError(s)
    order=[]
    def visit(n):
        if n in order:return
        if r[n]['parent']:visit(r[n]['parent'])
        order.append(n)
    for n in r:visit(n)
    W=np.zeros((len(v),len(order)))
    for n,l in json.load(open(M+f'rigs/standard/weights.{name}.json'))['weights'].items():
        if n not in order:continue
        for i,w in l:W[i,order.index(n)]=w
    return dict(names=order,parent=[order.index(r[n]['parent']) if r[n]['parent'] else -1 for n in order],
        head=np.array([at(r[n]['head']) for n in order]),tail=np.array([at(r[n]['tail']) for n in order]),w=W)
