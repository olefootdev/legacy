import { useState } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
import { UmaLinha } from '@/components/ui';
import { fetchMeusAnuncios } from '@/market/squadMarketClient';

/** O jogador está preso no mercado entre managers (anúncio, empréstimo ou o time inteiro à venda)? */
async function presoNoMercado(playerId: string): Promise<boolean> {
  try {
    const m = await fetchMeusAnuncios();
    return m.ativos.some((a) => a.kind === 'team' || a.gamePlayerId === playerId) || m.emprestimos.some((e) => e.gamePlayerId === playerId);
  } catch {
    return false; // sem sessão/servidor: não há anúncio no servidor pra conflitar
  }
}

/** As propostas abertas dos clubes de IA: aceitar, recusar ou contrapropor. */
export function PropostasDaIA({ limite }: { limite?: number }) {
  const dispatch = useGameDispatch();
  const todas = useGameStore((s) => s.elencoVivo?.propostas);
  const propostas = (todas ?? []).filter((p) => p.status === 'aberta');
  const [contra, setContra] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const vender = async (id: string, playerId: string, resposta: { tipo: 'aceitar' } | { tipo: 'contra'; valor: number }) => {
    if (await presoNoMercado(playerId)) {
      setAviso(L('Esse jogador está anunciado ou emprestado no mercado. Tire o anúncio antes de vender pra um clube de IA.', 'This player is listed or on loan in the market. Remove the listing before selling to an AI club.'));
      return;
    }
    setAviso(null);
    dispatch({ type: 'RESPONDER_PROPOSTA_DA_IA', id, resposta });
  };
  if (!propostas.length) return <span className="font-prova text-[12px] text-mudo">{L('Nenhuma proposta aberta. Novas chegam toda semana.', 'No open offers. New ones arrive every week.')}</span>;
  return (
    <ul className="flex flex-col gap-2">
      {aviso ? <li className="border-2 border-baixa px-3 py-2 font-prova text-[12px] text-papel">{aviso}</li> : null}
      {propostas.slice(0, limite ?? 10).map((p) => (
        <li key={p.id} className="flex flex-col gap-2 border-2 border-linha px-3 py-2.5">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <UmaLinha className="font-impact text-[16px] uppercase text-papel">{p.playerName}</UmaLinha>
            <span className="shrink-0 font-spray text-[18px] font-black text-ouro-27 tabular-nums">{formatExp(p.valor)} EXP</span>
          </div>
          <span className="font-prova text-[11.5px] text-mudo">{L(`${p.clube} quer contratar. Vale até o fim da semana.`, `${p.clube} wants to sign him. Valid until the end of the week.`)}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void vender(p.id, p.playerId, { tipo: 'aceitar' })} className="bg-ouro-27 px-3 py-1.5 font-impact text-[14px] uppercase text-asfalto">{L('Vender', 'Sell')}</button>
            <button type="button" onClick={() => dispatch({ type: 'RESPONDER_PROPOSTA_DA_IA', id: p.id, resposta: { tipo: 'recusar' } })} className="border-2 border-linha px-3 py-1 font-impact text-[14px] uppercase text-papel">{L('Recusar', 'Decline')}</button>
            <input inputMode="numeric" aria-label={L('Contraproposta em EXP', 'Counter-offer in EXP')} placeholder={L('Contraproposta', 'Counter')} value={contra[p.id] ?? ''} onChange={(e) => setContra((c) => ({ ...c, [p.id]: e.target.value.replace(/\D/g, '') }))} className="w-32 border-2 border-linha bg-transparent px-2 py-1 font-prova text-[13px] text-papel" />
            <button type="button" disabled={!contra[p.id]} onClick={() => void vender(p.id, p.playerId, { tipo: 'contra', valor: Number(contra[p.id]) })} className="border-2 border-ouro-27 px-3 py-1 font-impact text-[14px] uppercase text-ouro-27 disabled:opacity-40">{L('Contrapropor', 'Counter')}</button>
          </div>
          <span className="font-prova text-[11px] text-mudo">{L('Contraproposta alta demais encerra a negociação.', 'A counter-offer that is too high ends the talks.')}</span>
        </li>
      ))}
    </ul>
  );
}
