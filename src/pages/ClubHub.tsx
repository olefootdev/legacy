import { useState } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { useTrackScreen } from '@/progression/trackEvent';
import { PlanoDeJogo } from '@/components/home/rua/PlanoDeJogo';
import { LinhaPorta, PortaArte, TopoPagina } from '@/components/ui';
import { Vestiario, type RespostaDada } from '@/components/home/rua/Vestiario';
import { usePendencias } from '@/hooks/usePendencias';
import { resolveRequest } from '@/systems/playerPersonality';
import { L } from '@/i18n/L';

/**
 * Clube (31/12, simplificado): quatro portas ilustradas (elenco, treino, estádio,
 * uniforme) e o resto em linha. O jogador que quer conversar é ouvido aqui.
 */
export function ClubHub() {
  useTrackScreen('screen_club_hub');
  const dispatch = useGameDispatch();
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);
  const pedido = useGameStore((s) => s.playerRequests?.[0] ?? null);
  const [resposta, setResposta] = useState<RespostaDada | null>(null);
  const [agora] = useState(() => Date.now());
  const pend = usePendencias(agora);
  const elenco = Object.values(players);
  const fora = pend.contratosEsgotados + pend.suspensos + pend.lesionados;
  const cansados = elenco.filter((p) => (p.fatigue ?? 0) >= 70).length;
  const quem = pedido ? players[pedido.playerId] : null;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={club.name} arte="cabine" foco="60% 60%" className="min-h-[170px] sm:min-h-[220px]" />

      {pedido || resposta ? (
        <Vestiario
          request={pedido}
          player={quem ? { pos: quem.pos, age: quem.age } : null}
          answered={resposta}
          onChoose={(choice) => {
            if (!pedido) return;
            setResposta({ playerName: pedido.playerName, choice, moralDelta: resolveRequest(pedido.kind, choice).moralDelta });
            dispatch({ type: 'RESOLVE_PLAYER_REQUEST', requestId: pedido.id, choice });
          }}
          suspendedCount={0}
          expiredCount={0}
          offersCount={0}
        />
      ) : null}

      {/* IPO DE CLUBE: quem não fecha 11 pode comprar um time pronto. */}
      {elenco.length < 11 ? <PortaArte titulo={L('Time pronto', 'Ready team')} linha={L('Você ainda não tem 11', "You don't have 11 yet")} arte="contrato" to="/clube/valores" /> : null}

      <nav aria-label={L('Áreas do clube', 'Club areas')} className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <PortaArte destaque alta titulo={L('Elenco', 'Squad')} arte="elenco" foco="38% 50%" to="/clube/elenco" selo={fora || undefined} />
        <PortaArte alta titulo={L('Treino', 'Train')} arte="treino" foco="62% 50%" to="/clube/treino" selo={cansados ? L(`${cansados} cansados`, `${cansados} tired`) : undefined} />
        <PortaArte alta titulo={L('Estádio', 'Stadium')} arte="estadio" foco="50% 50%" to="/clube/estruturas" />
        <PortaArte alta titulo={L('Uniforme', 'Kit')} arte="uniforme" foco="50% 50%" to="/clube/uniforme" />
      </nav>

      <PlanoDeJogo opponentName={null} />

      <div className="grid min-w-0 grid-cols-1 lg:grid-cols-2 lg:gap-x-8">
        <LinhaPorta titulo={L('Comissão técnica', 'Staff')} to="/clube/staff" />
        <LinhaPorta titulo={L('Base', 'Academy')} valor={elenco.filter((p) => p.archetype === 'novo_talento').length || undefined} to="/clube/academia" />
        <LinhaPorta titulo={L('Conselho e caixa', 'Board and cash')} to="/clube/conselho" />
        <LinhaPorta titulo={L('Propostas da semana', 'Weekly offers')} to="/clube/elenco-vivo" />
        <LinhaPorta titulo={L('Valor dos jogadores', 'Player values')} to="/clube/valores" />
        <LinhaPorta titulo={L('Falar com o Coach', 'Talk to the Coach')} to="/coach/chat" />
      </div>
    </div>
  );
}
