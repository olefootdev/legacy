import json,numpy as np
from PIL import Image
D='C:/projetors-dev/olefootv-11/public/partida3d/comprado/digital/'
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
a=lin(np.asarray(Image.open(D+'rosto1k_900.jpg').convert('RGB'),float)/255)
ne=np.median(a[820:880,460:553].reshape(-1,3),0);print('pescoco',ne)
t=json.load(open(D+'tom_900.json'));t['tom']=[float(v) for v in ne/np.array([.70,.345,.225])*np.array([.92,.93,.92])];print(t['tom'])
json.dump(t,open(D+'tom_900.json','w'));json.dump(t,open('out/tom_novo.json','w'))
