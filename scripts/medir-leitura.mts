/**
 * RÉGUA DA LEITURA (pacote B, 30/11) — o que a cabine mostra por cima do gramado é verdade? Partidas reais do motor.
 *   npm run test:leitura
 *   · espaço: quem acende está MESMO mais solto que quem o motor viu marcado;
 *   · linha: com a linha quebrada/rompida o perigo nos 4 s seguintes é maior que com ela fechada (senão é enfeite);
 *   · futuros: caminhos finitos, e IGUAIS com o desfecho de cada opção trocado (não entregam o gol);
 *   · duelo: tem ponto dos dois lados, e os dois se encontram em campo.
 */
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { MapaDeTensao } from '../src/partidaViva/tensao';
import { duelosPossiveis, futurosDaDecisao, sussurroDaDecisao, lerEspaco, lerLinha, pontosDoDuelo } from '../src/partidaViva/leitura';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';
type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(0, Number(process.env.N ?? 16));
const med = (a: number[], p = 0.5) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0;
const soltoD: number[] = [], marcadoD: number[] = [], todosD: number[] = [];
let aceso = 0, passos = 0, comLinha = 0, vermelha = 0, trocas = 0, rompidas = 0;
const serie: { q: boolean; r: boolean; tem: boolean; T: number; perto: boolean }[][] = [];
const placares: Record<string, [number, number][]> = {}, encontro: Record<string, number[]> = {};
let futs = 0, ruinsFut = 0, vazou = 0, sussurros = 0, sussurroVazou = 0, sussurroVazio = 0;
const tiposDoSussurro: Record<string, number> = {};
for (const [n, e] of partidas.entries()) {
  const fichas = [...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `C${i}`, pos: p.pos, fadiga: 20 }))), ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `F${i}`, pos: p.pos, fadiga: 20 })))];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true), mapa = new MapaDeTensao();
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const)), duelos = duelosPossiveis(fichas);
  for (const d of duelos) { let a = 0, b = 0; for (const j of e.plan.jogadas ?? []) { const [x, y] = pontosDoDuelo(j, d); a += x; b += y; } (placares[d.id] ??= []).push([a, b]); }
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  let est = '';
  const s: (typeof serie)[0] = [];
  for (let m = 1; m <= 90; m++) {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === m);
    entregarQuadro(co, { minuto: m, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 50, lance: null, gol: null, narracao: [], posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null, jogada: jogadas.get(m) ?? null } as QuadroAoVivo, []);
    for (let i = 0; i < 28; i++) {
      co.passo();
      const q = co.quadro(1), T = mapa.atualizar(q, DT), esp = lerEspaco(q), l = lerLinha(q);
      passos++;
      const folga = (id: string) => { const j = q.jogadores.find((x) => x.f.id === id)!; return Math.min(...q.jogadores.filter((x) => x.f.lado !== j.f.lado && x.f.slot !== 'gol').map((x) => Math.hypot(x.x - j.x, x.z - j.z))); };
      if (esp.length) aceso++;
      for (const x of esp) soltoD.push(folga(x.id));
      for (const [c, v] of co.espacoDoPlano) if (v.e === -1 && v.ate >= co.t && c.f.lado === q.posse && c !== co.dono) marcadoD.push(folga(c.f.id));
      if (i % 7 === 0 && q.posse) for (const j of q.jogadores) if (j.f.lado === q.posse && j.f.slot !== 'gol' && j.f.id !== q.dono?.id && (j.f.lado === 'home' ? j.x - q.bola.x : q.bola.x - j.x) > 4) todosD.push(folga(j.f.id));
      const k = l ? `${l.lado}${l.trechos.map((t) => t.estado).join('')}` : '';
      if (l) { comLinha++; if (l.trechos.some((t) => t.estado === 1)) vermelha++; if (l.rompida) rompidas++; if (est && k !== est && k.length === est.length) trocas++; }
      est = k;
      const ate = l ? (l.lado === 'home' ? q.bola.x : 105 - q.bola.x) : 99;
      s.push({ q: !!l?.trechos.some((t) => t.estado === 1), r: !!l?.rompida, tem: !!l, T, perto: ate < 48 });
      if (i % 9 === 0) for (const d of duelos) { const a = q.jogadores.find((x) => x.f.id === d.nosso.id)!, b = q.jogadores.find((x) => x.f.id === d.deles.id)!; (encontro[d.id] ??= []).push(Math.hypot(a.x - b.x, a.z - b.z)); }
      if (i === 14) for (const ev of e.plan.events) if (ev.decisivo && ev.minute === m) {
        const ops = Object.keys(ev.decisivo.opcoes), a = futurosDaDecisao(q, ev.decisivo.duelo, ops);
        const trocado = { ...ev.decisivo, opcoes: Object.fromEntries(ops.map((o) => [o, !ev.decisivo!.opcoes[o]])) };
        if (JSON.stringify(a) !== JSON.stringify(futurosDaDecisao(q, trocado.duelo, Object.keys(trocado.opcoes)))) vazou++;
        futs += a.length;
        // F7 inovar 5: o sussurro sai das posições — igual com o desfecho trocado, e com um fato por opção que tem fato
        const su = sussurroDaDecisao(q, ev.decisivo.duelo, ops);
        sussurros++; if (!su.length) sussurroVazio++;
        for (const x of su) tiposDoSussurro[x.tipo] = (tiposDoSussurro[x.tipo] ?? 0) + 1;
        if (JSON.stringify(su) !== JSON.stringify(sussurroDaDecisao(q, trocado.duelo, Object.keys(trocado.opcoes)))) sussurroVazou++;
        if (a.length !== ops.length || a.some((x) => x.pontos.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.z) || p.x < -2 || p.x > 107 || p.z < -4 || p.z > 72))) ruinsFut++;
      }
    }
  }
  serie.push(s);
}
const risco = (f: (x: (typeof serie)[0][0]) => boolean) => { let n = 0, p = 0; for (const s of serie) for (let i = 0; i + 40 < s.length; i += 3) if (s[i]!.tem && s[i]!.perto && s[i]!.T < 45 && f(s[i]!)) { n++; let m = 0; for (let k = 1; k <= 40; k++) m = Math.max(m, s[i + k]!.T); if (m >= 55) p++; } return [p / Math.max(1, n), n] as const; };
const inteira = risco((x) => !x.q && !x.r), queb = risco((x) => x.q && !x.r), romp = risco((x) => x.r);
console.log(`espaço: aceso em ${((100 * aceso) / passos).toFixed(0)}% do tempo · rival mais perto de quem acende: mediana ${med(soltoD).toFixed(1)} m · de quem o motor viu marcado ${med(marcadoD).toFixed(1)} m · de um companheiro qualquer à frente da bola ${med(todosD).toFixed(1)} m`);
console.log(`linha: no campo em ${((100 * comLinha) / passos).toFixed(0)}% do tempo · alguém chegando em ${((100 * vermelha) / comLinha).toFixed(0)}% · rompida em ${((100 * rompidas) / comLinha).toFixed(0)}% · muda de estado ${(trocas / (comLinha * DT)).toFixed(2)}×/s`);
console.log(`perigo nos 4 s seguintes (partindo da calma): fechada ${(100 * inteira[0]).toFixed(0)}% (${inteira[1]}) · chegando ${(100 * queb[0]).toFixed(0)}% (${queb[1]}) · rompida ${(100 * romp[0]).toFixed(0)}% (${romp[1]})`);
console.log(`sussurro: ${sussurros} decisões · vazio ${sussurroVazio} · muda com o desfecho ${sussurroVazou} · ${JSON.stringify(tiposDoSussurro)}`);
console.log(`futuros: ${futs} caminhos · defeituosos ${ruinsFut} · mudam com o desfecho ${vazou}`);
for (const [k, v] of Object.entries(placares)) console.log(`duelo ${k}: nosso ${med(v.map((x) => x[0]))} × ${med(v.map((x) => x[1]))} deles (mediana) · sem ponto nenhum ${v.filter((x) => !x[0] && !x[1]).length}/${v.length} · distância em campo P10 ${med(encontro[k]!, 0.1).toFixed(0)} · P50 ${med(encontro[k]!).toFixed(0)} m`);
const ruim = [sussurroVazou > 0 && 'o sussurro entrega o desfecho', sussurros > 0 && sussurroVazio / sussurros > 0.1 && 'sussurro mudo', med(soltoD) < med(marcadoD) + 1.5 && 'espaço aceso não é mais solto', romp[0] < inteira[0] * 1.4 && 'linha rompida não avisa perigo', queb[0] < inteira[0] && 'âmbar sem motivo', trocas / (comLinha * DT) > 1.2 && 'linha pisca', ruinsFut && 'futuro defeituoso', vazou && 'FUTURO ENTREGA O DESFECHO', !futs && 'nenhuma decisão medida', Object.values(placares).some((v) => v.filter((x) => !x[0] && !x[1]).length > v.length * 0.2) && 'duelo vazio'].filter(Boolean);
console.log(ruim.length ? `✗ ${ruim.join(' · ')}` : '✓ a leitura diz a verdade');
if (ruim.length) process.exitCode = 1;
