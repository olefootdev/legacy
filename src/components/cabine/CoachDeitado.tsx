/**
 * O COACH NO CELULAR DEITADO (pedido do fundador, 10/12).
 *
 * No PC o coach mora no rodapé da cabine (lg+). No celular a cabine não cabe;
 * mas com o celular na horizontal sobra largura: o coach ganha uma coluna à
 * direita, sempre (fora da partida). Só aparece na variante `deitado`
 * (src/index.css): tela na horizontal, abaixo de 1024 px de largura e baixa.
 */
import { CoachRodape } from './CoachRodape';
import { L } from '@/i18n/L';

export function CoachDeitado({ contratosVencidos, propostas }: { contratosVencidos: number; propostas: number }) {
  return (
    <aside
      aria-label={L('Coach', 'Coach')}
      className="rua-grao fixed bottom-0 right-0 top-0 z-40 hidden w-[280px] flex-col border-l-2 border-linha bg-concreto pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] deitado:flex"
    >
      <CoachRodape contratosVencidos={contratosVencidos} propostas={propostas} coluna />
    </aside>
  );
}
