# 🃏 Mesa dos Crias

Site para jogar **Poker Texas Hold'em, Sueca, UNO, Xadrez 3D, Conquista, Magnata e Sinuca** com os amigos, ao vivo, de qualquer lugar (Brasil, Portugal, Bélgica…). Abre no celular e no PC, sem instalar nada.

## O que já tem
- **Sete jogos**: **Sinuca** (bola 8 no estilo dos jogos de celular: mira com bola fantasma, régua de ajuste fino, barra de força e efeito; física igual no servidor e no navegador), Poker Texas Hold'em (blinds que sobem por nível, 2 a 9 lugares), Sueca (regras portuguesas, com pausa), UNO (+2/+4 acumulam, comprar até poder jogar, várias cartas iguais de uma vez), Xadrez 3D (temas, relógio, empate e desistência), **Conquista** (estratégia de territórios no mapa-múndi, 2 a 6, objetivos secretos ou conquistar o mundo, batalhas com dados 3D em que cada lado rola os seus, e 5 versões: Clássico, Aviação, Medieval, Mitológico e Relâmpago) e **Magnata** (compra e venda de imóveis nas cidades dos crias, 2 a 6, com tempo limite).
- **Bots**: botão "Jogar com bots" no lobby e opção de bots ao criar a mesa, em todos os jogos. O anfitrião chama ou tira bots na mesa. Eles jogam no servidor (o xadrez pensa numa thread separada, `chess-worker.js`) e não entram no ranking.
- **Amigos**: adicione pelo email (cada um coloca o seu no perfil), veja quem está online e em qual mesa, entre direto na mesa do amigo ou chame os amigos para a sua.
- **Anfitrião**: quem cria a mesa aperta "Iniciar partida" quando a galera chegar. Dá para entrar só para **assistir**.
- **Foto de perfil** na mesa, no chat, nos resultados e no ranking.
- **Mesa 3D aveludada** com a marca RASTANIACOS, ambiente decorado, holofote em quem joga, fichas animadas ao lado do nome e reações com ícone na foto.
- **Arrastar e soltar** cartas na mesa (Sueca e UNO).
- **Ranking com maestrias**: níveis de Iniciante a Lenda e conquistas em cada jogo.
- **Dicas** de cada jogo no botão 💡.

> Fichas são virtuais, só pela diversão. Nada de dinheiro de verdade.

## Colocar no ar (grátis, no Render)

1. Crie uma conta no **GitHub** (github.com) e crie um repositório novo, por exemplo `mesa-dos-crias`.
2. No repositório, clique em **"uploading an existing file"** e arraste **todos os arquivos desta pasta**. Confirme em **Commit changes**.
3. Crie uma conta no **Render** (render.com), entrando com o GitHub.
4. Clique em **New → Web Service**, escolha o repositório e confira:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. Clique em **Deploy**. Em 2–3 minutos aparece um link tipo `https://mesa-dos-crias.onrender.com`. Pronto, é só mandar no grupo!

### Bom saber sobre o plano grátis
- Se ninguém usar o site por 15 minutos, o servidor "dorme". O primeiro a abrir depois espera uns 30–60 segundos para ele acordar. Durante o jogo ele fica acordado.
- Quando o servidor dorme ou reinicia, as mesas abertas somem (as fichas são só da sessão). É só criar outra.
- Para nunca dormir, o plano pago do Render custa cerca de US$ 7/mês.

### Instalar como aplicativo no celular
Abra o link no navegador → menu → **"Adicionar à tela inicial"**. Fica com ícone, em tela cheia, igual a um app.

## Rodar no seu PC (para testar)
Precisa do Node.js 18 ou mais novo.
```
npm install
npm start
```
Abra http://localhost:3000 (para testar com várias pessoas, abra em abas anônimas diferentes).

## Estrutura
- `server.js` — servidor, lobby, fotos, ranking e mesas ao vivo (Socket.io).
- `bots.js` e `chess-worker.js` — os bots de todos os jogos.
- `poker.js`, `handEval.js`, `sueca.js`, `uno.js`, `chess-table.js`, `war.js`, `magnata.js`, `base.js` — regras dos jogos (o servidor valida tudo).
- `sinuca.js` (regras da bola 8), `sinuca-phys.js` (física, também servida ao navegador em `/sinuca-phys.js`) e `sinuca-view.js` (mesa em canvas).
- `war-data.js` e `war-map.js` — mapa do Conquista (gerado a partir do Natural Earth, domínio público). O tabuleiro do Magnata é servido pelo próprio servidor em `/magnata-board.js`.
- `chesslib.js` — biblioteca chess.js (licença BSD, aviso no topo do arquivo).
- `index.html`, `style.css`, `app.js`, `stage.js` — telas, mesa 3D e efeitos.
- `poker-view.js`, `sueca-view.js`, `uno-view.js`, `chess-view.js`, `war-view.js`, `magnata-view.js` — cada jogo.
- `three-lite.js` — Three.js (MIT) reduzido, para o xadrez 3D.
- `cards.js`, `sound.js`, `themes.js`, `tips.js`, `mastery.js` — cartas, sons, temas, dicas e maestrias.
- `font-*.woff2` — fontes Outfit e Playfair Display (OFL), incluídas para carregar sem pulos.

O servidor guarda tudo na memória. O ranking e a lista de amigos sobrevivem porque cada celular guarda uma cópia e devolve ao servidor quando entra. O email não é verificado: serve só para os amigos se acharem.

> Conquista e Magnata são versões próprias da Mesa dos Crias, inspiradas em jogos clássicos de tabuleiro, com nomes, mapa, tabuleiro e cartas originais.


### Bots

Na hora de criar a mesa dá para escolher o nível dos bots: **😊 Fácil**, **😐 Médio** ou **😈 Difícil** (vale para todos os jogos). O anfitrião pode trocar depois pelo menu ⋯ → *Nível dos bots*.
