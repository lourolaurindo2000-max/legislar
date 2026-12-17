/* Sorteio de Fala no tablet (ES5) — carregado no painel (dashboard.html).
   Quando o vereador é sorteado (fim da contagem), o tablet DELE pergunta se ele quer falar:
   "Sim, vou falar" / "Não vou falar". A resposta vai para legislar/sorteioFala/estado/respostas/{índice}
   e aparece na tela do Sorteio (notebook e telão): "Vai falar" / "Não irá falar".
   O tablet é do vereador pelo mesmo vínculo da Votação (legislar/votacao/aparelhos + vp_dev).
   Só tablets/celulares; notebook e Smart TV não mudam. */
(function () {
  var ehTablet = false;
  try {
    ehTablet = navigator.maxTouchPoints > 0 && (!matchMedia('(any-pointer: fine)').matches || matchMedia('(pointer: coarse)').matches || /Android|iPad|iPhone|Mobile/i.test(navigator.userAgent || '')) && window.self === window.top;
  } catch (e) { ehTablet = false; }
  if (/SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|HbbTV|BRAVIA|SonyDTV|\bAFT[A-Z]|GoogleTV|Google TV|Android ?TV|CrKey|Roku|VIDAA|NETTV|Viera|AQUOS|Opera TV|LG Browser|Large Screen|PhilipsTV|Hisense.*TV|TV Safari/i.test(navigator.userAgent || '')) ehTablet = false;
  if (!ehTablet) return;

  // índice do vereador no Sorteio (sistema_sorteio.html) → id do vínculo do tablet (Votação)
  var IDX_VID = ['v8', 'v7', 'v3', 'v2', 'v6', 'v9', 'v5', 'v4', 'v1'];
  var NOMES = ['José Lindomar', 'Sylas Souza', 'Lucas Cavalcante', 'Dilson Junior', 'Rogério Gotádo', 'Wilson Freitas', 'Nilza Damasceno', 'Marilene Santos', 'Jackson Costa'];
  var VALIDADE = 30 * 60 * 1000;   // pergunta só sobre um sorteio de até 30 min atrás

  var db = null, offset = 0, estado = null, meuVid = null, dev = null, caixa = null, aberta = '', espera = null, enviando = false;
  try { dev = localStorage.getItem('vp_dev'); } catch (e) {}
  function agora() { return new Date().getTime() + offset; }
  function limpar(a) { var r = []; if (a) for (var i = 0; i < a.length; i++) if (a[i] !== null && a[i] !== undefined) r.push(a[i]); return r; }

  function montar() {
    var st = document.createElement('style');
    st.appendChild(document.createTextNode(
      '#sf-perg{position:fixed;left:0;top:0;right:0;bottom:0;z-index:99995;display:none;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;' +
      'background:#0a1022;background:radial-gradient(1000px 600px at 50% -10%,rgba(230,185,85,.22),transparent 60%),#0a1022;color:#fff;' +
      'font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;text-align:center}' +
      '#sf-perg.sf-on{display:flex}' +
      '#sf-perg .sf-box{width:100%;max-width:640px}' +
      '#sf-perg .sf-tag{display:inline-block;padding:7px 16px;border-radius:999px;font-size:15px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;border:1px solid rgba(230,185,85,.55);color:#e6b955;background:rgba(230,185,85,.08)}' +
      '#sf-perg h2{font-size:34px;font-weight:800;margin:22px 0 8px;line-height:1.2}' +
      '#sf-perg p{font-size:21px;color:#c9d2ea;margin:0 0 30px}' +
      '#sf-perg button{display:block;width:100%;border:0;border-radius:18px;padding:22px 16px;font-size:24px;font-weight:800;font-family:inherit;margin:0 0 16px;cursor:pointer}' +
      '#sf-perg .sf-sim{background:#16a34a;color:#fff}#sf-perg .sf-nao{background:#dc2626;color:#fff}' +
      '#sf-perg button:disabled{opacity:.6}' +
      '#sf-perg .sf-ok{font-size:26px;font-weight:800;margin-top:24px}' +
      '#sf-perg .sf-erro{color:#fca5a5;font-size:17px;min-height:22px}'));
    document.head.appendChild(st);
    caixa = document.createElement('div'); caixa.id = 'sf-perg';
    document.body.appendChild(caixa);
    caixa.addEventListener('click', function (e) {
      var t = e.target, r = t && t.getAttribute && t.getAttribute('data-r');
      if (r && !enviando) {
        // som do botão (js/sons.js): verde = bip curto; vermelho = duas notas graves (outro som)
        try { if (window.PldSom) { PldSom.destravar(); PldSom.tocar(r === 'sim' ? 'bip' : 'reprova'); } } catch (er) {}
        responder(r);
      }
    });
  }

  function fechar() { aberta = ''; if (caixa) caixa.className = ''; }

  function perguntar(idx, chave) {
    if (!caixa) montar();
    if (aberta === chave) return;
    aberta = chave; enviando = false;
    caixa.innerHTML = '<div class="sf-box"><span class="sf-tag">Sorteio de Fala</span>' +
      '<h2>' + NOMES[idx] + ', você foi sorteado(a)!</h2>' +
      '<p>Deseja fazer uso da palavra?</p>' +
      '<button type="button" class="sf-sim" data-r="sim">&#10004; Sim, vou falar</button>' +
      '<button type="button" class="sf-nao" data-r="nao">&#10006; Não vou falar</button>' +
      '<div class="sf-erro" id="sfErro"></div></div>';
    caixa.className = 'sf-on';
    try { if (navigator.vibrate) navigator.vibrate(300); } catch (e) {}
  }

  function responder(r) {
    if (enviando || !estado || !aberta) return;
    var fimVisto = estado.fim, s = limpar(estado.sorteados), idx = s[s.length - 1];
    enviando = true;
    var bs = caixa.getElementsByTagName('button'); for (var i = 0; i < bs.length; i++) bs[i].disabled = true;
    // grava só se ainda for o mesmo sorteio (não cria resposta num sorteio que já mudou)
    db.ref('legislar/sorteioFala/estado').transaction(function (cur) {
      if (!cur || cur.fim !== fimVisto) return;
      var u = limpar(cur.sorteados);
      if (u[u.length - 1] !== idx) return;
      cur.respostas = cur.respostas || {};
      cur.respostas[idx] = { r: r, em: agora() };
      return cur;
    }, function (err, ok) {
      if (err || !ok) {
        enviando = false;
        for (var j = 0; j < bs.length; j++) bs[j].disabled = false;
        var e = document.getElementById('sfErro');
        if (e) e.textContent = err ? 'Sem internet. Toque de novo.' : 'Este sorteio já terminou.';
        if (!err) setTimeout(fechar, 2000);
        return;
      }
      caixa.innerHTML = '<div class="sf-box"><span class="sf-tag">Sorteio de Fala</span>' +
        '<div class="sf-ok">' + (r === 'sim' ? '&#10004; Resposta enviada: você vai falar.' : '&#10004; Resposta enviada: você não vai falar.') + '</div>' +
        '<p style="margin-top:12px">A resposta já aparece no telão.</p></div>';
      setTimeout(fechar, 2500);
    }, false);
  }

  function avaliar() {
    clearTimeout(espera);
    if (!estado || !meuVid || !estado.fim) { if (!enviando) fechar(); return; }
    var s = limpar(estado.sorteados);
    if (!s.length) { if (!enviando) fechar(); return; }
    var idx = s[s.length - 1], t = agora();
    if (IDX_VID[idx] !== meuVid) { if (!enviando) fechar(); return; }
    if (estado.inicio && estado.fim < estado.inicio) { fechar(); return; }   // sorteio de outra sessão
    if (t - estado.fim > VALIDADE) { fechar(); return; }
    if (t < estado.fim) { espera = setTimeout(avaliar, estado.fim - t + 200); return; }   // ainda na contagem: pergunta no fim
    var resp = estado.respostas && estado.respostas[idx];
    if (resp && resp.r) { if (!enviando) fechar(); return; }   // já respondeu
    perguntar(idx, idx + '|' + estado.fim);
  }

  var tentativas = 0;
  function iniciar() {
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) {
      if (++tentativas < 120) setTimeout(iniciar, 500);
      return;
    }
    try { db = firebase.database(); } catch (e) { return; }
    db.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
    db.ref('legislar/votacao/aparelhos').on('value', function (s) {
      var a = s.val() || {}; meuVid = null;
      try { dev = localStorage.getItem('vp_dev'); } catch (e) {}
      for (var k in a) if (a.hasOwnProperty(k) && a[k] && dev && a[k].dev === dev) meuVid = k;
      avaliar();
    });
    db.ref('legislar/sorteioFala/estado').on('value', function (s) { estado = s.val(); avaliar(); });
  }
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
})();
