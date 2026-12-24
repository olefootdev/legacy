/**
 * CREATE YOUR PLAYER — a captura guiada, EM PÉ (fundador, 23/12: "tem que ser exclusivamente na vertical"). A câmera
 * abre UMA vez e a pessoa passa pelas etapas sem sair dela: de frente → ¾ pra um lado → ¾ pro outro → queixo erguido
 * → selfie viva (piscar, virar, voltar). Cada foto sai sozinha quando o rosto fica certo e parado por um instante;
 * o botão tira na hora. Tudo no aparelho: o vídeo nunca sai daqui.
 */
import { useEffect, useRef, useState } from 'react';
import { L } from '@/i18n/L';
import { avancarProva, detectorDeImagem, detectorDeVideo, medirResultado, paraCanvas, provaNova, type Medida, type PassoDeVida, type Pose } from './deteccao';

const t = (x: readonly [string, string]) => L(x[0], x[1]);
export type Etapa = Pose | 'vida';
export interface Capturada { c: HTMLCanvasElement; m: Medida }

const TEXTO: Record<Etapa, { titulo: [string, string]; dica: [string, string]; seta?: 'lado' | 'outro' | 'cima' }> = {
  frente: { titulo: ['Olhe para a câmera', 'Look at the camera'], dica: ['Rosto neutro, sem óculos nem boné, cabelo fora da testa.', 'Neutral face, no glasses or cap, hair off your forehead.'] },
  esquerda: { titulo: ['Vire o rosto para um lado', 'Turn your face to one side'], dica: ['Devagar, uns 30°. Os olhos continuam no celular.', 'Slowly, about 30°. Keep your eyes on the phone.'], seta: 'lado' },
  direita: { titulo: ['Agora para o outro lado', 'Now to the other side'], dica: ['O mesmo tanto, para o lado oposto.', 'The same amount, to the opposite side.'], seta: 'outro' },
  erguido: { titulo: ['Erga um pouco o queixo', 'Lift your chin a little'], dica: ['De frente para a câmera.', 'Facing the camera.'], seta: 'cima' },
  vida: { titulo: ['Selfie ao vivo', 'Live selfie'], dica: ['Prova que é você, agora.', "Proves it's you, right now."] },
};
const VIDA: Record<PassoDeVida, [string, string]> = {
  piscar: ['Pisque devagar', 'Blink slowly'],
  virar1: ['Vire o rosto para um lado', 'Turn your face to one side'],
  virar2: ['Agora para o outro lado', 'Now to the other side'],
  frente: ['Olhe para a câmera e fique parado', 'Look at the camera and hold still'],
  pronto: ['Pronto!', 'Done!'],
};
/** Quadros seguidos com o rosto certo antes de tirar sozinha (~0,5 s parado). */
const PARADO = 4;

export interface CapturaProps {
  etapas: Etapa[];
  onFim: (fotos: Partial<Record<Pose, Capturada>>, selfie: Capturada | null) => void;
  onSair: () => void;
}

