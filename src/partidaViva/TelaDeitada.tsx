/**
 * TELA DEITADA (23/12) — tudo o que a partida mostra FORA do campo (disputa de pênaltis, intervalo,
 * troca) fica na horizontal, igual ao palco. Pedido do fundador: "os pênaltis continuam na vertical…
 * a ideia inteira do olefoot agora é acontecer na horizontal".
 *
 * Por que existia o bug: com o celular em pé, o palco (PartidaVivaPalco) gira 90° sozinho; nas fases
 * fora do campo ele se esconde (FASES_FORA_DO_CAMPO) e aparecia a página de baixo, que não gira.
 * Aqui é a MESMA regra do palco: paisagem = tela inteira; retrato = gira 90° por CSS.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { L } from '@/i18n/L';

export function useViewport() {
  // A área VISÍVEL (visualViewport): com as barras do navegador aparecendo e
  // sumindo, innerHeight mente e o palco ficava cortado embaixo.
  const medir = () => ({ w: Math.round(window.visualViewport?.width ?? window.innerWidth), h: Math.round(window.visualViewport?.height ?? window.innerHeight) });
  const [v, setV] = useState(medir);
  useEffect(() => {
    const on = () => setV(medir());
    const tarde = () => { on(); window.setTimeout(on, 350); }; // a rotação termina depois do evento
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', tarde);
    document.addEventListener('fullscreenchange', tarde);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', tarde);
      document.removeEventListener('fullscreenchange', tarde);
      window.visualViewport?.removeEventListener('resize', on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

export function TelaDeitada({ children, rotulo }: { children: ReactNode; rotulo?: string }) {
  const { w, h } = useViewport();
  const retrato = h > w;
  const larg = retrato ? h : w;
  const alt = retrato ? w : h;
  const estilo: React.CSSProperties = retrato
    ? { width: larg, height: alt, maxWidth: 'none', maxHeight: 'none', transform: 'rotate(90deg) translateY(-100%)', transformOrigin: 'top left' }
    : { width: larg, height: alt, maxWidth: 'none', maxHeight: 'none' };
  if (typeof document === 'undefined') return null;
  // z-[10001]: acima do palco (z-[10000]), que fica montado (escondido) por baixo.
  return createPortal(
    <div role="dialog" aria-label={rotulo ?? L('Partida', 'Match')} className="tela-deitada fixed left-0 top-0 z-[10001] overflow-hidden bg-asfalto-27 text-papel" style={estilo}>
      <div
        className="h-full w-full overflow-y-auto overscroll-contain"
        style={{ paddingLeft: 'max(12px, env(safe-area-inset-left, 0px))', paddingRight: 'max(12px, env(safe-area-inset-right, 0px))', paddingTop: 10, paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
