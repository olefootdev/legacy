from base import *
from scipy.ndimage import gaussian_filter as gf,gaussian_filter1d as g1,map_coordinates
from mate import mate
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
Q=np.load('out/vistas.npz');Z=np.load('out/forma.npz');nova=Z['nova'];AF=Z['AF']
def foto(n):
    im=cv2.cvtColor(cv2.imread(f'www/f/{n}.png'),cv2.COLOR_BGR2RGB).astype(np.float32)/255;mk=cv2.imread(f'out/cab_{n}.png',0)>0
    bg=np.median(np.r_[im[:50,:50].reshape(-1,3),im[:50,-50:].reshape(-1,3)],0);L=im@np.array([.299,.587,.114],np.float32);sat=(im.max(2)-im.min(2))/np.maximum(im.max(2),1e-3)
    cinza=sm(.30,.14,sat)*sm(.36,.5,L)                       # fundo entre os fios
    Lm=gf(L,2);md=gf(L,7);sd=np.sqrt(np.maximum(gf(L*L,5)-gf(L,5)**2,0))
    pele=sm(.46,.56,L)*sm(.30,.42,sat)*sm(.085,.045,sd)      # pele que aparece entre os fios
    a=mk*(1-cinza)*(1-pele)
    # zona de pele atrás dos fios (franja, têmpora, nuca): ali só vale o fio, que é mais escuro que a pele em volta
    h_,w_=L.shape;Yy,Xx=np.mgrid[:h_,:w_].astype(np.float32);ref=cv2.GaussianBlur(cv2.dilate(cv2.GaussianBlur(L,(0,0),1.2),cv2.getStructuringElement(2,(45,45))),(0,0),12)
    Ls=cv2.GaussianBlur(L,(0,0),.8);K_=lambda q:cv2.getStructuringElement(2,(q,q));esc_=cv2.morphologyEx(Ls,cv2.MORPH_BLACKHAT,K_(19));cla=cv2.morphologyEx(Ls,cv2.MORPH_TOPHAT,K_(15))
    fio_=np.maximum.reduce([sm(.06,.13,esc_),sm(.10,.18,cla)*.9*(sat<.62),sm(.20,.13,Ls)])
    lm=np.array(M[n])[:468,:2] if n in M else None
    if n=='frente':
        xe,xd,yb=lm[127,0],lm[356,0],lm[[105,334],1].mean();esc_=(lm[152,1]-lm[168,1])/.118
        zn=sm(xe-.004*esc_,xe+.010*esc_,Xx)*sm(xd+.004*esc_,xd-.010*esc_,Xx)*sm(yb-.066*esc_,yb-.044*esc_,Yy+esc_*(.007*np.sin(Xx/esc_*190)+.005*np.sin(Xx/esc_*433+1.3)))
    elif n=='perfil': zn=np.maximum(sm(560,470,Xx)*sm(230,330,Yy),sm(700,640,Xx)*sm(380,470,Yy))
    else: zn=sm(840,900,Yy)
    if n=='perfil': zn=np.maximum.reduce([zn,sm(730,700,Xx)*sm(480,500,Yy)*sm(760,720,Yy),sm(860,900,Yy)])
    if n=='costas': zn=np.maximum(zn,sm(1,0,np.minimum(np.abs(Xx-395),np.abs(Xx-1010))/45)*sm(500,540,Yy))
    if n=='perfil': fio_=mate(im)[0]**.8
    a=a*(1-zn)+mk*(1-cinza)*fio_*zn
    if n=='perfil': a=a*(1-sm(612,632,Xx)*sm(770,750,Xx)*sm(540,556,Yy)*sm(760,740,Yy))   # orelha livre
    # sobra de pele na borda do fio: vira castanho (a cor do cabelo dele), não laranja
    qt=np.maximum(zn*sm(.30,.46,L)*.8,mk*sm(.46,.56,L)*sm(.36,.46,sat)*sm(.09,.05,sd));im=im*(1-qt[...,None]*np.array([.42,.46,.50],np.float32))
    return im,mk,a,L,zn.astype(np.float32)
