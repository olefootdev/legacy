import { useMemo, useState } from 'react';
import { ChevronDown, Crosshair, Lightbulb, Shield } from 'lucide-react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { getStaffUpgradeCost, maxStaffSlotsByLevel, STAFF_LABELS, STAFF_ROLE_IDS } from '@/systems/staff';
import type { StaffRoleId } from '@/game/types';
import { cn } from '@/lib/utils';
import { overallFromAttributes } from '@/entities/player';
import { useTrackScreen } from '@/progression/trackEvent';
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { OvrSelo, VazioRua } from '@/components/clube/escada';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { rotuloPosicao } from '@/transfer/marketFilters';
import { L, LOCALE } from '@/i18n/L';

const COLLECTIVE_GROUPS = ['defensivo', 'criativo', 'ataque'] as const;
/** Rótulo de TELA do grupo — o valor continua o mesmo. */
const ROTULO_GRUPO: Record<(typeof COLLECTIVE_GROUPS)[number], string> = {
  defensivo: L('Defesa', 'Defence'),
  criativo: L('Meio', 'Midfield'),
  ataque: L('Ataque', 'Attack'),
};

function collectiveGroupIcon(g: (typeof COLLECTIVE_GROUPS)[number]) {
  if (g === 'defensivo') return Shield;
  if (g === 'criativo') return Lightbulb;
  return Crosshair;
}

/** Descrição HONESTA do que cada role faz HOJE (treino / scouting / fadiga). Efeito em partida ao vivo é wiring futuro. */
const ROLE_ONELINER: Record<StaffRoleId, string> = {
  preparador_fisico: L('Menos cansaço', 'Less fatigue'),
  mental: L('Melhora o treino mental', 'Boosts mental training'),
  nutricao: L('Menos lesão', 'Fewer injuries'),
  tatico: L('Melhora o treino tático', 'Boosts tactical training'),
  treinador: L('Melhora todo treino', 'Boosts all training'),
  olheiro: L('Desconto na busca de jogador', 'Scouting discount'),
  preparador_goleiros: L('Melhora o treino do goleiro', 'Boosts goalkeeper training'),
};

function formatCost(cost: { currency: 'exp' | 'bro'; amount: number }): string {
  return cost.currency === 'bro'
    ? `${(cost.amount / 100).toFixed(2)} BRO`
    : `${cost.amount.toLocaleString(LOCALE)} EXP`;
}

