/* Assinatura da Ata AO VIVO no telão (ES5) — carregado no painel (dashboard.html).
   Só roda na Smart TV (mesma regra do dashboard: #tv / pld_tv sem toque, ou navegador de TV) e fora de quadros.
   Lê legislar/assinaturaAtas/aoVivo, gravado pela página de assinatura (assinatura.html) no tablet:
     fase "assinando" → nome do vereador + "Assinando agora…" e o traço à mão, se ele desenhar, aparecendo na hora;
     fase "assinou"   → a assinatura vai surgindo no papel e aparece "✔ Assinou às hh:mm"; some sozinho depois.
   Só lê; nunca grava. */
(function () {
  var W = window, D = document;
  try { if (W.self !== W.top) return; } catch (e) { return; }
  var UA = navigator.userAgent || '';
  var navTV = /SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|HbbTV|BRAVIA|SonyDTV|\bAFT[A-Z]|GoogleTV|Google TV|Android ?TV|CrKey|Roku|VIDAA|NETTV|Viera|AQUOS|Opera TV|LG Browser|Large Screen|PhilipsTV|Hisense.*TV|TV Safari/i.test(UA);
  var marca = (location.hash || '') + ' ' + (location.search || '');
  var tv = /[#?&]tv\b/i.test(marca);
  try { tv = tv || localStorage.getItem('pld_tv') === '1'; } catch (e) {}
  if (/[#?&]normal\b/i.test(marca)) tv = false;
  if (tv && !navTV && navigator.maxTouchPoints > 0) tv = false;   // tablet/celular nunca é a TV
  if (!tv && !navTV) return;

  var RAIZ = (W.__DOC_RAIZ || 'legislar') + '/assinaturaAtas';
  var MOSTRA_ASSINOU = 9000;              // depois de assinar, fica 9 s no telão
  var VELHO_ASSINANDO = 15 * 60 * 1000;   // "assinando" esquecido há mais de 15 min não aparece

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ehPosse(v) { return /posse/i.test((v && v.titulo) || ''); }   // termo de posse: página completa, na altura toda do telão
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var caixa, papel, cv, ctx, assinBox, nomeEl, cargoEl, tituloEl, statusEl, sessaoAtual = '', fimT = null, revT = null, faseAtual = '';
  // Ata assinada: última página da ata (legislar/assinaturaAtas/telao/{ata}) com as assinaturas nas linhas
  var DB = null, pgEl, pgImg, pgMarcas, ladoEl, contaEl, ataOuvida = '', refTelao = null, refSigs = null,
      PAG = null, SIGS = {}, vAtual = null, vistas = {}, pgImgSrc = '';

  function montar() {
    var st = D.createElement('style');
    st.appendChild(D.createTextNode(
      '#at-vivo{position:fixed;top:0;right:0;bottom:0;left:0;z-index:7000;background:#0a1022;background:radial-gradient(ellipse at center,#16224a 0%,#0a1022 75%);' +
      'color:#eef2fb;font-family:"Source Sans 3","Segoe UI",Arial,sans-serif;text-align:center;overflow:hidden;opacity:0;-webkit-transition:opacity .5s;transition:opacity .5s}' +
      '#at-vivo.on{opacity:1}' +
      '#at-vivo .at-topo{padding-top:4.5vh}' +
      '#at-vivo .at-topo img{height:11vh;vertical-align:middle}' +
      '#at-vivo .at-rot{display:block;margin-top:1.6vh;color:#e6b955;font-weight:800;letter-spacing:.35em;font-size:2.6vh;text-transform:uppercase}' +
      '#at-vivo .at-tit{display:block;margin-top:.8vh;font-size:3.4vh;color:#c9d2ea}' +
      '#at-vivo .at-papel{position:relative;width:64vw;margin:4vh auto 0;background:#fffdf6;border-radius:1.6vh;box-shadow:0 2vh 6vh rgba(0,0,0,.55);border:.4vh solid #e6b955;padding:3vh 4vw 3.4vh}' +
      '#at-vivo .at-area{position:relative;height:30vh}' +
      '#at-vivo canvas{position:absolute;top:0;left:0;width:100%;height:100%}' +
      '#at-vivo .at-assin{position:absolute;left:0;right:0;bottom:1vh;height:24vh;text-align:center;line-height:0}' +
      '#at-vivo .at-rev{display:inline-block;overflow:hidden;width:0;height:24vh;vertical-align:bottom}' +
      '#at-vivo .at-rev img{height:24vh;max-width:none;display:block}' +
      '#at-vivo .at-linha{height:.35vh;background:#0b1f4d;opacity:.75}' +
      '#at-vivo .at-nome{margin-top:1.6vh;color:#0b1f4d;font-weight:800;font-size:4.6vh;line-height:1.15}' +
      '#at-vivo .at-cargo{color:#5b6787;font-size:2.8vh;margin-top:.4vh}' +
      '#at-vivo .at-status{display:inline-block;margin-top:4vh;padding:1.4vh 3.2vw;border-radius:6vh;font-weight:800;font-size:3.6vh;background:#e6b955;color:#0a1022}' +
      '#at-vivo .at-status.ok{background:#1f9d55;color:#fff}' +
      '#at-vivo .at-status.pulsa{-webkit-animation:atPulsa 1.4s ease-in-out infinite;animation:atPulsa 1.4s ease-in-out infinite}' +
      '@-webkit-keyframes atPulsa{0%,100%{opacity:1}50%{opacity:.45}}@keyframes atPulsa{0%,100%{opacity:1}50%{opacity:.45}}' +
      /* com a página da ata: página à esquerda, quadro à direita */
      '#at-vivo .at-pg{display:none;position:absolute;top:4vh;left:3vw;height:92vh;background:#fff;box-shadow:0 2vh 6vh rgba(0,0,0,.6);border-radius:.6vh;overflow:hidden}' +
      '#at-vivo .at-pg img.at-fol{position:absolute;top:0;left:0;width:100%;height:100%}' +
      '#at-vivo .at-m{position:absolute;line-height:0;white-space:nowrap}' +
      '#at-vivo .at-m img{display:block;width:auto;max-width:none}' +
      '#at-vivo .at-m .at-rv{display:block;overflow:hidden}' +
      '#at-vivo .at-m.vez{line-height:1.2;border:.3vh dashed #c99a2e;background:rgba(230,185,85,.45);border-radius:.8vh;padding:.5vh 1vw;color:#7a5a12;font-weight:800;' +
      '-webkit-transform:translate(-50%,-50%);transform:translate(-50%,-50%);-webkit-animation:atPulsa 1.2s ease-in-out infinite;animation:atPulsa 1.2s ease-in-out infinite}' +
      '#at-vivo.compag .at-pg{display:block}' +
      '#at-vivo.compag .at-lado{position:absolute;top:0;right:0;bottom:0}' +
      '#at-vivo.compag .at-papel{width:auto;margin:3vh 2.5vw 0;padding:2.4vh 2.5vw 2.8vh}' +
      '#at-vivo.compag .at-area{height:24vh}' +
      '#at-vivo.compag .at-assin,#at-vivo.compag .at-rev,#at-vivo.compag .at-rev img{height:19vh}' +
      '#at-vivo.compag .at-tit{font-size:3vh}' +
      '#at-vivo .at-conta{display:none;margin-top:2.2vh;font-size:2.8vh;color:#c9d2ea}' +
      '#at-vivo.compag .at-conta{display:block}' +
      '#at-vivo .at-conta b{color:#e6b955}'));
    D.head.appendChild(st);
    caixa = D.createElement('div'); caixa.id = 'at-vivo'; caixa.style.display = 'none';
    caixa.innerHTML =
      '<div class="at-pg" id="atPg"><img class="at-fol" id="atPgImg" alt=""><div id="atPgM"></div></div>' +
      '<div class="at-lado" id="atLado">' +
      '<div class="at-topo"><img src="img/brasao.png" alt=""><span class="at-rot" id="atRot">Assinatura da Ata</span><span class="at-tit" id="atTit"></span></div>' +
      '<div class="at-papel"><div class="at-area"><canvas id="atCv"></canvas><div class="at-assin" id="atAssin"></div></div>' +
      '<div class="at-linha"></div><div class="at-nome" id="atNome"></div><div class="at-cargo" id="atCargo"></div></div>' +
      '<div class="at-status" id="atStatus"></div><div class="at-conta" id="atConta"></div></div>';
    D.body.appendChild(caixa);
    pgEl = D.getElementById('atPg'); pgImg = D.getElementById('atPgImg'); pgMarcas = D.getElementById('atPgM');
    ladoEl = D.getElementById('atLado'); contaEl = D.getElementById('atConta');
    cv = D.getElementById('atCv'); ctx = cv.getContext('2d');
    assinBox = D.getElementById('atAssin'); nomeEl = D.getElementById('atNome'); cargoEl = D.getElementById('atCargo');
    tituloEl = D.getElementById('atTit'); statusEl = D.getElementById('atStatus');
  }

  function abrir() {
    if (!caixa) montar();
    if (caixa.style.display === 'none') {
      caixa.style.display = 'block';
      setTimeout(function () { aulas(true); }, 30);
    }
  }
  function fechar() {
    clearTimeout(fimT); clearInterval(revT); sessaoAtual = ''; faseAtual = '';
    if (!caixa || caixa.style.display === 'none') return;
    vAtual = null; aulas(false);
    setTimeout(function () { if (caixa.className.indexOf('on') < 0) { caixa.style.display = 'none'; assinBox.innerHTML = ''; aulas(false, false); } }, 550);
  }
  // classes do telão: "on" (visível) e "compag" (com a página da ata)
  var ligado = false, comPag = false;
  function aulas(on, pg) {
    if (on !== undefined && on !== null) ligado = on;
    if (pg !== undefined) comPag = pg;
    caixa.className = (ligado ? 'on' : '') + (comPag ? ' compag' : '');
  }

  // ---------- Folha no tamanho ideal: tira as margens brancas e, se a ata tem mais de uma página, junta
  // o começo da primeira página (cabeçalho, título e primeiro parágrafo) com as linhas de assinatura da última ----------
  // Faixas de texto da imagem: [{y0,y1,x0,x1}] de cima para baixo, em pontos da imagem
  function faixas(im, w, h) {
    var c = D.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
    var d = g.getImageData(0, 0, w, h).data, r = [], cur = null, x, y, i, n, a, b;
    for (y = 0; y < h; y++) {
      n = 0; a = -1; b = -1;
      for (x = 0; x < w; x++) { i = (y * w + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 540) { n++; if (a < 0) a = x; b = x; } }
      if (n > 1) {
        if (!cur) { cur = { y0: y, y1: y, x0: a, x1: b }; r.push(cur); }
        else { cur.y1 = y; if (a < cur.x0) cur.x0 = a; if (b > cur.x1) cur.x1 = b; }
      } else cur = null;
    }
    return r;
  }
  function limites(fs) {
    var o = { x0: 1e9, x1: 0, y0: 1e9, y1: 0 };
    for (var i = 0; i < fs.length; i++) { o.x0 = Math.min(o.x0, fs[i].x0); o.x1 = Math.max(o.x1, fs[i].x1); o.y0 = Math.min(o.y0, fs[i].y0); o.y1 = Math.max(o.y1, fs[i].y1); }
    return o;
  }
  // Fim do primeiro parágrafo: depois de 2 ou mais linhas cheias, a primeira linha curta encostada à esquerda
  function fimDoComeco(fs, lim, w, h) {
    var larg = lim.x1 - lim.x0, max = lim.y0 + larg * 0.85, cheias = 0, ult = null, i, f;
    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.y1 > max) break;
      ult = f;
      if (f.y1 - f.y0 < h * 0.004) continue;                       // ponto, acento ou risco solto
      var esq = f.x0 - lim.x0 < larg * 0.04, dir = lim.x1 - f.x1 < larg * 0.04;
      if (esq && dir) cheias++;
      else if (esq && cheias >= 2) return { y: f.y1, cortado: false };
      else cheias = 0;
    }
    return ult ? { y: ult.y1, cortado: i < fs.length } : null;
  }
  // Começo do bloco de assinaturas: a linha "PLENÁRIO DA CÂMARA…" logo acima da primeira assinatura
  function inicioAssin(fs, yLin, h) {
    var i, k = -1;
    for (i = 0; i < fs.length; i++) if (fs[i].y0 <= yLin + h * 0.004) k = i;
    if (k < 0) return null;
    while (k > 0 && yLin - fs[k].y0 < h * 0.008) k--;              // a faixa da própria linha ("Presidente: ____")
    var y = fs[k].y0;
    if (yLin - fs[k].y1 < h * 0.006 && k > 0) { k--; y = fs[k].y0; }   // rótulo na mesma altura da linha: o título está acima
    if (k > 0 && y - fs[k - 1].y1 < h * 0.007) y = fs[k - 1].y0;    // título em duas linhas
    return y;
  }
  function carregar(src, cb) {
    var im = new Image(), feito = false;
    function fim(v) { if (!feito) { feito = true; cb(v); } }
    im.onload = function () { fim(im); }; im.onerror = function () { fim(null); };
    setTimeout(function () { fim(null); }, 6000);
    im.src = src;
  }
  // Devolve em p.comp a folha montada e como levar a posição da assinatura da página para ela. Qualquer falha: página inteira, como antes.
  function compor(p, marcas, cb) {
    carregar(p.img, function (im) {
      if (!im) return cb();
      if (p.topo && p.topo.img) carregar(p.topo.img, function (t) { montarFolha(p, marcas, im, t); cb(); });
      else { montarFolha(p, marcas, im, null); cb(); }
    });
  }
  function montarFolha(p, marcas, im, top) {
    try {
      var w = p.w, h = p.h, fs = faixas(im, w, h), L = limites(fs), k, yl = 1e9, c = D.createElement('canvas'), g, m = Math.round(w * 0.035);
      if (!fs.length || L.x1 - L.x0 < w * 0.3) return;
      for (k in marcas) if (marcas.hasOwnProperty(k)) yl = Math.min(yl, marcas[k].fy * h);
      if (yl > h) return;
      var ini = null, T = null, e = 1, hT = 0;
      if (top) {
        var tw = +p.topo.w, th = +p.topo.h, ft = faixas(top, tw, th), lt = limites(ft), fc = ft.length ? fimDoComeco(ft, lt, tw, th) : null;
        ini = inicioAssin(fs, yl, h);
        if (fc && ini !== null) {
          e = (w / tw); T = { x0: lt.x0, x1: lt.x1, y0: lt.y0, y1: fc.y + 3, cortado: fc.cortado };
          hT = Math.round((T.y1 - T.y0) * e);
        }
      }
      var y0 = T ? ini : L.y0;
      var x0 = T ? Math.min(L.x0, T.x0 * e) : L.x0, x1 = T ? Math.max(L.x1, T.x1 * e) : L.x1;
      var vao = T ? Math.round(h * 0.018) : 0;
      x0 = Math.max(0, Math.floor(x0 - m)); x1 = Math.min(w, Math.ceil(x1 + m));
      var W2 = x1 - x0, hS = Math.ceil(L.y1 - y0) + 2, dy = m + hT + vao;   // dy: onde o bloco da última página começa na folha
      c.width = W2; c.height = dy + hS + m;
      g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      if (T) {
        g.drawImage(top, x0 / e, T.y0, W2 / e, T.y1 - T.y0, 0, m, W2, hT);
        if (T.cortado) {   // parágrafo maior que o espaço: termina desbotando, para não parecer o fim do texto
          var gr = g.createLinearGradient(0, m + hT - h * 0.05, 0, m + hT);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
          g.fillStyle = gr; g.fillRect(0, m + hT - h * 0.05, W2, h * 0.05 + 1);
        }
      }
      g.drawImage(im, x0, y0, W2, hS, 0, dy, W2, hS);
      p.comp = { img: c.toDataURL('image/jpeg', 0.92), w: c.width, h: c.height, x0: x0, y0: y0, dy: dy };
    } catch (err) { p.comp = null; }
  }

  // ---------- Ata assinada: última página com as assinaturas nas linhas ----------
  function ouvirAta(id) {
    if (!DB || id === ataOuvida) return;
    if (refTelao) refTelao.off();
    if (refSigs) refSigs.off();
    ataOuvida = id; PAG = null; SIGS = {}; vistas = {};
    if (!id) return;
    var primeira = true;
    refTelao = DB.ref(RAIZ + '/telao/' + id);
    refTelao.on('value', function (s) {
      var p = s.val();
      var nv = p && p.img ? { img: p.img, w: +p.w || 1000, h: +p.h || 1414, ata: id, topo: p.topo } : null;
      var mc = vAtual && vAtual.marcas;
      function pronta() { if (id !== ataOuvida) return; PAG = nv; if (vAtual) renderPagina(); }
      if (nv && mc && !ehPosse(vAtual)) compor(nv, mc, pronta); else pronta();   // termo de posse: página inteira, como sempre
    });
    refSigs = DB.ref(RAIZ + '/atas/' + id + '/assinaturas');
    refSigs.on('value', function (s) {
      SIGS = s.val() || {};
      if (primeira) {   // as que já estavam assinadas aparecem prontas; as novas surgem com animação
        primeira = false;
        for (var k in SIGS) if (SIGS.hasOwnProperty(k) && !(vAtual && vAtual.vk === k)) vistas[k] = true;
      }
      if (vAtual) renderPagina();
    });
  }

  function renderPagina() {
    var v = vAtual;
    var posse = ehPosse(v), marcas = (v && v.marcas) || {};
    var ok = !!(v && (v.marcas || posse) && PAG && PAG.ata === v.ata);
    aulas(null, ok);
    if (!ok) { ladoEl.style.left = ''; contaEl.innerHTML = ''; return; }
    var vw = W.innerWidth || D.documentElement.clientWidth, vh = W.innerHeight || D.documentElement.clientHeight;
    var F = (!posse && PAG.comp) || PAG, max = F === PAG ? 0.5 : 0.61;   // folha montada: ocupa a altura toda e mais largura
    var H = posse ? vh : vh * (F === PAG ? 0.92 : 0.965), Wp = H * F.w / F.h;
    if (Wp > vw * max) { Wp = vw * max; H = Wp * F.h / F.w; }
    pgEl.style.width = Math.round(Wp) + 'px'; pgEl.style.height = Math.round(H) + 'px'; pgEl.style.top = Math.round((vh - H) / 2) + 'px';
    if (pgImgSrc !== F.img) { pgImg.src = F.img; pgImgSrc = F.img; }
    pgEl.style.left = (F === PAG ? vw * 0.03 : vw * 0.016) + 'px';
    ladoEl.style.left = Math.round((F === PAG ? vw * 0.03 : vw * 0.016) + Wp + vw * 0.01) + 'px';
    var alt = Math.max(8, Wp * PAG.w / F.w * 0.042), html = '', n = 0, novas = [], k;
    for (k in SIGS) if (SIGS.hasOwnProperty(k) && SIGS[k]) n++;
    for (k in marcas) {
      if (!marcas.hasOwnProperty(k)) continue;
      var m = marcas[k], s = SIGS[k], fx = m.fx, fy = m.fy;
      if (F !== PAG) { fx = (m.fx * PAG.w - F.x0) / F.w; fy = (m.fy * PAG.h - F.y0 + F.dy) / F.h; }
      var pos = 'left:' + (fx * 100) + '%;top:' + (fy * 100) + '%;';
      if (s && s.img) {
        var desce = Math.round((0.82 - (+m.b || 0)) * 100), nova = !vistas[k];
        if (nova) { vistas[k] = true; novas.push({ k: k, img: s.img }); }
        html += '<div class="at-m" data-vk="' + esc(k) + '" style="' + pos + '-webkit-transform:translate(-50%,-' + desce + '%);transform:translate(-50%,-' + desce + '%)">' +
          '<span class="at-rv"' + (nova ? ' style="width:0"' : '') + '><img src="' + s.img + '" style="height:' + Math.round(alt) + 'px" alt=""></span></div>';
      } else if (k === v.vk && v.fase !== 'assinou') {
        html += '<div class="at-m vez" style="' + pos + 'font-size:' + Math.max(10, Math.round(Wp * 0.022)) + 'px">&#9997; ' + esc(String(v.nome || '').split(' ')[0]) + '</div>';
      }
    }
    pgMarcas.innerHTML = html;
    contaEl.innerHTML = '<b>' + n + '</b> de <b>' + (v.pres || n) + '</b> vereadores já assinaram';
    // assinatura nova: surge na linha da esquerda para a direita
    for (var i = 0; i < novas.length; i++) (function (nv) {
      var els = pgMarcas.getElementsByTagName('div'), alvo = null;
      for (var j = 0; j < els.length; j++) if (els[j].getAttribute('data-vk') === nv.k) alvo = els[j];
      if (!alvo) return;
      var rv = alvo.getElementsByTagName('span')[0], tmp = new Image();
      tmp.onload = function () {
        var fim = Math.round(alt * tmp.width / (tmp.height || 1)), t0 = +new Date();
        var iv = setInterval(function () {
          var f = Math.min(1, (new Date() - t0) / 1800);
          if (!rv.parentNode || !rv.parentNode.parentNode) { clearInterval(iv); return; }
          rv.style.width = Math.round(fim * f) + 'px';
          if (f >= 1) { clearInterval(iv); rv.style.width = ''; }
        }, 30);
      };
      tmp.src = nv.img;
    })(novas[i]);
  }
  W.addEventListener('resize', function () { if (vAtual) renderPagina(); });

  // traços: {i: "x,y x,y …"} com x e y de 0 a 1000; prop = largura/altura do quadro do tablet
  function desenhar(tracos, prop) {
    var r = cv.getBoundingClientRect(), dpr = W.devicePixelRatio || 1;
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!tracos) return;
    // mantém a proporção do quadro do tablet, centralizado
    prop = +prop || 3.5;
    var aw = w, ah = w / prop;
    if (ah > h) { ah = h; aw = h * prop; }
    var ox = (w - aw) / 2, oy = (h - ah) / 2, k;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f4d'; ctx.fillStyle = '#0b1f4d';
    ctx.lineWidth = Math.max(2.5, aw / 260);
    var chaves = [];
    for (k in tracos) if (tracos.hasOwnProperty(k)) chaves.push(+k);
    chaves.sort(function (a, b) { return a - b; });
    for (var c = 0; c < chaves.length; c++) {
      var pts = String(tracos[chaves[c]] || '').split(' '), xy = [];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i].split(',');
        if (p.length === 2) xy.push([ox + (+p[0]) / 1000 * aw, oy + (+p[1]) / 1000 * ah]);
      }
      if (!xy.length) continue;
      if (xy.length === 1) { ctx.beginPath(); ctx.arc(xy[0][0], xy[0][1], ctx.lineWidth / 1.5, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.beginPath(); ctx.moveTo(xy[0][0], xy[0][1]);
      for (var j = 1; j < xy.length - 1; j++) {
        var mx = (xy[j][0] + xy[j + 1][0]) / 2, my = (xy[j][1] + xy[j + 1][1]) / 2;
        ctx.quadraticCurveTo(xy[j][0], xy[j][1], mx, my);
      }
      ctx.lineTo(xy[xy.length - 1][0], xy[xy.length - 1][1]);
      ctx.stroke();
    }
  }

  // a assinatura real vai surgindo da esquerda para a direita, como se estivesse sendo escrita
  function revelar(img) {
    clearInterval(revT);
    assinBox.innerHTML = '';
    if (!img) return;
    var rev = D.createElement('span'); rev.className = 'at-rev';
    var im = D.createElement('img'); im.alt = '';
    rev.appendChild(im); assinBox.appendChild(rev);
    im.onload = function () {
      var alvo = im.offsetWidth || (im.naturalWidth * (rev.offsetHeight / (im.naturalHeight || 1)));
      var max = assinBox.offsetWidth || alvo;
      if (alvo > max) { im.style.height = 'auto'; im.style.width = max + 'px'; alvo = max; }
      var t0 = +new Date(), dur = 1800;
      revT = setInterval(function () {
        var f = Math.min(1, (new Date() - t0) / dur);
        rev.style.width = Math.round(alvo * f) + 'px';
        if (f >= 1) clearInterval(revT);
      }, 30);
    };
    im.src = img;
  }

  function mostrar(v, agora) {
    var fase = v.fase === 'assinou' ? 'assinou' : 'assinando';
    var nova = v.sessao !== sessaoAtual;
    abrir();
    vAtual = v; ouvirAta(v.ata || '');
    renderPagina();   // antes de desenhar: o quadro muda de tamanho com a página da ata
    if (nova) {
      sessaoAtual = v.sessao; faseAtual = '';
      assinBox.innerHTML = ''; clearInterval(revT);
    }
    D.getElementById('atRot').innerHTML = ehPosse(v) ? 'Termo de Posse' : 'Assinatura da Ata';
    tituloEl.innerHTML = esc(v.titulo || 'Ata') + (v.numero ? ' · Nº ' + esc(v.numero) : '');
    nomeEl.innerHTML = esc(v.nome || '');
    cargoEl.innerHTML = esc(v.cargo || '');
    clearTimeout(fimT);
    if (fase === 'assinando') {
      faseAtual = 'assinando';
      statusEl.className = 'at-status pulsa';
      statusEl.innerHTML = '&#9997; Assinando agora&hellip;';
      desenhar(v.tracos, v.prop);
      fimT = setTimeout(fechar, Math.max(1000, VELHO_ASSINANDO - (agora - (v.em || agora))));
    } else {
      if (faseAtual !== 'assinou') {
        faseAtual = 'assinou';
        desenhar(null);
        revelar(v.img);
      }
      var d = new Date(v.hora || v.em || agora);
      statusEl.className = 'at-status ok';
      statusEl.innerHTML = '&#10004; Assinou às ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      fimT = setTimeout(fechar, Math.max(1500, MOSTRA_ASSINOU - (agora - (v.em || agora))));
    }
  }

  var tentativas = 0;
  function iniciar() {
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) {
      if (++tentativas < 120) setTimeout(iniciar, 500);
      return;
    }
    var db; try { db = firebase.database(); } catch (e) { return; }
    DB = db;
    var offset = 0;
    db.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
    db.ref(RAIZ + '/aoVivo').on('value', function (s) {
      var v = s.val(), agora = new Date().getTime() + offset;
      if (!v || !v.sessao || !v.nome) {
        if (faseAtual !== 'assinou') fechar();   // "assinou" termina sozinho, mesmo se o tablet já saiu
        return;
      }
      var idade = agora - (v.em || agora);
      if (v.fase === 'assinou' ? idade > MOSTRA_ASSINOU : idade > VELHO_ASSINANDO) { if (v.sessao !== sessaoAtual || faseAtual !== 'assinou') fechar(); return; }
      mostrar(v, agora);
    });
  }
  if (D.body) iniciar(); else D.addEventListener('DOMContentLoaded', iniciar);
})();
