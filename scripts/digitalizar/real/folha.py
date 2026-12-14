import cv2
H=620
def c(f,x0,y0,x1,y1): return cv2.resize(cv2.imread(f)[y0:y1,x0:x1],(H,H),interpolation=cv2.INTER_AREA)
P=[c('www/f/frente_spfc.png',130,0,1180,1050),c('www/f/perfil.png',20,0,1122,1102),c('www/f/costas.png',150,0,1160,1010)]
D=[c('out/l0.png',235,170,675,610),c('out/l2.png',180,170,620,610),c('out/l3.png',235,170,675,610)]
def t(im,s):
    cv2.rectangle(im,(0,0),(12+13*len(s),34),(0,0,0),-1);cv2.putText(im,s,(8,24),0,.7,(40,235,250),2,cv2.LINE_AA);return im
a=cv2.vconcat([cv2.hconcat([t(p,'FOTO') for p in P]),cv2.hconcat([t(p,s) for p,s in zip(D,('NO JOGO frente','NO JOGO perfil','NO JOGO costas'))])])
cv2.imwrite('C:/projetors-dev/olefootv-11/arte-comprada/lugano/folha_lugano_v18.png',a);cv2.imwrite('out/folha.jpg',a)