export function TeamStaff() {
  useTrackScreen('screen_team');
  const dispatch = useGameDispatch();
  const manager = useGameStore((s) => s.manager);
  const players = useGameStore((s) => s.players);
  const finance = useGameStore((s) => s.finance);
  const coach = manager?.coach;

  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, StaffRoleId[]>>({});
  const [appliedFlash, setAppliedFlash] = useState<string | null>(null);
  const [group, setGroup] = useState<(typeof COLLECTIVE_GROUPS)[number]>('defensivo');
  /** Item pedido pelo fundador: confirmação antes de gastar/evoluir. */
  const [confirmRole, setConfirmRole] = useState<StaffRoleId | null>(null);

  const treinadorLvl = manager?.staff.roles.treinador ?? 1;
  const perRoleCap = maxStaffSlotsByLevel(treinadorLvl);

  const academyRoster = useMemo(
    () => Object.values(players).filter((p) => p.managerCreated === true).sort((a, b) => a.num - b.num),
    [players],
  );

  const roleUsage = useMemo(() => {
    const out: Record<StaffRoleId, number> = {
      preparador_fisico: 0, mental: 0, nutricao: 0, tatico: 0, treinador: 0, olheiro: 0, preparador_goleiros: 0,
    };
    for (const roles of Object.values(manager?.staff.assignedByPlayer ?? {})) {
      for (const r of roles ?? []) out[r] = (out[r] ?? 0) + 1;
    }
    return out;
  }, [manager?.staff.assignedByPlayer]);

  if (!coach || !manager) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-3 pb-8 sm:px-4">
        <TopoPagina titulo="Staff" arte="staff" voltar="/clube" />
        <VazioRua frase={L('Ninguém por aqui.', 'Nobody here.')} acao={{ label: L('Voltar', 'Back'), to: '/clube' }} />
      </div>
    );
  }

  const draftFor = (pid: string): StaffRoleId[] => {
    if (draft[pid] !== undefined) return draft[pid];
    return manager.staff.assignedByPlayer[pid] ?? [];
  };

  const togglePending = (pid: string, roleId: StaffRoleId) => {
    setAppliedFlash(null);
    const current = draftFor(pid);
    const next = current.includes(roleId) ? current.filter((x) => x !== roleId) : [...current, roleId];
    setDraft((d) => ({ ...d, [pid]: next }));
  };

  const resetDraft = (pid: string) => {
    setDraft((d) => {
      const { [pid]: _unused, ...rest } = d;
      void _unused;
      return rest;
    });
  };

  const applyDraft = (pid: string) => {
    dispatch({ type: 'ASSIGN_STAFF_TO_PLAYER', playerId: pid, roleIds: draftFor(pid) });
    setAppliedFlash(pid);
    resetDraft(pid);
    setTimeout(() => setAppliedFlash((v) => (v === pid ? null : v)), 4500);
  };

  const toggleCollectiveRole = (roleId: StaffRoleId) => {
    const current = manager.staff.assignedCollective[group] ?? [];
    const next = current.includes(roleId) ? current.filter((x) => x !== roleId) : [...current, roleId].slice(0, perRoleCap);
    dispatch({ type: 'ASSIGN_STAFF_TO_COLLECTIVE', group, roleIds: next });
  };

  // ── Dados do modal de confirmação ──
  const confirmCost = confirmRole ? getStaffUpgradeCost(manager.staff.roles[confirmRole] ?? 1) : null;
  const confirmCanAfford = confirmCost
    ? confirmCost.currency === 'exp'
      ? finance.ole >= confirmCost.amount
      : finance.broCents >= confirmCost.amount
    : false;

  const doUpgrade = () => {
    if (!confirmRole || !confirmCost || !confirmCanAfford) return;
    dispatch({ type: 'UPGRADE_STAFF_ROLE', roleId: confirmRole });
    setConfirmRole(null);
  };

  return (
    <div className="w-full max-w-[100vw] min-w-0 mx-auto overflow-x-hidden pb-8">
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 sm:px-4">
        <TopoPagina titulo="Staff" arte="staff" foco="50% 30%" voltar="/clube">
          <BotaoRua to="/coach/chat" className="mr-1 mt-1 self-start">{L('Conversar', 'Chat')}</BotaoRua>
        </TopoPagina>

        {/* Profissionais: toca pra evoluir; preço e efeito na confirmação. */}
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label={L('Profissionais', 'Professionals')}>
          {STAFF_ROLE_IDS.map((id) => {
            const level = manager.staff.roles[id] ?? 1;
            const cost = getStaffUpgradeCost(level);
            return (
              <li key={id} className="min-w-0">
                <button
                  type="button"
                  disabled={!cost}
                  onClick={() => cost && setConfirmRole(id)}
                  aria-label={L(`${STAFF_LABELS[id]}, nível ${level}. Evoluir`, `${STAFF_LABELS[id]}, level ${level}. Upgrade`)}
                  className="group flex min-h-[66px] w-full min-w-0 items-center justify-between gap-3 bg-concreto px-3 text-left hover:bg-linha focus-visible:outline-2 focus-visible:outline-rua"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="font-impact text-[20px] uppercase leading-none text-papel">{STAFF_LABELS[id]}</span>
                    <BarraSegmentos valor={level} max={5} segmentos={5} className="h-2 max-w-[180px]" />
                  </span>
                  <span className={cn('shrink-0 border-2 px-3 py-2.5 font-impact text-[17px] uppercase leading-none', cost ? 'border-papel text-papel group-hover:bg-papel group-hover:text-asfalto-27' : 'border-ouro-27 text-ouro-27')}>
                    {cost ? L('Evoluir', 'Upgrade') : L('Máximo', 'Max')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col">
          <Dobra titulo={L('Treino por setor', 'Training by unit')}>
            <div className="grid grid-cols-3 gap-2">
              {COLLECTIVE_GROUPS.map((g) => {
                const GIcon = collectiveGroupIcon(g);
                return (
                  <button key={g} type="button" onClick={() => setGroup(g)} aria-pressed={group === g}
                    className={cn('inline-flex min-h-[48px] items-center justify-center gap-1.5 border-2 px-1 font-impact text-[17px] uppercase leading-none', group === g ? 'border-papel bg-papel text-asfalto-27' : 'border-linha text-papel hover:border-fio')}>
                    <GIcon className="h-4 w-4 shrink-0" aria-hidden /> {ROTULO_GRUPO[g]}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {STAFF_ROLE_IDS.map((id) => {
                const selected = (manager.staff.assignedCollective[group] ?? []).includes(id);
                return (
                  <button key={id} type="button" onClick={() => toggleCollectiveRole(id)} aria-pressed={selected}
                    className={cn('min-h-[52px] border-2 px-2 text-left font-impact text-[16px] uppercase leading-tight', selected ? 'border-rua text-rua' : 'border-linha text-papel hover:border-fio')}>
                    {STAFF_LABELS[id]}
                  </button>
                );
              })}
            </div>
          </Dobra>

          <Dobra titulo={L('Treino por jogador', 'Training by player')} valor={academyRoster.length || undefined}>
            {academyRoster.length === 0 ? (
              <>
                <p className="text-[16px] text-papel">{L('Só para jogadores criados por você.', 'Only for players you created.')}</p>
                <BotaoRua variante="contorno" to="/clube/elenco?criar=1">{L('Criar jogador', 'Create player')}</BotaoRua>
              </>
            ) : (
              <div className="flex flex-col gap-px bg-linha">
                {academyRoster.map((p) => {
                  const savedAssigned = manager.staff.assignedByPlayer[p.id] ?? [];
                  const pending = draftFor(p.id);
                  const isOpen = expandedPlayerId === p.id;
                  const dirty = JSON.stringify([...pending].sort()) !== JSON.stringify([...savedAssigned].sort());
                  const isGoalkeeper = p.pos === 'GK' || p.pos === 'GOL';
                  const ovr = Math.round(overallFromAttributes(p.attrs, p.pos));
                  return (
                    <div key={p.id} className="bg-asfalto-27">
                      <button type="button" onClick={() => { setExpandedPlayerId(isOpen ? null : p.id); setAppliedFlash(null); }}
                        aria-expanded={isOpen}
                        className="flex min-h-[64px] w-full items-center justify-between gap-3 px-2 hover:bg-concreto">
                        <span className="flex min-w-0 items-center gap-3">
                          <OvrSelo ovr={ovr} className="h-11 w-11 text-[22px]" />
                          <span className="min-w-0 truncate font-voz text-[22px] leading-none text-papel">{p.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="font-impact text-[18px] text-ouro-27 tabular-nums">{savedAssigned.length}</span>
                          <ChevronDown className={cn('h-6 w-6 text-rua transition-transform', isOpen && 'rotate-180')} aria-hidden />
                        </span>
                      </button>
                      {isOpen && (
                        <div className="flex flex-col gap-3 bg-concreto p-3">
                          <div className="grid grid-cols-2 gap-2">
                            {STAFF_ROLE_IDS.map((id) => {
                              const selected = pending.includes(id);
                              const gkLocked = id === 'preparador_goleiros' && !isGoalkeeper;
                              const otherUsers = roleUsage[id] - (savedAssigned.includes(id) ? 1 : 0);
                              const roleFull = !selected && otherUsers >= perRoleCap;
                              const disabled = gkLocked || roleFull;
                              return (
                                <button key={id} type="button" disabled={disabled} onClick={() => togglePending(p.id, id)}
                                  aria-pressed={selected}
                                  className={cn('min-h-[52px] min-w-0 border-2 px-2 py-1.5 text-left',
                                    selected ? 'border-rua text-rua' : 'border-linha text-papel hover:border-fio',
                                    disabled && 'border-dashed opacity-45')}>
                                  <span className="block font-impact text-[16px] uppercase leading-tight">{STAFF_LABELS[id]}</span>
                                  {disabled ? <span className="block text-[14px] leading-tight">{gkLocked ? L('Só goleiro', 'Keepers only') : L('Ocupado', 'Busy')}</span> : null}
                                </button>
                              );
                            })}
                          </div>
                          {dirty ? (
                            <div className="flex gap-2">
                              <button type="button" onClick={() => applyDraft(p.id)} className="min-h-[50px] flex-1 border-2 border-papel bg-papel font-impact text-[18px] uppercase leading-none text-asfalto-27">{L('Aplicar', 'Apply')}</button>
                              <button type="button" onClick={() => resetDraft(p.id)} className="min-h-[50px] border-2 border-linha px-4 font-impact text-[18px] uppercase leading-none text-papel hover:border-papel">{L('Cancelar', 'Cancel')}</button>
                            </div>
                          ) : null}
                          {appliedFlash === p.id && savedAssigned.length > 0 ? <p role="status" className="font-impact text-[17px] uppercase text-alta">{L('Aplicado', 'Applied')}</p> : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Dobra>

          <Dobra titulo={coach.name} valor={coach.reputation}>
            <dl className="flex flex-col gap-3">
              {([
                [L('Tático', 'Tactical'), coach.tactical],
                [L('Motivação', 'Motivation'), coach.motivation],
                [L('Disciplina', 'Discipline'), coach.discipline],
                [L('Ataque', 'Attack'), coach.attacking],
                [L('Defesa', 'Defence'), coach.defending],
              ] as const).map(([label, v]) => (
                <div key={label} className="grid grid-cols-[92px_minmax(0,1fr)_32px] items-center gap-3">
                  <dt className="text-[16px] text-papel">{label}</dt>
                  <dd className="contents">
                    <BarraSegmentos valor={Number(v)} max={20} className="h-2.5" />
                    <span className="text-right font-impact text-[20px] leading-none text-papel tabular-nums">{v}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Dobra>
        </div>
      </div>

      {/* ── MODAL DE CONFIRMAÇÃO (evoluir profissional) ── */}
      <ConfirmDialog
        open={!!(confirmRole && confirmCost)}
        onClose={() => setConfirmRole(null)}
        onConfirm={doUpgrade}
        eyebrow={L('Evoluir', 'Upgrade')}
        title={confirmRole ? STAFF_LABELS[confirmRole] : ''}
        confirmDisabled={!confirmCanAfford}
      >
        {confirmRole && confirmCost && (
          <>
            <p className="mt-2 text-[16px] text-papel">{ROLE_ONELINER[confirmRole]}</p>
            <div className="mt-4 flex items-center gap-3">
              <span className="font-spray text-[40px] font-black leading-none text-transparent [-webkit-text-stroke:1.5px_var(--color-papel)] tabular-nums">{manager.staff.roles[confirmRole] ?? 1}</span>
              <span aria-hidden className="font-impact text-[28px] text-rua">→</span>
              <span className="font-spray text-[40px] font-black leading-none text-papel tabular-nums">{(manager.staff.roles[confirmRole] ?? 1) + 1}</span>
            </div>
            <div className="mt-4 space-y-1.5 text-[16px]">
              <div className="flex justify-between"><span className="text-suave">{L('Custo', 'Cost')}</span><span className="font-bold text-papel">{formatCost(confirmCost)}</span></div>
              <div className="flex justify-between"><span className="text-suave">{L('Seu saldo', 'Your balance')}</span><span className={confirmCanAfford ? 'text-papel' : 'text-baixa'}>{confirmCost.currency === 'exp' ? `${Math.round(finance.ole).toLocaleString(LOCALE)} EXP` : `${(finance.broCents / 100).toFixed(2)} BRO`}</span></div>
            </div>
            {!confirmCanAfford && <p className="mt-3 text-[16px] text-baixa">{L('Falta saldo.', 'Not enough balance.')}</p>}
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
