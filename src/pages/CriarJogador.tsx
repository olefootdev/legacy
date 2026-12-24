/**
 * CREATE YOUR PLAYER — /criar-jogador. O manager tira 5 fotos (4 ângulos + a selfie viva) e o jogo cria o jogador
 * dele em 3D, no corpo JOHN, com o rosto das fotos. TUDO NO APARELHO (docs/CREATE-YOUR-PLAYER.md): as fotos não vão
 * pra rede, somem quando a página fecha, e só o que o jogo usa (forma, textura, cabelo) fica guardado no celular.
 * Só 18+, com consentimento destacado (dado biométrico, LGPD art. 11).
 *
 * EM PÉ (fundador, 23/12): diferente do resto do jogo, esta ferramenta é vertical — a câmera da frente enquadra o
 * rosto em pé. Celular deitado → pede pra virar.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { L } from '@/i18n/L';
import { track } from '@/analytics/track';
import { useGameDispatch, useGameStore } from '@/game/store';
import { camisaDoClube } from '@/club/camisa';
import { useViewport } from '@/partidaViva/TelaDeitada';
import type { PorteGenesis } from '@/player-lab/digital/catalogoGenesis';
import { apagarRosto, guardarRosto } from '@/criarJogador/armazem';
import CapturaGuiada, { type Capturada, type Etapa as EtapaDaCaptura } from '@/criarJogador/Camera';
import { detectorDeImagem, medirResultado, mesmaPessoa, paraCanvas, POSES, rostoDe, type Pose } from '@/criarJogador/deteccao';
import { BARBAS, CORES_DE_CABELO, ESTILOS, corMaisPerto } from '@/criarJogador/estilos';
import { corDoCabeloNaFoto, gerarRosto, prepararGerador, sementeDe, texturaEmJpeg, type Escolhas, type RostoGerado } from '@/criarJogador/gerador';
import { NOME_DA_POSICAO, POSICOES_DO_CRIADO, jogadorCriadoDe, nomeValido, novoIdDeCriado, type PosicaoDoCriado } from '@/criarJogador/jogador';
import { lendaPorId, nomeDaLenda } from '@/criarJogador/lendas';
import Sorteio from '@/criarJogador/Sorteio';

const Previa3D = lazy(() => import('@/criarJogador/Previa3D'));
const t = (x: readonly [string, string]) => L(x[0], x[1]);
type Etapa = 'inicio' | 'galeria' | 'gerando' | 'ajustes' | 'sorteio' | 'pronto';
type Aba = 'cabelo' | 'rosto' | 'corpo' | 'dados';
interface Foto extends Capturada { url: string }
const PORTES: { id: PorteGenesis; nome: [string, string] }[] = [
  { id: 'magro', nome: ['Magro', 'Slim'] }, { id: 'atletico', nome: ['Atlético', 'Athletic'] }, { id: 'forte', nome: ['Forte', 'Strong'] }, { id: 'robusto', nome: ['Robusto', 'Stocky'] }, { id: 'goleiro', nome: ['Goleiro', 'Keeper'] },
];
const TODAS: EtapaDaCaptura[] = ['frente', 'esquerda', 'direita', 'erguido', 'vida'];
/** DEV: `?teste=1` deixa mandar a selfie da galeria (o navegador do laboratório não tem câmera). */
const TESTE = import.meta.env.DEV && new URLSearchParams(window.location.search).get('teste') === '1';
const urlDe = (c: HTMLCanvasElement) => new Promise<string>((ok) => c.toBlob((b) => ok(URL.createObjectURL(b!)), 'image/jpeg', 0.8));

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={ativo} className={`min-h-[44px] rounded-xl px-3 text-sm font-bold ${ativo ? 'bg-lime-400 text-black' : 'bg-white/10 text-papel'}`}>{children}</button>;
}

