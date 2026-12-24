/**
 * PERFIS LENDÁRIOS do Create Your Player (docs/CREATE-YOUR-PLAYER.md §Perfis lendários).
 *
 * Na criação, o jogador sorteia um perfil da posição que escolheu: "Você vai jogar como o Ronaldo de 2002".
 * Ele NASCE no formato do craque (os mesmos pontos fortes e fracos) com OVR `OVR_DE_NASCIMENTO` (89, o máximo
 * que o fundador liberou: um por time, pode ser um super jogador) e a evolução caminha no formato do perfil rumo
 * ao PICO dele — e pode passar (o teto é o de todo jogador: 89 + 15 = 99).
 *
 * REGRAS DA FONTE (não mudar sem o fundador):
 *  - NENHUMA foto, imagem ou escudo de craque em lugar nenhum. Só o nome, a temporada e números.
 *  - Os atributos são NOSSOS: a régua abaixo aplicada a fatos públicos (gols, títulos, prêmios, função em
 *    campo). Nunca copiados de EA FC / FIFA / PES / Football Manager (bases protegidas).
 *  - O nome real aparece por decisão do fundador (23/12), ciente do risco do Código Civil art. 18.
 *    `VITE_LENDAS_NOMES=0` desliga e volta ao arquétipo ("Centroavante arrasador · 2002").
 *
 * RÉGUA (escala 40–99 por atributo, no auge daquela temporada):
 *  99 = referência histórica no fundamento · 95 = entre os melhores do mundo · 90 = elite · 85 = muito bom
 *  80 = bom · 70 = regular · 60 = fraco · 45–50 = não faz parte do jogo dele.
 *  No goleiro, marcação = reflexo/defesa, físico = presença, tático = posicionamento.
 *  Especialistas: cabeceio (jogo aéreo), bola parada (falta/escanteio), pênalti (quem bate).
 */
import { overallFromAttributes } from '@/entities/player';
import type { PlayerAttributes, PlayerStrongFoot } from '@/entities/types';
import type { PosicaoDoCriado } from './jogador';

export const OVR_DE_NASCIMENTO = 89;
export const TROCAS_GRATIS = 1;

export interface Lenda {
  id: string;
  nome: string;
  ano: number;
  pos: PosicaoDoCriado;
  pe: PlayerStrongFoot;
  pico: PlayerAttributes;
  estilo: [string, string];
  marca: [string, string];
  feito: [string, string];
}

const CHAVES = ['passe', 'marcacao', 'velocidade', 'drible', 'finalizacao', 'fisico', 'tatico', 'mentalidade', 'confianca', 'fairPlay', 'cabeceio', 'bolaParada', 'penalti'] as const;
export const CHAVES_DO_OVR = CHAVES.slice(0, 10) as unknown as readonly (keyof PlayerAttributes)[];

