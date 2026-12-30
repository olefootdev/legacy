/**
 * O MURO (docs/HISTORIA.md) — o filtro do nome público. PURO: o aparelho avisa com ele, o servidor manda com ele.
 * Regra do fundador: público só com primeiro nome ou apelido. Na dúvida, recusa: o nome continua valendo no cartão da pessoa.
 */
export const LETRAS_NO_MURO = 18;
export type MotivoDaRecusa = 'vazio' | 'simbolo' | 'sobrenome' | 'palavra';

/** Palavra que pode vir antes do nome: "Dona Zefa", "Tio Beto". */
const TRATO = new Set(['seu', 'dona', 'dom', 'tio', 'tia', 'ti', 'vo', 'vovo', 'vozinho', 'vozinha', 'pai', 'mae', 'painho', 'mainha', 'padrinho', 'madrinha', 'mestre', 'professor', 'professora', 'prof', 'primo', 'prima', 'irmao', 'irma', 'meu', 'minha', 'nego', 'nega', 'grandpa', 'grandma', 'uncle', 'aunt', 'coach', 'dad', 'mom', 'big', 'old']);
const LIGA = new Set(['do', 'da', 'de', 'dos', 'das', 'e']);
const SOBRENOME = new Set('silva santos souza sousa oliveira lima pereira ferreira costa rodrigues almeida nascimento alves carvalho araujo ribeiro gomes martins rocha barbosa barros freitas cardoso teixeira correia correa cunha moreira mendes nunes vieira batista dias castro campos fernandes andrade ramos moura cavalcanti cavalcante monteiro melo mello azevedo pinto duarte machado marques lopes fonseca borges farias aguiar miranda nogueira macedo siqueira guimaraes assis bezerra jesus'.split(' '));

/** Só recusa quando a palavra inteira é esta (curtas demais para procurar no meio de um nome). */
const INTEIRAS = new Set('cu cus pau rola pica pinto xota xana cona puta puto putas putos gay bicha viado viadao traveco sapatao fdp pqp vsf tnc krl crl sexo sex anal nazi ss kkk porra merda bosta corno otario otaria idiota imbecil babaca fuck shit bitch dick cunt fag nude nudes pedo macaco macaca crioulo judeu aleijado mongol retardado retardada demonio satanas'.split(' '));
/** Recusa em qualquer lugar do nome, mesmo grudada ou com letra trocada por número. */
const PEDACOS = ['caralh', 'bucet', 'boquet', 'punhet', 'siriric', 'piroc', 'cacete', 'arromb', 'vagabund', 'putari', 'filhodaput', 'filhadaput', 'vaisefud', 'vaitoma', 'foder', 'fodase', 'fudido', 'cuzao', 'cuzin', 'hitler', 'nazis', 'estupr', 'pedofil', 'porno', 'xvideo', 'nigger', 'nigga', 'faggot', 'fuck', 'pussy', 'whore', 'macacad', 'negrofed', 'suicid', 'ildeput'];
const TROCA: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i' };

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const juntarRepetidas = (t: string) => t.replace(/(.)\1+/g, '$1');

/** Nome pronto para o muro, ou o motivo de não ir. */
export function filtrarNome(bruto: unknown): { ok: true; nome: string } | { ok: false; motivo: MotivoDaRecusa } {
  const nome = typeof bruto === 'string' ? bruto.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  if (!nome) return { ok: false, motivo: 'vazio' };
  const cru = semAcento(nome);
  const trocado = cru.replace(/[0134578 9@$!]/g, (c) => TROCA[c] ?? '');
  const palavras = cru.split(/[ .'’-]+/).filter(Boolean);
  const colado = trocado.replace(/[^a-z]/g, '');
  const proibida = (p: string) => INTEIRAS.has(p) || INTEIRAS.has(juntarRepetidas(p));
  if ([...palavras, colado, ...cru.split(' ').map((p) => p.replace(/./g, (c) => TROCA[c] ?? c).replace(/[^a-z]/g, ''))].some(proibida)
    || PEDACOS.some((p) => colado.includes(p) || juntarRepetidas(colado).includes(juntarRepetidas(p)))) return { ok: false, motivo: 'palavra' };
  // Só o alfabeto do português e do inglês: letra parecida de outro alfabeto é o jeito clássico de furar filtro.
  if (nome.length > LETRAS_NO_MURO || !/^[a-zà-öø-ÿ]+(?:[ '’-][a-zà-öø-ÿ]+)*$/i.test(nome)) return { ok: false, motivo: 'simbolo' };
  const partes = cru.split(' ');
  const resto = partes.length > 1 && TRATO.has(partes[0]!) ? partes.slice(1) : partes;
  const umNome = resto.length === 1 || (resto.length === 3 && LIGA.has(resto[1]!));
  if (!umNome || palavras.slice(1).some((p) => p !== resto[0] && SOBRENOME.has(p))) return { ok: false, motivo: 'sobrenome' };
  return { ok: true, nome };
}
