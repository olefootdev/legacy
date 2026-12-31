import { useMemo } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useFriendships } from '@/social/useFriendships';
import { FriendSearchBlock } from './manager/FriendSearchBlock';
import { PortaArte, SecaoRua, TopoPagina, UmaLinha } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';

/**
 * Manager → Amigos. Só amizade entre managers.
 *
 * Era `/manager/network`, que misturava amizade com o plano de marketing antigo
 * (ativação de R$ 125, carreira com bônus em dólar, comissão de 5% em três
 * níveis, marcos em EXP). O fundador cancelou aquele plano em 2026-09-30: a
 * rede que paga é a EXPANSÃO, no NETWORK da carteira. Aqui fica o que é
 * social — buscar, convidar, aceitar.
 */
function desde(iso: string): string {
  try { return new Date(iso).toLocaleDateString(LOCALE, { day: '2-digit', month: 'short' }); }
  catch { return iso.slice(0, 10); }
}

export function ManagerAmigos() {
  const f = useFriendships();
  const ligados = useMemo(() => new Set<string>([
    ...f.data.friends.map((x) => x.managerId),
    ...f.data.incoming.map((x) => x.managerId),
    ...f.data.outgoing.map((x) => x.managerId),
  ]), [f.data]);

  const linha = 'flex min-w-0 items-center justify-between gap-3 border-b border-linha py-3 last:border-b-0';

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina
        titulo={L('Amigos', 'Friends')}
        arte="amigo"
        foco="50% 40%"
        voltar="/manager"
        aside={f.data.friends.length ? <span className="bg-asfalto-27 px-3 py-2 font-impact text-[22px] leading-none text-papel">{f.data.friends.length}</span> : undefined}
      />

      <FriendSearchBlock onInvite={f.invite} linkedIds={ligados} error={f.error} />

      {f.data.incoming.length > 0 && (
        <section className="flex flex-col gap-3">
          <SecaoRua label={L('Pedidos', 'Requests')} aside={f.data.incoming.length} />
          {f.data.incoming.map((p) => (
            <div key={p.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-l-[5px] border-rua bg-concreto px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <UserPlus aria-hidden className="h-5 w-5 shrink-0 text-rua" strokeWidth={2.2} />
                <UmaLinha className="font-voz text-[22px] leading-none text-papel">{p.clubName}</UmaLinha>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => void f.accept(p.id)}
                  className="min-h-[48px] bg-rua px-3.5 font-impact text-[16px] uppercase text-asfalto-27 shadow-[3px_3px_0_var(--color-papel)] transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5">
                  {L('Aceitar', 'Accept')}
                </button>
                <button type="button" onClick={() => void f.decline(p.id)}
                  className="min-h-[48px] border-2 border-papel px-3.5 font-impact text-[16px] uppercase text-papel hover:bg-papel hover:text-asfalto-27">
                  {L('Recusar', 'Decline')}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <SecaoRua label={L('Seus amigos', 'Your friends')} aside={f.data.friends.length || undefined} />
        {f.loading ? (
          <p className="text-[15px] text-mudo">{L('Carregando…', 'Loading…')}</p>
        ) : f.data.friends.length === 0 ? (
          <p className="font-voz text-[26px] leading-none text-papel">{L('Chame o primeiro.', 'Invite the first one.')}</p>
        ) : (
          <ul className="flex flex-col">
            {f.data.friends.map((a) => (
              <li key={a.id} className={linha}>
                <UmaLinha className="font-voz text-[22px] leading-none text-papel">{a.clubName}</UmaLinha>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[14px] text-mudo">{desde(a.since)}</span>
                  <button type="button" onClick={() => void f.remove(a.id)} aria-label={L(`Desfazer amizade com ${a.clubName}`, `Unfriend ${a.clubName}`)}
                    className="flex h-12 w-12 items-center justify-center text-mudo hover:text-papel">
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PortaArte titulo={L('Liga dos amigos', 'Friends league')} arte="ligas" foco="75% 50%" to="/manager/liga-dos-amigos" />

      {f.data.outgoing.length > 0 && (
        <section className="flex flex-col gap-2">
          <SecaoRua label={L('Enviados', 'Sent')} aside={f.data.outgoing.length} />
          <ul className="flex flex-col">
            {f.data.outgoing.map((p) => (
              <li key={p.id} className={linha}>
                <UmaLinha className="font-voz text-[20px] leading-none text-suave">{p.clubName}</UmaLinha>
                <button type="button" onClick={() => void f.remove(p.id)}
                  className="min-h-[48px] shrink-0 px-2 font-impact text-[17px] uppercase text-mudo hover:text-papel">
                  {L('Cancelar', 'Cancel')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
