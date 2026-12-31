import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useTrackScreen } from '@/progression/trackEvent';
import { OlefootAssistant } from '@/components/assistant/OlefootAssistant';
import { OlefootAIAssistant } from '@/components/assistant/OlefootAIAssistant';
import { PortaArte, TopoPagina } from '@/components/ui';
import { L } from '@/i18n/L';

/** Ajuda (31/12): três portas. Aprender, passo a passo e perguntar. */
export function HelpHub() {
  useTrackScreen('screen_help_hub');
  const [passo, setPasso] = useState(false);
  const [conversa, setConversa] = useState(false);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={L('Ajuda', 'Help')} arte="ajuda" voltar="/manager" />
      <PortaArte destaque titulo={L('Como jogar', 'How to play')} arte="painel" to="/ajuda/como-jogar" />
      <div className="grid grid-cols-2 gap-3">
        <PortaArte titulo={L('Passo a passo', 'Step by step')} arte="treino" foco="62% 50%" onClick={() => setPasso(true)} />
        <PortaArte titulo={L('Perguntar', 'Ask')} arte="staff" onClick={() => setConversa(true)} />
      </div>
      <AnimatePresence>{passo && <OlefootAssistant autoOpen onComplete={() => setPasso(false)} />}</AnimatePresence>
      {conversa && <OlefootAIAssistant autoOpen />}
    </div>
  );
}
