# Garagem 693 Car Care – loja + painel administrativo

Site estático (HTML/CSS/JS, sem servidor para manter), com banco e login no Firebase (plano gratuito).

```
index.html      → loja (catálogo, produto, carrinho → WhatsApp)
admin.html      → painel (produtos e estoque, promoções, configurações)
js/firebase-config.js   → seus dados do Firebase (você preenche)
firestore.rules         → regras de segurança (você cola no Firebase)
data/produtos.json      → catálogo inicial (46 produtos)
```

## 1. Rodar no seu computador (modo demonstração)

O navegador não abre os arquivos com duplo clique (`file://`); é preciso um servidor local simples:

1. Abra a pasta `garagem693` no terminal.
2. Rode: `python -m http.server 8000` (ou use a extensão **Live Server** do VS Code).
3. Abra `http://localhost:8000` (loja) e `http://localhost:8000/admin.html` (painel).
4. No painel, em localhost e **sem** o Firebase configurado, entre com **admin@demo.com** / **demo123**.
   Os dados ficam só no seu navegador (localStorage). Esse modo **não funciona na internet**, só em localhost.

## 2. Criar o Firebase (uma vez, ~10 min)

1. Acesse https://console.firebase.google.com → **Adicionar projeto** (plano Spark, gratuito).
2. **Build → Firestore Database → Criar banco** (modo produção; região `southamerica-east1`).
3. **Build → Authentication → Vamos começar → E-mail/senha → Ativar**.
4. **Authentication → Users → Adicionar usuário**: crie **o seu e-mail e senha** (este é o seu login de administrador).
5. **Configurações do projeto (engrenagem) → Seus apps → ícone Web `</>`**: registre o app e copie `apiKey`, `authDomain`, `projectId` e `appId` para `js/firebase-config.js` (descomente as linhas).
6. **Firestore → Regras**: cole o conteúdo de `firestore.rules`, troque `SEU-EMAIL@exemplo.com` pelo e-mail do passo 4 e clique **Publicar**.

## 3. Primeiro login e importar o catálogo

1. Rode localmente (passo 1) ou publique (passo 4) e abra `/admin.html`.
2. Entre com o e-mail e a senha do passo 2.4.
3. Na tela *Produtos e estoque*, clique em **Importar catálogo inicial** (só na primeira vez). Pronto: já pode editar tudo.

## 4. Publicar na internet (grátis)

Opção mais simples – **Netlify Drop**: acesse https://app.netlify.com/drop e arraste a pasta `garagem693`. Você recebe um endereço na hora.

Opção Firebase Hosting:
```
npm install -g firebase-tools
firebase login
firebase init hosting     # pasta pública: . (ponto); SPA: não; não sobrescrever index.html
firebase deploy
```
Depois de publicar, em **Authentication → Settings → Domínios autorizados**, confirme que o seu domínio está na lista.

## 5. Adicionar o seu sogro como administrador

1. Firebase → **Authentication → Users → Adicionar usuário** com o e-mail e uma senha para ele.
2. Firebase → **Firestore → Regras**: acrescente o e-mail dele na lista de `isAdmin()` (separado por vírgula) e **Publicar**.
3. Ele entra em `seusite/admin.html`. Se quiser, depois remova o seu e-mail da lista.
4. Esqueceu a senha? Na tela de login, "Esqueci minha senha".

## Observações

- O WhatsApp da loja (55 51 99105-9776) é fixo no código (`WHATSAPP` em `js/data.js`) e não aparece nas configurações do painel.
- Promoções podem valer para produtos específicos, categorias inteiras ou a loja toda; se houver mais de uma campanha para o mesmo produto, vale a de menor preço.

- Imagens das categorias: `img/categorias/<nome>.svg` (lavagem, protecao, pneus, plasticos, vidros, polimento, descontaminacao, acessorios; `geral.svg` serve para categorias novas). Para usar fotos suas, salve com o mesmo nome (ex.: `lavagem.jpg`) e troque `CAT_EXT = 'svg'` por `'jpg'` no começo de `js/loja.js`.

## Segurança

- Qualquer visitante só **lê** o catálogo; apenas os e-mails da lista em `firestore.rules` **escrevem** (validado no servidor do Firebase).
- Não há cadastro público de administradores.
- Todo texto é escapado antes de ir para a página e há Content-Security-Policy.
- Use senhas fortes.

## Limites conhecidos

- Fotos novas ficam no próprio banco (reduzidas a 900 px, até 5 por produto) para funcionar no plano gratuito. Vídeo: link do YouTube ou arquivo .mp4 hospedado em outro lugar.
- O pedido é finalizado pelo WhatsApp; não há pagamento online.
- O estoque não é baixado automaticamente nas vendas (ajuste pelo painel).

## 8. Categorias adicionais e kits

- No painel administrativo, use **Categorias** para cadastrar filtros adicionais. Elas aparecem como botões depois das categorias atuais no catálogo; não possuem imagens nem criam cartões na seção ilustrada de categorias.
- Em **Kits e combos**, selecione produtos existentes, ajuste a quantidade clicando novamente no produto, informe um desconto percentual de 0% a 90% e escolha se o kit será publicado.
- O preço do kit é calculado com base nos preços atuais dos componentes e no desconto configurado. A disponibilidade é limitada pelo estoque disponível dos componentes.
- Para habilitar gravação e leitura no Firebase, publique também as regras atualizadas do arquivo `firestore.rules`, que incluem as coleções `categorias` e `kits`.
- O pedido enviado pelo WhatsApp identifica o kit, lista seus componentes e mostra o total com desconto. A confirmação final de estoque e a baixa de estoque continuam sendo feitas no atendimento; esta versão não reserva nem baixa estoque automaticamente.
