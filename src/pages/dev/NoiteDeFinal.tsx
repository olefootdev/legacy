/**
 * /dev/noite — NOITE DE FINAL (docs/PLANO-OLEFOOT-UNREAL.md, Fase 1, só em DEV).
 *
 * A noite inteira no 3D, com os Genesis em campo (os 22 do laboratório, no corpo JOHN, uniforme com tecido):
 *   1. a câmera vem de fora do estádio (cidade, fachada OLEFOOT acesa), passa pela cobertura e desce ao túnel;
 *   2. os times saem do túnel em fila e abrem na linha (fogos, fumaça, papel picado);
 *   3. o hino (5 s): mão no peito, torcida de pé com cachecol, mosaico OLEFOOT na norte;
 *   4. cada um vai pro seu lugar, apito, e a partida começa no 3D — o gol real dos 31' (golReal.json), com a
 *      escolha do manager (fundo desfocado) e a festa do gol.
 * Clima: noite · entardecer · chuva. `?anim=10` = 10 corpos animados (padrão 22), `?pular=1` = sem a entrada,
 * `?t=22` = começa a cerimônia no segundo 22, `?clima=chuva`.
 */
import { useEffect, useRef, useState } from 'react';
import { Coreografo, DT } from '@/partidaViva/coreografo';
import { montarFichas } from '@/partidaViva/escalacao';
import type { QuadroAoVivo } from '@/partidaViva/tipos';
import type { CadeiaDeLance } from '@/match/quickPlanTypes';
import { Palco3D, type Medidas } from '@/partida3d/palco3d';
import { CLIMAS, type Clima } from '@/partida3d/clima3d';
import { Cerimonia3D, TEMPOS, type FaseDaCerimonia } from '@/partida3d/cerimonia3d';
import { criarSomDaNoite, type SomDaNoite } from '@/partida3d/somDaNoite';
import type { Pose } from '@/partida3d/diretor3d';
import * as THREE from 'three';
import { DIGITAL_LIGADO, NOMES_DO_LAB, desligarDigitais, ligarDigitaisDoLab } from './digitaisDoLab';
import golReal from '@/partida3d/golReal.json';

interface JogadorDoFixture { id: string; nome: string; pos: string }
const fixture = golReal as unknown as { seed: string; casa: JogadorDoFixture[]; fora: JogadorDoFixture[]; lance: { minute: number; actor_id: string; actor_name: string; xg: number; cadeia: CadeiaDeLance } };
const nomeDe = (id: string, nome: string) => (DIGITAL_LIGADO ? NOMES_DO_LAB[id] ?? nome : nome);
const CICLO_S = 19;
const GOL_EM_S = 2.5;
const Q = new URLSearchParams(window.location.search);
const ANIMADOS = Number(Q.get('anim') ?? 22);
const CORES = {
  home: { camisa: '#f2c61e', camisa2: '#15161a', padrao: 'listras' as const, calcao: '#15161a' },
  away: { camisa: '#1f4fbf', calcao: '#f4f1ea' },
};
const OPCOES = ['Chutar colocado', 'Encher o pé', 'Tocar pro lado'];
const ROTULO: Record<FaseDaCerimonia | 'jogo', string> = { chegada: 'Chegada ao estádio', entrada: 'Entrada dos times', hino: 'Hino', posicoes: 'Posições', fim: 'Ao vivo', jogo: 'Ao vivo' };

function novoCoreografo(): Coreografo {
  const entrada = (l: JogadorDoFixture[]) => l.map((j) => ({ id: j.id, nome: nomeDe(j.id, j.nome), pos: j.pos, fadiga: 15, velocidade: 72 }));
  return new Coreografo([...montarFichas('home', entrada(fixture.casa)), ...montarFichas('away', entrada(fixture.fora))], '4-3-3', '4-3-3', fixture.seed, false);
}
function quadroDoGol(): QuadroAoVivo {
  const l = fixture.lance;
  return { minuto: l.minute, fase: 'celebration', placarCasa: 1, placarFora: 0, momento: 58, lance: null, gol: { chave: `${l.minute}|gol|${l.actor_id}`, nome: nomeDe(l.actor_id, l.actor_name), lado: 'home', actorId: l.actor_id, cadeia: l.cadeia, xg: l.xg }, narracao: [] };
}

