/** O TEXTO dos 7 capítulos do 9 de Respeito (docs/HISTORIA.md). Personagens inventados. */
import { L } from '@/i18n/L';

export interface Opcao { id: string; rotulo: string; depois: string; }
export interface Capitulo {
  n: number; nome: string; lugar: string; chefe: string; quem: string; capa: string; medalha: string;
  frase: string; cena: string[]; pergunta: string; opcoes: [Opcao, Opcao]; quando?: string;
  sinais: [string, string, string]; missao: string; perdeu: string; venceu: string; estudo: string;
}

export const CAPITULOS: readonly Capitulo[] = [
  { n: 1, nome: L('Chão', 'Ground'), lugar: L('O Terrão', 'The Dirt Pitch'), chefe: 'Dona Cida', medalha: 'dono-do-terrao',
    quem: L('Dona do campo de terra', 'Keeper of the dirt pitch'), capa: L('QUEM É ESSE TIME SEM REDE?', 'WHO ARE THESE KIDS WITH NO NET?'),
    frase: L('Antes de jogar aqui, escreve quem te ensinou.', 'Before you play here, write who taught you.'),
    cena: [L('O campo virou estacionamento de caminhão. Sobrou um gol sem rede e, na parede, a marca de uma camisa 9 que alguém arrancou.', 'The pitch became a truck park. All that is left is a goal with no net and, on the wall, the mark of a number 9 shirt someone tore down.'), L('Dona Cida varre a linha do gol todo dia, mesmo sem jogo. Ela estende um giz.', 'Dona Cida sweeps the goal line every day, even with no match. She holds out a piece of chalk.')],
    pergunta: L('Cida aponta o seu craque: "Esse aí já veio pronto ou vai aprender?"', 'Cida points at your star: "Is that one ready, or will they learn?"'),
    opcoes: [{ id: 'joga', rotulo: L('Começa jogando', 'They start'), depois: L('"Então que corra mais que os outros."', '"Then they had better run more than the rest."') }, { id: 'espera', rotulo: L('Aprende como todo mundo', 'They learn like everyone'), depois: L('Ela ri pela primeira vez. "Gostei."', 'She laughs for the first time. "I like that."') }],
    sinais: [L('Se fecha com cinco atrás', 'Sits deep with five at the back'), L('Quase não chuta', 'Barely shoots'), L('É lenta para voltar', 'Slow to get back')],
    missao: L('Vencer sem sofrer gol', 'Win without conceding'), estudo: L('Ela espera o seu erro. Ataque com paciência e ponha alguém rápido pelo lado.', 'She waits for your mistake. Attack with patience and put someone fast out wide.'),
    perdeu: L('Você varre o campo com ela, de ponta a ponta. "Amanhã a terra está lisa de novo."', 'You sweep the pitch with her, end to end. "Tomorrow the dirt is smooth again."'),
    venceu: L('Cida guarda a vassoura. "Sobe o morro. Lá em cima tem gente comprando campo."', 'Cida puts the broom away. "Go up the hill. Someone up there is buying pitches."') },
  { n: 2, nome: L('Corre', 'Hustle'), lugar: L('O Morro', 'The Hill'), chefe: 'Mola', medalha: 'dono-do-morro',
    quem: L('Entrega de moto de dia, contra-ataque de noite', 'Delivery bike by day, counter-attack by night'), capa: L('SUBIU O MORRO E DESCEU COM A VITÓRIA', 'WENT UP THE HILL, CAME DOWN WITH THE WIN'),
    frase: L('Mola não fala. Aponta o relógio.', 'Mola says nothing. Just points at the watch.'),
    cena: [L('O campo é inclinado e a torcida fica na laje. O vizinho grita o seu nome errado.', 'The pitch slopes and the crowd sits on the rooftops. A neighbor shouts your name wrong.'), L('Aqui você ouve o nome: Ícaro. O seu antigo sócio, que vendeu o time na véspera da final. Ele está comprando campo por campo.', 'This is where you hear the name: Ícaro. Your old partner, who sold the team the night before the final. He is buying pitch after pitch.')],
    pergunta: L('Chega um envelope do Ícaro: 30 mil de EXP, "pelos velhos tempos".', 'An envelope from Ícaro arrives: 30k EXP, "for old times’ sake".'), quando: L('Isso volta no capítulo 7.', 'This comes back in chapter 7.'),
    opcoes: [{ id: 'aceitar', rotulo: L('Aceitar o dinheiro', 'Take the money'), depois: L('+30.000 EXP na carteira. Ele agora sabe onde você gasta.', '+30,000 EXP in your wallet. Now he knows where you spend.') }, { id: 'recusar', rotulo: L('Devolver o envelope', 'Send it back'), depois: L('Mola viu tudo. Balança a cabeça, uma vez só.', 'Mola saw everything. One nod, that is all.') }],
    sinais: [L('Entrega a bola e espera', 'Gives you the ball and waits'), L('Mata no espaço, em velocidade', 'Kills you in space, at speed'), L('Erra passe sob pressão', 'Misplaces passes under pressure')],
    missao: L('Vencer por um gol de diferença, segurando o resultado', 'Win by a single goal, holding on to the lead'), estudo: L('O contra-ataque nasce quando o seu lateral sobe. Deixe gente atrás da bola.', 'The counter starts when your full-back goes up. Keep people behind the ball.'),
    perdeu: L('Mola mostra no relógio o minuto em que você se abriu.', 'Mola shows you, on the watch, the minute you opened up.'),
    venceu: L('Mola tira o capacete e oferece carona. "Porto. Leva capa de chuva."', 'Mola takes the helmet off and offers a ride. "The docks. Bring a raincoat."') },
  { n: 3, nome: L('Persista', 'Persist'), lugar: L('O Porto', 'The Docks'), chefe: L('Capitão Maré', 'Captain Maré'), medalha: 'dono-do-porto',
    quem: L('Estivador e zagueiro que nunca pediu para sair', 'Docker and defender who never asked to come off'), capa: L('NÃO CAI. NÃO SAI. NÃO PEDE.', 'WON’T FALL. WON’T LEAVE. WON’T ASK.'),
    frase: L('Tio, se faltar um, eu entro.', 'Mister, if you’re one short, I’ll play.'),
    cena: [L('Chove desde cedo. No vestiário, um menino segura uma chuteira emprestada, dois números maior.', 'It has rained since dawn. In the dressing room a boy holds a borrowed pair of boots, two sizes too big.'), L('Quase todo mundo perde aqui pelo menos uma vez. É assim mesmo.', 'Almost everyone loses here at least once. That’s how it is.')],
    pergunta: L('O seu craque sente a coxa e pede para jogar mesmo assim.', 'Your star feels a tight thigh and asks to play anyway.'), quando: L('Isso volta no capítulo 4.', 'This comes back in chapter 4.'),
    opcoes: [{ id: 'poupar', rotulo: L('Poupar', 'Rest them'), depois: L('Fica com raiva hoje. Vai ter perna no Viaduto.', 'Angry today. Fresh for the Overpass.') }, { id: 'arriscar', rotulo: L('Arriscar', 'Risk it'), depois: L('O Capitão sente o golpe hoje. O Viaduto vai cobrar.', 'The Captain feels it today. The Overpass will make you pay.') }],
    sinais: [L('Ganha no corpo', 'Wins with strength'), L('Fecha a área com três zagueiros', 'Packs the box with three centre-backs'), L('Tem dificuldade com quem dribla', 'Struggles against dribblers')],
    missao: L('Vencer de virada', 'Win after going behind'), estudo: L('No corpo ele ganha. Descanse o time antes e use quem dribla.', 'He wins on strength. Rest the team first and use your dribblers.'),
    perdeu: L('Ele senta do seu lado na chuva. "Você não saiu. É só isso que eu olho."', 'He sits next to you in the rain. "You didn’t walk off. That’s all I look at."'),
    venceu: L('O menino devolve a chuteira. O Capitão empurra de volta: "Agora é tua."', 'The boy hands the boots back. The Captain pushes them away: "They’re yours now."') },
  { n: 4, nome: 'Correloko', lugar: L('O Viaduto', 'The Overpass'), chefe: L('Os Gêmeos Faísca', 'The Spark Twins'), medalha: 'dono-do-viaduto',
    quem: L('Tita e Teco, dois técnicos, um time só', 'Tita and Teco, two coaches, one team'), capa: L('A CIDADE NÃO DORMIU', 'THE CITY DIDN’T SLEEP'),
    frase: L('Meia-noite. Farol de carro como refletor.', 'Midnight. Car headlights for floodlights.'),
    cena: [L('Som alto, gente que saiu do turno e veio direto. Ninguém devia ter mais perna, e todo mundo corre.', 'Loud music, people straight from the late shift. Nobody should have legs left, and everybody runs.'), L('É a noite em que o seu time deixa de ser azarão.', 'Tonight your team stops being the underdog.')],
    pergunta: L('Tita quer jogar com você. Teco pede para ela ficar.', 'Tita wants to join you. Teco asks her to stay.'), quando: L('Isso volta nos capítulos 5 e 7.', 'This comes back in chapters 5 and 7.'),
    opcoes: [{ id: 'vem', rotulo: L('Chamar a Tita', 'Bring Tita in'), depois: L('Ela conhece o jogo do Ícaro. Mas a Doutora conhece o dela.', 'She knows Ícaro’s game. But the Doctor knows hers.') }, { id: 'fica', rotulo: L('Deixar os dois juntos', 'Leave them together'), depois: L('Teco não agradece. Abraça a irmã e aumenta o som.', 'Teco doesn’t thank you. He hugs his sister and turns the music up.') }],
    sinais: [L('Corre o jogo inteiro', 'Runs all match long'), L('Joga aberto pelos lados', 'Plays wide on both sides'), L('Perde a cabeça e a posição', 'Loses its head and its shape')],
    missao: L('Vencer marcando três gols ou mais', 'Win scoring three or more'), estudo: L('Eles correm sem olhar. Passe rápido por dentro e a defesa se abre.', 'They run without looking. Quick passes inside and the defence opens.'),
    perdeu: L('O farol apaga. "Amanhã tem de novo", grita a Tita, do escuro.', 'The headlights go out. "Same time tomorrow", Tita shouts from the dark.'),
    venceu: L('Alguém deixou um bilhete no para-brisa: "Já sei como você ganha. Vem ao Centro."', 'Someone left a note on the windscreen: "I know how you win. Come downtown."') },
  { n: 5, nome: L('Resenha', 'Banter'), lugar: L('O Centro', 'Downtown'), chefe: L('A Doutora', 'The Doctor'), medalha: 'dono-do-centro',
    quem: L('Ex-analista do Ícaro. Estuda você desde o capítulo 1', 'Ícaro’s former analyst. Has studied you since chapter 1'), capa: L('ELA SABIA. VOCÊ GANHOU.', 'SHE KNEW. YOU STILL WON.'),
    frase: L('Você faz sempre a mesma coisa quando está ganhando.', 'You always do the same thing when you’re winning.'),
    cena: [L('Ela abre um caderno com todos os seus jogos, em letra pequena.', 'She opens a notebook with every match you played, in tiny handwriting.'), L('No bar ao lado, a mesa discute se o seu time é de verdade. Todo mundo é técnico na segunda-feira.', 'At the bar next door they argue whether your team is for real. On Mondays everyone is a coach.')],
    pergunta: L('Um portador deixa o caderno dela na sua mesa. Quem manda é o Ícaro.', 'A courier leaves her notebook on your table. It comes from Ícaro.'), quando: L('Isso volta no capítulo 7.', 'This comes back in chapter 7.'),
    opcoes: [{ id: 'ler', rotulo: L('Ler o caderno', 'Read it'), depois: L('Agora você sabe o que ela sabe. E deve uma ao Ícaro.', 'Now you know what she knows. And you owe Ícaro one.') }, { id: 'devolver', rotulo: L('Devolver fechado', 'Return it unopened'), depois: L('Ela confere o lacre. Passa a chamar você pelo nome.', 'She checks the seal. From then on she calls you by your name.') }],
    sinais: [L('Sempre bem posicionada', 'Always in position'), L('Troca passe até achar o espaço', 'Passes until it finds the gap'), L('Perde na força', 'Loses the physical battle')],
    missao: L('Vencer com uma formação diferente da que venceu o Viaduto', 'Win with a different formation from the one that beat the Overpass'), estudo: L('Ela estudou o seu time de sempre. Mude a formação e jogue no corpo.', 'She studied your usual team. Change the formation and get physical.'),
    perdeu: L('Ela arranca uma página e entrega: "É por isso que você perdeu."', 'She tears out a page and hands it over: "This is why you lost."'),
    venceu: L('Ela escreve na última página: "Mudou." E o endereço do Estádio Velho.', 'She writes on the last page: "Changed." And the address of the Old Stadium.') },
  { n: 6, nome: L('Respeito', 'Respect'), lugar: L('O Estádio Velho', 'The Old Stadium'), chefe: 'Seu Nove', medalha: 'dono-do-estadio-velho',
    quem: L('O último a vestir a 9 da cidade. Irmão da Dona Cida', 'The last to wear the city’s 9. Dona Cida’s brother'), capa: L('O ESTÁDIO VELHO ACENDEU', 'THE OLD STADIUM LIT UP'),
    frase: L('Cada um que chega aqui lê um nome diferente.', 'Everyone who comes here reads a different name.'),
    cena: [L('Foi ele quem arrancou a camisa da parede, para ninguém comprar.', 'He is the one who tore the shirt off the wall, so nobody could buy it.'), L('Ele abre uma caixa e vira a camisa. Nas costas está escrito:', 'He opens a box and turns the shirt around. On the back it says:')],
    pergunta: L('Ele pergunta quem é o Ícaro para você.', 'He asks who Ícaro is to you.'), quando: L('Isso volta no capítulo 7.', 'This comes back in chapter 7.'),
    opcoes: [{ id: 'contar', rotulo: L('Contar que foi seu sócio', 'Admit he was your partner'), depois: L('Ele joga mais duro com você. E ensina o que sabe do Ícaro.', 'He plays you harder. And teaches you what he knows about Ícaro.') }, { id: 'esconder', rotulo: L('Mudar de assunto', 'Change the subject'), depois: L('Ele fecha a caixa devagar. Já sabia.', 'He closes the box slowly. He already knew.') }],
    sinais: [L('Tem paciência com a bola', 'Patient on the ball'), L('Não se abala quando perde', 'Unshaken when losing'), L('É mais lento que você', 'Slower than you')],
    missao: L('Vencer com mais posse de bola que ele', 'Win with more possession than him'), estudo: L('Ele não erra com a bola no pé. Marque a saída e corra mais.', 'He doesn’t miss with the ball at his feet. Press the build-up and outrun him.'),
    perdeu: L('Ele convida você para ficar depois do jogo. Só os dois, uma bola e um gol.', 'He asks you to stay after the match. Just the two of you, a ball and a goal.'),
    venceu: L('Os refletores acendem pela primeira vez em anos. "Leva a camisa. Mas não veste ainda."', 'The floodlights come on for the first time in years. "Take the shirt. Don’t wear it yet."') },
  { n: 7, nome: L('Ouro', 'Gold'), lugar: L('A Arena', 'The Arena'), chefe: 'Ícaro', medalha: 'dono-da-cidade',
    quem: L('O sócio que vendeu o time na véspera da final', 'The partner who sold the team the night before the final'), capa: L('A 9 TEM DONO', 'THE 9 HAS AN OWNER'),
    frase: L('É a final que você não jogou.', 'This is the final you never played.'),
    cena: [L('Tudo brilha e nada tem dono. Do lado de fora, a cidade inteira desce a pé.', 'Everything shines and nothing belongs to anyone. Outside, the whole city comes down on foot.'), L('Cada um traz um nome escrito a giz. Falta um traço do 9.', 'Each one carries a name written in chalk. The 9 is one stroke short.')],
    pergunta: L('Na beira do campo, Ícaro estende a mão.', 'On the touchline, Ícaro holds out his hand.'),
    opcoes: [{ id: 'apertar', rotulo: L('Apertar a mão', 'Shake it'), depois: L('A mão dele está gelada. A sua, não.', 'His hand is cold. Yours isn’t.') }, { id: 'passar', rotulo: L('Passar direto', 'Walk past'), depois: L('A arquibancada percebe antes dele.', 'The crowd notices before he does.') }],
    sinais: [L('Craques em todas as posições', 'Stars in every position'), L('Decide rápido perto do gol', 'Quick to finish near goal'), L('Se perde quando o jogo aperta', 'Falls apart when it gets tight')],
    missao: L('Vencer por dois gols ou mais', 'Win by two goals or more'), estudo: L('É o time mais forte da cidade, e o que menos aguenta pressão. Chegue descansado e não abra a guarda.', 'The strongest team in the city, and the worst under pressure. Arrive rested and keep your guard up.'),
    perdeu: L('A cidade não vai embora. Senta no chão e espera você tentar de novo.', 'The city doesn’t leave. It sits on the ground and waits for you to try again.'),
    venceu: L('Ícaro sai pela porta dos fundos. O portão da frente ficou aberto.', 'Ícaro leaves by the back door. The front gate was left open.') },
];

