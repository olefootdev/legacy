/**
 * O CARD HOLOGRÁFICO, desenhado num só passe: cada camada (cenário, o 9 de metal, poeira
 * de luz, moldura lapidada, personagem, placa) é um plano numa profundidade diferente,
 * então ao girar uma anda sobre a outra. `tier`: 0 fosco, 1 prata, 2 ouro, 3 celeste (o mais raro), 4 rara.
 * `solto`: o corpo inteiro passa por cima da moldura.
 */
export const VERTICE = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

export const CARD = `#version 300 es
precision highp float;out vec4 O;
uniform vec2 R;uniform float T,tier,brilho,solto;uniform mat3 M;uniform vec3 base;
uniform sampler2D bg,pl,nv,fr,fo,pt,bk;
const float HW=.7,HH=1.;
float cham(vec2 p,vec2 h,float c){p=abs(p);return max(max(p.x-h.x,p.y-h.y),(p.x+p.y-h.x-h.y+c)*.7071);}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 arco(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
vec2 uv(vec2 p){return vec2(p.x/(2.*HW)+.5,.5-p.y/(2.*HH));}
// metal com difração: a cor anda com o ângulo entre a luz, o olho e o risco da faceta
vec3 metal(vec2 p,vec3 H,float ang,vec3 cor,float iris){
  vec2 g=vec2(cos(ang),sin(ang));float d=dot(H.xy,g);
  float gr=h1(floor(p*420.))-.5;
  float x=d*2.3+dot(p,g)*.55+gr*.05;
  float br=pow(.5+.5*cos(6.2832*(d*1.6+dot(p,vec2(-g.y,g.x))*.35)),2.5);
  float raio=pow(max(0.,1.-abs(d+dot(p,g)*.22-.04)*3.2),6.);
  vec3 c=cor*(.5+.72*br+gr*.10);
  // o arco-íris só acende numa faixa estreita de ângulo; no resto é metal
  float fx=pow(.5+.5*cos(6.2832*(d*1.15+dot(p,g)*.5+.12)),2.);
  c=mix(c,(cor*.45+.55)*(.45+.85*arco(x*1.5))*(.6+.6*br),iris*fx);
  return c+vec3(1.,.96,.86)*raio*.7;
}
vec4 over(vec4 a,vec4 b){return vec4(b.rgb*b.a+a.rgb*(1.-b.a),b.a+a.a*(1.-b.a));}
void main(){
  vec2 q=(gl_FragCoord.xy*2.-R)/min(R.y,R.x*1.42)*.9;
  vec3 o=vec3(0,0,5.)*M,d=normalize(vec3(q*1.2,-5.))*M;
  vec3 L=normalize(vec3(.35+.25*sin(T*.5),.75,1.))*M;
  vec4 c=vec4(0);float px=2.2/min(R.y,R.x*1.42);
  #define P(Q) (o+d*((Q)-o.z)/d.z)
  bool frente=d.z<0.;
  vec3 V=-d,H=normalize(L+V);
  float iris=tier<.5?0.:tier<1.5?.8:tier<2.5?.72:tier<3.5?.95:.14;
  bool cel=tier>2.5&&tier<3.5;
  // espessura
  for(int i=0;i<9;i++){float z=frente?-.045+.005*float(i):-.005*float(i);vec2 p=P(z).xy;
    float a=smoothstep(px,-px,cham(p,vec2(HW,HH),.09));c=over(c,vec4(mix(base*.55,vec3(.95,.9,.12),.55)*(.5+.5*L.y),a));}
  if(!frente){
    vec2 p=P(-.045).xy;float a=smoothstep(px,-px,cham(p,vec2(HW,HH),.09));
    vec4 b=texture(bk,uv(vec2(-p.x,p.y)));vec3 k=b.rgb;
    k=mix(k,metal(p,vec3(H.xy,H.z),1.1,k*1.15+.05,.35*step(.5,tier)),.45);
    c=over(c,vec4(k,a));O=vec4(c.rgb,c.a);return;
  }
  vec2 p0=P(0.).xy;float w0=smoothstep(px,-px,cham(p0-vec2(0.,.115),vec2(.555,.735),.16));
  float dentro=smoothstep(px,-px,cham(p0,vec2(HW,HH),.09));
  // fundo
  {vec2 p=P(-.42).xy;
   vec3 k=texture(bg,clamp(vec2(p.x/1.5+.5,.5-(p.y-.115)/1.875),.002,.998)).rgb;
   float s=cham(p0-vec2(0.,.115),vec2(.555,.735),.16);
   k*=smoothstep(.02,-.22,s)*.8+.2;
   k=pow(k,vec3(.82))*1.3;
   c=over(c,vec4(k,w0*dentro));}
  // o 9, entre o fundo e o jogador
  {vec2 p=P(-.2).xy;vec2 u=vec2(p.x/.98+.5,.5-(p.y-.2)/1.52);
   float a=u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.?texture(nv,u).a:0.;
   vec2 e=vec2(.006,0);float hx=texture(nv,u+e.xy).a-texture(nv,u-e.xy).a,hy=texture(nv,u+e.yx).a-texture(nv,u-e.yx).a;
   vec3 k=metal(p,normalize(H+vec3(-hx,hy,0.)*.5),.8+(tier==1.?floor((p.x+p.y)*7.)*.7:0.),tier<.5?vec3(.95,.9,.12):tier<1.5?vec3(.85,.88,.93):cel?vec3(.45,.74,.98):tier>3.5?vec3(1.,.84,.22):vec3(.95,.74,.28),iris);
   float bd=1.-smoothstep(.55,.98,textureLod(nv,u,5.6).a);k*=.75+.5*bd;a*=.34+.66*smoothstep(.1,.5,bd);
   c=over(c,vec4(k,a*w0*dentro*.95));}
  // poeira de luz em três profundidades
  if(tier>.5)for(int i=0;i<3;i++){float fi=float(i);vec2 p=P(-.28+.15*fi).xy*(5.+fi*2.);p.y-=T*(tier>2.5?.16:.05)*(1.+fi*.3);
   vec2 id=floor(p),f=fract(p)-.5;float r=h1(id+fi*17.);f+=(vec2(h1(id+3.),h1(id+7.))-.5)*.6;
   float br=smoothstep(.075,0.,length(f))*step(cel?.5:tier>3.5?.62:.72,r)*(.35+.65*pow(.5+.5*sin(T*1.3+r*40.+dot(H.xy,vec2(9.))),3.));
   vec3 k=mix(vec3(1.,.85,.45),.4+arco(r*3.+dot(H.xy,vec2(1.5))),iris);c.rgb+=k*br*w0*dentro;}
  // moldura
  {vec4 t=texture(fr,uv(p0)),m=texture(fo,uv(p0));
   float s=cham(p0-vec2(0.,.115),vec2(.555,.735),.16);
   vec3 k=t.rgb;k=mix(k,metal(p0,normalize(H+vec3((m.b-.5)*.9,(m.g-.5)*.4,0.)),m.g*6.2832,t.rgb,iris),m.r*(tier<.5?.25:.94));
   float a=dentro*(1.-w0);
   k+=vec3(1.,.95,.8)*smoothstep(.012,0.,abs(s-.006))*(.25+.75*pow(max(0.,dot(normalize(-p0),H.xy*2.)),2.));
   c=over(c,vec4(k,a));}
  // sombra do jogador na moldura e jogador saindo do card
  {vec2 e=vec2(-L.x*.06-.012,.03);vec2 p=P(.0).xy+e;vec2 u=vec2(p.x/1.24+.5,(.93-p.y)/1.65);
   float a=u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.?textureLod(pl,u,3.).a:0.;c.rgb*=1.-.55*a*dentro;}
  {vec2 p=P(.07).xy;vec2 u=vec2(p.x/1.24+.5,(.93-p.y)/1.65);
   if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 t=texture(pl,u);vec3 k=t.rgb;
    float am=smoothstep(.68,.76,k.g/max(k.r,.01))*smoothstep(.35,.6,k.r)*smoothstep(.44,.6,k.r-k.b);
    float l=dot(k,vec3(.3,.6,.1));k=mix(k,k*1.12+.02,.6);
    vec3 cor=tier==1.?vec3(.9,.92,.96):vec3(1.,.8,.3);
    // na Celeste a camisa também acende, de leve, só quando a luz passa
    if(cel){float az=smoothstep(.12,.3,k.b-k.r)*smoothstep(.35,.6,k.b);k=mix(k*1.1,metal(p,H,.9,k*1.25,.12),az*.35);}
    // na Rara a camisa é listrada de amarelo: o brilho só passa, não apaga a cor
    if(tier>.5)k=mix(k*(tier>3.5?1.1:1.),metal(p,H,.6,cor*(.55+l),iris*(tier>3.5?.2:.8)),am*(tier>3.5?.3:.9));
    float dx=textureLod(pl,u+vec2(.012,0.),2.).a-textureLod(pl,u-vec2(.012,0.),2.).a,dy=textureLod(pl,u-vec2(0.,.012),2.).a-textureLod(pl,u+vec2(0.,.012),2.).a;
    float rim=max(0.,-dot(vec2(dx,dy),L.xy))*1.2;k+=(tier==1.?vec3(.8,.9,1.):cel?vec3(.7,.9,1.):vec3(1.,.82,.35))*rim*.7;
    // dos lados ele fica atrás da moldura; por cima, a cabeça sai do card
    float lados=smoothstep(px,-px,abs(p0.x)-mix(.548,.72,solto));c=over(c,vec4(k,t.a*lados*step(-.70,p0.y)));}}
  // placa do nome, na frente de tudo
  {vec2 p=P(.11).xy;vec4 t=vec4(0);if(abs(p.x)<HW&&abs(p.y)<HH)t=texture(pt,uv(p));
   if(t.a>.003){vec3 k=t.rgb/max(t.a,.01);float lum=cel?smoothstep(.1,.25,k.b-k.r):smoothstep(.2,.5,k.r-k.b);
   k=mix(k,metal(p,H,.5,k,iris*.7),lum*.55*step(.5,tier));
   k+=vec3(.12)*pow(max(0.,1.-abs(dot(H.xy,vec2(1.,.4))+p.x*.5)*3.),3.);
   c=over(c,vec4(k,t.a));}}
  // verniz
  float v=pow(max(0.,1.-abs(H.x*1.5+H.y*.7+p0.x*.45-p0.y*.3-.32)*2.6),5.);
  c.rgb+=vec3(1.,.98,.94)*v*(tier<.5?.05:tier>2.5?.24:.2)*dentro;
  // o clarão de quando o card é virado pela primeira vez
  c.rgb+=(tier==1.||cel?vec3(.85,.94,1.):vec3(1.,.86,.45))*brilho*c.a*(.35+.65*exp(-3.*dot(p0,p0)));
  O=vec4(min(c.rgb,1.),c.a);
}`;