fr,fm,fa,fL,fz=foto('frente');pe,pm,pa,pL,pz=foto('perfil');co,cm,ca,cL,cz=foto('costas')
iF=np.linalg.inv(np.stack([Q['fX'],Q['fY']],1));cx0=float(Q['cx'])
pxF=lambda x,y:(lambda v:(v[...,0],v[...,1]))((np.stack([x+cx0,y],-1)-Q['fO'])@iF.T)
pxP=lambda z,y:((Q['poff']-z)/Q['pesc'],(y-Q['pb'])/Q['pk'])
# costas: topo e base iguais aos do perfil, centro no meio do cabelo
lin=lambda m,f=.004:np.where(m.sum(1)>f*m.shape[1])[0]
yP=lambda r:Q['pk']*r+Q['pb'];topoP,baixoP=yP(lin(pm)[0]),yP(lin(pm)[-1]);rc=lin(cm,.02);eC=(topoP-baixoP)/(rc[-1]-rc[0]);xc=np.median(np.where(cm)[1]);print('topo/base cabelo',topoP,baixoP,'esc costas',eC,'frente',np.hypot(*Q['fX']),'perfil',Q['pesc'],'cranio',topo)
pxC=lambda x,y:(xc-x/eC,rc[0]+(topoP-y)/eC)
am=lambda I,x,y,o=1:(map_coordinates(I,[y,x],order=o,mode='constant') if I.ndim==2 else np.stack([map_coordinates(I[...,k],[y,x],order=o,mode='nearest') for k in range(3)],-1))
# silhueta por altura
ys=np.linspace(topoP-.001,baixoP,160);hx=[];zf=[];zb=[];g=np.linspace(-.16,.16,641)
for y in ys:
    a=am(fm.astype(float),*pxF(g,np.full_like(g,y)))>.5;i=np.where(a)[0];xx=(abs(g[i[0]])+abs(g[i[-1]]))/2 if len(i)>3 else np.nan
    a=am(cm.astype(float),*pxC(g,np.full_like(g,y)))>.5;i=np.where(a)[0];xc_=(g[i[-1]]-g[i[0]])/2 if len(i)>3 else np.nan
    hx.append(np.nanmean([xx,xc_]));a=am(pm.astype(float),*pxP(g,np.full_like(g,y)))>.5;i=np.where(a)[0];zb.append(g[i[0]] if len(i) else np.nan);zf.append(g[i[-1]] if len(i) else np.nan)
hx,zf,zb=[np.interp(ys[::-1],ys[::-1][np.isfinite(v[::-1])],v[::-1][np.isfinite(v[::-1])])[::-1] for v in map(np.array,(hx,zf,zb))]
for y_,a,b,c in list(zip(ys,hx,zf,zb))[::16]: print(round(y_,3),'x',round(a*1e3),'zf',round(b*1e3),'zb',round(c*1e3))
# frente do volume: da franja pra baixo segue a testa/rosto (a transparência recorta)
fran=np.argmax(zf);zf2=zf.copy();ymin=ys[fran]-.03;zf2[ys<ymin]=np.interp(ymin,ys[::-1],zf[::-1])
hx,zf2,zb=[g1(v,5,mode='nearest') for v in(hx,zf2,zb)];ENC=.93
np.savez('out/sil3.npz',ys=ys,hx=hx,zf=zf2,zb=zb)
NA,NT=112,64
def casca(esc,NA=NA,NT=NT):
    t=np.linspace(0,1,NT+1);cy=topoP-(topoP-baixoP)*t**1.7;az=np.linspace(-np.pi,np.pi,NA+1);A,Y=np.meshgrid(az,cy)
    f=lambda v:np.interp(Y,ys[::-1],v[::-1]);d=sm(0,1,np.clip((topoP-Y)/.035,0,1))**.5
    X_=f(hx);F_=f(zf2);K_=f(zb);mz=-.015;rz=np.where(np.cos(A)>0,F_-mz,mz-K_)
    r0=np.sqrt(np.clip((topoP-Y)/.03,0,1)) if False else np.minimum(1,np.sqrt(np.clip((topoP-Y)/.012,0,1)))
    pot=.86;sg=lambda v:np.sign(v)*np.abs(v)**pot
    P=np.stack([X_*sg(np.sin(A))*r0*esc,np.where(True,Y-(1-esc)*.10*1,Y),mz+rz*sg(np.cos(A))*r0*esc],-1)
    return P,A,Y
