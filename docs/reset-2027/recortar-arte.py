import sys
from PIL import Image,ImageDraw,ImageFont
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import ConvexHull
S={'lenda':(3,['9 de Respeito','Lenda','Best Manager of the Year','Dinastia','Topo da escada','Fundador 2027']),
'chaoA':(3,['Dono do Terrão','Dono do Morro','Meu 9','Fraldinha','Juvenil','Amador']),
'chaoB':(3,['Primeira semana','Primeira vitória','Na voz','Joia da base','Bom negócio','Primeiro recruta']),
'correA':(3,['Dono do Porto','Dono do Viaduto','Capa da Resenha','Profissional','Campeão','Rei do clássico']),
'correB':(4,['Conselho satisfeito','Goleada','Muralha','Nos acréscimos','Dono do lance','Pendurou as chuteiras','Meu craque','Dono da resenha']),
'respA':(3,['Dono do Centro','Dono do Estádio Velho','Dono da Cidade','Internacional','Raro','Campeão da copa']),
'respB':(4,['Manager do Mês','Redenção','Liga Olé','Legends Cup','Cria da casa','Selo da temporada','Festival de Verão','Próximos festivais']),
'correC':(2,['Profissional','Rei do clássico','Nos acréscimos','Pendurou as chuteiras']),
'duelo':(1,['Duelo marcado'])}
import json,unicodedata,re
slug=lambda n:re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFD',n).encode('ascii','ignore').decode().lower()).strip('-')
out={}
for f,(c,ns) in S.items():
    raw=Image.open(f+'.png').convert('RGBA');A=np.asarray(raw)[...,3]
    im=raw.convert('RGB');a=np.asarray(im).astype(int)
    if A.min()<20: m=A>235
    else:
        bg=np.median(np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3)]),axis=0);m=np.abs(a-bg).max(2)>26
    r=(len(ns)+c-1)//c;H,W=m.shape
    for k,n in enumerate(ns):
        y0,y1=k//c*H//r,(k//c+1)*H//r;x0,x1=k%c*W//c,(k%c+1)*W//c
        q=nd.binary_opening(m[y0:y1,x0:x1],iterations=1)
        l,t=nd.label(q);sz=nd.sum(q,l,range(1,t+1))
        for z in np.argsort(sz)[:-1]:
            if sz[z]<60: q[l==z+1]=False
        l,t=nd.label(nd.binary_dilation(q,iterations=5));sz=nd.sum(q,l,range(1,t+1));q=q if n=='Internacional' else q&(l==1+int(np.argmax(sz)))
        p=np.argwhere(q)[:,::-1];h=p[ConvexHull(p).vertices]
        g=Image.new('1',(x1-x0,y1-y0));ImageDraw.Draw(g).polygon([tuple(map(int,v)) for v in h],fill=1);q=np.asarray(g)
        ys,xs=np.where(q);X0,X1,Y0,Y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
        q=nd.binary_erosion(q,iterations=2)
        al=Image.fromarray((nd.gaussian_filter(q.astype(float),.9)*255).astype('uint8')).crop((X0,Y0,X1,Y1))
        g=im.crop((x0+X0,y0+Y0,x0+X1,y0+Y1));g.putalpha(al)
        g=g.resize((420,round(420*g.height/g.width)),Image.LANCZOS)
        g.save('/home/user/legacy/docs/reset-2027/img/m-%s.webp'%slug(n),quality=86);out[n]=(g.size,f);
        print(slug(n),g.size,round(q[Y0:Y1,X0:X1].mean(),2))
for n in range(1,8):
    i=Image.open(f'chefe{n}.png').convert('RGB');print('chefe',n,i.size);i.thumbnail((900,1125));i.save(f'/home/user/legacy/docs/reset-2027/img/chefe-{n}.webp',quality=84)
    i=Image.open(f'cena{n}.png').convert('RGB');print('cena',n,i.size);i.thumbnail((1536,864));i.save(f'/home/user/legacy/docs/reset-2027/img/cena-{n}.webp',quality=82)
