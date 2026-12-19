/* Minhas Demandas no tablet (ES5)
   O vereador digita no celular (demandas.html) → legislar/demandas/{vid}/{id} = {texto, em, lida}.
   O tablet DELE (vínculo da Votação: legislar/votacao/aparelhos/{vid}.dev === localStorage vp_dev)
   mostra um botãozinho verde neon piscando (canto de cima, à esquerda, com o número de demandas);
   tocando nele abre a lista; em "Ciente" elas ficam marcadas como vistas (lida: true) e o botãozinho some.
   Só tablets: celular, notebook e Smart TV não mostram nada. */
(function () {
  var W = window, D = document;
  if (W.__dmAviso) return;
  W.__dmAviso = true;
  var UA = navigator.userAgent || '';
  var ehTablet = false;
  try {
    ehTablet = navigator.maxTouchPoints > 0 && (!matchMedia('(any-pointer: fine)').matches || matchMedia('(pointer: coarse)').matches || /Android|iPad|iPhone|Mobile/i.test(UA)) && W.self === W.top;
  } catch (e) { ehTablet = false; }
  if (/SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|HbbTV|BRAVIA|SonyDTV|\bAFT[A-Z]|GoogleTV|Google TV|Android ?TV|CrKey|Roku|VIDAA|NETTV|Viera|AQUOS|Opera TV|LG Browser|Large Screen|PhilipsTV|Hisense.*TV|TV Safari/i.test(UA)) ehTablet = false;
  try { if (W.PldLogin && PldLogin.celular && PldLogin.celular()) ehTablet = false; } catch (e) {}
  if (W.__DM_TESTE) ehTablet = true;
  if (!ehTablet || typeof firebase === 'undefined') return;

  var dev = '';
  try { dev = localStorage.getItem('vp_dev') || ''; } catch (e) {}
  if (!dev) return;   // tablet ainda sem vínculo com vereador

  var RAIZ = W.__DM_RAIZ || 'legislar';
  try {
    if (!firebase.apps || !firebase.apps.length) firebase.initializeApp({
      apiKey: 'AIzaSyAHawTmb2za8y2Eq70FWejq64-5J6Pbqfo', authDomain: 'projeto-teste-f08c4.firebaseapp.com',
      databaseURL: 'https://projeto-teste-f08c4-default-rtdb.firebaseio.com', projectId: 'projeto-teste-f08c4',
      storageBucket: 'projeto-teste-f08c4.firebasestorage.app', messagingSenderId: '788863562302', appId: '1:788863562302:web:2ddcfb6c2c892770de976f'
    });
  } catch (e) {}
  var db; try { db = firebase.database(); } catch (e) { return; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function quando(t) { if (!t) return ''; var d = new Date(t); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' às ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  var caixa = null, lista = null, ponto = null, vid = '', refD = null, novas = [], vistos = {}, carregou = false;
  function montar() {
    var st = D.createElement('style');
    st.appendChild(D.createTextNode(
      '#dm-ov{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483500;background:rgba(10,20,40,.6);display:flex;align-items:center;justify-content:center;padding:3vmin;font-family:"Segoe UI",Tahoma,sans-serif}' +
      '#dm-ov[hidden]{display:none}' +
      '#dm-card{background:#fff;color:#1a202c;border-radius:3vmin;width:640px;max-width:100%;max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 2vmin 6vmin rgba(0,0,0,.5)}' +
      '#dm-topo{display:flex;align-items:center;gap:2vmin;padding:2.4vmin 2.8vmin;color:#fff;background-color:#7f1d1d;background-image:linear-gradient(135deg,#a32020 0%,#5c0f0f 100%)}' +
      '#dm-topo b{display:block;font-size:3.4vmin}#dm-topo small{font-size:2.2vmin;opacity:.85}' +
      '#dm-lista{overflow-y:auto;padding:2.4vmin;background:#f4f7fb}' +
      '.dm-it{background:#fff;border:1px solid #e2e8f0;border-left:6px solid #a32020;border-radius:1.6vmin;padding:2vmin 2.4vmin;margin-bottom:1.6vmin}' +
      '.dm-it p{margin:0 0 1vmin;font-size:3vmin;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere}.dm-it small{color:#718096;font-size:2vmin}' +
      '#dm-acoes{padding:2vmin 2.4vmin;display:flex;justify-content:flex-end;border-top:1px solid #e2e8f0}' +
      '#dm-ponto{position:fixed;top:18px;left:18px;z-index:2147483400;width:34px;height:34px;padding:0;border-radius:50%;border:2px solid #eafff0;cursor:pointer;' +
      'background:#39ff14;color:#063b00;font:800 15px/30px "Segoe UI",Tahoma,sans-serif;text-align:center;box-shadow:0 0 10px #39ff14,0 0 22px #39ff14;' +
      '-webkit-animation:dmPisca 1s ease-in-out infinite;animation:dmPisca 1s ease-in-out infinite}' +
      '#dm-ponto[hidden]{display:none}' +
      '@-webkit-keyframes dmPisca{0%,100%{opacity:1;-webkit-transform:scale(1)}50%{opacity:.25;-webkit-transform:scale(.85)}}' +
      '@keyframes dmPisca{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.25;transform:scale(.85)}}' +
      '#dm-ok{border:0;border-radius:1.6vmin;padding:2vmin 4vmin;font-weight:800;font-size:2.8vmin;color:#fff;cursor:pointer;background-color:#2c5282;background-image:linear-gradient(135deg,#3567a3 0%,#1e3a66 100%)}'));
    D.head.appendChild(st);
    caixa = D.createElement('div'); caixa.id = 'dm-ov'; caixa.hidden = true;
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true');
    caixa.innerHTML = '<div id="dm-card"><div id="dm-topo"><span style="font-size:4.4vmin">&#128203;</span><div><b>Você tem uma demanda</b><small id="dm-sub">Enviada do seu celular</small></div></div>' +
      '<div id="dm-lista"></div><div id="dm-acoes"><button type="button" id="dm-ok">Ciente</button></div></div>';
    D.body.appendChild(caixa);
    // botãozinho verde neon piscando: avisa que há demanda; tocar abre a lista
    ponto = D.createElement('button'); ponto.id = 'dm-ponto'; ponto.type = 'button'; ponto.hidden = true;
    ponto.setAttribute('aria-label', 'Você tem demanda do seu celular');
    ponto.onclick = function () { if (novas.length) caixa.hidden = false; };
    D.body.appendChild(ponto);
    lista = D.getElementById('dm-lista');
    // tocar fora da caixa fecha sem marcar (o botãozinho continua piscando)
    caixa.onclick = function (e) { if (e.target === caixa) caixa.hidden = true; };
    D.getElementById('dm-ok').onclick = function () {
      var up = {};
      for (var i = 0; i < novas.length; i++) up[novas[i].id + '/lida'] = true;
      caixa.hidden = true; ponto.hidden = true;
      if (refD && novas.length) { try { refD.update(up); } catch (e) {} }
    };
  }
  function render() {
    if (!novas.length) { if (caixa) { caixa.hidden = true; ponto.hidden = true; } return; }
    if (!caixa) montar();
    var h = '';
    for (var i = 0; i < novas.length; i++) h += '<div class="dm-it"><p>' + esc(novas[i].texto) + '</p><small>' + quando(novas[i].em) + '</small></div>';
    lista.innerHTML = h;
    caixa.getElementsByTagName('b')[0].textContent = novas.length === 1 ? 'Você tem uma demanda' : 'Você tem ' + novas.length + ' demandas';
    D.getElementById('dm-sub').textContent = novas.length === 1 ? 'Lembrete: você tem 1 demanda enviada do seu celular' : 'Lembrete: você tem ' + novas.length + ' demandas enviadas do seu celular';
    ponto.textContent = novas.length > 9 ? '9+' : String(novas.length);
    ponto.hidden = false;   // a lista só abre quando o vereador toca no botãozinho
  }
  function seguir(novoVid) {
    if (novoVid === vid) return;
    if (refD) { try { refD.off(); } catch (e) {} refD = null; }
    vid = novoVid; novas = []; vistos = {}; carregou = false; render();
    if (!vid) return;
    refD = db.ref(RAIZ + '/demandas/' + vid);
    refD.on('value', function (s) {
      var a = [];
      s.forEach(function (c) { var v = c.val() || {}; if (!v.lida && v.texto) { v.id = c.key; a.push(v); } });
      a.sort(function (x, y) { return (x.em || 0) - (y.em || 0); });
      // demanda nova chegando → bip (o som só toca se o tablet já foi tocado alguma vez)
      var nova = false;
      for (var i = 0; i < a.length; i++) if (!vistos[a[i].id]) { vistos[a[i].id] = 1; if (carregou) nova = true; }
      carregou = true;
      novas = a; render();
      if (nova) { try { if (W.PldSom) PldSom.tocar('bip'); } catch (e) {} }
    });
  }
  function iniciar() {
    db.ref(RAIZ + '/votacao/aparelhos').on('value', function (s) {
      var ap = s.val() || {}, achou = '';
      for (var k in ap) if (ap.hasOwnProperty(k) && ap[k] && ap[k].dev === dev) { achou = k; break; }
      seguir(achou);
    });
  }
  if (D.body) iniciar(); else D.addEventListener('DOMContentLoaded', iniciar);
})();
