/**
 * /dev/partida-inteira — UMA PARTIDA INTEIRA, do apito ao último minuto (só em DEV, sem login).
 *
 * A mesma peça da Partida Rápida de verdade (MatchQuickEngaged): o servidor (:4000) faz o plano no motor de posses,
 * o QuickPlanPlayer toca minuto a minuto e publica no canal, o PartidaVivaPalco desenha o campo (2D + momentos 3D).
 * Os comandos (gritos, estilo, ordens) e o intervalo refazem o plano no servidor, como no jogo.
 * Os times são os 22 do laboratório (golReal.json), com atributos sorteados pela semente.
 *
 *   ?escalar=900:home-2 — põe um atleta na vaga · ?seguir=home-2 — a câmera acompanha ele (setas giram/aproximam, C solta)
 *   ?seed=abc  — a mesma partida de novo · ?forca=78&rival=74 — força dos times · ?3d=0 — só o 2D
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyRetry } from '@/lib/lazyRetry';
import { QuickPlanPlayer, type ContextoDoReplan, type QuickPlanHalftimeContext, type QuickPlanPlayResult } from '@/match/QuickPlanPlayer';
import { fetchQuickPlan, type FetchQuickPlanInput, type QuickPlanPlayerPayload } from '@/match/quickPlanClient';
import type { ModoDeAssistir } from '@/partidaViva/diretor';
import type { MatchPlan } from '@/match/quickPlanTypes';
import { criarCanalAoVivo } from '@/partidaViva/canal';
import { montarFichas } from '@/partidaViva/escalacao';
import { RelogioDaPartida } from '@/partidaViva/relogio';
import { MomentosDaPartida, momentos3dLigados } from '@/partida3d/momentos3d';
import { DIGITAIS_DO_LAB, DIGITAL_LIGADO, NOMES_DO_LAB, desligarDigitais, ligarDigitaisDoLab } from './digitaisDoLab';
import type { PlayerEntity } from '@/entities/types';

/**
 * `?producao=1`: os rostos chegam como na partida no ar (Create Your Player, Fase 0) — o laboratório NÃO liga o
 * provedor; as fichas levam a entidade (genesisCatalogId) e o palco liga os rostos sozinho. `?meu=home-10:foto_xxx`:
 * aquela vaga é o jogador criado pelas fotos neste aparelho (src/criarJogador).
 */
const PRODUCAO = new URLSearchParams(window.location.search).get('producao') === '1';
const [MEU_VAGA, MEU_ID] = (new URLSearchParams(window.location.search).get('meu') ?? '').split(':');
const entidadeDoLab = (vaga: string): PlayerEntity | undefined => {
  if (!PRODUCAO) return undefined;
  if (vaga === MEU_VAGA && MEU_ID) return { id: MEU_ID, attrs: {}, criadoPorFoto: { em: '' } } as unknown as PlayerEntity;
  const g = DIGITAIS_DO_LAB[vaga];
  return g ? ({ id: `genesis-GEN-${g}`, genesisCatalogId: `GEN-${g}`, attrs: {} } as unknown as PlayerEntity) : undefined;
};
import { seguirAtleta } from './seguirAtleta';
import golReal from '@/partida3d/golReal.json';
import type { CamisaDoClube } from '@/club/camisa';

const PartidaVivaPalco = lazyRetry(() => import('@/partidaViva/PartidaVivaPalco').then((m) => ({ default: m.PartidaVivaPalco })));

interface JogadorDoFixture { id: string; nome: string; pos: string }
const fixture = golReal as unknown as { casa: JogadorDoFixture[]; fora: JogadorDoFixture[] };
const Q = new URLSearchParams(window.location.search);
const CAMISA: CamisaDoClube = { padrao: 'listras', primaria: '#f2c61e', secundaria: '#15161a', calcao: '#15161a' };

function papel(pos: string): QuickPlanPlayerPayload['role'] {
  const p = pos.toUpperCase();
  if (p === 'GOL' || p === 'GK') return 'gk';
  if (/^(ZAG|LD|LE|LAT|CB|LB|RB)/.test(p)) return 'def';
  if (/^(ATA|PE|PD|CA|ST|LW|RW|SA)/.test(p)) return 'attack';
  return 'mid';
}

/** Atributos sorteados pela semente (a mesma semente = o mesmo time). */
function escalar(lista: JogadorDoFixture[], forca: number, seed: string): QuickPlanPlayerPayload[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const at = (base: number) => Math.max(35, Math.min(95, Math.round(base + (r() - 0.5) * 16)));
  return lista.map((j) => {
    const role = papel(j.pos);
    const ofensivo = role === 'attack' ? 6 : role === 'mid' ? 2 : role === 'def' ? -8 : -20;
    return {
      id: j.id, name: DIGITAL_LIGADO ? NOMES_DO_LAB[j.id] ?? j.nome : j.nome, pos: j.pos, role,
      finalizacao: at(forca + ofensivo), passe: at(forca), marcacao: at(forca - ofensivo), velocidade: at(forca), fisico: at(forca),
      confianca: at(forca), drible: at(forca + ofensivo / 2), tatico: at(forca), cabeceio: at(forca), bola_parada: at(forca - 4),
      penalti: at(forca), mentalidade: at(65), fair_play: at(70), fatigue: 0,
    };
  });
}

