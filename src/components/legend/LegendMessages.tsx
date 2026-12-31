/**
 * LegendMessages — os recados que o manager guarda sobre a lenda (só neste aparelho).
 *
 * Composer + lista.  * O state vive no hook `useLegendSocial(slug)` (localStorage hoje;
 * Supabase quando as tabelas existirem).
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { LegendMessage } from '@/hooks/useLegendSocial';
import { useGameStore } from '@/game/store';
import { L, LOCALE } from '@/i18n/L';

interface LegendMessagesProps {
  legendName: string;
  messages: LegendMessage[];
  onPost: (input: { managerName: string; managerInitials: string; message: string }) => void;
  onRemove?: (id: string) => void;
}

function timeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return L('agora', 'now');
  if (mins < 60) return L(`há ${mins}m`, `${mins}m ago`);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return L(`há ${hours}h`, `${hours}h ago`);
  const days = Math.floor(hours / 24);
  if (days < 7) return L(`há ${days}d`, `${days}d ago`);
  return new Date(ts).toLocaleDateString(LOCALE);
}

export function LegendMessages({ legendName, messages, onPost, onRemove }: LegendMessagesProps) {
  const profile = useGameStore((s) => s.userSettings.managerProfile);
  const club = useGameStore((s) => s.club);

  const managerName = useMemo(() => {
    const first = profile?.firstName?.trim();
    const last = profile?.lastName?.trim();
    return [first, last].filter(Boolean).join(' ').trim() || 'Manager Anônimo';
  }, [profile?.firstName, profile?.lastName]);

  const managerInitials = useMemo(() => {
    const first = profile?.firstName?.trim()?.[0] ?? '';
    const last = profile?.lastName?.trim()?.[0] ?? '';
    const fallback = club?.shortName?.trim()?.slice(0, 3) ?? '';
    return ((first + last) || fallback || 'M').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'M';
  }, [profile?.firstName, profile?.lastName, club?.shortName]);

  const [draft, setDraft] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onPost({ managerName, managerInitials, message: draft });
    setDraft('');
  };

  const remaining = 150 - draft.length;
  const tooLong = remaining < 0;

  return (
    <div className="flex min-w-0 flex-col gap-4" aria-label={L(`Seus recados para ${legendName}`, `Your notes to ${legendName}`)}>
        <form onSubmit={handleSubmit} className="bg-concreto p-4">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 180))}
            rows={3}
            placeholder={L('Escreva aqui. Só você vê.', 'Write here. Only you see it.')}
            aria-label={L(`Recado para ${legendName}`, `Note to ${legendName}`)}
            className="w-full resize-none border-2 border-linha bg-black px-3 py-2.5 text-[16px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none"
          />
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span
              className={`font-prova font-bold tabular-nums ${tooLong ? 'text-baixa' : 'text-mudo'}`}
              style={{ fontSize: '14px' }}
            >
              {remaining}/150
            </span>
            <button
              type="submit"
              disabled={!draft.trim() || tooLong}
              className="inline-flex min-h-[48px] items-center gap-2 border-2 border-papel px-5 font-impact uppercase text-papel hover:bg-papel hover:text-asfalto-27 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              style={{ fontSize: '18px' }}
            >
              {L('Salvar', 'Save')}
            </button>
          </div>
        </form>

        {messages.length === 0 ? null : (
          <ul className="flex flex-col gap-5">
            {messages.map((msg) => (
              <li
                key={msg.id}
                className="bg-cal p-4 text-asfalto-27 shadow-[5px_5px_0_rgba(0,0,0,0.6)]"
              >
                <div className="flex items-center gap-3 mb-2">
                  <div
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-asfalto-27 font-impact uppercase text-rua"
                    style={{ fontSize: '14px' }}
                    aria-hidden
                  >
                    {msg.managerInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-voz text-[20px] leading-none">{msg.managerName}</p>
                    <p className="mt-1 font-prova font-bold uppercase" style={{ fontSize: '14px' }}>
                      {timeAgo(msg.createdAt)}
                    </p>
                  </div>
                  {onRemove ? (
                    <button
                      type="button"
                      onClick={() => onRemove(msg.id)}
                      className="grid h-9 w-9 place-items-center font-impact text-[20px] text-asfalto-27 transition-colors hover:text-baixa"
                      aria-label={L('Remover mensagem', 'Remove message')}
                    >
                      ×
                    </button>
                  ) : null}
                </div>
                <p
                  className="whitespace-pre-line font-medium leading-relaxed"
                  style={{ fontSize: '15px' }}
                >
                  {msg.message}
                </p>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
