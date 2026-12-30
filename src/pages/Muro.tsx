/** /muro — "E o teu?" (docs/HISTORIA.md). Funciona sem conta; privado por padrão. */
import { useEffect, useState } from 'react';
import { BotaoRua, SecaoRua } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { shareImageWithText } from '@/lib/shareImage';
import { desenharCartao } from '@/historia/cartaoDoMuro';
import { LETRAS_DO_NOME, limparNome } from '@/historia/historia';
import { apagarDoMuro, contar, denunciar, guardar, lerGuardado, listarMuro, publicar, type NomeNoMuro } from '@/historia/muroClient';

const TEXTO = L('Esse é o meu 9 de respeito. E o teu? https://game.olefoot.ai/muro', 'This is my 9 of respect. And yours? https://game.olefoot.ai/muro');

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
              className={`min-h-[44px] font-spray uppercase leading-none ${n.id === meu ? 'text-rua' : 'text-cal'}`} style={{ fontSize: [30, 22, 38, 26][i % 4] }}>{n.nome}</button>
            {aberto === n.id && n.id !== meu ? (
              <button type="button" className="min-h-[44px] px-2 font-prova text-[12px] text-suave underline" onClick={() => { void denunciar(n.id).then((ok) => { if (ok) setNomes((l) => l?.filter((x) => x.id !== n.id) ?? l); setAviso(ok ? L('Obrigado. Esse nome saiu da sua vista e vai ser olhado.', 'Thank you. That name is hidden for you and will be reviewed.') : L('Não deu para denunciar agora. Tente de novo.', 'Couldn’t report it now. Try again.')); }); }}>{L('Denunciar', 'Report')}</button>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="font-prova text-[12px] text-suave" aria-live="polite">{aviso || L('Viu um nome que não devia estar aqui? Toque nele para denunciar.', 'See a name that shouldn’t be here? Tap it to report.')}</p>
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
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8 px-5 pb-16 pt-[max(28px,env(safe-area-inset-top))]">
        {!cartao ? (
          <form className="flex min-h-[72svh] flex-col justify-center gap-6" onSubmit={(e) => { e.preventDefault(); void escrever(); }}>
            <span className="font-voz text-[27px] leading-none text-rua">{L('9 de Respeito', '9 of Respect')}</span>
            <label htmlFor="muro-nome" className="font-voz text-[clamp(46px,13vw,68px)] leading-[0.95]">{L('Quem te ensinou a amar o jogo?', 'Who taught you to love the game?')}</label>
            <input id="muro-nome" value={nome} onChange={(e) => setNome(limparNome(e.target.value))} maxLength={LETRAS_DO_NOME} autoComplete="off" enterKeyHint="done"
              placeholder={L('Seu Nelson, Vó Lurdes, Tia Rê', 'Grandpa Joe, Aunt Rose')}
              style={{ fontSize: 'clamp(30px, 9vw, 46px)' }}
              className="min-h-[68px] w-full border-b-4 border-cal bg-transparent font-spray uppercase text-cal outline-none placeholder:text-[17px] placeholder:text-mudo focus-visible:border-rua" />
            <BotaoRua type="submit" className="w-full" disabled={!nome.trim()}>{L('Escrever na parede', 'Write it on the wall')}</BotaoRua>
            <p className="font-prova text-[12px] leading-relaxed text-suave">{L('Não precisa de conta. O nome fica só no seu aparelho; ninguém vê se você não mandar.', 'No account needed. The name stays on your device; nobody sees it unless you send it.')}</p>
          </form>
        ) : (
          <>
            <img src={cartao} alt={L(`Meu 9 de respeito é ${g.nome}. E o teu?`, `My 9 of respect is ${g.nome}. And yours?`)} className="w-full" />
            <div className="flex flex-col gap-3">
              <BotaoRua className="w-full" onClick={() => void mandar()}>{L('Mandar o cartão', 'Send the card')}</BotaoRua>
              <p className="text-[15px] leading-snug text-suave">{L('Mande para essa pessoa, ou para quem lembra dela.', 'Send it to that person, or to someone who remembers them.')}</p>
              <div className="flex flex-wrap justify-between gap-x-5 font-impact text-[15px] uppercase text-suave">
                <a href={cartao} download="meu-9.png" className="inline-flex min-h-[44px] items-center">{L('Baixar o cartão', 'Download the card')}</a>
                <button type="button" className="min-h-[44px] uppercase" onClick={() => { setCartao(null); setAviso(''); }}>{L('Trocar o nome', 'Change the name')}</button>
              </div>
            </div>
            {!temClube ? (
              <section className="flex flex-col gap-3 border-l-[5px] border-rua bg-concreto px-4 py-4">
                <h2 className="font-voz text-[28px] leading-none">{L('Guarde esse nome para sempre', 'Keep this name forever')}</h2>
                <p className="text-[15px] leading-snug text-suave">{L('Com um clube seu, ele joga com você até o último capítulo.', 'With your own club, it plays alongside you to the last chapter.')}</p>
                <BotaoRua variante="contorno" to="/register" className="w-full">{L('Criar meu clube', 'Create my club')}</BotaoRua>
              </section>
            ) : <BotaoRua variante="contorno" to="/historia" className="w-full">{L('Ir para a história', 'Go to the story')}</BotaoRua>}
            <section className="flex flex-col gap-3">
              <SecaoRua label={L('Muro público', 'Public wall')} />
              {g.publico ? (
                <>
                  <p className="text-[15px] leading-snug">{L(`${g.publico.nome} está no muro de todo mundo.`, `${g.publico.nome} is on everyone’s wall.`)}</p>
                  <BotaoRua variante="contorno" className="w-full" busy={ocupado} onClick={() => void tirar()}>{L('Apagar do muro', 'Remove from the wall')}</BotaoRua>
                </>
              ) : (
                <>
                  <p className="text-[15px] leading-snug text-suave">{L('Se quiser, esse nome também aparece para todo mundo. Só primeiro nome ou apelido, e você apaga quando quiser.', 'If you want, this name can also show for everyone. First name or nickname only, and you can remove it any time.')}</p>
                  <BotaoRua variante="contorno" className="w-full" busy={ocupado} onClick={() => void porNoMuro()}>{L('Pôr no muro público', 'Put it on the public wall')}</BotaoRua>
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
