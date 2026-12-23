/**
 * CREATE YOUR PLAYER — a câmera guiada. Modo `pose`: mostra a dica, confere o ângulo ao vivo e tira a foto sozinha
 * quando ficou certo por um instante (ou no botão). Modo `vida`: a selfie viva (piscar, virar pros dois lados, voltar
 * de frente) e a foto de frente final. Tudo no aparelho: o vídeo nunca sai daqui.
 */
import { useEffect, useRef, useState } from 'react';
import { L } from '@/i18n/L';
import { avancarProva, detectorDeImagem, detectorDeVideo, medirResultado, paraCanvas, provaNova, type Medida, type Pose } from './deteccao';

const t = (x: [string, string]) => L(x[0], x[1]);
const PASSOS = {
  piscar: ['Pisque devagar', 'Blink slowly'],
  virar1: ['Vire o rosto para um lado', 'Turn your face to one side'],
  virar2: ['Agora para o outro lado', 'Now to the other side'],
  frente: ['Volte a olhar para a câmera', 'Look back at the camera'],
  pronto: ['Pronto!', 'Done!'],
} as const;

export interface CameraProps {
  modo: 'pose' | 'vida';
  pose?: Pose;
  dica?: [string, string];
  onFoto: (c: HTMLCanvasElement, m: Medida) => void;
  onSair: () => void;
}

export default function Camera({ modo, pose, dica, onFoto, onSair }: CameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [aviso, setAviso] = useState<[string, string] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [passo, setPasso] = useState<keyof typeof PASSOS>('piscar');
  const [certo, setCerto] = useState(0);
  const tirarAgora = useRef(false);
  const feito = useRef(false);

  useEffect(() => {
    let fluxo: MediaStream | null = null, vivo = true, timer = 0, seguidos = 0;
    const prova = provaNova();
    feito.current = false;
    const capturar = async () => {
      if (feito.current) return;
      const v = video.current!, c = paraCanvas(v, 1280);
      // a foto final passa pelo detector de IMAGEM (o mesmo do gerador): os pontos dela são os que valem
      const det = await detectorDeImagem(), m = medirResultado(c, det.detect(c), modo === 'pose' ? pose : undefined);
      if (!m.ok && modo === 'pose' && !tirarAgora.current) { seguidos = 0; return; }
      tirarAgora.current = false;
      if (!m.pontos) { setAviso(m.motivo ?? ['Tente de novo.', 'Try again.']); return; }
      feito.current = true;
      onFoto(c, m);
    };
    void (async () => {
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch {
        setErro(L('Não conseguimos abrir a câmera. Libere a câmera para o site nas configurações do navegador.', "We couldn't open the camera. Allow camera access for this site in your browser settings."));
        return;
      }
      if (!vivo) { fluxo.getTracks().forEach((k) => k.stop()); return; }
      const v = video.current!;
      v.srcObject = fluxo; await v.play().catch(() => {});
      const det = await detectorDeVideo();
      const passo2 = () => {
        if (!vivo || feito.current) return;
        if (v.readyState >= 2) {
          const c = paraCanvas(v, 480), r = det.detectForVideo(v, performance.now()), m = medirResultado(c, r, modo === 'pose' ? pose : undefined);
          if (modo === 'pose') {
            setAviso(m.ok ? null : m.motivo ?? null);
            seguidos = m.ok ? seguidos + 1 : 0; setCerto(Math.min(3, seguidos));
            if (seguidos >= 3 || tirarAgora.current) void capturar();
          } else {
            const fim = avancarProva(prova, m);
            setPasso(prova.passo); setAviso(m.pontos ? null : m.motivo ?? null);
            if (fim) void capturar();
          }
        }
        timer = window.setTimeout(passo2, 130);
      };
      passo2();
    })();
    return () => { vivo = false; clearTimeout(timer); fluxo?.getTracks().forEach((k) => k.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, pose]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-black">
      {/* espelhado só na tela (como um espelho); a foto sai sem espelhar */}
      <video ref={video} playsInline muted className="h-full w-full object-cover" style={{ transform: 'scaleX(-1)' }} />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className={`aspect-[3/4] h-[78%] rounded-[50%] border-4 transition-colors ${certo >= 3 || passo === 'pronto' ? 'border-lime-400' : certo > 0 ? 'border-yellow-300' : 'border-white/60'}`} />
      </div>
      <div className="absolute left-0 right-0 top-2 px-3 text-center">
        <div className="mx-auto inline-block rounded-lg bg-black/70 px-3 py-1.5 text-sm font-bold">
          {modo === 'vida' ? t(PASSOS[passo] as unknown as [string, string]) : dica ? t(dica) : ''}
        </div>
        {aviso && <div className="mx-auto mt-1 block w-fit rounded bg-red-900/80 px-2 py-1 text-xs">{t(aviso)}</div>}
      </div>
      {erro && <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6 text-center text-sm">{erro}</div>}
      <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-2">
        <button type="button" onClick={onSair} className="min-h-[44px] rounded-lg bg-white/15 px-4 text-sm font-bold">{L('Voltar', 'Back')}</button>
        {modo === 'pose' && !erro && (
          <button type="button" onClick={() => { tirarAgora.current = true; }} className="min-h-[44px] rounded-lg bg-white px-5 text-sm font-black text-black">{L('Tirar foto', 'Take photo')}</button>
        )}
      </div>
    </div>
  );
}
