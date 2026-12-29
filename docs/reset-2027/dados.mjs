// Fonte única do plano "9 de Respeito". `node docs/reset-2027/gerar.mjs` gera PLANO.md e pagina.html.
export const capitulos = [
  { n: 1, nome: 'Chão', lugar: 'O Terrão', chefe: 'Dona Cida', quem: 'dona do campo de terra; depois de vencida, vira a mentora',
    cena: 'Você volta ao bairro um ano depois. O campo virou estacionamento de caminhão; só sobrou um gol, sem rede. Na parede, a sombra de uma camisa 9 que alguém arrancou. Cida joga uma chave no seu peito: "Quer o campo? Ganha dele primeiro."',
    regra: 'Joga simples e fechada. Ensina escalação, plano de jogo e primeira ordem.', motor: 'plano "retranca" para o rival',
    missoes: ['Montar os 11 com quem apareceu', 'Marca da cal: cinco pênaltis num gol sem rede', 'Clássico de bairro contra o time dos caminhoneiros'],
    escolha: 'O craque que você criou vira titular já ou começa no banco. Muda a relação dele com o grupo.',
    perdeu: 'Cida deixa você varrer o campo e tentar de novo no dia seguinte.', libera: 'Uniforme da história e Dona Cida como mentora', exp: 20000, capa: 'QUEM É ESSE TIME SEM REDE?' },
  { n: 2, nome: 'Corre', lugar: 'O Morro', chefe: 'Mola', quem: 'entrega de moto de dia, contra-ataque de noite',
    cena: 'O campo é inclinado e a torcida assiste da laje. Mola não fala: aponta o relógio. Lá em cima, todo mundo já ouviu que o seu antigo sócio, Ícaro, está comprando campo por campo.',
    regra: 'Entrega a bola e mata no espaço. Quem ataca sem cobertura paga.', motor: 'plano "contra-ataque" para o rival',
    missoes: ['Segura a bronca: assumir aos 70 minutos ganhando por um', 'Vencer sem levar gol de contra-ataque', 'Encosta aí: desafio contra o time de um manager ausente'],
    escolha: 'Aceitar o dinheiro adiantado do Ícaro ou subir o morro devendo. O dinheiro volta no capítulo 7.',
    perdeu: 'Mola mostra em quadrinho o minuto em que você se abriu. A revanche começa dali.', libera: 'Olheiro do morro e o primeiro patrocinador', exp: 30000, capa: 'SUBIU O MORRO E DESCEU COM TRÊS PONTOS' },
  { n: 3, nome: 'Persista', lugar: 'O Porto', chefe: 'Capitão Maré', quem: 'estivador, zagueiro, nunca saiu de campo machucado',
    cena: 'Chove. O craque sente a coxa no aquecimento e pede para jogar. É o capítulo em que o time apanha. No vestiário do porto, um menino da base pergunta se pode entrar.',
    regra: 'Jogo físico, bola aérea, desgaste. Ensina elenco, cansaço e substituição.', motor: 'rival com físico e cabeceio acima da média',
    missoes: ['Fechar um jogo com dois titulares cansados', 'Bola parada: três faltas da intermediária', 'Colocar um jovem da base em campo'],
    escolha: 'Poupar o craque ou arriscar. Se arriscar, o chefe do capítulo 4 vem com ele abaixo do ideal.',
    perdeu: 'Perder aqui faz parte: destrava a cena da Cida sobre a camisa 9. Ninguém passa sem persistir.', libera: 'A base: o menino do porto entra no elenco da história', exp: 40000, capa: 'NÃO CAI. NÃO SAI. NÃO PEDE.' },
  { n: 4, nome: 'Correloko', lugar: 'O Viaduto', chefe: 'Os Gêmeos Faísca', quem: 'Tita e Teco, técnicos do mesmo time, terminam a frase um do outro',
    cena: 'Meia-noite, quadra debaixo do viaduto, farol de carro como refletor. Som alto, pressão desde o apito. É a noite em que o seu time deixa de ser azarão e vira assunto.',
    regra: 'Pressão alta o jogo todo. Empate vai para os pênaltis.', motor: 'plano "pressão" para o rival e disputa de pênaltis',
    missoes: ['Marcar nos primeiros 15 minutos', 'Sair da pressão: vencer com 3 trocas de plano', 'Marca da cal valendo a noite'],
    escolha: 'Tita quer jogar no seu time; Teco pede para não. Escolher um perde a amizade do outro.',
    perdeu: 'O farol apaga. A revanche é na noite seguinte, com a torcida deles maior.', libera: 'Comemoração do viaduto e noite de final no estádio', exp: 50000, capa: 'A CIDADE NÃO DORMIU' },
  { n: 5, nome: 'Resenha', lugar: 'O Centro', chefe: 'A Doutora', quem: 'ex-analista do Ícaro; estuda você desde o capítulo 1',
    cena: 'Ela abre um caderno com todos os seus jogos. "Você sempre faz a mesma coisa quando está ganhando." No bar ao lado, a resenha do rádio discute se o seu time é de verdade.',
    regra: 'Lê o seu hábito e se prepara para ele. Só ganha quem muda.', motor: 'técnico do adversário que lê o hábito do manager (já existe)',
    missoes: ['Vencer com um plano que você nunca usou', 'Arena: melhorar um jogo que ela perdeu', 'Entrevista: três respostas que mudam a torcida'],
    escolha: 'A Doutora oferece o caderno do Ícaro. Aceitar mostra a tática dele no 7; recusar rende o respeito dela.',
    perdeu: 'Ela entrega a página que explica por que você perdeu.', libera: 'Caderno: leitura do rival antes do jogo', exp: 60000, capa: 'ELA SABIA. ELE MUDOU.' },
  { n: 6, nome: 'Respeito', lugar: 'O Estádio Velho', chefe: 'Seu Nove', quem: 'o último a vestir a 9 da cidade; irmão da Dona Cida',
    cena: 'O estádio está fechado e a grama, alta. Ele guarda a camisa que faltava na parede do Terrão: arrancou no dia em que o campo foi vendido, para ninguém comprar. "Essa não tem preço. Tem dono, e ele ainda não apareceu."',
    regra: 'O time mais completo da cidade. Posse, paciência e um camisa 9 que não perdoa.', motor: 'plano "posse" e um atacante de nível lenda, inventado',
    missoes: ['Reabrir o estádio: três vitórias seguidas', 'Virar um jogo a partir do intervalo', 'Reunir os cinco chefes: eles entram na arquibancada'],
    escolha: 'Contar ou esconder que o Ícaro já foi seu sócio. A verdade custa uma partida; a mentira custa a camisa por um capítulo.',
    perdeu: 'Ele convida você para treinar. A revanche vem com uma dica verdadeira.', libera: 'A camisa 9, ainda sem dono', exp: 80000, capa: 'O ESTÁDIO VELHO ACENDEU' },
  { n: 7, nome: 'Ouro', lugar: 'A Arena', chefe: 'Ícaro', quem: 'seu antigo sócio, que vendeu o time na véspera da final',
    cena: 'Tudo brilha e nada tem dono. Ele aperta a sua mão como se nada tivesse acontecido. Do lado de fora, a cidade inteira desce a pé. Na parede do Terrão falta só um traço do 9.',
    regra: 'Conhece você melhor que ninguém: joga com o plano que você mais usou.', motor: 'plano salvo do próprio manager, invertido contra ele',
    missoes: ['Devolver ou não o dinheiro do capítulo 2', 'A caminhada: os seis chefes, cada um com um conselho', 'A final que você não jogou'],
    escolha: 'Quem veste a 9: o craque, o menino do porto, ou ninguém, e ela volta para a parede do Terrão. São três finais.',
    perdeu: 'A cidade espera. A final pode ser jogada de novo, e a cena muda a cada tentativa.', libera: 'O 9 completo e a liga aberta da cidade', exp: 100000, capa: 'A 9 TEM DONO' },
];

