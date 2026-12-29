import { readFileSync, writeFileSync } from 'node:fs';
import { dims, capitulos, medalhas, degraus, nomeSave, semana, vende, naoVende, lacos, metas, riscos, etapas, decisoes } from './dados.mjs';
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

const D5 = dims.map(([k, n]) => [k, n]);
const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>9 de Respeito</title>
<meta name="claude:search" content="Plano do Olefoot 2027, tema 9 de Respeito, em cinco dimensões: amor pelo futebol, engajamento, expansão do jogo, viral e comercial. Traz 7 capítulos, 47 medalhas, simulador de resultado, provas, etapas e decisões. Quem abre pode escrever um nome na camisa 9. Visual de rua em preto, amarelo e ouro.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Inter+Tight:wght@400;600&family=Pirata+One&display=swap">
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

.muro .w{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}h1{font-size:clamp(50px,8vw,104px);line-height:.86}
.muro label{display:block;font-weight:600;margin:26px 0 8px}.muro input{width:100%;max-width:400px;background:var(--k);color:var(--p);border:0;padding:12px 16px;font:400 30px "Pirata One",Georgia,serif;min-height:58px;border-radius:0}.muro input:focus-visible{outline:3px solid var(--k);outline-offset:3px}.muro small{display:block;font-size:14px;margin-top:8px;max-width:44ch}
.cam{width:min(100%,440px);justify-self:center;transform:rotate(2deg)}.cam text{font-family:Anton,Impact,sans-serif;fill:var(--r);text-anchor:middle}
.dm{margin-top:30px}.dm li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1.3fr);gap:6px 30px;padding:20px 0;border-top:2px solid var(--l);align-items:baseline}.dm h3{font:400 clamp(30px,4vw,42px)/1 "Pirata One",Georgia,serif}.dm li:first-child{background:var(--r);color:var(--k);padding:26px 22px;border:0}.dm p+p{font-weight:600}
.sn{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:28px}.sn li{background:var(--c);padding:18px}.sn li:last-child{background:var(--r);color:var(--k)}.sn b{display:block;font-size:14px}.sn h3{font-size:24px;margin:2px 0 8px}.sn span{font-size:15px}
.gr3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 26px}.gr3 b,.d5 b{display:block;font-size:14px;color:var(--m)}
.d5{margin-top:24px;background:var(--c)}.d5 li{display:grid;grid-template-columns:128px minmax(0,1fr);gap:16px;padding:11px 18px;border-bottom:2px solid var(--k)}.d5 li:first-child b{color:var(--r)}.d5 li:last-child b{color:var(--o)}
table{width:100%;border-collapse:collapse;margin-top:28px}th{text-align:left;font-size:14px;color:var(--m);font-weight:600}td,th{padding:13px 16px 13px 0;border-bottom:2px solid var(--l);vertical-align:top}td:first-child{font:400 21px/1.15 Anton,Impact,sans-serif;text-transform:uppercase}
.sim{background:var(--c);padding:clamp(18px,3vw,32px);margin-top:34px;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:34px}.sim h3{font-size:26px;margin-bottom:12px}.sim label{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;font-size:15px;margin-top:10px}.sim output{font-weight:600;color:var(--r)}.sim input{grid-column:1/-1;width:100%;accent-color:var(--r);height:44px;margin:0}.res b{display:block;font:400 clamp(40px,6vw,64px)/1 Anton,Impact,sans-serif;color:var(--o)}.res div+div{margin-top:20px}.res p{font-size:15px;color:var(--s);margin-top:20px}
.et .pt{background:var(--c);padding-inline:18px;border-top-color:var(--o)}.et .pt .d,.et .pt h3{color:var(--o)}
.mt li{display:grid;grid-template-columns:150px minmax(0,1fr) 90px;gap:20px;align-items:center;padding:14px 0;border-top:2px solid var(--l)}.mt{margin-top:26px}.mt h3{font-size:21px}.mt b{font:400 44px/1 Anton,Impact,sans-serif;color:var(--r);text-align:right}
.am .lambe{background:var(--k);color:var(--p);transform:none;box-shadow:none}
@media(max-width:900px){.et li,.dm li{grid-template-columns:minmax(0,1fr)}.tres,.sim{grid-template-columns:minmax(0,1fr)}.sn{grid-template-columns:repeat(2,minmax(0,1fr))}.gr3{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.muro .w,.dupla,.de,.gr3,.sn{grid-template-columns:minmax(0,1fr)}.cam{width:min(100%,300px)}.logo{margin-bottom:16px}.cap{grid-template-columns:44px minmax(0,1fr)}.abre{grid-template-columns:minmax(0,1fr) 92px;gap:18px}.esc,.ms{grid-template-columns:repeat(2,minmax(0,1fr))}.d5 li{grid-template-columns:minmax(0,1fr);gap:0}.mt li{grid-template-columns:minmax(0,1fr) 70px;gap:4px 14px}.mt h3{grid-column:1/-1}.stack thead{display:none}.stack tr{display:block;padding:14px 0;border-bottom:2px solid var(--l)}.stack td{display:block;border:0;padding:2px 0}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<header class="muro"><div class="w"><div><div class="logo"></div><h1>Quem é o teu 9 de respeito?</h1>
<p class="lead">O reset do Olefoot começa com uma pergunta, não com um anúncio. Cada pessoa dá à camisa 9 o nome de quem lhe ensinou a amar futebol, e joga sete capítulos para merecer vesti-la.</p>
<label for="nome">Experimente: escreva um nome</label><input id="nome" maxlength="16" autocomplete="off" value="Seu Nelson"><small>"Seu Nelson" é um exemplo. O que você escrever fica só nesta tela.</small></div>
<svg class="cam" viewBox="0 0 440 480" role="img" aria-label="Costas de uma camisa preta com o nome escrito acima do número 9"><path d="M150 22Q220 58 290 22L352 44 432 128 372 184 344 158V462H96V158L68 184 8 128 88 44Z" fill="#0D0D0C"/><path d="M150 22Q220 58 290 22" fill="none" stroke="#C9A13B" stroke-width="7"/><path d="M96 446H344M20 116 80 172M420 116 360 172" stroke="#C9A13B" stroke-width="5" fill="none"/><text id="costas" x="220" y="112" font-size="36">SEU NELSON</text><svg x="105" y="126" width="230" height="306" viewBox="60 200 476 560"><image href="data:image/png;base64,${nove}" width="596" height="842"/></svg></svg></div></header><div class="pic"></div>
<nav aria-label="Seções"><div class="w g"><a href="#ideia">Ideia</a><a href="#semana">Semana</a><a href="#historia">Capítulos</a><a href="#viral">Viral</a><a href="#comercial">Comercial</a><a href="#medalhas">Medalhas</a><a href="#etapas">Provas e etapas</a><a href="#decisoes">Decisões</a></div></nav>
<main>
<section id="ideia"><div class="w"><h2>O amor manda, o resto obedece</h2><p class="lead">O plano anterior tinha história e medalhas, mas quase não mexia no jogo, não dizia o que vende e não dava um motivo pessoal para alguém compartilhar. Este parte de uma regra: nada entra se não servir a pelo menos três das cinco dimensões, e uma delas tem que ser o amor pelo futebol.</p>
<ul class="dm">${dims.map(([, n, r, c]) => `<li><h3>${e(n)}</h3><p>${e(r)}</p><p>${e(c)}</p></li>`).join('')}</ul></div></section>
<section id="semana" style="background:#141413"><div class="w"><h2>O chefe é o motivo da semana</h2><p class="lead">A força do chefe é fixa. Se ele crescesse junto com o seu time, treinar e contratar não serviria para nada. Aqui, criar, treinar, comprar, revelar e chamar um amigo viram respostas para um problema: ganhar da Dona Cida.</p>
<ul class="sn">${semana.map(([a, b, c]) => `<li><b>${e(a)}</b><h3 class="g">${e(b)}</h3><span>${e(c)}</span></li>`).join('')}</ul></div></section>
<section id="historia"><div class="w"><div class="abre"><div><h2>Sete capítulos, sete partes novas do jogo</h2><p class="lead">Você e Ícaro montaram um time de várzea. Na véspera da final, ele vendeu o time e o campo, e naquela noite alguém arrancou da parede a camisa 9 da cidade. Um ano depois, você volta. Cada chefe vencido pinta um traço do 9.</p><p style="margin-top:16px">O nome que você escreve no capítulo 1 reaparece nas costas da camisa no 6 e entra em campo no 7. O placar é sempre do motor, e personagens e lugares são inventados.</p></div>${noveEm(7, 'n9', true)}</div><div style="height:36px"></div>
${capitulos.map((c) => `<article class="cap c${c.n}">${noveEm(c.n, '', false)}<div><p class="o g">Capítulo ${c.n} · ${e(c.lugar)}</p><h3>${e(c.nome)}</h3><p style="margin-top:12px"><b>${e(c.chefe)}</b>, ${e(c.quem)}.</p><p class="cena">${e(c.cena)}</p><div class="gr3"><div><b>O jogo do chefe</b>${e(c.jogo)}</div><div><b>A escolha</b>${e(c.escolha)}</div><div><b>Se perder</b>${e(c.perdeu)}</div></div><ul class="d5">${D5.map(([k, n]) => `<li><b>${e(k === 'expansao' ? 'Fica no jogo' : k === 'amor' ? 'Amor' : n)}</b>${e(c[k])}</li>`).join('')}</ul><p class="man g">${e(c.capa)}</p></div></article>`).join('')}
</div></section>
<section id="viral" class="am"><div class="w"><p class="frase">Ninguém manda anúncio no grupo da família. Manda o nome do avô.</p><p class="lead">São três motivos para compartilhar, do mais emocional ao mais provocador. Os craques entram respondendo à mesma pergunta que todo mundo.</p><div class="tres">${lacos.map(([t, a, b]) => `<div class="bx"><h3 class="g">${e(t)}</h3><p>${e(a)}</p><p style="margin-top:12px;color:var(--s)">${e(b)}</p></div>`).join('')}</div>
<div class="lambe" style="margin-top:22px"><h3 class="g">O que já existe para isso</h3><p>Duelo ao vivo por link, plano salvo de quem está ausente, arena, cartão sem foto e uma página pública de lenda em /playervip, melhor base do que a que indiquei antes. Falta o Muro, jogar sem conta e a prévia certa do link no WhatsApp.</p></div></div></section>
<section id="comercial"><div class="w"><h2>Vende a camisa, nunca o respeito</h2><p class="lead">O Mercado do jogo já diz: "Respeito não se compra. Carta sim." A história inteira é grátis e dá para terminar sem gastar. O dinheiro vem de identidade, memória e marcas.</p>
<table class="stack"><thead><tr><th>Produto</th><th>O que é</th><th>Entra em</th><th>Situação</th></tr></thead><tbody>${vende.map((r) => `<tr>${r.map((x) => `<td>${e(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>
<div class="lambe" style="margin-top:34px"><h3 class="g">Não se vende</h3><p>${naoVende.map(e).join('. ')}.</p></div>
<div class="sim"><div><h3 class="g">Quanto isso pode dar</h3><p style="font-size:15px;color:var(--s)">Os valores iniciais são hipóteses minhas, não dados do Olefoot. Mexa para ver o que mais pesa.</p>
${[['n', 'Pessoas que chegam pela campanha', 1000, 100000, 1000, 10000], ['a', 'Escrevem um nome (%)', 5, 95, 5, 60], ['v', 'Pessoas novas por nome escrito', 0, 1.2, 0.05, 0.3], ['j', 'De quem escreve, criam conta (%)', 5, 90, 5, 40], ['p', 'Das contas, compram algo (%)', 0.5, 15, 0.5, 3], ['t', 'Gasto por comprador (R$)', 5, 150, 5, 25]].map(([id, l, mi, ma, st, va]) => `<label for="s-${id}">${l}<output id="o-${id}">${va}</output><input type="range" id="s-${id}" min="${mi}" max="${ma}" step="${st}" value="${va}"></label>`).join('')}</div>
<div class="res" aria-live="polite"><div><b id="r1"></b>nomes no Muro</div><div><b id="r2"></b>contas novas</div><div><b id="r3"></b>receita bruta</div><p id="r4"></p></div></div></div></section>
<section id="medalhas" style="background:#141413"><div class="w"><h2>Toda medalha é um número de camisa</h2><p class="lead">São ${medalhas.length}, com os cantos cortados do 9 e os quatro degraus que as cartas do jogo já usam. ${conta('ja')} saem na hora para quem já cumpriu, ${conta('ajuste')} pedem ajuste e ${conta('novo')} começam a contar com a novidade. Estes são esboços; a arte final vai para o Figma.</p>
<div class="esc"><div class="e1"><b class="g">Chão</b>o começo</div><div class="e2"><b class="g">Corre</b>quem foi atrás</div><div class="e3"><b class="g">Respeito</b>poucos têm</div><div class="e4"><b class="g">Lenda</b>o topo</div></div>
${familias.map((f) => { const l = medalhas.filter((m) => m.familia === f); return `<h3 class="fam g">${e(f)} <span>${l.length}</span></h3><ul class="ms">${l.map(medalha).join('')}</ul>`; }).join('')}
<div class="lambe" style="margin-top:40px"><h3 class="g">Medalha antes do reset, sempre</h3><p>A virada de temporada apaga vitórias, sequência, goleada recorde e títulos do save. Por isso as medalhas entram em fevereiro, numa lista permanente, e a virada só vem no lançamento.</p></div></div></section>
<section id="etapas"><div class="w"><h2>Investir por provas</h2><p class="lead">Nenhuma etapa cara começa antes de uma barata provar que vale. As metas são hipóteses de partida; o teste do Muro e o capítulo 1 dão os números reais.</p>
<ul class="mt">${metas.map(([d, q, n]) => `<li><h3 class="g">${e(d)}</h3><p>${e(q)}</p><b>${n}</b></li>`).join('')}</ul>
<ol class="et" style="margin-top:56px">${etapas.map((x) => `<li${x.porta ? ' class="pt"' : ''}><div class="d g">${e(x.ate)}</div><h3 class="g">${e(x.nome)}</h3><div><i>Você</i>${e(x.voce)}<i style="margin-top:8px">Claude</i>${e(x.eu)}</div><div><i>Segue se</i>${e(x.pronto)}</div></li>`).join('')}</ol>
<h2 style="margin-top:80px">O que pode dar errado</h2><ul class="dm">${riscos.map(([t, x]) => `<li style="all:unset;display:block;padding:18px 0;border-top:2px solid var(--l)"><h3 class="g" style="font-family:Anton,Impact,sans-serif;font-size:22px;margin-bottom:4px">${e(t)}</h3><p style="font-weight:400">${e(x)}</p></li>`).join('')}</ul></div></section>
<section id="decisoes" style="background:#141413"><div class="w"><h2>O que só você decide</h2><p class="lead">Há uma recomendação em cada uma.</p><ul class="de">${decisoes.map(([t, r, n]) => `<li><h3 class="g">${e(t)}</h3><p>${e(r)}</p><p>${e(n)}</p></li>`).join('')}</ul></div></section>
</main><footer><div class="w">Proposta de 29/12/2026, versão 2. Nada daqui está no jogo ainda.</div></footer>
<script>{
const $ = (i) => document.getElementById(i), nome = $('nome'), costas = $('costas');
const veste = () => { const t = nome.value.trim().toLocaleUpperCase('pt-BR'); costas.textContent = t; costas.setAttribute('font-size', Math.min(42, 400 / Math.max(t.length, 1))); };
const f = (x) => Math.round(x).toLocaleString('pt-BR');
const conta = () => { const v = {}; for (const k of 'navjpt') { v[k] = +$('s-' + k).value; $('o-' + k).textContent = v[k].toLocaleString('pt-BR'); }
  let nomes = 0, onda = v.n * v.a / 100; for (let i = 0; i < 7; i++) { nomes += onda; onda *= v.v; }
  const contas = nomes * v.j / 100, r = contas * v.p / 100 * v.t;
  $('r1').textContent = f(nomes); $('r2').textContent = f(contas); $('r3').textContent = 'R$ ' + f(r);
  $('r4').textContent = (v.v >= 1 ? 'Cada nome traz pelo menos outro: aqui a campanha cresce sozinha.' : 'Os convites somam ' + f((nomes / (v.n * v.a / 100) - 1) * 100) + '% ao que a divulgação trouxe.') + ' Conta de 7 rodadas de convite, sem marcas, impostos, taxas nem repasse aos atletas.'; };
nome.addEventListener('input', veste); for (const k of 'navjpt') $('s-' + k).addEventListener('input', conta); veste(); conta();
}</script>
<script type="module">const h=self.claude?.hot,ids=['nome','s-n','s-a','s-v','s-j','s-p','s-t'],$=i=>document.getElementById(i);addEventListener('input',()=>h?.snapshot(()=>ids.map(i=>$(i).value)),true);h?.ready?.(d=>{if(Array.isArray(d))ids.forEach((i,k)=>{if(typeof d[k]==='string'){$(i).value=d[k];$(i).dispatchEvent(new Event('input'))}})})</script>
</body></html>`;
writeFileSync(new URL('pagina.html', aqui), html);

const md = `# 9 de Respeito — plano do reset 2027 (versão 2)

> Gerado por \`node docs/reset-2027/gerar.mjs\` a partir de \`dados.mjs\`. Não edite à mão.
> 29/12/2026 · proposta, nada implementado. Números de meta são hipóteses.

**Pergunta central:** "Quem é o teu 9 de respeito?" Cada pessoa dá à camisa 9 o nome de quem lhe ensinou a amar futebol.
O nome escrito no capítulo 1 reaparece nas costas da camisa no 6 e entra em campo no 7.

**Regra:** nada entra se não servir a pelo menos três das cinco dimensões, e uma delas é o amor pelo futebol.

## Dimensões
${dims.map(([, n, r, c]) => `- **${n}.** ${r} ${c}`).join('\n')}

## A semana
${semana.map(([a, b, c]) => `- **${a} — ${b}.** ${c}.`).join('\n')}

**Chefe com força fixa**, vencível por um clube grátis. Criar, treinar, comprar, revelar e chamar amigo são a resposta ao chefe.

## Capítulos
${capitulos.map((c) => `### ${c.n}. ${c.nome} — ${c.lugar}
**${c.chefe}**, ${c.quem}. Capa: "${c.capa}" · ${milhar(c.exp)} EXP (uma vez)

${c.cena}

- Jogo do chefe: ${c.jogo}
- Escolha: ${c.escolha}
- Se perder: ${c.perdeu}
${dims.map(([k, n]) => `- **${k === 'expansao' ? 'Fica no jogo' : n}:** ${c[k]}`).join('\n')}
`).join('\n')}
## Viral
${lacos.map(([t, a, b]) => `- **${t}.** ${a} ${b}`).join('\n')}

## Comercial
| Produto | O que é | Entra em | Situação |
|---|---|---|---|
${vende.map((r) => `| ${r.join(' | ')} |`).join('\n')}

Não se vende: ${naoVende.join('; ')}.

## Medalhas (${medalhas.length})
${conta('ja')} na hora, ${conta('ajuste')} pedem ajuste, ${conta('novo')} novas. Degraus: os das cartas (\`DEGRAU_CLASSES\`).

| Família | Medalha | Número | Como ganha | Degrau | Quem já joga |
|---|---|---|---|---|---|
${medalhas.map((m) => `| ${m.familia} | ${m.nome} | ${m.num} | ${m.como} | ${degraus[m.degrau]} | ${nomeSave[m.save]} |`).join('\n')}

## No código
- **Medalhas:** catálogo puro em \`src/medalhas/\`; lista permanente fora de \`CAMPOS_DA_TEMPORADA\`; conceder **antes** de \`semPontosDeTemporadaVelha\` apagar os campos; união entre aparelhos em \`onboarding_flags\`; Manager do Mês, Best Manager e Topo da escada vêm do servidor. Régua \`test:medalhas\`.
- **Chefes:** id \`historia-c1\`… (como \`classico-…\`); força fixa, não \`forcaDoXi + n\` como na copa. Capítulo 5 usa \`tecnico.habito\`; capítulo 7 usa \`planoSalvo\`.
- **Encosta aí / Segura a bronca:** \`planoSalvo.ts\` e \`arena.ts\`. Hoje pedem conta; jogar sem conta é novo.
- **Noite do Viaduto:** \`sala.ts\` guarda as salas na memória do servidor; evento com muita gente precisa de teste de carga.
- **Jornal e rival:** propostas 1 e 2 de \`docs/RPG-SOCIAL.md\`.
- **Página de craque:** partir de \`/playervip/:handle\` (pública). \`/legend/:id\` pede login. As duas precisam de título e imagem no HTML inicial.
- **Convite da história:** não credita a rede de Expansão.
- **Calibragem:** medir a força real dos elencos; 1.000 partidas por chefe com clube grátis, médio e forte.

## Metas de partida (hipóteses)
${metas.map(([d, q, n]) => `- **${d}:** ${q}: ${n}`).join('\n')}

## Etapas
| Até | Etapa | Fundador | Claude | Segue se |
|---|---|---|---|---|
${etapas.map((x) => `| ${x.ate} | ${x.nome} | ${x.voce} | ${x.eu} | ${x.pronto} |`).join('\n')}

## Riscos
${riscos.map(([t, x]) => `- **${t}.** ${x}`).join('\n')}

## Decisões do fundador
${decisoes.map(([t, r, n]) => `- **${t}.** ${r} ${n}`).join('\n')}
`;
writeFileSync(new URL('PLANO.md', aqui), md);
console.log(medalhas.length, conta('ja'), conta('ajuste'), conta('novo'), familias.map((f) => f + medalhas.filter((m) => m.familia === f).length).join(' '));
