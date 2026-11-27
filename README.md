# 🃏 Mesa dos Crias

Site para jogar **Poker Texas Hold'em** com os amigos, ao vivo, de qualquer lugar (Brasil, Portugal, Bélgica…). Abre no celular e no PC, sem instalar nada.

## O que já tem
- **Lobby ao vivo**: todo mundo vê as mesas abertas, quantos estão sentados e se a mão está rolando.
- **Criar mesa**: nome, blinds, fichas iniciais, número de lugares (2 a 8) e tempo por jogada.
- **Poker completo**: blinds, apostas, aumento, all-in, side pots, showdown com o nome da mão ("Full House", "Trinca"…), recompra de fichas.
- **Animações**: cartas sendo distribuídas, flop virando, fichas indo pro pote e pro vencedor, confete quando você ganha.
- **Sons e vibração** (dá pra desligar).
- **Chat, reações com emoji e convite por link** (botão Convidar / "Convidar para esta mesa").
- **Personalização de cada jogador** (🎨): cor da mesa (10), borda (7), verso das cartas (10, incluindo Brasil, Portugal e Bélgica), frente das cartas (5), ambiente (6) e velocidade das animações.
- **Reconexão**: se a internet cair ou você trocar de app, volta pro mesmo lugar.
- Atalhos no PC: **F** desiste, **C** passa/paga, **R** aumenta.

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
- `server.js` — servidor, lobby e mesas ao vivo (Socket.io).
- `poker.js` — regras do Hold'em (o servidor embaralha e valida tudo; ninguém vê as cartas dos outros).
- `handEval.js` — avaliador de mãos.
- `index.html`, `style.css`, `app.js`, `table.js`, `cards.js`, `sound.js`, `themes.js` — o site: telas, mesa, animações, sons e temas.

Próximos jogos planejados: **Sueca** e **UNO** (já aparecem no lobby como "em breve").