// [id, familia, nome, número na medalha, como ganha, degrau, save]
export const degraus = { chao: 'Chão', corre: 'Corre', respeito: 'Respeito', lenda: 'Lenda' };
const M = (familia, linhas) => linhas.map(([nome, num, como, degrau, save]) => ({ familia, nome, num, como, degrau, save }));
export const medalhas = [
  ...M('História', [
    ...['Dono do Terrão', 'Dono do Morro', 'Dono do Porto', 'Dono do Viaduto', 'Dono do Centro', 'Dono do Estádio Velho', 'Dono da Cidade'].map((nome, i) => [nome, String(i + 1), `Vencer o capítulo ${i + 1}`, i < 2 ? 'chao' : i < 4 ? 'corre' : 'respeito', 'novo']),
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

export const etapas = [
  { ate: '8 de janeiro', nome: 'Decidir e desenhar os 4 pilotos', voce: 'Responder às decisões, mandar o Figma e a lista de jogadores', eu: 'Fraldinha, Goleada, Campeão da copa e 9 de Respeito, uma por degrau', pronto: 'Você aprova o estilo das quatro' },
  { ate: '22 de janeiro', nome: 'Fechar as 46 medalhas', voce: 'Aprovar por família; colher autorizações assinadas', eu: 'História, carreira e depois as outras 27', pronto: '46 desenhos aprovados, legíveis em 48 px' },
  { ate: '5 de fevereiro', nome: 'Medalhas no jogo', voce: 'Dar o ok para publicar', eu: 'Lista permanente, entrega retroativa, galeria, cartão e animação', pronto: 'Um save antigo recebe tudo que merece e nada em dobro' },
  { ate: '19 de fevereiro', nome: 'Capítulo 1 jogável', voce: 'Jogar do começo ao fim no seu celular', eu: 'Mapa, quadrinhos, missões, chefe, revanche e capa', pronto: 'Você quer jogar o capítulo 2. Se não quiser, paramos e corrigimos' },
  { ate: '12 de março', nome: 'Capítulos 2, 3 e 4', voce: 'Aprovar roteiro e trilha', eu: 'Os três capítulos e as páginas públicas de jogador', pronto: 'Nenhum chefe é impossível nem de graça em 1.000 partidas' },
  { ate: '25 de março', nome: 'Capítulos 5, 6 e 7', voce: 'Aprovar os três finais', eu: 'Caderno da Doutora, Estádio Velho, Arena e finais', pronto: 'História completa jogada do início ao fim' },
  { ate: '8 de abril', nome: 'Congelar e testar', voce: 'Chamar managers de confiança', eu: 'Corrigir erros, medir em celulares reais, preparar a virada', pronto: 'Sem erro que trave; medalhas salvas antes da virada' },
  { ate: '9 de abril', nome: 'Lançar', voce: 'Dar o ok final', eu: 'Publicar o site e avisar você do deploy manual do servidor', pronto: 'O primeiro traço do 9 está no muro' },
];

export const semanas = ['9 de abril', '16 de abril', '23 de abril', '30 de abril', '7 de maio', '14 de maio', '21 de maio'];

export const decisoes = [
  ['Data', 'Sexta, 9 de abril de 2027. São 7 semanas até 21 de maio.', 'Se um critério não passar, a data anda. Alternativa forte: 9/7, o 7 e o 9 juntos.'],
  ['O que o reset zera', 'Pontos, tabelas e títulos da temporada, como em 10/12.', 'Ficam EXP, elenco, clube, histórico e medalhas.'],
  ['Quem é o herói', 'O craque criado em Create Your Player; o manager é você.', 'Quem não criou joga com um camisa 9 inventado.'],
  ['Como a história sai', 'Os 7 capítulos prontos antes do dia 1 e liberados um por semana.', 'Se precisar cortar, cortamos missões, nunca capítulos.'],
  ['Preço', 'A história é grátis.', 'Nada de pagar para pular capítulo ou ganhar medalha.'],
  ['Jogadores famosos', 'Só entram os que assinaram autorização de nome e imagem.', 'Até 7, um por semana. Quantos já assinaram?'],
];
