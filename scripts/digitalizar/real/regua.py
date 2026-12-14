import json,numpy as np,sys
R=json.load(open('out/regua_l.json'));k=list(R);f=np.array(R['f/frente_spfc.png']['p'])[:,:2]
EST=[33,133,362,263,168,6,152,234,454,172,397,61,291,105,334,10]
for n in k:
    if n.startswith('f/'): continue
    g=np.array(R[n]['p'])[:,:2];a,b=g[EST],f[EST];A,B=a-a.mean(0),b-b.mean(0);u,d,v=np.linalg.svd(B.T@A);Ro=u@v;s=d.sum()/(A**2).sum();G=(s*(Ro@(g-a.mean(0)).T)).T+b.mean(0);mm=118/np.linalg.norm(f[168]-f[152])
    print(n,'erro medio mm',round(np.linalg.norm(G[:468]-f[:468],axis=1).mean()*mm,2))
    for t,i,j in(('zigoma',234,454),('mandibula',172,397),('queixo l',150,379),('olhos fora',33,263),('olhos dentro',133,362),('olho alt',159,145),('boca',61,291),('nariz asas',129,358),('nariz ponta',48,278),('narinas',98,327)): print('  ',t,'foto',round(np.linalg.norm(f[i]-f[j])*mm,1),'jogo',round(np.linalg.norm(G[i]-G[j])*mm,1))
    for t,i in(('sobr e',105),('sobr d',334),('olho e',159),('olho d',386),('ponta',1),('base nariz',2),('labio sup',0),('boca meio',13),('labio inf',17),('queixo',152)): print('  y',t,round((G[i,1]-f[i,1])*mm,1),end=';')
    print()
