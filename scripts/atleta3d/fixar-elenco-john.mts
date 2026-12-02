/**
 * ELENCO JOHN — fixa em arquivo as pessoas que a fábrica do Player Lab sorteia no padrão JOHN.
 *   npx tsx scripts/atleta3d/fixar-elenco-john.mts
 * Sai `src/player-lab/player-dna/elenco-john.json`: 30 de linha + 4 goleiros (15 + 2 por time), na ordem do
 * sorteio (os primeiros são os da tela /dev/lab-3d?padrao=6). Depois de fixado, mexer na fábrica NÃO muda
 * mais quem eles são; só rodar este script de novo muda — e isso troca a cara de todo mundo no jogo.
 */
import { writeFileSync } from 'node:fs';
import { gerarLote, LOTE_JOHN } from '../../src/player-lab/player-factory/fabrica';
import type { PlayerDNA } from '../../src/player-lab/types/dna';

const LINHA = 30, GOLEIROS = 4;
const a = await gerarLote({ ...LOTE_JOHN, quantidade: 60 });
if (a.falhas.length) throw new Error(`fábrica falhou: ${JSON.stringify(a.falhas)}`);
const linha = a.jogadores.filter((d) => d.body.base === 'comprado').slice(0, LINHA);
let goleiros = a.jogadores.filter((d) => d.body.base === 'comprado_gol').slice(0, GOLEIROS);
if (goleiros.length < GOLEIROS) {
  const b = await gerarLote({ ...LOTE_JOHN, portes: { comprado_gol: 1 }, quantidade: GOLEIROS - goleiros.length, semente: LOTE_JOHN.semente + 1, primeiroNumero: 900 }, undefined, undefined, a.jogadores);
  goleiros = [...goleiros, ...b.jogadores];
}
if (linha.length !== LINHA || goleiros.length !== GOLEIROS) throw new Error(`faltou gente: ${linha.length} de linha, ${goleiros.length} goleiros`);
const fixo = (d: PlayerDNA): PlayerDNA => ({ ...d, status: 'approved', criadoEm: '2026-11-21T00:00:00.000Z', atualizadoEm: '2026-11-21T00:00:00.000Z' } as PlayerDNA);
const saida = 'src/player-lab/player-dna/elenco-john.json';
writeFileSync(saida, JSON.stringify({ linha: linha.map(fixo), goleiros: goleiros.map(fixo) }, null, 1) + '\n');
console.log(`${saida}: ${linha.length} de linha, ${goleiros.length} goleiros`);
for (const d of [...linha.slice(0, 10), goleiros[0]!]) console.log(' ', d.playerId, d.name, d.body.altura, d.appearance.tomPele ?? '(pele dele)', d.appearance.corCabelo, d.face.preset);
