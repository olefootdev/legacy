# matte da franja: separa cada fio da testa na foto de frente
from base import *
from scipy.ndimage import gaussian_filter as gf
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
K=lambda q:cv2.getStructuringElement(2,(q,q))
SUOR=[0]
def mate(im):
    """im RGB 0..1 -> (alfa 0..1, cor do fio). Fundo = pele sem fio."""
    W=np.array([.299,.587,.114],np.float32);L=(im@W).astype(np.float32);Ls=cv2.GaussianBlur(L,(0,0),.6)
    f=cv2.GaussianBlur(cv2.morphologyEx(cv2.GaussianBlur(L,(0,0),1.5),cv2.MORPH_CLOSE,K(61)),(0,0),10)
    esc=np.clip((f-Ls)/np.maximum(f-.16,.08),0,1)          # 0 = pele, 1 = fio escuro
    med=cv2.medianBlur((L*255).astype(np.uint8),21).astype(np.float32)/255
    cla=sm(.05,.13,cv2.morphologyEx(Ls,cv2.MORPH_TOPHAT,K(11)))
    dens=gf((esc>.42).astype(np.float32),13)               # massa de cabelo: ali os claros também são fio
    massa=sm(.34,.60,dens)
    # fio fino: mais escuro que a pele LOGO ao lado (não que a testa toda), em duas larguras
    bh=lambda q,g:cv2.morphologyEx(cv2.GaussianBlur(L,(0,0),g),cv2.MORPH_BLACKHAT,K(q))
    rel=np.maximum(bh(9,.5),bh(19,.8))/np.maximum(f,.2)
    # média ao longo de um traço de 19 px em 16 direções: o fio continua, o poro some
    R=np.zeros_like(rel)
    for k in range(16):
        ln=np.zeros((19,19),np.float32);t=np.pi*k/16;cv2.line(ln,(int(round(9-9*np.cos(t))),int(round(9-9*np.sin(t)))),(int(round(9+9*np.cos(t))),int(round(9+9*np.sin(t)))),1.);R=np.maximum(R,cv2.filter2D(np.minimum(rel,.35).astype(np.float32),-1,ln/ln.sum()))
    md=cv2.GaussianBlur(cv2.medianBlur((L*255).astype(np.uint8),35).astype(np.float32)/255,(0,0),4)   # nível da pele sem contar o brilho do suor
    fino=sm(.085,.15,R)*sm(.05,.15,rel)
    sat=(im.max(2)-im.min(2))/np.maximum(im.max(2),1e-3);suor=sm(.05,.16,gf(((L>md*1.10)&(sat<.40)&(L>.55)).astype(np.float32),9))*(1-massa)   # testa molhada: grão de brilho engana o filtro
    fino=fino*(1-suor*(1-np.maximum(sm(.05,.13,(md-Ls)/f),sm(.30,.5,esc))));SUOR[0]=suor
    # peso do fio = quanto ele escurece a pele ao lado (fio fraco na foto fica fraco no jogo)
    viz_=cv2.GaussianBlur(cv2.morphologyEx(cv2.GaussianBlur(L,(0,0),1),cv2.MORPH_CLOSE,K(23)),(0,0),3);forca=np.clip((viz_-L)/np.maximum(viz_-.17,.1)*1.6-.05,0,1)
    a=np.maximum(np.maximum(sm(.42,.85,esc),fino*forca),np.maximum(massa*sm(.02,.12,esc),cla*sm(.20,.40,dens)*.85))
    # poeira da pele: só fica traço comprido
    a=np.maximum(a,cv2.morphologyEx(a.astype(np.float32),cv2.MORPH_CLOSE,K(3))*.8)   # miolo claro do fio grosso
    n_,lb,st,_=cv2.connectedComponentsWithStats((np.maximum(a,fino)>.3).astype(np.uint8),connectivity=8);bom=np.maximum(st[:,2],st[:,3])>=34;bom[0]=False
    a=a*np.maximum(gf(bom[lb].astype(np.float32),1.2)*1.6,0).clip(0,1)
    b=im*a[...,None]**2;w=a**2
    viz=np.stack([gf(b[...,k],2.2) for k in range(3)],-1)/np.maximum(gf(w,2.2),1e-3)[...,None]
    cor=np.where((a>.8)[...,None],im,viz)
    return a,cor,massa
if __name__=='__main__':
    im=cv2.cvtColor(cv2.imread('www/f/frente.png'),cv2.COLOR_BGR2RGB).astype(np.float32)/255
    a,c,m=mate(im);cv2.imwrite('out/suor.png',SUOR[0][110:700,170:950]*255);x=slice(170,950);y=slice(110,700)
    f=lambda A:A[y,x]
    t=np.hstack([f(np.dstack([a]*3)),f(c*a[...,None]+np.array([.80,.58,.44])*(1-a[...,None]))]);cv2.imwrite('out/mate.png',(np.clip(t,0,1)*255).astype(np.uint8)[...,::-1])
