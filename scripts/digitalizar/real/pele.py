from base import *
import sys
from scipy.interpolate import RBFInterpolator,RegularGridInterpolator
from scipy.ndimage import gaussian_filter as gf, map_coordinates, grey_closing, median_filter
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);srgb=lambda c:(lambda c:np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055))(np.clip(c,0,1))
LUM=lambda c:c@np.array([.299,.587,.114])
le=lambda p:lin(cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB)/255.)
am=lambda I,x,y:np.stack([map_coordinates(I[...,k],[y,x],order=1,mode='nearest') for k in range(3)],-1)
Z=np.load('out/forma.npz');B3=Z['B3']
FR=le('www/f/frente_spfc.png');PE=le('www/f/perfil.png');Lf=np.array(M['frente_spfc'])[:468,:2];Lp=np.array(M['perfil'])[:468,:2]
def mapa(C,Dst,x0,x1,y0,y1,n=160,sm_=1e-9):
    f=RBFInterpolator(C,Dst,kernel='thin_plate_spline',smoothing=sm_);X=np.linspace(x0,x1,n);Y=np.linspace(y0,y1,n);G=np.stack(np.meshgrid(X,Y,indexing='ij'),-1);v=f(G.reshape(-1,2)).reshape(n,n,2);return RegularGridInterpolator((X,Y),v,bounds_error=False,fill_value=None)
# ---- frente: retificada em metros (0,16 mm/px) na planta do JOHN
PX=.00016;x0,x1,y0,y1=-.10,.10,topo-.27,topo-.02;gw=int((x1-x0)/PX);gh=int((y1-y0)/PX)
mf=mapa(B,Lf,x0,x1,y0,y1);X,Y=np.meshgrid(x0+(np.arange(gw)+.5)*PX,y1-(np.arange(gh)+.5)*PX)
q=mf(np.stack([X,Y],-1));R=am(FR,q[...,0],q[...,1])
# testa: tira os fios. acima da sobrancelha só vale a pele limpa; o resto é preenchido com pele + poro de verdade
l=LUM(R);ysb=np.interp(X,*[np.array(a) for a in zip(*sorted((B[i,0],B[i,1]) for i in(70,63,105,66,107,9,336,296,334,293,300)))]);acima=Y-ysb
eix=[70,63,105,66,107,336,296,334,293,300]
pele=np.median(R[(np.abs(X)<.05)&(np.abs(X)>.028)&(Y<B[1,1]+.012)&(Y>B[1,1]-.004)],0);lp=LUM(pele);print('pele sRGB',np.round(srgb(pele)*255))
ref=grey_closing(gf(l,1.2),size=(81,81));fio=(gf(l,1)<ref*.88)|(l<lp*.55);claro=gf(l,1)>gf(median_filter(l[::4,::4],25).repeat(4,0).repeat(4,1)[:gh,:gw],3)*1.18
zona=sm(.002,.005,acima)
ruim=((fio|claro)&(zona>0));ruim=cv2.dilate(ruim.astype(np.uint8),np.ones((9,9)))>0
ruim|=(acima>.017)
def preenche(img,mau):
    ok=(~mau).astype(float);out=None
    for s in(6,14,32,80):
        w=gf(ok,s);v=np.stack([gf(img[...,k]*ok,s) for k in range(3)],-1)/np.maximum(w,1e-6)[...,None]
        if out is None: out=v;conf=sm(.12,.4,w)
        else: out=out*conf[...,None]+v*(1-conf[...,None]);conf=np.maximum(conf,sm(.06,.3,w))
    return out
