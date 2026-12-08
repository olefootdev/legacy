/**
 * A PARTIDA DO USUÁRIO AUSENTE no SÓ PLACAR (Etapa 8 — docs/match-engine/ETAPA-8.md, decisão do fundador em 07/12).
 *
 * Antes, o placar de quem não estava em campo saía do runMatchMinute em modo auto: ~0,5 gol por partida, o
 * adversário fazia 0,05, e o usuário ganhava 49–54% com QUALQUER diferença de força. Agora o placar é o do só placar
 * (server/src/lib/partida/soPlacar.ts, a curva do motor de posses) com o fio da partida (liga|casa|fora|kickoff).
 *
 * O runMatchMinute continua rodando para o que ele faz bem no elenco do usuário: fadiga, lesões, cartões, notas,
 * passes. Só os GOLS saem dele: os eventos de gol dele são apagados e os do só placar entram no lugar, com o autor
 * sorteado no mesmo fio (atacante pesa mais que meia, meia mais que zagueiro, goleiro nunca), para a ficha da
 * temporada (`mergeLedgerAfterMatch`) contar os gols certos.
 */
import type { LiveMatchSnapshot, MatchEventEntry } from '@/engine/types';
import { L } from '@/i18n/L';
import { fioDoSorteio, placarSoPlacar } from '../../server/src/lib/partida/soPlacar';

const PESO_DO_AUTOR = { attack: 5, mid: 3, def: 1, gk: 0 } as const;

export interface PartidaDoAusente {
  competicao: string;
  casa: string;
  fora: string;
  data: string | number;
  usuarioEmCasa: boolean;
  forcaUsuario: number;
  forcaAdversario: number;
}

/** Placar oficial (casa × fora da tabela) e o snapshot com os gols do só placar no lugar dos do runMatchMinute. */
export function aplicarSoPlacarNoAusente(
  snap: LiveMatchSnapshot,
  p: PartidaDoAusente,
): { snapshot: LiveMatchSnapshot; casa: number; fora: number } {
  const placar = placarSoPlacar({
    competicao: p.competicao,
    casa: p.casa,
    fora: p.fora,
    data: p.data,
    forcaCasa: p.usuarioEmCasa ? p.forcaUsuario : p.forcaAdversario,
    forcaFora: p.usuarioEmCasa ? p.forcaAdversario : p.forcaUsuario,
  });
  const meus = p.usuarioEmCasa ? placar.casa : placar.fora;
  const deles = p.usuarioEmCasa ? placar.fora : placar.casa;

  // Um fio só para os detalhes (minuto e autor), separado do fio do placar.
  const fio = fioDoSorteio(`${p.competicao}|${p.casa}|${p.fora}|${p.data}|gols`);
  const candidatos = (snap.homePlayers ?? []).filter((h) => h.playerId && PESO_DO_AUTOR[h.role] > 0);
  const pesoTotal = candidatos.reduce((s, h) => s + PESO_DO_AUTOR[h.role], 0);
  const autor = (): { id?: string; nome?: string } => {
    if (pesoTotal <= 0) return {};
    let u = fio() * pesoTotal;
    for (const h of candidatos) {
      u -= PESO_DO_AUTOR[h.role];
      if (u < 0) return { id: h.playerId, nome: h.name };
    }
    const h = candidatos[candidatos.length - 1]!;
    return { id: h.playerId, nome: h.name };
  };

  const gols: MatchEventEntry[] = [];
  for (let i = 0; i < meus + deles; i++) {
    const nosso = i < meus;
    const minuto = 1 + Math.floor(fio() * 90);
    const a = nosso ? autor() : {};
    gols.push({
      id: `so-placar-${p.casa}-${p.fora}-${p.data}-${i}`,
      minute: minuto,
      kind: nosso ? 'goal_home' : 'goal_away',
      playerId: a.id,
      momentumFlash: true,
      text: nosso
        ? a.nome ? L(`GOL! ${a.nome} marca.`, `GOAL! ${a.nome} scores.`) : L('GOL!', 'GOAL!')
        : L(`Gol do ${snap.awayShort}.`, `${snap.awayShort} score.`),
    });
  }

  // O feed é do mais novo para o mais velho (runMatchMinute faz unshift).
  const events = [...(snap.events ?? []).filter((e) => e.kind !== 'goal_home' && e.kind !== 'goal_away'), ...gols]
    .sort((x, y) => y.minute - x.minute);

  return {
    snapshot: { ...snap, homeScore: meus, awayScore: deles, events },
    casa: placar.casa,
    fora: placar.fora,
  };
}
