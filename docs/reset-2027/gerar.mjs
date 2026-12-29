import { readFileSync, writeFileSync } from 'node:fs';
import { capitulos, medalhas, degraus, nomeSave, etapas, semanas, decisoes } from './dados.mjs';
const aqui = new URL('.', import.meta.url);
const nove = readFileSync(new URL('../../public/brand/2027/nove-de-respeito.png', aqui)).toString('base64');
const escudo = readFileSync(new URL('../../public/brand/olefoot-icone-yellow-01.svg', aqui)).toString('base64');
const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const milhar = (n) => n.toLocaleString('pt-BR');
const conta = (k) => medalhas.filter((m) => m.save === k).length;
const familias = [...new Set(medalhas.map((m) => m.familia))];

// O 9 da marca em 7 traços, na ordem em que os capítulos pintam.
const TRACOS = ['8,311 79,311 79,344 50,414 8,372', '79,344 122,344 151,414 50,414', '122,242 193,242 193,372 151,414 122,344', '71,216 122,216 122,242 105,242 93,271 42,271', '0,42 71,70 71,216 42,271 0,229', '0,42 42,0 151,0 193,42 122,70 71,70', '122,70 193,42 193,242 122,242'];
const CENTRO = [[42, 350], [101, 385], [158, 300], [84, 246], [34, 145], [97, 38], [158, 145]];
const noveEm = (ate, cls, nums) => `<svg class="${cls}" viewBox="-4 -4 201 422" role="img" aria-label="O 9 com ${ate} de 7 traços pintados">${TRACOS.map((p, i) => `<polygon points="${p}" class="${i < ate ? 'on' : 'off'}"/>`).join('')}${nums ? CENTRO.map(([x, y], i) => `<text x="${x}" y="${y + 9}" class="${i < ate ? 'tn' : 'tf'}">${i + 1}</text>`).join('') : ''}</svg>`;
const OCT = '22,3 78,3 97,22 97,98 78,117 22,117 3,98 3,22';
const OCT2 = '25,10 75,10 90,25 90,95 75,110 25,110 10,95 10,25';
const medalha = (m) => { const t = m.num.length; const fs = t <= 1 ? 76 : t === 2 ? 56 : t === 3 ? 38 : 29;
  return `<li><svg class="md ${m.degrau}" viewBox="0 0 100 120" aria-hidden="true"><polygon class="a" points="${OCT}"/><polygon class="b" points="${OCT2}"/><text x="50" y="${60 + fs * 0.37}" font-size="${fs}">${e(m.num)}</text></svg><b>${e(m.nome)}</b><span>${e(m.como)}</span></li>`; };

