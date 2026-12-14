from base import *
print('V',V.min(0),V.max(0),'topo',topo)
im=cv2.imread('www/f/perfil.png');bg=np.median(im[:60,:60].reshape(-1,3),0);print('bg',bg)
d=np.abs(im.astype(float)-cv2.GaussianBlur(np.full_like(im,0)+bg.astype(np.uint8),(1,1),0)).max(2);mk=(d>28)
mk=cv2.morphologyEx(mk.astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5)))
sil=np.array([ (np.where(r)[0][0] if r.any() else -1) for r in mk]);np.save('out/sil.npy',sil)
v=im.copy()
for y in range(350,1090): cv2.circle(v,(int(sil[y]),y),1,(0,0,255),-1)
for i,p in enumerate(M['perfil'][:468]): cv2.circle(v,(int(p[0]),int(p[1])),2,(0,255,0),-1)
for i in(1,2,168,0,17,152,10,61,33,133,234,454,172,397,58,288,263,291):
    p=M['perfil'][i];cv2.putText(v,str(i),(int(p[0]),int(p[1])),0,.5,(255,0,255),1)
for y in range(350,1100,50): cv2.putText(v,str(y),(60,y),0,.5,(0,0,0),1);cv2.line(v,(100,y),(120,y),(0,0,0),1)
cv2.imwrite('out/p1.png',v[300:1150,50:850])
print([(y,int(sil[y])) for y in range(480,1100,20)])
# JOHN de lado
W=800;s=W/.4;P=np.stack([(V[:,2]+.15)*s,(topo+.02-V[:,1])*s],1)
N=normais(V);o,ok,_=raster(P,N,W,W,V[:,0]);g=(np.clip(o@np.array([.8,.3,.5]),0,1)*255).astype(np.uint8)
cv2.imwrite('out/j1.png',cv2.hconcat([cv2.cvtColor(g,cv2.COLOR_GRAY2BGR)]))
