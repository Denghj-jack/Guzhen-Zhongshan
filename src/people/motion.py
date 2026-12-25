"""CMU mocap: read a BVH file, cut a loop, retarget to a MakeHuman body."""
import numpy as np
def rot(ax,a):
    c,s=np.cos(a),np.sin(a);z=np.zeros_like(a);o=np.ones_like(a)
    m={'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[ax]
    return np.stack(m,-1).reshape(a.shape+(3,3))
def bvh(path):
    names,parent,off,chan=[],[],[],[];st=[];L=open(path).read().split('\n');i=0;end=False
    ends={}
    while not L[i].startswith('MOTION'):
        t=L[i].split();i+=1
        if not t:continue
        if t[0] in('ROOT','JOINT'):names.append(t[1]);parent.append(st[-1] if st else -1);st.append(len(names)-1);chan.append([]);off.append(None)
        elif t[0]=='End':st.append(-9)
        elif t[0]=='OFFSET':
            v=[float(x) for x in t[1:4]]
            if st[-1]==-9:ends[st[-2]]=v
            else:off[st[-1]]=v
        elif t[0]=='CHANNELS':chan[st[-1]]=t[2:]
        elif t[0]=='}':st.pop()
    n=int(L[i+1].split()[1]);D=np.array([[float(x) for x in l.split()] for l in L[i+3:i+3+n]])
    k=0;R=np.zeros((n,len(names),3,3));T=None
    for j,c in enumerate(chan):
        r=np.broadcast_to(np.eye(3),(n,3,3))
        for ch in c:
            if ch.endswith('position'):
                if j==0:
                    if T is None:T=np.zeros((n,3))
                    T[:,'XYZ'.index(ch[0])]=D[:,k]
            else:r=r@rot(ch[0],np.radians(D[:,k]))
            k+=1
        R[:,j]=r if parent[j]<0 else R[:,parent[j]]@r
    return dict(names=names,parent=parent,off=np.array(off),ends=ends,R=R,T=T,n=n)
def positions(b):
    P=np.zeros((b['n'],len(b['names']),3))
    for j,p in enumerate(b['parent']):
        P[:,j]=b['T'] if p<0 else P[:,p]+(b['R'][:,p]@b['off'][j])
    return P
def facing(b):
    # heading from hips: +Z of the hip frame projected on the ground
    f=b['R'][:,0]@np.array([0,0,1.]);return np.unwrap(np.arctan2(f[:,0],f[:,2]))
def loop(b,lo,hi,start=0,stop=None,frames=32,cyclic=True):
    """Best loop length in [lo,hi] frames (120 fps): the pair with the closest pose."""
    stop=stop or b['n'];P=positions(b);h=facing(b)
    # Express the pose relative to the hips and heading.
    Q=P-P[:,:1];c,s=np.cos(-h),np.sin(-h)
    X=np.stack([Q[...,0]*c[:,None]+Q[...,2]*s[:,None],Q[...,1],-Q[...,0]*s[:,None]+Q[...,2]*c[:,None]],-1)
    V=np.gradient(X,axis=0)*12
    F=np.concatenate([X,V],-1).reshape(b['n'],-1);best=(1e9,0,0)
    for L in range(lo,hi+1,2):
        for i in range(start,stop-L-1,3):
            e=np.linalg.norm(F[i]-F[i+L])
            if e<best[0]:best=(e,i,L)
    return best
def quat(R):
    q=np.empty(R.shape[:-2]+(4,));m=R
    t=np.stack([1+m[...,0,0]-m[...,1,1]-m[...,2,2],1-m[...,0,0]+m[...,1,1]-m[...,2,2],1-m[...,0,0]-m[...,1,1]+m[...,2,2],1+m[...,0,0]+m[...,1,1]+m[...,2,2]],-1)
    k=t.argmax(-1)
    cand=np.stack([
     np.stack([t[...,0],m[...,0,1]+m[...,1,0],m[...,0,2]+m[...,2,0],m[...,2,1]-m[...,1,2]],-1),
     np.stack([m[...,0,1]+m[...,1,0],t[...,1],m[...,1,2]+m[...,2,1],m[...,0,2]-m[...,2,0]],-1),
     np.stack([m[...,0,2]+m[...,2,0],m[...,1,2]+m[...,2,1],t[...,2],m[...,1,0]-m[...,0,1]],-1),
     np.stack([m[...,2,1]-m[...,1,2],m[...,0,2]-m[...,2,0],m[...,1,0]-m[...,0,1],t[...,3]],-1)],-2)
    q=np.take_along_axis(cand,k[...,None,None].repeat(4,-1),-2)[...,0,:]
    return q/np.linalg.norm(q,axis=-1,keepdims=True)
def mat(q):
    x,y,z,w=np.moveaxis(q,-1,0)
    return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(q.shape[:-1]+(3,3))
def slerp(a,b,t):
    d=(a*b).sum(-1,keepdims=True);b=np.where(d<0,-b,b);q=a*(1-t)+b*t
    return q/np.linalg.norm(q,axis=-1,keepdims=True)
def cut(b,i,L,frames,blend,travel=True):
    """Global rotations and hip motion for a seamless loop, heading along +Z."""
    q=quat(b['R']);h=facing(b);T=b['T'].copy()
    seg=slice(i,i+L+1)
    # Mean direction of travel (or mean facing when standing).
    d=T[i+L]-T[i];head=np.arctan2(d[0],d[2]) if travel else h[seg].mean()
    U=rot('Y',np.array(-head))
    t=np.linspace(0,L,frames,endpoint=False);k=np.floor(t).astype(int);f=(t-k)[:,None,None]
    qs=slerp(q[i+k],q[i+k+1],f);Ts=T[i+k]*(1-f[...,0])+T[i+k+1]*f[...,0]
    if blend:
        # Crossfade the last `blend` part of the loop into what precedes its start.
        w=np.clip((t/L-(1-blend))/blend,0,1);w=(w*w*(3-2*w))
        kk=np.clip(i+k-L,0,b['n']-2)
        qp=slerp(q[kk],q[kk+1],f);Tp=T[kk]*(1-f[...,0])+T[kk+1]*f[...,0]+(T[i]-T[max(i-L,0)] if i>=L else 0)
        if i>=L:
            qs=slerp(qs,qp,w[:,None,None]);Ts=Ts*(1-w[:,None])+(T[kk]*(1-f[...,0])+T[kk+1]*f[...,0]+d)*w[:,None]
        else:  # not enough lead-in: fade towards the first frame
            qs=slerp(qs,np.broadcast_to(q[i],qs.shape),w[:,None,None]);Ts=Ts*(1-w[:,None])+(T[i]+(d if travel else 0))*w[:,None]
    R=U@mat(qs);Ts=(U@Ts[...,None])[...,0]
    lin=np.linspace(0,1,frames,endpoint=False)[:,None]*(U@d if travel else np.zeros(3))
    hip=Ts-lin;hip[:,[0,2]]-=hip[:,[0,2]].mean(0)
    return R,hip,np.linalg.norm(d[[0,2]]) if travel else 0
def align(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
CHILD={'LeftArm':'LeftForeArm','LeftForeArm':'LeftHand','LeftHand':'LeftHandFinger1','LeftUpLeg':'LeftLeg','LeftLeg':'LeftFoot','LeftFoot':'LeftToeBase'}
CHILD.update({k.replace('Left','Right'):v.replace('Left','Right') for k,v in list(CHILD.items())})
def retarget(b,R,rig):
    """Global rotations for each rig bone. R is (frames, bvh joints, 3, 3)."""
    idx={n:i for i,n in enumerate(b['names'])};out=np.zeros((len(R),len(rig['names']),3,3))
    A={}
    for j,n in enumerate(rig['names']):
        m=np.eye(3)
        if n in CHILD and CHILD[n] in idx and CHILD[n] in rig['names']:
            c=CHILD[n];off=b['off'][idx[c]]
            if n.endswith('Hand') :  # the BVH finger offset is short; follow the forearm
                off=b['off'][idx[n]]
            if np.linalg.norm(off)>1e-3:m=align(rig['head'][rig['names'].index(c)]-rig['head'][j],off)
        A[n]=m
    for n in list(A):   # hands follow the forearm's rest alignment, so the wrist keeps its shape
        if n in('LeftHand','RightHand'):A[n]=A[n.replace('Hand','ForeArm')]
        if n.startswith(('LThumb','LeftFinger','LeftHandF')):A[n]=A['LeftForeArm']
        if n.startswith(('RThumb','RightFinger','RightHandF')):A[n]=A['RightForeArm']
        if n.endswith('ToeBase'):A[n]=A[n.replace('ToeBase','Foot')]
    for j,n in enumerate(rig['names']):
        s=n
        if n.startswith(('LThumb','LeftFinger','LeftHandF')):s='LeftHand'
        if n.startswith(('RThumb','RightFinger','RightHandF')):s='RightHand'
        out[:,j]=R[:,idx[s]]@A[n]
    return out
def pose(rig,G,hip):
    """Joint positions from global rotations. hip = pelvis position per frame."""
    P=np.zeros(G.shape[:2]+(3,))
    for j,p in enumerate(rig['parent']):
        P[:,j]=hip if p<0 else P[:,p]+G[:,p]@(rig['head'][j]-rig['head'][p])
    return P
