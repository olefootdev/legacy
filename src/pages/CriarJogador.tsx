/**
 * CREATE YOUR PLAYER — /criar-jogador. O manager tira 5 fotos (4 ângulos + a selfie viva) e o jogo cria o jogador
 * dele em 3D, no corpo JOHN, com o rosto das fotos. TUDO NO APARELHO (docs/CREATE-YOUR-PLAYER.md): as fotos não vão
 * pra rede, somem quando a página fecha, e só o que o jogo usa (forma, textura, cabelo) fica guardado no celular.
 * Só 18+, com consentimento destacado (dado biométrico, LGPD art. 11). Deitado, como o resto do jogo.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { L } from '@/i18n/L';
import { track } from '@/analytics/track';
import { useGameDispatch, useGameStore } from '@/game/store';
import { camisaDoClube } from '@/club/camisa';
import { TelaDeitada } from '@/partidaViva/TelaDeitada';
import type { PorteGenesis } from '@/player-lab/digital/catalogoGenesis';
import { apagarRosto, guardarRosto } from '@/criarJogador/armazem';
import Camera from '@/criarJogador/Camera';
import { detectorDeImagem, medirResultado, mesmaPessoa, paraCanvas, POSES, rostoDe, type Medida, type Pose } from '@/criarJogador/deteccao';
import { BARBAS, CORES_DE_CABELO, ESTILOS, corMaisPerto } from '@/criarJogador/estilos';
import { corDoCabeloNaFoto, gerarRosto, prepararGerador, sementeDe, texturaEmJpeg, type Escolhas, type RostoGerado } from '@/criarJogador/gerador';
import { NOME_DA_POSICAO, POSICOES_DO_CRIADO, jogadorCriadoDe, nomeValido, novoIdDeCriado, type PosicaoDoCriado } from '@/criarJogador/jogador';

const Previa3D = lazy(() => import('@/criarJogador/Previa3D'));
const t = (x: [string, string]) => L(x[0], x[1]);
type Etapa = 'inicio' | 'fotos' | 'vida' | 'gerando' | 'ajustes' | 'pronto';
interface Foto { c: HTMLCanvasElement; m: Medida; url: string }
const PORTES: { id: PorteGenesis; nome: [string, string] }[] = [
  { id: 'magro', nome: ['Magro', 'Slim'] }, { id: 'atletico', nome: ['Atlético', 'Athletic'] }, { id: 'forte', nome: ['Forte', 'Strong'] }, { id: 'robusto', nome: ['Robusto', 'Stocky'] }, { id: 'goleiro', nome: ['Goleiro', 'Keeper'] },
];
/** DEV: `?teste=1` deixa mandar a selfie da galeria e pula a prova de vida (o navegador do laboratório não tem câmera). */
const TESTE = import.meta.env.DEV && new URLSearchParams(window.location.search).get('teste') === '1';

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={ativo} className={`min-h-[40px] rounded-lg px-2.5 text-xs font-bold ${ativo ? 'bg-lime-400 text-black' : 'bg-white/10 text-papel'}`}>{children}</button>;
}