def normg(P):
    du=np.gradient(P,axis=1);du[:,0]=du[:,-1]=(P[:,1]-P[:,-2])/2;dv=np.gradient(P,axis=0);n=np.cross(dv,du);n/=np.linalg.norm(n,axis=2,keepdims=True)+1e-9;n[0]=[0,1,0]
    if (n[len(n)//2]*(P[len(n)//2]-[0,P[len(n)//2,0,1],-.015])).sum()<0:n=-n;n[0]=[0,1,0]
    return n
# folga: o cabelo nunca entra no crânio (raio da cabeça por direção, a partir do centro)
from scipy.spatial import cKDTree
CE=np.array([0,topo-.095,-.015]);sup=[]
for a_ in np.linspace(0,1,7):
    for b_ in np.linspace(0,1-a_,max(1,int(round(7*(1-a_))))): tr=nova[T];sup.append(tr[:,0]*a_+tr[:,1]*b_+tr[:,2]*(1-a_-b_))
sup=np.vstack(sup)-CE;sup=sup[(sup[:,1]>-.075)&((sup[:,2]<.0)|(sup[:,1]>.02))&(np.abs(sup[:,0])<.084)];rs=np.linalg.norm(sup,axis=1);kt=cKDTree(sup/rs[:,None])
def folga(P,f):
    v=P-CE;r=np.linalg.norm(v,axis=-1);d,i=kt.query((v/np.maximum(r,1e-6)[...,None]).reshape(-1,3),k=6);rc_=np.where(d<.10,rs[i],0).max(1).reshape(r.shape)
    alvo_=np.where(rc_>0,np.maximum(r,rc_+f),r);e=alvo_-r;e=gf(np.hstack([e[:,-9:-1],e,e[:,1:9]]),(1.0,1.2))[:,8:-8];e=np.maximum(e,alvo_-r);return P+v/np.maximum(r,1e-6)[...,None]*e[...,None]
# ---- textura da casca (2048×1024)
TW,TH=2048,1024
P,A,Y=casca(1.);N=normg(P);arc=np.r_[np.zeros((1,NA+1)),np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2),0)]
gv,gu=np.meshgrid((np.arange(TH)+.5)/TH*NT,(np.arange(TW)+.5)/TW*NA,indexing='ij')
it=lambda a:map_coordinates(a,[gv,gu],order=1,mode='nearest')
p=np.stack([it(P[...,k]) for k in range(3)],-1);n=np.stack([it(N[...,k]) for k in range(3)],-1);n/=np.linalg.norm(n,axis=2,keepdims=True);ar=it(arc)
x,y,z=p[...,0],p[...,1],p[...,2];up=sm(.62,.86,n[...,1])
yl=np.minimum(y,topoP-.012)
wf=np.maximum(n[...,2],0)**4;ws=np.abs(n[...,0])**4*1.1;wb=np.maximum(-n[...,2],0)**4;wb=wb+up*.4*(z<.01);wf=wf+up*.25*(z>=.01)
s_=wf+ws+wb+1e-6;wf,ws,wb=wf/s_,ws/s_,wb/s_
zl=z;cF=am(fr,*pxF(x,yl));cP=am(pe,*pxP(zl,yl));cC=am(co,*pxC(x,yl))
lin_=lambda c:c**2.2
# iguala a luz das 3 fotos
mF,mP,mC=[lin_(I[a>.9]).mean(0) for I,a in((fr,fa),(pe,pa),(co,ca))];alvo=(mF+mP+mC)/3;print('cores',mF,mP,mC)
# topo: visto de cima, a foto das costas (redemoinho) deitada sobre o crânio
cT=am(co,*pxC(x*.9,topoP-.082+(z+.03)*.62));aT=1.
cor=lin_(cF)*(alvo/mF)*wf[...,None]+lin_(cP)*(alvo/mP)*ws[...,None]+lin_(cC)*(alvo/mC)*wb[...,None]
tp=sm(.62,.86,n[...,1])[...,None];cor=cor*(1-tp)+lin_(cT)*(alvo/mC)*tp
cheia=lambda m,r:cv2.dilate(cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(25,25))),cv2.getStructuringElement(2,(2*r+1,)*2)).astype(float)
Fc,Pc,Cc=cheia(fm,10),cheia(pm,22),cheia(cm,16)
aF,aP,aC=am(fa.astype(float),*pxF(x,yl)),am(pa.astype(float),*pxP(zl,yl)),am(ca.astype(float),*pxC(x,yl))
fino=(aF*wf+aP*ws+aC*wb)*(1-up)+up
Pc_=am(Pc,*pxP(zl,y));Fc_=np.maximum(am(Fc,*pxF(x,y)),am(Fc,*pxF(-x,y)));coe=np.maximum(Pc_,up)*np.where(z>0,np.maximum(Fc_,up),1)
abaixo=sm(baixoP,baixoP+.004,y)
# na frente da orelha a costeleta já está pintada na pele: a casca ali só deixava lascas
alfa=fino*coe*abaixo*(1-sm(-.042,-.034,z)*sm(.040,.034,z)*sm(B[33,1]+.010,B[33,1]+.003,y)*(np.abs(x)>.05))
ma_,mc_,mm_=mate(fr);mc_=lin_(mc_);ys_=np.mgrid[:fr.shape[0],:fr.shape[1]][0]
lf=np.array(M['frente'])[:468,:2];yso=np.interp(np.arange(fr.shape[1]),*zip(*sorted((lf[i_,0],lf[i_,1]) for i_ in(70,63,105,66,107,9,336,296,334,293,300))))
ma_=ma_*(1-sm(-30,-12,ys_-yso[None]))*cv2.dilate(cv2.morphologyEx(np.pad((fm>0).astype(np.uint8),200),cv2.MORPH_CLOSE,np.ones((301,301),np.uint8))[200:-200,200:-200],np.ones((5,61),np.uint8))     # da sobrancelha pra baixo não é franja
ZL0,ZL1,YL0,YL1=-.090,.074,1.572,1.772
pma,pmc,_=mate(pe);pma=pma*cv2.GaussianBlur(cv2.dilate(pm.astype(np.uint8),np.ones((13,13),np.uint8)).astype(np.float32),(0,0),2)
gl=cv2.morphologyEx((gf(pma,2)>.84).astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(2,(41,41)));soltoP=gf(cv2.erode(gl.astype(np.float32),cv2.getStructuringElement(2,(35,35))),4)
XF,YF0,YF1=.084,1.690,1.790
# só a massa grande e ligada ao topo; ilha e ponta de mecha ficam por conta dos fios
E_=lambda q:cv2.getStructuringElement(2,(q,q));g_=cv2.morphologyEx((gf(ma_,2)>.84).astype(np.uint8),cv2.MORPH_OPEN,E_(45));r_,lb_=cv2.connectedComponents(g_);g_=(lb_==lb_[230,580])&(g_>0)
solto=gf(cv2.erode(g_.astype(np.float32),E_(51)),4)
zfr=sm(.0,.02,z)*sm(XF+.002,XF-.008,np.abs(x))*sm(YF0-.004,YF0+.006,y)*sm(1.772,1.764,y)*sm(.10,.35,n[...,2])
alfa=alfa*(1-zfr)+np.minimum(coe,am(solto,*pxF(x,y-.008)))*zfr
zl_=sm(.35,.6,np.abs(n[...,0]))*sm(ZL0+.004,ZL0+.020,z)*sm(ZL1,ZL1-.014,z)*sm(1.752,1.742,y)*sm(YL0-.004,YL0+.004,y)*(1-zfr)
alfa=alfa*(1-zl_)+np.minimum(alfa,np.where(z>-.062,sm(1.716,1.740,y),1.)*am(soltoP,*pxP(z-.010*sm(.070,.035,z)*sm(-.060,-.030,z),y-.004)))*zl_
np.savez('out/ct.npz',cor=cor,alfa=alfa,alvo=alvo)
# vão escuro entre mechas: na casca de fora fica transparente (mostra a de dentro)
lc=cor@np.array([.299,.587,.114]);ml=gf(lc,14)/1.;claro=sm(.35,.85,lc/np.maximum(ml,1e-4))
# cor por luminância, medida só nos fios limpos (perfil e costas): tira o cinza do fundo e o laranja da pele
W_=np.array([.299,.587,.114]);am_=np.vstack([lin_(I[(a_>.95)&(z_<.05)])*(alvo/m_) for I,a_,z_,m_ in((pe,pa,pz,mP),(co,ca,cz,mC))]);la_=am_@W_
qs=np.quantile(la_,np.linspace(0,1,25));tin=np.array([np.median(am_[(la_>=qs[k])&(la_<=qs[k+1])],0) for k in range(24)]);lt=tin@W_;tin=tin/lt[:,None]
tinta_=lambda l:np.stack([np.interp(l,lt,tin[:,k]) for k in range(3)],-1)
l_=cor@W_;teto=np.quantile(la_,.97);l_=np.where(l_>teto*.7,teto*.7+(l_-teto*.7)*.35,l_);ga_=wf*.72+ws*1.4+wb*2.0;me_=gf(l_,20)+1e-4;ct=1+.6*wf+.15*ws+.2*wb;l_=np.minimum(me_*(l_/me_)**ct*ga_,teto*2.2);tz_=tinta_(np.minimum(l_,teto));tz_=1+(tz_-1)*1.25;cor=np.clip(l_[...,None]*np.maximum(tz_,.05),0,1)
print('tinta escura/clara',tin[2],tin[-2])
borda=gf(cor*alfa[...,None],(6,6,0))/np.maximum(gf(alfa,6),1e-3)[...,None];corB=np.where(alfa[...,None]>.35,cor,borda)
zt=(am(fz,*pxF(x,yl))*wf+am(pz,*pxP(zl,yl))*ws+am(cz,*pxC(x,yl))*wb)*(1-up);zt=np.clip(zt*1.3,0,1)*sm(-.045,-.015,z)
zt=zt*(1-zfr);T1=np.dstack([corB**(1/2.2),alfa*((.18+.82*claro)*(1-zt)+zt)]);T2=np.dstack([corB**(1/2.2),sm(.25,.6,gf(alfa,1.5))*np.maximum(sm(.75,.25,zt),zfr)])
# planos dos fios soltos (contorno): frente e perfil, 0,30 m de lado
def contorno(n):   # só os fios que saem do contorno, contra o fundo
    im=cv2.imread(f'www/f/{n}.png');bg=np.median(np.r_[im[:50,:50].reshape(-1,3),im[:50,-50:].reshape(-1,3)],0);f=((np.abs(im-bg).max(2)>30)).astype(np.uint8);f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((9,9)));f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((41,41)))
    d=cv2.distanceTransform(f,cv2.DIST_L2,5);return sm(58,40,d)
