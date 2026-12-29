// Fonte única do plano "9 de Respeito" (versão 2, cinco dimensões).
// `node docs/reset-2027/gerar.mjs` gera PLANO.md e pagina.html.
export const dims = [
  ['amor', 'Amor pelo futebol', 'É o centro. Se a pessoa não sentir nada, as outras quatro não se sustentam.', 'Cada um dá um nome à camisa 9: quem lhe ensinou a amar o jogo.'],
  ['engajamento', 'Engajamento', 'Um motivo para voltar toda semana, que nunca castiga quem trabalha e tem vida.', 'Chefe anunciado na sexta. A semana é o preparo.'],
  ['expansao', 'Expansão do jogo', 'Cada capítulo deixa um modo que fica para sempre.', 'Sete capítulos, sete partes novas do Olefoot.'],
  ['viral', 'Viral', 'As pessoas compartilham algo delas, não um anúncio nosso.', 'O nome no Muro, o desafio por link e a manchete.'],
  ['comercial', 'Comercial', 'Vende identidade e memória. Nunca vende vitória.', 'Passe, uniforme, camisa com nome, lendas e marcas.'],
];

export const capitulos = [
  { n: 1, nome: 'Chão', lugar: 'O Terrão', chefe: 'Dona Cida', quem: 'dona do campo de terra; depois de vencida, vira a mentora', capa: 'QUEM É ESSE TIME SEM REDE?', exp: 20000,
    cena: 'O campo virou estacionamento de caminhão. Sobrou um gol sem rede e, na parede, a marca de uma camisa 9 que alguém arrancou. Cida entrega um giz: "Antes de jogar aqui, escreve quem te ensinou." Você escreve um nome. O jogo guarda.',
    jogo: 'Time fechado e simples. Ensina escalação, plano de jogo e a primeira ordem.', escolha: 'O craque que você criou começa jogando ou no banco.', perdeu: 'Você varre o campo com ela e joga de novo.',
    amor: 'Chinelo de trave, terra na meia, o primeiro campo da vida.', engajamento: 'Ficha do chefe: três sinais do jogo dela e três jeitos de se preparar.', expansao: 'O Muro: a parede de nomes e medalhas de cada manager.', viral: '"Meu 9 de respeito é…": um cartão só com o nome e a frase.', comercial: 'Nada à venda. O primeiro capítulo é um presente.' },
  { n: 2, nome: 'Corre', lugar: 'O Morro', chefe: 'Mola', quem: 'entrega de moto de dia, contra-ataque de noite', capa: 'SUBIU O MORRO E DESCEU COM TRÊS PONTOS', exp: 30000,
    cena: 'Campo inclinado, torcida na laje. Mola não fala: aponta o relógio. Lá em cima já sabem que Ícaro, seu antigo sócio, está comprando campo por campo, e que ele manda dinheiro para você também.',
    jogo: 'Entrega a bola e mata no espaço. Quem ataca sem cobertura paga.', escolha: 'Aceitar o dinheiro do Ícaro ou subir devendo. Isso volta no capítulo 7.', perdeu: 'Mola mostra o minuto em que você se abriu. A revanche começa dali.',
    amor: 'Torcida na laje, rádio alto, vizinho que grita o seu nome errado.', engajamento: 'Segura a bronca: assumir aos 70 minutos, ganhando por um.', expansao: 'Encosta aí: desafiar o plano salvo de qualquer manager.', viral: 'Link de desafio: "eu segurei 20 minutos. E você?"', comercial: 'Abre o Passe 9: visual e comemorações, sem força.' },
  { n: 3, nome: 'Persista', lugar: 'O Porto', chefe: 'Capitão Maré', quem: 'estivador e zagueiro que nunca pediu para sair', capa: 'NÃO CAI. NÃO SAI. NÃO PEDE.', exp: 40000,
    cena: 'Chove. O craque sente a coxa e pede para jogar mesmo assim. No vestiário, um menino segura a chuteira emprestada: "Tio, se faltar um, eu entro." É o capítulo em que quase todo mundo perde pelo menos uma vez.',
    jogo: 'Físico, bola aérea e desgaste. Ganha quem treinou e soube trocar.', escolha: 'Poupar o craque ou arriscar. Se arriscar, ele chega cansado ao Viaduto.', perdeu: 'Destrava a conversa da Cida sobre a camisa. Persistir é a regra do capítulo.',
    amor: 'O primeiro jogo de um menino, e a mãe dele procurando lugar na arquibancada.', engajamento: 'Treino com alvo: preparar o time para um rival certo.', expansao: 'Cria da casa: jovens da base com história própria e um padrinho no elenco.', viral: 'Chama um pro time: o amigo apadrinha o seu jovem e acompanha a estreia.', comercial: 'Patrocinador do bairro: a primeira vaga para uma marca real.' },
  { n: 4, nome: 'Correloko', lugar: 'O Viaduto', chefe: 'Os Gêmeos Faísca', quem: 'Tita e Teco, dois técnicos, um time só', capa: 'A CIDADE NÃO DORMIU', exp: 50000,
    cena: 'Meia-noite, farol de carro como refletor. Som alto, pressão desde o apito, gente que saiu do turno e veio direto. É a noite em que o seu time deixa de ser azarão.',
    jogo: 'Pressão alta o jogo inteiro. Empate vai para os pênaltis.', escolha: 'Tita quer jogar com você; Teco pede para ela ficar.', perdeu: 'O farol apaga. A revanche é na noite seguinte, com mais gente.',
    amor: 'O jogo depois do trabalho, quando ninguém devia ter mais perna.', engajamento: 'Noite do Viaduto: duelos curtos toda sexta.', expansao: 'Duelo ao vivo e pênaltis como modo fixo de sexta à noite.', viral: 'Sala por link no grupo de amigos: quem perde fica na capa.', comercial: 'Uniformes dos sete bairros e comemorações.' },
  { n: 5, nome: 'Resenha', lugar: 'O Centro', chefe: 'A Doutora', quem: 'ex-analista do Ícaro; estuda você desde o capítulo 1', capa: 'ELA SABIA. VOCÊ MUDOU.', exp: 60000,
    cena: 'Ela abre um caderno com todos os seus jogos. "Você faz sempre a mesma coisa quando está ganhando." No bar ao lado, a mesa discute se o seu time é de verdade.',
    jogo: 'Lê o seu hábito e se prepara para ele. Só ganha quem muda.', escolha: 'Aceitar o caderno do Ícaro ou recusar e ganhar o respeito dela.', perdeu: 'Ela entrega a página que explica por que você perdeu.',
    amor: 'Segunda-feira, mesa de bar, todo mundo é técnico.', engajamento: 'Vencer com um plano que você nunca usou.', expansao: 'Jornal da Rodada e rival declarado: a cidade fala do que você fez.', viral: 'Manchete com o seu clube e o do rival, pronta para o grupo.', comercial: 'Uma marca assina o jornal, uma por temporada.' },
  { n: 6, nome: 'Respeito', lugar: 'O Estádio Velho', chefe: 'Seu Nove', quem: 'o último a vestir a 9 da cidade; irmão da Dona Cida', capa: 'O ESTÁDIO VELHO ACENDEU', exp: 80000,
    cena: 'Foi ele quem arrancou a camisa da parede, para ninguém comprar. Ele abre a caixa e vira a camisa. Nas costas está o nome que você escreveu a giz no capítulo 1. "Cada um que chega aqui lê um nome diferente."',
    jogo: 'O time mais completo da cidade: posse, paciência e um 9 que não perdoa.', escolha: 'Contar ou esconder que o Ícaro foi seu sócio.', perdeu: 'Ele convida você para treinar e dá uma dica verdadeira.',
    amor: 'O ídolo de quem veio antes, e o que ele deixou para você.', engajamento: 'Três vitórias seguidas para reabrir o estádio.', expansao: 'Casa das Lendas: uma missão e uma página por craque autorizado.', viral: 'Cada craque responde: "quem é o teu 9 de respeito?"', comercial: 'Cartas das lendas que assinaram, com a parte do atleta.' },
  { n: 7, nome: 'Ouro', lugar: 'A Arena', chefe: 'Ícaro', quem: 'o sócio que vendeu o time na véspera da final', capa: 'A 9 TEM DONO', exp: 100000,
    cena: 'Tudo brilha e nada tem dono. Do lado de fora, a cidade inteira desce a pé e cada um traz um nome. É a final que você não jogou. Falta um traço do 9.',
    jogo: 'Conhece você melhor que ninguém: joga com o plano que você mais usou.', escolha: 'Quem veste a 9: o craque, o menino do porto, ou ninguém, e ela volta para a parede do Terrão. Três finais.', perdeu: 'A cidade espera. A cena muda a cada tentativa.',
    amor: 'O campo volta a ser de todos, e o nome entra em campo com você.', engajamento: 'Tudo o que você escolheu volta de uma vez.', expansao: 'Cidade aberta: bairros disputados entre managers e chefe novo por temporada.', viral: 'O filme da sua final, com o nome nas costas da 9.', comercial: 'A camisa 9 com o seu nome: digital no jogo, física com parceiro.' },
];

