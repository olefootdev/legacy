/**
 * /manager/liga-dos-amigos — Fase 5 do plano "Olefoot engajado".
 * Liga privada (você + amigos aceitos na escada aberta da Legacy League) e o
 * ranking por temporada (campeões de cada escada).
 */
import { useEffect, useState } from 'react';
import { BotaoRua, Dobra, LinhaPorta, TopoPagina, UmaLinha } from '@/components/ui';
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
  const vazia = liga && typeof liga === 'object' ? liga.tabela.length <= 1 : true;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3.5 pb-8">
      <TopoPagina titulo={L('Só a turma', 'Your crew')} linha={L('A liga dos seus amigos.', 'The league with your friends.')} arte="ligas" foco="75% 50%" voltar="/manager/amigos" />

      {liga === null ? <p className="text-[16px] text-mudo">{L('Carregando…', 'Loading…')}</p>
        : liga === 'sem_sessao' ? <p className="text-[16px] text-suave">{L('Entre na sua conta pra ver a liga.', 'Sign in to see the league.')}</p>
        : liga === 'indisponivel' ? <p className="text-[16px] text-suave">{L('Fora do ar agora. Tente mais tarde.', 'Offline right now. Try later.')}</p>
        : (
          <ul className="flex flex-col">
            {liga.tabela.map((l) => (
              <li key={l.posicao} className={cn('flex min-h-[56px] min-w-0 items-center gap-3 border-b-2 border-linha py-2', l.voce && 'text-ouro-27')}>
                <span className="w-8 shrink-0 font-impact text-[22px] text-mudo">{l.posicao}</span>
                <UmaLinha className="min-w-0 flex-1 font-impact text-[19px] uppercase">{l.clube?.nome ?? L('Clube', 'Club')}{l.voce ? L(' (você)', ' (you)') : ''}</UmaLinha>
                <span className="shrink-0 text-[14px] text-mudo">{l.jogos} {L('jogos', 'games')}</span>
                <span className="shrink-0 font-impact text-[24px] tabular-nums">{l.pontos}</span>
              </li>
            ))}
          </ul>
        )}

      {link ? (
        <BotaoRua variante={vazia ? 'corre' : 'contorno'} onClick={() => { void navigator.clipboard?.writeText(link); setCopiado(true); }}>{copiado ? L('Link copiado', 'Link copied') : L('Copiar convite', 'Copy invite')}</BotaoRua>
      ) : null}
      <div className="flex flex-col">
        <LinhaPorta titulo={L('Adicionar amigos', 'Add friends')} to="/manager/amigos" />
        {liga && typeof liga === 'object' ? (
          <Dobra titulo={L('Campeões', 'Champions')} valor={liga.campeoes.length || undefined}>
            {liga.campeoes.length ? liga.campeoes.map((c) => (
              <span key={c.escada} className={cn('text-[16px]', c.voce ? 'text-ouro-27' : 'text-papel')}>E{c.escada} · {c.clube?.nome ?? '—'}{c.voce ? L(' (você)', ' (you)') : ''} · {new Date(c.quando).toLocaleDateString(LOCALE)}</span>
            )) : null}
            <p className="text-[15px] leading-relaxed text-suave">{L(`Escada aberta: E${liga.escada}. Fecha quando alguém chega a 1.000 pontos: esse é o campeão.`, `Open ladder: E${liga.escada}. It closes when someone reaches 1,000 points: that's the champion.`)}</p>
            <LinhaPorta titulo={L('Prêmios do manager', 'Manager awards')} to="/manager/carreira" />
          </Dobra>
        ) : null}
      </div>
    </div>
  );
}
