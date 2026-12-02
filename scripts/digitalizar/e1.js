import {T,cabeca,detector,imagem,post,postPng,fim} from './base.js';
const {g,m,nomes}=await cabeca();const geo=m.geometry;geo.computeBoundingBox();const b=geo.boundingBox;
const log=[nomes.join('\n'),JSON.stringify(b),'morphs '+Object.keys(m.morphTargetDictionary||{}).length,JSON.stringify(m.matrixWorld.elements),m.material.map.flipY];
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(768,1024);
const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:m.material.map}));mesh.morphTargetInfluences=new Array(64).fill(0);
const s=new T.Scene();s.background=new T.Color('#777');s.add(mesh);
const c=b.getCenter(new T.Vector3()),h=.4,cam=new T.OrthographicCamera(-h*.375,h*.375,h/2,-h/2,.01,10);
for(const [n,x,z]of[['f',0,1],['l',1,0],['t',0,-1]]){cam.position.set(c.x+x*2,b.max.y-.16,c.z+z*2);cam.lookAt(c.x,b.max.y-.16,c.z);r.render(s,cam);await postPng('base_'+n+'.png',r.domElement)}
cam.position.set(c.x,b.max.y-.16,c.z+2);cam.lookAt(c.x,b.max.y-.16,c.z);r.render(s,cam);
const tx=document.createElement('canvas');tx.width=tx.height=1024;tx.getContext('2d').drawImage(m.material.map.image,0,0);await postPng('tex.png',tx);
const det=await detector();const cv=document.createElement('canvas');cv.width=768;cv.height=1024;cv.getContext('2d').drawImage(r.domElement,0,0);
const ler=(res)=>res.faceLandmarks[0]?{p:res.faceLandmarks[0].map(p=>[p.x,p.y,p.z]),m:res.facialTransformationMatrixes[0].data}:null;
const R={base:ler(det.detect(cv)),c:[c.x,b.max.y-.16,c.z],h};
for(const id of['008','009','017','021','031','033','036','047','048','050']){const i=await imagem('/fotos/GEN-'+id+'-card.webp');const k=document.createElement('canvas');k.width=900;k.height=1200;const x=k.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,900,1200);R[id]=ler(det.detect(k));
 await postPng('foto_'+id+'.png',k);if(R[id]){const M=R[id].m;log.push(id+' ok yaw '+(Math.atan2(M[8],M[10])*57.3).toFixed(1)+' pitch '+(Math.asin(-M[9])*57.3).toFixed(1)+' largura_rosto_px(300) '+((R[id].p[454][0]-R[id].p[234][0])*300).toFixed(0))}else log.push(id+' SEM ROSTO')}
log.push('base '+!!R.base);await post('marcos.json',JSON.stringify(R));await fim(log.join('\n'));
