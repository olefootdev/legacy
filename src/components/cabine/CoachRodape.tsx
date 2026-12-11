/**
 * O COACH NO RODAPÉ DA CABINE (pedido do fundador, 10/12).
 *
 * Sempre ali, embaixo da cabine de qualquer página:
 *   1. A DICA — uma frase do coach sobre o que está mais urgente (src/coach/dicaDoCoach.ts),
 *      sem IA, com 1–2 botões que viram o passo. Fala no estilo da cabine.
 *   2. O CHAT — "Pergunte ao coach": a conversa abre ali mesmo, com outra letra
 *      (Inter Tight em caixa normal, balões) pra ficar claro que é um chat com a IA.
 *      Usa o motor do coach que já existe (CoachConversationEngine → /api/coach/chat)
 *      e guarda a conversa no coach (a mesma de /coach/chat).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { getGameState, useGameDispatch, useGameStore } from '@/game/store';
import { CoachConversationEngine } from '@/coach/coachConversation';
import { dicaDoCoach, type AcaoDaDica } from '@/coach/dicaDoCoach';
import type { ConversationMessage } from '@/coach/types';
import { useJogarLiga, useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { usePresencaLigaGlobal } from '@/ligaGlobal/presenca';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

/** A letra do chat: conversa, não manchete. */
const CHAT = 'font-sans normal-case tracking-normal';

function Balao({ m }: { m: ConversationMessage }) {
  const eu = m.role === 'user';
  // Negrito simples (**assim**) do texto do coach.
  const partes = m.content.split(/(\*\*[^*]+\*\*)/g);
  return (
    <div className={cn('flex', eu ? 'justify-end' : 'justify-start')}>
      <p
        className={cn(
          CHAT,
          'max-w-[88%] whitespace-pre-line px-3 py-2 text-[13px] leading-[1.4]',
          eu ? 'rounded-[14px] rounded-br-[4px] bg-rua text-asfalto-27' : 'rounded-[14px] rounded-bl-[4px] bg-asfalto-27 text-papel',
        )}
      >
        {partes.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>))}
      </p>
    </div>
  );
}

