/*
 * Camada de dados compartilhada pela loja e pelo painel.
 * - Produção: Firebase (Firestore + Authentication).
 * - Teste local (localhost sem configuração): modo demonstração com localStorage.
 */
window.G = (function () {
  'use strict';

  var cfg = window.FIREBASE_CONFIG || {};
  var isLocal = ['localhost', '127.0.0.1', ''].indexOf(location.hostname) !== -1;
  var useFirebase = !!cfg.apiKey;
  var demo = !useFirebase && isLocal;

  // Número fixo da loja (não é editável pelo painel).
  var WHATSAPP = '5551991059776';

  var state = {
    produtos: [],
    promos: [],
    cfg: { whatsapp: WHATSAPP, aviso: '', endereco: '', horario: '', instagram: '', faixa: '', ocultaEsgotados: false },
    seeded: true
  };
  var db = null;
  var auth = null;

  /* ---------- utilidades ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function brl(n) {
    if (n == null || n === '') return 'Consulte';
    return Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- backend de demonstração (localStorage) ---------- */
  var demoBackend = {
    read: function (col) {
      try { return JSON.parse(localStorage.getItem('g693demo:' + col) || 'null'); } catch (e) { return null; }
    },
    write: function (col, rows) { localStorage.setItem('g693demo:' + col, JSON.stringify(rows)); },
    list: function (col) { return Promise.resolve(demoBackend.read(col) || []); },
    set: function (col, id, data) {
      var rows = demoBackend.read(col) || [];
      var i = rows.findIndex(function (r) { return r.id === id; });
      var row = Object.assign({}, data, { id: id });
      if (i < 0) rows.push(row); else rows[i] = row;
      demoBackend.write(col, rows);
      return Promise.resolve(id);
    },
    add: function (col, data) { return demoBackend.set(col, 'p' + Date.now(), data); },
    del: function (col, id) {
      demoBackend.write(col, (demoBackend.read(col) || []).filter(function (r) { return r.id !== id; }));
      return Promise.resolve();
    },
    getDoc: function (col, id) {
      var r = (demoBackend.read(col) || []).find(function (x) { return x.id === id; });
      return Promise.resolve(r || null);
    }
  };

  /* ---------- backend Firebase ---------- */
  var fbBackend = {
    list: function (col) {
      return db.collection(col).get().then(function (s) {
        return s.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); });
      });
    },
    set: function (col, id, data) { return db.collection(col).doc(id).set(data).then(function () { return id; }); },
    add: function (col, data) { return db.collection(col).add(data).then(function (r) { return r.id; }); },
    del: function (col, id) { return db.collection(col).doc(id).delete(); },
    getDoc: function (col, id) {
      return db.collection(col).doc(id).get().then(function (d) { return d.exists ? d.data() : null; });
    }
  };

  function backend() { return demo ? demoBackend : fbBackend; }

  /* ---------- inicialização ---------- */
  function init() {
    var seed = fetch('data/produtos.json').then(function (r) { return r.json(); }).catch(function () { return []; });
    var boot = Promise.resolve();

    if (useFirebase) {
      var base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
      boot = loadScript(base + 'app-compat.js')
        .then(function () { return Promise.all([loadScript(base + 'auth-compat.js'), loadScript(base + 'firestore-compat.js')]); })
        .then(function () {
          firebase.initializeApp(cfg);
          db = firebase.firestore();
          auth = firebase.auth();
        });
    }

    return Promise.all([seed, boot.catch(function (e) { console.warn('Firebase indisponível', e); useFirebase = false; })])
      .then(function (r) { return reload(r[0]); });
  }

  function reload(seedList) {
    var seed = seedList || state.seedList || [];
    state.seedList = seed;
    if (!useFirebase && !demo) { state.produtos = seed; state.seeded = true; completa(state.produtos); return Promise.resolve(); }

    var b = backend();
    return Promise.all([
      b.list('produtos'), b.list('promos'), b.getDoc('config', 'loja')
    ]).then(function (r) {
      state.seeded = r[0].length > 0;
      state.produtos = state.seeded ? r[0] : seed;
      state.promos = r[1];
      completa(state.produtos);
      if (r[2]) Object.assign(state.cfg, r[2]);
      state.cfg.whatsapp = WHATSAPP;
      if (demo && !state.seeded) return importSeed();
    }).catch(function (e) {
      console.warn('Falha ao ler dados, usando catálogo local', e);
      state.produtos = seed;
      completa(state.produtos);
    });
  }

  /* Produtos salvos antes dos recortes existirem ganham o caminho do recorte */
  function completa(lista) {
    var seed = state.seedList || [];
    lista.forEach(function (p) {
      if (p.recorte) return;
      var s = seed.filter(function (x) { return x.id === p.id; })[0];
      if (s && s.recorte) { p.recorte = s.recorte; return; }
      var m = ((p.fotos && p.fotos[0]) || '').match(/clean-(\d+)\.webp/);
      if (m) p.recorte = 'img/cut/cut-' + m[1] + '.webp';
    });
  }

  function importSeed() {
    var b = backend();
    return Promise.all(state.seedList.map(function (p) {
      var data = Object.assign({}, p);
      delete data.id;
      return b.set('produtos', p.id, data);
    })).then(function () { return reload(); });
  }

  /* ---------- regras de preço e estoque ---------- */
  function promoAplica(c, p) {
    var alvo = c.alvo || 'produtos';
    if (alvo === 'todos') return true;
    if (alvo === 'categorias') return (c.categorias || []).indexOf(p.categoria) !== -1;
    return (c.produtos || []).indexOf(p.id) !== -1;
  }

  function descontado(c, preco) {
    var v = Number(c.valor) || 0;
    var n = c.tipo === 'valor' ? preco - v : preco * (1 - v / 100);
    return Math.max(0, Math.round(n * 100) / 100);
  }

  // Campanha vigente que dá o menor preço para o produto (ou null)
  function promoAtiva(p) {
    var t = today();
    var melhor = null;
    if (p.preco == null) return null;
    state.promos.forEach(function (c) {
      if (c.ativa === false || !(c.inicio <= t && t <= c.fim) || !promoAplica(c, p)) return;
      if (!melhor || descontado(c, p.preco) < descontado(melhor, p.preco)) melhor = c;
    });
    return melhor;
  }

  function preco(p) {
    var c = promoAtiva(p);
    if (!c) return { atual: p.preco, original: null, badge: '' };
    return {
      atual: descontado(c, p.preco),
      original: p.preco,
      badge: c.tipo === 'valor' ? brl(Number(c.valor) || 0) + ' OFF' : (Number(c.valor) || 0) + '% OFF'
    };
  }

  function situacao(p) {
    if (p.visivel === false) return 'oculto';
    if (p.estoque == null) return 'ok';
    if (p.estoque <= 0) return 'esgotado';
    if (p.estoque < (p.estoqueMin == null ? 5 : p.estoqueMin)) return 'baixo';
    return 'ok';
  }

  function statusPromo(c) {
    var t = today();
    if (c.ativa === false) return 'Rascunho';
    if (t < c.inicio) return 'Agendada';
    if (t > c.fim) return 'Encerrada';
    return 'Ativa';
  }

  function wa(texto) {
    return 'https://wa.me/' + state.cfg.whatsapp + '?text=' + encodeURIComponent(texto);
  }

  /* ---------- autenticação ---------- */
  var DEMO_USER = { email: 'admin@demo.com', senha: 'demo123' };
  var authApi = {
    demo: demo,
    demoCreds: DEMO_USER,
    current: function () {
      if (demo) return Promise.resolve(localStorage.getItem('g693demo:user') ? { email: DEMO_USER.email } : null);
      if (!auth) return Promise.resolve(null);
      return new Promise(function (ok) {
        var off = auth.onAuthStateChanged(function (u) { off(); ok(u); });
      });
    },
    login: function (email, senha) {
      if (demo) {
        if (email === DEMO_USER.email && senha === DEMO_USER.senha) {
          localStorage.setItem('g693demo:user', '1');
          return Promise.resolve({ email: email });
        }
        return Promise.reject(new Error('bad'));
      }
      return auth.signInWithEmailAndPassword(email, senha).then(function (r) { return r.user; });
    },
    logout: function () {
      if (demo) { localStorage.removeItem('g693demo:user'); return Promise.resolve(); }
      return auth.signOut();
    },
    reset: function (email) {
      if (demo) return Promise.resolve();
      return auth.sendPasswordResetEmail(email);
    }
  };

  return {
    esc: esc, brl: brl, wa: wa, today: today, init: init, reload: reload,
    state: state, preco: preco, situacao: situacao, promoAtiva: promoAtiva, promoAplica: promoAplica, statusPromo: statusPromo,
    auth: authApi, demo: demo,
    // true em modo demonstração ou quando o Firebase carregou corretamente
    ready: function () { return demo || !!auth; },
    isFirebase: function () { return useFirebase; },
    importSeed: importSeed,
    // Adiciona ao Firestore apenas produtos do catálogo JSON que ainda não existem.
    // Não sobrescreve produtos já cadastrados nem altera estoque/preços existentes.
    syncMissingSeed: function () {
      var b = backend();
      return b.list('produtos').then(function (rows) {
        var ids = {};
        rows.forEach(function (p) { ids[p.id] = true; });
        var missing = (state.seedList || []).filter(function (p) { return !ids[p.id]; });
        return Promise.all(missing.map(function (p) {
          var item = Object.assign({}, p);
          delete item.id;
          return b.set('produtos', p.id, item);
        })).then(function () { return { added: missing.length, existing: rows.length }; });
      });
    },
    saveProduto: function (p) {
      var data = Object.assign({}, p);
      var id = data.id;
      delete data.id;
      return id ? backend().set('produtos', id, data) : backend().add('produtos', data);
    },
    delProduto: function (id) { return backend().del('produtos', id); },
    savePromo: function (c) {
      var data = Object.assign({}, c);
      var id = data.id;
      delete data.id;
      return id ? backend().set('promos', id, data) : backend().add('promos', data);
    },
    delPromo: function (id) { return backend().del('promos', id); },
    saveCfg: function (c) {
      var data = Object.assign({}, c);
      delete data.whatsapp;
      return backend().set('config', 'loja', data);
    }
  };
})();
