from base import *
from scipy.interpolate import RBFInterpolator
import struct
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
N0=normais(V)
# z de cada ponto do rosto no JOHN (mapa de profundidade de frente)
s=3000;W=int(.22*s);H=int(.34*s);P=np.stack([(V[:,0]+.11)*s,(topo+.01-V[:,1])*s],1)
dep,ok,_=raster(P,V[:,2:3],W,H,V[:,2]);dep=dep[...,0];dep[~ok]=np.nan
def zde(p):
    x=np.clip(((p[:,0]+.11)*s).astype(int),2,W-3);y=np.clip(((topo+.01-p[:,1])*s).astype(int),2,H-3)
    return np.array([np.nanmax(dep[b-2:b+3,a-2:a+3]) if np.isfinite(dep[b-2:b+3,a-2:a+3]).any() else np.nan for a,b in zip(x,y)])
Bz=zde(B);ruim=~np.isfinite(Bz);Bz[ruim]=0;B3=np.c_[B,Bz]
# par espelhado de cada ponto
esp=np.array([np.argmin(np.hypot(B[:,0]+p[0]-2*B[[1,152,168,10],0].mean(),B[:,1]-p[1])) for p in B])
# pontos da foto de frente -> metros (semelhança), eixo no meio, metade da assimetria
F=np.array(M['frente_spfc'])[:468,:2];F=np.c_[F[:,0],-F[:,1]]
EST=[33,133,362,263,168,6,1,2,61,291,152,172,397,234,454,105,334]
def semel(A,C):
    a,c=A.mean(0),C.mean(0);A0,C0=A-a,C-c;u,d,v=np.linalg.svd(C0.T@A0);D=np.diag([1,np.sign(np.linalg.det(u@v))]);R=u@D@v;k=(d*np.diag(D)).sum()/(A0**2).sum();return lambda X:(k*(R@(X-a).T)).T+c
Bs=.5*(B+np.c_[-B[esp,0]+2*B[[1,152,168,10],0].mean(),B[esp,1]])
X=semel(F[EST],Bs[EST])(F);cx=X[[168,6,1,2,152],0].mean()
Xs=.5*(X+np.c_[2*cx-X[esp,0],X[esp,1]]);ALVO=.35*X+.65*Xs
ALVO[:,0]+=B[[1,152,168,10],0].mean()-cx
for n,i,j in(('largura zigoma',234,454),('mandibula',172,397),('olhos fora',33,263),('olhos dentro',133,362),('boca',61,291),('nariz',129,358)): print(n,round((B[j,0]-B[i,0])*1e3,1),'->',round((ALVO[j,0]-ALVO[i,0])*1e3,1))
for n,i,j in(('sobrancelha-queixo',105,152),('násio-nariz',168,1),('nariz-boca',2,13),('boca-queixo',14,152)): print(n,round((B[i,1]-B[j,1])*1e3,1),'->',round((ALVO[i,1]-ALVO[j,1])*1e3,1))
# perfil: silhueta da foto, por altura. pontos-chave (linha px) <-> altura no alvo
sil=np.load('out/sil.npy').astype(float);sil=cv2.GaussianBlur(sil.reshape(-1,1),(1,9),0).ravel()
yM=lambda i:ALVO[i,1]
CH=[(556,yM(168)-.002),(680,yM(1)+.004),(742,yM(2)),(808,yM(0)+.001),(824,(yM(13)+yM(14))/2),(845,yM(17)+.004),(897,yM(18) if False else (yM(17)*.55+yM(152)*.45)),(996,yM(152))]
px=np.array([c[0] for c in CH],float);ym=np.array([c[1] for c in CH])
k,b=np.polyfit(px,ym,1);print('escala perfil m/px',-k,'resíduo mm',np.round((ym-(k*px+b))*1e3,1));esc=-k
lin=lambda y:np.interp(-y,-ym,px)
def zfoto(y): return -esc*sil[np.clip(np.round(lin(y)).astype(int),0,len(sil)-1)]
meio=lambda y:np.array([np.nanmax(dep[int((topo+.01-v)*s),int(.106*s):int(.114*s)]) for v in y])
# ancora de profundidade: mesma média de násio, base do nariz e queixo
yc=np.array([yM(168)-.002,yM(2),yM(0),yM(152)+.018]);yb=np.array([B[168,1]-.002,B[2,1],B[0,1],B[152,1]+.018])
pit=np.polyfit(yc,meio(yb)-zfoto(yc),1);off=lambda y:np.polyval(pit,y);print('inclinacao graus',np.degrees(np.arctan(pit[0])))
ys=np.linspace(yM(168)-.002,yM(152)+.006,60)
# altura correspondente no JOHN (pelos mesmos marcos)
ida=[168,6,195,1,2,0,13,17,200,152];oA=np.argsort(ALVO[ida,1]);yJ=lambda y:np.interp(y,ALVO[ida,1][oA],B[ida,1][oA])
DZ=zfoto(ys)+off(ys)-meio(yJ(ys));print('dz perfil mm',[(round(float(y-ys[-1])*1e3),round(float(d)*1e3,1)) for y,d in list(zip(ys,DZ))[::5]])
dzy=lambda y:np.interp(y,ys[::-1],DZ[::-1])
# deslocamento dos pontos
D=np.zeros((468,3));D[:,:2]=ALVO-B
ax=np.abs(ALVO[:,0]-B[[1,152,168,10],0].mean());nz=sm(yM(2)-.004,yM(2)+.004,ALVO[:,1])*(1-sm(yM(168)-.004,yM(168)+.01,ALVO[:,1]))
larg=np.where(nz>.5,.020,.040);D[:,2]=dzy(ALVO[:,1])*(1-sm(.1,1,ax/larg))
# âncoras: pescoço parado; crânio segue a largura; orelha e atrás vão um pouco pra trás
REC=.009
C=[B3[~ruim]];DD=[D[~ruim]]
uni=np.unique(chave,return_index=True)[1]
kx=(ALVO[454,0]-ALVO[234,0])/(B[454,0]-B[234,0])
for i in uni:
    v=V[i]
    if v[1]<topo-.275: C.append(v[None]);DD.append(np.zeros((1,3)))
    elif v[2]<.012 and v[1]>topo-.215: 
        C.append(v[None]);DD.append(np.array([[v[0]*(kx-1)*.8,0,-REC*sm(-.11,-.05,v[2])]]))
