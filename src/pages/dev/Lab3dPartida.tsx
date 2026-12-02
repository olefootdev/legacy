/**
 * /dev/3d-partida — MOMENTOS 3D, Fase 4 (só em DEV): o PALCO DE VERDADE da
 * Partida Viva (PartidaVivaPalco) com o 3D ligado, alimentado por um canal
 * roteirizado com o gol real dos 31' (src/partida3d/golReal.json), na mesma
 * sequência que o QuickPlanPlayer publica: jogo → momento decisivo (o manager
 * escolhe no trilho) → gol/comemoração (filme 2D: espera → replay → giz) → 'seguir'.
 * Serve pra conferir a ligação sem login nem servidor.
 */
import { useEffect, useMemo, useState } from 'react';
import { PartidaVivaPalco } from '@/partidaViva/PartidaVivaPalco';
import { criarCanalAoVivo } from '@/partidaViva/canal';
import { montarFichas } from '@/partidaViva/escalacao';
import type { QuadroAoVivo } from '@/partidaViva/tipos';
import type { MatchPlanEvent } from '@/match/quickPlanTypes';
import { DIGITAIS_DO_LAB, DIGITAL_LIGADO, NOMES_DO_LAB, desligarDigitais, ligarDigitaisDoLab } from './digitaisDoLab';
import golReal from '@/partida3d/golReal.json';

interface JogadorDoFixture { id: string; nome: string; pos: string }
const cru = golReal as unknown as { seed: string; casa: JogadorDoFixture[]; fora: JogadorDoFixture[]; lance: MatchPlanEvent };
const nomeDe = (id: string, nome: string) => (DIGITAL_LIGADO ? NOMES_DO_LAB[id] ?? nome : nome);
const fixture = { ...cru, casa: cru.casa.map((j) => ({ ...j, nome: nomeDe(j.id, j.nome) })), lance: { ...cru.lance, actor_name: nomeDe(cru.lance.actor_id ?? '', cru.lance.actor_name ?? '') } };

export default function Lab3dPartida() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => { void ligarDigitaisDoLab().then(() => setPronto(true)); return desligarDigitais; }, []);
  return pronto ? <Partida /> : null;
}

function Partida() {
  const canal = useMemo(() => criarCanalAoVivo(), []);
  const [velocidade, setVelocidade] = useState<1 | 2 | 4>(1);
  const fichas = useMemo(() => {
    const e = (l: JogadorDoFixture[]) => l.map((j, i) => ({ id: j.id, nome: j.nome, pos: j.pos, fadiga: 15, velocidade: 72, ovr: 68 + ((i * 7) % 17) }));
    const todas = [...montarFichas('home', e(fixture.casa)), ...montarFichas('away', e(fixture.fora))];
    // a foto do card do Genesis entra na ficha (trilho e card do gol)
    return todas.map((f) => (DIGITAL_LIGADO && DIGITAIS_DO_LAB[f.id] ? { ...f, rosto: `/players-photos/genesis/GEN-${DIGITAIS_DO_LAB[f.id]}-card.webp` } : f));
  }, []);

  useEffect(() => {
    const ev = fixture.lance;
    const base = (minuto: number): QuadroAoVivo => ({ minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 55, estilo, lance: null, gol: null, narracao: [] });
    const goleiroFora = fixture.fora.find((j) => j.pos === 'GOL')!;
    let placar = 0, estilo = 'possession';
    const timers: number[] = [];
    const depois = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    const decisivo = () => canal.publicar({
      ...base(ev.minute), fase: 'clutch', lance: ev, placarCasa: placar,
      decisao: {
        tipo: 'decisivo', chave: `clutch-${ev.minute}`, titulo: 'Momento decisivo', texto: 'A bola chegou no craque na entrada da área.',
        protagonista: ev.actor_name,
        opcoes: Object.keys(ev.decisivo?.opcoes ?? { colocado: true, forte: true, passe: false }).map((k) => ({ id: k, rotulo: k })),
        duelo: { nosso: { id: ev.actor_id!, nome: ev.actor_name ?? '' }, deles: { id: goleiroFora.id, nome: goleiroFora.nome } },
      },
      narracao: [{ id: 'n1', minuto: ev.minute, texto: `${ev.minute}' — Momento decisivo!` }],
    });
    canal.registrarResponder((id) => {
      if (id === 'seguir') { depois(400, () => canal.publicar({ ...base(ev.minute + 1), placarCasa: placar })); depois(9000, decisivo); return; }
      if (id.startsWith('estilo:')) { estilo = id.slice(7); canal.publicar({ ...canal.ultimo()!, estilo }); return; }
      if (id === 'retomar' || id === 'pausar' || id.includes(':')) return;
      // Escolheu no momento decisivo → no lab sempre o gol do plano (quem decide é o servidor).
      placar += 1;
      canal.publicar({
        ...base(ev.minute), fase: 'celebration', lance: ev, placarCasa: placar,
        gol: { chave: `clutch-${ev.minute}-${placar}`, nome: ev.actor_name ?? '', lado: 'home', actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg },
        narracao: [{ id: `g${placar}`, minuto: ev.minute, texto: `${ev.minute}' — GOL de ${ev.actor_name}!` }],
      });
    });
    canal.publicar(base(28));
    // ?espera=20 → segundos de jogo corrido antes da decisão (pra ver a janela de ouro)
    depois(Number(new URLSearchParams(window.location.search).get('espera') ?? 5) * 1000, decisivo);
    return () => { timers.forEach((t) => window.clearTimeout(t)); canal.registrarResponder(null); };
  }, [canal]);

  return (
    <PartidaVivaPalco
      canal={canal}
      fichas={fichas}
      formacaoCasa="4-3-3"
      formacaoFora="4-3-3"
      seed={fixture.seed}
      siglaCasa="OLE"
      siglaFora="VIS"
      modo="completa"
      velocidade={velocidade}
      pulando={false}
      onModo={() => {}}
      onVelocidade={setVelocidade}
      onPular={() => {}}
      onSair={() => window.history.back()}
      momentos3d={{ extras: new Set() }}
    />
  );
}