// [id, familia, nome, número na medalha, como ganha, degrau, save]
export const degraus = { chao: 'Chão', corre: 'Corre', respeito: 'Respeito', lenda: 'Lenda' };
const M = (familia, linhas) => linhas.map(([nome, num, como, degrau, save]) => ({ familia, nome, num, como, degrau, save }));
export const medalhas = [
  ...M('História', [
    ...['Dono do Terrão', 'Dono do Morro', 'Dono do Porto', 'Dono do Viaduto', 'Dono do Centro', 'Dono do Estádio Velho', 'Dono da Cidade'].map((nome, i) => [nome, String(i + 1), `Vencer o capítulo ${i + 1}`, i < 2 ? 'chao' : i < 4 ? 'corre' : 'respeito', 'novo']),
    ['Meu 9', 'EU', 'Pôr um nome no Muro', 'chao', 'novo'],
    ['Capa da Resenha', 'CAPA', 'Juntar as 7 capas', 'corre', 'novo'],
    ['9 de Respeito', '9', 'Todos os capítulos e todas as missões', 'lenda', 'novo'],
  ]),
  ...M('Carreira', [
    ['Fraldinha', '1', 'Fundar o clube', 'chao', 'ja'], ['Juvenil', '100K', '100 mil EXP', 'chao', 'ja'], ['Amador', '500K', '500 mil EXP', 'chao', 'ja'],
    ['Profissional', '2M', '2 milhões de EXP', 'corre', 'ja'], ['Campeão', '8M', '8 milhões de EXP', 'corre', 'ja'], ['Internacional', '20M', '20 milhões de EXP', 'respeito', 'ja'],
    ['Raro', '80M', '80 milhões de EXP', 'respeito', 'ja'], ['Lenda', '250M', '250 milhões de EXP', 'lenda', 'ja'],
  ]),
  ...M('Conquistas', [
    ['Primeira semana', '7/7', '7 tarefas da primeira semana', 'chao', 'ja'], ['Rei do clássico', '5V', '5 clássicos de domingo vencidos', 'corre', 'ja'],
    ['Campeão da copa', '4/4', 'Vencer a copa de fim de semana', 'respeito', 'ja'], ['Conselho satisfeito', '3/3', 'Todas as metas da temporada', 'corre', 'ja'],
    ['Manager do Mês', 'MÊS', 'Prêmio mensal', 'respeito', 'ajuste'], ['Best Manager of the Year', 'ANO', 'Prêmio anual', 'lenda', 'ajuste'],
  ]),
  ...M('Em campo', [
    ['Primeira vitória', '1V', 'Vencer uma partida', 'chao', 'ja'], ['Goleada', '5×0', 'Vencer por 5 gols ou mais', 'corre', 'ja'], ['Muralha', '5J', '5 jogos sem perder', 'corre', 'ja'],
    ['Nos acréscimos', "85'", 'Gol aos 85 minutos ou depois', 'corre', 'ajuste'], ['Redenção', 'CAL', 'Perder um pênalti e depois converter', 'respeito', 'ajuste'],
    ['Dono do lance', '+1', 'Melhorar o jogo de outro manager na arena', 'corre', 'ajuste'], ['Na voz', 'VOZ', 'Vencer usando comando de voz', 'chao', 'novo'],
  ]),
  ...M('Títulos', [
    ['Liga Olé', '1º', 'Ser campeão', 'respeito', 'ja'], ['Legends Cup', 'TAÇA', 'Ser campeão', 'respeito', 'ja'], ['Dinastia', '3×', '3 títulos da Liga Olé', 'lenda', 'ja'],
    ['Topo da escada', '1000', '1.000 pontos na Legacy League', 'lenda', 'ajuste'],
  ]),
  ...M('Elenco', [
    ['Joia da base', '16', 'Primeiro jovem revelado', 'chao', 'ja'], ['Bom negócio', 'EXP', 'Primeira venda para a IA', 'chao', 'novo'], ['Pendurou as chuteiras', '38', 'Aposentadoria no seu clube', 'corre', 'ja'],
    ['Cria da casa', '11', '11 titulares vindos da base', 'respeito', 'ja'], ['Meu craque', '89', 'Criar o seu jogador', 'corre', 'ja'],
  ]),
  ...M('Eventos', [
    ['Selo da temporada', '30', 'Nível 30 do passe', 'respeito', 'ja'], ['Festival de Verão', '30V', '30 vitórias até 31/01', 'respeito', 'ja'],
    ['Próximos festivais', '?', '30 vitórias na janela de cada um', 'respeito', 'novo'], ['Fundador 2027', '27', 'Jogar nas 7 semanas do lançamento', 'lenda', 'novo'],
  ]),
  ...M('Comunidade', [
    ['Primeiro recruta', '2', 'Um amigo entra pelo seu link', 'chao', 'ajuste'], ['Dono da resenha', 'TOP', 'Vencer a liga dos amigos', 'corre', 'ajuste'], ['Duelo marcado', 'X1', 'Vencer em Criar Partida', 'chao', 'novo'],
  ]),
];
export const nomeSave = { ja: 'na hora', ajuste: 'pede ajuste', novo: 'a partir do lançamento' };


