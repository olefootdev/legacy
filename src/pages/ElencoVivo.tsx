/**
 * /clube/elenco-vivo — Fase 2 do plano "Olefoot engajado".
 * Papel de cada jogador (mexe na moral), idade, jovens da base, propostas dos clubes
 * de IA, relatório semanal do olheiro (cargo Juvenil+) e quem já pendurou as chuteiras.
 */
import { useEffect, useMemo, useState } from 'react';
import { BackButton } from '@/components/BackButton';
import { SecaoRua, UmaLinha } from '@/components/ui';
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
  const [catalogo, setCatalogo] = useState<PlayerEntity[] | null>(null);
  useEffect(() => {
    if (!olheiro) return;
    void fetchGenesisMarketPlayerRowsOrdered().then((rows) => setCatalogo(rows.map(genesisRowToPlayerEntity))).catch(() => setCatalogo([]));
  }, [olheiro]);
  const elenco = useMemo(() => Object.values(players).sort((a, b) => ovrDe(b) - ovrDe(a)), [players]);
  const relatorio = useMemo(() => (catalogo ? relatorioDoOlheiro(elenco, catalogo, semanaISO(diaDeBrasilia())) : null), [catalogo, elenco]);
  const daBase = new Set(ev?.daBase ?? []);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/clube/elenco" label={L('Elenco', 'Squad')} />
      <section className="flex flex-col gap-2">
        <SecaoRua label={L('Elenco vivo', 'Living squad')} />
        <h1 className="font-voz text-[clamp(36px,9vw,56px)] leading-[0.9] text-papel">{L('Gente, não cartas', 'People, not cards')}</h1>
        <span className="font-prova text-[12px] text-mudo">
          {L(`A cada temporada todos fazem aniversário. A partir de ${IDADE_DO_DECLINIO} o corpo pesa; aos ${IDADE_DA_APOSENTADORIA} penduram as chuteiras e o clube recebe a indenização pelo valor de mercado. O jogador criado pela foto, os Legacy e as lendas da Fundação nunca se aposentam.`,
            `Every season everyone gets a year older. From ${IDADE_DO_DECLINIO} the body slows down; at ${IDADE_DA_APOSENTADORIA} they retire and the club is paid their market value. Your photo player, Legacy players and Foundation legends never retire.`)}
        </span>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Propostas', 'Offers')}>
        <SecaoRua label={L('Propostas dos clubes', 'Club offers')} />
        <PropostasDaIA />
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Olheiro', 'Scout')}>
        <SecaoRua label={L('Relatório do olheiro', 'Scout report')} />
        {!olheiro ? (
          <span className="font-prova text-[12px] text-mudo">{L('O olheiro chega no cargo Juvenil (100 mil EXP na carreira).', 'The scout arrives at the Youth rank (100k career EXP).')}</span>
        ) : !relatorio ? (
          <span className="font-prova text-[12px] text-mudo">{L('O olheiro está fechando o relatório…', 'The scout is finishing the report…')}</span>
        ) : (
          <>
            <span className="font-prova text-[12px] text-mudo">{L(`Ponto fraco do elenco: ${NOME_DA_LINHA[relatorio.linha]}.`, `Squad weak spot: ${NOME_DA_LINHA[relatorio.linha]}.`)}</span>
            {relatorio.indicados.length ? (
              <ul className="flex flex-col gap-1">
                {relatorio.indicados.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 border-b-2 border-linha py-2">
                    <UmaLinha className="font-impact text-[16px] uppercase text-papel">{p.name} · {p.pos}</UmaLinha>
                    <span className="font-spray text-[18px] font-black tabular-nums text-ouro-27">{ovrDe(p)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="font-prova text-[12px] text-mudo">{L('Ninguém no mercado reforça essa linha hoje. Novo relatório na semana que vem.', 'Nobody on the market strengthens that line today. New report next week.')}</span>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Papéis', 'Roles')}>
        <SecaoRua label={L('Papel de cada um', 'Everyone’s role')} />
        <span className="font-prova text-[12px] text-mudo">{L('Titular que fica fora perde moral; promessa que joga se empolga; rodízio aceita revezar.', 'A starter left out loses morale; a prospect who plays gets fired up; rotation accepts sharing.')}</span>
        <ul className="flex flex-col">
          {elenco.map((p) => {
            const papel = ev?.papeis[p.id];
            const m = Math.round(moral[p.id]?.moral ?? 50);
            return (
              <li key={p.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-linha py-2">
                <span className="w-9 shrink-0 font-spray text-[18px] font-black tabular-nums text-papel">{ovrDe(p)}</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <UmaLinha className="font-impact text-[15px] uppercase text-papel">{p.name}{daBase.has(p.id) ? L(' · da base', ' · academy') : ''}</UmaLinha>
                  <span className={cn('font-prova text-[11px]', (p.age ?? 0) >= IDADE_DO_DECLINIO && !protegido(p) ? 'text-baixa' : 'text-mudo')}>
                    {p.pos} · {p.age != null ? `${p.age} ${L('anos', 'y/o')}` : '—'} · {L('moral', 'morale')} {m}
                  </span>
                </div>
                <div className="flex shrink-0 gap-1" role="group" aria-label={L(`Papel de ${p.name}`, `${p.name}'s role`)}>
                  {PAPEIS.map((x) => (
                    <button key={x} type="button" aria-pressed={papel === x} onClick={() => dispatch({ type: 'DEFINIR_PAPEL', playerId: p.id, papel: papel === x ? null : x })}
                      className={cn('border-2 px-2 py-1 font-prova text-[11px] font-bold uppercase', papel === x ? 'border-ouro-27 bg-ouro-27 text-asfalto' : 'border-linha text-mudo')}>
                      {rotuloDoPapel(x)}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {ev?.aposentados.length ? (
        <section className="flex flex-col gap-2" aria-label={L('Aposentados', 'Retired')}>
          <SecaoRua label={L('Penduraram as chuteiras', 'Hung up their boots')} />
          {ev.aposentados.slice().reverse().map((a) => (
            <span key={a.id} className="font-prova text-[12px] text-mudo">{a.nome} · {a.idade} {L('anos', 'y/o')} · {a.temporada} · +{formatExp(a.indenizacao)} EXP</span>
          ))}
        </section>
      ) : null}
    </div>
  );
}