const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>9 de Respeito</title>
<meta name="claude:search" content="Plano de lançamento do Olefoot 2027 com o tema 9 de Respeito: modo história em 7 capítulos, 46 medalhas, campanha de 7 semanas, etapas com datas e decisões. Visual de rua em preto, amarelo e ouro, com letra gótica e o número 9 pintado em sete traços.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Geist+Mono:wght@500;700&family=Inter+Tight:wght@400;600&family=Pirata+One&display=swap">
<style>
:root{--k:#0D0D0C;--c:#1C1C1A;--cal:#E9E2D0;--p:#EEE9DF;--s:#BDB8AD;--m:#9A958A;--l:#2E2C28;--r:#F2E61E;--o:#C9A13B}
*{box-sizing:border-box;min-width:0}html{scroll-padding-top:64px}
body{margin:0;color-scheme:dark;background:var(--k);color:var(--p);font:16px/1.55 "Inter Tight",system-ui,sans-serif;overflow-x:clip}
.w{max-width:1160px;margin:auto;padding-inline:max(5vw,16px)}section{padding-block:clamp(44px,6vw,84px)}
h1,h2,h3,p,ul,ol{margin:0}ul,ol{padding:0;list-style:none}p{max-width:68ch}
h1,h2{font-family:"Pirata One",Georgia,serif;font-weight:400;line-height:1;text-wrap:balance}h2{font-size:clamp(36px,5.4vw,56px);margin-bottom:14px}
.g{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;line-height:1.02}
.t{font-family:"Geist Mono",ui-monospace,monospace;font-size:13px;font-weight:700}
.lead{color:var(--s);font-size:17px}
/* muro amarelo: o ingresso da Home em tamanho de pôster */
.muro{background:var(--r);color:var(--k);position:relative;overflow:hidden;padding:0}
.muro:before{content:"";position:absolute;inset:0 0 auto;height:190px;background:repeating-linear-gradient(45deg,#0d0d0c40 0 1.5px,#0000 1.5px 26px),repeating-linear-gradient(-45deg,#0d0d0c40 0 1.5px,#0000 1.5px 26px);-webkit-mask:linear-gradient(#000,#0000);mask:linear-gradient(#000,#0000)}
.muro:after{content:"";position:absolute;right:0;bottom:0;width:60%;height:70%;background:radial-gradient(#0d0d0c55 1.6px,#0000 2px) 0 0/11px 11px;-webkit-mask:radial-gradient(at 100% 100%,#000,#0000 68%);mask:radial-gradient(at 100% 100%,#000,#0000 68%)}
.muro .w{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:32px;align-items:center;padding-block:clamp(36px,5vw,64px)}
h1{font-size:clamp(56px,10vw,124px);line-height:.84}
.muro .lead{color:var(--k);font-size:18px;margin-top:20px;max-width:46ch}
.logo{width:42px;height:42px;background:var(--k);-webkit-mask:url(data:image/svg+xml;base64,${escudo}) center/contain no-repeat;mask:url(data:image/svg+xml;base64,${escudo}) center/contain no-repeat;margin-bottom:26px}
.camisa{justify-self:center;width:min(100%,350px);aspect-ratio:460/690;background:var(--k);-webkit-mask:url(data:image/png;base64,${nove}) 50% 45%/132% auto no-repeat;mask:url(data:image/png;base64,${nove}) 50% 45%/132% auto no-repeat}
.dado{display:flex;flex-wrap:wrap;gap:10px 28px;margin-top:26px;border-top:3px solid var(--k);padding-top:16px}.dado b{display:block;font-size:34px}
.pic{height:12px;background:radial-gradient(circle at 6px 0,var(--k) 4px,#0000 4.5px) 0 0/14px 12px var(--r)}
nav{position:sticky;top:0;z-index:5;background:var(--k);border-bottom:2px solid var(--l)}nav .w{display:flex;gap:24px;overflow-x:auto}nav a{flex:none;color:var(--p);text-decoration:none;padding:15px 0;font-size:17px}nav a:hover,nav a:focus-visible{color:var(--r)}:focus-visible{outline:2px solid var(--r);outline-offset:3px}
.dupla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px;margin-top:30px}
.lambe{background:var(--cal);color:var(--k);padding:26px;transform:rotate(-.8deg);box-shadow:6px 6px 0 #000}.lambe+.lambe{background:var(--c);color:var(--p);transform:rotate(.6deg);border:3px solid var(--o)}
.lambe h3,.bx h3{font-size:25px;margin-bottom:8px}
/* capítulos */
svg .on{fill:var(--r)}svg .off{fill:none;stroke:#6B6860;stroke-width:2;stroke-dasharray:6 5}svg .on{stroke:var(--k);stroke-width:4}
.n9 text{font:28px Anton,Impact,sans-serif;text-anchor:middle}.tn{fill:var(--k)}.tf{fill:var(--m)}
.abre{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:40px;align-items:center}.abre .n9{width:100%}
.cap{display:grid;grid-template-columns:104px minmax(0,1fr);gap:clamp(18px,4vw,48px);padding-block:44px;border-top:2px solid var(--l)}
.cap>svg{width:100%}.cap h3{font:400 clamp(44px,7vw,76px)/.9 "Pirata One",Georgia,serif}.cap .o{font-size:20px;color:var(--r);margin-bottom:8px}
.cena{font-size:18px;margin-block:18px 22px}.cena+.gr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 32px}
.gr b{display:block;font-family:"Geist Mono",monospace;font-size:13px;color:var(--m)}.gr li{padding-left:18px;position:relative}.gr li:before{content:"";position:absolute;left:0;top:.6em;width:8px;height:8px;background:var(--r)}
.man{display:inline-block;background:var(--cal);color:var(--k);padding:12px 16px 10px;font-size:clamp(19px,2.8vw,28px);margin-top:24px;transform:rotate(-1.2deg)}
.c7 h3{color:var(--o)}
/* medalhas */
.esc{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:26px 0 8px}.esc div{padding:16px}.esc b{font-size:24px;display:block}
.e1{background:var(--cal);color:var(--k)}.e2{background:var(--r);color:var(--k)}.e3{background:var(--k);border:3px solid var(--o)}.e4{background:var(--o);color:var(--k)}
.fam{font-size:26px;margin:40px 0 16px}.fam span{color:var(--m)}
.ms{display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:24px 16px}.ms li{display:flex;flex-direction:column}.ms b{font:400 23px/1 "Pirata One",Georgia,serif;margin:10px 0 4px}.ms span{font-size:14px;line-height:1.35;color:var(--s)}
.md{width:104px}.md text{font-family:Anton,Impact,sans-serif;text-anchor:middle}
.md .b{fill:none;stroke-width:1.6}.chao .a{fill:var(--cal);stroke:var(--k);stroke-width:3;stroke-dasharray:7 5}.chao .b{stroke:none}.chao text{fill:none;stroke:var(--k);stroke-width:2}
.corre .a{fill:var(--r)}.corre .b{stroke:var(--k)}.corre text{fill:var(--k)}
.respeito .a{fill:var(--k);stroke:var(--o);stroke-width:5}.respeito .b{stroke:none}.respeito text{fill:var(--p)}
.lenda .a{fill:var(--o)}.lenda .b{stroke:var(--k);stroke-width:2.4}.lenda text{fill:var(--k)}
.tres{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin-top:44px}.bx{background:var(--c);padding:24px}.bx li+li{margin-top:9px}
/* campanha */
.sem{display:grid;grid-template-columns:repeat(7,minmax(104px,1fr));gap:8px;margin-top:30px;overflow-x:auto}.sem li{background:var(--c);padding:14px}.sem svg{width:62px;display:block;margin-bottom:12px}.sem b{font:400 25px/1 "Pirata One",Georgia,serif;display:block}.sem span{font-size:14px;color:var(--s)}
.frase{font:400 clamp(38px,7vw,84px)/.95 "Pirata One",Georgia,serif;margin:0 0 20px;max-width:none}
.am{background:var(--r);color:var(--k)}.am .lead{color:var(--k)}.am .sem li{background:var(--k);color:var(--p)}.am .bx{background:var(--k);color:var(--p)}
/* etapas */
.et{margin-top:28px}.et li{display:grid;grid-template-columns:150px minmax(0,1.1fr) minmax(0,1.2fr) minmax(0,1.2fr);gap:8px 26px;padding:22px 0;border-top:2px solid var(--l)}.et h3{font-size:22px}.et .d{color:var(--r);font-size:19px}.et i{font-style:normal;color:var(--m);display:block;font-size:14px}.et li:last-child{background:var(--r);color:var(--k);padding-inline:18px}.et li:last-child .d,.et li:last-child i{color:var(--k)}
.de{counter-reset:d;margin-top:28px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.de li{border:3px solid var(--o);padding:20px}.de h3{font-size:23px;color:var(--o);margin-bottom:6px}.de p+p{color:var(--s);margin-top:6px}
footer{border-top:2px solid var(--l);color:var(--m);font-size:14px;padding-block:28px}
@media(max-width:900px){.et li{grid-template-columns:minmax(0,1fr)}.tres{grid-template-columns:minmax(0,1fr)}}
@media(max-width:620px){.muro .w{grid-template-columns:minmax(0,1fr)}.camisa{width:210px;order:-1;justify-self:center}.logo{display:none}.dupla,.de,.cena+.gr{grid-template-columns:minmax(0,1fr)}.cap{grid-template-columns:54px minmax(0,1fr)}.abre{grid-template-columns:minmax(0,1fr) 92px;gap:18px}.esc{grid-template-columns:repeat(2,minmax(0,1fr))}.ms{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head><body>
<header class="muro"><div class="w"><div><div class="logo"></div><h1>9 de Respeito</h1>
<p class="lead">Uma camisa 9 sem dono, uma cidade em sete capítulos e um muro que ganha um traço por semana. Esse é o reset do Olefoot em 2027.</p>
<div class="dado"><div><b class="g">9 de abril</b>lançamento proposto</div><div><b class="g">7</b>capítulos</div><div><b class="g">${medalhas.length}</b>medalhas</div></div></div><div class="camisa" role="img" aria-label="Camisa 9 de respeito, arte da marca Olefoot"></div></div></header><div class="pic"></div>
<nav aria-label="Seções"><div class="w g"><a href="#visual">Visual</a><a href="#historia">História</a><a href="#medalhas">Medalhas</a><a href="#campanha">Campanha</a><a href="#etapas">Etapas</a><a href="#decisoes">Decisões</a></div></nav>
<main>
<section id="visual"><div class="w"><h2>Amarelo chama. Ouro premia.</h2><p class="lead">Você tem razão: o jogo de hoje é mais forte que o "asfalto e ouro" que eu descrevi. O que faz a Home bonita é o ingresso amarelo, o alambrado, a letra gótica e o 9. A campanha parte daí.</p>
<div class="dupla"><div class="lambe"><h3 class="g">O que manda em 2027</h3><p>Amarelo em bloco cheio, preto e papel colado torto. O 9 da marca é a peça central. O ouro só aparece quando alguém ganhou alguma coisa.</p></div><div class="lambe"><h3 class="g">Onde o jogo ainda não chegou lá</h3><p>Carreira e Eventos são listas de caixas finas, sem nada da força da Home. É ali que moram medalhas e história, então são as duas telas que sobem de nível primeiro.</p></div></div></div></section>
<section id="historia"><div class="w"><div class="abre"><div><h2>A camisa que ninguém veste</h2><p class="lead">Você e Ícaro montaram um time de várzea. Na véspera da final, ele vendeu o time e o campo. Naquela noite, alguém arrancou da parede a camisa 9 da cidade. Um ano depois, você volta com um craque desconhecido. Cada chefe vencido pinta um traço do 9 na parede do Terrão.</p><p style="margin-top:16px">O placar é sempre do motor: a história nunca decide quem ganha. Perder abre outra cena e a revanche. Todos os personagens e lugares são inventados.</p></div>${noveEm(7, 'n9', true)}</div>
<div style="height:36px"></div>
${capitulos.map((c) => `<article class="cap c${c.n}">${noveEm(c.n, '', false)}<div><p class="o g">Capítulo ${c.n} · ${e(c.lugar)}</p><h3>${e(c.nome)}</h3><p style="margin-top:12px"><b>${e(c.chefe)}</b>, ${e(c.quem)}.</p><p class="cena">${e(c.cena)}</p><div class="gr"><div><b>O jogo do chefe</b>${e(c.regra)}</div><div><b>Missões</b><ul>${c.missoes.map((m) => `<li>${e(m)}</li>`).join('')}</ul></div><div><b>A escolha</b>${e(c.escolha)}</div><div><b>Se perder</b>${e(c.perdeu)}</div><div><b>O que libera</b>${e(c.libera)}</div><div><b>Prêmio</b>${milhar(c.exp)} EXP, uma vez só</div></div><p class="man g">${e(c.capa)}</p></div></article>`).join('')}
</div></section>
<section id="medalhas" style="background:#141413"><div class="w"><h2>Toda medalha é um número de camisa</h2><p class="lead">O formato sai do 9: cantos cortados e número grande. A raridade usa os quatro degraus que as cartas do jogo já têm. Aqui estão os esboços; o desenho final entra no Figma, com a arte de cada uma atrás do número.</p>
<div class="esc"><div class="e1"><b class="g">Chão</b>o começo</div><div class="e2"><b class="g">Corre</b>quem foi atrás</div><div class="e3"><b class="g">Respeito</b>poucos têm</div><div class="e4"><b class="g">Lenda</b>o topo</div></div>
${familias.map((f) => { const l = medalhas.filter((m) => m.familia === f); return `<h3 class="fam g">${e(f)} <span>${l.length}</span></h3><ul class="ms">${l.map(medalha).join('')}</ul>`; }).join('')}
<div class="tres"><div class="bx"><h3 class="g">Quem já joga ganha</h3><ul><li><b>${conta('ja')}</b> saem na hora: o save já guarda o fato.</li><li><b>${conta('ajuste')}</b> pedem um ajuste para ler ou guardar o fato.</li><li><b>${conta('novo')}</b> começam a contar no lançamento.</li></ul></div>
<div class="bx"><h3 class="g">Ordem do desenho</h3><ul><li><b>4</b> pilotos: Fraldinha, Goleada, Campeão da copa e 9 de Respeito.</li><li><b>8</b> restantes da história.</li><li><b>7</b> restantes da carreira.</li><li><b>27</b> das outras famílias.</li></ul></div>
<div class="bx"><h3 class="g">No jogo</h3><ul><li>Parede de medalhas na Carreira; bloqueada é só o contorno.</li><li>Três favoritas no perfil.</li><li>Conquista nova: o adesivo bate no muro e assenta, em até 2 segundos.</li><li>Vai no cartão de compartilhar, sem foto.</li></ul></div></div>
<div class="lambe" style="margin-top:34px"><h3 class="g">Medalha antes do reset, sempre</h3><p>A virada de temporada apaga vitórias, sequência, goleada recorde e títulos do save. Se ela acontecer antes, o manager perde a prova de Primeira vitória, Goleada, Muralha, Liga Olé, Legends Cup e Dinastia. Por isso as medalhas entram em fevereiro, ficam numa lista permanente, e a virada só vem em abril.</p></div></div></section>
<section id="campanha" class="am"><div class="w"><p class="frase">Respeito não se compra. Se veste.</p><p class="lead">De 2 a 8 de abril, uma pergunta nas redes: "Quem veste a 9?". Só o muro vazio, sem logo do jogo na primeira peça. Dia 9, o primeiro traço. Depois, toda sexta tem capítulo, traço e capa novos.</p>
<ul class="sem">${capitulos.map((c, i) => `<li>${noveEm(c.n, '', false)}<b>${e(c.nome)}</b><span>${semanas[i]}</span></li>`).join('')}</ul>
<div class="tres"><div class="bx"><h3 class="g">Toda sexta</h3><ul><li>Capítulo novo às 19h.</li><li>Vídeo curto do traço sendo pintado.</li><li>Capa da Resenha com o nome do clube, pronta para compartilhar.</li></ul></div>
<div class="bx"><h3 class="g">Um craque por semana</h3><ul><li>Página pública do jogador, com arte nova e botão "Jogar".</li><li>Só com autorização assinada de nome e imagem.</li><li>Hoje a página cai no login e o link não mostra o jogador. Isso se resolve antes.</li></ul></div>
<div class="bx"><h3 class="g">O que medir</h3><ul><li>Quem abre o link e cria conta.</li><li>Quem termina o capítulo 1.</li><li>Quem volta na sexta seguinte.</li><li>Capas compartilhadas e contas que vieram delas.</li></ul></div></div></div></section>
<section id="etapas"><div class="w"><h2>Do papel ao muro</h2><p class="lead">As datas são metas contadas de trás para frente a partir de 9 de abril. Cada etapa só fecha quando o critério passa. O que mais pode atrasar são aprovações, autorizações de jogadores e trilha sonora.</p>
<ol class="et">${etapas.map((x) => `<li><div class="d g">${e(x.ate)}</div><h3 class="g">${e(x.nome)}</h3><div><i>Você</i>${e(x.voce)}<i style="margin-top:8px">Claude</i>${e(x.eu)}</div><div><i>Fecha quando</i>${e(x.pronto)}</div></li>`).join('')}</ol>
<div class="tres"><div class="bx"><h3 class="g">Se apertar</h3><p>Corta nesta ordem: missões extras, abertura animada, trilha por bairro. Capítulo e chefe não se cortam.</p></div><div class="bx"><h3 class="g">Chefe justo</h3><p>Meta de calibragem para a primeira tentativa: perto de 70% de vitória no capítulo 1, descendo até perto de 40% no 7. Medida em 1.000 partidas por chefe.</p></div><div class="bx"><h3 class="g">Cuidados</h3><p>Nada copiado de Need for Speed. Música só própria ou licenciada. Nenhum personagem parecido com pessoa real. Teste em celular de verdade antes de abril.</p></div></div></div></section>
<section id="decisoes" style="padding-top:0"><div class="w"><h2>O que só você decide</h2><p class="lead">Deixei uma recomendação em cada uma. Se concordar com todas, basta dizer "fechado".</p><ul class="de">${decisoes.map(([t, r, n]) => `<li><h3 class="g">${e(t)}</h3><p>${e(r)}</p><p>${e(n)}</p></li>`).join('')}</ul></div></section>
</main><footer><div class="w">Proposta de 29/12/2026. Nada daqui está no jogo ainda.</div></footer></body></html>`;
writeFileSync(new URL('pagina.html', aqui), html);

const md = `# 9 de Respeito — plano do reset 2027

> Gerado por \`node docs/reset-2027/gerar.mjs\` a partir de \`dados.mjs\`. Não edite à mão.
> 29/12/2026 · proposta, nada implementado. Substitui \`docs/RESET-2027.md\`.

## Ideia
Uma camisa 9 sem dono, 7 capítulos, um traço do 9 no muro por capítulo. Frase: **"Respeito não se compra. Se veste."**
Visual: parte da Home atual (ingresso amarelo, alambrado, Pirata One, o 9). Amarelo chama, ouro premia.
Carreira e Eventos são as primeiras telas a subir para o nível da Home.

## História
Regras: o placar é sempre do motor; perder abre revanche; personagens e lugares inventados; sem compra que pule capítulo.
O 9 é pintado de baixo para cima, um traço por capítulo.

${capitulos.map((c) => `### ${c.n}. ${c.nome} — ${c.lugar}
**Chefe:** ${c.chefe}, ${c.quem}. **Capa:** "${c.capa}"

${c.cena}

- **Jogo do chefe:** ${c.regra}
- **No motor:** ${c.motor}
- **Missões:** ${c.missoes.join(' · ')}
- **Escolha:** ${c.escolha}
- **Se perder:** ${c.perdeu}
- **Libera:** ${c.libera} · ${milhar(c.exp)} EXP (uma vez)
`).join('\n')}
## Medalhas (${medalhas.length})
Degraus: ${Object.values(degraus).join(' → ')} (os mesmos das cartas, \`DEGRAU_CLASSES\`). Save: ${conta('ja')} na hora, ${conta('ajuste')} pedem ajuste, ${conta('novo')} a partir do lançamento.

| Família | Medalha | Número | Como ganha | Degrau | Quem já joga |
|---|---|---|---|---|---|
${medalhas.map((m) => `| ${m.familia} | ${m.nome} | ${m.num} | ${m.como} | ${degraus[m.degrau]} | ${nomeSave[m.save]} |`).join('\n')}

### Implementação
1. Catálogo puro \`src/medalhas/catalogo.ts\`: id fixo, degrau, condição sobre o save.
2. Lista permanente no save **fora** de \`CAMPOS_DA_TEMPORADA\` (\`src/game/temporada.ts\`), com união entre aparelhos em \`onboarding_flags\`, como \`missoesResgatadas\`.
3. **Conceder antes de \`semPontosDeTemporadaVelha\` apagar os campos.** Sem isso somem as provas de Primeira vitória, Goleada, Muralha, Liga Olé, Legends Cup e Dinastia.
4. Manager do Mês, Best Manager e Topo da escada: a verdade vem do servidor.
5. Galeria em \`Carreira.tsx\`, três favoritas no perfil, \`cartao.ts\`, animação no \`MarcoCard.tsx\`.
6. Régua \`npm run test:medalhas\`: save antigo recebe tudo uma vez, virada não apaga, dois aparelhos não duplicam.

### História no código
- Partida do capítulo reconhecida pelo id do adversário (\`historia-c1\`…), como \`classico-…\` e \`copafds-…\`.
- EXP e medalha com chave de resgate única por capítulo.
- Liberação semanal por data de Brasília, conferida no servidor.
- Mapa, quadrinhos, roteiro PT/EN e trilha são trabalho novo.

## Campanha
- 2 a 8/4: "Quem veste a 9?", muro vazio.
- ${capitulos.map((c, i) => `${semanas[i]}: ${c.nome}`).join(' · ')}
- Toda sexta: capítulo, vídeo do traço, capa compartilhável e página de um craque **com autorização assinada**.
- Páginas: tirar \`/legend/:id\` de \`RequireRegistration\` e gerar o HTML com título e imagem de cada jogador.
- Medir: link → conta, fim do capítulo 1, volta na sexta seguinte, capas compartilhadas → contas.

## Etapas
| Até | Etapa | Fundador | Claude | Fecha quando |
|---|---|---|---|---|
${etapas.map((x) => `| ${x.ate} | ${x.nome} | ${x.voce} | ${x.eu} | ${x.pronto} |`).join('\n')}

Corte, se apertar: missões extras → abertura animada → trilha por bairro. Nunca capítulo ou chefe.
Calibragem: ~70% de vitória na primeira tentativa no capítulo 1 até ~40% no 7, em 1.000 partidas por chefe.

## Decisões do fundador
${decisoes.map(([t, r, n]) => `- **${t}.** ${r} ${n}`).join('\n')}
`;
writeFileSync(new URL('PLANO.md', aqui), md);
console.log(medalhas.length, conta('ja'), conta('ajuste'), conta('novo'), familias.map((f) => f + medalhas.filter((m) => m.familia === f).length).join(' '));