export const semana = [
  ['Sexta', 'Abre o capítulo', 'Cena, ficha do chefe e Noite do Viaduto'],
  ['Fim de semana', 'Missões', 'A copa e o clássico que já existem contam'],
  ['Segunda', 'Resenha', 'Manchete da rodada e o que a cidade diz'],
  ['Terça a quinta', 'Preparo', 'Treino com alvo, mercado, base e um amigo'],
  ['Quando quiser', 'Chefe', 'Perdeu, melhora e volta. Ninguém perde o capítulo por atraso'],
];

export const vende = [
  ['Passe 9', 'Trilha visual da temporada: moldura, comemoração, uniforme', 'Cap. 2', 'A trilha existe; falta cobrar e entregar'],
  ['Uniformes dos bairros', 'Sete camisas da cidade para o seu time em 3D', 'Cap. 4', 'O uniforme 3D existe; falta a loja de camisas'],
  ['Cartas de lendas', 'Craques que assinaram, com repasse ao atleta', 'Cap. 6', 'Já se vende hoje'],
  ['Camisa 9 com nome', 'No jogo e, com parceiro, de verdade em casa', 'Cap. 7', 'Tudo novo na versão física'],
  ['Marcas', 'Patrocinador de bairro e do jornal, um por vez', 'Cap. 3 e 5', 'Tudo novo; precisa de venda direta'],
];
export const naoVende = ['Capítulo, chefe, medalha ou vitória', 'Sorteio pago dentro da história', 'Vantagem de força no Passe', 'Token ou ganho financeiro como motivo para convidar'];

