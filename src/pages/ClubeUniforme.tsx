/**
 * CLUBE · UNIFORME (14/10/2026) — a camisa do clube, editável a qualquer hora.
 *
 * Antes a camisa só existia na Fundação. Aqui o manager muda peça por peça
 * (corpo, mangas, calção, meião, gola, punho, texto do peito) e salva: a camisa
 * vale em todo aparelho (servidor) e veste o time no campo do LEGACY.
 * Não mexe em formação nem no DNA — a camisa não chega ao motor.
 */
import { useMemo, useState } from 'react';
import { Dobra, TopoPagina } from '@/components/ui';
import { CriadorDeUniforme } from '@/components/uniforme/CriadorDeUniforme';
import { camisaDoClube, type CamisaDoClube } from '@/club/camisa';
import { useGameDispatch, useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { useTrackScreen } from '@/progression/trackEvent';
import { L } from '@/i18n/L';

export default function ClubeUniforme() {
  useTrackScreen('screen_club_hub');
  const dispatch = useGameDispatch();
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);
  const salva = useMemo(() => camisaDoClube(club), [club]);
  const [camisa, setCamisa] = useState<CamisaDoClube>(salva);
  const [salvoEm, setSalvoEm] = useState<number | null>(null);
  const iniciais = (club.shortName || '').toUpperCase().slice(0, 3);
  const mudou = JSON.stringify({ ...camisa, editadaEm: undefined }) !== JSON.stringify({ ...salva, editadaEm: undefined });

  // As costas mostram o craque do time (o melhor atacante; sem elenco, a sigla e o 10).
  const craque = useMemo(() => {
    const lista = Object.values(players);
    const atacantes = lista.filter((p) => /ATA|CA|PD|PE|ST/i.test(p.pos));
    const melhor = (atacantes.length ? atacantes : lista).sort((a, b) => overallFromAttributes(b.attrs, b.pos) - overallFromAttributes(a.attrs, a.pos))[0];
    return melhor ? { nome: (melhor.name.split(' ').slice(-1)[0] ?? melhor.name).toUpperCase(), numero: melhor.num } : null;
  }, [players]);

  const salvar = () => {
    dispatch({ type: 'SET_CLUB_CAMISA', camisa });
    setSalvoEm(Date.now());
    window.setTimeout(() => setSalvoEm(null), 2500);
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-xl flex-col gap-4 px-3 pb-24 text-papel sm:px-4">
      <TopoPagina titulo={L('Uniforme', 'Kit')} arte="uniforme" foco="75% 30%" voltar="/clube" className="min-h-[130px] gap-0 sm:min-h-[180px]" />

      <CriadorDeUniforme camisa={camisa} onChange={(c) => { setCamisa(c); setSalvoEm(null); }} iniciais={iniciais} nome={craque?.nome} numero={craque?.numero} />

      <Dobra titulo={L('Goleiro', 'Goalkeeper')}>
        <p className="text-[16px] text-papel">{L('Joga de outra cor, escolhida pelo jogo.', 'Wears another colour, picked by the game.')}</p>
      </Dobra>

      {/* Acima do menu de baixo no celular; no computador, colada no rodapé. */}
      {mudou || salvoEm ? (
        <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom,0px))] z-40 border-t-2 border-linha bg-asfalto-27 px-3 pb-5 pt-2.5 lg:bottom-0 lg:py-3">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <button
              type="button"
              onClick={() => { setCamisa(salva); setSalvoEm(null); }}
              disabled={!mudou}
              className="min-h-[52px] border-2 border-papel px-4 font-impact text-[18px] uppercase text-papel disabled:opacity-40"
            >
              {L('Desfazer', 'Undo')}
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={!mudou}
              className="min-h-[52px] flex-1 bg-rua px-4 font-impact text-[22px] uppercase text-asfalto-27 disabled:bg-concreto disabled:text-alta"
            >
              {salvoEm && !mudou ? L('Salvo', 'Saved') : L('Salvar', 'Save')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
