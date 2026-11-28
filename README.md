# 🃏 Mesa dos Crias

Site para jogar **Poker Texas Hold'em, Sueca e UNO** com os amigos, ao vivo, de qualquer lugar (Brasil, Portugal, Bélgica…). Abre no celular e no PC, sem instalar nada.

## O que já tem
- **Três jogos**: Poker Texas Hold'em, Sueca (regras portuguesas, 4 jogadores em equipas, partida a 4 jogos) e UNO (+2/+4 acumulam, comprar até poder jogar, campeão aos 500 pontos).
- **Foto de perfil**: cada um põe a sua foto (câmera ou galeria) e ela aparece na mesa, no chat, nos resultados e no ranking.
- **Mesa 3D** em perspectiva, com luz, holofote em quem joga, embaralhar, cartas voando em arco, flop espalhando, fichas empilhadas e raios de luz no vencedor.
- **Ranking de líderes** por jogo (Poker: lucro; Sueca: partidas; UNO: vitórias), com pódio.
- **Lobby ao vivo** com abas por jogo, convite por link, chat, reações e personalização (mesa, borda, cartas, ambiente, velocidade, sons).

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
- `poker.js`, `handEval.js` — regras do Hold'em e avaliador de mãos.
- `sueca.js`, `uno.js`, `base.js` — regras da Sueca e do UNO.
- `index.html`, `style.css`, `app.js` — telas, perfil, lobby e ranking.
- `stage.js` — mesa 3D, lugares com foto e efeitos.
- `poker-view.js`, `sueca-view.js`, `uno-view.js` — desenho e animações de cada jogo.
- `cards.js`, `sound.js`, `themes.js` — cartas, sons e temas.

O servidor guarda tudo na memória. O ranking sobrevive porque cada celular guarda uma cópia e devolve ao servidor quando entra.

Próximos jogos planejados: **Sueca** e **UNO** (já aparecem no lobby como "em breve").
