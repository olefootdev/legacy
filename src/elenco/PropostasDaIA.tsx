import { useState } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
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
      setAviso(L('Ele está no mercado. Tire o anúncio antes.', 'He is on the market. Remove the listing first.'));
      return;
    }
    setAviso(null);
    dispatch({ type: 'RESPONDER_PROPOSTA_DA_IA', id, resposta });
  };
  if (!propostas.length) return <span className="text-[15px] text-suave">{L('Nenhuma proposta agora.', 'No offers right now.')}</span>;
  return (
    <ul className="flex flex-col gap-2">
      {aviso ? <li className="border-2 border-baixa px-3 py-2 text-[15px] text-papel">{aviso}</li> : null}
      {propostas.slice(0, limite ?? 10).map((p) => (
        <li key={p.id} className="flex flex-col gap-3 bg-concreto p-3">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <span className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-voz text-[22px] leading-none text-papel">{p.playerName}</span>
              <span className="truncate text-[14px] leading-none text-suave">{p.clube}</span>
            </span>
            <span className="shrink-0 font-impact text-[22px] leading-none text-ouro-27 tabular-nums">{formatExp(p.valor)} EXP</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void vender(p.id, p.playerId, { tipo: 'aceitar' })} className="min-h-[48px] border-2 border-papel font-impact text-[18px] uppercase leading-none text-papel hover:bg-papel hover:text-asfalto-27">{L('Vender', 'Sell')}</button>
            <button type="button" onClick={() => dispatch({ type: 'RESPONDER_PROPOSTA_DA_IA', id: p.id, resposta: { tipo: 'recusar' } })} className="min-h-[48px] border-2 border-linha font-impact text-[18px] uppercase leading-none text-suave hover:border-papel hover:text-papel">{L('Recusar', 'Decline')}</button>
          </div>
          <details>
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center font-impact text-[17px] uppercase text-rua [&::-webkit-details-marker]:hidden">{L('Pedir mais', 'Ask for more')}</summary>
            <div className="flex gap-2">
              <input inputMode="numeric" aria-label={L('Contraproposta em EXP', 'Counter-offer in EXP')} placeholder="EXP" value={contra[p.id] ?? ''} onChange={(e) => setContra((c) => ({ ...c, [p.id]: e.target.value.replace(/\D/g, '') }))} className="min-h-[48px] min-w-0 flex-1 border-2 border-linha bg-transparent px-3 text-[17px] text-papel focus:border-rua focus:outline-none" />
              <button type="button" disabled={!contra[p.id]} onClick={() => void vender(p.id, p.playerId, { tipo: 'contra', valor: Number(contra[p.id]) })} className="min-h-[48px] border-2 border-ouro-27 px-4 font-impact text-[18px] uppercase text-ouro-27 disabled:opacity-40">{L('Pedir', 'Ask')}</button>
            </div>
            <p className="mt-2 text-[14px] text-suave">{L('Pediu demais, eles desistem.', 'Ask too much and they walk away.')}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