export default function PartidaInteira() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => { if (PRODUCAO) { setPronto(true); return undefined; } void ligarDigitaisDoLab().then(() => setPronto(true)); return desligarDigitais; }, []);
  useEffect(() => seguirAtleta(), []);
  return pronto ? <Partida /> : <div style={{ position: 'fixed', inset: 0, background: '#07090f' }} />;
}

function Partida() {
  const seed = useMemo(() => Q.get('seed') ?? `inteira-${Date.now().toString(36)}`, []);
  const entrada = useMemo<FetchQuickPlanInput>(() => {
    const forca = Number(Q.get('forca') ?? 76), rival = Number(Q.get('rival') ?? 74);
    return {
      seed, homeShort: 'OLE', awayShort: 'RIV', homeStrength: forca, awayStrength: rival, intensity: 'balanced',
      homeLineup: escalar(fixture.casa, forca, `${seed}|casa`), awayLineup: escalar(fixture.fora, rival, `${seed}|fora`),
    };
  }, [seed]);
  const [plan, setPlan] = useState<MatchPlan | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aoVivo, setAoVivo] = useState(false);
  const [resultado, setResultado] = useState<QuickPlanPlayResult | null>(null);
  // Etapa 5: os três modos do diretor (?modo=relampago|estendido|completa).
  const [modo, setModo] = useState<ModoDeAssistir>(() => {
    const q = new URLSearchParams(window.location.search).get('modo');
    return q === 'relampago' || q === 'completa' ? q : 'estendido';
  });
  const [vel, setVel] = useState<1 | 2 | 4>(1);
  const [pulando, setPulando] = useState(false);
  const canal = useRef(criarCanalAoVivo()).current;
  const relogio = useRef(new RelogioDaPartida()).current;

  useEffect(() => {
    let vivo = true;
    fetchQuickPlan(entrada).then((p) => { if (!vivo) return; if (p) { setPlan(p); (window as unknown as { __plano?: MatchPlan }).__plano = p; } else setErro('O servidor não devolveu o plano. Ele está rodando em :4000?'); })
      .catch((e) => vivo && setErro(String(e)));
    return () => { vivo = false; };
  }, [entrada]);

  // MOMENTOS 3D (Etapa 1): o palco nasce assim que o plano chega, ANTES do apito, fora da tela — como na Partida Rápida.
  // Montar os atletas no apito travava o começo e o 3D não aparecia nos primeiros lances (relato do fundador, 06/12).
  // O apito espera o palco, com teto de 25 s (aparelho lento joga no 2D e o 3D entra quando ficar pronto).
  const [palco3dOk, setPalco3dOk] = useState(false);
  useEffect(() => {
    if (!plan) return undefined;
    if (!momentos3dLigados()) { setPalco3dOk(true); return undefined; }
    void import('@/partida3d/naPartida').then((m) => m.prepararPalco3d(m.coresDoConfronto(CAMISA)));
    const desde = Date.now();
    const iv = window.setInterval(() => {
      void import('@/partida3d/naPartida').then((m) => { if (m.palco3dPronto() || Date.now() - desde > 25000) { setPalco3dOk(true); window.clearInterval(iv); } }).catch(() => setPalco3dOk(true));
    }, 300);
    return () => window.clearInterval(iv);
  }, [plan]);
  useEffect(() => () => { void import('@/partida3d/naPartida').then((m) => m.descartarPalco3d()); }, []);

  useEffect(() => {
    if (!pulando) return undefined;
    return canal.assinar(() => { const q = canal.ultimo(); if (q && (q.lance || q.gol || q.fase !== 'playing')) setPulando(false); });
  }, [pulando, canal]);

  const estado = (c: QuickPlanHalftimeContext) => ({
    home_score: c.homeScore, away_score: c.awayScore, momentum_end: c.momentumEnd, cards_home: c.cardsHome, cards_away: c.cardsAway,
    sent_off_home: c.sentOffHome, sent_off_away: c.sentOffAway, expulsos: c.expulsos, amarelados: c.amarelados, choque: c.choque,
  });
  const decisoes = (c: QuickPlanHalftimeContext) => c.ledger.map((d) => ({ beat_id: d.beat_id, choice_id: d.choice_id, channel: d.channel, target_side: d.target_side, weight: d.weight }));
  // MOMENTOS 3D: os extras acompanham os replans (intervalo e comandos) — `emendar` a partir do minuto do plano novo.
  const momentosVivos = useMemo(() => (plan && momentos3dLigados() ? new MomentosDaPartida(plan.events) : null), [plan]);
  const onSecondHalf = useCallback(async (c: QuickPlanHalftimeContext) => {
    const novo = await fetchQuickPlan({ ...entrada, mode: 'second_half', firstHalf: estado(c), decisions: decisoes(c), comandos: c.comandos, escolhas: c.escolhas }).catch(() => null);
    if (novo) momentosVivos?.emendar(novo.events, 46);
    return novo;
  }, [entrada, momentosVivos]);
  const pedirReplan = useCallback(async (c: ContextoDoReplan) => {
    if ((c.minuto <= 45 && c.inicio > 45) || c.inicio > 90) return null;
    const novo = await fetchQuickPlan({ ...entrada, mode: 'from_minute', fromMinute: c.inicio, estado: estado(c), decisions: decisoes(c), comandos: c.comandos, escolhas: c.escolhas, provaDeCausa: c.causa }).catch(() => null);
    if (novo) momentosVivos?.emendar(novo.events, c.inicio);
    return novo;
  }, [entrada, momentosVivos]);

  const fichas = useMemo(() => [
    ...montarFichas('home', entrada.homeLineup.map((p) => ({ id: p.id, nome: p.name, pos: p.pos, fadiga: 0, velocidade: p.velocidade, entidade: entidadeDoLab(p.id) }))),
    ...montarFichas('away', entrada.awayLineup.map((p) => ({ id: p.id, nome: p.name, pos: p.pos, fadiga: 0, velocidade: p.velocidade, entidade: entidadeDoLab(p.id) }))),
  ], [entrada]);
  const cartas = (l: QuickPlanPlayerPayload[]) => l.map((p) => ({
    id: p.id, name: p.name, pos: p.pos, ovr: Math.round((p.finalizacao + p.passe + p.marcacao + p.velocidade + p.fisico + p.confianca) / 6),
    fatigue: 0, portrait: null, fairPlay: p.fair_play ?? 70,
    attrs: { finalizacao: p.finalizacao, drible: p.drible ?? 60, passe: p.passe, marcacao: p.marcacao, fisico: p.fisico, velocidade: p.velocidade },
  }));
  const momentos3d = useMemo(() => (momentosVivos ? { extras: momentosVivos.extras } : undefined), [momentosVivos]);

  return (
    <main style={{ minHeight: '100vh', background: '#07090f', color: '#f4f1ea', padding: 16, fontFamily: 'system-ui' }}>
      <h1 style={{ fontSize: 14, letterSpacing: 2, textTransform: 'uppercase', margin: '0 0 8px' }}>Partida inteira · semente {seed}</h1>
      {erro && <p style={{ color: '#ff8a8a' }}>{erro}</p>}
      {!plan && !erro && <p>Pedindo a partida ao servidor…</p>}
      {plan && !aoVivo && (
        <button type="button" disabled={!palco3dOk} onClick={() => setAoVivo(true)} style={{ padding: '12px 22px', background: palco3dOk ? '#f2c61e' : '#5b5a52', color: '#111', border: 0, fontWeight: 900, letterSpacing: 2, textTransform: 'uppercase', cursor: palco3dOk ? 'pointer' : 'wait' }}>
          {palco3dOk ? 'Apitar o jogo' : 'Aquecendo os atletas em 3D…'}
        </button>
      )}
      {plan && aoVivo && (
        <QuickPlanPlayer
          key={plan.seed}
          plan={plan}
          homeName="Olefoot"
          awayName="Rival"
          onSecondHalf={onSecondHalf}
          pedirReplan={pedirReplan}
          onComplete={(_p, r) => setResultado(r)}
          onAoVivo={canal.publicar}
          registrarResposta={canal.registrarResponder}
          golEsperaCampo
          modoCampo
          modoDeAssistir={modo}
          relogio={relogio}
          relogioMs={modo === 'completa' ? 2600 : 1100}
          initialFormation="4-3-3"
          fieldCards={cartas(entrada.homeLineup)}
          awayCards={cartas(entrada.awayLineup)}
          benchCards={[]}
        />
      )}
      {plan && aoVivo && !resultado && (
        <Suspense fallback={null}>
          <PartidaVivaPalco
            canal={canal}
            camisaCasa={CAMISA}
            fichas={fichas}
            formacaoCasa="4-3-3"
            formacaoFora="4-3-3"
            seed={plan.seed}
            siglaCasa="OLE"
            siglaFora="RIV"
            modo={modo}
            velocidade={vel}
            pulando={pulando}
            onModo={setModo}
            onVelocidade={setVel}
            onPular={() => setPulando(true)}
            onSair={() => setAoVivo(false)}
            momentos3d={momentos3d}
            relogio={relogio}
          />
        </Suspense>
      )}
      {resultado && <p style={{ marginTop: 12 }}>Fim de jogo. {resultado.ledger.length} decisões · {resultado.replanned ? '2º tempo refeito no servidor' : '2º tempo sem replan'}</p>}
    </main>
  );
}
