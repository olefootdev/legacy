import * as T from 'three'; import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FaceLandmarker,FilesetResolver} from '/mp/package/vision_bundle.mjs';
export {T,GLTFLoader};
export const post=(n,b)=>fetch('/'+n,{method:'POST',body:b});
export const postPng=async(n,c)=>post(n,await new Promise(r=>c.toBlob(r,'image/png')));
export const imagem=async u=>{const i=new Image();i.src=u;await i.decode();return i};
export async function detector(){const fs=await FilesetResolver.forVisionTasks('/mp/package/wasm');
 return FaceLandmarker.createFromOptions(fs,{baseOptions:{modelAssetPath:'/mp/face_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',numFaces:1,minFaceDetectionConfidence:.3,outputFacialTransformationMatrixes:true,outputFaceBlendshapes:true})}
// A cabeça do JOHN (o corpo do jogo; o corpo livre foi apagado em 11/12), levada ao espaço em que as receitas (cabelo, linha, orelha) foram escritas: topo em 1,791 m,
// nariz em z 0,118, meia largura 0,091. `volta` devolve um ponto ao espaço do corpo.
export async function cabeca(arq='jogador01'){const g=await new GLTFLoader().loadAsync('/partida3d/comprado/'+arq+'.glb');let m;const nomes=[];
 g.scene.updateMatrixWorld(true);g.scene.traverse(o=>{if(o.isMesh){nomes.push(o.name+'|'+o.material.name+'|'+o.geometry.attributes.position.count);if(o.material.name.startsWith('comprado_cabeca'))m=o}});
 const P=m.geometry.attributes.position,n=P.count;let topo=-9,larg=0,nz=-9;for(let i=0;i<n;i++){topo=Math.max(topo,P.getY(i));larg=Math.max(larg,Math.abs(P.getX(i)))}for(let i=0;i<n;i++)if(Math.abs(P.getX(i))<.02&&P.getY(i)<topo-.07&&P.getY(i)>topo-.2)nz=Math.max(nz,P.getZ(i));
 const e=.091/larg,ez=e*1.07,dy=1.791-topo*e,dz=.118-nz*ez,q=new Float32Array(n*3);for(let i=0;i<n;i++)q.set([P.getX(i)*e,P.getY(i)*e+dy,P.getZ(i)*ez+dz],i*3);m.geometry.setAttribute('position',new T.BufferAttribute(q,3));m.geometry.morphAttributes={};
 return {g,m,nomes,volta:(a,passo=3)=>{const o=Array.from(a);for(let i=0;i<o.length;i+=passo){o[i]/=e;o[i+1]=(o[i+1]-dy)/e;o[i+2]=(o[i+2]-dz)/ez}return o},voltaN:a=>{const o=Array.from(a);for(let i=0;i<o.length;i+=3){o[i+2]*=1.07;const l=Math.hypot(o[i],o[i+1],o[i+2])||1;for(let k=0;k<3;k++)o[i+k]/=l}return o}}}
export const fim=t=>post('fim.txt',t);
window.onerror=(a,b,c,d,e)=>fim('ERRO '+a+' '+(e&&e.stack));window.onunhandledrejection=e=>fim('REJ '+e.reason+' '+(e.reason&&e.reason.stack));