export function CoachRodape({ contratosVencidos, propostas, coluna = false }: {
  contratosVencidos: number; propostas: number;
  /** Coluna inteira (celular deitado): a conversa ocupa a altura que sobrar. */
  coluna?: boolean;
}) {
  const { pathname } = useLocation();
  const dispatch = useGameDispatch();
  const coach = useGameStore((s) => s.manager.coach);
  const players = useGameStore((s) => s.players);
  const lineup = useGameStore((s) => s.lineup);
  const health = useGameStore((s) => s.playerHealth);
  const liga = useLegacyLeague();
  const presenca = usePresencaLigaGlobal();
  const { jogar, abrindo } = useJogarLiga('coach_cabine');

  const dica = useMemo(() => {
    const xi = Object.values(lineup ?? {}).filter((id) => !!players[id]);
    const foraDoXI = xi.filter((id) => (health?.[id]?.outForMatches ?? 0) > 0 || (health?.[id]?.suspendedMatches ?? 0) > 0).map((id) => players[id]!.name);
    const cansadosNoXI = xi.filter((id) => (health?.[id]?.fatigue ?? 0) >= 80).map((id) => players[id]!.name);
    const l = liga && typeof liga === 'object' ? liga : null;
    return dicaDoCoach({
      rota: pathname,
      ligaGlobalPausada: !!presenca?.pausado,
      liga: l ? { ativoHoje: l.hoje.ativo, perdeSeNaoJogar: l.hoje.perdeSeNaoJogar, proximo: l.premios?.proximos[0] ?? null, restantesHoje: l.hoje.restantesHoje } : null,
      foraDoXI, cansadosNoXI, contratosVencidos, propostas,
    });
  }, [pathname, lineup, players, health, liga, presenca, contratosVencidos, propostas]);

  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const conversa = (coach?.conversationContext ?? []).slice(-12);
  useEffect(() => { if (aberto) fim.current?.scrollIntoView({ block: 'end' }); }, [aberto, conversa.length, pensando]);

  const perguntar = async (pergunta: string) => {
    const q = pergunta.trim();
    if (!q || pensando || !coach) return;
    setAberto(true);
    setTexto('');
    setPensando(true);
    track('cabine_acao', { pagina: pathname.split('/')[1] || 'home', acao: 'coach_pergunta' });
    // Estado ANTES de guardar a pergunta: o motor manda o histórico + a pergunta (sem repetir).
    const antes = getGameState();
    dispatch({ type: 'COACH_ADD_MESSAGE', message: { role: 'user', content: q, timestamp: Date.now() } });
    let resposta: string;
    try {
      resposta = await new CoachConversationEngine(antes.manager.coach ?? coach, antes).chat(q);
    } catch {
      resposta = L('Deu um problema aqui do meu lado. Tenta de novo?', 'Something went wrong on my end. Try again?');
    }
    dispatch({ type: 'COACH_ADD_MESSAGE', message: { role: 'assistant', content: resposta, timestamp: Date.now() } });
    setPensando(false);
  };

  const fazer = (a: AcaoDaDica) => {
    track('cabine_acao', { pagina: pathname.split('/')[1] || 'home', acao: `coach:${dica.chave}` });
    if (a.tipo === 'jogar_liga') void jogar();
    else if (a.tipo === 'perguntar') void perguntar(a.pergunta);
  };

  const nome = coach?.name ?? L('Assistente Técnico', 'Assistant Coach');

  return (
    <section aria-label={L('Coach', 'Coach')} className={cn('flex flex-col bg-concreto', coluna ? 'min-h-0 flex-1' : 'shrink-0 border-t-2 border-linha')}>
      {/* Cabeçalho: quem fala */}
      <div className="flex items-center gap-2.5 px-4 pt-3">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center bg-rua font-num text-[15px] font-black text-asfalto-27">
          {nome.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-num text-[14px] font-extrabold leading-tight text-papel">{nome}</span>
          <span className="block font-prova text-[10px] uppercase tracking-[0.16em] text-mudo">{L('Seu coach · IA', 'Your coach · AI')}</span>
        </span>
        {conversa.length > 0 && (
          <button
            type="button"
            onClick={() => setAberto((x) => !x)}
            className="shrink-0 font-prova text-[10px] font-bold uppercase tracking-[0.14em] text-suave hover:text-rua"
          >
            {aberto ? L('Fechar', 'Close') : L('Conversa', 'Chat')} {aberto ? '▾' : '▴'}
          </button>
        )}
      </div>

      {/* A conversa (abre ali mesmo) */}
      {aberto && (
        <div className={cn('mx-4 mt-3 flex flex-col gap-2 overflow-y-auto border border-linha bg-asfalto-27/60 p-2.5', coluna ? 'min-h-0 flex-1' : 'max-h-[38vh]')}>
          {conversa.length === 0 && !pensando && (
            <p className={cn(CHAT, 'text-[13px] text-mudo')}>{L('Pergunte o que quiser sobre o time, a liga ou o próximo jogo.', 'Ask anything about the squad, the league or the next match.')}</p>
          )}
          {conversa.map((m, i) => <Balao key={`${m.timestamp}-${i}`} m={m} />)}
          {pensando && (
            <div className="flex justify-start">
              <span className={cn(CHAT, 'rounded-[14px] rounded-bl-[4px] bg-asfalto-27 px-3 py-2 text-[13px] text-mudo')}>
                {L('pensando', 'thinking')}<span className="animate-pulse">…</span>
              </span>
            </div>
          )}
          <div ref={fim} />
          <Link to="/coach/chat" className="self-center font-prova text-[10px] uppercase tracking-[0.14em] text-mudo hover:text-rua">
            {L('Abrir a conversa inteira →', 'Open the full chat →')}
          </Link>
        </div>
      )}

      {/* A dica (sem IA) */}
      {!aberto && (
        <div className={cn('px-4 pt-3', coluna && 'min-h-0 flex-1 overflow-y-auto')}>
          <p className={cn(CHAT, 'relative rounded-[14px] rounded-tl-[4px] bg-asfalto-27 px-3 py-2.5 text-[13.5px] leading-[1.4] text-papel')}>
            {dica.texto}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {dica.acoes.map((a) =>
              a.tipo === 'link' ? (
                <Link
                  key={a.rotulo}
                  to={a.para}
                  onClick={() => fazer(a)}
                  className="inline-flex min-h-[36px] items-center gap-1 border-2 border-rua px-2.5 font-impact text-[14px] uppercase leading-none text-rua transition-colors hover:bg-rua hover:text-asfalto-27"
                >
                  {a.rotulo} <span aria-hidden>→</span>
                </Link>
              ) : (
                <button
                  key={a.rotulo}
                  type="button"
                  disabled={(a.tipo === 'jogar_liga' && abrindo) || pensando}
                  onClick={() => fazer(a)}
                  className="inline-flex min-h-[36px] items-center gap-1 border-2 border-rua px-2.5 font-impact text-[14px] uppercase leading-none text-rua transition-colors hover:bg-rua hover:text-asfalto-27 disabled:opacity-40"
                >
                  {a.tipo === 'jogar_liga' && abrindo ? L('Abrindo…', 'Opening…') : a.rotulo} <span aria-hidden>→</span>
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {/* Pergunte ao coach — o campo do chat */}
      <form
        className="flex items-center gap-2 px-4 pb-4 pt-3"
        onSubmit={(ev) => { ev.preventDefault(); void perguntar(texto); }}
      >
        <input
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          onFocus={() => { if (conversa.length) setAberto(true); }}
          placeholder={L('Pergunte ao coach…', 'Ask the coach…')}
          aria-label={L('Pergunte ao coach', 'Ask the coach')}
          maxLength={400}
          className={cn(CHAT, 'min-h-[42px] min-w-0 flex-1 rounded-full border-2 border-linha bg-asfalto-27 px-4 text-[14px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none')}
        />
        <button
          type="submit"
          disabled={!texto.trim() || pensando}
          aria-label={L('Enviar', 'Send')}
          className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-rua font-num text-[18px] font-black text-asfalto-27 disabled:opacity-40"
        >
          ↑
        </button>
      </form>
    </section>
  );
}