fa=fa.astype(float);pa=pa.astype(float);bF=fa*contorno('frente')*sm(pxF(np.zeros(1),np.array([1.640]))[1][0]+30,pxF(np.zeros(1),np.array([1.640]))[1][0]-30,np.arange(fa.shape[0]))[:,None];bP=pa*contorno('perfil')
_g=np.stack(np.meshgrid(np.arange(fa.shape[1]),np.arange(fa.shape[0])),-1)@np.array([Q['fX'],Q['fY']])+Q['fO'];_x,_y=np.abs(_g[...,0]-cx0),_g[...,1]
bF=np.maximum(bF,fa*sm(.064,.070,_x)*sm(1.752,1.738,_y))   # cachos do lado do rosto: tampam a orelha como na foto
def plano(I,a,px,m,ladoz):
    u,v=np.meshgrid((np.arange(1024)+.5)/1024*.30-.15,topoP+.02-(np.arange(1024)+.5)/1024*.30);X,Y_=px(u,v);c=lin_(am(I,X,Y_))*(alvo/m);al=am(a.astype(float),X,Y_);b=gf(c*al[...,None],(5,5,0))/np.maximum(gf(al,5),1e-3)[...,None]
    q_=np.where(al[...,None]>.5,c,b);q_=np.minimum(q_@W_,teto)[...,None]*tinta_(np.minimum(q_@W_,teto));return np.dstack([np.clip((np.minimum(q_,.55*teto+.45*q_)*.92 if ladoz==0 else q_*1.2),0,1)**(1/2.2),al])
