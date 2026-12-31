/**
 * ManagerMessages — a Caixa de Entrada real do manager.
 *
 * Lê o inbox de verdade do estado do jogo (state.inbox). Cada recado é uma
 * linha: o texto e as ações aparecem no toque.
 */
import { useMemo, useState } from 'react';
import {
  Bell, ChevronDown, X, Users, Dumbbell, Briefcase, Wallet, Shield, Trophy,
  Target, Megaphone, Building2, UserCog, TrendingUp, Swords,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameStore, useGameDispatch } from '@/game/store';
import type { InboxCategory, InboxItem } from '@/game/inboxTypes';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { L } from '@/i18n/L';

type MessageFilter = 'all' | 'unread';

const NA_ABERTURA = 6;

const CATEGORY_ICON: Record<InboxCategory, LucideIcon> = {
  PLANTEL: Users,
  TREINO: Dumbbell,
  STAFF: Briefcase,
  FINANCEIRO: Wallet,
  CLUBE: Shield,
  'COMPETIÇÃO': Trophy,
  'MISSÃO': Target,
  TORCIDA: Megaphone,
  EMPRESA: Building2,
  CONTA: UserCog,
  RANKING: TrendingUp,
  DESAFIOS: Swords,
};

export function ManagerMessages() {
  const inbox = useGameStore((s) => s.inbox);
  const dispatch = useGameDispatch();
  const [filter, setFilter] = useState<MessageFilter>('all');
  const [aberta, setAberta] = useState<string | null>(null);

  const filtered = useMemo(
    () => (filter === 'unread' ? inbox.filter((m) => !m.read) : inbox),
    [inbox, filter],
  );
  const unreadCount = useMemo(() => inbox.filter((m) => !m.read).length, [inbox]);

  const linha = (msg: InboxItem) => (
    <Mensagem
      key={msg.id}
      msg={msg}
      aberta={aberta === msg.id}
      onAbrir={() => setAberta(aberta === msg.id ? null : msg.id)}
      onRead={() => dispatch({ type: 'MARK_INBOX_READ', id: msg.id })}
      onDelete={() => dispatch({ type: 'DISMISS_INBOX_ITEM', id: msg.id })}
    />
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 px-3.5 pb-8">
      <TopoPagina
        titulo={L('Mensagens', 'Messages')}
        arte="cabine"
        foco="20% 50%"
        voltar="/manager"
        className="min-h-[170px]"
        aside={unreadCount > 0 ? <span className="bg-rua px-3 py-2 font-impact text-[18px] uppercase leading-none text-asfalto-27">{L(`${unreadCount} ${unreadCount === 1 ? 'nova' : 'novas'}`, `${unreadCount} new`)}</span> : undefined}
      />

      {inbox.length === 0 ? (
        <div className="flex flex-col items-start gap-4 py-4">
          <p className="font-voz text-[28px] leading-none text-papel">{L('Nenhum recado.', 'No messages.')}</p>
          <BotaoRua to="/">{L('Jogar', 'Play')}</BotaoRua>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2" role="tablist">
            {[
              { key: 'all' as const, label: L('Todas', 'All') },
              { key: 'unread' as const, label: L('Novas', 'New') },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn('min-h-[48px] border-2 font-impact text-[18px] uppercase', filter === f.key ? 'border-papel text-papel' : 'border-linha text-mudo hover:text-papel')}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? <p className="py-4 font-voz text-[26px] leading-none text-papel">{L('Tudo lido.', 'All read.')}</p> : (
            <ul className="flex flex-col gap-2">{filtered.slice(0, NA_ABERTURA).map(linha)}</ul>
          )}
          {filtered.length > NA_ABERTURA ? (
            <Dobra titulo={L('Mais antigas', 'Older')} valor={filtered.length - NA_ABERTURA}>
              <ul className="flex flex-col gap-2">{filtered.slice(NA_ABERTURA).map(linha)}</ul>
            </Dobra>
          ) : null}
          {unreadCount > 0 ? (
            <BotaoRua variante="contorno" onClick={() => dispatch({ type: 'MARK_ALL_INBOX_READ' })}>{L('Marcar lidas', 'Mark all read')}</BotaoRua>
          ) : null}
        </>
      )}
    </div>
  );
}

function Mensagem({ msg, aberta, onAbrir, onRead, onDelete }: { key?: import('react').Key; msg: InboxItem; aberta: boolean; onAbrir: () => void; onRead: () => void; onDelete: () => void }) {
  const Icon = CATEGORY_ICON[msg.category] ?? Bell;
  return (
    <li className={cn('min-w-0 border-l-[5px] bg-concreto', msg.read ? 'border-linha' : 'border-rua')}>
      <button type="button" aria-expanded={aberta} onClick={onAbrir} className="flex min-h-[62px] w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-rua">
        <Icon aria-hidden className={cn('h-5 w-5 shrink-0', msg.read ? 'text-mudo' : 'text-rua')} />
        <span className={cn('min-w-0 flex-1 font-impact text-[18px] leading-tight', msg.read ? 'text-suave' : 'text-papel')}>{msg.title}</span>
        <ChevronDown aria-hidden className={cn('h-5 w-5 shrink-0 text-mudo transition-transform', aberta && 'rotate-180')} />
      </button>
      {aberta ? (
        <div className="flex flex-col gap-3 px-3 pb-4">
          <p className="text-[15px] leading-relaxed text-papel">
            {msg.body ? `${msg.body} ` : ''}<span className="text-mudo">{msg.timeLabel}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {msg.deepLink ? (
              // Abrir o destino já marca como lida.
              <span onClickCapture={onRead} className="flex"><BotaoRua to={msg.deepLink}>{L('Abrir', 'Open')}</BotaoRua></span>
            ) : null}
            {!msg.read ? <BotaoRua variante="contorno" onClick={onRead}>{L('Lida', 'Read')}</BotaoRua> : null}
            <button type="button" onClick={onDelete} aria-label={L('Apagar mensagem', 'Delete message')} className="flex h-[52px] w-[52px] items-center justify-center text-mudo hover:text-baixa">
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
