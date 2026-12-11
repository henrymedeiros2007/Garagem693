/* Loja: catálogo, página do produto e carrinho */
(function () {
  'use strict';

  var esc = G.esc;
  var brl = G.brl;
  var app = document.getElementById('app');
  var PER_PAGE = 8;
  // Imagens das categorias em img/categorias/<nome>.<extensão>. Para usar fotos próprias, troque para 'jpg'/'webp'/'png'.
  var CAT_EXT = 'svg';

  function slug(t) {
    return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  var ui = { q: '', cat: '', ord: 'dest', page: 1, entrega: 'retirar', nome: '' };
  var cart = {};

  try { cart = JSON.parse(localStorage.getItem('g693cart') || '{}'); } catch (e) { cart = {}; }

  var ICON = {
    shield: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    cart: '<svg class="i" viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.2L20 7H6"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/></svg>',
    chat: '<svg class="i" viewBox="0 0 24 24"><path d="M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 9c0 3 3 6 6 6l1.2-1.4-2-1-1 .6c-.8-.4-1.6-1.2-2-2l.6-1-1-2z"/></svg>',
    arrow: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  /* ---------- utilidades ---------- */
  function visiveis() {
    return G.state.produtos.filter(function (p) {
      return p.visivel !== false && !(G.state.cfg.ocultaEsgotados && G.situacao(p) === 'esgotado');
    });
  }

  function find(id) {
    return G.state.produtos.filter(function (p) { return p.id === id; })[0];
  }

  function findKit(id) { return (G.state.kits || []).filter(function (k) { return k.id === id; })[0]; }
  function produtoFoto(p) {
    return p ? ((Array.isArray(p.fotos) && p.fotos[0]) || p.foto || p.imagem || 'img/logo.png') : 'img/logo.png';
  }

  function kitFotosHtml(k, classe) {
    var itens = (k && k.itens || []).map(function(item) {
      var p = find(item.produtoId);
      if (!p) return '';
      return '<div class="kit-thumb" title="' + esc(p.nome) + '"><img src="' + esc(produtoFoto(p)) + '" alt="' + esc(p.nome) + '" loading="lazy"><span>' + esc(p.nome) + '</span></div>';
    }).filter(Boolean).join('');
    return '<div class="' + (classe || 'kit-photo-grid') + '">' + itens + '</div>';
  }

  function kitImage(k) {
    var first = k && (k.itens || []).length ? find(k.itens[0].produtoId) : null;
    return produtoFoto(first);
  }

  function showKitDetails(id) {
    var k = findKit(id);
    if (!k || !k.ativo) return;
    var original = 0;
    var rows = (k.itens || []).map(function (item) {
      var p = find(item.produtoId);
      if (!p) return '';
      var qtd = Math.max(1, Number(item.qtd) || 1);
      var price = Number(G.preco(p).atual || 0);
      original += price * qtd;
      var photo = (Array.isArray(p.fotos) && p.fotos[0]) || p.foto || p.imagem || 'img/logo.png';
      return '<div class="kit-detail-item"><img src="' + esc(photo) + '" alt="' + esc(p.nome) + '">' +
        '<div class="kit-detail-info"><b>' + esc(p.nome) + '</b><span>' + qtd + ' unidade(s) • ' + brl(price) + ' cada</span></div>' +
        '<strong>' + brl(price * qtd) + '</strong></div>';
    }).filter(Boolean).join('');
    var modal = document.getElementById('kitDetailModal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'kitDetailModal';
    modal.className = 'kit-detail-backdrop';
    modal.innerHTML = '<section class="kit-detail-modal" role="dialog" aria-modal="true" aria-labelledby="kitDetailTitle">' +
      '<button type="button" class="kit-detail-close" aria-label="Fechar">×</button>' +
      '<span class="eyebrow">KIT ESPECIAL</span><h2 id="kitDetailTitle">' + esc(k.nome) + '</h2>' +
      '<p class="kit-detail-intro">Confira todos os produtos que fazem parte deste kit.</p>' +
      '<div class="kit-detail-list">' + rows + '</div>' +
      '<div class="kit-detail-summary"><span>Valor dos produtos</span><s>' + brl(original) + '</s>' +
      '<span>Desconto do kit</span><b>' + kitPctTxt(k) + '%</b>' +
      '<span>Preço do kit</span><strong>' + brl(kitPrice(k)) + '</strong></div>' +
      '<button type="button" class="btn kit-detail-add" data-modal-add-kit="' + esc(k.id) + '">Adicionar kit ao carrinho</button>' +
      '</section>';
    document.body.appendChild(modal);
    function close() { modal.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    modal.querySelector('.kit-detail-close').addEventListener('click', close);
    modal.addEventListener('click', function(e) { if (e.target === modal) close(); });
    document.addEventListener('keydown', onKey);
    modal.querySelector('[data-modal-add-kit]').addEventListener('click', function() {
      addKit(k.id);
      close();
    });
  }
  function kitOriginal(k) { return (k.itens || []).reduce(function (t, i) { var p = find(i.produtoId); return t + (p ? Number(G.preco(p).atual || 0) * Number(i.qtd || 1) : 0); }, 0); }
  function kitPrice(k) {
    var original = kitOriginal(k);
    if (k.precoFixo != null && Number(k.precoFixo) > 0) return Math.min(Number(k.precoFixo), original || Number(k.precoFixo));
    return original * (1 - Number(k.desconto || 0) / 100);
  }
  function kitPct(k) {
    var original = kitOriginal(k);
    if (k.precoFixo != null) return original > 0 ? Math.max(0, (1 - kitPrice(k) / original) * 100) : 0;
    return Number(k.desconto || 0);
  }
  function kitPctTxt(k) { return (Math.round(kitPct(k) * 10) / 10).toString().replace('.', ','); }
  function kitStock(k) { var max = Infinity; (k.itens || []).forEach(function(i){var p=find(i.produtoId); if(!p || G.situacao(p)==='esgotado'){max=0;return;} if(p.estoque != null) max=Math.min(max,Math.floor(p.estoque/Math.max(1,Number(i.qtd||1))));}); return max; }
  function addKit(id) {
    var k=findKit(id);
    if(!k || k.ativo !== true || kitStock(k)<=0) { toast('Este kit está indisponível no momento'); return; }
    var key='kit_'+id;
    cart[key]=Math.min(kitStock(k),(Number(cart[key])||0)+1);
    saveCart();
    toast('Kit adicionado ao carrinho');
  }

  function saveCart() {
    try { localStorage.setItem('g693cart', JSON.stringify(cart)); } catch (e) { /* sem armazenamento */ }
    var n = Object.keys(cart).reduce(function (a, k) { return a + cart[k]; }, 0);
    document.getElementById('cartCount').textContent = n;
  }

  function toast(texto) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }

  function addToCart(id, qtd) {
    var p = find(id);
    if (!p || G.situacao(p) === 'esgotado') return;
    var max = p.estoque != null ? p.estoque : 99;
    cart[id] = Math.min(max, (cart[id] || 0) + (qtd || 1));
    saveCart();
    toast('Adicionado ao carrinho');
  }

  function priceHtml(p) {
    var pr = G.preco(p);
    return '<span class="price">' + (pr.original ? '<s>' + brl(pr.original) + '</s>' : '') + brl(pr.atual) + '</span>';
  }

  function subtitulo(p) {
    return [p.sub, p.volume].filter(Boolean).join(' • ');
  }

  function rich(texto) {
    return String(texto || '').split(/\n\s*\n/).map(function (bloco) {
      var html = '';
      var itens = [];
      function fecha() {
        if (itens.length) html += '<ul>' + itens.join('') + '</ul>';
        itens = [];
      }
      bloco.split('\n').forEach(function (l) {
        if (/^- /.test(l)) {
          itens.push('<li>' + esc(l.slice(2)) + '</li>');
        } else if (l.trim()) {
          fecha();
          html += '<p>' + esc(l) + '</p>';
        }
      });
      fecha();
      return html;
    }).join('');
  }

  function embed(url) {
    url = (url || '').trim();
    if (!url) return '';
    var yt = url.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    if (yt) {
      return '<iframe class="video" src="https://www.youtube-nocookie.com/embed/' + yt[1] + '" allowfullscreen loading="lazy" title="Vídeo do produto"></iframe>';
    }
    if (/^https:\/\/\S+\.(mp4|webm)(\?\S*)?$/i.test(url)) {
      return '<video class="video" controls preload="metadata" src="' + esc(url) + '"></video>';
    }
    return '';
  }

  /* ---------- Home / catálogo ---------- */
  function filtrar() {
    var q = ui.q.toLowerCase().trim();
    var lista = visiveis().filter(function (p) {
      var texto = (p.nome + ' ' + (p.sub || '') + ' ' + (p.descricao || '') + ' ' + p.categoria + ' ' + (p.marca || '')).toLowerCase();
      return (!ui.cat || p.categoria === ui.cat) && (!q || texto.indexOf(q) !== -1);
    });
    var porNome = function (a, b) { return a.nome.localeCompare(b.nome) || (a.preco || 0) - (b.preco || 0); };
    var valor = function (p) { return G.preco(p).atual == null ? 1e9 : G.preco(p).atual; };
    var ordens = {
      dest: function (a, b) { return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0) || porNome(a, b); },
      nome: porNome,
      menor: function (a, b) { return valor(a) - valor(b); },
      maior: function (a, b) { return valor(b) - valor(a); }
    };
    return lista.sort(ordens[ui.ord]);
  }

  function renderHome() {
    var todos = visiveis();
    var cats = [];
    todos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) === -1) cats.push(p.categoria); });
    var ordemCats = ['Lavagem', 'Proteção', 'Pneus', 'Plásticos', 'Vidros', 'Polimento', 'Descontaminação', 'Acessórios'];
    cats.sort(function (a, b) {
      var ia = ordemCats.indexOf(a), ib = ordemCats.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });

    var destaques = todos.filter(function (p) { return p.destaque && p.recorte; });
    if (destaques.length < 3) destaques = todos.filter(function (p) { return p.recorte; });
    var carrossel = destaques.slice(0, 10);

    var catTiles = cats.map(function (c) {
      return { nome: c, n: todos.filter(function (p) { return p.categoria === c; }).length, img: 'img/categorias/' + slug(c) + '.' + CAT_EXT };
    });
    var faixa = ['Limpar', 'Proteger', 'Impressionar', 'Lavagem', 'Polimento', 'Proteção', 'Acabamento'];
    var faixaHtml = faixa.map(function (t) { return '<span>' + t + '</span><i>✦</i>'; }).join('');

    app.innerHTML =
      '<section class="hero"><div class="glow"></div><div class="beam"></div><div class="hero-in">' +
        '<div class="hero-copy">' +
          '<span class="eyebrow rv">Cuidado de verdade. Resultado à altura.</span>' +
          '<h1 class="rv d1">Seu carro merece um cuidado <em>extraordinário.</em></h1>' +
          '<p class="rv d2">Da primeira lavagem ao acabamento final. Encontre o produto certo para cada detalhe.</p>' +
          '<div class="hero-cta rv d3">' +
            '<a class="btn" href="#catalogo" data-scroll>Explorar produtos ' + ICON.arrow + '</a>' +
            '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(G.wa('Olá! Vim pelo site e gostaria de uma indicação de produto.')) + '">Falar no WhatsApp</a>' +
          '</div>' +
          '<div class="brands rv d3">Nobrecar &nbsp;/&nbsp; Alcance Profissional</div>' +
        '</div>' +
        '<div class="stage rv d2" id="stage">' +
          '<span class="mark">693</span><div class="ring"></div><div class="ring r2"></div>' +
        '</div>' +
      '</div>' +
      '<div class="scroll-hint">Role para ver mais</div></section>' +

      '<div class="marquee" aria-hidden="true"><div class="track">' + faixaHtml + faixaHtml + faixaHtml + faixaHtml + '</div></div>' +

      '<section class="benefits"><div class="benefits-in">' +
        '<div class="benefit rv">' + ICON.shield + '<div><b>Curadoria especializada</b><span>Produtos para cada etapa do cuidado</span></div></div>' +
        '<div class="benefit rv d1">' + ICON.cart + '<div><b>Sem login, sem complicação</b><span>Escolha e adicione ao carrinho</span></div></div>' +
        '<div class="benefit rv d2">' + ICON.chat + '<div><b>Compra pelo WhatsApp</b><span>Atendimento para concluir seu pedido</span></div></div>' +
      '</div></section>' +

      '<section class="cats"><div class="wrap">' +
        '<div class="sec-head rv"><span class="eyebrow">Navegue por categoria</span><h2>Tudo para cada etapa.</h2></div>' +
        '<div class="cat-grid">' + catTiles.map(function (t, i) {
          return '<button class="tile rv" style="--i:' + (i % 4) + '" data-tile="' + esc(t.nome) + '">' +
            '<img src="' + esc(t.img) + '" alt="" loading="lazy">' +
            '<span class="tn">' + esc(t.nome) + '</span><span class="tc">' + t.n + ' produto' + (t.n > 1 ? 's' : '') + ' →</span></button>';
        }).join('') + '</div>' +
      '</div></section>' +

      (carrossel.length ? '<section class="feat"><div class="wrap">' +
        '<div class="sec-head row rv"><div><span class="eyebrow">Mais procurados</span><h2>Destaques da casa.</h2></div>' +
          '<div class="arrows"><button id="prev" aria-label="Anterior">←</button><button id="next" aria-label="Próximo">→</button></div></div>' +
        '<div class="rail" id="rail">' + carrossel.map(function (p) {
          return '<article class="fc rv"><a class="fimg" href="#/p/' + encodeURIComponent(p.id) + '"><img src="' + esc(p.recorte) + '" alt="' + esc(p.nome) + '" loading="lazy"></a>' +
            '<span class="cat">' + esc(p.categoria) + '</span><a href="#/p/' + encodeURIComponent(p.id) + '"><h3>' + esc(p.nome) + '</h3></a>' +
            '<span class="sub">' + esc(subtitulo(p)) + '</span><div class="foot">' + priceHtml(p) +
            '<button class="addbtn" data-add="' + esc(p.id) + '" aria-label="Adicionar ' + esc(p.nome) + ' ao carrinho">' + ICON.cart + '</button></div></article>';
        }).join('') + '</div></div></section>' : '') +

      '<section class="catalog wrap" id="catalogo">' +
        '<span class="eyebrow">Encontre o seu próximo favorito</span>' +
        '<h2>Produtos para cada detalhe.</h2>' +
        '<p class="lead">Do básico bem-feito à proteção profissional.</p>' +
        '<div class="chips">' + [''].concat(cats).concat((G.state.categorias || []).filter(function(c){return c.ativa !== false;}).map(function(c){return c.nome;}).filter(function(c){return cats.indexOf(c)===-1;})).map(function (c) {
          return '<button class="chip' + (ui.cat === c ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c || 'Todos os produtos') + '</button>';
        }).join('') + '</div>' +
        '<div class="listhead"><span id="count"></span>' +
          '<label>Ordenar por: <select id="ord">' +
            '<option value="dest">Em destaque</option><option value="nome">Nome (A-Z)</option>' +
            '<option value="menor">Menor preço</option><option value="maior">Maior preço</option>' +
          '</select></label></div>' +
        '<div class="grid" id="grid"></div><div class="pager" id="pager"></div>' +
        '<section class="kits-store" id="kits-store"></section>' +
      '</section>' +

      '<section class="cta"><div class="cta-in">' +
        '<div><h2>Na dúvida sobre qual produto escolher?</h2><p>Fale com a gente e receba a indicação certa para o seu carro.</p></div>' +
        '<a class="btn dark" target="_blank" rel="noopener" href="' + esc(G.wa('Olá! Vim pelo site e preciso de ajuda para escolher um produto.')) + '">Conversar no WhatsApp</a>' +
      '</div></section>';

    document.getElementById('ord').value = ui.ord;
    document.getElementById('ord').onchange = function (e) { ui.ord = e.target.value; ui.page = 1; renderGrid(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-cat]'), function (b) {
      b.onclick = function () { ui.cat = b.dataset.cat; ui.page = 1; renderHome(); document.getElementById('catalogo').scrollIntoView(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-scroll]'), function (a) {
      a.onclick = function (e) { e.preventDefault(); document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' }); };
    });
    initFx();
    renderGrid();
  }

  /* ---------- Efeitos da tela inicial ---------- */
  function initFx() {
    // categorias: filtram o catálogo
    Array.prototype.forEach.call(document.querySelectorAll('[data-tile]'), function (t) {
      t.onclick = function () {
        ui.cat = t.dataset.tile; ui.page = 1; renderHome();
        document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });
      };
    });
    // imagem da categoria ausente: usa a ilustração padrão
    Array.prototype.forEach.call(document.querySelectorAll('.tile img'), function (im) {
      im.addEventListener('error', function () { if (im.src.indexOf('geral.svg') < 0) im.src = 'img/categorias/geral.svg'; });
    });
    // destaques: botão de carrinho e setas
    Array.prototype.forEach.call(document.querySelectorAll('.rail [data-add]'), function (b) {
      b.onclick = function () { addToCart(b.dataset.add, 1); };
    });
    var rail = document.getElementById('rail');
    if (rail) {
      document.getElementById('prev').onclick = function () { rail.scrollBy({ left: -rail.clientWidth * 0.8, behavior: 'smooth' }); };
      document.getElementById('next').onclick = function () { rail.scrollBy({ left: rail.clientWidth * 0.8, behavior: 'smooth' }); };
    }

    var calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // revelar ao rolar (categorias aparecem aos poucos)
    var alvos = document.querySelectorAll('.rv');
    var observavel = !calmo && 'IntersectionObserver' in window;
    if (!observavel) {
      // sem suporte (ou "reduzir movimento"): tudo fica visível, sem efeito
      Array.prototype.forEach.call(alvos, function (e) { e.classList.add('in'); });
    } else {
      // só esconde o conteúdo quando o efeito está realmente ativo
      document.documentElement.classList.add('js-reveal');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { threshold: 0.12 });
      Array.prototype.forEach.call(alvos, function (e) { io.observe(e); });

      // segurança: se algo visível na tela continuar escondido, mostra
      setTimeout(function () {
        Array.prototype.forEach.call(document.querySelectorAll('.rv:not(.in)'), function (e) {
          var r = e.getBoundingClientRect();
          if (r.top < window.innerHeight && r.bottom > 0) e.classList.add('in');
        });
      }, 2500);
    }
  }

  function renderGrid() {
    var lista = filtrar();
    var paginas = Math.max(1, Math.ceil(lista.length / PER_PAGE));
    ui.page = Math.min(ui.page, paginas);
    var inicio = (ui.page - 1) * PER_PAGE;
    var fatia = lista.slice(inicio, inicio + PER_PAGE);

    document.getElementById('count').textContent = 'Mostrando ' + fatia.length + ' de ' + lista.length + ' produtos';
    document.getElementById('grid').innerHTML = fatia.map(function (p) {
      var pr = G.preco(p);
      var esgotado = G.situacao(p) === 'esgotado';
      return '<article class="card">' +
        '<a class="photo" href="#/p/' + encodeURIComponent(p.id) + '">' +
          (pr.badge ? '<span class="flag">' + esc(pr.badge) + '</span>' : '') +
          '<img src="' + esc((Array.isArray(p.fotos) && p.fotos[0]) || p.foto || p.imagem || 'img/categorias/geral.svg') + '" alt="' + esc(p.nome) + '" loading="lazy"></a>' +
        '<div class="info">' +
          '<span class="cat">' + esc(p.categoria) + '</span>' +
          '<a href="#/p/' + encodeURIComponent(p.id) + '"><h3>' + esc(p.nome) + '</h3></a>' +
          '<span class="sub">' + esc(subtitulo(p)) + '</span>' +
          '<div class="foot">' + priceHtml(p) +
            '<button class="addbtn" data-add="' + esc(p.id) + '" aria-label="Adicionar ' + esc(p.nome) + ' ao carrinho"' + (esgotado ? ' disabled title="Esgotado"' : '') + '>' + ICON.cart + '</button>' +
          '</div>' +
        '</div></article>';
    }).join('') || '<p class="msg">Nenhum produto encontrado.</p>';

    Array.prototype.forEach.call(document.querySelectorAll('[data-add]'), function (b) {
      b.onclick = function () { addToCart(b.dataset.add, 1); };
    });

    var pager = document.getElementById('pager');
    pager.innerHTML = '';
    if (paginas > 1) {
      for (var i = 1; i <= paginas; i++) {
        pager.innerHTML += '<button class="' + (i === ui.page ? 'on' : '') + '" data-pg="' + i + '">' + i + '</button>';
      }
      if (ui.page < paginas) pager.innerHTML += '<button data-pg="' + (ui.page + 1) + '" aria-label="Próxima página">→</button>';
      Array.prototype.forEach.call(pager.querySelectorAll('[data-pg]'), function (b) {
        b.onclick = function () { ui.page = +b.dataset.pg; renderGrid(); document.getElementById('catalogo').scrollIntoView(); };
      });
    }
    var ks=(G.state.kits||[]).filter(function(k){return k.ativo === true && kitStock(k)>0 && (k.itens||[]).length;});
    var kh=document.getElementById('kits-store');
    if(kh){
      kh.innerHTML=ks.length
        ? '<h2>Kits e combos</h2><p class="lead">Combinações especiais com desconto.</p><div class="kit-cards">'+ks.map(function(k){
            var original=(k.itens||[]).reduce(function(t,i){var p=find(i.produtoId);return t+(p?Number(G.preco(p).atual||0)*Number(i.qtd||1):0);},0);
            return '<article class="kit-card" data-view-kit="'+esc(k.id)+'" tabindex="0" role="button" aria-label="Ver detalhes do kit '+esc(k.nome)+'">'+kitFotosHtml(k,'kit-photo-grid')+''+(kitPct(k)>0?'<span class="flag">'+kitPctTxt(k)+'% OFF</span>':'')+'<h3>'+esc(k.nome)+'</h3><p>'+ (k.itens||[]).map(function(i){var p=find(i.produtoId);return p?esc(i.qtd+'× '+p.nome):'';}).filter(Boolean).join(' · ')+'</p><div class="kit-price"><s>'+brl(original)+'</s><b>'+brl(kitPrice(k))+'</b></div><button type="button" class="btn" data-add-kit="'+esc(k.id)+'">Adicionar kit ao carrinho</button></article>';
          }).join('')+'</div>'
        : '';
      Array.prototype.forEach.call(kh.querySelectorAll('[data-view-kit]'),function(card){
        card.addEventListener('click',function(e){
          if(e.target.closest('[data-add-kit]')) return;
          showKitDetails(card.getAttribute('data-view-kit'));
        });
        card.addEventListener('keydown',function(e){
          if((e.key==='Enter'||e.key===' ') && e.target===card){e.preventDefault();showKitDetails(card.getAttribute('data-view-kit'));}
        });
      });
      Array.prototype.forEach.call(kh.querySelectorAll('[data-add-kit]'),function(b){
        b.addEventListener('click',function(e){
          e.preventDefault();
          e.stopPropagation();
          addKit(b.getAttribute('data-add-kit'));
        });
      });
    }
  }

  /* ---------- Página do produto ---------- */
  function renderProduto(id) {
    var p = find(id);
    if (!p || p.visivel === false) {
      app.innerHTML = '<div class="wrap"><p class="msg" style="margin:40px 0">Produto não encontrado. <a href="#/"><u>Voltar ao catálogo</u></a></p></div>';
      return;
    }
    var fotos = p.fotos && p.fotos.length ? p.fotos : ['img/logo.png'];
    var esgotado = G.situacao(p) === 'esgotado';
    var specs = [];
    if (p.marca) specs.push('Marca: ' + p.marca);
    if (p.volume) specs.push('Volume: ' + p.volume);
    specs.push('Categoria: ' + p.categoria);
    specs = specs.concat(p.specs || []).filter(function (s) { return !/^Categoria:/.test(s) || s === 'Categoria: ' + p.categoria; });
    var seen = {};
    specs = specs.filter(function (s) { if (seen[s]) return false; seen[s] = 1; return true; });

    document.title = p.nome + ' | Garagem 693';
    app.innerHTML =
      '<div class="wrap">' +
        '<nav class="crumbs"><a href="#/">Catálogo</a> / ' + esc(p.nome) + '</nav>' +
        '<div class="detail">' +
          '<div class="gallery"><div class="main"><img id="mainImg" src="' + esc(fotos[0]) + '" alt="' + esc(p.nome) + '"></div>' +
            (fotos.length > 1 ? '<div class="thumbs">' + fotos.map(function (f, i) {
              return '<img class="' + (i === 0 ? 'on' : '') + '" src="' + esc(f) + '" alt="Foto ' + (i + 1) + '">';
            }).join('') + '</div>' : '') +
            embed(p.video) +
          '</div>' +
          '<div>' +
            '<span class="eyebrow" style="color:var(--gold-dark)">' + esc(p.categoria) + '</span>' +
            '<h1>' + esc(p.nome) + '</h1>' +
            '<p style="color:var(--muted)">' + esc(subtitulo(p)) + '</p>' +
            priceHtml(p) +
            '<div class="actions">' +
              '<button class="btn" id="addBtn"' + (esgotado ? ' disabled' : '') + '>' + (esgotado ? 'Esgotado' : 'Adicionar ao carrinho') + '</button>' +
              '<a class="btn green" target="_blank" rel="noopener" href="' + esc(G.wa('Olá! Tenho interesse em: ' + p.nome + (p.volume ? ' (' + p.volume + ')' : '') + '.')) + '">Perguntar no WhatsApp</a>' +
            '</div>' +
            '<h3>Especificações</h3>' +
            '<table class="spec">' + specs.map(function (s) {
              var i = s.indexOf(':');
              return i < 0 ? '<tr><td colspan="2">' + esc(s) + '</td></tr>' : '<tr><td>' + esc(s.slice(0, i)) + '</td><td>' + esc(s.slice(i + 1).trim()) + '</td></tr>';
            }).join('') + '</table>' +
            '<h3>Descrição</h3><div class="desc">' + rich(p.descricao) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    Array.prototype.forEach.call(document.querySelectorAll('.thumbs img'), function (t) {
      t.onclick = function () {
        document.getElementById('mainImg').src = t.src;
        Array.prototype.forEach.call(document.querySelectorAll('.thumbs img'), function (x) { x.classList.toggle('on', x === t); });
      };
    });
    document.getElementById('addBtn').onclick = function () { addToCart(p.id, 1); };
  }

  /* ---------- Carrinho ---------- */
  function renderCarrinho() {
    var linhas = Object.keys(cart).map(function (id) { if(id.indexOf('kit_')===0){var k=findKit(id.slice(4));return {kit:k,id:id,q:cart[id],preco:k?kitPrice(k):0,nome:k?k.nome:'Kit'};}var p=find(id);return {p:p,id:id,q:cart[id],preco:p?(G.preco(p).atual||0):0,nome:p?p.nome:''}; })
      .filter(function (l) { return (l.p && l.p.visivel !== false) || (l.kit && l.kit.ativo); });

    var cab = '<nav class="crumbs"><a href="#/">Catálogo</a> / Carrinho</nav>' +
      '<h1 class="page-title">Falta pouco para dar aquele trato.</h1>' +
      '<p class="page-lead">Revise seus produtos e continue a conversa pelo WhatsApp. Sem criar conta.</p>';

    if (!linhas.length) {
      app.innerHTML = '<div class="wrap">' + cab + '<p class="msg" style="margin-bottom:60px">Seu carrinho está vazio. <a href="#/"><u>Ver produtos</u></a></p></div>';
      return;
    }

    var itens = linhas.reduce(function (a, l) { return a + l.q; }, 0);
    var total = linhas.reduce(function (a, l) { return a + l.preco * l.q; }, 0);

    app.innerHTML =
      '<div class="wrap">' + cab + '<div class="cart-grid"><div>' +
        '<div class="cart-head"><h2>Seu carrinho</h2><span>' + linhas.length + ' produto' + (linhas.length > 1 ? 's' : '') + '</span></div>' +
        linhas.map(function (l) {
          return '<div class="item">' + (l.kit ? kitFotosHtml(l.kit,'cart-kit-photos') : '<img src="' + esc(produtoFoto(l.p)) + '" alt="">') +
            '<div><b>' + esc(l.nome) + '</b><div class="sub">' + (l.kit ? esc((l.kit.itens||[]).map(function(i){var p=find(i.produtoId);return p?i.qtd+'× '+p.nome:'';}).filter(Boolean).join(' · ')) : esc(subtitulo(l.p))) + '</div>' +
              '<button class="link" data-rm="' + esc(l.id) + '">Remover</button></div>' +
            '<div class="stepper"><button data-m="' + esc(l.id) + '" aria-label="Diminuir">−</button><span>' + l.q + '</span><button data-pl="' + esc(l.id) + '" aria-label="Aumentar">+</button></div>' +
            '<div class="tot">' + brl(l.preco * l.q) + '</div></div>';
        }).join('') +
        '<a href="#/" style="display:inline-flex;gap:8px;margin-top:20px;font-weight:600">← Continuar comprando</a>' +
        '<div class="note"><b>Compra simples, do seu jeito.</b><span>Seu pedido será enviado como mensagem. Não é necessário fazer login.</span></div>' +
      '</div>' +
      '<aside class="summary"><h2>Resumo do pedido</h2>' +
        '<div class="row"><span>Subtotal • ' + itens + ' iten' + (itens > 1 ? 's' : '') + '</span><b>' + brl(total) + '</b></div>' +
        '<div class="row"><span>Entrega ou retirada</span><b>A combinar</b></div>' +
        '<div class="total"><span><b style="font-size:1rem">Total dos produtos</b></span><b>' + brl(total) + '</b></div>' +
        '<p class="fine">Frete, pagamento e disponibilidade são confirmados no atendimento.</p>' +
        '<b>Como você prefere receber?</b>' +
        '<div class="opts">' +
          '<label class="opt' + (ui.entrega === 'retirar' ? ' on' : '') + '"><input type="radio" name="ent" value="retirar"' + (ui.entrega === 'retirar' ? ' checked' : '') + '>Retirar na loja</label>' +
          '<label class="opt' + (ui.entrega === 'entrega' ? ' on' : '') + '"><input type="radio" name="ent" value="entrega"' + (ui.entrega === 'entrega' ? ' checked' : '') + '>Combinar entrega</label>' +
        '</div>' +
        (ui.entrega === 'retirar' && G.state.cfg.endereco ? '<p class="fine" style="margin:-8px 0 16px">Retirada em: ' + esc(G.state.cfg.endereco) + '</p>' : '') +
        '<label class="field">Nome para o atendimento (opcional)<input id="nome" maxlength="60" placeholder="Como podemos chamar você?" value="' + esc(ui.nome) + '"></label>' +
        '<a class="btn green block" id="finish" target="_blank" rel="noopener" style="margin-top:22px">Finalizar pelo WhatsApp ↗</a>' +
        '<p class="fine" style="margin:14px 0 0">Você será direcionado ao WhatsApp com a lista de produtos e o total do pedido.<br><br>Nenhum pagamento é feito nesta etapa.</p>' +
      '</aside></div></div>';

    function atualizaLink() {
      var msg = 'Olá!' + (ui.nome ? ' Meu nome é ' + ui.nome + '.' : '') + ' Gostaria de fazer este pedido:\n' +
        linhas.map(function (l) { return l.kit ? '• '+l.q+'x KIT '+l.kit.nome+' ('+(l.kit.itens||[]).map(function(i){var p=find(i.produtoId);return p?i.qtd+'x '+p.nome:'';}).filter(Boolean).join(', ')+') — '+brl(l.preco*l.q) : '• ' + l.q + 'x ' + l.p.nome + (l.p.volume ? ' (' + l.p.volume + ')' : '') + ' — ' + brl(l.preco * l.q); }).join('\n') +
        '\nTotal: ' + brl(total) + '\nPrefiro: ' + (ui.entrega === 'retirar' ? 'retirar na loja' : 'combinar entrega');
      document.getElementById('finish').href = G.wa(msg);
    }
    atualizaLink();

    // Ao iniciar o pedido pelo WhatsApp, limpa o carrinho salvo neste navegador.
    // O pequeno atraso permite que o navegador abra primeiro o link em uma nova aba.
    document.getElementById('finish').addEventListener('click', function (e) {
      // Não limpar em ações como Ctrl/Cmd+clique ou abrir link em nova aba manualmente.
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

      cart = {};
      saveCart();

      window.setTimeout(function () {
        renderCarrinho();
      }, 150);
    });

    document.getElementById('nome').oninput = function (e) { ui.nome = e.target.value; atualizaLink(); };
    Array.prototype.forEach.call(document.querySelectorAll('[name=ent]'), function (r) {
      r.onchange = function () { ui.entrega = r.value; renderCarrinho(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) {
      b.onclick = function () { delete cart[b.dataset.rm]; saveCart(); renderCarrinho(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pl]'), function (b) {
      b.onclick = function () {
        var id=b.dataset.pl;if(id.indexOf('kit_')===0){var k=findKit(id.slice(4));cart[id]=Math.min(kitStock(k),cart[id]+1);}else{var p = find(id);var max = p.estoque != null ? p.estoque : 99;cart[p.id] = Math.min(max, cart[p.id] + 1);}
        saveCart(); renderCarrinho();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-m]'), function (b) {
      b.onclick = function () {
        cart[b.dataset.m] = cart[b.dataset.m] - 1;
        if (cart[b.dataset.m] < 1) delete cart[b.dataset.m];
        saveCart(); renderCarrinho();
      };
    });
  }

  /* ---------- Avisos e rodapé (configurações do painel) ---------- */
  function aplicaConfig() {
    var c = G.state.cfg;
    var faixa = document.querySelector('.topbar span:last-child');
    if (faixa && c.faixa) faixa.textContent = c.faixa;

    var antigo = document.getElementById('aviso');
    if (antigo) antigo.remove();
    if (c.aviso) {
      var av = document.createElement('div');
      av.id = 'aviso';
      av.style.cssText = 'background:#e0b24a;color:#151617;text-align:center;padding:10px 4%;font-size:.88rem;font-weight:600';
      av.textContent = c.aviso;
      document.querySelector('.topbar').after(av);
    }

    var info = [];
    if (c.horario) info.push(esc(c.horario));
    if (c.endereco) info.push(esc(c.endereco));
    if (/^https:\/\//.test(c.instagram || '')) info.push('<a href="' + esc(c.instagram) + '" target="_blank" rel="noopener">Instagram</a>');
    document.getElementById('footInfo').innerHTML = info.length ? info.join(' · ') + '<br>' : '';
  }

  /* ---------- Rotas ---------- */
  function route() {
    var partes = (location.hash.slice(1) || '/').split('/');
    document.title = 'Garagem 693 Car Care';
    window.scrollTo(0, 0);
    if (partes[1] === 'p') renderProduto(decodeURIComponent(partes[2] || ''));
    else if (partes[1] === 'carrinho') renderCarrinho();
    else if (location.hash === '#catalogo') renderHome();
    else renderHome();
  }

  document.getElementById('searchForm').onsubmit = function (e) {
    e.preventDefault();
    ui.q = document.getElementById('searchInput').value;
    ui.page = 1;
    ui.cat = '';
    if (location.hash && location.hash !== '#/') location.hash = '#/';
    else renderHome();
    setTimeout(function () { var c = document.getElementById('catalogo'); if (c) c.scrollIntoView(); }, 0);
  };

  window.addEventListener('hashchange', route);
  saveCart();
  app.innerHTML = '<div class="wrap"><p class="msg" style="margin:40px 0">Carregando…</p></div>';
  G.init().then(function () {
    document.getElementById('waLink').href = G.wa('Olá! Vim pelo site da Garagem 693.');
    aplicaConfig();
    route();
  });
})();