/** Quem montou o card lê o apelido dele onde o texto diz "o seu craque". */
export const perguntaCom = (c: Capitulo, craque: string | undefined): string => (!craque ? c.pergunta
  : c.n === 1 ? L(`Cida aponta para ${craque}: "Já chegou sabendo ou vai aprender?"`, `Cida points at ${craque}: "Ready already, or will they learn?"`)
    : c.n === 3 ? L(`${craque} sente a coxa e pede para jogar mesmo assim.`, `${craque} feels a tight thigh and asks to play anyway.`) : c.pergunta);
export const finaisCom = (craque: string | undefined): readonly Opcao[] => (!craque ? FINAIS : FINAIS.map((o) => (o.id !== 'craque' ? o
  : { ...o, rotulo: craque, depois: L(`${craque} veste a 9, olha para a arquibancada e aponta para o nome nas costas. Não para si.`, `${craque} puts on the 9, looks at the crowd and points to the name on the back. Not to themselves.`) })));

export const FINAIS: readonly Opcao[] = [
  { id: 'craque', rotulo: L('O seu craque', 'Your star'), depois: L('Ele veste a 9, olha para a arquibancada e aponta para o nome nas costas. Não para si.', 'They put on the 9, look at the crowd and point to the name on the back. Not at themselves.') },
  { id: 'menino', rotulo: L('O menino do Porto', 'The boy from the docks'), depois: L('A camisa vai até o joelho. A mãe dele, na arquibancada, enfim achou lugar.', 'The shirt reaches his knees. In the stands, his mother finally found a seat.') },
  { id: 'parede', rotulo: L('Ninguém. Ela volta para a parede', 'Nobody. It goes back on the wall'), depois: L('Dona Cida prega a camisa no Terrão. Embaixo, um giz e um recado: "Escreve quem te ensinou."', 'Dona Cida pins the shirt up at the Dirt Pitch. Below it, a piece of chalk and a note: "Write who taught you."') },
];
export const capitulo = (n: number): Capitulo | undefined => CAPITULOS[n - 1];