OV=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
po=np.stack([(B[OV,0]-x0)/PX,(y1-B[OV,1])/PX],1).astype(np.int32);ov=np.zeros((gh,gw),np.uint8);cv2.fillPoly(ov,[po],1);dist=cv2.distanceTransform(ov,cv2.DIST_L2,5)*PX
cheio=preenche(R,ruim|(ov==0)|(Y<B[168,1]-.02))
# poro: textura fina tirada da bochecha limpa, ladrilhada com espelho
c0=int((.040-x0)/PX);l0=int((y1-(B[1,1]+.004))/PX);t=90;rec=R[l0-t:l0+t,c0-t:c0+t];det=LUM(rec)/np.maximum(gf(LUM(rec),7),1e-4);det=np.clip(det,.8,1.2);til=np.block([[det,det[:,::-1]],[det[::-1],det[::-1,::-1]]]);poro=np.tile(til,(gh//360+1,gw//360+1))[:gh,:gw]
w=np.clip(gf(ruim.astype(float),3)*1.3,0,1)*np.maximum(zona,(acima>.02))
R2=R*(1-w[...,None])+cheio*poro[...,None]*w[...,None]
# brilho da foto: só o reflexo estourado baixa; sombra larga é aliviada pela metade
l=LUM(R2);b=np.stack([gf(R2[...,k],5) for k in range(3)],-1);lb=LUM(b);okp=(ov>0).astype(float)
bl=gf(l*okp,130)/np.maximum(gf(okp,130),1e-4);med=np.median(bl[ov>0]);g=np.clip(med/np.maximum(bl,1e-4),.7,1.5)**.55
alto=sm(1.25,2.2,l/np.maximum(bl,1e-4));R2=R2*(g*(1-.38*alto))[...,None]
cv2.imwrite('out/ret.png',(srgb(R2)[...,::-1]*255).astype(np.uint8))
# ---- texels
L=2048;N0=normais(V);at,ok,_=raster(UV*L,np.c_[V,N0],L,L);np.save('out/ok.npy',ok)
x,y,z=at[...,0],at[...,1],at[...,2];nx,nz=at[...,3],at[...,5]
u=(x-x0)/PX-.5;v=(y1-y)/PX-.5
face=np.stack([map_coordinates(R2[...,k],[v,u],order=1,mode='nearest') for k in range(3)],-1);dt=map_coordinates(dist,[v,u],order=1,mode='constant')
# ---- perfil nas duas laterais (a da direita é o espelho)
vis=np.where((B3[:,0]>.004)&(B3[:,2]>.01))[0]
EX=[((-.023,1.686),(685,525)),((-.0003,1.656),(632,630)),((-.0065,1.630),(645,745)),((.0335,1.551),(368,1000)),((.019,1.519),(430,1120)),((.004,1.590),(590,860))]
C=np.r_[np.c_[B3[vis,2],B3[vis,1]],[e[0] for e in EX]];Ds=np.r_[Lp[vis],[e[1] for e in EX]]
mp=mapa(C,Ds,-.06,.13,topo-.30,topo-.05,sm_=2e-7);q=mp(np.stack([z,y],-1));lado=am(PE,q[...,0],q[...,1])
# cor do perfil levada pra cor da frente na faixa comum (bochecha)
comum=ok&(np.abs(x)>.048)&(np.abs(x)<.06)&(y<B[1,1]+.015)&(y>B[14,1])&(nz>.3)
kc=np.median(face[comum],0)/np.median(lado[comum],0);print('ajuste perfil->frente',kc,comum.sum());lado=lado*kc
# sombra do maxilar na foto de lado: alivia (a luz do jogo já faz essa sombra)
ll=cv2.GaussianBlur(LUM(lado).astype(np.float32),(0,0),22);alvo_l=LUM(np.median(lado[comum],0));lado=lado*(1+(np.clip(alvo_l*.92/np.maximum(ll,1e-3),1,3.4)-1)*sm(B[14,1]+.004,B[14,1]-.012,y))[...,None]
# cabelo pintado da têmpora: só onde a foto de lado tem cabelo de verdade (sobrava um retângulo marrom)
from mate import mate
_pe=cv2.cvtColor(cv2.imread('www/f/perfil.png'),cv2.COLOR_BGR2RGB).astype(np.float32)/255;_mp=mate(_pe)[0]*(cv2.dilate(cv2.imread('out/cab_perfil.png',0),np.ones((15,15),np.uint8))>0);_mp=cv2.GaussianBlur(_mp.astype(np.float32),(0,0),3)
temC=map_coordinates(_mp,[q[...,1],q[...,0]],order=1,mode='nearest');# costeleta e fios da têmpora são da camada do cabelo: na pele entra só pele (senão saía em dobro e torto)
h_=sm(.06,.22,temC)*sm(B[14,1]-.004,B[14,1]+.010,y)*np.maximum(sm(.034,.016,z),sm(.054,.042,z)*sm(B[33,1]+.026,B[33,1]+.004,y))*sm(B[33,1]+.040,B[33,1]+.010,y);h_=cv2.GaussianBlur(h_.astype(np.float32),(0,0),7);h_=np.clip(h_*1.6,0,1);pcor=np.median(lado[ok&(np.abs(x)>.05)&(temC<.03)&(y>B[1,1]-.01)&(y<B[33,1])&(z>0)&(z<.05)],0)
_s=.86+.14*(LUM(lado)/np.maximum(cv2.GaussianBlur(LUM(lado).astype(np.float32),(0,0),5),1e-3)).clip(.8,1.2);lado=lado*(1-h_[...,None])+pcor*(_s*h_)[...,None]
semC=sm(.5,.2,temC)*0+1.;semC=semC*sm(-.050,-.040,z)*sm(.040,.050,np.abs(x))*sm(B[33,1]+.016,B[33,1]+.004,y)*ok
# base: pescoço, orelha e couro do e5 (pele do JOHN no tom)
ba=le('out/tex_900.png');viz=ok&(np.abs(x)<.05)&(y<B[152,1]-.015)&(nz>.2)
pf=np.median(face[ok&(dt>.01)&(y<B[1,1])&(y>B[152,1]+.01)],0);kb=pf*.93/np.median(ba[viz],0);print('base x',kb)
lb=LUM(ba);cab=gf((lb<LUM(np.median(ba[viz],0))*.33).astype(float),2)*(y>B[1,1]-.005);tinta=sm(.35,.65,cab)*sm(0,.004,y-(B[33,1]-.030))
tinta=tinta*(1-semC);ba=ba*(1-semC[...,None]*cab[...,None])+(pf*.93/kb)[None,None]*(semC*cab)[...,None]
out=ba*(kb*(1-tinta)[...,None]+tinta[...,None])
# peso do perfil: bochecha, costeleta, mandíbula; some na orelha, no couro e no pescoço
ore=sm(.067,.072,np.abs(x))*sm(-.066,-.05,z)*(1-sm(.0,.010,z))*sm(1.620,1.632,y)
miolo=sm(.052,.042,np.abs(x))*sm(.004,.012,dt)*(nz>-.2)*(z>.04)
frente_=np.maximum(sm(.30,.62,nz),miolo)*sm(.0,.010,dt)
wl=sm(.030,.046,np.abs(x))*sm(.008,.030,z)*(1-ore)*sm(B[152,1]-.012,B[152,1]+.004,y)*(1-sm(B[105,1]+.022,B[105,1]+.036,y))*(1-sm(.0,.006,y-B[33,1])*(1-sm(.012,.030,z)))
out=out*(1-wl[...,None])+lado*wl[...,None]
testa=1-sm(B[10,1]-.004,B[10,1]+.004,y)
wf=frente_*(1-tinta*sm(B[33,1],B[33,1]+.008,y))*(1-wl*sm(.040,.056,np.abs(x))*sm(B[33,1],B[33,1]+.008,y))
out=out*(1-wf[...,None])+face*wf[...,None]
# couro e têmpora: o cabelo pintado por baixo é castanho como o dele (vinha cinza-azulado)
lu_=out@np.array([.299,.587,.114]);cz=(1-miolo)*sm(B[33,1]-.03,B[33,1]-.01,y)*np.maximum(sm(.13,.06,lu_),sm(.34,.22,(out.max(2)-out.min(2))/np.maximum(out.max(2),1e-3))*sm(.12,.02,np.abs(y-9))*0)*sm(.040,.052,np.abs(x)+np.maximum(y-B[10,1]+.012,0)*4)
out=out*(1-cz[...,None])+np.minimum(lu_,.06)[...,None]*np.array([1.70,.80,.33])*cz[...,None]
# brilho da foto (manchas claras e sem cor na bochecha e na testa): volta pra cor e pro claro da pele em volta
lu_=out@np.array([.299,.587,.114]);r_=lambda i,a,b:sm(a,b,np.hypot(x-B[i,0],(y-B[i,1])))
olhoC=[(B[33]+B[133])/2,(B[263]+B[362])/2];livre=np.minimum(sm(.017,.026,np.hypot(x-olhoC[0][0],(y-olhoC[0][1])*1.2)),sm(.017,.026,np.hypot(x-olhoC[1][0],(y-olhoC[1][1])*1.2)))
bo=(B[61]+B[291])/2;livre=livre*sm(.030,.038,np.hypot(x-bo[0],(y-bo[1])*1.9))*sm(B[33,1]-.11,B[33,1]-.09,y)*(z>.02)*ok
pw=(livre*(lu_>.10)).astype(np.float32);gb=lambda a,q:cv2.GaussianBlur(a.astype(np.float32),(0,0),q)
base_=gb(out*pw[...,None],55)/np.maximum(gb(pw,55),1e-3)[...,None];med_=gb(out*pw[...,None],7)/np.maximum(gb(pw,7),1e-3)[...,None]
ex=med_[...,2]/np.maximum(base_[...,2],1e-3);br=sm(1.08,1.30,ex)*livre
alvo_b=base_*1.04;out=out*(1-br[...,None])+br[...,None]*out*(alvo_b/np.maximum(med_,1e-3))
# testa: a sombra quadrada que a franja deixou na foto some; a referência é o meio da testa, entre as sobrancelhas
tz=sm(.056,.046,np.abs(x))*sm(B[105,1]+.004,B[105,1]+.010,y)*(z>.03)*ok;rf=(np.abs(x)<.006)&(np.abs(y-B[9,1]-.004)<.006)&ok;cr=np.median(out[rf],0)
pt=(tz*(out@np.array([.299,.587,.114])>.06)).astype(np.float32);mt=gb(out*pt[...,None],6)/np.maximum(gb(pt,6),1e-3)[...,None];out=out*(1-tz[...,None])+tz[...,None]*out*np.clip(cr/np.maximum(mt,1e-3),.6,2.)
# cor medida no jogo contra a foto (mede.py): a luz do estádio lava o verde e o azul; lábio leva um pouco mais
cabp=sm(.10,.04,out@np.array([.299,.587,.114]));olh=1-np.minimum(sm(.010,.016,np.hypot(x-olhoC[0][0],(y-olhoC[0][1])*1.8)),sm(.010,.016,np.hypot(x-olhoC[1][0],(y-olhoC[1][1])*1.8)))*1.
lab_=sm(1.15,.9,np.hypot((x-bo[0])/(abs(B[291,0]-B[61,0])/2),(y-bo[1])/.012))*(z>.04)
forca=(1-cabp)*(1-olh*.8)*(1-.45*np.maximum(sm(.020,-.01,z),sm(B[152,1]+.004,B[152,1]-.014,y)));out=out*(1-forca[...,None]*(1-np.array([1.02,.78,.70])));out=out*(1-lab_[...,None]*(1-np.array([.92,.90,.94])))
# barba por fazer: a foto tem a sombra cinzenta no buço, queixo e maxilar; a luz do jogo lavava
xm=np.abs(x-bo[0]);yb_=y-bo[1]
barba=np.maximum(sm(.034,.022,xm)*sm(.024,.017,yb_)*sm(.003,.008,yb_),np.maximum(sm(.044,.030,xm)*sm(-.004,-.014,yb_),sm(.030,.044,xm)*sm(.014,-.012,yb_)*sm(-.030,-.005,z)))*sm(B[152,1]-.022,B[152,1]-.006,y)*(1-lab_)*(1-cabp)
rg=np.random.default_rng(9);gr=rg.random((L,L)).astype(np.float32);gr=cv2.GaussianBlur(gr,(0,0),.6);pt_=sm(np.quantile(gr,.86),np.quantile(gr,.965),gr)
out=out*(1-barba[...,None]*(1-np.array([.84,.88,.95])))*(1-.24*(barba*pt_)[...,None]*np.array([1.,.95,.85]))
# ---- lado do rosto e pescoço: um tom só e o mesmo poro (a foto de perfil acabava num corte seco embaixo da orelha)
from scipy.ndimage import distance_transform_edt as edt
N_=np.load('out/forma.npz')['nova'];PS=.0003;z0_,y0_=.13,topo-.04;WS,HS=720,920
for sx in(1,-1):
    Pj=np.stack([(z0_-V[:,2])/PS,(y0_-V[:,1])/PS],1);o_,oks,_=raster(Pj,np.c_[UV*L,V[:,0]],WS,HS,sx*V[:,0])
    S=cv2.remap(out.astype(np.float32),o_[...,0].astype(np.float32),o_[...,1].astype(np.float32),cv2.INTER_LINEAR);Zs=z0_-(np.arange(WS)+.5)*PS;Ys=y0_-(np.arange(HS)+.5)*PS;Zs,Ys=np.meshgrid(Zs,Ys)
    oks&=(sx*o_[...,2]>0);ls=LUM(S);G=lambda a,q:cv2.GaussianBlur(a.astype(np.float32),(0,0),q)
    ear=np.hypot((Zs+.027)/.021,(Ys-1.656)/.034)<1.;ref_=LUM(np.median(S[oks&(Zs>.02)&(Zs<.05)&(Ys<B[1,1])&(Ys>B[14,1])],0))
    cabS=G((ls<ref_*.42)&oks,1.5)>.25;cabS=cv2.dilate(cabS.astype(np.uint8),np.ones((9,9)))>0
    costura=(np.abs(Zs+.009)<.0022)&(Ys<1.66)
    bom=oks&~ear&~cabS&~costura&(ls>ref_*.62)&(ls<ref_*1.6)
    # largo: tom contínuo; estreito: o que sobra é poro e pinta
    lar=G(S*bom[...,None],38)/np.maximum(G(bom,38),1e-3)[...,None];me=G(S*bom[...,None],5)/np.maximum(G(bom,5),1e-3)[...,None]
    det=np.where(bom,ls/np.maximum(LUM(me),1e-3),1.).clip(.6,1.25)
    iy,ix=int((y0_-1.612)/PS),int((z0_-.036)/PS);r_=44;a_=det[iy-r_:iy+r_,ix-r_:ix+r_];til_=np.block([[a_,a_[:,::-1]],[a_[::-1],a_[::-1,::-1]]]);por=np.tile(til_,(HS//(4*r_)+1,WS//(4*r_)+1))[:HS,:WS]
    dv=np.sqrt(np.maximum(G((det-1)**2*bom,9)/np.maximum(G(bom,9),1e-3),0));alvo_d=np.sqrt(((a_-1)**2).mean());falta=sm(.9,.3,dv/alvo_d);falta=np.maximum(falta,~bom)
    novo=lar*(det*(1-falta)+(1+(por-1)*.9)*falta)[...,None]
    if sx==1: print('lado: tom',ref_,'poro',alvo_d)
    # onde vale: do meio da bochecha pra trás, até o pescoço; fora cabelo pintado, orelha e a gola
    W=sm(.052,.030,Zs)*sm(1.535,1.555,Ys)*sm(1.722,1.700,Ys)*(1-G(cabS&(Ys>B[33,1]+.008),3))*sm(.95,1.12,np.hypot((Zs+.027)/.020,(Ys-1.656)/.033))
    mp1,mp2=((z0_-z)/PS-.5).astype(np.float32),((y0_-y)/PS-.5).astype(np.float32);pega=lambda I:cv2.remap(I.astype(np.float32),mp1,mp2,cv2.INTER_LINEAR)
    nx_=at[...,3]*sx;w_=pega(W)*sm(-.25,.15,nx_)*(x*sx>.02)*ok
    # nuca: mesmo tom do lado do pescoço
    nu=ok&(z<-.045)&(y<1.63)&(LUM(out)>ref_*.45);ja=nu&(w_>.9);re=nu&(w_<.1)&(x*sx>0)
    kn=np.clip(np.median(pega(novo)[ja],0)/np.median(out[re],0),.6,1.5) if ja.sum()>50 and re.sum()>50 else np.ones(3)
    fn=sm(-.035,-.055,z)*sm(1.535,1.555,y)*(LUM(out)>ref_*.45)*(x*sx>0)*ok;out=out*(1+(kn-1)*fn[...,None])
    out=out*(1-w_[...,None])+pega(novo)*w_[...,None]
GAN=float(sys.argv[1]) if len(sys.argv)>1 else 1.
# cor da PARTIDA: a luz do jogo é mais fraca que a do laboratório e a pele saía escura e alaranjada (braço mais claro que o rosto)
PART=np.array([float(v) for v in (sys.argv[2] if len(sys.argv)>2 else '1.08,1.25,1.32').split(',')]);out=out*(1+(PART-1)*((1-cabp)*(1-olh*.8))[...,None])
out=np.clip(out*GAN,0,1);out[~ok]=0
im=(srgb(out)*255).astype(np.uint8);im=cv2.inpaint(im,((~ok)&(cv2.dilate(ok.astype(np.uint8),np.ones((9,9)))>0)).astype(np.uint8),3,cv2.INPAINT_TELEA)
cv2.imwrite('www/v/novo/tex.png',im[...,::-1]);cv2.imwrite('www/v/novo/tex.jpg',im[...,::-1],[1,95]);cv2.imwrite('out/tex_p.jpg',cv2.resize(im[...,::-1],(900,900)))