FW,GF=1344,1.0;at=np.zeros((3072,2048,4));at[:1024]=T1;at[1024:1364,FW:]=cv2.resize(T2,(2048-FW,340),interpolation=cv2.INTER_AREA)
# lado (têmpora e cima da orelha) direto da foto de perfil, com fio transparente
u,v=np.meshgrid((np.arange(704)+.5)/704*(ZL1-ZL0)+ZL0,YL1-(np.arange(684)+.5)/684*(YL1-YL0));X,Y_=pxP(u-.010*sm(.070,.035,u)*sm(-.060,-.030,u),v);c=am(lin_(pmc),X,Y_)*(alvo/mP);l=np.maximum(c@W_,1e-4)
c=np.minimum(l*2.1,teto*2.2)[...,None]*(1+(tinta_(np.minimum(l,teto))-1)*1.25);al=np.clip(am(pma.astype(float),X,Y_),0,1)
al=al*sm(ZL0,ZL0+.018,u)*sm(ZL1,ZL1-.012,u)*sm(YL1,YL1-.018,v)*sm(YL0,YL0+.006,v);at[1364:2048,FW:]=np.dstack([np.clip(c,0,1)**(1/2.2),al])
u,v=np.meshgrid((np.arange(FW)+.5)/FW*2*XF-XF,YF1-(np.arange(1024)+.5)/1024*(YF1-YF0));X,Y_=pxF(u,v);c=am(mc_,X,Y_,3)*(alvo/mF);l=np.maximum(c@W_,1e-4)
l=l*(.85+.15*am(mm_,X,Y_));c=np.minimum(l*GF,teto*2.)[...,None]*(1+(tinta_(np.minimum(l,teto))-1)*1.25);al=np.clip(am(ma_.astype(float),X,Y_,3),0,1)
# fio solto sobre a testa: castanho escuro quente, como na foto; na massa vale a cor medida
so=(1-am(mm_,X,Y_))[...,None]*.8;c=c*(1-so)+so*(np.array([.085,.036,.015])*np.clip(l/.05,.6,1.8)[...,None])
al=al*sm(XF,XF-.014,np.abs(u))*sm(YF1,YF1-.016,v);at[1024:2048,:FW]=np.dstack([np.clip(c,0,1)**(1/2.2),al]);at[2048:,:1024]=plano(fr,bF,pxF,mF,0);at[2048:,1024:]=plano(pe,bP,pxP,mP,1)
im=(np.clip(at,0,1)*255).astype(np.uint8);cv2.imwrite('www/v/novo/cab.png',cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA))
# ---- malha
p_,n_,u_,c_,i_=[],[],[],[],[]
def malha(P,N,U,tom,lin0):
    o=sum(len(a) for a in p_);h,w=P.shape[:2];p_.append(P.reshape(-1,3));n_.append(N.reshape(-1,3));u_.append(U.reshape(-1,2));c_.append(np.full(h*w,tom))
    I=np.arange((h-1)*(w-1)).reshape(h-1,w-1);a=(np.arange(h-1)[:,None]*w+np.arange(w-1)[None])+o
    i_.append(np.stack([a,a+w,a+1,a+1,a+w,a+w+1],-1).reshape(-1,3))
