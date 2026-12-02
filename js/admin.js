/* Painel administrativo: produtos e estoque, promoções, configurações */
(function () {
  'use strict';

  var esc = G.esc;
  var brl = G.brl;
  var root = document.getElementById('root');
  var user = null;
  var filtros = { q: '', cat: '', est: '' };
  var form = null; // estado do formulário de produto em edição
  var promoForm = null; // estado da promoção em edição

  var ICON = {
    box: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
    tag: '<svg class="i" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/></svg>',
    gear: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>'
  };

  var SITUACAO = { ok: 'Em estoque', baixo: 'Estoque baixo', esgotado: 'Esgotado', oculto: 'Oculto' };

  /* ---------- utilidades ---------- */
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function find(id) { return G.state.produtos.filter(function (p) { return p.id === id; })[0]; }

  function toast(t) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = t;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2200);
  }

  function falha(e) {
    console.error(e);
    if (e && e.code === 'permission-denied') {
      alert('Sem permissão: este e-mail não está na lista de administradores (veja o LEIAME, passo 6).');
    } else {
      alert('Não foi possível salvar: ' + (e && e.message ? e.message : e));
    }
  }

  function parseMoeda(v) {
    var n = Number(String(v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
    return isFinite(n) && String(v).trim() !== '' ? n : null;
  }

  function fmtNum(n) { return n == null ? '' : String(n).replace('.', ','); }

  function fmtData(d) { return d ? d.split('-').reverse().join('/') : ''; }

  function lerArquivo(file) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = no;
      r.readAsDataURL(file);
    });
  }

  /* Reduz a foto para no máx. 900 px e ~180 KB (webp; JPEG se o navegador não suportar webp) */
  function shrink(file) {
    return lerArquivo(file).then(function (src) {
      return new Promise(function (ok, no) {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 900 / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k));
          c.height = Math.max(1, Math.round(img.height * k));
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          var q = 0.82;
          var tipo = 'image/webp';
          var out = c.toDataURL(tipo, q);
          if (out.indexOf('data:image/webp') !== 0) { tipo = 'image/jpeg'; out = c.toDataURL(tipo, q); }
          while (out.length > 180000 && q > 0.4) {
            q -= 0.1;
            out = c.toDataURL(tipo, q);
          }
          ok(out);
        };
        img.onerror = no;
        img.src = src;
      });
    });
  }

  /* ---------- login ---------- */
  function renderLogin() {
    if (!G.ready()) {
      root.innerHTML = '<div class="login"><div class="login-card"><h1>Painel não configurado</h1>' +
        '<p>Preencha <code>js/firebase-config.js</code> seguindo o LEIAME.md (passos 2 a 5).</p></div></div>';
      return;
    }
    root.innerHTML =
      '<div class="login"><form class="login-card" id="lf">' +
        '<img src="img/logo.png" alt="Garagem 693">' +
        '<h1>Área do administrador</h1>' +
        (G.demo ? '<div class="hint"><b>Modo demonstração (localhost)</b><br>E-mail: ' + G.auth.demoCreds.email + '<br>Senha: ' + G.auth.demoCreds.senha + '</div>' : '') +
        '<label class="field">E-mail<input type="email" id="em" required autocomplete="username"></label>' +
        '<label class="field">Senha<input type="password" id="pw" required autocomplete="current-password"></label>' +
        '<div class="err" id="err"></div>' +
        '<button class="btn dark block">Entrar</button>' +
        '<button type="button" class="lnk" id="rs">Esqueci minha senha</button>' +
        '<a href="index.html" style="text-align:center;font-size:.85rem;color:var(--muted)">← Voltar à loja</a>' +
      '</form></div>';

    $('#lf').onsubmit = function (e) {
      e.preventDefault();
      $('#err').textContent = '';
      G.auth.login($('#em').value.trim(), $('#pw').value).then(function (u) {
        user = u;
        return G.reload();
      }).then(route).catch(function () {
        $('#err').textContent = 'E-mail ou senha incorretos.';
      });
    };
    $('#rs').onclick = function () {
      var em = $('#em').value.trim();
      if (!em) { $('#err').textContent = 'Digite seu e-mail acima e clique novamente.'; return; }
      G.auth.reset(em).then(function () {
        $('#err').style.color = 'var(--green)';
        $('#err').textContent = 'Se o e-mail existir, enviamos o link de redefinição.';
      }).catch(function () { $('#err').textContent = 'Não foi possível enviar o e-mail.'; });
    };
  }

  /* ---------- estrutura ---------- */
  function shell(ativo, crumb, html) {
    root.innerHTML =
      '<div class="shell"><aside class="side">' +
        '<div class="brand"><img src="img/logo.png" alt=""><div><b>GARAGEM</b><small>693 / ADMIN</small></div></div>' +
        '<div><h6>GERENCIAMENTO</h6><nav>' +
          '<a href="#produtos" class="' + (ativo === 'produtos' ? 'on' : '') + '">' + ICON.box + 'Produtos e estoque</a>' +
          '<a href="#promos" class="' + (ativo === 'promos' ? 'on' : '') + '">' + ICON.tag + 'Promoções</a>' +
          '<a href="#categorias" class="' + (ativo === 'categorias' ? 'on' : '') + '">' + ICON.tag + 'Categorias</a>' +
          '<a href="#kits" class="' + (ativo === 'kits' ? 'on' : '') + '">' + ICON.box + 'Kits e combos</a>' +
          '<a href="#config" class="' + (ativo === 'config' ? 'on' : '') + '">' + ICON.gear + 'Configurações</a>' +
        '</nav></div>' +
        '<div class="tip">Sua vitrine, sempre à mão.<a href="index.html" target="_blank">Visualizar loja ↗</a></div>' +
      '</aside><div class="main">' +
        '<div class="bar"><span>Administração / ' + esc(crumb) + '</span>' +
          '<div class="r"><a href="index.html" target="_blank"><b>Ver loja ↗</b></a>' +
          '<button class="who" id="who" title="Clique para sair">' + esc(user && user.email || 'Administrador') + ' · Sair</button></div></div>' +
        '<div class="content">' + html + '</div></div></div>';
    $('#who').onclick = function () { G.auth.logout().then(function () { user = null; renderLogin(); }); };
  }

  /* ---------- produtos e estoque ---------- */
  function renderProdutos() {
    var todos = G.state.produtos;
    var alertas = todos.filter(function (p) { var s = G.situacao(p); return s === 'baixo' || s === 'esgotado'; }).length;
    var ativas = G.state.promos.filter(function (c) { return G.statusPromo(c) === 'Ativa'; }).length;
    var cats = [];
    todos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) === -1) cats.push(p.categoria); });
    cats.sort();

    shell('produtos', 'Produtos e estoque',
      '<div class="head"><div><h1>Produtos e estoque</h1><p>Organize seu catálogo, ajuste valores e acompanhe as quantidades.</p></div>' +
        '<a class="btn" href="#novo">+ Adicionar produto</a></div>' +
      (!G.state.seeded && !G.demo ? '<div class="msg" style="margin-bottom:22px"><b>Catálogo ainda não importado.</b> Os produtos abaixo vêm do arquivo inicial. Para poder editá-los, ' +
        '<button class="btn" id="imp" style="margin-left:8px;padding:8px 14px">Importar catálogo inicial</button></div>' : '') +
      '<div class="stats">' +
        '<div class="stat"><span>Produtos no catálogo</span><b>' + todos.length + '</b><small>Itens cadastrados</small></div>' +
        '<div class="stat"><span>Alertas de estoque</span><b>' + alertas + '</b><small>Estoque baixo ou esgotado</small></div>' +
        '<div class="stat"><span>Promoções ativas</span><b>' + ativas + '</b><small>' + (ativas ? 'Em andamento agora' : 'Crie uma campanha para começar') + '</small></div>' +
      '</div>' +
      '<div class="filters"><input id="fq" placeholder="Buscar por nome do produto..." value="' + esc(filtros.q) + '">' +
        '<select id="fc"><option value="">Todas as categorias</option>' + cats.map(function (c) { return '<option' + (filtros.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
        '<select id="fe"><option value="">Todo o estoque</option>' +
          ['ok', 'baixo', 'esgotado', 'oculto'].map(function (s) { return '<option value="' + s + '"' + (filtros.est === s ? ' selected' : '') + '>' + SITUACAO[s] + '</option>'; }).join('') + '</select></div>' +
      '<div class="tablewrap"><table class="t"><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Situação</th><th>Ações</th></tr></thead><tbody id="rows"></tbody></table></div>');

    if ($('#imp')) {
      $('#imp').onclick = function () {
        G.importSeed().then(function () { return G.reload(); }).then(function () { toast('Catálogo importado'); renderProdutos(); }).catch(falha);
      };
    }
    $('#fq').oninput = function (e) { filtros.q = e.target.value; linhas(); };
    $('#fc').onchange = function (e) { filtros.cat = e.target.value; linhas(); };
    $('#fe').onchange = function (e) { filtros.est = e.target.value; linhas(); };
    linhas();
  }

  function linhas() {
    var q = filtros.q.toLowerCase();
    var lista = G.state.produtos.filter(function (p) {
      return (!q || (p.nome + ' ' + (p.sub || '')).toLowerCase().indexOf(q) !== -1) &&
        (!filtros.cat || p.categoria === filtros.cat) &&
        (!filtros.est || G.situacao(p) === filtros.est);
    }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });

    $('#rows').innerHTML = lista.map(function (p) {
      var s = G.situacao(p);
      return '<tr><td><div class="pn"><img src="' + esc((p.fotos && p.fotos[0]) || 'img/logo.png') + '" alt=""><div><b>' + esc(p.nome) + '</b><small>' + esc(p.volume || p.sub || '') + '</small></div></div></td>' +
        '<td>' + esc(p.categoria) + '</td><td>' + brl(p.preco) + '</td>' +
        '<td><div class="stock"><button data-d="-1" data-id="' + esc(p.id) + '" aria-label="Diminuir">−</button><span>' + (p.estoque == null ? '—' : p.estoque) + '</span><button data-d="1" data-id="' + esc(p.id) + '" aria-label="Aumentar">+</button></div></td>' +
        '<td><span class="pill ' + s + '">' + SITUACAO[s] + '</span></td>' +
        '<td><a class="edit" href="#produto/' + encodeURIComponent(p.id) + '">Editar</a></td></tr>';
    }).join('') || '<tr><td colspan="6">Nenhum produto encontrado.</td></tr>';

    $$('[data-d]').forEach(function (b) {
      b.onclick = function () {
        if (!G.state.seeded && !G.demo) { alert('Importe o catálogo inicial antes de editar.'); return; }
        var p = find(b.dataset.id);
        var atual = p.estoque == null ? 0 : p.estoque;
        var novo = Math.max(0, atual + Number(b.dataset.d));
        if (p.estoque == null && Number(b.dataset.d) < 0) return;
        p.estoque = novo;
        G.saveProduto(p).then(linhas).catch(falha);
        linhas();
      };
    });
  }

  /* ---------- formulário de produto ---------- */
  function renderForm(id) {
    var p = id ? find(id) : null;
    if (id && !p) { location.hash = '#produtos'; return; }
    if (!G.state.seeded && !G.demo) {
      alert('Antes de editar, volte e clique em "Importar catálogo inicial".');
      location.hash = '#produtos';
      return;
    }
    var x = p || { nome: '', sub: '', categoria: '', marca: '', volume: '', preco: null, descricao: '', specs: [], fotos: [], video: '', destaque: false, visivel: false, estoque: null, estoqueMin: 5 };
    form = JSON.parse(JSON.stringify(x));
    var cats = [];
    G.state.produtos.forEach(function (q) { if (q.categoria && cats.indexOf(q.categoria) === -1) cats.push(q.categoria); });
    (G.state.categorias || []).forEach(function (q) { if (q.ativa !== false && q.nome && cats.indexOf(q.nome) === -1) cats.push(q.nome); });

    shell('produtos', p ? 'Editar produto' : 'Adicionar produto',
      '<a class="back" href="#produtos">← Produtos e estoque</a>' +
      '<div class="head"><div><h1>' + (p ? 'Editar produto' : 'Adicionar produto') + '</h1>' +
        '<p>' + (p ? 'Informações claras para uma escolha sem dúvidas.' : 'Cadastre um novo item para ampliar a sua vitrine.') + '</p></div></div>' +
      '<form id="pf"><div class="cols"><div>' +
        '<div class="card"><h2>Informações do produto</h2><p class="sub">Campos com * são obrigatórios.</p><div class="stack">' +
          '<label class="field">Nome do produto *<input id="f-nome" required maxlength="120" placeholder="Nome do produto" value="' + esc(x.nome) + '"></label>' +
          '<div class="two">' +
            '<label class="field">Categoria *<input id="f-cat" list="cats" required placeholder="Selecione ou digite" value="' + esc(x.categoria) + '"></label>' +
            '<label class="field">Marca<input id="f-marca" placeholder="Ex.: Nobrecar" value="' + esc(x.marca) + '"></label>' +
          '</div>' +
          '<datalist id="cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
          '<div class="two">' +
            '<label class="field">Volume / peso<input id="f-vol" placeholder="Ex.: 500 ml" value="' + esc(x.volume) + '"></label>' +
            '<label class="field">Preço de venda *<input id="f-preco" required inputmode="decimal" placeholder="R$ 0,00" value="' + esc(fmtNum(x.preco)) + '"></label>' +
          '</div>' +
          '<label class="field">Resumo (aparece no card)<input id="f-sub" maxlength="60" placeholder="Ex.: Limpador universal" value="' + esc(x.sub) + '"></label>' +
          '<label class="field">Descrição<textarea id="f-desc" placeholder="Descreva o produto, seus benefícios, modo de uso e cuidados na aplicação.">' + esc(x.descricao) + '</textarea>' +
            '<small>Linha em branco separa parágrafos. Linhas começando com "- " viram lista.</small></label>' +
          '<label class="field">Especificações (uma por linha)<textarea id="f-specs" style="min-height:90px" placeholder="Rendimento: 20 aplicações">' + esc((x.specs || []).join('\n')) + '</textarea></label>' +
          '<label class="field">Vídeo (link do YouTube ou arquivo .mp4)<input id="f-video" type="url" placeholder="https://www.youtube.com/watch?v=..." value="' + esc(x.video) + '"></label>' +
          '<div class="switch"><div><b>Destaque na vitrine</b><small>Aparece primeiro na ordenação "Em destaque"</small></div><input type="checkbox" id="f-dest"' + (x.destaque ? ' checked' : '') + '></div>' +
          '<div class="switch"><div><b>Visibilidade no catálogo</b><small>' + (p ? 'Produto visível para os clientes' : 'Ative quando estiver pronto para publicar') + '</small></div><input type="checkbox" id="f-vis"' + (x.visivel !== false ? ' checked' : '') + '></div>' +
        '</div></div>' +
        '<div class="card"><h2>Controle de estoque</h2><p class="sub">Deixe a quantidade em branco para não controlar o estoque.</p><div class="two">' +
          '<label class="field">Quantidade disponível<input id="f-est" type="number" min="0" value="' + (x.estoque == null ? '' : x.estoque) + '"></label>' +
          '<label class="field">Alerta de estoque mínimo<input id="f-min" type="number" min="0" value="' + (x.estoqueMin == null ? 5 : x.estoqueMin) + '"></label>' +
        '</div></div>' +
      '</div><div>' +
        '<div class="card photo"><h2 style="text-align:left">Foto do produto</h2><div class="big" id="big"></div><div class="thumbs" id="th"></div>' +
          '<input type="file" id="f-file" accept="image/*" multiple hidden>' +
          '<button type="button" class="btn light block" id="pick">Selecionar foto</button>' +
          '<p class="hint-s">JPG ou PNG • fundo claro recomendado • até 5 fotos (clique numa miniatura para torná-la principal)</p></div>' +
        '<div class="preview" id="pv"></div>' +
      '</div></div>' +
      '<div class="formbar"><button class="btn">Salvar produto</button><a class="btn light" href="#produtos">Cancelar</a>' +
        (p ? '<button type="button" class="btn danger" id="del">Excluir produto</button>' : '') + '</div></form>');

    function pintaFotos() {
      var f = form.fotos;
      $('#big').innerHTML = f.length ? '<img src="' + esc(f[0]) + '" alt="">' : 'Clique aqui ou arraste uma foto do produto';
      $('#th').innerHTML = f.map(function (u, i) {
        return '<div><img class="' + (i === 0 ? 'on' : '') + '" data-i="' + i + '" src="' + esc(u) + '" alt=""><button type="button" data-x="' + i + '" aria-label="Remover foto">✕</button></div>';
      }).join('');
      $$('#th img').forEach(function (im) {
        im.onclick = function () { var i = +im.dataset.i; form.fotos.unshift(form.fotos.splice(i, 1)[0]); pintaFotos(); };
      });
      $$('#th [data-x]').forEach(function (b) {
        b.onclick = function () { form.fotos.splice(+b.dataset.x, 1); pintaFotos(); };
      });
      pintaPreview();
    }

    function pintaPreview() {
      var nome = $('#f-nome').value.trim();
      var preco = parseMoeda($('#f-preco').value);
      if (!nome && !form.fotos.length) {
        $('#pv').innerHTML = '<div class="empty"><span>Seu próximo produto<br>começa aqui.</span><span>Adicione nome, foto e preço para visualizar o cartão do catálogo.</span></div>';
        return;
      }
      $('#pv').innerHTML = '<span class="eyebrow">Prévia do catálogo</span>' +
        '<div style="margin-top:14px;color:var(--gold-dark);font-size:.8rem">' + esc($('#f-cat').value) + '</div>' +
        '<h3>' + esc(nome || 'Nome do produto') + '</h3><p>' + esc([$('#f-sub').value, $('#f-vol').value].filter(Boolean).join(' • ')) + '</p>' +
        '<div class="price">' + brl(preco) + '</div><div class="btn block" style="pointer-events:none">Adicionar ao carrinho</div>';
    }

    function adicionar(lista) {
      var files = Array.prototype.slice.call(lista);
      if (form.fotos.length + files.length > 5) alert('Máximo de 5 fotos por produto; as primeiras serão usadas.');
      $('#pick').textContent = 'Processando foto...';
      files.reduce(function (cadeia, f) {
        return cadeia.then(function () {
          if (form.fotos.length >= 5) return;
          return shrink(f).then(function (u) { form.fotos.push(u); }).catch(function () {
            alert('Não consegui abrir "' + f.name + '". Use uma foto JPG, PNG ou WebP (fotos HEIC do iPhone: tire como "Mais compatível" ou converta).');
          });
        });
      }, Promise.resolve()).then(function () { $('#pick').textContent = 'Selecionar foto'; $('#f-file').value = ''; pintaFotos(); });
    }
    $('#pick').onclick = function () { $('#f-file').click(); };
    $('#big').onclick = function () { $('#f-file').click(); };
    $('#big').style.cursor = 'pointer';
    $('#f-file').onchange = function (e) { adicionar(e.target.files); };
    $('#big').ondragover = function (e) { e.preventDefault(); };
    $('#big').ondrop = function (e) { e.preventDefault(); adicionar(e.dataTransfer.files); };
    ['#f-nome', '#f-cat', '#f-preco', '#f-sub', '#f-vol'].forEach(function (s) { $(s).oninput = pintaPreview; });
    pintaFotos();

    if (p) {
      $('#del').onclick = function () {
        if (!confirm('Excluir "' + p.nome + '" definitivamente?')) return;
        G.delProduto(p.id).then(function () { return G.reload(); }).then(function () { toast('Produto excluído'); location.hash = '#produtos'; }).catch(falha);
      };
    }

    $('#pf').onsubmit = function (e) {
      e.preventDefault();
      var estRaw = $('#f-est').value;
      var data = {
        nome: $('#f-nome').value.trim(),
        sub: $('#f-sub').value.trim(),
        categoria: $('#f-cat').value.trim(),
        marca: $('#f-marca').value.trim(),
        volume: $('#f-vol').value.trim(),
        preco: parseMoeda($('#f-preco').value),
        descricao: $('#f-desc').value.trim(),
        specs: $('#f-specs').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
        video: $('#f-video').value.trim(),
        fotos: form.fotos,
        destaque: $('#f-dest').checked,
        visivel: $('#f-vis').checked,
        estoque: estRaw === '' ? null : Math.max(0, parseInt(estRaw, 10) || 0),
        estoqueMin: Math.max(0, parseInt($('#f-min').value, 10) || 0)
      };
      if (data.preco == null) { alert('Informe o preço de venda.'); return; }
      if (JSON.stringify(data).length > 900000) { alert('As fotos ficaram muito pesadas. Remova alguma.'); return; }
      if (p) data.id = p.id;
      G.saveProduto(data).then(function () { return G.reload(); }).then(function () {
        toast('Produto salvo');
        location.hash = '#produtos';
      }).catch(falha);
    };
  }

  /* ---------- promoções ---------- */
  function alvoProdutos(pf) {
    return G.state.produtos.filter(function (p) { return G.promoAplica(pf, p); });
  }

  function textoAlvo(c) {
    if (c.alvo === 'todos') return 'Loja inteira';
    if (c.alvo === 'categorias') return 'Categorias: ' + (c.categorias || []).join(', ');
    return (c.produtos || []).length + ' produto(s)';
  }

  function renderPromos(editId) {
    var c = editId ? G.state.promos.filter(function (x) { return x.id === editId; })[0] : null;
    var d = G.today();
    promoForm = c ? JSON.parse(JSON.stringify(c)) : { nome: '', alvo: 'produtos', produtos: [], categorias: [], tipo: 'percentual', valor: 10, inicio: d, fim: d, ativa: true };
    promoForm.alvo = promoForm.alvo || 'produtos';
    promoForm.categorias = promoForm.categorias || [];
    promoForm.produtos = promoForm.produtos || [];
    var ativas = G.state.promos.filter(function (x) { return G.statusPromo(x) === 'Ativa'; }).length;
    var cats = [];
    G.state.produtos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) === -1) cats.push(p.categoria); });
    (G.state.categorias || []).forEach(function (p) { if (p.ativa !== false && p.nome && cats.indexOf(p.nome) === -1) cats.push(p.nome); });
    cats.sort();

    shell('promos', 'Promoções',
      '<div class="head"><div><h1>Promoções</h1><p>Crie ofertas com período definido, para produtos, categorias inteiras ou a loja toda.</p></div></div>' +
      '<div class="status"><b>' + (ativas ? ativas + ' promoç' + (ativas > 1 ? 'ões ativas' : 'ão ativa') : 'Nenhuma promoção ativa') + '</b>' +
        '<span>Ao encerrar o período, o preço original volta automaticamente. Se um produto estiver em mais de uma campanha, vale a de menor preço.</span></div>' +
      '<div class="cols"><form id="cf" class="card"><h2>' + (c ? 'Editar campanha' : 'Nova campanha') + '</h2><div class="stack" style="margin-top:20px">' +
        '<label class="field">Nome da campanha *<input id="c-nome" required placeholder="Semana do cuidado" value="' + esc(promoForm.nome) + '"></label>' +
        '<label class="field">Aplicar em<select id="c-alvo">' +
          '<option value="produtos">Produtos específicos</option>' +
          '<option value="categorias">Categorias inteiras</option>' +
          '<option value="todos">Todos os produtos da loja</option></select></label>' +
        '<div class="field" id="c-prod">Produtos participantes *<select id="c-add"></select><div class="chips" id="c-chips"></div></div>' +
        '<div class="field" id="c-catbox">Categorias participantes *<div class="chips" id="c-cats"></div></div>' +
        '<small id="c-count" style="color:var(--muted)"></small>' +
        '<div class="two">' +
          '<label class="field">Tipo de desconto<select id="c-tipo"><option value="percentual">Percentual (%)</option><option value="valor">Valor fixo (R$)</option></select></label>' +
          '<label class="field">Desconto *<input id="c-valor" required inputmode="decimal" value="' + esc(fmtNum(promoForm.valor)) + '"></label>' +
        '</div><div class="two">' +
          '<label class="field">Início *<input type="date" id="c-ini" required value="' + esc(promoForm.inicio) + '"></label>' +
          '<label class="field">Término *<input type="date" id="c-fim" required value="' + esc(promoForm.fim) + '"></label>' +
        '</div>' +
        '<div class="switch"><div><b>Publicar campanha</b><small>Desmarcada, fica como rascunho e não aparece na loja</small></div><input type="checkbox" id="c-on"' + (promoForm.ativa !== false ? ' checked' : '') + '></div>' +
        '<div class="formbar" style="margin:0"><button class="btn">Salvar campanha</button>' + (c ? '<a class="btn light" href="#promos">Cancelar</a>' : '') + '</div>' +
      '</div></form>' +
      '<div><p class="sub" style="margin-bottom:10px"><b style="font-size:1.35rem;color:var(--ink)">Como ficará na loja</b></p><div class="preview" id="cp"></div></div></div>' +
      '<h2 style="margin:20px 0 16px">Campanhas salvas</h2>' +
      (G.state.promos.map(function (x) {
        var st = G.statusPromo(x);
        return '<div class="promo"><div><b>' + esc(x.nome) + '</b><br><small>' + esc(textoAlvo(x)) + ' • ' +
          (x.tipo === 'valor' ? brl(x.valor) : x.valor + '%') + ' de desconto • ' + fmtData(x.inicio) + ' a ' + fmtData(x.fim) + '</small></div>' +
          '<div class="acts"><span class="pill ' + st.toLowerCase() + '">' + st + '</span>' +
          '<a href="#promos/' + esc(x.id) + '"><button type="button">Editar</button></a>' +
          '<button type="button" data-del="' + esc(x.id) + '">Excluir</button></div></div>';
      }).join('') || '<p class="msg">Nenhuma campanha criada ainda.</p>'));

    $('#c-tipo').value = promoForm.tipo;
    $('#c-alvo').value = promoForm.alvo;
    var disp = G.state.produtos.slice().sort(function (a, b) { return (a.nome + a.volume).localeCompare(b.nome + b.volume); });
    $('#c-add').innerHTML = '<option value="">+ Adicionar produto...</option>' + disp.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.nome + (p.volume ? ' • ' + p.volume : '')) + '</option>';
    }).join('');

    function pinta() {
      promoForm.alvo = $('#c-alvo').value;
      $('#c-prod').style.display = promoForm.alvo === 'produtos' ? '' : 'none';
      $('#c-catbox').style.display = promoForm.alvo === 'categorias' ? '' : 'none';

      $('#c-chips').innerHTML = promoForm.produtos.map(function (id) {
        var p = find(id);
        return p ? '<span>' + esc(p.nome + (p.volume ? ' • ' + p.volume : '')) + '<button type="button" data-rm="' + esc(id) + '">×</button></span>' : '';
      }).join('');
      $$('#c-chips [data-rm]').forEach(function (b) {
        b.onclick = function () { promoForm.produtos = promoForm.produtos.filter(function (i) { return i !== b.dataset.rm; }); pinta(); };
      });

      $('#c-cats').innerHTML = cats.map(function (k) {
        var n = G.state.produtos.filter(function (p) { return p.categoria === k; }).length;
        return '<button type="button" class="tg' + (promoForm.categorias.indexOf(k) !== -1 ? ' on' : '') + '" data-cat="' + esc(k) + '">' + esc(k) + ' (' + n + ')</button>';
      }).join('');
      $$('#c-cats [data-cat]').forEach(function (b) {
        b.onclick = function () {
          var i = promoForm.categorias.indexOf(b.dataset.cat);
          if (i < 0) promoForm.categorias.push(b.dataset.cat); else promoForm.categorias.splice(i, 1);
          pinta();
        };
      });

      var afetados = alvoProdutos(promoForm);
      $('#c-count').textContent = 'Esta campanha vai valer para ' + afetados.length + ' produto' + (afetados.length === 1 ? '' : 's') + '.';

      var p = afetados[0];
      var v = parseMoeda($('#c-valor').value) || 0;
      if (!p) { $('#cp').innerHTML = '<div class="empty"><span>Escolha o que entra na campanha para ver a prévia.</span></div>'; return; }
      var tipo = $('#c-tipo').value;
      var novo = Math.max(0, tipo === 'valor' ? p.preco - v : Math.round(p.preco * (1 - v / 100) * 100) / 100);
      $('#cp').innerHTML = '<span class="flag">' + (tipo === 'valor' ? brl(v) : v + '%') + ' OFF</span>' +
        '<h3>' + esc(p.nome + (p.volume ? ' • ' + p.volume : '')) + '</h3>' +
        '<div class="price"><s>' + brl(p.preco) + '</s>' + brl(novo) + '</div>' +
        '<div class="save">Economia de ' + brl(p.preco - novo) + ' por unidade</div>' +
        '<small style="color:var(--muted)">Prévia ilustrativa (exemplo com um dos produtos da campanha)</small>';
    }

    $('#c-add').onchange = function (e) {
      if (e.target.value && promoForm.produtos.indexOf(e.target.value) === -1) promoForm.produtos.push(e.target.value);
      e.target.value = '';
      pinta();
    };
    ['#c-valor', '#c-tipo', '#c-alvo'].forEach(function (s) { $(s).oninput = pinta; $(s).onchange = pinta; });
    pinta();

    $$('[data-del]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('Excluir esta campanha?')) return;
        G.delPromo(b.dataset.del).then(function () { return G.reload(); }).then(function () { renderPromos(); }).catch(falha);
      };
    });

    $('#cf').onsubmit = function (e) {
      e.preventDefault();
      if (promoForm.alvo === 'produtos' && !promoForm.produtos.length) { alert('Escolha ao menos um produto.'); return; }
      if (promoForm.alvo === 'categorias' && !promoForm.categorias.length) { alert('Escolha ao menos uma categoria.'); return; }
      if ($('#c-fim').value < $('#c-ini').value) { alert('A data de término deve ser depois do início.'); return; }
      var data = {
        nome: $('#c-nome').value.trim(),
        alvo: promoForm.alvo,
        produtos: promoForm.alvo === 'produtos' ? promoForm.produtos : [],
        categorias: promoForm.alvo === 'categorias' ? promoForm.categorias : [],
        tipo: $('#c-tipo').value,
        valor: parseMoeda($('#c-valor').value) || 0,
        inicio: $('#c-ini').value,
        fim: $('#c-fim').value,
        ativa: $('#c-on').checked
      };
      if (c) data.id = c.id;
      G.savePromo(data).then(function () { return G.reload(); }).then(function () { toast('Campanha salva'); location.hash = '#promos'; renderPromos(); }).catch(falha);
    };
  }


  /* ---------- categorias personalizadas (somente filtros, sem imagens) ---------- */
  function renderCategorias() {
    var cats = G.state.categorias || [];
    shell('categorias', 'Categorias',
      '<div class="head"><div><h1>Categorias adicionais</h1><p>As categorias cadastradas aqui aparecem como botões de filtro depois das oito categorias atuais. Não usam imagens.</p></div></div>' +
      '<form id="catf" class="card" style="max-width:680px"><h2>Adicionar categoria</h2><div class="stack" style="margin-top:16px"><label class="field">Nome da categoria *<input id="cat-name" required maxlength="40" placeholder="Ex.: Estética interna"></label><button class="btn">Cadastrar categoria</button></div></form>' +
      '<h2 style="margin:24px 0 14px">Categorias cadastradas</h2>' +
      (cats.map(function(c){return '<div class="promo"><div><b>'+esc(c.nome)+'</b><br><small>Filtro adicional sem imagem</small></div><div class="acts"><button type="button" data-cat-edit="'+esc(c.id)+'">Renomear</button><button type="button" data-cat-del="'+esc(c.id)+'">Excluir</button></div></div>';}).join('') || '<p class="msg">Nenhuma categoria adicional cadastrada.</p>'));
    $('#catf').onsubmit = function(e){e.preventDefault();var nome=$('#cat-name').value.trim();if(!nome)return;if(G.state.produtos.some(function(p){return (p.categoria||'').toLowerCase()===nome.toLowerCase();})||cats.some(function(c){return c.nome.toLowerCase()===nome.toLowerCase();})){alert('Essa categoria já existe no catálogo.');return;}G.saveCategoria({nome:nome,ativa:true}).then(function(){return G.reload();}).then(renderCategorias).catch(falha);};
    $$('[data-cat-del]').forEach(function(b){b.onclick=function(){var c=cats.filter(function(x){return x.id===b.dataset.catDel;})[0];if(!c)return;if(G.state.produtos.some(function(p){return p.categoria===c.nome;})){alert('Existem produtos nesta categoria. Altere a categoria dos produtos antes de excluir.');return;}if(confirm('Excluir a categoria '+c.nome+'?'))G.delCategoria(c.id).then(function(){return G.reload();}).then(renderCategorias).catch(falha);};});
    $$('[data-cat-edit]').forEach(function(b){b.onclick=function(){var c=cats.filter(function(x){return x.id===b.dataset.catEdit;})[0];var nome=prompt('Novo nome da categoria:',c.nome);if(!nome||!nome.trim())return;nome=nome.trim();G.saveCategoria({id:c.id,nome:nome,ativa:true}).then(function(){return G.reload();}).then(renderCategorias).catch(falha);};});
  }

  /* ---------- kits ---------- */
  function renderKits() {
    var kits=G.state.kits||[];
    var options=G.state.produtos.slice().sort(function(a,b){return a.nome.localeCompare(b.nome);});
    shell('kits','Kits e combos',
      '<div class="head"><div><h1>Montagem de kits</h1><p>Selecione produtos existentes e defina um desconto percentual. O kit usa o estoque dos componentes.</p></div></div>'+
      '<form id="kitf" class="card" style="max-width:760px"><h2>Novo kit</h2><div class="stack" style="margin-top:16px">'+
      '<label class="field">Nome do kit *<input id="kit-name" required maxlength="90" placeholder="Ex.: Kit Lavagem Completa"></label>'+
      '<label class="field">Produtos do kit *<select id="kit-product"><option value="">Selecione um produto...</option>'+options.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.nome+(p.volume?' • '+p.volume:''))+'</option>';}).join('')+'</select></label>'+
      '<div id="kit-items" class="chips"></div><label class="field">Desconto (%) *<input id="kit-discount" type="number" min="0" max="90" step="0.5" value="10" required></label>'+
      '<div class="switch"><div><b>Disponibilizar na loja</b><small>Desative para manter o kit como rascunho</small></div><input id="kit-active" type="checkbox" checked></div><button class="btn">Salvar kit</button></div></form>'+
      '<h2 style="margin:24px 0 14px">Kits cadastrados</h2>'+
      (kits.map(function(k){
        var subtotal=(k.itens||[]).reduce(function(t,i){var p=find(i.produtoId);return t+(p?Number(G.preco(p).atual||0)*Number(i.qtd||1):0);},0);
        var status=k.ativo===true;
        return '<div class="promo"><div><b>'+esc(k.nome)+'</b><br><small>'+(k.itens||[]).length+' produto(s) • '+Number(k.desconto||0)+'% OFF • '+brl(subtotal*(1-Number(k.desconto||0)/100))+'</small></div><div class="acts"><span class="pill '+(status?'ativa':'rascunho')+'">'+(status?'Publicado':'Rascunho')+'</span>'+(status?'':'<button type="button" data-kit-publish="'+esc(k.id)+'">Publicar</button>')+'<button type="button" data-kit-del="'+esc(k.id)+'">Excluir</button></div></div>';
      }).join('')||'<p class="msg">Nenhum kit cadastrado.</p>'));;
    var selected=[];
    function paint(){ $('#kit-items').innerHTML=selected.map(function(i){var p=find(i.produtoId);return p?'<span>'+esc(p.nome)+' × '+i.qtd+' <button type="button" data-kit-rm="'+esc(i.produtoId)+'">×</button></span>':'';}).join('');$$('[data-kit-rm]').forEach(function(b){b.onclick=function(){selected=selected.filter(function(i){return i.produtoId!==b.dataset.kitRm;});paint();};}); }
    $('#kit-product').onchange=function(e){var id=e.target.value;if(!id)return;var found=selected.filter(function(i){return i.produtoId===id;})[0];if(found)found.qtd++;else selected.push({produtoId:id,qtd:1});e.target.value='';paint();};
    $('#kitf').onsubmit=function(e){e.preventDefault();var nome=$('#kit-name').value.trim(),desconto=Number($('#kit-discount').value);if(!selected.length){alert('Adicione ao menos um produto.');return;}if(!(desconto>=0&&desconto<=90)){alert('Informe desconto entre 0 e 90%.');return;}var indisponivel=selected.some(function(i){var p=find(i.produtoId);return !p||p.visivel===false;});if(indisponivel){alert('Todos os produtos do kit precisam estar visíveis.');return;}G.saveKit({nome:nome,itens:selected,desconto:desconto,ativo:$('#kit-active').checked}).then(function(){return G.reload();}).then(function(){toast('Kit salvo');renderKits();}).catch(falha);};
    $$('[data-kit-publish]').forEach(function(b){
      b.onclick=function(){
        var k=kits.filter(function(x){return x.id===b.dataset.kitPublish;})[0];
        if(!k)return;
        if(!(k.itens||[]).length){alert('Este kit não possui produtos.');return;}
        var indisponivel=(k.itens||[]).some(function(i){var p=find(i.produtoId);return !p||p.visivel===false;});
        if(indisponivel){alert('Não é possível publicar: há produtos ocultos ou inexistentes no kit.');return;}
        if(!confirm('Publicar o kit "'+k.nome+'" na loja?'))return;
        G.saveKit({id:k.id,nome:k.nome,itens:k.itens,desconto:Number(k.desconto||0),ativo:true})
          .then(function(){return G.reload();})
          .then(function(){toast('Kit publicado na loja');renderKits();})
          .catch(falha);
      };
    });
    $$('[data-kit-del]').forEach(function(b){b.onclick=function(){if(confirm('Excluir este kit?'))G.delKit(b.dataset.kitDel).then(function(){return G.reload();}).then(renderKits).catch(falha);};});
  }

  /* ---------- configurações ---------- */
  function renderConfig() {
    var c = G.state.cfg;
    shell('config', 'Configurações',
      '<div class="head"><div><h1>Configurações</h1><p>Informações e avisos exibidos na loja.</p></div></div>' +
      '<form id="cfgf" class="card" style="max-width:640px"><h2>Informações da loja</h2><p class="sub">Tudo é opcional: o que ficar em branco não aparece no site.</p><div class="stack">' +
        '<label class="field">Aviso no topo do site<input id="g-aviso" maxlength="140" placeholder="Ex.: Fechados no feriado de 15/11. Pedidos voltam a ser atendidos na segunda." value="' + esc(c.aviso) + '"></label>' +
        '<label class="field">Endereço para retirada<input id="g-end" maxlength="160" placeholder="Rua, número, bairro, cidade" value="' + esc(c.endereco) + '"></label>' +
        '<label class="field">Horário de atendimento<input id="g-hor" maxlength="120" placeholder="Seg a sex, 9h às 18h · Sáb, 9h às 13h" value="' + esc(c.horario) + '"></label>' +
        '<label class="field">Instagram (link)<input id="g-ig" type="url" placeholder="https://instagram.com/garagem693" value="' + esc(c.instagram) + '"></label>' +
        '<label class="field">Texto da faixa superior (lado direito)<input id="g-faixa" maxlength="100" placeholder="Compre sem cadastro. Finalize pelo WhatsApp." value="' + esc(c.faixa) + '"></label>' +
        '<div class="switch"><div><b>Ocultar produtos esgotados</b><small>Esgotados (estoque 0) deixam de aparecer na loja</small></div><input type="checkbox" id="g-hide"' + (c.ocultaEsgotados ? ' checked' : '') + '></div>' +
        '<button class="btn">Salvar configurações</button></div></form>' +
      '<div class="card" style="max-width:640px"><h2>Conta e segurança</h2><p class="sub">Conectado como ' + esc(user && user.email) + '</p>' +
        '<div class="formbar" style="margin:0"><button type="button" class="btn light" id="g-pw">Enviar e-mail para trocar a senha</button></div>' +
        '<p class="hint-s">Para adicionar ou remover administradores, siga o LEIAME.md (seção 5).</p></div>' +
      '<div class="card" style="max-width:640px"><h2>Backup do catálogo</h2><p class="sub">Baixe uma cópia de todos os produtos e promoções. Guarde de vez em quando.</p>' +
        '<div class="formbar" style="margin:0"><button type="button" class="btn light" id="g-bk">Baixar backup (.json)</button></div></div>');

    $('#cfgf').onsubmit = function (e) {
      e.preventDefault();
      var data = {
        aviso: $('#g-aviso').value.trim(),
        endereco: $('#g-end').value.trim(),
        horario: $('#g-hor').value.trim(),
        instagram: $('#g-ig').value.trim(),
        faixa: $('#g-faixa').value.trim(),
        ocultaEsgotados: $('#g-hide').checked
      };
      G.saveCfg(data).then(function () { Object.assign(G.state.cfg, data); toast('Configurações salvas'); }).catch(falha);
    };
    $('#g-pw').onclick = function () {
      G.auth.reset(user.email).then(function () { toast('E-mail enviado para ' + user.email); }).catch(falha);
    };
    $('#g-bk').onclick = function () {
      var blob = new Blob([JSON.stringify({ produtos: G.state.produtos, promos: G.state.promos, categorias: G.state.categorias, kits: G.state.kits, config: G.state.cfg }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'backup-garagem693-' + G.today() + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
  }

  /* ---------- rotas ---------- */
  function route() {
    if (!user) { renderLogin(); return; }
    var h = (location.hash.slice(1) || 'produtos').split('/');
    window.scrollTo(0, 0);
    if (h[0] === 'novo') renderForm(null);
    else if (h[0] === 'produto') renderForm(decodeURIComponent(h[1] || ''));
    else if (h[0] === 'promos') renderPromos(h[1] || null);
    else if (h[0] === 'categorias') renderCategorias();
    else if (h[0] === 'kits') renderKits();
    else if (h[0] === 'config') renderConfig();
    else renderProdutos();
  }

  window.addEventListener('hashchange', route);
  root.innerHTML = '<div class="login"><div class="login-card">Carregando…</div></div>';
  G.init().then(function () { return G.auth.current(); }).then(function (u) {
    user = u;
    return u ? G.reload() : null;
  }).then(route).catch(function (e) { console.error(e); renderLogin(); });
})();