export default function CapturaGuiada({ etapas, onFim, onSair }: CapturaProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [i, setI] = useState(0);
  const [aviso, setAviso] = useState<[string, string] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [firme, setFirme] = useState(0);
  const [passoVida, setPassoVida] = useState<PassoDeVida>('piscar');
  const [flash, setFlash] = useState(false);
  const [miniaturas, setMiniaturas] = useState<string[]>([]);
  const agora = useRef({ i: 0, fotos: {} as Partial<Record<Pose, Capturada>>, prova: provaNova(), seguidos: 0, tirarJa: false, ocupado: false, fim: false });
  const etapa = etapas[i]!;

  useEffect(() => {
    let fluxo: MediaStream | null = null, vivo = true, timer = 0;
    const st = agora.current;
    const proxima = (cap: Capturada, pose: Etapa) => {
      setFlash(true); window.setTimeout(() => setFlash(false), 180);
      navigator.vibrate?.(40);
      setMiniaturas((l) => [...l, cap.c.toDataURL('image/jpeg', 0.5)]);
      if (pose === 'vida') { st.fim = true; onFim(st.fotos, cap); return; }
      st.fotos[pose] = cap;
      st.i += 1; st.seguidos = 0; setFirme(0); setAviso(null);
      if (st.i >= etapas.length) { st.fim = true; onFim(st.fotos, null); return; }
      setI(st.i);
    };
    const capturar = async (pose: Etapa) => {
      if (st.ocupado || st.fim) return;
      st.ocupado = true;
      try {
        const v = video.current!;
        if (!v.videoWidth) return;
        const c = paraCanvas(v, 1280);
        c.dataset.camera = 'frontal'; // o gerador desfaz a perspectiva da câmera da frente (~40 cm do rosto)
        // a foto que vale passa pelo detector de IMAGEM (o mesmo do gerador)
        const det = await detectorDeImagem(), m = medirResultado(c, det.detect(c), pose === 'vida' ? undefined : pose);
        const manual = st.tirarJa; st.tirarJa = false;
        if (!m.pontos) { setAviso(m.motivo ?? ['Tente de novo.', 'Try again.']); st.seguidos = 0; return; }
        if (pose !== 'vida' && !m.ok) { if (manual) setAviso(m.motivo ?? null); st.seguidos = 0; return; }
        if (pose === 'direita' && st.fotos.esquerda && Math.sign(st.fotos.esquerda.m.yaw) === Math.sign(m.yaw)) {
          setAviso(['Esse é o mesmo lado da foto anterior. Vire para o outro.', "That's the same side as the last photo. Turn the other way."]); st.seguidos = 0; return;
        }
        proxima({ c, m }, pose);
      } catch (e) { console.warn('[captura]', e); st.seguidos = 0; } finally { st.ocupado = false; }
    };
    void (async () => {
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1280 }, aspectRatio: { ideal: 0.75 } }, audio: false });
      } catch {
        setErro(L('Não conseguimos abrir a câmera. Libere a câmera para o site nas configurações do navegador e tente de novo.', "We couldn't open the camera. Allow camera access for this site in your browser settings and try again."));
        return;
      }
      if (!vivo) { fluxo.getTracks().forEach((k) => k.stop()); return; }
      const v = video.current!;
      v.srcObject = fluxo; await v.play().catch(() => {});
      const det = await detectorDeVideo();
      const laco = () => {
        if (!vivo || st.fim) return;
        const pose = etapas[st.i]!;
        // quadro vazio (câmera ainda abrindo) derruba o detector: pula; e um erro nunca mata o laço
        if (v.readyState >= 2 && v.videoWidth > 0 && !st.ocupado) try {
          const c = paraCanvas(v, 480), m = medirResultado(c, det.detectForVideo(v, performance.now()), pose === 'vida' ? undefined : pose);
          if (pose === 'vida') {
            const final = avancarProva(st.prova, m);
            setPassoVida(st.prova.passo); setAviso(m.pontos ? null : m.motivo ?? null);
            if (final) void capturar('vida');
          } else {
            let ok = m.ok;
            if (ok && pose === 'direita' && st.fotos.esquerda && Math.sign(st.fotos.esquerda.m.yaw) === Math.sign(m.yaw)) ok = false;
            setAviso(ok ? null : m.ok ? ['Para o OUTRO lado.', 'To the OTHER side.'] : m.motivo ?? null);
            st.seguidos = ok ? st.seguidos + 1 : 0; setFirme(Math.min(PARADO, st.seguidos));
            if (st.seguidos >= PARADO || st.tirarJa) void capturar(pose);
          }
        } catch (e) { console.warn('[captura]', e); }
        timer = window.setTimeout(laco, 120);
      };
      laco();
    })();
    return () => { vivo = false; clearTimeout(timer); fluxo?.getTracks().forEach((k) => k.stop()); };
    // a câmera abre uma vez só; as etapas andam por dentro (agora.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tx = TEXTO[etapa];
  const titulo = etapa === 'vida' ? VIDA[passoVida] : tx.titulo;
  const pronto = etapa === 'vida' ? passoVida === 'pronto' : firme >= PARADO;
  const cor = pronto ? '#a3e635' : firme > 0 ? '#fde047' : 'rgba(255,255,255,.75)';
  return (
    <div className="fixed inset-0 z-[10002] flex flex-col bg-black text-white" style={{ height: '100dvh' }} data-captura={etapa}>
      {/* espelhado só na tela (como um espelho); a foto sai sem espelhar */}
      <video ref={video} playsInline muted autoPlay className="absolute inset-0 object-cover" style={{ width: '100%', height: '100%', maxWidth: 'none', transform: 'scaleX(-1)' }} />
      {/* escurece em volta do oval; a borda vira verde quando está certo */}
      <div className="pointer-events-none absolute left-1/2 top-[45%] aspect-[3/4] w-[70%] max-w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[5px] transition-colors" style={{ borderColor: cor, boxShadow: `0 0 0 200vmax rgba(0,0,0,.55)${pronto ? ', 0 0 30px #a3e635' : ''}` }} />
      {tx.seta && etapa !== 'vida' && (
        <div className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 text-6xl font-black text-white/70 drop-shadow" aria-hidden>
          {tx.seta === 'cima' ? '↑' : tx.seta === 'lado' ? '↔' : '⇄'}
        </div>
      )}
      {flash && <div className="pointer-events-none absolute inset-0 bg-white/80" />}

      {/* topo: progresso + instrução */}
      <div className="relative px-4" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <div className="flex items-center justify-between">
          <button type="button" onClick={onSair} className="min-h-[44px] rounded-full bg-black/50 px-4 text-sm font-bold">✕ {L('Sair', 'Exit')}</button>
          <div className="flex gap-1.5" aria-label={L(`Etapa ${i + 1} de ${etapas.length}`, `Step ${i + 1} of ${etapas.length}`)}>
            {etapas.map((_, k) => <span key={k} className={`h-2 w-6 rounded-full ${k < i ? 'bg-lime-400' : k === i ? 'bg-white' : 'bg-white/30'}`} />)}
          </div>
        </div>
        <div className="mt-3 text-center">
          <div className="text-2xl font-black leading-tight drop-shadow">{t(titulo)}</div>
          <div className="mt-1 text-sm text-white/85 drop-shadow">{t(tx.dica)}</div>
        </div>
      </div>

      {/* embaixo: aviso, miniaturas, botão */}
      <div className="relative mt-auto px-4" style={{ paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}>
        <div className="mb-3 min-h-[40px] text-center">
          {aviso && <span className="inline-block rounded-xl bg-red-700/90 px-3 py-2 text-sm font-bold">{t(aviso)}</span>}
          {!aviso && etapa !== 'vida' && !erro && <span className="inline-block rounded-xl bg-black/50 px-3 py-2 text-sm">{pronto ? L('Segure…', 'Hold…') : L('A foto sai sozinha quando o oval ficar verde', 'The photo is taken when the oval turns green')}</span>}
        </div>
        <div className="flex items-center justify-between">
          <div className="flex w-[110px] gap-1">{miniaturas.slice(-4).map((s, k) => <img key={k} src={s} alt="" className="h-12 w-9 rounded object-cover ring-1 ring-lime-400" style={{ transform: 'scaleX(-1)' }} />)}</div>
          {etapa !== 'vida' && !erro ? (
            <button type="button" aria-label={L('Tirar foto agora', 'Take photo now')} onClick={() => { agora.current.tirarJa = true; }} className="h-[72px] w-[72px] rounded-full border-[5px] border-white bg-white/25 active:bg-white/60" />
          ) : <span className="h-[72px] w-[72px]" />}
          <span className="w-[110px]" />
        </div>
      </div>
      {erro && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 p-8 text-center text-base">{erro}<button type="button" onClick={onSair} className="min-h-[48px] rounded-xl bg-white px-6 font-black text-black">{L('Voltar', 'Back')}</button></div>}
    </div>
  );
}
