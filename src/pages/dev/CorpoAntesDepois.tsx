/** /dev/corpo — O CORPO DO ATLETA, antes × depois ao vivo (só DEV). Plano: docs/PLANO-CORPO-ATLETA.md. ?v=<vista>&so=<jogador> */
import { useState, type CSSProperties } from 'react';

const VISTAS: { id: string; etapa: string; nome: string; url: string; oque: string }[] = [
  { id: 'corpo', etapa: '2', nome: 'Corpo inteiro', url: 'cam=corpo', oque: 'Cintura, peito e ombros de atleta.' },
  { id: 'costas', etapa: '2', nome: 'Costas', url: 'cam=corpo&ang=3.14', oque: 'Costas em V.' },
  { id: 'perfil', etapa: '2', nome: 'Perfil', url: 'cam=corpo&ang=1.57', oque: 'Peito à frente, cintura recolhida.' },
  { id: 'joelho', etapa: '1', nome: 'Joelho', url: 'cam=corpo&alvo=LeftLeg&d=1.05&a=.05&dy=.06&ang=.25', oque: 'Patela e músculo da coxa em volume, sem o pedaço de meia pintado na pele.' },
  { id: 'braco', etapa: '1', nome: 'Braço', url: 'cam=corpo&alvo=LeftForeArm&d=1.15&a=.05&ang=.5', oque: 'Veia, poro e pelo; a manga encosta no braço.' },
  { id: 'corre', etapa: '3', nome: 'Correndo', url: 'cam=corpo&clip=corrida&ang=1.2', oque: 'Joelho e coxa mudam de forma a cada passada.' },
  { id: 'chute', etapa: '3', nome: 'Chutando', url: 'cam=corpo&clip=chute&ang=.9', oque: 'O calção abre com a perna.' },
  { id: 'barra', etapa: '4', nome: 'Camisa e calção', url: 'cam=corpo&alvo=Hips&d=1.2&a=.05&ang=.2', oque: 'Bainha com espessura e dobra que segue a pose.' },
  { id: 'pe', etapa: '5', nome: 'Chuteira', url: 'cam=corpo&alvo=LeftFoot&d=.85&a=.22&ang=1.1', oque: 'O Ó do Olefoot no lugar do símbolo de terceiro.' },
  { id: 'veloz', etapa: '5', nome: 'Chuteira veloz', url: 'cam=corpo&alvo=LeftFoot&d=.85&a=.22&ang=1.1&modelo=veloz&chuteira=e5452c', oque: 'Segundo modelo.' },
  { id: 'controle', etapa: '5', nome: 'Chuteira controle', url: 'cam=corpo&alvo=LeftFoot&d=.85&a=.3&ang=.4&modelo=controle&chuteira=2f7fe0', oque: 'Terceiro modelo, com nervuras no peito do pé.' },
  { id: 'suor', etapa: '6', nome: 'Fim de jogo', url: 'cam=corpo&suor=1&sujo=.8', oque: 'Suor, camisa molhada, barro e grama.' },
  { id: 'suorJoelho', etapa: '6', nome: 'Joelho no fim', url: 'cam=corpo&suor=1&sujo=.8&alvo=LeftLeg&d=1.05&ang=.25&a=.05', oque: 'Gota de suor e barro de carrinho.' },
  { id: 'manga', etapa: '4', nome: 'Manga térmica', url: 'cam=corpo&ang=.5&manga=15161a&fita=2', oque: 'Manga térmica: alguns jogadores usam.' },
];
const GENTE = [['900', 'Lugano'], ['019', 'Joel (magro)'], ['008', 'Adriano (robusto)'], ['006', 'Augusto (atlético)'], ['032', 'Murilo (goleiro)'], ['050', 'Zimbabwe (goleiro)']] as const;
const PARTIDA = '/dev/partida-inteira?escalar=900:home-2&seguir=home-2&visao=cabine&seed=lugano1&foco=corpo';

export default function CorpoAntesDepois() {
  const q = new URLSearchParams(window.location.search);
  const [v, setV] = useState(Math.max(0, VISTAS.findIndex((x) => x.id === q.get('v'))));
  const [so, setSo] = useState(q.get('so') ?? '900');
  const vista = VISTAS[v]!, base = `/dev/digital?so=${so}&limpo=1&foto=0&${vista.url}`;
  const b = (on: boolean): CSSProperties => ({ background: on ? '#f2c61e' : '#1b1e25', color: on ? '#111' : '#e8e6df', border: 0, padding: '8px 12px', font: '600 14px system-ui', cursor: 'pointer', borderRadius: 4 });
  const quadro = (nome: string, url: string) => (
    <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', minHeight: 320 }}>
      <strong style={{ padding: '6px 0' }}>{nome}</strong>
      <iframe key={url} src={url} title={nome} style={{ flex: 1, border: 0, background: '#07090d', width: '100%' }} />
    </div>
  );
  return (
    <div style={{ minHeight: '100dvh', background: '#0c0e12', color: '#f1efe8', font: '15px/1.4 system-ui', padding: 16, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {GENTE.map(([id, n]) => <button key={id} style={b(so === id)} onClick={() => setSo(id)}>{n}</button>)}
        <a href={PARTIDA} target="_blank" rel="noreferrer" style={{ ...b(false), textDecoration: 'none', marginLeft: 'auto' }}>Ver na partida</a>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {VISTAS.map((x, i) => <button key={x.id} style={b(i === v)} onClick={() => setV(i)}>{x.nome}</button>)}
      </div>
      <div>Etapa {vista.etapa}: {vista.oque} <span style={{ opacity: 0.7 }}>Cada troca leva uns 10 segundos para carregar.</span></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, flex: 1 }}>
        {quadro('Antes', `${base}&corpo=0`)}
        {quadro('Depois', base)}
      </div>
    </div>
  );
}
