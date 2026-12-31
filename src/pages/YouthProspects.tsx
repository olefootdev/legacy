import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import { useGameStore, useGameDispatch } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { getEvolvedOverallCap } from '@/entities/playerEvolution';
import { cn } from '@/lib/utils';
import { youthAcademyProspectTrainingMultiplier } from '@/clubStructures/benefits';
import { getNextUpgradeCost } from '@/clubStructures/upgrade';
import { DEFAULT_BRO_PRICES_CENTS } from '@/clubStructures/broDefaults';
import { formatBroFromCents, formatExp } from '@/systems/economy';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { BarraSegmentos, BotaoRua, DEGRAU_CLASSES, Dobra, LinhaPorta, TopoPagina } from '@/components/ui';
import { DEGRAU_INFO, OvrSelo, degrauDe, ovrNumeroClasses } from '@/components/clube/escada';
import { playerPortraitSrc } from '@/lib/playerPortrait';
import { trackMissionEvent } from '@/progression/trackEvent';
import { rotuloPosicao } from '@/transfer/marketFilters';
import { countActiveAcademyProspects, MAX_ACTIVE_ACADEMY_PROSPECTS } from '@/entities/managerProspect';
import { L } from '@/i18n/L';

export function YouthProspects() {
  const players = useGameStore((s) => s.players);
  const finance = useGameStore((s) => s.finance);
  const youthLvl = useGameStore((s) => s.structures.youth_academy ?? 1);
  const dispatch = useGameDispatch();
  const prospectTrainMult = youthAcademyProspectTrainingMultiplier(youthLvl);
  const boosterPct = Math.round((prospectTrainMult - 1) * 100);

  const temVaga = countActiveAcademyProspects(players) < MAX_ACTIVE_ACADEMY_PROSPECTS;
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmUpgrade, setConfirmUpgrade] = useState(false);

  const crias = useMemo(
    () =>
      Object.values(players)
        .filter((p) => p.archetype === 'novo_talento')
        .filter((p) => (pos ? p.pos === pos : true))
        .filter((p) => (query ? p.name.toLowerCase().includes(query.toLowerCase()) : true))
        .sort((a, b) => overallFromAttributes(b.attrs, b.pos) - overallFromAttributes(a.attrs, a.pos)),
    [players, pos, query],
  );
  const allCrias = useMemo(() => Object.values(players).filter((p) => p.archetype === 'novo_talento'), [players]);
  const positions = useMemo(() => Array.from(new Set(allCrias.map((p) => p.pos))).sort(), [allCrias]);
  const selected = crias.find((p) => p.id === selectedId) ?? null;

  // ── Evolução da academia (com confirmação) ──
  const upCost = getNextUpgradeCost('youth_academy', youthLvl, DEFAULT_BRO_PRICES_CENTS);
  const upCanAfford = upCost ? (upCost.currency === 'exp' ? finance.ole >= upCost.amount : finance.broCents >= upCost.amount) : false;
  const upLabel = upCost ? (upCost.currency === 'exp' ? `${formatExp(upCost.amount)} EXP` : formatBroFromCents(upCost.amount)) : null;
  const nextBoosterPct = Math.round((youthAcademyProspectTrainingMultiplier(youthLvl + 1) - 1) * 100);

  const doUpgrade = () => {
    if (!upCost || !upCanAfford) return;
    dispatch({ type: 'UPGRADE_STRUCTURE', structureId: 'youth_academy' });
    trackMissionEvent('structure_upgraded');
    setConfirmUpgrade(false);
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 pb-10 sm:px-4">
      <TopoPagina titulo={L('Academia', 'Academy')} linha={allCrias.length ? undefined : L('A base começa com você.', 'The academy starts with you.')} arte="base" foco="60% 60%" voltar="/clube">
        <BarraSegmentos valor={youthLvl} max={5} segmentos={5} className="h-2.5 max-w-[220px]" />
        <BotaoRua to={allCrias.length ? '/clube/treino' : '/clube/elenco?criar=1'} className="mr-1 mt-1 self-start">
          {allCrias.length ? L('Treinar', 'Train') : L('Criar jogador', 'Create player')}
        </BotaoRua>
      </TopoPagina>

      {allCrias.length > 0 && (
        <>
          {allCrias.length > 8 && (
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-mudo" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Buscar', 'Search')} aria-label={L('Buscar por nome', 'Search by name')}
                  className="min-h-[48px] w-full border-2 border-linha bg-concreto pl-10 pr-2 text-[16px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none" />
              </div>
              <select value={pos} onChange={(e) => setPos(e.target.value)} aria-label={L('Posição', 'Position')} className="min-h-[48px] border-2 border-linha bg-concreto px-3 text-[16px] text-papel focus:border-rua focus:outline-none">
                <option value="">{L('Posição', 'Position')}</option>
                {positions.map((p) => <option key={p} value={p}>{rotuloPosicao(p)}</option>)}
              </select>
            </div>
          )}

          {/* Crias — cartas na escada por força; o resto no toque */}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {crias.map((p) => {
              const ovr = overallFromAttributes(p.attrs, p.pos);
              const cap = getEvolvedOverallCap(p);
              const headroom = Math.max(0, cap - ovr);
              const d = degrauDe(ovr);
              return (
                <li key={p.id} className="min-w-0">
                  <button type="button" onClick={() => setSelectedId(p.id)}
                    aria-label={L(`${p.name}, OVR ${ovr}, ${DEGRAU_INFO[d].nome}`, `${p.name}, OVR ${ovr}, ${DEGRAU_INFO[d].nome}`)}
                    className={cn(
                      'flex w-full min-w-0 flex-col gap-2 p-2.5 text-left transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua',
                      DEGRAU_CLASSES[d],
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={cn('font-impact text-[42px] leading-[0.85] tabular-nums', ovrNumeroClasses(d))}>{ovr}</span>
                        <span className={cn('mt-1 font-impact text-[17px] uppercase leading-none', d === 'respeito' && 'text-ouro-27')}>{rotuloPosicao(p.pos)}</span>
                      </div>
                      {headroom > 0 ? <span className="font-impact text-[20px] leading-none">+{headroom}</span> : null}
                    </div>
                    <div className={cn('relative aspect-[4/5] w-full overflow-hidden', d === 'respeito' ? 'bg-concreto' : 'bg-asfalto-27/10')}>
                      <img
                        src={playerPortraitSrc({ id: p.id, name: p.name, portraitUrl: p.portraitUrl }, 200, 250)}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 object-cover object-top"
                        style={{ width: '100%', height: '100%', maxWidth: 'none' }}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <span className="block min-w-0 truncate font-voz text-[21px] leading-none">{p.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {crias.length === 0 && (
            <p className="text-[16px] text-suave">{L('Ninguém com esse filtro.', 'Nobody matches.')}</p>
          )}
        </>
      )}

      <div className="flex flex-col">
        {upCost ? (
          <LinhaPorta onClick={() => setConfirmUpgrade(true)} titulo={L('Evoluir academia', 'Upgrade academy')} valor={upLabel} />
        ) : null}
        {allCrias.length > 0 && temVaga ? <LinhaPorta to="/clube/elenco?criar=1" titulo={L('Criar jogador', 'Create player')} /> : null}
        <Dobra titulo={L('Nível', 'Level')} valor={`${youthLvl}/5`}>
          <p className="text-[16px] text-papel">{L(`Seus jovens treinam com bônus de +${boosterPct}%.`, `Your youngsters train with a +${boosterPct}% bonus.`)}</p>
        </Dobra>
      </div>

      {/* ── MODAL: detalhe da cria (sem compra — só desenvolvimento) ── */}
      {selected && (() => {
        const selOvr = overallFromAttributes(selected.attrs, selected.pos);
        return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/85 p-4" onClick={() => setSelectedId(null)}>
          <motion.div initial={{ opacity: 0, scale: 0.96, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            className="relative my-auto w-full max-w-3xl overflow-hidden border-2 border-linha bg-asfalto-27" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSelectedId(null)} aria-label={L('Fechar', 'Close')} className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center border-2 border-linha bg-asfalto-27 text-mudo hover:border-papel hover:text-papel"><X className="h-5 w-5" /></button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="border-b-2 border-linha p-6 md:border-b-0 md:border-r-2">
                <div className="flex min-w-0 items-center gap-3 pr-12">
                  <OvrSelo ovr={selOvr} className="h-14 w-14 text-[30px]" />
                  <h3 className="min-w-0 font-voz text-[34px] leading-none text-papel [overflow-wrap:anywhere]">{selected.name}</h3>
                </div>
                <div className="mt-6 space-y-2.5">
                  <AttrRow label={L('Passe', 'Passing')} value={selected.attrs.passe} />
                  <AttrRow label={L('Drible', 'Dribbling')} value={selected.attrs.drible} />
                  <AttrRow label={L('Finalização', 'Finishing')} value={selected.attrs.finalizacao} />
                  <AttrRow label={L('Velocidade', 'Pace')} value={selected.attrs.velocidade} />
                  <AttrRow label={L('Marcação', 'Marking')} value={selected.attrs.marcacao} />
                  <AttrRow label={L('Físico', 'Physical')} value={selected.attrs.fisico} />
                  <AttrRow label={L('Tático', 'Tactical')} value={selected.attrs.tatico} />
                </div>
              </div>
              <div className="flex flex-col gap-5 p-6">
                <dl className="grid grid-cols-2 gap-px bg-linha">
                  <Info label={L('Posição', 'Position')} value={rotuloPosicao(selected.pos)} />
                  <Info label={L('Força', 'Rating')} value={String(selOvr)} />
                  <Info label={L('Teto', 'Cap')} value={String(getEvolvedOverallCap(selected))} />
                  <Info label={L('Evolução', 'Growth')} value={`×${(selected.evolutionRate ?? 1).toFixed(2)}`} />
                </dl>
                <BotaoRua to="/clube/treino" className="mr-1 mt-auto">{L('Treinar', 'Train')}</BotaoRua>
              </div>
            </div>
          </motion.div>
        </div>
        );
      })()}

      {/* ── MODAL: confirmar evolução da academia ── */}
      <ConfirmDialog
        open={!!(confirmUpgrade && upCost)}
        onClose={() => setConfirmUpgrade(false)}
        onConfirm={doUpgrade}
        eyebrow={L('Evoluir', 'Upgrade')}
        title={L('Academia', 'Academy')}
        confirmDisabled={!upCanAfford}
      >
        {confirmUpgrade && upCost && (
          <>
            <div className="mt-4 flex items-center gap-3">
              <span className="font-spray text-[40px] font-black leading-none text-transparent [-webkit-text-stroke:1.5px_var(--color-papel)] tabular-nums">{youthLvl}</span>
              <span aria-hidden className="font-impact text-[28px] text-rua">→</span>
              <span className="font-spray text-[40px] font-black leading-none text-papel tabular-nums">{youthLvl + 1}</span>
            </div>
            <div className="mt-4 space-y-1.5 text-[16px]">
              <div className="flex justify-between"><span className="text-mudo">{L('Custo', 'Cost')}</span><span className="font-bold text-papel">{upLabel}</span></div>
              <div className="flex justify-between"><span className="text-mudo">{L('Bônus de treino', 'Training bonus')}</span><span className="text-papel">+{boosterPct}% → <span className="text-alta">+{nextBoosterPct}%</span></span></div>
            </div>
            {!upCanAfford && <p className="mt-3 text-[16px] text-baixa">{L('Falta saldo.', 'Not enough balance.')}</p>}
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

function AttrRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-[15px] text-suave">{label}</span>
      <BarraSegmentos valor={Math.max(0, Math.min(100, value))} max={100} className="h-2.5 flex-1 gap-[3px]" />
      <span className="w-8 text-right font-impact text-[17px] leading-none text-papel tabular-nums">{value}</span>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-concreto p-3">
      <dt className="text-[14px] text-suave">{label}</dt>
      <dd className="mt-1 font-impact text-[22px] leading-none text-papel">{value}</dd>
    </div>
  );
}