export default function CriarJogador() {
  const nav = useNavigate();
  const dispatch = useGameDispatch();
  const players = useGameStore((s) => s.players);
  const clube = useGameStore((s) => s.club);
  const existente = useMemo(() => jogadorCriadoDe(players), [players]);
  const { w, h } = useViewport();
  // celular deitado (tela baixa e larga): esta ferramenta é em pé
  const deitado = w > h && h < 560;
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [maior, setMaior] = useState(false);
  const [aceito, setAceito] = useState(false);
  const [captura, setCaptura] = useState<EtapaDaCaptura[] | null>(null);
  const [fotos, setFotos] = useState<Partial<Record<Pose, Foto>>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  // selfie recusada: refaz SÓ a selfie (1ª vez) ou a frente + selfie juntas (mesma luz, mesmo momento) — sem perder as outras fotos
  const [refazer, setRefazer] = useState<EtapaDaCaptura[] | null>(null);
  const recusas = useRef(0);
  const [progresso, setProgresso] = useState<{ f: number; etapa: [string, string] }>({ f: 0, etapa: ['', ''] });
  const [rosto, setRosto] = useState<RostoGerado | null>(null);
  const [esc, setEsc] = useState<Escolhas>({ estilo: 'curto', barba: 'sem', cor: 'preto', pele: 1 });
  const [porte, setPorte] = useState<PorteGenesis>('atletico');
  const [altura, setAltura] = useState(1.8);
  const [nome, setNome] = useState(existente?.name ?? '');
  const [pos, setPos] = useState<PosicaoDoCriado>((existente?.pos as PosicaoDoCriado) ?? 'MC');
  const [pe, setPe] = useState<'right' | 'left'>(existente?.strongFoot === 'left' ? 'left' : 'right');
  const [perto, setPerto] = useState(true);
  const [aba, setAba] = useState<Aba>('cabelo');
  const [refazendo, setRefazendo] = useState(false);
  const idRef = useRef(existente?.id ?? novoIdDeCriado());
  // o perfil lendário que já vale para a posição (trocar de posição sorteia de novo)
  const lendaAtual = lendaPorId(existente?.criadoPorFoto?.lenda?.id);
  const en = L('pt', 'en') === 'en';
  const [posDoSorteio, setPosDoSorteio] = useState<PosicaoDoCriado>(pos);
  const fotosRef = useRef(fotos); fotosRef.current = fotos;

  // as fotos vivem só na memória desta página: ao sair, somem
  useEffect(() => () => { for (const f of Object.values(fotosRef.current)) if (f) URL.revokeObjectURL(f.url); }, []);
  const soltarFotos = () => { for (const f of Object.values(fotosRef.current)) if (f) URL.revokeObjectURL(f.url); fotosRef.current = {}; setFotos({}); };

  const comecar = (galeria: boolean) => {
    void prepararGerador().catch(() => {});
    track('criar_jogador_inicio', { galeria });
    setAviso(null); setRefazer(null); recusas.current = 0;
    if (galeria) setEtapa('galeria'); else { soltarFotos(); setCaptura(TODAS); }
  };

  /** Fim da captura: guarda as fotos, confere a selfie com a frente e gera. */
  const fimDaCaptura = async (novas: Partial<Record<Pose, Capturada>>, selfie: Capturada | null) => {
    setCaptura(null);
    const juntas: Partial<Record<Pose, Foto>> = { ...fotosRef.current };
    for (const [p, cap] of Object.entries(novas) as [Pose, Capturada][]) juntas[p] = { ...cap, url: await urlDe(cap.c) };
    fotosRef.current = juntas; setFotos(juntas);
    if (selfie) await conferirSelfie(selfie);
  };
  const conferirSelfie = async (s: Capturada) => {
    const frente = fotosRef.current.frente;
    if (!frente?.m.pontos || !s.m.pontos) { setAviso(L('Não achamos seu rosto na selfie. Tente de novo.', "We couldn't find your face in the selfie. Try again.")); return; }
    const q = mesmaPessoa(rostoDe(frente.c, frente.m.pontos), rostoDe(s.c, s.m.pontos));
    track('criar_jogador_selfie', { ok: q.ok, forma: Math.round(q.forma * 1000), aparencia: Math.round(q.aparencia * 100) });
    if (!q.ok) {
      recusas.current += 1;
      const soSelfie = recusas.current === 1;
      setRefazer(soSelfie ? ['vida'] : ['frente', 'vida']);
      setAviso(soSelfie
        ? L('Não deu pra confirmar que a selfie é você. Refaça só a selfie: no fim, olhe para a câmera e fique parado um instante.', "We couldn't confirm the selfie is you. Redo just the selfie: at the end, look at the camera and hold still for a moment.")
        : L('Ainda não confirmou. Agora refazemos a foto de frente e a selfie juntas, com a mesma luz. Fique de frente para a luz.', "Still not confirmed. Now we redo the front photo and the selfie together, in the same light. Face the light."));
      setEtapa('inicio');
      return;
    }
    setRefazer(null); recusas.current = 0;
    void gerar(frente);
  };

  // pela galeria: 4 fotos escolhidas, cada uma conferida
  const daGaleria = async (p: Pose, arq: File | undefined) => {
    if (!arq) return;
    const img = await createImageBitmap(arq), c = paraCanvas(img); img.close();
    const det = await detectorDeImagem(), m = medirResultado(c, det.detect(c), p);
    if (!m.ok) { setAviso(t(m.motivo ?? ['Essa foto não serviu.', "That photo didn't work."])); return; }
    const outro = p === 'esquerda' ? fotosRef.current.direita : p === 'direita' ? fotosRef.current.esquerda : undefined;
    if (outro && Math.sign(outro.m.yaw) === Math.sign(m.yaw)) { setAviso(L('As duas fotos de ¾ estão para o mesmo lado.', 'Both ¾ photos face the same way.')); return; }
    const url = await urlDe(c);
    setFotos((f) => { if (f[p]) URL.revokeObjectURL(f[p]!.url); const n = { ...f, [p]: { c, m, url } }; fotosRef.current = n; return n; });
    setAviso(null);
  };
  const todasAsFotos = POSES.every((p) => fotos[p.id]);

  const gerar = async (frente: Foto) => {
    setEtapa('gerando'); setAviso(null);
    try {
      let escolhas = esc;
      if (!rosto) {
        // primeira vez: a cor do cabelo sai da foto (a pessoa troca depois)
        const medida = frente.m.pontos ? corDoCabeloNaFoto(frente.c, frente.m.pontos) : null;
        if (medida) escolhas = { ...esc, cor: corMaisPerto(medida).id };
        setEsc(escolhas);
      }
      const t0 = performance.now();
      const r = await gerarRosto(frente.c, escolhas, sementeDe(idRef.current), (f, et) => setProgresso({ f, etapa: et }));
      track('criar_jogador_gerado', { ms: Math.round(performance.now() - t0), estilo: escolhas.estilo });
      setRosto(r); setEtapa('ajustes');
    } catch (err) {
      console.warn('[criar jogador]', err);
      setAviso(L('Não deu pra criar o rosto com essa foto de frente. Tente de novo, com o rosto inteiro e luz de frente.', "We couldn't build the face from that front photo. Try again, with your whole face and light in front."));
      setEtapa('inicio');
    }
  };
  // ajustes de corte/barba/cor/pele refazem o rosto (alguns segundos)
  const ajustar = async (e: Escolhas) => {
    const fr = fotosRef.current.frente; if (!fr) return;
    setEsc(e); setRefazendo(true);
    try { setRosto(await gerarRosto(fr.c, e, sementeDe(idRef.current))); } finally { setRefazendo(false); }
  };

  const salvar = async () => {
    if (!rosto || !nomeValido(nome)) return;
    const id = existente?.id ?? idRef.current;
    await guardarRosto({ id, forma: rosto.forma, normal: rosto.normal, textura: await texturaEmJpeg(rosto.textura), tom: rosto.tom, cabelo: rosto.cabelo, cabeloMeio: rosto.cabeloMeio, cabeloLeve: rosto.cabeloLeve, escolhas: { ...esc, porte, altura }, criadoEm: new Date().toISOString() });
    const posFinal: PosicaoDoCriado = porte === 'goleiro' ? 'GOL' : pos;
    dispatch({ type: 'CRIAR_JOGADOR_POR_FOTO', id, nome: nome.trim(), pos: posFinal, pe });
    track('criar_jogador_salvo', { refez: !!existente });
    soltarFotos(); // as fotos já não servem: somem agora
    // já tem perfil lendário desta posição → pronto; senão, o sorteio
    if (lendaAtual?.pos === posFinal) setEtapa('pronto'); else { setPosDoSorteio(posFinal); setEtapa('sorteio'); }
  };
  const sortearAgora = () => {
    if (!existente) return;
    setNome(existente.name);
    setPosDoSorteio(existente.pos as PosicaoDoCriado);
    setEtapa('sorteio');
  };
  const apagar = async () => {
    if (!existente) return;
    if (!window.confirm(L(`Apagar ${existente.name}? O rosto guardado neste aparelho também é apagado. Não dá pra desfazer.`, `Delete ${existente.name}? The face stored on this device is deleted too. This can't be undone.`))) return;
    await apagarRosto(existente.id);
    dispatch({ type: 'APAGAR_JOGADOR_POR_FOTO', id: existente.id });
    track('criar_jogador_apagado', {});
  };

  const kit = camisaDoClube(clube);
  const numero = existente?.num ?? 10;
  const voltar = () => { if (etapa === 'inicio' || etapa === 'pronto') nav(-1); else if (etapa !== 'gerando') setEtapa('inicio'); };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div role="dialog" aria-label={L('Crie seu jogador', 'Create your player')} className="fixed inset-0 z-[10001] flex justify-center bg-asfalto-27 text-papel" style={{ height: '100dvh' }} data-criar-jogador={etapa}>
      <div className="flex h-full w-full max-w-[520px] flex-col" style={{ paddingTop: 'max(10px, env(safe-area-inset-top))', paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}>
        <header className="flex shrink-0 items-center justify-between px-4 pb-2">
          <button type="button" onClick={voltar} className="min-h-[44px] rounded-full bg-white/10 px-4 text-sm font-bold">← {L('Voltar', 'Back')}</button>
          <h1 className="font-display text-lg font-black tracking-wide">{L('CRIE SEU JOGADOR', 'CREATE YOUR PLAYER')}</h1>
          <span className="w-[76px]" />
        </header>
        {aviso && <div role="alert" className="mx-4 mb-2 shrink-0 rounded-xl bg-red-900/80 px-3 py-2.5 text-sm">{aviso}
          {refazer && etapa === 'inicio' && (
            <button type="button" data-refazer-selfie onClick={() => { const r = refazer; setRefazer(null); setAviso(null); setCaptura(r); }} className="mt-2 block min-h-[48px] w-full rounded-xl bg-lime-400 text-sm font-black text-black">
              {refazer.length === 1 ? L('Refazer a selfie', 'Redo the selfie') : L('Refazer a frente e a selfie', 'Redo front photo and selfie')}
            </button>
          )}
        </div>}

        {etapa === 'inicio' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
            <p className="font-display text-3xl font-black leading-none">{L('VOCÊ EM CAMPO,', 'YOU ON THE PITCH,')}<br /><span className="text-lime-400">{L('COM O SEU ROSTO.', 'WITH YOUR FACE.')}</span></p>
            <ol className="mt-4 space-y-2 text-sm">
              {[
                ['1', L('Segure o celular em pé, na altura dos olhos, com luz de frente.', 'Hold your phone upright at eye level, with light in front of you.')],
                ['2', L('4 fotos guiadas: de frente, um lado, o outro lado e queixo erguido. Elas saem sozinhas.', '4 guided photos: front, one side, the other side and chin up. They are taken automatically.')],
                ['3', L('Uma selfie ao vivo (piscar e virar) prova que é você.', 'A live selfie (blink and turn) proves it is you.')],
                ['4', L('Escolha corte, barba, porte e altura vendo seu jogador em 3D.', 'Pick haircut, beard, build and height while seeing your player in 3D.')],
                ['5', L('Sorteio do perfil lendário: ele nasce com força 89 no estilo de um craque da posição.', 'Legendary profile draw: your player starts at 89 in the style of a great of that position.')],
              ].map(([n, x]) => <li key={n} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lime-400 text-xs font-black text-black">{n}</span><span>{x}</span></li>)}
            </ol>
            <div className="mt-4 rounded-xl bg-white/5 p-3 text-xs leading-snug text-white/80">
              <b className="text-papel">{L('Suas fotos não saem do seu celular.', 'Your photos never leave your phone.')}</b> {L('O rosto é montado aqui mesmo e as fotos somem quando você salva ou sai. Fica guardado neste aparelho só a forma da cabeça, a pele e o cabelo do jogador. Um jogador por time, não se vende.', 'The face is built right here and the photos are gone when you save or leave. Only the head shape, skin and hair stay on this device. One player per team, not for sale.')}
            </div>
            {existente && (
              <div className="mt-3 rounded-xl bg-white/10 p-3 text-xs">
                {L(`Você já criou ${existente.name}. Criar de novo troca o rosto dele.`, `You already created ${existente.name}. Creating again replaces the face.`)}{' '}
                {lendaAtual && <>{L('Joga como', 'Plays like')} <b>{nomeDaLenda(lendaAtual, en)}</b>. </>}
                <button type="button" onClick={() => void apagar()} className="underline">{L('Apagar jogador', 'Delete player')}</button>
                {!lendaAtual && (
                  <button type="button" onClick={sortearAgora} data-sortear-agora className="mt-2 block min-h-[48px] w-full rounded-xl bg-lime-400 text-sm font-black text-black">
                    {L(`Sortear o perfil lendário de ${existente.name}`, `Draw ${existente.name}'s legendary profile`)}
                  </button>
                )}
              </div>
            )}
            <div className="mt-auto space-y-2 pt-4">
              <label className="flex items-start gap-3 rounded-xl bg-white/5 p-3 text-sm"><input type="checkbox" checked={maior} onChange={(e) => setMaior(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{L('Tenho 18 anos ou mais.', 'I am 18 or older.')}</span></label>
              <label className="flex items-start gap-3 rounded-xl bg-white/5 p-3 text-sm"><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{L('Autorizo usar meu rosto (dado biométrico) só para criar meu jogador, processado no meu aparelho. Posso apagar quando quiser.', 'I allow my face (biometric data) to be used only to create my player, processed on my device. I can delete it anytime.')}</span></label>
              <button type="button" disabled={!maior || !aceito} onClick={() => comecar(false)} className="min-h-[56px] w-full rounded-2xl bg-lime-400 text-lg font-black text-black disabled:opacity-40">{L('Abrir a câmera', 'Open the camera')}</button>
              <button type="button" disabled={!maior || !aceito} onClick={() => comecar(true)} className="min-h-[44px] w-full rounded-2xl text-sm font-bold text-white/80 underline disabled:opacity-40">{L('Usar fotos da galeria', 'Use photos from gallery')}</button>
            </div>
          </div>
        )}

        {etapa === 'galeria' && (
          <div className="flex min-h-0 flex-1 flex-col px-4">
            <p className="mb-2 text-sm text-white/80">{L('Escolha uma foto para cada ângulo. Depois, a selfie ao vivo é pela câmera.', 'Pick one photo for each angle. Then the live selfie is taken with the camera.')}</p>
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
              {POSES.map((p) => {
                const f = fotos[p.id];
                return (
                  <label key={p.id} className="relative flex min-h-0 cursor-pointer flex-col overflow-hidden rounded-xl bg-white/5">
                    {f ? <img src={f.url} alt="" className="min-h-0 flex-1 object-cover" /> : <span className="flex flex-1 items-center justify-center p-3 text-center text-xs text-white/60">{t(p.dica)}</span>}
                    <span className="bg-black/50 py-1.5 text-center text-xs font-bold">{f ? '✓ ' : '+ '}{t(p.nome)}</span>
                    <input type="file" accept="image/*" className="hidden" data-pose={p.id} onChange={(e) => { void daGaleria(p.id, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                );
              })}
            </div>
            <div className="mt-3 space-y-2">
              {TESTE && (
                <label className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-2xl bg-white/10 text-sm font-bold">
                  {L('Selfie (teste)', 'Selfie (test)')}<input type="file" accept="image/*" className="hidden" data-selfie-teste onChange={async (e) => { const a = e.target.files?.[0]; if (!a) return; const img = await createImageBitmap(a), c = paraCanvas(img); const det = await detectorDeImagem(); await conferirSelfie({ c, m: medirResultado(c, det.detect(c)) }); }} />
                </label>
              )}
              <button type="button" disabled={!todasAsFotos} onClick={() => setCaptura(['vida'])} className="min-h-[56px] w-full rounded-2xl bg-lime-400 text-lg font-black text-black disabled:opacity-40">{L('Selfie ao vivo →', 'Live selfie →')}</button>
            </div>
          </div>
        )}

        {etapa === 'gerando' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="h-16 w-16 animate-spin rounded-full border-4 border-white/15 border-t-lime-400" aria-hidden />
            <div className="text-lg font-bold">{t(progresso.etapa) || L('Começando…', 'Starting…')}</div>
            <div className="h-3 w-full max-w-[320px] overflow-hidden rounded-full bg-white/10"><div className="h-full bg-lime-400 transition-[width]" style={{ width: `${Math.round(progresso.f * 100)}%` }} /></div>
            <div className="text-xs text-white/60">{L('Montando no seu aparelho — nada é enviado.', 'Building on your device — nothing is uploaded.')}</div>
          </div>
        )}

        {etapa === 'ajustes' && rosto && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative h-[46%] shrink-0 overflow-hidden">
              <Suspense fallback={<div className="flex h-full items-center justify-center text-sm">{L('Carregando o 3D…', 'Loading 3D…')}</div>}>
                <Previa3D rosto={rosto} porte={porte} altura={altura} nome={nome || 'OLE'} numero={numero} camisa={kit.primaria} detalhe={kit.secundaria} perto={perto} />
              </Suspense>
              <div className="absolute right-3 top-3 flex gap-1 rounded-xl bg-black/40 p-1">
                <Chip ativo={perto} onClick={() => setPerto(true)}>{L('Rosto', 'Face')}</Chip>
                <Chip ativo={!perto} onClick={() => setPerto(false)}>{L('Corpo', 'Body')}</Chip>
              </div>
              {refazendo && <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-bold">{L('Refazendo…', 'Updating…')}</div>}
            </div>
            <div className="flex shrink-0 gap-1 border-b border-white/10 px-2" role="tablist">
              {([['cabelo', ['Cabelo', 'Hair']], ['rosto', ['Barba e pele', 'Beard & skin']], ['corpo', ['Corpo', 'Body']], ['dados', ['Nome e posição', 'Name & position']]] as [Aba, [string, string]][]).map(([id, n]) => (
                <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)} className={`min-h-[44px] flex-1 border-b-[3px] text-xs font-bold ${aba === id ? 'border-lime-400 text-papel' : 'border-transparent text-white/60'}`}>{t(n)}</button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
              {aba === 'cabelo' && <>
                <div className="flex flex-wrap gap-1.5">{ESTILOS.map((e) => <Chip key={e.id} ativo={esc.estilo === e.id} onClick={() => void ajustar({ ...esc, estilo: e.id })}>{t(e.nome)}</Chip>)}</div>
                <div className="flex flex-wrap gap-2.5 pt-1">{CORES_DE_CABELO.map((c) => <button key={c.id} type="button" aria-label={t(c.nome)} aria-pressed={esc.cor === c.id} onClick={() => void ajustar({ ...esc, cor: c.id })} className={`h-11 w-11 rounded-full border-[3px] ${esc.cor === c.id ? 'border-lime-400' : 'border-white/20'}`} style={{ background: c.hex }} />)}</div>
              </>}
              {aba === 'rosto' && <>
                <div className="flex flex-wrap gap-1.5">{BARBAS.map((b) => <Chip key={b.id} ativo={esc.barba === b.id} onClick={() => void ajustar({ ...esc, barba: b.id })}>{t(b.nome)}</Chip>)}</div>
                <label className="block pt-2"><span className="font-bold">{L('Tom de pele', 'Skin tone')}</span>
                  <input type="range" min={0.8} max={1.2} step={0.05} value={esc.pele} onChange={(e) => setEsc({ ...esc, pele: Number(e.target.value) })} onPointerUp={() => void ajustar(esc)} onKeyUp={() => void ajustar(esc)} className="mt-2 w-full" /></label>
              </>}
              {aba === 'corpo' && <>
                <div className="flex flex-wrap gap-1.5">{PORTES.map((p) => <Chip key={p.id} ativo={porte === p.id} onClick={() => setPorte(p.id)}>{t(p.nome)}</Chip>)}</div>
                <label className="block pt-2"><span className="font-bold">{L('Altura', 'Height')}: {altura.toFixed(2)} m</span>
                  <input type="range" min={1.6} max={2.0} step={0.01} value={altura} onChange={(e) => setAltura(Number(e.target.value))} className="mt-2 w-full" /></label>
              </>}
              {aba === 'dados' && <>
                <label className="block"><span className="font-bold">{L('Nome', 'Name')}</span>
                  <input value={nome} maxLength={22} onChange={(e) => setNome(e.target.value)} className="mt-1 w-full rounded-xl bg-white/10 px-3 py-3 text-base" placeholder={L('Seu nome de jogador', 'Your player name')} /></label>
                <label className="block"><span className="font-bold">{L('Posição', 'Position')}</span>
                  <select value={porte === 'goleiro' ? 'GOL' : pos} disabled={porte === 'goleiro'} onChange={(e) => setPos(e.target.value as PosicaoDoCriado)} className="mt-1 w-full rounded-xl bg-white/10 px-3 py-3 text-base">
                    {POSICOES_DO_CRIADO.map((p) => <option key={p} value={p} className="text-black">{t(NOME_DA_POSICAO[p])}</option>)}
                  </select></label>
                <div><span className="font-bold">{L('Pé', 'Foot')}</span>
                  <div className="mt-1 flex gap-1.5"><Chip ativo={pe === 'right'} onClick={() => setPe('right')}>{L('Direito', 'Right')}</Chip><Chip ativo={pe === 'left'} onClick={() => setPe('left')}>{L('Esquerdo', 'Left')}</Chip></div></div>
              </>}
            </div>
            <div className="shrink-0 px-4 pt-2">
              <button type="button" disabled={refazendo} onClick={() => { if (!nomeValido(nome)) { setAba('dados'); return; } void salvar(); }} className="min-h-[56px] w-full rounded-2xl bg-lime-400 text-lg font-black text-black disabled:opacity-40">
                {nomeValido(nome) ? L('Salvar jogador', 'Save player') : L('Dê um nome ao jogador →', 'Name your player →')}
              </button>
            </div>
          </div>
        )}

        {etapa === 'sorteio' && (existente ?? null) && (
          <Sorteio
            pos={posDoSorteio}
            semente={clube.id}
            nomeDoJogador={nome.trim() || existente!.name}
            onConfirmar={(l, troca) => {
              dispatch({ type: 'LENDA_DO_CRIADO', id: existente!.id, lenda: l.id, troca });
              track('criar_jogador_lenda', { lenda: l.id, troca });
              setEtapa('pronto');
            }}
          />
        )}

        {etapa === 'pronto' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="font-display text-4xl font-black">{nome.toUpperCase()}</div>
            {lendaAtual && <div className="rounded-full bg-lime-400/15 px-4 py-1.5 text-sm font-bold text-lime-300">{L('Joga como', 'Plays like')} {nomeDaLenda(lendaAtual, en)} · OVR 89</div>}
            <p className="text-base">{L('Já está no seu elenco. Escale seu jogador e veja seu rosto na partida 3D (Legacy TV).', 'Already in your squad. Put your player in the lineup and see your face in the 3D match (Legacy TV).')}</p>
            <p className="text-xs text-white/60">{L('As fotos já foram apagadas. O rosto fica só neste aparelho.', 'The photos are already deleted. The face stays only on this device.')}</p>
            <div className="mt-2 flex w-full flex-col gap-2">
              <button type="button" onClick={() => nav('/clube/elenco')} className="min-h-[56px] rounded-2xl bg-lime-400 text-lg font-black text-black">{L('Ver no elenco', 'See in squad')}</button>
              <button type="button" onClick={() => nav('/')} className="min-h-[48px] rounded-2xl bg-white/10 text-sm font-black">{L('Jogar', 'Play')}</button>
            </div>
          </div>
        )}
      </div>

      {captura && <CapturaGuiada etapas={captura} onSair={() => setCaptura(null)} onFim={(f, s) => void fimDaCaptura(f, s)} />}
      {deitado && (
        <div className="fixed inset-0 z-[10003] flex flex-col items-center justify-center gap-4 bg-asfalto-27 p-8 text-center">
          <div className="text-6xl" aria-hidden>📱↻</div>
          <div className="text-xl font-black">{L('Vire o celular em pé', 'Turn your phone upright')}</div>
          <div className="text-sm text-white/70">{L('As fotos do rosto saem certas só com o celular na vertical.', 'Face photos only come out right with the phone held upright.')}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}
