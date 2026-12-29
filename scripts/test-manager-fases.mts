/**
 * OLEFOOT ENGAJADO — régua das fases do manager (docs/MANAGER-FASES.md).
 * Cada fase tem os seus itens; a nota da fase = itens que passaram / total × 10.
 *
 * Uso: npm run test:manager-fases           (todas)
 *      FASE=0 npm run test:manager-fases    (só uma)
 */
import { gameReducer } from '../src/game/reducer';
import { createInitialGameState } from '../src/game/initialState';
import type { OlefootGameState } from '../src/game/types';
import type { PlayerEntity } from '../src/entities/types';
import { createPlayer } from '../src/entities/player';
import { REGRAS_DOS_PACOTES, reembolsarPacotesNaoEntregues, sortearPacote } from '../src/game/pacotesDaLoja';
import { chaveDoResgate } from '../src/progression/missions/chaveDoResgate';
import { MISSION_CATALOG } from '../src/progression/missions/catalog';
import { diaDeBrasilia, sequenciaAoResgatar, sequenciaNaVirada } from '../src/game/dailyChallenges';
import { computeCareerTier } from '../src/systems/careerTiers';
import { rehydrateGameState } from '../src/game/persistence';
import { existsSync, readFileSync } from 'node:fs';

const SO = process.env.FASE;
const notas: Record<string, { ok: number; total: number }> = {};
let faseAtual = '';
function fase(n: string, titulo: string) { faseAtual = n; notas[n] = { ok: 0, total: 0 }; console.log(`\n══ Fase ${n} — ${titulo}`); }
function check(l: string, ok: boolean, d = '') {
  const n = notas[faseAtual]!; n.total++; if (ok) n.ok++;
  console.log(ok ? `  ✅ ${l}` : `  ❌ ${l} ${d}`);
}
const roda = (n: string) => !SO || SO === n;

export function attrs(v: number) {
  return { passe: v, marcacao: v, velocidade: v, drible: v, finalizacao: v, fisico: v, tatico: v, mentalidade: v, confianca: v, fairPlay: v };
}
export function genesis(i: number, v: number): PlayerEntity {
  return createPlayer({ id: `genesis-${i}`, num: (i % 98) + 1, name: `G${i}`, pos: 'MC', attrs: attrs(v) as never, mintOverall: v });
}
export function estadoBase(): OlefootGameState {
  const s = createInitialGameState();
  return { ...s, finance: { ...s.finance, ole: 100_000, broCents: 100_00, expLifetimeEarned: 0 } };
}

