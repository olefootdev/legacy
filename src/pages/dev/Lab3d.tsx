/**
 * /dev/3d — MOMENTOS 3D, Fase 0 (só em DEV): um gol REAL do motor Python
 * (decisivo, cadeia de 6 ações — src/partida3d/golReal.json) encenado pelo
 * coreógrafo da Partida Viva e desenhado em 3D. Mede fps no aparelho.
 * Portão: ≥ 30 fps estáveis no celular → segue pra Fase 1.
 */
import { useEffect, useRef, useState } from 'react';
import { Coreografo, DT } from '@/partidaViva/coreografo';
import { montarFichas } from '@/partidaViva/escalacao';
import type { QuadroAoVivo } from '@/partidaViva/tipos';
import type { CadeiaDeLance } from '@/match/quickPlanTypes';
import { Palco3D, type Medidas, type ModoCamera } from '@/partida3d/palco3d';
import { desligarDigitais, ligarDigitaisDoLab } from './digitaisDoLab';
import golReal from '@/partida3d/golReal.json';

interface JogadorDoFixture { id: string; nome: string; pos: string }
const fixture = golReal as unknown as {
  seed: string;
  casa: JogadorDoFixture[];
  fora: JogadorDoFixture[];
  lance: { minute: number; actor_id: string; actor_name: string; xg: number; cadeia: CadeiaDeLance };
};

/** Quanto tempo o gol fica em cena antes de recomeçar o lance (s de jogo). */
const CICLO_S = 19;
const GOL_EM_S = 2.5;

function novoCoreografo(): Coreografo {
  const entrada = (l: JogadorDoFixture[]) => l.map((j) => ({ id: j.id, nome: j.nome, pos: j.pos, fadiga: 15, velocidade: 72 }));
  const fichas = [...montarFichas('home', entrada(fixture.casa)), ...montarFichas('away', entrada(fixture.fora))];
  return new Coreografo(fichas, '4-3-3', '4-3-3', fixture.seed, false);
}

function quadroDoGol(): QuadroAoVivo {
  const l = fixture.lance;
  return {
    minuto: l.minute,
    fase: 'celebration',
    placarCasa: 1,
    placarFora: 0,
    momento: 58,
    lance: null,
    gol: { chave: `${l.minute}|gol|${l.actor_id}`, nome: l.actor_name, lado: 'home', actorId: l.actor_id, cadeia: l.cadeia, xg: l.xg },
    narracao: [],
  };
}

const CAMERAS: { id: ModoCamera; rotulo: string }[] = [
  { id: 'auto', rotulo: 'Diretor' },
  { id: 'tv', rotulo: 'TV' },
  { id: 'gol', rotulo: 'Atrás do gol' },
  { id: 'segue', rotulo: 'Segue' },
  { id: 'close', rotulo: 'Close' },
  { id: 'orbita', rotulo: 'Órbita' },
];

/** Prévia da Fase 4: as opções aparecem; aqui o desfecho é sempre o gol do plano (o servidor decide). */
const OPCOES = ['Chutar colocado', 'Encher o pé', 'Tocar pro lado'];

export default function Lab3d() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => { void ligarDigitaisDoLab().then(() => setPronto(true)); return desligarDigitais; }, []);
  return pronto ? <Cena3d /> : null;
}