// id | nome | ano | pos | pé (D/E/A) | pas mar vel dri fin fis tat men con fp cab bp pen | estilo pt/en | marca pt/en | feito pt/en
const TABELA = `
buffon-2006|Buffon|2006|GOL|D|70 95 70 50 30 94 96 96 95 85 60 40 50|Paredão sereno/Calm wall|Colocação perfeita/Perfect positioning|Campeão da Copa de 2006 com a Itália/2006 World Cup winner with Italy
taffarel-1994|Taffarel|1994|GOL|D|66 92 72 52 30 88 92 94 95 88 55 40 60|Goleiro dos pênaltis/Penalty-shootout keeper|Defesa no pênalti/Penalty save|Campeão da Copa de 1994, decisivo nos pênaltis da final/1994 World Cup winner, decisive in the final shootout
marcos-2002|Marcos|2002|GOL|D|62 93 72 48 30 90 90 95 94 85 55 35 45|Goleiro milagreiro/Miracle keeper|Defesa milagrosa/Miracle save|Campeão da Copa de 2002 com o Brasil/2002 World Cup winner with Brazil
casillas-2010|Casillas|2010|GOL|E|66 96 78 52 30 86 92 94 96 88 50 35 45|Reflexo de gato/Cat reflexes|Defesa no um contra um/One-on-one save|Capitão campeão da Copa de 2010 com a Espanha/Captain and 2010 World Cup winner with Spain
neuer-2014|Neuer|2014|GOL|D|88 94 80 66 35 92 95 94 96 85 60 45 60|Goleiro-líbero/Sweeper keeper|Saída da área/Sweeping out of the box|Campeão da Copa de 2014, eleito o melhor goleiro/2014 World Cup winner and best goalkeeper
yashin-1963|Yashin|1963|GOL|D|64 95 74 50 30 92 95 96 94 92 60 35 45|Goleiro imponente/Imposing keeper|Comando da área/Commanding the box|Único goleiro com a Bola de Ouro (1963)/The only goalkeeper to win the Ballon d'Or (1963)
kahn-2002|Kahn|2002|GOL|D|64 95 70 48 30 95 92 97 96 70 60 35 45|Goleiro intimidador/Intimidating keeper|Grito que impõe respeito/Intimidating presence|Eleito o melhor jogador da Copa de 2002/Best player of the 2002 World Cup
schmeichel-1999|Schmeichel|1999|GOL|E|70 94 72 48 35 95 91 96 95 78 70 35 50|Muralha gigante/Giant wall|Defesa em estrela/Star-jump save|Capitão na tríplice coroa do Manchester United em 1999/Captain of Manchester United's 1999 treble
alisson-2019|Alisson|2019|GOL|D|88 93 74 60 30 92 94 94 95 88 55 40 50|Goleiro completo/Complete keeper|Lançamento para o contra-ataque/Long throw to start the counter|Campeão da Champions de 2019 com o Liverpool/2019 Champions League winner with Liverpool
ceni-2005|Rogério Ceni|2005|GOL|D|84 90 66 56 60 86 91 95 94 85 55 97 95|Goleiro artilheiro/Goal-scoring keeper|Gol de falta/Free-kick goal|Campeão mundial com o São Paulo em 2005 e goleiro artilheiro/2005 Club World Cup winner with São Paulo, the goal-scoring keeper
beckenbauer-1974|Beckenbauer|1974|ZAG|D|90 94 80 82 70 86 98 96 96 90 82 75 80|Líbero elegante/Elegant sweeper|Saída de bola conduzindo/Carrying the ball out|Capitão campeão da Copa de 1974 com a Alemanha Ocidental/Captain and 1974 World Cup winner with West Germany
baresi-1994|Baresi|1994|ZAG|D|84 97 78 70 50 84 98 96 94 88 80 60 70|Mestre da linha/Master of the line|Linha de impedimento/Offside trap|Líder da defesa do Milan e vice da Copa de 1994/Leader of Milan's defence and 1994 World Cup runner-up
cannavaro-2006|Cannavaro|2006|ZAG|D|76 97 86 66 45 88 95 96 95 90 90 50 55|Zagueiro relâmpago/Lightning centre-back|Desarme na antecipação/Anticipating tackle|Capitão campeão da Copa de 2006 e Bola de Ouro/Captain and 2006 World Cup winner, Ballon d'Or
lucio-2002|Lúcio|2002|ZAG|D|78 93 85 74 55 92 88 92 94 86 86 50 60|Zagueiro que avança/Marauding centre-back|Arrancada com a bola/Surging run forward|Campeão da Copa de 2002 com o Brasil/2002 World Cup winner with Brazil
ramos-2014|Sergio Ramos|2014|ZAG|D|82 92 84 70 70 92 89 97 96 72 95 70 88|Zagueiro decisivo/Clutch centre-back|Cabeçada no fim/Late header|Gol de cabeça nos acréscimos da final da Champions de 2014/Stoppage-time header in the 2014 Champions League final
vandijk-2019|Van Dijk|2019|ZAG|D|86 95 84 68 60 96 94 95 95 90 94 70 75|Xerife/Sheriff|Ninguém passa/Nobody gets past|Campeão da Champions de 2019 e 2º na Bola de Ouro/2019 Champions League winner, Ballon d'Or runner-up
puyol-2010|Puyol|2010|ZAG|D|70 95 82 58 45 93 92 98 95 86 90 45 50|Coração valente/Braveheart|Carrinho salvador/Last-ditch slide|Gol de cabeça na semifinal e título da Copa de 2010/Semi-final header and 2010 World Cup title
thiagosilva-2013|Thiago Silva|2013|ZAG|D|84 95 82 70 45 88 96 94 93 92 90 50 60|Monstro da leitura/Reading the game|Interceptação limpa/Clean interception|Capitão campeão da Copa das Confederações de 2013/Captain and 2013 Confederations Cup winner
nesta-2003|Nesta|2003|ZAG|D|80 97 85 72 40 87 96 93 94 92 86 45 55|Desarme perfeito/Perfect tackler|Carrinho limpo/Clean slide tackle|Campeão da Champions de 2003 com o Milan/2003 Champions League winner with Milan
aldair-1994|Aldair|1994|ZAG|D|76 93 80 64 40 90 93 92 92 90 88 45 55|Zagueiro de aço/Steel centre-back|Bola aérea defensiva/Defensive header|Campeão da Copa de 1994 com o Brasil/1994 World Cup winner with Brazil
cafu-2002|Cafu|2002|LD|D|84 88 92 84 62 94 88 96 95 88 70 65 60|Lateral incansável/Tireless full-back|Subida pela direita/Overlapping run|Capitão campeão da Copa de 2002 com o Brasil/Captain and 2002 World Cup winner with Brazil
carlosalberto-1970|Carlos Alberto|1970|LD|D|85 88 86 78 75 88 92 97 95 88 75 65 70|Capitão da arrancada/Captain on the charge|Chute de chegada/Arriving strike|Capitão do Brasil de 1970 e gol na final/Brazil's 1970 captain, scored in the final
djalmasantos-1958|Djalma Santos|1958|LD|D|82 90 86 76 55 90 92 93 93 90 72 60 60|Lateral seguro/Rock-solid full-back|Marcação colada/Tight marking|Campeão da Copa de 1958 com o Brasil/1958 World Cup winner with Brazil
lahm-2014|Lahm|2014|LD|D|92 90 86 84 60 82 96 96 94 95 60 70 75|Lateral inteligente/Intelligent full-back|Desarme no tempo certo/Perfectly timed tackle|Capitão campeão da Copa de 2014 com a Alemanha/Captain and 2014 World Cup winner with Germany
danialves-2009|Daniel Alves|2009|LD|D|90 82 92 88 68 84 86 92 96 80 60 82 70|Lateral-ponta/Wing-back winger|Tabela pela direita/One-two down the right|Seis títulos com o Barcelona em 2009/Six titles with Barcelona in 2009
zanetti-2010|Zanetti|2010|LD|D|86 90 88 84 58 92 92 97 94 95 64 60 60|Lateral de força/Power full-back|Condução de área a área/Box-to-box carry|Capitão da tríplice coroa da Inter em 2010/Captain of Inter's 2010 treble
thuram-1998|Thuram|1998|LD|D|78 93 88 72 55 94 90 93 92 90 82 45 55|Lateral fortaleza/Fortress full-back|Chegada surpresa/Surprise run into the box|Os dois gols da semifinal e o título da Copa de 1998/Both semi-final goals and the 1998 World Cup title
jorginho-1994|Jorginho|1994|LD|D|82 87 86 78 55 84 86 90 90 88 64 70 60|Lateral de cruzamento/Crossing full-back|Cruzamento na medida/Pinpoint cross|Campeão da Copa de 1994 com o Brasil/1994 World Cup winner with Brazil
trent-2019|Alexander-Arnold|2019|LD|D|95 80 84 82 72 82 86 90 93 86 62 95 80|Lateral armador/Playmaking full-back|Cruzamento de três dedos/Outside-of-the-boot cross|Campeão da Champions de 2019 com o Liverpool/2019 Champions League winner with Liverpool
leandro-1982|Leandro|1982|LD|D|86 86 86 84 62 82 86 88 90 88 66 72 60|Lateral técnico/Technical full-back|Passe de primeira/First-time pass|Titular da Seleção de 1982/Starter for Brazil's 1982 side
robertocarlos-1997|Roberto Carlos|1997|LE|E|84 85 97 82 82 92 82 93 97 85 70 97 75|Canhão da esquerda/Left-foot cannon|Falta de longe/Long-range free kick|O gol de falta impossível contra a França em 1997/The impossible free kick against France in 1997
maldini-1994|Maldini|1994|LE|A|84 96 88 80 55 90 97 97 95 94 85 55 60|Lateral perfeito/Perfect defender|Desarme sem falta/Foul-free tackle|Campeão da Champions de 1994 com o Milan/1994 Champions League winner with Milan
niltonsantos-1958|Nilton Santos|1958|LE|D|86 90 86 84 62 86 94 94 92 92 70 60 60|Lateral completo/Complete full-back|Lateral que ataca/Attacking full-back|Campeão da Copa de 1958 com o Brasil/1958 World Cup winner with Brazil
marcelo-2017|Marcelo|2017|LE|E|90 78 88 94 75 82 86 90 95 84 60 72 65|Lateral driblador/Dribbling full-back|Drible na linha de fundo/Byline dribble|Campeão da Champions de 2017 com o Real Madrid/2017 Champions League winner with Real Madrid
branco-1994|Branco|1994|LE|E|82 84 86 76 72 88 84 92 94 84 70 94 80|Bomba de falta/Free-kick bomb|Falta rasteira/Driven free kick|Gol de falta contra a Holanda e título da Copa de 1994/Free kick against the Netherlands and the 1994 World Cup title
junior-1982|Júnior|1982|LE|D|90 84 86 88 70 82 92 92 92 92 66 78 70|Lateral maestro/Maestro full-back|Passe de fora da área/Pass from deep|Titular da Seleção de 1982/Starter for Brazil's 1982 side
ashleycole-2012|Ashley Cole|2012|LE|E|82 92 92 82 55 84 90 93 93 86 62 55 60|Marcador implacável/Relentless marker|Corte na corrida/Recovery run|Campeão da Champions de 2012 com o Chelsea/2012 Champions League winner with Chelsea
brehme-1990|Brehme|1990|LE|A|88 86 84 80 75 84 90 93 95 88 70 92 94|Ambidestro decisivo/Clutch two-footer|Pênalti frio/Ice-cold penalty|Gol de pênalti na final e título da Copa de 1990/Penalty winner in the final and the 1990 World Cup
facchetti-1968|Facchetti|1968|LE|D|82 88 88 76 74 92 90 94 92 92 82 60 70|Lateral goleador/Goal-scoring full-back|Infiltração na área/Late run into the box|Capitão campeão da Eurocopa de 1968 com a Itália/Captain and Euro 1968 winner with Italy
davies-2020|Alphonso Davies|2020|LE|E|82 82 98 88 62 88 80 88 92 88 60 55 55|Foguete/Rocket|Arrancada de campo inteiro/Full-pitch sprint|Campeão da Champions de 2020 com o Bayern/2020 Champions League winner with Bayern
makelele-2003|Makélélé|2003|VOL|D|88 95 80 74 45 84 97 95 93 86 60 50 55|Âncora/The anchor|Roubada e passe curto/Win it and pass short|Campeão espanhol com o Real Madrid em 2003/Spanish champion with Real Madrid in 2003
dunga-1994|Dunga|1994|VOL|D|88 94 74 66 55 90 95 98 95 82 75 65 85|Capitão de ferro/Iron captain|Cobrança da cabeça da área/Strike from the edge|Capitão campeão da Copa de 1994 com o Brasil/Captain and 1994 World Cup winner with Brazil
gilbertosilva-2002|Gilberto Silva|2002|VOL|D|84 93 74 62 50 92 95 93 92 90 85 50 55|Muralha invisível/Invisible wall|Cobertura certa/Perfect cover|Campeão da Copa de 2002 com o Brasil/2002 World Cup winner with Brazil
maurosilva-1994|Mauro Silva|1994|VOL|D|84 95 72 64 48 92 94 94 92 86 78 50 55|Cão de guarda/Guard dog|Desarme no meio/Midfield tackle|Campeão da Copa de 1994 com o Brasil/1994 World Cup winner with Brazil
kante-2018|Kanté|2018|VOL|D|86 96 86 82 55 90 94 95 92 95 60 50 55|Pulmão do time/The team's lungs|Pressão que rouba/Ball-winning press|Campeão da Copa de 2018 com a França/2018 World Cup winner with France
busquets-2010|Busquets|2010|VOL|D|94 92 70 84 50 82 98 95 94 88 70 55 60|Volante pensador/Thinking pivot|Giro sob pressão/Turn under pressure|Campeão da Copa de 2010 com a Espanha/2010 World Cup winner with Spain
vieira-2004|Vieira|2004|VOL|D|88 94 84 82 65 95 92 96 95 80 82 55 75|Gigante de área a área/Box-to-box giant|Roubada e arrancada/Win it and drive|Capitão dos Invencíveis do Arsenal em 2004/Captain of Arsenal's 2004 Invincibles
gattuso-2006|Gattuso|2006|VOL|D|80 96 78 66 45 94 90 98 94 68 60 45 55|Pitbull/Pitbull|Marcação sem trégua/Relentless marking|Campeão da Copa de 2006 com a Itália/2006 World Cup winner with Italy
casemiro-2017|Casemiro|2017|VOL|D|86 95 74 68 70 95 93 95 94 78 86 65 70|Tanque/The tank|Chute de longe/Long-range strike|Campeão da Champions de 2017 com o Real Madrid/2017 Champions League winner with Real Madrid
keane-1999|Roy Keane|1999|VOL|D|88 95 78 74 65 92 93 99 96 64 80 55 70|Líder feroz/Fierce leader|Carrinho que vira o jogo/Game-turning tackle|Capitão do Manchester United na temporada da tríplice coroa/Manchester United captain in the treble season
pirlo-2006|Pirlo|2006|MC|D|99 76 70 88 78 70 98 96 96 88 60 97 96|Maestro/The maestro|Lançamento de 40 metros/40-metre pass|Campeão da Copa de 2006, eleito o melhor da final/2006 World Cup winner, man of the match in the final
xavi-2010|Xavi|2010|MC|D|99 80 74 92 70 72 99 95 95 92 55 80 75|Relojoeiro/The watchmaker|Passe que nunca erra/Pass that never misses|Campeão da Copa de 2010 com a Espanha/2010 World Cup winner with Spain
iniesta-2010|Iniesta|2010|MC|D|95 76 80 97 80 74 96 96 96 92 50 75 75|Ilusionista/The illusionist|Drible em giro curto/Quick swivel dribble|O gol do título na final da Copa de 2010/The winning goal in the 2010 World Cup final
modric-2018|Modric|2018|MC|D|97 84 82 94 78 78 96 97 95 90 55 88 85|Maestro incansável/Tireless maestro|Passe de três dedos/Outside-of-the-boot pass|Bola de Ouro de 2018 e melhor jogador da Copa/2018 Ballon d'Or and best player of the World Cup
kroos-2014|Kroos|2014|MC|D|98 80 68 86 82 80 96 95 96 90 60 94 90|Metrônomo/The metronome|Inversão de jogo/Switch of play|Campeão da Copa de 2014 com a Alemanha/2014 World Cup winner with Germany
gerrard-2005|Gerrard|2005|MC|D|94 84 82 84 90 90 92 99 96 86 80 90 90|Capitão da virada/Comeback captain|Chute de fora da área/Strike from outside the box|Capitão na virada de Istambul, Champions de 2005/Captain of the Istanbul comeback, 2005 Champions League
gerson-1970|Gérson|1970|MC|E|97 78 72 86 84 76 96 94 94 88 60 88 80|Armador canhoto/Left-footed playmaker|Lançamento de canhota/Left-footed long pass|Campeão da Copa de 1970, gol na final/1970 World Cup winner, scored in the final
falcao-1982|Falcão|1982|MC|D|94 84 78 88 84 82 95 94 94 92 75 80 80|Meio-campo elegante/Elegant midfielder|Chegada ao ataque/Late run forward|Titular da Seleção de 1982/Starter for Brazil's 1982 side
matthaus-1990|Matthäus|1990|MC|D|92 92 86 86 88 90 95 98 97 84 75 86 92|Motor completo/Complete engine|Arrancada e chute/Drive and shoot|Capitão campeão da Copa de 1990 com a Alemanha Ocidental/Captain and 1990 World Cup winner with West Germany
debruyne-2020|De Bruyne|2020|MC|D|98 76 84 88 88 82 94 94 96 86 60 94 85|Assistente/The assist king|Cruzamento rasteiro na área/Driven low cross|Recorde de 20 assistências na Premier League 2019/20/Record-equalling 20 Premier League assists in 2019/20
zidane-1998|Zidane|1998|MEI|D|97 72 80 98 88 86 96 96 97 80 90 90 92|Gênio elegante/Elegant genius|Roleta/The roulette|Dois gols de cabeça na final da Copa de 1998/Two headed goals in the 1998 World Cup final
maradona-1986|Maradona|1986|MEI|E|96 62 90 99 94 80 95 98 98 80 60 94 85|Driblador canhoto/Left-footed dribbler|Arrancada driblando todos/Slaloming run|Campeão da Copa de 1986 com a Argentina/1986 World Cup winner with Argentina
zico-1981|Zico|1981|MEI|D|97 60 84 94 95 72 95 95 96 90 70 99 92|Camisa 10 cobrador/Free-kick number 10|Falta no ângulo/Top-corner free kick|Campeão mundial com o Flamengo em 1981/1981 Intercontinental Cup winner with Flamengo
kaka-2007|Kaká|2007|MEI|D|92 62 95 94 92 84 92 94 96 92 70 80 85|Meia flecha/Arrow playmaker|Arrancada em velocidade/Explosive run|Bola de Ouro de 2007 e campeão da Champions/2007 Ballon d'Or and Champions League winner
rivaldo-1999|Rivaldo|1999|MEI|E|92 62 86 95 95 82 90 94 96 85 75 97 88|Canhota mágica/Magic left foot|Bicicleta/Bicycle kick|Bola de Ouro de 1999/1999 Ballon d'Or
socrates-1982|Sócrates|1982|MEI|D|97 66 74 90 90 84 96 95 95 92 85 80 90|Meia cerebral/Cerebral playmaker|Passe de calcanhar/Backheel pass|Capitão da Seleção de 1982/Brazil's 1982 captain
platini-1984|Platini|1984|MEI|D|98 60 78 92 97 76 95 96 98 88 80 98 96|Meia goleador/Goal-scoring playmaker|Falta por cima da barreira/Free kick over the wall|Nove gols e o título da Eurocopa de 1984/Nine goals and the Euro 1984 title
cruyff-1974|Cruyff|1974|MEI|D|96 70 92 98 92 76 98 97 98 82 70 85 85|Futebol total/Total football|Giro de corpo/Body-swerve turn|Bola de Ouro de 1974 e vice da Copa/1974 Ballon d'Or and World Cup runner-up
totti-2001|Totti|2001|MEI|D|96 62 78 92 93 84 94 95 96 80 75 92 96|Meia de área/Second striker|Cavadinha/The chip|Capitão campeão italiano com a Roma em 2001/Captain and Serie A champion with Roma in 2001
riquelme-2000|Riquelme|2000|MEI|D|98 58 66 94 84 76 97 92 95 86 60 96 90|Camisa 10 clássico/Classic number 10|Pausa e passe/Pause and pass|Campeão mundial com o Boca Juniors em 2000/2000 Intercontinental Cup winner with Boca Juniors
messi-2012|Messi|2012|PD|E|94 50 94 99 97 70 94 97 98 90 60 92 85|Gênio da canhota/Left-footed genius|Corte para dentro e chute/Cut inside and shoot|91 gols no ano de 2012/91 goals in the 2012 calendar year
cristiano-2008|Cristiano Ronaldo|2008|PD|D|86 50 97 94 96 92 88 98 98 82 95 92 92|Atleta goleador/Athletic goal machine|Falta de chute seco/Knuckleball free kick|Bola de Ouro de 2008 e campeão da Champions/2008 Ballon d'Or and Champions League winner
garrincha-1962|Garrincha|1962|PD|D|84 48 94 99 90 70 85 94 96 92 60 75 70|Driblador imprevisível/Unpredictable dribbler|Drible para fora/The outside feint|Craque e artilheiro do título da Copa de 1962/Star and top scorer of the 1962 World Cup title
jairzinho-1970|Jairzinho|1970|PD|D|84 50 95 92 94 88 86 95 95 88 75 70 75|Ponta explosivo/Explosive winger|Arrancada pela direita/Burst down the right|Gol em todos os jogos da Copa de 1970/Scored in every game of the 1970 World Cup
robben-2013|Robben|2013|PD|E|86 48 94 95 92 76 86 94 96 80 55 82 85|Ponta de corte/Inverted winger|Corte para a canhota/Cut onto the left|O gol do título na final da Champions de 2013/The winning goal in the 2013 Champions League final
salah-2018|Salah|2018|PD|E|86 52 96 92 95 80 86 94 96 88 60 70 85|Ponta artilheiro/Goal-scoring winger|Finalização de canhota/Left-footed finish|32 gols na Premier League 2017/18, recorde da época/32 Premier League goals in 2017/18, then a record
figo-2000|Figo|2000|PD|D|92 56 88 95 86 82 90 95 96 85 65 88 80|Ponta clássico/Classic winger|Drible e cruzamento/Dribble and cross|Bola de Ouro de 2000/2000 Ballon d'Or
beckham-1999|Beckham|1999|PD|D|97 66 80 82 84 82 92 95 96 82 65 99 92|Pé calibrado/Calibrated right foot|Cruzamento com efeito/Curling cross|Os cruzamentos da tríplice coroa do Manchester United/The crosses of Manchester United's treble
bebeto-1994|Bebeto|1994|PD|D|88 50 90 92 93 70 90 92 94 92 70 75 80|Parceiro de ataque/Strike partner|Tabela curta/Quick one-two|Campeão da Copa de 1994 com o Brasil/1994 World Cup winner with Brazil
matthews-1953|Stanley Matthews|1953|PD|D|92 48 92 98 78 70 90 95 94 98 55 75 60|Mago do drible/Wizard of dribble|Drible e cruzamento/Dribble and cross|A final da Copa da Inglaterra de 1953, que leva o nome dele/The 1953 FA Cup final that bears his name
ronaldinho-2005|Ronaldinho|2005|PE|D|95 50 92 99 92 82 92 96 99 88 60 95 88|Mágico do drible/Dribbling magician|Elástico/The elastico|Bola de Ouro de 2005/2005 Ballon d'Or
neymar-2015|Neymar|2015|PE|D|90 50 96 99 92 70 88 94 98 74 58 90 95|Ousadia e alegria/Flair and joy|Caneta/The nutmeg|Tríplice coroa com o Barcelona em 2015/Treble with Barcelona in 2015
rivelino-1970|Rivelino|1970|PE|E|92 54 86 96 92 80 90 94 96 84 62 98 85|Ponta de chute forte/Power-shot winger|Elástico/The elastico|Campeão da Copa de 1970 com o Brasil/1970 World Cup winner with Brazil
giggs-1999|Giggs|1999|PE|E|92 56 95 95 85 76 90 95 95 92 60 82 75|Ponta veloz/Flying winger|Arrancada driblando/Dribbling sprint|O gol solo na semifinal da Copa da Inglaterra de 1999/The solo goal in the 1999 FA Cup semi-final
nedved-2003|Nedved|2003|PE|A|94 70 92 92 92 90 92 98 96 86 70 88 85|Meia incansável/Tireless midfielder|Chute de longe com os dois pés/Long shot with either foot|Bola de Ouro de 2003/2003 Ballon d'Or
ribery-2013|Ribéry|2013|PE|D|92 56 94 96 85 76 90 95 96 78 55 82 82|Ponta endiabrado/Devilish winger|Drible curto/Tight dribble|Tríplice coroa com o Bayern em 2013/Treble with Bayern in 2013
hazard-2015|Hazard|2015|PE|D|90 50 92 98 88 76 90 93 96 88 50 80 92|Driblador baixinho/Low-centre dribbler|Proteção de bola/Shielding the ball|Melhor jogador da Premier League 2014/15 e campeão/2014/15 Premier League player of the season and champion
vinicius-2024|Vinícius Júnior|2024|PE|D|86 52 97 96 90 80 86 94 97 76 60 72 80|Ponta decisivo/Big-game winger|Drible em velocidade/Dribble at full speed|Gol na final e título da Champions de 2024/Scored in the final and won the 2024 Champions League
zagallo-1958|Zagallo|1958|PE|E|88 74 88 88 82 84 96 94 92 92 60 75 70|Ponta tático/Tactical winger|Recomposição pela esquerda/Tracking back on the left|Campeão da Copa de 1958 com o Brasil/1958 World Cup winner with Brazil
mane-2019|Mané|2019|PE|D|84 60 96 92 92 84 88 95 94 90 75 65 75|Ponta pressão/Pressing winger|Diagonal em velocidade/Diagonal sprint|Campeão da Champions de 2019 com o Liverpool/2019 Champions League winner with Liverpool
ronaldo-2002|Ronaldo|2002|ATA|D|84 45 97 97 98 90 86 97 98 88 82 75 92|Centroavante arrasador/Unstoppable striker|Arrancada e pedalada/Sprint and step-over|Oito gols e o título da Copa de 2002/Eight goals and the 2002 World Cup title
pele-1970|Pelé|1970|ATA|D|94 60 92 97 98 86 94 98 99 92 92 88 92|Atacante completo/Complete forward|Cabeçada que sobe mais alto/Header that rises above all|Tricampeão do mundo na Copa de 1970/Third World Cup title in 1970
romario-1994|Romário|1994|ATA|D|86 40 92 96 98 72 88 95 98 82 70 70 88|Matador da área/Penalty-box assassin|Bico de chuteira/Toe-poke finish|Melhor jogador e campeão da Copa de 1994/Best player and winner of the 1994 World Cup
vanbasten-1988|Van Basten|1988|ATA|D|88 50 86 92 98 88 90 95 97 86 92 80 88|Centroavante técnico/Technical striker|Voleio impossível/Impossible volley|O voleio na final da Eurocopa de 1988/The volley in the Euro 1988 final
muller-1970|Gerd Müller|1970|ATA|D|76 50 82 84 99 82 88 95 97 88 90 60 88|Artilheiro de área/Box poacher|Finalização de primeira/First-time finish|Dez gols na Copa de 1970/Ten goals at the 1970 World Cup
eusebio-1966|Eusébio|1966|ATA|D|82 50 96 92 97 86 86 95 96 90 82 86 95|Atacante potente/Powerful striker|Chute potente/Thunderous shot|Artilheiro da Copa de 1966 com nove gols/1966 World Cup top scorer with nine goals
henry-2004|Henry|2004|ATA|D|88 50 97 94 96 84 88 95 97 86 70 86 88|Atacante relâmpago/Lightning striker|Chute colocado no canto/Side-foot finish into the corner|Artilheiro dos Invencíveis do Arsenal em 2004/Top scorer of Arsenal's 2004 Invincibles
mbappe-2018|Mbappé|2018|ATA|D|84 45 99 94 92 84 84 92 96 86 70 70 85|Jovem foguete/Teenage rocket|Arrancada imparável/Unstoppable burst|Campeão da Copa de 2018 aos 19 anos, gol na final/2018 World Cup winner at 19, scored in the final
lewandowski-2020|Lewandowski|2020|ATA|D|86 52 84 88 99 88 92 96 96 90 92 82 92|Finalizador completo/Complete finisher|Gol de qualquer jeito/Goals from anywhere|Campeão da Champions de 2020 e artilheiro do torneio/2020 Champions League winner and top scorer
haaland-2023|Haaland|2023|ATA|E|72 50 92 82 99 95 84 95 97 86 88 60 90|Ciborgue do gol/Goal cyborg|Finalização no primeiro toque/One-touch finish|36 gols na Premier League 2022/23, recorde/Record 36 Premier League goals in 2022/23
`;

