/**
 * /clube/elenco-vivo — Fase 2 do plano "Olefoot engajado".
 * Papel de cada jogador (mexe na moral), idade, jovens da base, propostas dos clubes
 * de IA, relatório semanal do olheiro (cargo Juvenil+) e quem já pendurou as chuteiras.
 */
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { OvrSelo } from '@/components/clube/escada';
import { Dobra, LinhaPorta, SecaoRua, TopoPagina } from '@/components/ui';
import { rotuloPosicao } from '@/transfer/marketFilters';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { formatExp } from '@/systems/economy';
import { IDADE_DA_APOSENTADORIA, IDADE_DO_DECLINIO, ovrDe, protegido, relatorioDoOlheiro, rotuloDoPapel, semanaISO, type Papel } from '@/elenco/elencoVivo';
import { PropostasDaIA } from '@/elenco/PropostasDaIA';
import { useElencoVivo } from '@/elenco/useElencoVivo';
import { temVantagem } from '@/carreira/carreira';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { fetchGenesisMarketPlayerRowsOrdered, genesisRowToPlayerEntity } from '@/supabase/genesisMarket';
import type { PlayerEntity } from '@/entities/types';

const PAPEIS: Papel[] = ['titular', 'rodizio', 'promessa'];
const NOME_DA_LINHA: Record<string, string> = { gol: L('Gol', 'Goal'), defesa: L('Defesa', 'Defence'), meio: L('Meio-campo', 'Midfield'), ataque: L('Ataque', 'Attack') };