function Cena3d() {
  const host = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<Palco3D | null>(null);
  const [cam, setCam] = useState<ModoCamera>('auto');
  const [med, setMed] = useState<Medidas | null>(null);
  const [pr, setPr] = useState(() => Math.min(window.devicePixelRatio, 2));
  /** Quantos jogadores com movimento captado (Mixamo); o resto usa o corpo leve. */
  const [nAnim, setNAnim] = useState(10);
  /** Congelar na hora da decisão (quando a bola chega em quem vai chutar). */
  const [comDecisao, setComDecisao] = useState(true);
  const comDecisaoRef = useRef(comDecisao);
  comDecisaoRef.current = comDecisao;
  const [decidindo, setDecidindo] = useState<string | null>(null);
  const [plano, setPlano] = useState('');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const palco = new Palco3D(el, {
      home: { camisa: '#e9e4d8', calcao: '#c8102e' },
      away: { camisa: '#1f4fbf', calcao: '#ffffff' },
    }, nAnim);
    palco.modo = cam;
    palco.definirPixelRatio(pr);
    palcoRef.current = palco;
    (window as unknown as { __palco?: unknown }).__palco = palco;
    let co = novoCoreografo();
    let golEnviado = false;
    let decidiu = false;
    let raf = 0;
    let antes = performance.now();
    let acumulado = 0;
    const loop = (agora: number) => {
      const real = Math.min(0.1, (agora - antes) / 1000);
      antes = agora;
      acumulado += real * co.escalaDoTempo() * palco.diretor.escala();
      let guarda = 0;
      while (acumulado >= DT && guarda++ < 50) {
        co.passo();
        acumulado -= DT;
        if (co.consumirCongelamento()) palco.diretor.golEntrou(co.quadro(1));
        co.consumirSons();
        co.consumirSkills();
        if (!golEnviado && co.t >= GOL_EM_S) { co.receber(quadroDoGol()); golEnviado = true; }
        if (co.t >= CICLO_S) { co = novoCoreografo(); golEnviado = false; decidiu = false; acumulado = 0; }
        // A bola chegou em quem vai chutar: o jogo para e o manager decide.
        if (!decidiu && comDecisaoRef.current && golEnviado && co.dono?.f.id === fixture.lance.actor_id) {
          decidiu = true;
          palco.diretor.congelar(fixture.lance.actor_id);
          setDecidindo(fixture.lance.actor_name);
          break;
        }
        if (palco.diretor.escala() === 0) break;
      }
      palco.desenhar(co.quadro(acumulado / DT), real, co.t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onResize = () => palco.redimensionar();
    window.addEventListener('resize', onResize);
    const medidor = window.setInterval(() => { setMed(palco.medidas()); setPlano(palco.diretor.plano); }, 500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(medidor);
      window.removeEventListener('resize', onResize);
      palco.destruir();
      palcoRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nAnim]);

  useEffect(() => { if (palcoRef.current) palcoRef.current.modo = cam; }, [cam]);
  useEffect(() => { palcoRef.current?.definirPixelRatio(pr); }, [pr]);

  const escolher = () => { palcoRef.current?.diretor.soltar(); setDecidindo(null); };
  const ok = med && med.p10 >= 30;
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0a0d14', color: '#f4f1ea', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', top: 12, left: 12, right: 12, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', pointerEvents: 'none' }}>
        <div style={{ background: 'rgba(0,0,0,.55)', padding: '8px 12px', borderRadius: 6, fontSize: 12, lineHeight: 1.5 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>3D · Fase 3 — gol real {fixture.lance.minute}' ({fixture.lance.cadeia.acoes.map((a) => a.t).join(' → ')})</div>
          {med && med.fps > 0 && (
            <div>
              <b style={{ color: ok ? '#6ee07a' : '#ff7a6b' }}>{med.fps.toFixed(0)} fps</b> · p10 {med.p10.toFixed(0)} · {med.drawCalls} draw calls · {(med.triangulos / 1000).toFixed(0)}k tri · pr {med.pixelRatio.toFixed(1)}
            </div>
          )}
          {plano && <div style={{ opacity: 0.75 }}>plano: {plano}</div>}
        </div>
        <div style={{ display: 'flex', gap: 6, pointerEvents: 'auto', flexWrap: 'wrap' }}>
          {CAMERAS.map((c) => (
            <button key={c.id} onClick={() => setCam(c.id)} style={botao(cam === c.id)}>{c.rotulo}</button>
          ))}
          <button onClick={() => palcoRef.current?.diretor.repetir()} style={botao(false)}>Repetir</button>
          <button onClick={() => setComDecisao((v) => !v)} style={botao(comDecisao)}>Decisão</button>
          {[0, 10, 22].map((v) => (
            <button key={`a${v}`} onClick={() => setNAnim(v)} style={botao(nAnim === v)}>{v === 0 ? 'Leves' : `${v} anim.`}</button>
          ))}
          {[1, 1.5, 2].map((v) => (
            <button key={v} onClick={() => setPr(v)} style={botao(pr === v)}>{v}×</button>
          ))}
        </div>
      </div>
      {decidindo && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ background: 'rgba(0,0,0,.7)', padding: '6px 14px', borderRadius: 6, font: '800 15px Inter, system-ui, sans-serif', letterSpacing: 0.5 }}>
            A BOLA CHEGOU EM {decidindo.toUpperCase()} — E AGORA?
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {OPCOES.map((o) => (
              <button key={o} onClick={escolher} style={{ ...botao(true), padding: '10px 16px', fontSize: 14 }}>{o}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const botao = (on: boolean): React.CSSProperties => ({
  background: on ? '#d8b25a' : 'rgba(0,0,0,.55)',
  color: on ? '#111' : '#f4f1ea',
  border: '1px solid rgba(255,255,255,.15)',
  borderRadius: 6,
  padding: '7px 10px',
  font: '600 12px Inter, system-ui, sans-serif',
  cursor: 'pointer',
});
