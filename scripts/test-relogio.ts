/** O RELÓGIO ÚNICO (relogio.ts): o minuto e o campo andam juntos em qualquer velocidade; lance 3D é sempre 1×.   npm run test:relogio */
import { acelerarAte, noLance3D, RelogioDaPartida, velocidadeDaHora, type Velocidade } from '../src/partidaViva/relogio';
import { Coreografo } from '../src/partidaViva/coreografo';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
let ok = 0, ruim = 0;
const t = (nome: string, passou: boolean, extra = '') => { if (passou) ok++; else { ruim++; console.error('✗', nome, extra); } };
const Q = (x: object) => ({ minuto: 10, fase: 'playing', lance: null, gol: null, decisao: null, aVista: null, ...x }) as unknown as QuadroAoVivo;
const M = new Set(['10|shot_home|a1']);

// 1. 60 esperas de 1,1 s de jogo, em qualquer velocidade e taxa de quadro: o mesmo tempo de JOGO, tela ÷ velocidade.
for (const fps of [60, 30, 12]) for (const v of [1, 2, 4] as Velocidade[]) {
  const r = new RelogioDaPartida(); let min = 0, tela = 0, jogo = 0;
  const passo = () => { min++; if (min < 60) r.agendar(1100, passo); };
  r.agendar(1100, passo);
  while (min < 60 && tela < 600) { tela += 1 / fps; jogo += v / fps; r.andar((v * 1000) / fps); }
  // (o disparo cai no quadro: até um quadro de erro no total, mais o que passa do teto de sobra em fps baixo)
  const tol = fps >= 30 ? 0.06 : 0.25;
  t(`${v}× a ${fps} fps: jogo por minuto`, Math.abs(jogo / 60 - 1.1) / 1.1 < tol, (jogo / 60).toFixed(3));
  t(`${v}× a ${fps} fps: tela dividida por ${v}`, Math.abs((tela * v) / 66 - 1) < tol, tela.toFixed(1));
}
// 2. Trocar a velocidade NO MEIO da espera vale na hora; parado, câmera lenta e NaN não andam o que não devem.
{
  const r = new RelogioDaPartida(); let n = 0; r.agendar(1000, () => n++);
  r.andar(400); r.andar(0); r.andar(NaN); r.andar(-50); t('parado/NaN/negativo não andam', r.restante === 600);
  r.andar(4 * 100); t('a troca pra 4× vale na espera em andamento', r.restante === 200);
  r.andar(0.18 * 1000); t('câmera lenta anda 0,18', n === 0 && Math.round(r.restante!) === 20);
  r.andar(20); t('dispara uma vez só', n === 1 && !r.pendente); r.andar(9999); t('não repete', n === 1);
  r.agendar(10, () => n++); r.cancelar(); r.andar(9999); t('cancelada não dispara', n === 1);
  r.agendar(10, () => { n += 10; }); r.agendar(10, () => n++); r.andar(10); t('a nova substitui a anterior', n === 2);
  t('campo nunca bateu = sem campo', r.semCampo(5000)); r.bater(5000); t('batida viva', !r.semCampo(6000)); t('batida morta', r.semCampo(7000));
}
// 3. Um quadro lento não engole dois minutos (a tela precisa ver cada passo).
{ const r = new RelogioDaPartida(); let n = 0; const p = () => { n++; r.agendar(100, p); }; r.agendar(100, p); r.andar(1000); t('um disparo por quadro', n === 1); t('sobra limitada', r.restante! >= 40); }
// 4. Quem vale 1×.
const v = (q: QuadroAoVivo | null, o: object = {}) => velocidadeDaHora({ escolhida: 4, quadro: q, momentos: M, momentoNaTela: false, ...o });
const lance = (x: object) => ({ minute: 10, kind: 'shot_home', actor_id: 'zz', ...x });
t('jogo corrido = a escolhida', v(Q({})) === 4);
t('lance comum = a escolhida', v(Q({ lance: lance({}) })) === 4);
t('extra 3D = 1×', v(Q({ lance: lance({ actor_id: 'a1' }) })) === 1);
t('lance que pode virar gol = 1×', v(Q({ lance: lance({ decisivo: {} }) })) === 1);
t('pênalti = 1×', v(Q({ lance: lance({ penalti: {} }) })) === 1);
t('gol = 1×', v(Q({ gol: {} })) === 1);
for (const tipo of ['decisivo', 'penalti', 'reacao', 'lesao', 'expulsao']) t(`decisão ${tipo} = 1×`, v(Q({ decisao: { tipo } })) === 1);
t('leitura do Analista não para o jogo', v(Q({ decisao: { tipo: 'analista' } })) === 4);
t('anúncio do extra já é 1×', v(Q({ aVista: { chave: '10-shot_home-a1' } })) === 1);
t('anúncio do gol já é 1×', v(Q({ aVista: { chave: 'x', gol: true } })) === 1);
t('lance do minuto SEGUINTE ainda não', v(Q({ aVista: { chave: '10-shot_home-a1', cedo: true } })) === 4);
t('momento na tela = 1×', v(Q({}), { momentoNaTela: true }) === 1);
t('sem 3D: o gol em 2D não muda a escolha', v(Q({ lance: lance({ decisivo: {} }) }), { momentos: null }) === 4);
t('filme: decisão gravada não segura', v(Q({ decisao: { tipo: 'reacao' } }), { noFilme: true }) === 4);
t('1× escolhido é 1×', velocidadeDaHora({ escolhida: 1, quadro: Q({}), momentos: M, momentoNaTela: false }) === 1);
t('sem quadro', !noLance3D(null, M) && v(null) === 4);
// 5. A rampa: freia na hora, volta em ~0,7 s, nunca passa.
t('freia na hora', acelerarAte(4, 1, 0.016) === 1);
{ let a = 1, s = 0; while (a < 4 && s < 3) { a = acelerarAte(a, 4, 1 / 60); s += 1 / 60; t('não passa', a <= 4); } t('volta em até 0,8 s', s > 0.3 && s < 0.8, s.toFixed(2)); }
// 6. Todo gol acaba em festa (é ela que devolve o jogo): gol de pênalti sem autor conhecido parava a partida 30 s.
for (const autor of [undefined, 'h9', 'sumiu']) {
  const slots = ['gol', 'zag1', 'zag2', 'le', 'ld', 'vol', 'mc1', 'mc2', 'pe', 'pd', 'ata'];
  const fichas = (['home', 'away'] as const).flatMap((lado) => slots.map((slot, i) => ({ id: `${lado[0]}${i}`, nome: `${lado}${i}`, iniciais: 'X', lado, slot, rosto: null, fadiga: 10, velocidade: 70 })));
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', 'relogio', false);
  for (let i = 0; i < 30; i++) co.passo();
  co.receber(Q({ fase: 'celebration', placarCasa: 1, placarFora: 0, momento: 50, narracao: [], gol: { chave: 'pen-1', nome: 'X', lado: 'home', actorId: autor, xg: 0.76, cadeia: { inicio: { x: 94, z: 34 }, finalizacao: 'cobranca', acoes: [{ t: 'cobranca', de: 'h9', para: null, x: 104.5, z: 34 }] } } }));
  let s = 0; while (!co.festa && s < 12) { co.passo(); s += 0.1; }
  t(`gol de pênalti (autor ${autor}) vira festa`, !!co.festa, s.toFixed(1));
}
console.log(ruim ? `✗ relógio: ${ruim} falhas, ${ok} ok` : `✓ relógio: ${ok} verificações`);
process.exit(ruim ? 1 : 0);