export default function ElencoVivo() {
  useElencoVivo();
  const dispatch = useGameDispatch();
  const players = useGameStore((s) => s.players);
  const ev = useGameStore((s) => s.elencoVivo);
  const moralSalva = useGameStore((s) => s.playerMoral);
  const moral = moralSalva ?? {};
  const finance = useGameStore((s) => s.finance);
  const olheiro = temVantagem({ finance }, 'olheiro');
  const temProposta = !!ev?.propostas?.some((p) => p.status === 'aberta');
  const [catalogo, setCatalogo] = useState<PlayerEntity[] | null>(null);
  useEffect(() => {
    if (!olheiro) return;
    void fetchGenesisMarketPlayerRowsOrdered().then((rows) => setCatalogo(rows.map(genesisRowToPlayerEntity))).catch(() => setCatalogo([]));
  }, [olheiro]);
  const elenco = useMemo(() => Object.values(players).sort((a, b) => ovrDe(b) - ovrDe(a)), [players]);
  const relatorio = useMemo(() => (catalogo ? relatorioDoOlheiro(elenco, catalogo, semanaISO(diaDeBrasilia())) : null), [catalogo, elenco]);
  const daBase = new Set(ev?.daBase ?? []);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 pb-28 sm:px-4 md:pb-12">
      <TopoPagina titulo={L('Elenco vivo', 'Living squad')} linha={L('Gente, não cartas.', 'People, not cards.')} arte="craque" foco="50% 18%" voltar="/clube/elenco" className="min-h-[180px]" />

      {temProposta ? (
        <section className="flex flex-col gap-2" aria-label={L('Propostas', 'Offers')}>
          <SecaoRua label={L('Propostas', 'Offers')} />
          <PropostasDaIA />
        </section>
      ) : null}

      <section className="flex flex-col gap-2" aria-label={L('Papéis', 'Roles')}>
        <SecaoRua label={L('Papel de cada um', 'Everyone’s role')} />
        <ul className="flex flex-col gap-px bg-linha">
          {elenco.map((p) => {
            const papel = ev?.papeis[p.id];
            const m = Math.round(moral[p.id]?.moral ?? 50);
            const veterano = (p.age ?? 0) >= IDADE_DO_DECLINIO && !protegido(p);
            return (
              <li key={p.id} className="min-w-0 bg-asfalto-27">
                <details className="group/papel">
                  <summary className="flex min-h-[58px] cursor-pointer list-none items-center gap-3 hover:bg-concreto focus-visible:outline-2 focus-visible:outline-rua [&::-webkit-details-marker]:hidden">
                    <OvrSelo ovr={ovrDe(p)} className="h-10 w-10 text-[20px]" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-voz text-[20px] leading-none text-papel">{p.name}</span>
                      <span className={cn('text-[14px] leading-none', veterano ? 'text-baixa' : 'text-suave')}>
                        {rotuloPosicao(p.pos)}{p.age != null ? ` · ${p.age} ${L('anos', 'y/o')}` : ''}{daBase.has(p.id) ? L(' · da base', ' · academy') : ''}
                      </span>
                    </span>
                    {papel ? <span className="shrink-0 font-impact text-[17px] uppercase text-ouro-27">{rotuloDoPapel(papel)}</span> : null}
                    <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-rua group-open/papel:rotate-180" />
                  </summary>
                  <div className="flex flex-col gap-2 bg-concreto p-3">
                    <p className="font-impact text-[17px] uppercase text-papel">{L('Moral', 'Morale')} {m}</p>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label={L(`Papel de ${p.name}`, `${p.name}'s role`)}>
                      {PAPEIS.map((x) => (
                        <button key={x} type="button" aria-pressed={papel === x} onClick={() => dispatch({ type: 'DEFINIR_PAPEL', playerId: p.id, papel: papel === x ? null : x })}
                          className={cn('min-h-[48px] min-w-0 border-2 px-1 font-impact text-[16px] uppercase leading-none', papel === x ? 'border-ouro-27 bg-ouro-27 text-asfalto-27' : 'border-linha text-papel hover:border-papel')}>
                          {rotuloDoPapel(x)}
                        </button>
                      ))}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-col">
        {olheiro ? (
          <Dobra titulo={L('Olheiro', 'Scout')} valor={relatorio ? NOME_DA_LINHA[relatorio.linha] : undefined}>
            {!relatorio ? (
              <p className="text-[16px] text-suave">{L('Procurando…', 'Scouting…')}</p>
            ) : relatorio.indicados.length ? (
              <>
                <ul className="flex flex-col">
                  {relatorio.indicados.map((p) => (
                    <li key={p.id} className="flex min-h-[48px] items-center justify-between gap-3 border-b border-linha">
                      <span className="min-w-0 truncate font-voz text-[20px] text-papel">{p.name}</span>
                      <span className="shrink-0 font-impact text-[19px] tabular-nums text-ouro-27">{rotuloPosicao(p.pos)} {ovrDe(p)}</span>
                    </li>
                  ))}
                </ul>
                <LinhaPorta to="/mercado/transfer" titulo={L('Contratar', 'Sign')} />
              </>
            ) : (
              <p className="text-[16px] text-papel">{L('Ninguém melhor hoje. Volte semana que vem.', 'Nobody better today. Back next week.')}</p>
            )}
          </Dobra>
        ) : null}
        <Dobra titulo={L('Como funciona', 'How it works')}>
          <ul className="flex flex-col gap-2 text-[16px] leading-snug text-papel">
            <li>{L('Titular parado perde moral. Promessa que joga se empolga.', 'Benched starters lose morale. Prospects who play get fired up.')}</li>
            <li>{L(`Aos ${IDADE_DO_DECLINIO} o corpo pesa. Aos ${IDADE_DA_APOSENTADORIA} ele se aposenta e o clube recebe o valor dele.`, `At ${IDADE_DO_DECLINIO} the body slows. At ${IDADE_DA_APOSENTADORIA} he retires and the club gets his value.`)}</li>
            <li>{L('Seu jogador da foto, os Legacy e as lendas da Fundação nunca se aposentam.', 'Your photo player, Legacy players and Foundation legends never retire.')}</li>
            {!olheiro ? <li>{L('O olheiro chega no cargo Juvenil: 100 mil EXP na carreira.', 'The scout arrives at Youth rank: 100k career EXP.')}</li> : null}
          </ul>
        </Dobra>
        {ev?.aposentados.length ? (
          <Dobra titulo={L('Aposentados', 'Retired')} valor={ev.aposentados.length}>
            <ul className="flex flex-col">
              {ev.aposentados.slice().reverse().map((a) => (
                <li key={a.id} className="flex min-h-[44px] items-center justify-between gap-3 border-b border-linha">
                  <span className="min-w-0 truncate font-voz text-[20px] text-papel">{a.nome}, {a.idade}</span>
                  <span className="shrink-0 font-impact text-[17px] text-ouro-27">+{formatExp(a.indenizacao)} EXP</span>
                </li>
              ))}
            </ul>
          </Dobra>
        ) : null}
      </div>
    </div>
  );
}
