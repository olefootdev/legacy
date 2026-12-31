import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { Send, Bot } from 'lucide-react';
import { useGameStore, useGameDispatch } from '@/game/store';
import { CoachConversationEngine } from '@/coach/coachConversation';
import type { ConversationMessage } from '@/coach/types';
import { suggestTraining, suggestStaff } from '@/coach/coachApi';
import { createTrainingAction, createUpgradeStaffAction } from '@/coach/coachActions';
import { cn } from '@/lib/utils';
import { TopoPagina, Dobra } from '@/components/ui';
import { L } from '@/i18n/L';

/** Rótulo de tela do grupo de treino — o valor (`defensivo`…) segue intacto. */
const ROTULO_GRUPO: Record<string, string> = {
  defensivo: L('defensivo', 'defensive'),
  criativo: L('criativo', 'creative'),
  ataque: L('ataque', 'attack'),
  all: L('todos', 'all'),
};

/** A resposta vem com **negrito** de markdown: vira <strong>, sem asterisco na tela. */
function comNegrito(texto: string): React.ReactNode[] {
  return texto
    .replace(/^#{1,6}\s+/gm, '')
    .split(/(\*\*[^*\n]+\*\*)/g)
    .map((t, i) => (/^\*\*[^*\n]+\*\*$/.test(t) ? <strong key={i} className="font-bold">{t.slice(2, -2)}</strong> : t.replace(/\*\*/g, '')));
}

function buildWelcomeMessage(engine: CoachConversationEngine, coachName: string): ConversationMessage {
  const ctx = engine.buildTeamContext();

  const cansaco = Math.round(ctx.averageFatigue);
  const nota = ctx.injuredPlayers > 0
    ? L(`Temos **${ctx.injuredPlayers}** fora por lesão.`, `We have **${ctx.injuredPlayers}** out injured.`)
    : ctx.averageFatigue > 60
      ? L(`O time está cansado (${cansaco}%). Eu daria descanso.`, `The team is tired (${cansaco}%). I'd rest them.`)
      : L('O time está inteiro. Bom dia pra treinar.', 'The team is fresh. Good day to train.');
  const content = L(`Oi, manager. Sou **${coachName}**. ${nota}`, `Hi, manager. I'm **${coachName}**. ${nota}`);

  return { role: 'assistant', content, timestamp: Date.now() };
}

export function CoachChat() {
  const location = useLocation();
  const gameState = useGameStore((state) => state);
  const dispatch = useGameDispatch();
  const coach = gameState.manager.coach;

  const conversationEngine = new CoachConversationEngine(coach!, gameState);

  const [messages, setMessages] = useState<ConversationMessage[]>(() => {
    const saved = coach?.conversationContext ?? [];
    if (saved.length > 0) return saved;
    return [buildWelcomeMessage(conversationEngine, coach?.name ?? L('Assistente Técnico', 'Assistant Coach'))];
  });

  const draft = (location.state as { draft?: string } | null)?.draft ?? '';
  const [input, setInput] = useState(draft);
  const [loading, setLoading] = useState(false);
  const [suggestingAction, setSuggestingAction] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setLoading(true);

    // Adiciona mensagem do manager
    const newUserMsg: ConversationMessage = {
      role: 'user',
      content: userMessage,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, newUserMsg]);

    try {
      // Chama coach agent
      const response = await conversationEngine.chat(userMessage);

      // Adiciona resposta do coach
      const assistantMsg: ConversationMessage = {
        role: 'assistant',
        content: response,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error) {
      console.error('Erro ao conversar com coach:', error);
      const errorMsg: ConversationMessage = {
        role: 'assistant',
        content: L('Não consegui responder agora. Tente de novo.', "I couldn't answer right now. Try again."),
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const quickActions = [
    { label: L('Analisar time', 'Analyze team'), prompt: L('Analise a situação atual do elenco', 'Analyze the current squad situation') },
    { label: L('Sugerir treino', 'Suggest training'), prompt: L('Sugira um plano de treino', 'Suggest a training plan'), action: 'suggest_training' },
    { label: L('Melhorar staff', 'Improve staff'), prompt: L('Quais as prioridades de melhoria do staff?', 'What are the staff upgrade priorities?'), action: 'suggest_staff' },
    { label: L('Próximo jogo', 'Next match'), prompt: L('Como preparar para o próximo jogo?', 'How should I prepare for the next match?') },
  ];

  const handleQuickAction = async (action: typeof quickActions[0]) => {
    if (action.action === 'suggest_training') {
      await handleSuggestTraining();
    } else if (action.action === 'suggest_staff') {
      await handleSuggestStaff();
    } else {
      setInput(action.prompt);
      setTimeout(() => sendMessage(), 100);
    }
  };

  const handleSuggestTraining = async () => {
    if (!coach || suggestingAction) return;

    setSuggestingAction(true);

    // Adiciona mensagem do manager
    const userMsg: ConversationMessage = {
      role: 'user',
      content: L('Sugira um plano de treino e execute se eu aprovar', 'Suggest a training plan and run it if I approve'),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const teamContext = conversationEngine.buildTeamContext();
      const result = await suggestTraining(coach, teamContext);

      if (!result.ok || !result.suggestion) {
        throw new Error(result.error || L('Erro ao gerar sugestão', 'Could not generate suggestion'));
      }

      const suggestion = result.suggestion;

      // Cria ação executável
      const action = createTrainingAction(
        coach,
        teamContext,
        suggestion,
        [] // playerIds vazios para coletivo, ou pode pedir ao manager
      );

      // Adiciona ao estado
      dispatch({ type: 'COACH_ADD_PENDING_ACTION', action });

      // Resposta do coach
      const assistantMsg: ConversationMessage = {
        role: 'assistant',
        content: L(`**Sugestão de Treino Criada**

**Tipo**: ${suggestion.mode === 'individual' ? 'Individual' : 'Coletivo'} - ${suggestion.trainingType}
**Grupo**: ${suggestion.group}
**Duração**: ${suggestion.durationHours}h
**Prioridade**: ${suggestion.priority}

**Justificativa:**
${suggestion.reasoning}

Aprove ou recuse no card da tela.`, `**Training Suggestion Created**

**Type**: ${suggestion.mode === 'individual' ? 'Individual' : 'Team'} - ${suggestion.trainingType}
**Group**: ${ROTULO_GRUPO[suggestion.group] ?? suggestion.group}
**Duration**: ${suggestion.durationHours}h
**Priority**: ${suggestion.priority}

**Reasoning:**
${suggestion.reasoning}

Approve or reject it on the card.`),
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error: any) {
      console.error('[handleSuggestTraining] Erro:', error);
      const errorMsg: ConversationMessage = {
        role: 'assistant',
        content: L('Não consegui montar o treino agora. Tente de novo.', "I couldn't build the session right now. Try again."),
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setSuggestingAction(false);
    }
  };

  const handleSuggestStaff = async () => {
    if (!coach || suggestingAction) return;

    setSuggestingAction(true);

    // Adiciona mensagem do manager
    const userMsg: ConversationMessage = {
      role: 'user',
      content: L('Sugira ações de staff e execute se eu aprovar', 'Suggest staff actions and run them if I approve'),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const teamContext = conversationEngine.buildTeamContext();
      const result = await suggestStaff(coach, teamContext);

      if (!result.ok || !result.suggestions || result.suggestions.length === 0) {
        throw new Error(result.error || L('Nenhuma sugestão disponível', 'No suggestions available'));
      }

      const suggestions = result.suggestions;

      // Cria ações executáveis para cada sugestão
      let actionsCreated = 0;
      for (const suggestion of suggestions.slice(0, 3)) { // máximo 3 ações
        if (suggestion.type === 'upgrade') {
          const action = createUpgradeStaffAction(coach, teamContext, {
            role: suggestion.role as any,
            action: suggestion.action,
            reasoning: suggestion.reasoning,
            priority: suggestion.priority,
            cost: suggestion.cost!,
          });
          dispatch({ type: 'COACH_ADD_PENDING_ACTION', action });
          actionsCreated++;
        }
      }

      // Resposta do coach
      const suggestionsList = suggestions
        .slice(0, 3)
        .map((s, i) => `${i + 1}. **${s.action}** (${s.priority})\n   ${s.reasoning}`)
        .join('\n\n');

      const assistantMsg: ConversationMessage = {
        role: 'assistant',
        content: L(`**Sugestões de Staff Criadas**

${suggestionsList}

${actionsCreated} para você aprovar nos cards da tela.`, `**Staff Suggestions Created**

${suggestionsList}

${actionsCreated} for you to approve on the cards.`),
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error: any) {
      console.error('[handleSuggestStaff] Erro:', error);
      const errorMsg: ConversationMessage = {
        role: 'assistant',
        content: L('Não consegui avaliar o staff agora. Tente de novo.', "I couldn't review the staff right now. Try again."),
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setSuggestingAction(false);
    }
  };

  if (!coach) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 py-8">
        <p className="border-2 border-dashed border-fio p-6 font-voz text-[24px] text-suave">{L('Sem assistente agora.', 'No assistant right now.')}</p>
      </div>
    );
  }

  const ativas = coach.memory.managerInstructions.filter((i) => i.active);

  return (
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 px-3.5 pb-8">
        <TopoPagina titulo={L('Assistente', 'Assistant')} arte="staff" foco="50% 30%" voltar="/clube/staff" className="min-h-[150px] sm:min-h-[200px]" />

        {/* Chat Messages */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex h-[min(480px,50vh)] flex-col bg-concreto p-3 sm:p-4"
        >
          <div className="mb-3 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-1 py-1">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-rua">
                    <Bot className="h-4 w-4 text-rua" />
                  </div>
                )}
                <div
                  className={cn(
                    'max-w-[82%] p-3 text-[16px] leading-relaxed',
                    msg.role === 'user'
                      // A fala do manager é um lambe de cal colado (levemente torto).
                      ? 'rotate-[-0.6deg] bg-cal text-asfalto-27 shadow-[3px_3px_0_rgba(0,0,0,0.5)]'
                      : 'border-l-[3px] border-rua bg-asfalto-27 text-papel',
                  )}
                >
                  <div className="whitespace-pre-wrap break-words">{comNegrito(msg.content)}</div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start gap-3">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-rua">
                  <Bot className="h-4 w-4 animate-pulse text-rua" />
                </div>
                <div className="border-l-[3px] border-rua bg-asfalto-27 p-3">
                  <div className="flex gap-1">
                    <div className="h-2 w-2 animate-bounce bg-mudo" />
                    <div className="h-2 w-2 animate-bounce bg-mudo delay-100" />
                    <div className="h-2 w-2 animate-bounce bg-mudo delay-200" />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t-2 border-linha pt-3">
            <div className="flex gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={L('Escreva aqui', 'Type here')}
                className="min-w-0 flex-1 resize-none border-2 border-linha bg-asfalto-27 px-3 py-2 text-[16px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none"
                rows={2}
                disabled={loading}
              />
              <button
                onClick={sendMessage}
                disabled={!input.trim() || loading}
                aria-label={L('Enviar', 'Send')}
                className="inline-flex w-14 shrink-0 items-center justify-center bg-rua text-asfalto-27 transition-colors hover:bg-papel disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-5 w-5" />
              </button>
            </div>
          </div>
        </motion.section>

        {/* Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 gap-2 pb-4 sm:grid-cols-4"
        >
          {quickActions.map((action, i) => (
            <button
              key={i}
              onClick={() => handleQuickAction(action)}
              disabled={loading || suggestingAction}
              className={cn(
                'relative z-20 min-h-[52px] px-3 py-2.5 text-center font-impact text-[17px] uppercase leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                'border-2 border-papel text-papel hover:bg-papel hover:text-asfalto-27',
              )}
            >
              {action.label}
            </button>
          ))}
        </motion.div>

        <Dobra titulo={L('Quem é ele', 'Who they are')} valor={coach.name}>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [L('Tático', 'Tactical'), `${coach.tactical}/20`],
              [L('Motivação', 'Motivation'), `${coach.motivation}/20`],
              [L('Autonomia', 'Autonomy'), `${coach.autonomyLevel}%`],
              [L('Reputação', 'Reputation'), String(coach.reputation)],
            ].map(([l, v]) => (
              <div key={l} className="flex flex-col-reverse gap-1 bg-concreto p-3">
                <dt className="text-[14px] text-suave">{l}</dt>
                <dd className="font-impact text-[26px] leading-none text-papel tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </Dobra>
        {ativas.length > 0 && (
          <Dobra titulo={L('Ordens ativas', 'Active orders')} valor={ativas.length}>
            <div className="flex flex-col gap-px bg-linha">
              {ativas
                .slice(-5)
                .map((instruction, i) => (
                  <p key={i} className="bg-asfalto-27 py-3 text-[16px] text-papel">{instruction.instruction}</p>
                ))}
            </div>
          </Dobra>
        )}
      </div>
  );
}
