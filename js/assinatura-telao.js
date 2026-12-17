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
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var caixa, papel, cv, ctx, assinBox, nomeEl, cargoEl, tituloEl, statusEl, sessaoAtual = '', fimT = null, revT = null, faseAtual = '';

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
      '@-webkit-keyframes atPulsa{0%,100%{opacity:1}50%{opacity:.45}}@keyframes atPulsa{0%,100%{opacity:1}50%{opacity:.45}}'));
    D.head.appendChild(st);
    caixa = D.createElement('div'); caixa.id = 'at-vivo'; caixa.style.display = 'none';
    caixa.innerHTML =
      '<div class="at-topo"><img src="img/brasao.png" alt=""><span class="at-rot">Assinatura da Ata</span><span class="at-tit" id="atTit"></span></div>' +
      '<div class="at-papel"><div class="at-area"><canvas id="atCv"></canvas><div class="at-assin" id="atAssin"></div></div>' +
      '<div class="at-linha"></div><div class="at-nome" id="atNome"></div><div class="at-cargo" id="atCargo"></div></div>' +
      '<div class="at-status" id="atStatus"></div>';
    D.body.appendChild(caixa);
    cv = D.getElementById('atCv'); ctx = cv.getContext('2d');
    assinBox = D.getElementById('atAssin'); nomeEl = D.getElementById('atNome'); cargoEl = D.getElementById('atCargo');
    tituloEl = D.getElementById('atTit'); statusEl = D.getElementById('atStatus');
  }

  function abrir() {
    if (!caixa) montar();
    if (caixa.style.display === 'none') {
      caixa.style.display = 'block';
      setTimeout(function () { caixa.className = 'on'; }, 30);
    }
  }
  function fechar() {
    clearTimeout(fimT); clearInterval(revT); sessaoAtual = ''; faseAtual = '';
    if (!caixa || caixa.style.display === 'none') return;
    caixa.className = '';
    setTimeout(function () { if (!caixa.className) { caixa.style.display = 'none'; assinBox.innerHTML = ''; } }, 550);
  }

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
    if (nova) {
      sessaoAtual = v.sessao; faseAtual = '';
      assinBox.innerHTML = ''; clearInterval(revT);
    }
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
