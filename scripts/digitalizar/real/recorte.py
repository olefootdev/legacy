import cv2,numpy as np,json
M=json.load(open('out/med.json'))
OV=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
o=[]
for n in('frente','perfil','costas'):
    im=cv2.imread(f'www/f/{n}.png');h,w=im.shape[:2];f=im.astype(np.float32);bg=np.median(np.r_[f[:50,:50].reshape(-1,3),f[:50,-50:].reshape(-1,3)],0)
    # fundo varia devagar: plano ajustado nas bordas
    d=np.linalg.norm(f-bg,axis=2);hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(np.float32);L=cv2.cvtColor(im,cv2.COLOR_BGR2LAB)[...,0].astype(np.float32)
    m=cv2.GaussianBlur(L,(0,0),5);sd=np.sqrt(np.maximum(cv2.GaussianBlur(L*L,(0,0),5)-m*m,0))
    fundo=(hsv[...,1]<38)&(sd<9)&(d<45)
    pele=(hsv[...,1]>85)&(L>118)&(sd<11)&(hsv[...,0]<22)
    cab=((sd>15)|(L<75))&~fundo
    g=np.full((h,w),cv2.GC_PR_BGD,np.uint8);g[cab]=cv2.GC_PR_FGD;g[fundo]=cv2.GC_BGD;g[pele]=cv2.GC_BGD;g[(L<60)&(sd>8)]=cv2.GC_FGD
    if n=='frente':
        p=np.array(M[n])[:468,:2];q=p[OV].copy();c=p[[168]].mean(0);br=p[[70,63,105,66,107,336,296,334,293,300]]
        poli=np.r_[q[7:29],np.array([[p[127][0],p[105][1]]]),br[np.argsort(br[:,0])]+[0,-14],np.array([[p[356][0],p[105][1]]])].astype(np.int32)
        x=np.arange(w);Y=np.arange(h)[:,None];ysb=np.interp(x,np.sort(br[:,0]),br[np.argsort(br[:,0]),1]-16);dentro=(x>p[127][0]+14)&(x<p[356][0]-14)&(Y>ysb)
        g[dentro]=cv2.GC_BGD;g[int(p[152][1])+20:]=cv2.GC_BGD;g[(Y>p[17][1])&(x>p[58][0])&(x<p[288][0])]=cv2.GC_BGD
    if n=='perfil':
        p=np.array(M[n])[:468,:2];Y=np.arange(h)[:,None];X=np.arange(w)[None];g[(Y>500)&(X<500)]=cv2.GC_BGD;g[(Y>560)&(X<530)]=cv2.GC_BGD;g[(Y>690)&(X<700)]=cv2.GC_BGD;g[(Y>470)&(Y<520)&(X<400)]=cv2.GC_BGD;g[1010:]=cv2.GC_BGD
    if n=='costas': g[1000:]=cv2.GC_BGD
    a,b=np.zeros((1,65)),np.zeros((1,65));cv2.grabCut(im,g,None,a,b,6,cv2.GC_INIT_WITH_MASK)
    mk=((g==1)|(g==3)).astype(np.uint8);k,lb,st,_=cv2.connectedComponentsWithStats(mk);
    for i in range(1,k):
        if st[i,4]<260: mk[lb==i]=0
    cv2.imwrite(f'out/cab_{n}.png',mk*255)
    v=im.copy();v[mk==0]=(v[mk==0]*.25+np.array([160,60,160])*.75).astype(np.uint8);v=cv2.resize(v,(int(w*760/h),760),interpolation=3);o.append(v);print(n,im.shape,bg)
cv2.imwrite('out/rec.jpg',cv2.hconcat(o))
