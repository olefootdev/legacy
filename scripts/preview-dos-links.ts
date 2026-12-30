/**
 * A IMAGEM CERTA NO WHATSAPP (docs/HISTORIA.md). O leitor de link não roda o jogo: lê o HTML e vai embora. Então cada
 * endereço que se manda ganha uma cópia do index.html com o título e a imagem dele: /muro, /segura e /segura/0…20.
 * É arquivo parado, sem Worker nem servidor acordado; o jogo que abre é o mesmo.
 */
const SITE = 'https://game.olefoot.ai';
export function paginasDeLink(): { arquivo: string; titulo: string; descricao: string; imagem: string }[] {
  const segura = 'Aos 70 minutos, ganhando por 1 a 0. Dá para jogar agora, sem conta.';
  return [
    { arquivo: 'muro', titulo: 'E o teu 9 de respeito?', descricao: 'Quem te ensinou a amar o jogo? Escreva o nome na parede.', imagem: 'muro' },
    { arquivo: 'segura', titulo: 'Segura a bronca', descricao: segura, imagem: 'segura' },
    ...Array.from({ length: 21 }, (_, m) => ({ arquivo: `segura/${m}`, titulo: `Eu segurei ${m} ${m === 1 ? 'minuto' : 'minutos'}. E você?`, descricao: segura, imagem: `segura-${m}` })),
  ];
}
export function comPreview(html: string, p: { arquivo: string; titulo: string; descricao: string; imagem: string }): string {
  const url = `${SITE}/og/${p.imagem}.jpg`;
  const troca: Record<string, string> = {
    description: p.descricao, 'og:title': p.titulo, 'og:description': p.descricao, 'og:image': url, 'og:url': `${SITE}/${p.arquivo}`,
    'twitter:title': p.titulo, 'twitter:description': p.descricao, 'twitter:image': url,
  };
  let out = html;
  for (const [k, v] of Object.entries(troca)) {
    const re = new RegExp(`(<meta (?:name|property)="${k}" content=")[^"]*(")`);
    if (!re.test(out)) throw new Error(`index.html sem a tag ${k}: o preview do link sairia errado`);
    out = out.replace(re, `$1${v}$2`);
  }
  return out.replace(/<title>[^<]*<\/title>/, `<title>${p.titulo}</title>`)
    .replace('</title>', '</title>\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />');
}