export const lacos = [
  ['O Muro', 'A pessoa escreve um nome, recebe o cartão e manda para quem está nele ou para quem lembra dele. Quem recebe é perguntado: "e o teu?"', 'Funciona sem conta. A conta serve para guardar o nome.'],
  ['O desafio', '"Eu segurei 20 minutos. E você?" O link abre direto na situação.', 'Dá para jogar antes de se cadastrar; o cadastro salva o resultado.'],
  ['A manchete', 'Goleada, virada, revanche e capa de capítulo viram notícia com o nome dos dois clubes.', 'Provoca quem perdeu, com respeito. Ninguém é humilhado por estar embaixo.'],
];

export const metas = [
  ['Amor', 'De cada 100 que abrem o Muro, quantos escrevem um nome', '60'],
  ['Viral', 'De cada 100 que escrevem, quantas pessoas novas escrevem', '30'],
  ['Engajamento', 'De cada 100 que vencem a Cida, quantos voltam na outra semana', '40'],
  ['Expansão', 'De cada 100 que perdem do chefe, quantos treinam ou contratam antes de voltar', '50'],
  ['Comercial', 'De cada 100 ativos no capítulo 2, quantos compram o Passe', '3'],
];

export const etapas = [
  { nome: 'Decidir', voce: 'Responder às decisões, mandar o Figma e a lista de craques', eu: 'Muro e quatro medalhas-piloto desenhados', pronto: 'Você aprova o estilo' },
  { nome: 'Prova 1: o Muro', porta: true, voce: 'Mandar o link a 200 pessoas de fora da equipe', eu: 'Página pública com nome, frase e cartão. Nada mais', pronto: 'Pelo menos 60 de cada 100 escrevem um nome. Se não, a ideia central muda antes de gastar com o resto' },
  { nome: 'Medalhas no jogo', voce: 'Aprovar os desenhos e a publicação', eu: 'Lista permanente, entrega a quem já cumpriu, galeria e cartão', pronto: 'Um save antigo recebe tudo uma vez só' },
  { nome: 'Capítulo 1 com o ciclo inteiro', voce: 'Jogar do começo ao fim no seu celular', eu: 'Cena, ficha do chefe, preparo, desafio com amigo, Cida e capa', pronto: 'Dá para vencer com um clube grátis' },
  { nome: 'Prova 2: eles voltam?', porta: true, voce: 'Chamar managers de verdade', eu: 'Medir, corrigir e medir de novo', pronto: '40 de cada 100 voltam, e metade de quem perde se prepara antes de tentar de novo' },
  { nome: 'Capítulos 2 a 4', voce: 'Aprovar roteiro, Passe e preço', eu: 'Encosta aí, Cria da casa, Noite do Viaduto e Passe 9', pronto: 'Prova 3: alguém paga pelo visual sem reclamar de vantagem' },
  { nome: 'Capítulos 5 a 7', voce: 'Fechar craques, marca e parceiro da camisa', eu: 'Jornal, Casa das Lendas, finais e cidade aberta', pronto: 'História completa, com os três finais jogados' },
  { nome: 'Congelar e abrir o Muro', voce: 'Ligar a campanha com os craques', eu: 'Celulares reais, carga do servidor, medalhas salvas antes da virada', pronto: 'Nenhum erro que trave' },
  { nome: 'Lançar', voce: 'Dar o ok final', eu: 'Publicar o site e avisar do deploy manual do servidor', pronto: 'O primeiro traço do 9 está no Muro' },
];