lc2=gf(lc*alfa/np.maximum(gf(alfa,3),.05),9)
def des(P,N,k,Na,Nt):  # relevo: mecha clara salta, vão afunda
    b=lc2/np.maximum(gf(lc2,60),1e-4)-1;v=cv2.resize(np.clip(b,-.5,.6).astype(np.float32),(Na+1,Nt+1),interpolation=cv2.INTER_AREA);v[:,-1]=v[:,0];v*=sm(0,.12,np.linspace(0,1,Nt+1))[:,None];return P+N*(v*k)[...,None]
def uv(Na,Nt,l0,desl=0.):
    u,v=np.meshgrid(np.linspace(0,1,Na+1),np.linspace(0,1,Nt+1));ux=(FW+.5+u*(2047-FW))/2048 if l0==1024 else u*.9995+.00025;return np.stack([ux,(l0+np.clip(v,.002,.998)*(340 if l0==1024 else 1024))/3072],-1)
from scipy.interpolate import griddata
Pc0,_,_=casca(1.,112,64);Pc0=folga(Pc0,.012);q_=Pc0.reshape(-1,3);q_=q_[(q_[:,2]>.0)]
f_=normais(nova)[:,2]>.15;cb=nova[f_&(nova[:,2]>.02)]
def franja(GX,GY):
    u,v=np.meshgrid(np.linspace(0,1,GX+1),np.linspace(0,1,GY+1));X_=u*2*XF-XF;Y_=YF1-v*(YF1-YF0)
    g=lambda p:np.where(np.isnan(w:=griddata(p[:,:2],p[:,2],(X_,Y_))),griddata(p[:,:2],p[:,2],(X_,Y_),method='nearest'),w)
    zc,zs=g(cb),g(q_);k=sm(YF0+.004,YF0+.070,Y_);Z_=np.maximum(zc+.0035,(zc+.0045)*(1-k)+(zs+.0012)*k);Z_=np.maximum(gf(Z_,1.2),zc+.003)
    P=np.stack([X_,Y_,Z_],-1);N=P-np.array([0,topo-.1,-.015]);N/=np.linalg.norm(N,axis=2,keepdims=True)
    return P,N,np.stack([(.5+u*(FW-1))/2048,(1024+np.clip(v,.001,.999)*1024)/3072],-1)