C=np.vstack(C);DD=np.vstack(DD);_,u=np.unique(np.round(C,4),axis=0,return_index=True);C,DD=C[u],DD[u]
f=RBFInterpolator(C,DD,kernel='linear',smoothing=2e-3)
nova=V+f(V)*sm(topo-.335,topo-.25,V[:,1])[:,None]
# ---- acerto fino (v17): perfil encostado na silhueta da foto e boca na altura certa (régua de 468 pontos)
def silh(P):
    x=(off(yM(168))-P[:,2])/esc;y=(P[:,1]-b)/k;m=np.zeros((len(sil),900),np.uint8)
    for t in T: cv2.fillConvexPoly(m,np.stack([x[t],y[t]],1).round().astype(np.int32),255)
    return np.argmax(m>0,1).astype(float)
cxm=B[[1,152,168,10],0].mean();yb_=B[[61,291],1].mean();yn_=B[2,1]
def sobe(P):
    r=np.hypot((P[:,0]-cxm)/.040,(P[:,1]-yb_)/.024);q=np.hypot((P[:,0]-cxm)/.026,(P[:,1]-yn_)/.014);w=np.maximum(.0024*sm(1.,.45,r),.0011*sm(1.,.4,q))*(P[:,2]>.03);P=P.copy();P[:,1]+=w;return P
nova=sobe(nova)
silb=cv2.GaussianBlur(sil.reshape(-1,1),(1,7),0).ravel()
for _ in range(5):
    d=(silh(nova)-silb)*esc;d[:560]=0;d[985:]=0;d*=1-sm(700,716,np.arange(len(d)))*(1-sm(752,770,np.arange(len(d))));d=cv2.GaussianBlur(d.reshape(-1,1),(1,13),0).ravel()
    ln=np.clip((nova[:,1]-b)/k,0,len(d)-1);dv=np.interp(ln,np.arange(len(d)),d);nariz_=sm(700,680,np.abs(ln-640)+640-0*ln) if False else (ln<745)
    lg=np.where(nariz_,np.interp(ln,[560,640,700,745],[.010,.013,.019,.022]),.034);nova[:,2]+=np.clip(dv,-.005,.005)*np.exp(-((nova[:,0]-cxm)/lg)**2*1.2)*(nova[:,2]>.02)
d=(silh(nova)-silb);print('perfil: erro px por altura',[(y,round(d[y],1)) for y in range(560,1000,40)],'mm medio',np.abs(d[560:985]).mean()*esc*1e3)
print('max desloc mm',np.abs(nova-V).max(0)*1e3)
# espaço do corpo
b_=open('C:/projetors-dev/olefootv-11/public/partida3d/comprado/jogador01.glb','rb').read();n_=struct.unpack_from('<I',b_,12)[0];J=json.loads(b_[20:20+n_]);bc=b_[28+n_:]
pr=[p for m in J['meshes'] for p in m['primitives'] if J['materials'][p['material']]['name']=='comprado_cabeca'][0];ac=J['accessors'][pr['attributes']['POSITION']];bv=J['bufferViews'][ac['bufferView']]
Q=np.frombuffer(bc,'<f4',ac['count']*3,bv.get('byteOffset',0)+ac.get('byteOffset',0)).reshape(-1,3)
AF=[np.polyfit(V[:,k],Q[:,k],1) for k in range(3)];print('resíduo espaço',max(np.abs(np.polyval(AF[k],V[:,k])-Q[:,k]).max() for k in range(3)))
corpo=lambda P:np.stack([np.polyval(AF[k],P[:,k]) for k in range(3)],1)
np.savez('out/forma.npz',nova=nova,ALVO=ALVO,B3=B3,AF=np.array(AF))
import os
def grava(d,P):
    os.makedirs(d,exist_ok=True);P=corpo(P);P.astype('<f4').tofile(d+'/forma.bin');normais(P).astype('<f4').tofile(d+'/normal.bin')
grava('www/v/novo',nova)
Fh=np.array(M['frente'])[:468,:2];fh=semel(np.c_[Fh[EST,0],-Fh[EST,1]],Bs[EST]);t0=fh(np.array([[0.,0.],[1,0],[0,-1]]))
np.savez('out/vistas.npz',fO=t0[0],fX=t0[1]-t0[0],fY=t0[2]-t0[0],cx=cx-B[[1,152,168,10],0].mean(),pk=k,pb=b,pesc=esc,poff=off(yM(168)))
print('vistas',t0,'perfil y=',k,b,'off',off(yM(168)))
