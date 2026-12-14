import json,numpy as np,cv2
M=json.load(open('out/med.json'))
V=np.array(M['V']).reshape(-1,3);UV=np.array(M['UV']).reshape(-1,2);T=np.array(M['IX']).reshape(-1,3);topo=M['topo'];B=np.array(M['B'])[:468]
def raster(P2,attr,W,H,z=None):
    """rasteriza triângulos em P2 (px); devolve atributos interpolados; z maior vence"""
    out=np.zeros((H,W,attr.shape[1]),np.float64);zb=np.full((H,W),-1e9);ok=np.zeros((H,W),bool)
    for t in T:
        p=P2[t];x0,y0=np.floor(p.min(0)).astype(int);x1,y1=np.ceil(p.max(0)).astype(int)
        x0=max(x0-1,0);y0=max(y0-1,0);x1=min(x1+1,W-1);y1=min(y1+1,H-1)
        if x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        a,b,c=p;D=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(D)<1e-12: continue
        w0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/D;w1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/D;w2=1-w0-w1
        e=-1e-6 if z is not None else -.02
        m=(w0>=e)&(w1>=e)&(w2>=e)
        if not m.any(): continue
        W3=np.stack([w0,w1,w2],-1)
        if z is not None:
            zz=W3@z[t];m&=zz>zb[y0:y1+1,x0:x1+1];zb[y0:y1+1,x0:x1+1][m]=zz[m]
        out[y0:y1+1,x0:x1+1][m]=(W3@attr[t])[m];ok[y0:y1+1,x0:x1+1]|=m
    return out,ok,zb
chave=np.unique(np.round(V/1e-5).astype(np.int64),axis=0,return_inverse=True)[1].ravel()
def normais(P):
    f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);G=np.zeros((chave.max()+1,3))
    for k in range(3): np.add.at(G,chave[T[:,k]],f)
    N=G[chave];return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