const PE: Record<string, PlayerStrongFoot> = { D: 'right', E: 'left', A: 'both' };
const par = (s: string): [string, string] => { const [pt, en] = s.split('/'); return [pt!.trim(), (en ?? pt)!.trim()]; };

export const LENDAS: readonly Lenda[] = TABELA.trim().split('\n').map((linha) => {
  const [id, nome, ano, pos, pe, nums, estilo, marca, feito] = linha.split('|');
  const v = nums!.trim().split(/\s+/).map(Number);
  const pico = Object.fromEntries(CHAVES.map((k, i) => [k, v[i]!])) as unknown as PlayerAttributes;
  return { id: id!, nome: nome!, ano: Number(ano), pos: pos as PosicaoDoCriado, pe: PE[pe!]!, pico, estilo: par(estilo!), marca: par(marca!), feito: par(feito!) };
});

const POR_ID = new Map(LENDAS.map((l) => [l.id, l]));
export const lendaPorId = (id: string | undefined | null): Lenda | undefined => (id ? POR_ID.get(id) : undefined);
export const lendasDaPosicao = (pos: string): Lenda[] => LENDAS.filter((l) => l.pos === pos);

/** Nome real LIGADO (fundador, 23/12: "Publicar com nomes reais"). `VITE_LENDAS_NOMES=0` volta ao arquétipo. */
export const NOMES_REAIS: boolean = (() => {
  try { return (import.meta as { env?: Record<string, string> }).env?.VITE_LENDAS_NOMES !== '0'; } catch { return true; }
})();
export function nomeDaLenda(l: Lenda, en = false, reais = NOMES_REAIS): string {
  return reais ? `${l.nome} ${l.ano}` : `${l.estilo[en ? 1 : 0]} · ${l.ano}`;
}
/** Só o título (sem a temporada): o nome real ou o arquétipo — a tela do sorteio põe o ano embaixo. */
export function tituloDaLenda(l: Lenda, en = false, reais = NOMES_REAIS): string {
  return reais ? l.nome : l.estilo[en ? 1 : 0];
}

