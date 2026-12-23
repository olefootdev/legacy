/** DEV — a disputa de pênaltis na TELA DEITADA (o que a partida mostra no empate). /dev/disputa */
import { PenaltyShootout } from '@/components/matchquick/PenaltyShootout';
import { TelaDeitada } from '@/partidaViva/TelaDeitada';
import type { ShootoutKicker } from '@/match/quickEngaged/penaltyShootout';

const nomes = ['Caio', 'Pedro', 'Lucas', 'Rafa', 'Davi', 'Enzo', 'Theo'];
const batedores = (lado: string): ShootoutKicker[] => nomes.map((n, i) => ({
  id: `${lado}${i}`, name: `${n} ${lado === 'c' ? 'Silva' : 'Souza'}`, pos: ['ATA', 'MEI', 'PE', 'PD', 'VOL', 'ZAG', 'LD'][i]!,
  finalizacao: 85 - i * 5, fisico: 70 + i, confianca: 60 + i * 3, fatigue: 30 + i * 9,
}));

export default function DisputaPreview() {
  const semente = new URLSearchParams(window.location.search).get('s') ?? 'disputa';
  return (
    <TelaDeitada>
      <div className="mx-auto flex min-h-full w-full max-w-[1100px] items-center">
        <PenaltyShootout
          setup={{ homeKickers: batedores('c'), awayKickers: batedores('f'), homeKeeper: { id: 'g1', name: 'Goleiro', marcacao: 70, confianca: 60, fisico: 70, fatigue: 40 }, awayKeeper: { id: 'g2', name: 'Goleiro 2', marcacao: 68, confianca: 60, fisico: 70, fatigue: 40 } }}
          seed={semente}
          homeName="OLE"
          awayName="RIV"
          onDone={() => undefined}
        />
      </div>
    </TelaDeitada>
  );
}