export default function CriarJogador() {
  const nav = useNavigate();
  const dispatch = useGameDispatch();
  const players = useGameStore((s) => s.players);
  const clube = useGameStore((s) => s.club);
  const existente = useMemo(() => jogadorCriadoDe(players), [players]);
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [maior, setMaior] = useState(false);
  const [aceito, setAceito] = useState(false);
  const [fotos, setFotos] = useState<Partial<Record<Pose, Foto>>>({});
  const [camera, setCamera] = useState<Pose | 'vida' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<{ f: number; etapa: [string, string] }>({ f: 0, etapa: ['', ''] });
  const [rosto, setRosto] = useState<RostoGerado | null>(null);
  const [esc, setEsc] = useState<Escolhas>({ estilo: 'curto', barba: 'sem', cor: 'preto', pele: 1 });
  const [porte, setPorte] = useState<PorteGenesis>('atletico');
  const [altura, setAltura] = useState(1.8);
  const [nome, setNome] = useState(existente?.name ?? '');
  const [pos, setPos] = useState<PosicaoDoCriado>((existente?.pos as PosicaoDoCriado) ?? 'MC');
  const [pe, setPe] = useState<'right' | 'left'>(existente?.strongFoot === 'left' ? 'left' : 'right');
  const [perto, setPerto] = useState(true);
  const [refazendo, setRefazendo] = useState(false);
  const idRef = useRef(existente?.id ?? novoIdDeCriado());
  const provaOk = useRef(false);

  // as fotos vivem só na memória desta página: ao sair, somem
  useEffect(() => () => { for (const f of Object.values(fotosRef.current)) if (f) URL.revokeObjectURL(f.url); }, []);
  const fotosRef = useRef(fotos); fotosRef.current = fotos;

  const guardarFoto = async (p: Pose, c: HTMLCanvasElement, m: Medida) => {
    if (!m.ok) { setAviso(t(m.motivo ?? ['Essa foto não serviu. Tente de novo.', "That photo didn't work. Try again."])); return; }
    // os dois ¾ têm que ser um pra cada lado
    const outro = p === 'esquerda' ? fotos.direita : p === 'direita' ? fotos.esquerda : undefined;
    if (outro && Math.sign(outro.m.yaw) === Math.sign(m.yaw)) { setAviso(L('As duas fotos de ¾ estão para o mesmo lado. Vire para o outro.', 'Both ¾ photos face the same way. Turn to the other side.')); return; }
    const url = URL.createObjectURL(await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.8)));
    setFotos((f) => { if (f[p]) URL.revokeObjectURL(f[p]!.url); return { ...f, [p]: { c, m, url } }; });
    setAviso(null);
  };
  const daGaleria = async (p: Pose, arq: File | undefined) => {
    if (!arq) return;
    const img = await createImageBitmap(arq), c = paraCanvas(img); img.close();
    const det = await detectorDeImagem();
    await guardarFoto(p, c, medirResultado(c, det.detect(c), p));
  };
  const todasAsFotos = POSES.every((p) => fotos[p.id]);

  const conferirSelfie = async (c: HTMLCanvasElement, m: Medida) => {
    setCamera(null);
    const frente = fotos.frente!;
    if (!m.pontos || !frente.m.pontos) { setAviso(L('Não achamos seu rosto na selfie. Tente de novo.', "We couldn't find your face in the selfie. Try again.")); return; }
    const q = mesmaPessoa(rostoDe(frente.c, frente.m.pontos), rostoDe(c, m.pontos));
    track('criar_jogador_selfie', { ok: q.ok, forma: Math.round(q.forma * 1000), aparencia: Math.round(q.aparencia * 100) });
    if (!q.ok) { setAviso(L('A selfie não parece ser a mesma pessoa da foto de frente. Refaça a foto de frente ou a selfie, com a mesma luz.', "The selfie doesn't look like the same person as the front photo. Retake the front photo or the selfie, in the same light.")); return; }
    provaOk.current = true;
    void gerar();
  };

  const gerar = async (e: Escolhas = esc) => {
    setEtapa('gerando'); setAviso(null);
    try {
      let escolhas = e;
      if (!rosto) {
        // primeira vez: a cor do cabelo sai da foto (a pessoa troca depois)
        const fr = fotos.frente!;
        const medida = fr.m.pontos ? corDoCabeloNaFoto(fr.c, fr.m.pontos) : null;
        if (medida) escolhas = { ...e, cor: corMaisPerto(medida).id };
        setEsc(escolhas);
      }
      const t0 = performance.now();
      const r = await gerarRosto(fotos.frente!.c, escolhas, sementeDe(idRef.current), (f, et) => setProgresso({ f, etapa: et }));
      track('criar_jogador_gerado', { ms: Math.round(performance.now() - t0), estilo: escolhas.estilo });
      setRosto(r); setEtapa('ajustes');
    } catch (err) {
      console.warn('[criar jogador]', err);
      setAviso(L('Não deu pra criar o rosto com essa foto de frente. Tire outra, com o rosto inteiro e luz de frente.', "We couldn't build the face from that front photo. Take another, with your whole face and light in front."));
      setEtapa('fotos');
    }
  };
  // ajustes de corte/barba/cor/pele refazem o rosto (alguns segundos)
  const ajustar = async (e: Escolhas) => {
    setEsc(e); setRefazendo(true);
    try { setRosto(await gerarRosto(fotos.frente!.c, e, sementeDe(idRef.current))); } finally { setRefazendo(false); }
  };

  const salvar = async () => {
    if (!rosto || !nomeValido(nome)) return;
    const id = existente?.id ?? idRef.current;
    await guardarRosto({ id, forma: rosto.forma, normal: rosto.normal, textura: await texturaEmJpeg(rosto.textura), tom: rosto.tom, cabelo: rosto.cabelo, cabeloMeio: rosto.cabeloMeio, cabeloLeve: rosto.cabeloLeve, escolhas: { ...esc, porte, altura }, criadoEm: new Date().toISOString() });
    dispatch({ type: 'CRIAR_JOGADOR_POR_FOTO', id, nome: nome.trim(), pos: porte === 'goleiro' ? 'GOL' : pos, pe });
    track('criar_jogador_salvo', { refez: !!existente });
    // as fotos já não servem: somem agora
    for (const f of Object.values(fotos)) if (f) URL.revokeObjectURL(f.url);
    setFotos({});
    setEtapa('pronto');
  };
  const apagar = async () => {
    if (!existente) return;
    if (!window.confirm(L(`Apagar ${existente.name}? O rosto guardado neste aparelho também é apagado. Não dá pra desfazer.`, `Delete ${existente.name}? The face stored on this device is deleted too. This can't be undone.`))) return;
    await apagarRosto(existente.id);
    dispatch({ type: 'APAGAR_JOGADOR_POR_FOTO', id: existente.id });
    track('criar_jogador_apagado', {});
  };

  const kit = camisaDoClube(clube), camisa = kit.primaria;
  const numero = existente?.num ?? 10;

  return (
    <TelaDeitada rotulo={L('Crie seu jogador', 'Create your player')}>
      <div className="mx-auto flex h-full max-w-[1100px] flex-col" data-criar-jogador={etapa}>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" onClick={() => (etapa === 'inicio' || etapa === 'pronto' ? nav(-1) : setEtapa(etapa === 'ajustes' ? 'fotos' : 'inicio'))} className="min-h-[40px] rounded-lg bg-white/10 px-3 text-xs font-bold">← {L('Voltar', 'Back')}</button>
          <h1 className="font-display text-lg font-black tracking-wide">{L('CRIE SEU JOGADOR', 'CREATE YOUR PLAYER')}</h1>
          <span className="w-[70px]" />
        </div>
        {aviso && <div role="alert" className="mb-2 rounded-lg bg-red-900/70 px-3 py-2 text-sm">{aviso}</div>}

        {etapa === 'inicio' && (
          <div className="grid flex-1 gap-4 md:grid-cols-2 horiz:grid-cols-2">
            <div className="space-y-2 text-sm leading-snug">
              <p className="text-base font-bold">{L('Você em campo, com o seu rosto.', 'You on the pitch, with your face.')}</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>{L('5 fotos: de frente, ¾ pra cada lado, queixo erguido e uma selfie ao vivo (piscar e virar).', '5 photos: front, ¾ each side, chin up and a live selfie (blink and turn).')}</li>
                <li><b>{L('As fotos não saem do seu celular.', 'Your photos never leave your phone.')}</b> {L('O rosto é montado aqui mesmo, no aparelho, e as fotos somem quando você salva ou sai.', 'The face is built right here on your device, and the photos are gone when you save or leave.')}</li>
                <li>{L('Fica guardado neste aparelho só o que o jogo usa: a forma da cabeça, a pele e o cabelo.', 'Only what the game uses is kept on this device: head shape, skin and hair.')}</li>
                <li>{L('Um jogador por conta, com força de entrada igual pra todos (OVR ~60). Não se vende.', 'One player per account, same starting strength for everyone (OVR ~60). Not for sale.')}</li>
              </ul>
              {existente && (
                <div className="rounded-lg bg-white/10 p-2 text-xs">
                  {L(`Você já criou ${existente.name}. Criar de novo troca o rosto dele.`, `You already created ${existente.name}. Creating again replaces the face.`)}{' '}
                  <button type="button" onClick={() => void apagar()} className="ml-1 underline">{L('Apagar jogador', 'Delete player')}</button>
                </div>
              )}
            </div>
            <div className="flex flex-col justify-center gap-2 text-sm">
              <label className="flex items-start gap-2 rounded-lg bg-white/5 p-2"><input type="checkbox" checked={maior} onChange={(e) => setMaior(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
                <span>{L('Tenho 18 anos ou mais.', 'I am 18 or older.')}</span></label>
              <label className="flex items-start gap-2 rounded-lg bg-white/5 p-2"><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
                <span>{L('Autorizo usar meu rosto (dado biométrico) só para criar meu jogador, processado no meu aparelho. Posso apagar quando quiser.', 'I allow my face (biometric data) to be used only to create my player, processed on my device. I can delete it anytime.')}</span></label>
              <button type="button" disabled={!maior || !aceito} onClick={() => { void prepararGerador().catch(() => {}); track('criar_jogador_inicio', {}); setEtapa('fotos'); }} className="min-h-[48px] rounded-xl bg-lime-400 text-base font-black text-black disabled:opacity-40">{L('Começar', 'Start')}</button>
            </div>
          </div>
        )}

        {etapa === 'fotos' && !camera && (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="grid min-h-0 flex-1 grid-cols-4 gap-2">
              {POSES.map((p) => {
                const f = fotos[p.id];
                return (
                  <div key={p.id} className="flex min-h-0 flex-col gap-1 rounded-xl bg-white/5 p-1.5">
                    <div className="relative min-h-[80px] flex-1 overflow-hidden rounded-lg bg-black/40">
                      {f ? <img src={f.url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center p-2 text-center text-[11px] text-white/60">{t(p.dica)}</div>}
                      {f && <span className="absolute right-1 top-1 rounded bg-lime-400 px-1 text-[10px] font-black text-black">OK</span>}
                    </div>
                    <div className="text-center text-[11px] font-bold">{t(p.nome)}</div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setCamera(p.id)} className="min-h-[36px] flex-1 rounded bg-white/15 text-[11px] font-bold">{L('Câmera', 'Camera')}</button>
                      <label className="flex min-h-[36px] flex-1 cursor-pointer items-center justify-center rounded bg-white/10 text-[11px] font-bold">
                        {L('Galeria', 'Gallery')}<input type="file" accept="image/*" className="hidden" data-pose={p.id} onChange={(e) => { void daGaleria(p.id, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-white/70">{L('Por último, a selfie ao vivo: prova que é você.', 'Last, the live selfie: it proves it is you.')}</span>
              <div className="flex gap-2">
                {TESTE && (
                  <label className="flex min-h-[44px] cursor-pointer items-center rounded-xl bg-white/10 px-3 text-xs font-bold">
                    {L('Selfie (teste)', 'Selfie (test)')}<input type="file" accept="image/*" className="hidden" data-selfie-teste onChange={async (e) => { const a = e.target.files?.[0]; if (!a) return; const img = await createImageBitmap(a), c = paraCanvas(img); const det = await detectorDeImagem(); await conferirSelfie(c, medirResultado(c, det.detect(c))); }} />
                  </label>
                )}
                <button type="button" disabled={!todasAsFotos} onClick={() => setCamera('vida')} className="min-h-[44px] rounded-xl bg-lime-400 px-4 text-sm font-black text-black disabled:opacity-40">{L('Selfie ao vivo →', 'Live selfie →')}</button>
              </div>
            </div>
          </div>
        )}
        {(etapa === 'fotos' || etapa === 'vida') && camera && (
          <div className="min-h-0 flex-1">
            <Camera
              modo={camera === 'vida' ? 'vida' : 'pose'}
              pose={camera === 'vida' ? undefined : camera}
              dica={camera === 'vida' ? undefined : POSES.find((p) => p.id === camera)!.dica}
              onSair={() => setCamera(null)}
              onFoto={(c, m) => { if (camera === 'vida') void conferirSelfie(c, m); else { void guardarFoto(camera, c, m); setCamera(null); } }}
            />
          </div>
        )}

        {etapa === 'gerando' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <div className="text-base font-bold">{t(progresso.etapa) || L('Começando…', 'Starting…')}</div>
            <div className="h-3 w-[min(420px,70%)] overflow-hidden rounded-full bg-white/10"><div className="h-full bg-lime-400 transition-[width]" style={{ width: `${Math.round(progresso.f * 100)}%` }} /></div>
            <div className="text-xs text-white/60">{L('Montando no seu aparelho — nada é enviado.', 'Building on your device — nothing is uploaded.')}</div>
          </div>
        )}

        {etapa === 'ajustes' && rosto && (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
            <div className="relative min-h-0 overflow-hidden rounded-xl">
              <Suspense fallback={<div className="flex h-full items-center justify-center text-sm">{L('Carregando o 3D…', 'Loading 3D…')}</div>}>
                <Previa3D rosto={rosto} porte={porte} altura={altura} nome={nome || 'OLE'} numero={numero} camisa={camisa} detalhe={kit.secundaria} perto={perto} />
              </Suspense>
              <div className="absolute bottom-2 left-2 flex gap-1">
                <Chip ativo={perto} onClick={() => setPerto(true)}>{L('Rosto', 'Face')}</Chip>
                <Chip ativo={!perto} onClick={() => setPerto(false)}>{L('Corpo', 'Body')}</Chip>
              </div>
              {refazendo && <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-bold">{L('Refazendo…', 'Updating…')}</div>}
            </div>
            <div className="min-h-0 space-y-2 overflow-y-auto pr-1 text-xs">
              <div><div className="mb-1 font-bold">{L('Corte', 'Haircut')}</div>
                <div className="flex flex-wrap gap-1">{ESTILOS.map((e) => <Chip key={e.id} ativo={esc.estilo === e.id} onClick={() => void ajustar({ ...esc, estilo: e.id })}>{t(e.nome)}</Chip>)}</div></div>
              <div><div className="mb-1 font-bold">{L('Cor do cabelo', 'Hair colour')}</div>
                <div className="flex flex-wrap gap-1.5">{CORES_DE_CABELO.map((c) => <button key={c.id} type="button" aria-label={t(c.nome)} aria-pressed={esc.cor === c.id} onClick={() => void ajustar({ ...esc, cor: c.id })} className={`h-9 w-9 rounded-full border-2 ${esc.cor === c.id ? 'border-lime-400' : 'border-white/20'}`} style={{ background: c.hex }} />)}</div></div>
              <div><div className="mb-1 font-bold">{L('Barba', 'Beard')}</div>
                <div className="flex flex-wrap gap-1">{BARBAS.map((b) => <Chip key={b.id} ativo={esc.barba === b.id} onClick={() => void ajustar({ ...esc, barba: b.id })}>{t(b.nome)}</Chip>)}</div></div>
              <label className="block"><span className="font-bold">{L('Tom de pele', 'Skin tone')}</span>
                <input type="range" min={0.8} max={1.2} step={0.05} value={esc.pele} onChange={(e) => setEsc({ ...esc, pele: Number(e.target.value) })} onPointerUp={() => void ajustar(esc)} onKeyUp={() => void ajustar(esc)} className="w-full" /></label>
              <div><div className="mb-1 font-bold">{L('Porte', 'Build')}</div>
                <div className="flex flex-wrap gap-1">{PORTES.map((p) => <Chip key={p.id} ativo={porte === p.id} onClick={() => setPorte(p.id)}>{t(p.nome)}</Chip>)}</div></div>
              <label className="block"><span className="font-bold">{L('Altura', 'Height')}: {altura.toFixed(2)} m</span>
                <input type="range" min={1.6} max={2.0} step={0.01} value={altura} onChange={(e) => setAltura(Number(e.target.value))} className="w-full" /></label>
              <label className="block"><span className="font-bold">{L('Nome', 'Name')}</span>
                <input value={nome} maxLength={22} onChange={(e) => setNome(e.target.value)} className="mt-0.5 w-full rounded bg-white/10 px-2 py-2 text-sm" placeholder={L('Seu nome de jogador', 'Your player name')} /></label>
              <div className="flex gap-2">
                <label className="flex-1"><span className="font-bold">{L('Posição', 'Position')}</span>
                  <select value={porte === 'goleiro' ? 'GOL' : pos} disabled={porte === 'goleiro'} onChange={(e) => setPos(e.target.value as PosicaoDoCriado)} className="mt-0.5 w-full rounded bg-white/10 px-2 py-2 text-sm">
                    {POSICOES_DO_CRIADO.map((p) => <option key={p} value={p} className="text-black">{t(NOME_DA_POSICAO[p])}</option>)}
                  </select></label>
                <div><span className="font-bold">{L('Pé', 'Foot')}</span>
                  <div className="mt-0.5 flex gap-1"><Chip ativo={pe === 'right'} onClick={() => setPe('right')}>{L('Direito', 'Right')}</Chip><Chip ativo={pe === 'left'} onClick={() => setPe('left')}>{L('Esquerdo', 'Left')}</Chip></div></div>
              </div>
              <button type="button" disabled={!nomeValido(nome) || refazendo} onClick={() => void salvar()} className="min-h-[48px] w-full rounded-xl bg-lime-400 text-base font-black text-black disabled:opacity-40">{L('Salvar jogador', 'Save player')}</button>
              {!nomeValido(nome) && <div className="text-[11px] text-white/60">{L('Dê um nome ao jogador (2 a 22 letras).', 'Give your player a name (2–22 letters).')}</div>}
            </div>
          </div>
        )}

        {etapa === 'pronto' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="font-display text-3xl font-black">{nome.toUpperCase()}</div>
            <p className="text-sm">{L('Já está no seu elenco. Escale seu jogador e veja seu rosto na partida 3D (Legacy TV).', 'Already in your squad. Put your player in the lineup and see your face in the 3D match (Legacy TV).')}</p>
            <p className="text-xs text-white/60">{L('As fotos já foram apagadas. O rosto fica só neste aparelho.', 'The photos are already deleted. The face stays only on this device.')}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => nav('/clube/elenco')} className="min-h-[48px] rounded-xl bg-white/15 px-5 text-sm font-black">{L('Ver no elenco', 'See in squad')}</button>
              <button type="button" onClick={() => nav('/')} className="min-h-[48px] rounded-xl bg-lime-400 px-5 text-sm font-black text-black">{L('Jogar', 'Play')}</button>
            </div>
          </div>
        )}
      </div>
    </TelaDeitada>
  );
}
