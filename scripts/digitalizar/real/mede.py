import cv2,numpy as np
a=cv2.imread('out/folha.jpg')[...,::-1].astype(np.float32)/255;L=lambda c:c**2.2
def q(n,x0,y0,x1,y1):
    r=L(a[y0:y1,x0:x1]).reshape(-1,3);l=r@[.299,.587,.114];o=np.argsort(l);k=len(o);e,m,c=[r[o[int(i*k):int(j*k)]].mean(0) for i,j in((.05,.25),(.4,.6),(.9,.98))];print(n,'esc',e.round(3),'med',m.round(3),'cla',c.round(3));return e,m,c
print('PELE');q('foto bochecha',160,360,230,460);q('3d bochecha',150,1060,225,1130);q('foto bochecha dir',390,360,450,460);q('3d dir',390,1060,450,1130);q('foto testa',240,245,330,285);q('3d testa',260,935,330,960)
q('foto labio',270,480,350,505);q('3d labio',260,1175,360,1195)
print('CABELO');q('foto costas',1400,60,1700,420);q('3d costas',1400,700,1700,1100);q('foto perfil',850,60,1150,280);q('3d perfil',850,720,1200,1000);q('foto frente',150,40,430,130);q('3d frente',150,700,430,820)
