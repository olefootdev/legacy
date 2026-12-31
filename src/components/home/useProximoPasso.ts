/**
 * O PRÓXIMO PASSO da Home: uma coisa por vez, a mais importante de agora.
 * Ordem: abrir o clube → o que trava o time → prêmio pronto → decisões → o que fazer hoje.
 */
import { useMemo } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { TEMPORADA_ATUAL } from '@/game/temporada';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { usePrimeiraSemana } from '@/carreira/PrimeiraSemanaCard';
import { usePresencaLigaGlobal } from '@/ligaGlobal/presenca';
import { cardDe, arteDaCara } from '@/historia/card';
import { chaveDoPasse, nivelDoPasse, podeJogarClassico, trilhaGratis, eventosVazio } from '@/eventos/eventos';
import { marcoPendente, marcosAlcancados } from '@/social/marcos';
import { arteDaPagina } from '@/components/ui/Porta';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
import type { Pendencias } from '@/hooks/usePendencias';

export interface Passo { id: string; titulo: string; botao: string; imagem: string; to?: string; pegar?: () => void }

export function useProximoPasso(pend: Pendencias): Passo {
  const dispatch = useGameDispatch();
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);
  const historia = useGameStore((s) => s.historia);
  const desafios = useGameStore((s) => s.dailyChallenges?.challenges);
  const pedido = useGameStore((s) => s.playerRequests?.[0]);
  const eventos = useGameStore((s) => s.eventos);
  const resgatadas = useGameStore((s) => s.missoesResgatadas);
  const propostasIA = useGameStore((s) => (s.elencoVivo?.propostas ?? []).reduce((n, p) => n + (p.status === 'aberta' ? 1 : 0), 0));
  const finance = useGameStore((s) => s.finance);
  const conselho = useGameStore((s) => s.conselho);
  const vistos = useGameStore((s) => s.marcosVistos);
  const global = usePresencaLigaGlobal();
  const semana = usePrimeiraSemana();

  const marco = useMemo(
    () => marcoPendente(marcosAlcancados({ finance, missoesResgatadas: resgatadas, eventos, conselho, club }), vistos ?? []),
    [finance, resgatadas, eventos, conselho, club, vistos],
  );

  const n = Object.keys(players).length;
  if (club.identidade && !club.identidade.estreia && n >= 11) return { id: 'estreia', titulo: L('Jogo da fundação', 'Founding match'), botao: L('Jogar', 'Play'), to: '/fundacao/estreia', imagem: arteDaPagina('partida') };
  if (!club.identidade) return { id: 'fundar', titulo: L('Escolha o estilo do time', 'Pick your team style'), botao: L('Escolher', 'Pick'), to: '/fundacao', imagem: arteDaPagina('elenco') };
  if (global?.noTime && global.pausado) return { id: 'pausado', titulo: L('Vença 1 jogo e volte à liga', 'Win 1 match to rejoin the league'), botao: L('Jogar', 'Play'), to: '/match/classic', imagem: arteDaPagina('ligas') };
  if (pend.contratosEsgotados) return { id: 'contrato', titulo: L(`Contratos vencidos: ${pend.contratosEsgotados}`, `Expired contracts: ${pend.contratosEsgotados}`), botao: L('Renovar', 'Renew'), to: '/clube/elenco', imagem: arteDaPagina('contrato') };
  const pronto = desafios?.find((c) => c.completed && !c.claimed);
  if (pronto) return { id: 'desafio', titulo: pronto.title, botao: `+${formatExp(pronto.reward)}`, pegar: () => dispatch({ type: 'CLAIM_CHALLENGE_REWARD', challengeId: pronto.id }), imagem: arteDaPagina('missoes') };
  if (semana?.daVez?.estado === 'pronta') { const t = semana.daVez.tarefa; return { id: 'semana', titulo: t.titulo, botao: `+${formatExp(t.exp)}`, pegar: () => semana.resgatar(t), imagem: arteDaPagina('missoes') }; }
  const ev = eventos ?? eventosVazio();
  const nivel = nivelDoPasse(ev.passe.temporada === TEMPORADA_ATUAL ? ev.passe.xp : 0);
  if (trilhaGratis().some((x) => nivel >= x.nivel && !(resgatadas ?? []).includes(chaveDoPasse(TEMPORADA_ATUAL, x.nivel)))) return { id: 'passe', titulo: L('Prêmio do passe', 'Pass reward'), botao: L('Pegar', 'Claim'), to: '/eventos', imagem: arteDaPagina('carteira') };
  if (!cardDe(players) && n >= 11 && historia) return { id: 'card', titulo: L('Monte o seu craque', 'Make your star'), botao: L('Montar', 'Make'), to: '/historia', imagem: arteDaCara(5) };
  if (pedido) return { id: 'pedido', titulo: L(`${pedido.playerName} quer falar`, `${pedido.playerName} wants a word`), botao: L('Ouvir', 'Listen'), to: '/clube', imagem: arteDaPagina('elenco') };
  if (pend.propostas) return { id: 'oferta', titulo: L('Querem seu jogador', 'Your player is wanted'), botao: L('Ver', 'See'), to: '/mercado/transfer', imagem: arteDaPagina('contrato') };
  if (podeJogarClassico(ev, diaDeBrasilia())) return { id: 'classico', titulo: L('Hoje tem clássico', "It's derby day"), botao: L('Jogar', 'Play'), to: '/eventos', imagem: arteDaPagina('amigo') };
  if (semana?.daVez) return { id: 'semana', titulo: semana.daVez.tarefa.titulo, botao: L('Fazer', 'Go'), to: semana.daVez.tarefa.link, imagem: arteDaPagina('missoes') };
  if (marco) return { id: 'marco', titulo: L('Conquista nova', 'New achievement'), botao: L('Ver', 'See'), to: '/manager', imagem: arteDaPagina('copa') };
  if (propostasIA) return { id: 'proposta', titulo: L('Querem seu jogador', 'Your player is wanted'), botao: L('Ver', 'See'), to: '/clube/elenco-vivo', imagem: arteDaPagina('contrato') };
  const aberto = desafios?.find((c) => !c.completed);
  if (aberto) return { id: 'andando', titulo: aberto.description, botao: `${aberto.progress}/${aberto.target}`, to: '/manager/missoes', imagem: arteDaPagina('missoes') };
  return { id: 'treino', titulo: L('Prepare o time', 'Get the team ready'), botao: L('Treinar', 'Train'), to: '/clube/treino', imagem: arteDaPagina('treino') };
}