# superfície do lado: por fora da cabeça, da orelha e da casca
_zs=np.linspace(ZL0-.01,ZL1+.01,185);_ys=np.linspace(YL0-.01,YL1+.01,221)
def _prof(P,tri):
    m=np.full((221,185),-1.);kz=lambda v:(v-_zs[0])/(_zs[1]-_zs[0]);ky=lambda v:(v-_ys[0])/(_ys[1]-_ys[0])
    for a_ in np.linspace(0,1,9):
        for b_ in np.linspace(0,1-a_,max(1,int(round(9*(1-a_))))):
            p=P[tri[:,0]]*a_+P[tri[:,1]]*b_+P[tri[:,2]]*(1-a_-b_);i=ky(p[:,1]).round().astype(int);j=kz(p[:,2]).round().astype(int);o=(i>=0)&(i<221)&(j>=0)&(j<185);np.maximum.at(m,(i[o],j[o]),np.abs(p[o,0]))
    return m
_pc=Pc0.reshape(-1,3);_a=(np.arange(64)[:,None]*113+np.arange(112)[None]).ravel();_tc=np.r_[np.stack([_a,_a+113,_a+1],1),np.stack([_a+1,_a+113,_a+114],1)]
_mc=_prof(nova,T);_ms=_prof(_pc,_tc)+.0035;_yy=_ys[:,None];_k=sm(1.678,1.712,_yy);_m=np.where(_ms>0,np.maximum(_mc,_mc*(1-_k)+_ms*_k),_mc);_m=np.where((_zs[None]<-.045)&(_ms>0),np.maximum(_m,_mc+(_ms-_mc).clip(0)*sm(-.045,-.065,_zs[None])),_m);_m=cv2.dilate(_m.astype(np.float32),np.ones((5,5)));_m=np.where(_m<0,.06,_m);_m=np.maximum(cv2.GaussianBlur(_m,(0,0),4),cv2.GaussianBlur(_m,(0,0),1.2)-.0005)+.0025
def ladoH(GX,GY,sx):
    u,v=np.meshgrid(np.linspace(0,1,GX+1),np.linspace(0,1,GY+1));Z_=ZL0+u*(ZL1-ZL0);Y_=YL1-v*(YL1-YL0)
    X_=map_coordinates(_m,[(Y_-_ys[0])/(_ys[1]-_ys[0]),(Z_-_zs[0])/(_zs[1]-_zs[0])],order=1);P=np.stack([sx*X_,Y_,Z_],-1);N=P-np.array([0,topo-.1,-.015]);N/=np.linalg.norm(N,axis=2,keepdims=True)
    return P,N,np.stack([(FW+.5+u*703)/2048,(1364+np.clip(v,.002,.998)*684)/3072],-1)