export default function NoiteDeFinal() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => { void ligarDigitaisDoLab().then(() => setPronto(true)); return desligarDigitais; }, []);
  return pronto ? <Noite /> : <div style={{ position: 'fixed', inset: 0, background: '#07090f' }} />;
}

function Noite() {
  const host = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<Palco3D | null>(null);
  const somRef = useRef<SomDaNoite | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [comecou, setComecou] = useState(false);
  const [fase, setFase] = useState<FaseDaCerimonia | 'jogo'>('chegada');
  const [clima, setClima] = useState<Clima>((Q.get('clima') as Clima) ?? 'noite');
  const [med, setMed] = useState<Medidas | null>(null);
  const [decidindo, setDecidindo] = useState<string | null>(null);
  const [placar, setPlacar] = useState(0);
  /** Pedido de (re)começar a entrada: muda o número e o laço recomeça. */
  const [rodada, setRodada] = useState(0);
  const comecouRef = useRef(false);
  comecouRef.current = comecou;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const palco = new Palco3D(el, CORES, ANIMADOS);
    palcoRef.current = palco;
    palco.clima.aplicar(clima);
    (window as unknown as { __noite?: unknown }).__noite = { palco, THREE };
    const espera = window.setInterval(() => { if (palco.prontoPraCena) { setCarregado(true); window.clearInterval(espera); } }, 250);
    const onResize = () => palco.redimensionar();
    window.addEventListener('resize', onResize);
    const medidor = window.setInterval(() => setMed(palco.medidas()), 500);
    return () => { window.clearInterval(espera); window.clearInterval(medidor); window.removeEventListener('resize', onResize); palco.destruir(); palcoRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { palcoRef.current?.clima.aplicar(clima); }, [clima]);

  // O laço: cerimônia (câmera do roteiro) → partida (diretor de TV).
  useEffect(() => {
    const palco = palcoRef.current;
    if (!palco || !carregado) return;
    let co = novoCoreografo();
    const pular = Q.get('pular') === '1' && rodada === 0;
    let cer: Cerimonia3D | null = pular ? null : new Cerimonia3D(co.quadro(0), palco.estadio.entorno.tunel);
    // (?t=22 começa a cerimônia naquele segundo — pra conferir uma parte sem esperar)
    let t = rodada === 0 ? Number(Q.get('t') ?? 0) : 0, marco = 0, golEnviado = false, decidiu = false, acumulado = 0, raf = 0, antes = performance.now();
    const pose: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 40 };
    let faseAntes: string = '';
    const mudarFase = (f: FaseDaCerimonia | 'jogo') => { if (f !== faseAntes) { faseAntes = f; setFase(f); } };
    if (!cer) { palco.diretor.reiniciar(); mudarFase('jogo'); }

    const loop = (agora: number) => {
      const bruto = (agora - antes) / 1000;
      const real = Math.min(0.1, bruto);
      antes = agora;
      if (cer) {
        // a cerimônia só anda depois do clique em "Entrar no estádio" (o som precisa do clique)
        // Onda 1: o relógio da cerimônia é o tempo de verdade (o hino e os fogos têm som) — com o teto de 0,1 s por
        // quadro, abaixo de 10 fps a entrada ia em câmera lenta (85 s em vez de 36). Só uma pausa longa (aba escondida)
        // não conta inteira.
        if (comecouRef.current) t += Math.min(0.5, bruto);
        const som = somRef.current;
        while (marco < cer.marcos.length && t >= cer.marcos[marco]!.em) {
          const m = cer.marcos[marco++]!.nome;
          if (m === 'fogos') { palco.festa.abertura(); palco.estadio.entorno.realce = 1; for (let k = 0; k < 8; k++) window.setTimeout(() => som?.fogos(), 250 * k + 200); som?.torcida(0.55); }
          if (m === 'hino') { if (palco.mixamo) palco.mixamo.hino = true; palco.estadio.hino(true); palco.estadio.tifo(true); palco.festa.hino(); som?.hino(); som?.torcida(0.35); }
          if (m === 'fimDoHino') { if (palco.mixamo) palco.mixamo.hino = false; palco.estadio.hino(false); som?.torcida(0.9); window.setTimeout(() => palco.estadio.tifo(false), 2500); }
          if (m === 'apito') { som?.apito(); palco.estadio.entorno.realce = 0; som?.torcida(0.5); }
        }
        if (t >= TEMPOS.entrada && t < TEMPOS.entrada + 0.2) som?.torcida(1);
        // Onda 3: a boca do túnel acesa e soltando fumaça enquanto as filas saem (antes: boca preta, sem momento)
        const ent = palco.estadio.entorno;
        ent.tunelLuz = t > TEMPOS.entrada - 1.5 && t < TEMPOS.entrada + 13 ? 1 : 0;
        if (t > TEMPOS.entrada - 1 && t < TEMPOS.entrada + 7 && Math.floor(t * 1.4) !== Math.floor((t - real) * 1.4)) {
          palco.festa.fumacaEm(ent.tunel.x + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 0.8, ent.tunel.z + 1.2 + Math.random() * 1.5, new THREE.Color(0xd9dde4), 2, 1.2);
        }
        const f = cer.fase(t);
        mudarFase(f);
        if (f === 'fim') {
          cer = null;
          palco.diretor.reiniciar();
          antes = performance.now();
        } else {
          palco.desenharLivre(cer.quadro(t), cer.camera(t, pose), real, { bola: cer.bolaVisivel(t), nevoa: cer.nevoaAberta(t) });
          raf = requestAnimationFrame(loop);
          return;
        }
      }
      mudarFase('jogo');
      acumulado += real * co.escalaDoTempo() * palco.diretor.escala();
      let guarda = 0;
      while (acumulado >= DT && guarda++ < 50) {
        co.passo();
        acumulado -= DT;
        if (co.consumirCongelamento()) { palco.diretor.golEntrou(co.quadro(1)); setPlacar((p) => p + 1); somRef.current?.torcida(1); window.setTimeout(() => somRef.current?.torcida(0.5), 6000); for (let k = 0; k < 6; k++) window.setTimeout(() => somRef.current?.fogos(), 400 + 300 * k); }
        co.consumirSons();
        co.consumirSkills();
        if (!golEnviado && co.t >= GOL_EM_S) { co.receber(quadroDoGol()); golEnviado = true; }
        if (co.t >= CICLO_S) { co = novoCoreografo(); golEnviado = false; decidiu = false; acumulado = 0; }
        if (!decidiu && golEnviado && co.dono?.f.id === fixture.lance.actor_id) {
          decidiu = true;
          palco.diretor.congelar(fixture.lance.actor_id);
          setDecidindo(nomeDe(fixture.lance.actor_id, fixture.lance.actor_name));
          break;
        }
        if (palco.diretor.escala() === 0) break;
      }
      palco.desenhar(co.quadro(acumulado / DT), real, co.t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); if (palco.mixamo) palco.mixamo.hino = false; palco.estadio.hino(false); palco.estadio.tifo(false); };
  }, [carregado, rodada]);

  const entrar = () => {
    if (!somRef.current) somRef.current = criarSomDaNoite();
    somRef.current?.torcida(0.25);
    setComecou(true);
  };
  const deNovo = () => { setPlacar(0); setDecidindo(null); palcoRef.current?.diretor.soltar(); setRodada((r) => r + 1); if (!somRef.current) somRef.current = criarSomDaNoite(); setComecou(true); };
  const escolher = () => { palcoRef.current?.diretor.soltar(); setDecidindo(null); };
  useEffect(() => () => somRef.current?.parar(), []);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#07090f', color: '#f4f1ea', fontFamily: 'Inter, system-ui, sans-serif', overflow: 'hidden' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />

      {/* faixa de cinema na cerimônia */}
      {comecou && fase !== 'jogo' && fase !== 'fim' && (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '7vh', background: '#000', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '7vh', background: '#000', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', left: '4vw', bottom: '9vh', pointerEvents: 'none', textShadow: '0 2px 12px rgba(0,0,0,.8)' }}>
            <div style={{ font: '700 11px Inter, system-ui', letterSpacing: 3, color: '#d8b25a' }}>OLEFOOT · NOITE DE FINAL</div>
            <div style={{ font: '900 28px Oswald, Inter, system-ui', letterSpacing: 1, textTransform: 'uppercase' }}>{ROTULO[fase]}</div>
          </div>
        </>
      )}

      {/* placar no jogo */}
      {fase === 'jogo' && (
        <div style={{ position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 0, font: '800 15px Inter, system-ui', boxShadow: '0 4px 20px rgba(0,0,0,.4)' }}>
          <span style={{ background: '#f2c61e', color: '#15161a', padding: '6px 12px' }}>OLE</span>
          <span style={{ background: '#15161a', padding: '6px 14px' }}>{placar} – 0</span>
          <span style={{ background: '#1f4fbf', padding: '6px 12px' }}>VIS</span>
          <span style={{ background: 'rgba(0,0,0,.6)', padding: '6px 10px', fontWeight: 600 }}>{fixture.lance.minute}'</span>
        </div>
      )}

      {/* controles */}
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {/* Foco do fundador (06/12): só a NOITE. Entardecer e chuva ficam no código, fora da tela (`?clima=` ainda liga). */}
        {Q.get('clima') && CLIMAS.map((c) => <button key={c} onClick={() => setClima(c)} style={botao(clima === c)}>{c === 'noite' ? 'Noite' : c === 'entardecer' ? 'Entardecer' : 'Chuva'}</button>)}
        {comecou && <button onClick={deNovo} style={botao(false)}>Ver a entrada de novo</button>}
      </div>
      {med && med.fps > 0 && (
        <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,.5)', padding: '6px 10px', borderRadius: 6, font: '600 11px Inter, system-ui', opacity: 0.85 }}>
          {med.fps.toFixed(0)} fps · {med.drawCalls} draw calls · {(med.triangulos / 1000).toFixed(0)}k tri · {ANIMADOS} corpos · {med.nivel}
        </div>
      )}

      {/* tela de entrada */}
      {!comecou && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, background: 'radial-gradient(ellipse at center, rgba(7,9,15,.35), rgba(7,9,15,.92))' }}>
          <div style={{ font: '700 12px Inter, system-ui', letterSpacing: 5, color: '#d8b25a' }}>OLEFOOT</div>
          <div style={{ font: '900 54px Oswald, Inter, system-ui', letterSpacing: 2 }}>NOITE DE FINAL</div>
          <div style={{ opacity: 0.75, fontSize: 14 }}>Olefoot × Visitante · com som</div>
          <button disabled={!carregado} onClick={entrar} style={{ ...botao(true), padding: '14px 26px', fontSize: 16, opacity: carregado ? 1 : 0.5 }}>
            {carregado ? 'Entrar no estádio' : 'Carregando os jogadores…'}
          </button>
        </div>
      )}

      {decidindo && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ background: 'rgba(0,0,0,.7)', padding: '6px 14px', borderRadius: 6, font: '800 15px Inter, system-ui', letterSpacing: 0.5 }}>A BOLA CHEGOU EM {decidindo.toUpperCase()} — E AGORA?</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {OPCOES.map((o) => <button key={o} onClick={escolher} style={{ ...botao(true), padding: '10px 16px', fontSize: 14 }}>{o}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}

const botao = (on: boolean): React.CSSProperties => ({
  background: on ? '#d8b25a' : 'rgba(0,0,0,.55)', color: on ? '#111' : '#f4f1ea', border: '1px solid rgba(255,255,255,.15)', borderRadius: 6, padding: '7px 10px', font: '600 12px Inter, system-ui, sans-serif', cursor: 'pointer',
});
