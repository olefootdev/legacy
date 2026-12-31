/**
 * MatchModeBottomSheet — a janela JOGAR (31/12, simplificada): quatro portas
 * ilustradas — Carreira, Partida, Liga e Amigo. PARTIDA abre a escolha entre 3D
 * e painel. O que está "em breve" não aparece. Fechamento por:
 *   • clique no backdrop
 *   • arrasto pra baixo (drag handle no topo)
 *   • escolha de um modo (navegação)
 *
 * Acessibilidade:
 *   • role="dialog", aria-modal, aria-labelledby
 *   • foco no primeiro CTA quando abre
 *   • Escape fecha
 *   • focus-trap minimalista (loop entre primeiro/último focusable)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, ChevronLeft } from 'lucide-react';
import { PortaArte, LinhaPorta } from '@/components/ui/Porta';
import { L } from '@/i18n/L';
import { deitarTela } from '@/partidaViva/orientacao';
import { ligarSom } from '@/partidaViva/som';
import { listarFilmes } from '@/partidaViva/gravacao';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function MatchModeBottomSheet({ open, onClose }: Props) {
  const navigate = useNavigate();
  const sheetRef = useRef<HTMLDivElement>(null);
  // Celular deitado (o mesmo critério do `deitado:` em index.css): lido quando a janela abre.
  const celularDeitado = open && typeof window !== 'undefined' && window.matchMedia('(orientation: landscape) and (max-width: 1023.98px) and (max-height: 600px)').matches;
  const [partida, setPartida] = useState(false);
  useEffect(() => { if (open) setPartida(false); }, [open]);

  // Escape pra fechar + focus inicial
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // foco inicial na primeira porta
    requestAnimationFrame(() => sheetRef.current?.querySelector<HTMLElement>('[data-portas] button')?.focus({ preventScroll: true }));
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Trava scroll do body quando aberto
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // FASE 6 — os filmes do LEGACY guardados neste aparelho (reassistir + Câmera do Craque).
  const filmes = useMemo(() => (open ? listarFilmes().length : 0), [open]);

  const ir = (to: string, campo3d = false) => {
    // 3D: o toque é o gesto que o navegador exige — deita a tela (Android)
    // e libera o som já aqui, antes de navegar.
    if (campo3d) { void deitarTela(); ligarSom(); }
    onClose();
    // pequeno atraso só pra animação fechar suave antes de navegar
    setTimeout(() => navigate(to), 180);
  };

  return (
    <>
      {/* Backdrop — AnimatePresence próprio pra cada elemento evita
       *  dor-de-cabeça com múltiplos filhos sob um único AnimatePresence. */}
      <AnimatePresence>
        {open ? (
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-[60] bg-asfalto-27/80"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden
          />
        ) : null}
      </AnimatePresence>

      {/* Sheet */}
      <AnimatePresence>
        {open ? (
          <motion.div
            key="sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="match-mode-sheet-title"
            className="rua-grao fixed bottom-0 left-0 right-0 z-[61] mx-auto flex max-h-[100dvh] w-full max-w-2xl flex-col border-t-[3px] border-rua bg-asfalto-27 pb-safe deitado:max-w-3xl"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            // Deitado (revisão 23/12): a janela rola em vez de arrastar — arrastar travava a rolagem e cortava os modos.
            drag={celularDeitado ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 80 || info.velocity.y > 600) onClose();
            }}
          >
            {/* Drag handle */}
            <div className="flex shrink-0 justify-center pt-3 pb-1 deitado:pt-1.5 deitado:pb-0">
              <span aria-hidden className="h-1 w-12 bg-fio" />
            </div>

            <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 px-4 pb-3">
              <div className="flex min-w-0 items-center gap-2">
                {partida ? (
                  <button type="button" onClick={() => setPartida(false)} aria-label={L('Voltar', 'Back')} className="-ml-2 flex h-12 w-12 items-center justify-center text-papel hover:text-rua"><ChevronLeft className="h-7 w-7" aria-hidden /></button>
                ) : null}
                <h2 id="match-mode-sheet-title" className="font-impact text-[44px] uppercase leading-none text-papel deitado:text-[30px]">{partida ? L('Partida', 'Match') : L('Jogar', 'Play')}</h2>
              </div>
              <button type="button" onClick={onClose} aria-label={L('Fechar', 'Close')} className="flex h-12 w-12 shrink-0 items-center justify-center bg-concreto text-papel hover:text-rua"><X className="h-6 w-6" aria-hidden /></button>
            </div>

            <div data-portas className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto overscroll-contain px-4 pb-5 deitado:grid-cols-4 deitado:gap-2">
              {partida ? (
                <>
                  <PortaArte destaque alta titulo={L('Em 3D', 'In 3D')} linha={L('Veja em campo', 'Watch it live')} arte="cabine" foco="60% 50%" onClick={() => ir('/match/ao-vivo', true)} />
                  <PortaArte alta titulo={L('Rápida', 'Quick')} linha={L('Só as decisões', 'Just the calls')} arte="painel" foco="72% 50%" onClick={() => ir('/match/classic')} />
                  {filmes > 0 ? <div className="col-span-2"><LinhaPorta titulo={L('Rever partidas', 'Replays')} valor={filmes} onClick={() => { ligarSom(); ir('/match/filme'); }} /></div> : null}
                </>
              ) : (
                <>
                  <PortaArte destaque alta titulo={L('Carreira', 'Career')} arte="craque" foco="50% 12%" onClick={() => ir('/historia')} />
                  <PortaArte alta titulo={L('Partida', 'Match')} arte="partida" foco="44% 50%" onClick={() => setPartida(true)} />
                  <PortaArte alta titulo={L('Liga', 'League')} arte="ligas" foco="86% 50%" onClick={() => ir('/legacy-league')} />
                  <PortaArte alta titulo={L('Amigo', 'Friend')} arte="amigo" foco="50% 50%" onClick={() => ir('/match/criar')} />
                </>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
