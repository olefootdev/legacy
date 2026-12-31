import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  Activity,
  Dumbbell,
  GraduationCap,
  Store,
  Lock,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { getNextUpgradeCost } from '@/clubStructures/upgrade';
import { DEFAULT_BRO_PRICES_CENTS } from '@/clubStructures/broDefaults';
import { MAX_LEVEL, type ClubStructureId } from '@/clubStructures/types';
import { formatBroFromCents, formatExp } from '@/systems/economy';
import {
  CITY_QUICK_STORE_COST_EXP,
} from '@/game/cityQuickConstants';
import { maxSlotsByTrainingCenter } from '@/systems/trainingPlans';
import {
  megastoreAwayConfidenceBonusPoints,
  megastoreHomeConfidenceBonusPoints,
  medicalDeptRecoverySpeedBonusPercent,
  medicalDeptTreatmentSlots,
  stadiumCapacityByLevel,
  stadiumExpPerSpectatorByLevel,
  trainingCenterAttributeGainMultiplier,
  trainingCenterMaxConcurrentCollectivePlans,
  youthAcademyProspectTrainingMultiplier,
} from '@/clubStructures/benefits';
import { useTrackScreen, trackMissionEvent } from '@/progression/trackEvent';
import { BarraSegmentos, BotaoRua, Dobra, LinhaPorta, TopoPagina } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';

type CityStructDef = {
  uiId: string;
  structureId: ClubStructureId;
  name: string;
  icon: typeof Building2;
  /** Uma linha: o que ela dá. */
  desc: string;
  statsForLevel: (level: number) => { label: string; value: string }[];
};

const CITY_STRUCTURE_DEFS: CityStructDef[] = [
  {
    uiId: 'stadium',
    structureId: 'stadium',
    name: L('Estádio', 'Stadium'),
    icon: Building2,
    desc: L('Mais torcida e renda', 'More fans and income'),
    statsForLevel: (lvl) => [
      {
        label: L('Capacidade', 'Capacity'),
        value: L(`${stadiumCapacityByLevel(lvl).toLocaleString(LOCALE)} lugares`, `${stadiumCapacityByLevel(lvl).toLocaleString(LOCALE)} seats`),
      },
      {
        label: L('EXP por torcedor', 'EXP per fan'),
        value: `${stadiumExpPerSpectatorByLevel(lvl)}`,
      },
    ],
  },
  {
    uiId: 'ct',
    structureId: 'training_center',
    name: L('Treino', 'Training'),
    icon: Dumbbell,
    desc: L('Treino rende mais', 'Better training'),
    statsForLevel: (lvl) => [
      { label: L('Vagas por treino', 'Slots per training'), value: String(maxSlotsByTrainingCenter(lvl)) },
      {
        label: L('Treinos do time', 'Team sessions'),
        value: String(trainingCenterMaxConcurrentCollectivePlans(lvl)),
      },
      {
        label: L('Bônus de treino', 'Training bonus'),
        value: `${Math.round((trainingCenterAttributeGainMultiplier(lvl) - 1) * 100)}%`,
      },
    ],
  },
  {
    uiId: 'dm',
    structureId: 'medical_dept',
    name: L('Médico', 'Medical'),
    icon: Activity,
    desc: L('Volta mais rápido', 'Faster recovery'),
    statsForLevel: (lvl) => [
      { label: L('Vagas de tratamento', 'Treatment slots'), value: String(medicalDeptTreatmentSlots(lvl)) },
      {
        label: L('Recuperação', 'Recovery'),
        value: `+${medicalDeptRecoverySpeedBonusPercent(lvl)}%`,
      },
    ],
  },
  {
    uiId: 'base',
    structureId: 'youth_academy',
    name: L('Base', 'Academy'),
    icon: GraduationCap,
    desc: L('Jovens crescem mais', 'Youngsters grow more'),
    statsForLevel: (lvl) => [
      {
        label: L('Bônus dos jovens', 'Youth bonus'),
        value: `${Math.round((youthAcademyProspectTrainingMultiplier(lvl) - 1) * 100)}%`,
      },
    ],
  },
  {
    uiId: 'store',
    structureId: 'megastore',
    name: L('Loja', 'Store'),
    icon: Store,
    desc: L('Torcida mais forte', 'Stronger support'),
    statsForLevel: (lvl) => [
      {
        label: L('Apoio em casa', 'Home support'),
        value: `+${megastoreHomeConfidenceBonusPoints(lvl)} pts`,
      },
      {
        label: L('Apoio fora', 'Away support'),
        value: lvl >= 4 ? `+${megastoreAwayConfidenceBonusPoints(lvl)} pts` : '—',
      },
    ],
  },
];

