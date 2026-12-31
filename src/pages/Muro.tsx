/** /muro — "E o seu?" (docs/HISTORIA.md). Funciona sem conta; privado por padrão. */
import { useEffect, useState } from 'react';
import { BotaoRua, SecaoRua, TopoPagina } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { shareImageWithText } from '@/lib/shareImage';
import { desenharCartao } from '@/historia/cartaoDoMuro';
import { LETRAS_DO_NOME, limparNome } from '@/historia/historia';
import { apagarDoMuro, contar, denunciar, guardar, lerGuardado, listarMuro, publicar, type NomeNoMuro } from '@/historia/muroClient';

const TEXTO = L('Esse é o meu 9 de respeito. E o seu? https://game.olefoot.ai/muro', 'This is my 9 of respect. And yours? https://game.olefoot.ai/muro');

function Parede({ meu, versao }: { meu?: string; versao: number }) {
  const [nomes, setNomes] = useState<NomeNoMuro[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  useEffect(() => { let vivo = true; void listarMuro().then((n) => { if (vivo) setNomes(n); }); return () => { vivo = false; }; }, [versao]);
  if (!nomes?.length) return null;
  return (
    <section className="flex flex-col gap-4">
      <SecaoRua label={L('O muro de todo mundo', 'Everyone’s wall')} />
      <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        {nomes.map((n, i) => (
          <li key={n.id} className="flex items-center gap-2">
            <button type="button" aria-expanded={aberto === n.id} onClick={() => { setAviso(''); setAberto(aberto === n.id ? null : n.id); }}
              className={`min-h-[48px] font-spray uppercase leading-none ${n.id === meu ? 'text-rua' : 'text-cal'}`} style={{ fontSize: [30, 22, 38, 26][i % 4] }}>{n.nome}</button>
            {aberto === n.id && n.id !== meu ? (
              <button type="button" className="min-h-[48px] px-2 text-[15px] text-suave underline" onClick={() => { void denunciar(n.id).then((ok) => { if (ok) setNomes((l) => l?.filter((x) => x.id !== n.id) ?? l); setAviso(ok ? L('Obrigado. Vamos olhar.', 'Thank you. We will review it.') : L('Não deu para denunciar agora. Tente de novo.', 'Couldn’t report it now. Try again.')); }); }}>{L('Denunciar', 'Report')}</button>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-suave" aria-live="polite">{aviso || L('Toque num nome para denunciar.', 'Tap a name to report it.')}</p>
    </section>
  );
}

export default function Muro() {
  const dispatch = useGameDispatch();
  const temClube = useGameStore((s) => !!s.userSettings?.managerProfile);
  const doClube = useGameStore((s) => s.historia?.nome9);
  const [g, setG] = useState(lerGuardado);
  const [nome, setNome] = useState(() => lerGuardado().nome ?? doClube ?? '');
  const [cartao, setCartao] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [versao, setVersao] = useState(0);
  useEffect(() => { contar('muro_abriu'); }, []);

  const escrever = async () => {
    const limpo = nome.trim();
    if (!limpo) return;
    setG(guardar({ nome: limpo }));
    if (temClube) dispatch({ type: 'HISTORIA_NOME', nome: limpo });
    setCartao(await desenharCartao(limpo));
    window.scrollTo(0, 0);
    contar('muro_escreveu');
  };
  const mandar = async () => {
    if (!cartao) return;
    const r = await shareImageWithText({ imageUrl: cartao, text: TEXTO, fileName: 'meu-9.png', title: L('Meu 9 de respeito', 'My 9 of respect') });
    if (r !== 'cancelled') contar('muro_mandou');
  };
  const porNoMuro = async () => {
    setOcupado(true); setAviso('');
    const r = await publicar(g.nome ?? '');
    if (r.ok === false) setAviso(r.aviso);
    else { setG(guardar({ publico: r.publico })); setVersao((v) => v + 1); contar('muro_publicou'); }
    setOcupado(false);
  };
  const tirar = async () => {
    if (!g.publico) return;
    setOcupado(true); setAviso('');
    if (await apagarDoMuro(g.publico.id, g.publico.chave)) { setG(guardar({ publico: undefined })); setVersao((v) => v + 1); setAviso(L('Apagado do muro público.', 'Removed from the public wall.')); }
    else setAviso(L('Não deu para apagar agora. Tente de novo.', 'Couldn’t remove it now. Try again.'));
    setOcupado(false);
  };

  return (
    <main className="min-h-svh bg-asfalto-27 text-papel">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8 px-3.5 pb-16 pt-[max(14px,env(safe-area-inset-top))]">
        {!cartao ? (
          <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); void escrever(); }}>
            <TopoPagina titulo={L('O Muro', 'The Wall')} arte="amigo" voltar="/" className="min-h-[190px]" />
            <label htmlFor="muro-nome" className="font-voz text-[clamp(38px,11vw,60px)] leading-[0.95]">{L('Quem te ensinou a amar o jogo?', 'Who taught you to love the game?')}</label>
            <input id="muro-nome" value={nome} onChange={(e) => setNome(limparNome(e.target.value))} maxLength={LETRAS_DO_NOME} autoComplete="off" enterKeyHint="done"
              placeholder={L('Seu Nelson, Vó Lurdes, Tia Rê', 'Grandpa Joe, Aunt Rose')}
              style={{ fontSize: 'clamp(30px, 9vw, 46px)' }}
              className="min-h-[68px] w-full border-b-4 border-cal bg-transparent font-spray uppercase text-cal outline-none placeholder:text-[17px] placeholder:text-mudo focus-visible:border-rua" />
            <BotaoRua type="submit" className="w-full" disabled={!nome.trim()}>{L('Escrever', 'Write it')}</BotaoRua>
            <p className="text-[15px] text-suave">{L('Só você vê, até mandar.', 'Only you see it until you send it.')}</p>
          </form>
        ) : (
          <>
            <img src={cartao} alt={L(`Meu 9 de respeito é ${g.nome}. E o seu?`, `My 9 of respect is ${g.nome}. And yours?`)} className="w-full" />
            <div className="flex flex-col gap-3">
              <BotaoRua className="w-full" onClick={() => void mandar()}>{L('Mandar', 'Send')}</BotaoRua>
              <div className="flex flex-wrap justify-between gap-x-5 font-impact text-[15px] uppercase text-suave">
                <a href={cartao} download="meu-9.png" className="inline-flex min-h-[48px] items-center">{L('Baixar', 'Download')}</a>
                <button type="button" className="min-h-[48px] uppercase" onClick={() => { setCartao(null); setAviso(''); }}>{L('Trocar nome', 'Change name')}</button>
              </div>
            </div>
            {!temClube ? (
              <section className="flex flex-col gap-3 border-l-[5px] border-rua bg-concreto px-4 py-4">
                <h2 className="font-voz text-[28px] leading-none">{L('Leve esse nome pro seu clube', 'Take this name to your club')}</h2>
                <BotaoRua variante="contorno" to="/register" className="w-full">{L('Criar clube', 'Create club')}</BotaoRua>
              </section>
            ) : <BotaoRua variante="contorno" to="/historia" className="w-full">{L('Ver história', 'See story')}</BotaoRua>}
            <section className="flex flex-col gap-3">
              <h2 className="font-impact text-[24px] uppercase leading-none">{L('Muro público', 'Public wall')}</h2>
              {g.publico ? (
                <>
                  <p className="text-[15px] leading-snug">{L(`${g.publico.nome} está no muro de todo mundo.`, `${g.publico.nome} is on everyone’s wall.`)}</p>
                  <BotaoRua variante="contorno" className="w-full" busy={ocupado} onClick={() => void tirar()}>{L('Apagar', 'Remove')}</BotaoRua>
                </>
              ) : (
                <>
                  <p className="text-[15px] leading-snug text-suave">{L('Mostre a todos. Só primeiro nome ou apelido; apague quando quiser.', 'Show everyone. First name or nickname only; remove it any time.')}</p>
                  <BotaoRua variante="contorno" className="w-full" busy={ocupado} onClick={() => void porNoMuro()}>{L('Publicar', 'Publish')}</BotaoRua>
                </>
              )}
              <p className="text-[14px] text-rua" aria-live="polite">{aviso}</p>
            </section>
            <Parede meu={g.publico?.id} versao={versao} />
          </>
        )}
      </div>
    </main>
  );
}