// ───────────────────────────────── FASE 0 ─────────────────────────────────
if (roda('0')) {
  fase('0', 'consertar o que existe');
  const catalogo = Array.from({ length: 30 }, (_, i) => genesis(i, 60 + i)); // OVR 60..89
  const s0 = estadoBase();
  const regra = REGRAS_DOS_PACOTES['pack-elite']!;
  const sorteio = sortearPacote(catalogo, s0.players, regra, () => 0.3);
  check('pacote Elite sorteia 3 jogadores 72+ do catálogo', !!sorteio && sorteio.length === 3 && sorteio.every((p) => (p.mintOverall ?? 0) >= 72));

  const semJog = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro' });
  check('pacote sem jogadores não cobra', semJog.finance.broCents === s0.finance.broCents);

  const comJog = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: sorteio! });
  const preco = s0.shopCatalog.find((i) => i.id === 'pack-elite')!.priceBroCents!;
  check('pacote com jogadores cobra o preço e entrega os 3', comJog.finance.broCents === s0.finance.broCents - preco && sorteio!.every((p) => !!comJog.players[p.id]));

  const fraco = [genesis(100, 60), genesis(101, 61), genesis(102, 62)];
  const golpe = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: fraco });
  check('reducer recusa jogadores abaixo do OVR do pacote', golpe.finance.broCents === s0.finance.broCents && !golpe.players['genesis-100']);

  const repetido = gameReducer(comJog, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: sorteio! });
  check('reducer recusa jogador que o clube já tem', repetido.finance.broCents === comJog.finance.broCents);

  check('esgotado: sem candidatos suficientes devolve null', sortearPacote(catalogo.slice(0, 5), s0.players, regra) === null);

  // Reembolso de quem pagou antes da entrega existir.
  const antigo: OlefootGameState = {
    ...s0,
    finance: {
      ...s0.finance,
      broCents: 0,
      wallet: { ...(s0.finance.wallet as object), ledger: [
        { id: 'L1', userId: 'self', type: 'PURCHASE', currency: 'BRO', amount: -2499, status: 'confirmed', source: 'loja', createdAt: '2026-11-01T00:00:00Z', metadata: { itemId: 'pack-elite', itemTitle: 'Pack Elite Draft' } },
        { id: 'L2', userId: 'self', type: 'PURCHASE', currency: 'EXP', amount: -1200, status: 'confirmed', source: 'loja', createdAt: '2026-11-02T00:00:00Z', metadata: { itemId: 'pack-starter', itemTitle: 'Pack Arranque' } },
        { id: 'L3', userId: 'self', type: 'PURCHASE', currency: 'EXP', amount: -450, status: 'confirmed', source: 'loja', createdAt: '2026-11-03T00:00:00Z', metadata: { itemId: 'booster-fatigue' } },
      ] } as never,
    },
  };
  const r1 = reembolsarPacotesNaoEntregues(antigo.finance);
  check('reembolsa os 2 pacotes não entregues (não o booster)', r1.devolvidos === 2 && r1.finance.broCents === 2499 && r1.finance.ole === antigo.finance.ole + 1200, `${r1.devolvidos} ${r1.finance.broCents}`);
  const r2 = reembolsarPacotesNaoEntregues(r1.finance);
  check('reembolso é uma vez só', r2.devolvidos === 0 && r2.finance.broCents === 2499);
  const hid = rehydrateGameState(JSON.parse(JSON.stringify(antigo)));
  check('reembolso acontece ao carregar o save', !!hid && hid.finance.broCents === 2499);
  check('pacote entregue não é reembolsado', reembolsarPacotesNaoEntregues(comJog.finance).devolvidos === 0);

  // Missões: pagas uma vez por chave, mesmo com recarga.
  const onb = MISSION_CATALOG.find((m) => m.kind === 'onboarding')!;
  const ch = chaveDoResgate(onb);
  const m1 = gameReducer(s0, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  const m2 = gameReducer(m1, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  check('missão de boas-vindas paga uma vez', m1.finance.ole === s0.finance.ole + onb.rewardExp && m2.finance.ole === m1.finance.ole);
  const m3 = rehydrateGameState(JSON.parse(JSON.stringify(m1)));
  const m4 = gameReducer(m3!, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  check('depois de recarregar o save, continua paga', m4.finance.ole === m3!.finance.ole);
  const diaria = MISSION_CATALOG.find((m) => m.kind === 'daily')!;
  check('diária vale por dia (chaves diferentes em dias diferentes)', chaveDoResgate(diaria, new Date('2026-12-28T12:00:00')) !== chaveDoResgate(diaria, new Date('2026-12-29T12:00:00')));
  check('missão paga sobe o EXP da carreira (cargo)', m1.finance.expLifetimeEarned === onb.rewardExp);
  check('a página de missões lê o cargo do save do jogo', readFileSync('src/pages/Missions.tsx', 'utf8').includes('finance.expLifetimeEarned'));
  check('cargo 2 (Juvenil) destrava com 100 mil EXP da carreira', computeCareerTier(100_000).id === 2);
  check('progresso das missões é salvo no aparelho', readFileSync('src/progression/progressionStore.ts', 'utf8').includes("name: 'olefoot-missoes-v1'"));

  // Sequência dos desafios diários.
  let q = { streak: 0, ultimoDiaDaSequencia: undefined as string | undefined };
  q = sequenciaAoResgatar(q, '2026-12-27');
  q = sequenciaAoResgatar(q, '2026-12-27');
  q = sequenciaAoResgatar(q, '2026-12-28');
  check('sequência soma 1 por dia (não por resgate)', q.streak === 2, String(q.streak));
  check('sequência se mantém na virada se ontem contou', sequenciaNaVirada(q, '2026-12-29') === 2);
  check('sequência zera se pulou um dia', sequenciaNaVirada(q, '2026-12-30') === 0 && sequenciaAoResgatar(q, '2026-12-30').streak === 1);
  check('dia do jogo é o de Brasília', diaDeBrasilia(new Date('2026-12-29T02:00:00Z')) === '2026-12-28');

  check('Renome aparece na página do manager', readFileSync('src/pages/Manager.tsx', 'utf8').includes('renownTitle('));
  check('rota morta /ligas-locais redireciona', !existsSync('src/pages/LocalLeagues.tsx') && readFileSync('src/App.tsx', 'utf8').includes('path="/ligas-locais" element={<Navigate'));
  check('a loja esconde pacote que o catálogo não consegue cumprir', readFileSync('src/pages/Store.tsx', 'utf8').includes('pacotesPossiveis?.has(it.id)'));
  check('a loja não fala mais em "entrega em desenvolvimento"', !readFileSync('src/game/reducer.ts', 'utf8').includes('entrega de pack em desenvolvimento'));
}

// ──────────────────────────────── NOTAS ────────────────────────────────
console.log('\n══ Notas');
let falhou = false;
for (const [n, { ok, total }] of Object.entries(notas)) {
  const nota = total ? Math.round((ok / total) * 100) / 10 : 0;
  console.log(`  Fase ${n}: ${ok}/${total} → nota ${nota.toFixed(1)}`);
  if (ok < total) falhou = true;
}
process.exit(falhou ? 1 : 0);