export const riscos = [
  ['Força dos chefes', 'O catálogo Genesis vai até força 50, e o craque criado pode nascer com 89. Antes de fixar os chefes, preciso medir a força real dos times. Senão, ou ninguém passa, ou o craque resolve sozinho.'],
  ['Nomes de pessoas no Muro', 'Privado por padrão. Público só com primeiro nome ou apelido, filtro, denúncia e botão de apagar.'],
  ['Craques famosos', 'Sem autorização assinada de nome e imagem, não entram. Vale também para vídeo e carta.'],
  ['Menores de idade', 'A lei brasileira restringe sorteio pago em jogos acessíveis a menores. A história não tem nenhum; a Cápsula da loja precisa de revisão com advogado.'],
  ['Convite e dinheiro', 'O convite da história dá medalha e visual. A rede de Expansão da carteira fica fora da campanha.'],
  ['Cansaço', 'Sete modos novos é muito. Cada um só fica se for usado; o que não for, sai na temporada seguinte.'],
];

export const decisoes = [
  ['O centro da campanha', '"Quem é o teu 9 de respeito?" no lugar de "Respeito não se compra. Se veste."', 'A primeira frase é sobre a pessoa. A segunda continua como assinatura da camisa.'],
  ['Primeiro investimento', 'Medalhas e Muro.', 'As medalhas já têm arte. O Muro testa amor e viral antes de todo o resto.'],
  ['O que o reset zera', 'Pontos, tabelas e títulos da temporada.', 'Ficam EXP, elenco, clube, histórico, medalhas e o nome no Muro.'],
  ['Passe 9', 'Pago, só visual, a partir do capítulo 2.', 'O preço sai do teste. Você decide a moeda: Pix ou BRO.'],
  ['Um campo de verdade', 'Parte da venda da camisa 9 reforma um campo de várzea.', 'Só anunciamos com campo escolhido, valor fechado e contrato. Promessa vaga destrói o que a campanha constrói.'],
];

