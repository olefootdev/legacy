/**
 * QUAL CORPO o jogo veste. Em DEV o padrão é o JOHN (corpo comprado) com os Genesis: é o padrão de jogador aprovado
 * pelo fundador (05/12). Ele fica fora do git público: o build publicado o recebe do repositório PRIVADO olefootdev/olefoot-arte
 * (publicar.yml copia para public/partida3d/comprado/ e liga VITE_CORPO=john; licença conferida pelo fundador em 11/12).
 * Sem VITE_CORPO=john o build publicado ainda cai no CORPO LIVRE (MakeHuman CC0) — some quando o livre for apagado.
 * `?corpo=livre` (DEV) mostra o livre, pra comparar.
 */
const JOHN_NO_AR = import.meta.env?.VITE_CORPO === 'john';
export const CORPO_COMPRADO = (!!import.meta.env?.DEV || JOHN_NO_AR) && !(typeof location !== 'undefined' && /[?&]corpo=livre/.test(location.search));
export const PASTA_CORPO = CORPO_COMPRADO ? '/partida3d/comprado/' : '/partida3d/livre/';
export const ARQUIVO_CORPO = CORPO_COMPRADO ? { linha: `${PASTA_CORPO}jogador01.glb`, goleiro: `${PASTA_CORPO}jogador01_goleiro.glb` } : { linha: `${PASTA_CORPO}linha.glb`, goleiro: `${PASTA_CORPO}goleiro.glb` };
/** Peças de pele com textura própria (cabeca, braco, perna, chuteira): `comprado_` no John, `livre_` no nosso. */
export const ehPeca = (material: string, peca = ''): boolean => new RegExp(`^(comprado|livre)_(${peca || '.*'})`, 'i').test(material);
/** Onde a íris está pintada na textura da cabeça (pixels de 1024) e o raio dela. */
export const IRIS_NA_TEXTURA = CORPO_COMPRADO ? { e: [462.9, 551.9], d: [551.6, 551.9], raio: 6 } : { e: [463.2, 552], d: [560.8, 552], raio: 8.2 };
/** Quanto o corpo sobe pra sola (medida na malha) encostar no gramado: só a ponta das travas entra na grama. Em metros, × escala. */
export const SOLA = CORPO_COMPRADO ? 0 : 0.024;
