/**
 * /manager/liga-dos-amigos — Fase 5 do plano "Olefoot engajado".
 * Liga privada (você + amigos aceitos na escada aberta da Legacy League) e o
 * ranking por temporada (campeões de cada escada).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { SecaoRua, UmaLinha } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { inviteLinkForCode } from '@/wallet/referralCode';
import { lerLigaDosAmigos, type LigaDosAmigos as Liga } from '@/social/ligaDosAmigosCliente';

export default function LigaDosAmigos() {
  const [liga, setLiga] = useState<Liga | 'sem_sessao' | 'indisponivel' | null>(null);
  const codigo = useGameStore((s) => s.finance.wallet?.myReferralCode ?? '');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { void lerLigaDosAmigos().then(setLiga); }, []);
  const link = codigo ? inviteLinkForCode(codigo) : '';
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/manager" label="Manager" />
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Liga dos amigos', 'Friends league')} />
        <h1 className="font-voz text-[clamp(36px,9vw,56px)] leading-[0.9] text-papel">{L('Só a turma', 'Just the crew')}</h1>
        <span className="font-prova text-[12px] text-mudo">{L('Você e os seus amigos na escada da Legacy League. Mesmos pontos, tabela só de vocês.', 'You and your friends on the Legacy League ladder. Same points, your own table.')}</span>
        {liga === null ? <span className="font-prova text-[12px] text-mudo">{L('Carregando…', 'Loading…')}</span>
          : liga === 'sem_sessao' ? <span className="font-prova text-[12px] text-mudo">{L('Entre na sua conta pra ver a liga.', 'Sign in to see the league.')}</span>
          : liga === 'indisponivel' ? <span className="font-prova text-[12px] text-mudo">{L('A liga está fora do ar agora. Tente mais tarde.', 'The league is offline right now. Try later.')}</span>
          : (
            <>
              <ul className="flex flex-col">
                {liga.tabela.map((l) => (
                  <li key={l.posicao} className={cn('flex min-w-0 items-center gap-3 border-b-2 border-linha py-2', l.voce && 'text-ouro-27')}>
                    <span className="w-7 shrink-0 font-impact text-[16px] text-mudo">{l.posicao}</span>
                    <UmaLinha className="min-w-0 flex-1 font-impact text-[16px] uppercase">{l.clube?.nome ?? L('Clube', 'Club')}{l.voce ? L(' (você)', ' (you)') : ''}</UmaLinha>
                    <span className="shrink-0 font-prova text-[11px] text-mudo">{l.jogos} {L('jogos', 'games')}</span>
                    <span className="shrink-0 font-spray text-[18px] font-black tabular-nums">{l.pontos}</span>
                  </li>
                ))}
              </ul>
              {liga.tabela.length <= 1 ? <span className="font-prova text-[12px] text-mudo">{L('Ainda é só você. Chame a turma:', "It's just you so far. Bring the crew:")}</span> : null}
            </>
          )}
        <div className="flex flex-wrap items-center gap-3">
          {link ? (
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(link); setCopiado(true); }} className="bg-ouro-27 px-4 py-2 font-impact text-[15px] uppercase text-asfalto">{copiado ? L('Link copiado', 'Link copied') : L('Copiar link de convite', 'Copy invite link')}</button>
          ) : null}
          <Link to="/manager/amigos" className="font-impact text-[14px] uppercase text-rua">{L('Adicionar amigos', 'Add friends')} →</Link>
        </div>
      </section>

      {liga && typeof liga === 'object' ? (
        <section className="flex flex-col gap-2" aria-label={L('Ranking por temporada', 'Ranking by season')}>
          <SecaoRua label={L('Ranking por temporada', 'Ranking by season')} />
          <span className="font-prova text-[12px] text-mudo">{L(`Escada aberta: E${liga.escada}. Cada escada fecha quando alguém chega a 1.000 — esse é o campeão da temporada.`, `Open ladder: E${liga.escada}. Each ladder closes when someone reaches 1,000 — that's the season champion.`)}</span>
          {liga.campeoes.length ? liga.campeoes.map((c) => (
            <span key={c.escada} className={cn('font-prova text-[12.5px]', c.voce ? 'text-ouro-27' : 'text-papel')}>E{c.escada} · {c.clube?.nome ?? '—'}{c.voce ? L(' (você)', ' (you)') : ''} · {new Date(c.quando).toLocaleDateString(LOCALE)}</span>
          )) : <span className="font-prova text-[12px] text-mudo">{L('Nenhuma escada fechou ainda: o primeiro campeão pode ser você.', 'No ladder has closed yet: the first champion could be you.')}</span>}
          <Link to="/manager/carreira" className="font-impact text-[14px] uppercase text-rua">{L('Best Manager of the Year e Manager do Mês', 'Best Manager of the Year and Manager of the Month')} →</Link>
        </section>
      ) : null}
    </div>
  );
}