/** OVR do pico na posição do perfil — o teto da evolução de quem nasceu dele. */
export const ovrDoPico = (l: Lenda): number => overallFromAttributes(l.pico, l.pos);

/**
 * O jogador NASCE no formato do perfil com OVR 89: cada atributo estica ou encolhe na mesma proporção em torno
 * de 40 (o ponto forte continua forte, o fraco continua fraco). Busca binária no fator — todo perfil nasce
 * igual de forte, muda o jeito de jogar.
 */
export function nascerComo(l: Lenda): PlayerAttributes {
  const alvo = OVR_DE_NASCIMENTO;
  const escala = (f: number): PlayerAttributes =>
    Object.fromEntries(CHAVES.map((k) => [k, Math.max(35, Math.min(99, Math.round(40 + (l.pico[k] - 40) * f)))])) as unknown as PlayerAttributes;
  let lo = 0, hi = 2, melhor = escala(0);
  for (let i = 0; i < 24; i++) {
    const f = (lo + hi) / 2, a = escala(f);
    if (overallFromAttributes(a, l.pos) <= alvo) { melhor = a; lo = f; } else hi = f;
  }
  return melhor;
}

/** Hash estável (FNV-1a) para o sorteio não depender de Math.random: mesma semente, mesmo perfil. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/**
 * O sorteio: a ordem dos perfis da posição é embaralhada pela semente (o clube) e `troca` escolhe a posição na
 * fila — a troca grátis mostra sempre o PRÓXIMO, nunca repete o anterior. Apagar e criar de novo não sorteia
 * outro: o clube é o mesmo, a fila é a mesma.
 */
export function sortearLenda(semente: string, pos: string, troca = 0): Lenda | undefined {
  const fila = lendasDaPosicao(pos)
    .map((l) => ({ l, k: hash(`${semente}|${pos}|${l.id}`) }))
    .sort((a, b) => a.k - b.k || a.l.id.localeCompare(b.l.id));
  return fila.length ? fila[troca % fila.length]!.l : undefined;
}

/** Quanto do caminho do nascimento até o pico já foi feito (0–100). */
export function caminhoAtePico(l: Lenda, ovrAtual: number): number {
  const ini = OVR_DE_NASCIMENTO, fim = ovrDoPico(l);
  if (fim <= ini) return 100;
  return Math.max(0, Math.min(100, Math.round(((ovrAtual - ini) / (fim - ini)) * 100)));
}