function levelOf(structures: Record<string, number>, id: ClubStructureId): number {
  const n = structures[id];
  return typeof n === 'number' && n >= 1 ? Math.min(MAX_LEVEL, n) : 1;
}

function upgradeLine(
  structureId: ClubStructureId,
  level: number,
  ole: number,
  broCents: number,
): { title: string; canAfford: boolean; hasUpgrade: boolean } {
  const c = getNextUpgradeCost(structureId, level, DEFAULT_BRO_PRICES_CENTS);
  if (!c) {
    return {
      title: L('Nível máximo', 'Max level'),
      canAfford: false,
      hasUpgrade: false,
    };
  }
  if (c.currency === 'exp') {
    return {
      title: `${formatExp(c.amount)} EXP`,
      canAfford: ole >= c.amount,
      hasUpgrade: true,
    };
  }
  return {
    title: formatBroFromCents(c.amount),
    canAfford: broCents >= c.amount,
    hasUpgrade: true,
  };
}

export function City() {
  useTrackScreen('screen_city');
  const dispatch = useGameDispatch();
  const structuresState = useGameStore((s) => s.structures);
  const finance = useGameStore((s) => s.finance);
  const crowd = useGameStore((s) => s.crowd);

  const [quickPendingId, setQuickPendingId] = useState<ClubStructureId | null>(null);
  const [upgradeModalState, setUpgradeModalState] = useState<{
    structureId: ClubStructureId;
    phase: 'confirm' | 'success' | 'insufficient';
  } | null>(null);

  const stadiumLevel = levelOf(structuresState, 'stadium');
  const stadiumUpgrade = useMemo(
    () => upgradeLine('stadium', stadiumLevel, finance.ole, finance.broCents),
    [stadiumLevel, finance.ole, finance.broCents],
  );

  const canQuickStore = finance.ole >= CITY_QUICK_STORE_COST_EXP;

  const runQuickAction = (id: ClubStructureId) => {
    if (id === 'stadium') {
      const lvl = levelOf(structuresState, 'stadium');
      const up = upgradeLine('stadium', lvl, finance.ole, finance.broCents);
      if (!up.hasUpgrade || !up.canAfford) return;
      dispatch({ type: 'UPGRADE_STRUCTURE', structureId: 'stadium' });
      trackMissionEvent('structure_upgraded');
      return;
    }
    if (id === 'megastore') {
      if (!canQuickStore) return;
      dispatch({ type: 'CITY_QUICK_STORE_CAMPAIGN' });
    }
  };

  const quickConfirmCopy = useMemo(() => {
    if (!quickPendingId) return null;
    const title = quickPendingId === 'megastore' ? L('Campanha da loja', 'Store campaign') : L('Expandir o estádio', 'Expand the stadium');
    const lines: string[] = [];
    let costExpLine: string | null = null;
    let confirmBlocked = false;

    if (quickPendingId === 'stadium') {
      if (!stadiumUpgrade.hasUpgrade || !stadiumUpgrade.canAfford) {
        lines.push(L('Falta saldo.', 'Not enough balance.'));
        confirmBlocked = true;
      } else {
        costExpLine = stadiumUpgrade.title;
        const proximo = Math.min(MAX_LEVEL, stadiumLevel + 1);
        lines.push(L(`${stadiumCapacityByLevel(proximo).toLocaleString(LOCALE)} lugares`, `${stadiumCapacityByLevel(proximo).toLocaleString(LOCALE)} seats`));
      }
    } else if (quickPendingId === 'megastore') {
      costExpLine = `${formatExp(CITY_QUICK_STORE_COST_EXP)} EXP`;
      lines.push(L(`Mais apoio da torcida (hoje ${crowd.supportPercent.toFixed(0)}%).`, `More fan support (now ${crowd.supportPercent.toFixed(0)}%).`));
      if (!canQuickStore) confirmBlocked = true;
    }

    return { title, lines, costExpLine, confirmBlocked };
  }, [
    quickPendingId,
    stadiumUpgrade,
    stadiumLevel,
    canQuickStore,
    crowd.supportPercent,
  ]);

  const stadiumCanUp = stadiumUpgrade.hasUpgrade && stadiumUpgrade.canAfford;
  const outras = CITY_STRUCTURE_DEFS.slice(1).map((def) => {
    const level = levelOf(structuresState, def.structureId);
    return { def, level, upgrade: upgradeLine(def.structureId, level, finance.ole, finance.broCents) };
  });
  /** Dá pra pagar agora (ou já está no topo) fica à vista; o resto, trancado na dobra. */
  const aoAlcance = outras.filter((o) => o.upgrade.canAfford || !o.upgrade.hasUpgrade);
  const trancadas = outras.filter((o) => o.upgrade.hasUpgrade && !o.upgrade.canAfford);
  const linha = (o: (typeof outras)[number]) => (
    <li key={o.def.uiId}>
      <button
        type="button"
        disabled={!o.upgrade.hasUpgrade}
        onClick={() => setUpgradeModalState({ structureId: o.def.structureId, phase: o.upgrade.canAfford ? 'confirm' : 'insufficient' })}
        aria-label={L(`${o.def.name}, nível ${o.level} de ${MAX_LEVEL}. ${o.upgrade.title}`, `${o.def.name}, level ${o.level} of ${MAX_LEVEL}. ${o.upgrade.title}`)}
        className="group flex min-h-[84px] w-full min-w-0 items-center gap-3 bg-concreto px-3 py-3 text-left hover:bg-linha focus-visible:outline-2 focus-visible:outline-rua"
      >
        <o.def.icon className={cn('h-9 w-9 shrink-0', o.upgrade.hasUpgrade && !o.upgrade.canAfford ? 'text-mudo' : 'text-rua')} strokeWidth={2} aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="font-impact text-[22px] uppercase leading-none text-papel">{o.def.name}</span>
          <span className="text-[14px] leading-none text-suave">{o.def.desc}</span>
          <BarraSegmentos valor={o.level} max={MAX_LEVEL} segmentos={MAX_LEVEL} className="mt-0.5 h-2 max-w-[160px]" />
        </span>
        <span
          className={cn(
            'inline-flex shrink-0 flex-col items-center gap-1 border-2 px-2.5 py-2 font-impact text-[17px] uppercase leading-none',
            !o.upgrade.hasUpgrade ? 'border-ouro-27 text-ouro-27' : o.upgrade.canAfford ? 'border-papel text-papel group-hover:bg-papel group-hover:text-asfalto-27' : 'border-fio text-suave',
          )}
        >
          {!o.upgrade.hasUpgrade ? L('Máximo', 'Max') : o.upgrade.canAfford ? L('Evoluir', 'Upgrade') : <Lock className="h-5 w-5" aria-hidden />}
          {o.upgrade.hasUpgrade ? <span className="text-[14px] tabular-nums">{o.upgrade.title}</span> : null}
        </span>
      </button>
    </li>
  );

  return (
    <div className="w-full max-w-[100vw] min-w-0 mx-auto overflow-x-hidden px-3 pb-8 sm:px-4">
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5">
        <TopoPagina
          titulo={L('Estruturas', 'Facilities')}
          arte="estadio"
          foco="62% 40%"
          voltar="/clube"
        >
          <p className="font-impact text-[24px] uppercase leading-none text-papel">
            {L('Estádio', 'Stadium')} {stadiumCapacityByLevel(stadiumLevel).toLocaleString(LOCALE)} <span className="text-[18px]">{L('lugares', 'seats')}</span>
          </p>
          <BarraSegmentos valor={stadiumLevel} max={MAX_LEVEL} segmentos={MAX_LEVEL} className="h-2.5 max-w-[260px]" />
          <button
            type="button"
            disabled={!stadiumCanUp}
            onClick={() => setQuickPendingId('stadium')}
            className={cn(
              'mr-1 mt-1 inline-flex min-h-[56px] items-center justify-center gap-2 px-5 font-impact text-[21px] uppercase leading-none',
              stadiumCanUp
                ? 'bg-rua text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)] active:translate-y-0.5'
                : stadiumUpgrade.hasUpgrade
                  ? 'cursor-not-allowed border-2 border-fio bg-asfalto-27 text-suave'
                  : 'cursor-not-allowed bg-ouro-27 text-asfalto-27',
            )}
          >
            {stadiumUpgrade.hasUpgrade && !stadiumCanUp ? <Lock className="h-5 w-5 shrink-0" aria-hidden /> : null}
            {stadiumUpgrade.hasUpgrade ? `${L('Expandir', 'Expand')} · ${stadiumUpgrade.title}` : L('Nível máximo', 'Max level')}
          </button>
        </TopoPagina>

        {aoAlcance.length ? <ul className="flex min-w-0 flex-col gap-2">{aoAlcance.map(linha)}</ul> : null}

        <div className="flex min-w-0 flex-col">
          {trancadas.length ? (
            <Dobra titulo={L('Trancadas', 'Locked')} valor={trancadas.length}>
              <ul className="flex min-w-0 flex-col gap-2">{trancadas.map(linha)}</ul>
            </Dobra>
          ) : null}
          <LinhaPorta to="/clube/academia" titulo={L('Ver jovens', 'See youngsters')} />
          <LinhaPorta onClick={() => setQuickPendingId('megastore')} titulo={L('Campanha da loja', 'Store campaign')} valor={`${formatExp(CITY_QUICK_STORE_COST_EXP)} EXP`} />
          <Dobra titulo={L('Efeitos de hoje', 'Current effects')}>
            <dl className="flex flex-col">
              {CITY_STRUCTURE_DEFS.flatMap((d) => d.statsForLevel(levelOf(structuresState, d.structureId)).filter((x) => x.value !== '—').map((x) => (
                <div key={`${d.uiId}-${x.label}`} className="flex min-h-[40px] items-center justify-between gap-3 border-b border-linha">
                  <dt className="min-w-0 text-[15px] text-suave">{x.label}</dt>
                  <dd className="shrink-0 font-impact text-[19px] leading-none text-papel tabular-nums">{x.value}</dd>
                </div>
              )))}
            </dl>
          </Dobra>
        </div>
      </div>

      {/* Modal de Upgrade (Evoluir) com 3 fases */}
      <AnimatePresence>
        {upgradeModalState && (() => {
          const def = CITY_STRUCTURE_DEFS.find((d) => d.structureId === upgradeModalState.structureId);
          const level = levelOf(structuresState, upgradeModalState.structureId);
          const upgrade = upgradeLine(upgradeModalState.structureId, level, finance.ole, finance.broCents);
          const cost = getNextUpgradeCost(upgradeModalState.structureId, level, DEFAULT_BRO_PRICES_CENTS);

          const handleConfirm = () => {
            // Evolução é instantânea no reducer — sem spinner fake.
            dispatch({ type: 'UPGRADE_STRUCTURE', structureId: upgradeModalState.structureId });
            trackMissionEvent('structure_upgraded');
            setUpgradeModalState({ ...upgradeModalState, phase: 'success' });
          };

          const handleClose = () => {
            setUpgradeModalState(null);
          };

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
              onClick={upgradeModalState.phase === 'success' ? handleClose : undefined}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden border-2 border-linha bg-asfalto-27"
              >
                {/* Fase 1: Confirmação */}
                {upgradeModalState.phase === 'confirm' && (
                  <>
                    <div className="border-b-2 border-linha p-5">
                      <div className="flex items-center gap-3">
                        {def && <def.icon className="h-7 w-7 shrink-0 text-rua" strokeWidth={2} />}
                        <h3 className="font-impact text-[28px] uppercase leading-none text-papel">
                          {def?.name} {level + 1}
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-5 p-5">
                      {/* Custo */}
                      <p className="font-impact text-[40px] leading-none text-ouro-27 tabular-nums">{upgrade.title}</p>

                      {/* Benefícios */}
                      <div className="space-y-2">
                        <ul className="flex flex-col">
                          {def?.statsForLevel(level + 1).slice(0, 3).map((stat, i) => (
                            <li key={i} className="flex items-center justify-between gap-2 border-b border-linha py-2 text-[15px] last:border-b-0">
                              <span className="text-suave">{stat.label}</span>
                              <span className="font-impact text-[19px] text-papel">{stat.value}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex gap-3 border-t-2 border-linha p-5">
                      <button
                        type="button"
                        onClick={handleClose}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center border-2 border-linha px-4 font-impact text-[17px] uppercase leading-none text-mudo transition-colors hover:border-papel hover:text-papel"
                      >
                        {L('Cancelar', 'Cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={!upgrade.canAfford}
                        className={cn(
                          'inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 px-4 font-impact text-[18px] uppercase leading-none transition-[transform,box-shadow]',
                          upgrade.canAfford
                            ? 'bg-rua text-asfalto-27 shadow-[4px_4px_0_var(--color-papel)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--color-papel)]'
                            : 'cursor-not-allowed border-2 border-dashed border-fio text-mudo',
                        )}
                      >
                        {L('Confirmar', 'Confirm')} {upgrade.canAfford && <span aria-hidden>→</span>}
                      </button>
                    </div>
                  </>
                )}

                {/* Fase 2: Sucesso */}
                {upgradeModalState.phase === 'success' && (
                  <>
                    <div className="flex flex-col items-center gap-3 p-10 text-center">
                      <motion.span
                        initial={{ scale: 0, rotate: -8 }}
                        animate={{ scale: 1, rotate: -3 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                        className="inline-flex flex-col items-center bg-rua px-5 py-3 text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)]"
                      >
                        <span className="font-impact text-[16px] uppercase">{L('Nível', 'Level')}</span>
                        <span className="font-spray text-[56px] font-black leading-none">{level + 1}</span>
                      </motion.span>

                      <motion.h3
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="mt-3 font-voz text-[36px] leading-none text-papel"
                      >
                        {L('Subiu na moral.', 'Levelled up.')}
                      </motion.h3>

                    </div>

                    <div className="border-t-2 border-linha p-5">
                      <button
                        type="button"
                        onClick={handleClose}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 border-2 border-papel px-4 font-impact text-[18px] uppercase leading-none text-papel transition-colors hover:bg-papel hover:text-asfalto-27"
                      >
                        {L('Continuar', 'Continue')} <span aria-hidden>→</span>
                      </button>
                    </div>
                  </>
                )}

                {/* Fase 4: Saldo Insuficiente */}
                {upgradeModalState.phase === 'insufficient' && (
                  <>
                    <div className="flex flex-col items-center gap-3 p-10 text-center">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                        className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-baixa"
                      >
                        <X className="h-8 w-8 text-baixa" strokeWidth={3} />
                      </motion.div>

                      <motion.h3
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="font-impact text-[28px] uppercase leading-none text-papel"
                      >
                        {L('Falta saldo', 'Not enough balance')}
                      </motion.h3>

                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.4 }}
                        className="text-[16px] text-suave"
                      >
                        {def?.name}: {upgrade.title}
                      </motion.p>
                    </div>

                    <div className="border-t-2 border-linha p-5">
                      <button
                        type="button"
                        onClick={handleClose}
                        className="inline-flex min-h-[48px] w-full items-center justify-center border-2 border-linha px-4 font-impact text-[18px] uppercase leading-none text-papel transition-colors hover:border-papel"
                      >
                        {L('Fechar', 'Close')}
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Modal de confirmação (ações rápidas) */}
      <AnimatePresence>
        {quickPendingId && quickConfirmCopy && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-y-contain bg-black/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:p-4"
            onClick={() => setQuickPendingId(null)}
            role="presentation"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="my-auto flex w-full max-w-md shrink-0 flex-col overflow-hidden border-2 border-linha bg-asfalto-27 max-h-[min(88dvh,calc(100dvh-5rem))] sm:max-h-[min(92dvh,720px)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="city-quick-confirm-title"
            >
              <div className="flex shrink-0 items-center justify-between border-b-2 border-linha p-4">
                <h3
                  id="city-quick-confirm-title"
                  className="pr-2 font-impact text-[28px] uppercase leading-none text-papel"
                >
                  {quickConfirmCopy.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickPendingId(null)}
                  className="-my-2 flex h-12 w-12 shrink-0 items-center justify-center text-mudo transition-colors hover:text-papel"
                  aria-label={L('Fechar', 'Close')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-5">
                {quickConfirmCopy.costExpLine && (
                  <p className="font-impact text-[40px] uppercase leading-none text-ouro-27">
                    {quickConfirmCopy.costExpLine}
                  </p>
                )}
                <ul className="space-y-2 text-[17px] leading-relaxed text-suave">
                  {quickConfirmCopy.lines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="flex shrink-0 flex-col-reverse gap-3 border-t-2 border-linha p-4 pr-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setQuickPendingId(null)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center border-2 border-linha px-5 font-impact text-[17px] uppercase leading-none text-mudo transition-colors hover:border-papel hover:text-papel sm:w-auto"
                >
                  {L('Cancelar', 'Cancel')}
                </button>
                <button
                  type="button"
                  disabled={quickConfirmCopy.confirmBlocked}
                  onClick={() => {
                    if (quickConfirmCopy.confirmBlocked || !quickPendingId) return;
                    runQuickAction(quickPendingId);
                    setQuickPendingId(null);
                  }}
                  className={cn(
                    'inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 font-impact text-[18px] uppercase leading-none transition-[transform,box-shadow] sm:w-auto',
                    quickConfirmCopy.confirmBlocked
                      ? 'cursor-not-allowed border-2 border-dashed border-fio text-mudo'
                      : 'bg-rua text-asfalto-27 shadow-[4px_4px_0_var(--color-papel)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--color-papel)]',
                  )}
                >
                  {L('Confirmar', 'Confirm')} {!quickConfirmCopy.confirmBlocked && <span aria-hidden>→</span>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