// [id, nome, o que acontece, duração, como construir]
export const animacoes = [
  ['abertura', 'Abertura do capítulo', 'A câmera atravessa a cena, a poeira sobe e o nome do capítulo é pintado na tela.', '5 s', 'motion + a cena em webp; toque pula.'],
  ['chefe', 'Entrada do chefe', 'Clarão amarelo, o retrato bate em três pedaços e se encaixa.', '3 s', 'motion com recorte em três faixas.'],
  ['traco', 'O traço no muro', 'Venceu: mais um pedaço do 9 é pintado na parede do Terrão, com escorrido.', '3 s', 'SVG do 9 em sete polígonos.'],
  ['medalha', 'Medalha conquistada', 'A medalha cai girando, bate, levanta pó e recebe luz. A de Lenda pesa mais.', '3 s', 'CSS 3D + canvas para o pó.'],
  ['capa', 'Capa da Resenha', 'O jornal chega girando e para com a manchete do seu clube.', '3 s', 'motion; o cartão sai de src/social/cartao.ts.'],
  ['nome', 'O nome entra em campo', 'Capítulo 7: o nome que você escreveu aparece nas costas da camisa 9.', '5 s', 'texto do jogo sobre a cena 7.'],
];

// [etapa, o que entra, onde, pronto quando]
export const construcao = [
  ['Arte dentro do jogo', 'As 61 imagens leves, carregadas só quando a tela pede.', '`public/historia/`, `src/historia/arte.ts`', 'a Home não fica mais pesada: nada da história carrega antes de abrir a história.'],
  ['Medalhas que não se perdem', 'Catálogo, regra de cada medalha, entrega única e lista permanente no save.', '`src/medalhas/`, `src/game/reducer.ts`, `src/game/persistence.ts`, `src/supabase/managerGameState.ts`', 'um save antigo recebe tudo o que já cumpriu, uma vez só, e a virada de temporada não apaga nada.'],
  ['Álbum e medalha conquistada', 'Tela do álbum, detalhe, animação e cartão para compartilhar.', '`src/pages/Medalhas.tsx`, `src/medalhas/MedalhaGanha.tsx`, `src/social/cartao.ts`', 'funciona em celular simples e respeita quem desliga animações.'],
  ['Motor da história', 'Estado do capítulo, escolhas, missões, chefe de força fixa, derrota que avança a história.', '`src/historia/`, `src/game/types.ts`', '1.000 partidas por chefe mostram que um clube grátis e preparado vence; o placar continua sendo só do motor.'],
  ['Capítulo 1 inteiro', 'Abertura, nome na parede, ficha da Dona Cida, preparo, jogo, traço, medalha e capa.', '`src/pages/Historia.tsx`, `src/historia/cenas/`', 'você joga do começo ao fim no seu celular e quer ver o capítulo 2.'],
  ['O Muro e o desafio por link', 'Página aberta para escrever o nome e situação jogável antes do cadastro.', '`src/pages/Muro.tsx`, `server/src/routes/`', 'o link mostra a imagem certa no WhatsApp e nomes públicos passam por filtro.'],
  ['Capítulos 2 a 7', 'Seis chefes e o modo que cada um deixa no jogo.', '`src/historia/capitulos/`', 'os três finais foram jogados por gente de fora da equipe.'],
  ['Passe visual e páginas dos craques', 'Só aparência à venda; craque só com autorização assinada.', '`src/pages/`, `/playervip`', 'nenhum item vendido muda força, medalha ou capítulo.'],
  ['O reset', 'Medalhas conferidas, temporada virada, campanha aberta.', '`src/game/temporada.ts`', 'cópia dos saves guardada e o seu ok para publicar.'],
];