def monta(NA,NT,GP,CAM,GF_):
    for l in(p_,n_,u_,c_,i_): l.clear()
    for esc,tom,l0 in CAM:
        Pk,_,_=casca(esc,NA,NT);Nk=normg(Pk);Pk=folga(des(Pk,Nk,.005,NA,NT),.003+.07*(esc-.90)+.001);malha(Pk,normg(Pk)*.6+Nk*.4,uv(NA,NT,l0),tom,l0)
    for ang,col in((0,0),(np.pi/2,1)):
        g_=np.linspace(0,1,GP);u,v=np.meshgrid(g_,g_);h=(u*.30-.15);Y_=topoP+.02-v*.30
        if col==1: X_=np.zeros_like(h);Z_=h
        else: X_=h*np.cos(ang);Z_=-.035+h*np.sin(ang)
        Pk=np.stack([X_,Y_,Z_],-1);Nk=Pk-np.array([0,topo-.1,-.015]);Nk/=np.linalg.norm(Nk,axis=2,keepdims=True)+1e-9
        Uk=np.stack([(col+np.clip(u,.002,.998))*.5,(2048+np.clip(v,.002,.998)*1024)/3072],-1);malha(Pk,Nk,Uk,.9,0)
        if col==0:   # a mesma foto na frente da orelha
            for u0,u1 in((.06,.295),(.705,.94)):
                a_,b_=np.meshgrid(np.linspace(u0,u1,5),np.linspace(.25,.95,9));Pq=np.stack([a_*.30-.15,topoP+.02-b_*.30,np.full_like(a_,.004)],-1);Nq=Pq-np.array([0,topo-.1,-.015]);Nq=Nq*.3+np.array([0,.05,.1]);Nq/=np.linalg.norm(Nq,axis=2,keepdims=True)
                malha(Pq,Nq,np.stack([a_*.5,(2048+b_*1024)/3072],-1),.9,0)
    nc=sum(a.size for a in i_);malha(*franja(*GF_),1.0,0);[malha(*ladoH(*GF_,sx_),1.0,0) for sx_ in(1,-1)];nfr=sum(a.size for a in i_)-nc
    P=np.vstack(p_);N=np.vstack(n_);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9;U=np.vstack(u_);C=np.concatenate(c_);I=np.vstack(i_);P=np.stack([np.polyval(AF[k],P[:,k]) for k in range(3)],1)
    print('vert',len(P),'tri',len(I));return dict(tipo='lamina',atlas=3,franja=nfr,cor=[1,1,1],p=P.round(5).ravel().tolist(),n=N.round(3).ravel().tolist(),u=U.round(5).ravel().tolist(),c=C.round(3).tolist(),i=I.ravel().tolist(),faixa=dict(p=[],n=[],i=[]))
TRES=((.90,.50,1024),(.955,.75,1024),(1.0,1.0,0));cheio=monta(112,64,5,TRES,(48,36))
json.dump(cheio,open('www/v/novo/cab.json','w'))
json.dump(dict(cheio,meio=monta(48,30,3,((.94,.6,1024),(1.0,1.0,0)),(22,16)),leve=monta(32,22,2,((.95,.65,1024),(1.0,1.0,0)),(12,8))),open('out/cabelo_900.json','w'))
cv2.imwrite('out/cabtex.jpg',cv2.resize((np.dstack([im[...,2],im[...,1],im[...,0]])*(im[...,3:]/255.)).astype(np.uint8),(1000,1500)))
