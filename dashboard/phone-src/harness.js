// Dashboard preview of the app's own shop page. build.mjs puts it at the end of the page's own script,
// only for the dashboard. It talks to the dashboard (the parent frame) and never to the store with a write.
(function () {
  var say = function (o) { try { parent.postMessage(Object.assign({ ms: 1 }, o), location.origin === 'null' ? '*' : location.origin); } catch (e) {} };
  var mode = 'edit', picked = '', last = '', lastBlocks = '', T = 0;
  for (var k in HS) (function (k) {
    var f = HS[k]; if (typeof f !== 'function') return;
    HS[k] = function () { var h = f.apply(this, arguments); return '<i hidden data-hs="' + k + '"></i>' + (h || ''); };
  })(k);
  S.cart = { juicer: 1, inflator: 1 }; S.pin = '110017'; S.pinOk = 1; S.rv = ['moonlamp', 'juicer', 'inflator', 'mug', 'crystal'];
  window.__msHold = true;
  var body = function () { return document.querySelector('.screen .body'); };
  var txt = function (el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  var pics = function (els, n) {
    var out = [];
    els.forEach(function (e) { (e.tagName === 'IMG' ? [e] : [].slice.call(e.querySelectorAll('img'))).forEach(function (i) { var s = i.currentSrc || i.src; if (s && !/^data:/.test(s) && !/\/pay\/|logo/.test(s) && out.indexOf(s) < 0 && out.length < n) out.push(s); }); });
    return out;
  };
  function scan() {
    var b = body(), list = []; if (!b || S.scr !== 'home') return null;
    var add = function (id, key, els, title, more) {
      els = els.filter(Boolean); els.forEach(function (e) { e.setAttribute('data-bk', id); });
      list.push(Object.assign({ id: id, key: key, title: title, imgs: pics(els, 4), empty: !els.length }, more || {}));
    };
    var strip = b.querySelector('.appStrip');
    if (strip) add('strip', 'strip', [strip], txt(strip));
    [].slice.call(b.querySelectorAll('i[data-hs]')).forEach(function (m) {
      var key = m.getAttribute('data-hs'), els = [], e = m.nextElementSibling;
      while (e && !e.hasAttribute('data-hs') && !e.classList.contains('trust')) { if (e.tagName !== 'STYLE' && e.tagName !== 'SCRIPT' && !(e.tagName === 'SVG' || e.tagName === 'svg')) els.push(e); e = e.nextElementSibling; }
      if (key === 'cats') {
        var ic = els.filter(function (x) { return x.classList.contains('cats'); });
        add('cats', 'cats', ic, 'Category pictures', { cats: ic.length ? [].slice.call(ic[0].querySelectorAll('[data-cat]')).map(function (c) { return { id: c.getAttribute('data-cat'), n: txt(c), img: pics([c], 1)[0] || '' }; }) : [] });
        var rest = els.filter(function (x) { return ic.indexOf(x) < 0; });
        if (rest.length) add('season', 'cats', rest, txt(rest[0].querySelector('h2,h3,h4,.crT,b')) || 'Season picks');
        return;
      }
      if (key === 'hero') {
        var all = true; try { all = curTheme() === 'default'; } catch (e) {} // only the All tab has the two rows the team picks
        var bns = b.querySelector('#bns');
        if (bns) {
          [].slice.call(bns.children).forEach(function (c, i) {
            var own = c.hasAttribute('data-sbn'), h = c.querySelector('h3'), p = c.querySelector('p'), cta = c.querySelector('.cta');
            var pk = [].slice.call(c.querySelectorAll('img')).map(function (im) { var s = im.getAttribute('src'); for (var q in P) if (__R('img/' + q + '.jpg') === s || (typeof img === 'function' && img(q) === s)) return q; return ''; }).filter(Boolean);
            c.setAttribute('data-bk', 'bn:' + i);
            list.push({ id: 'bn:' + i, key: 'hero', bn: true, own: own, bid: own ? ((window.__bnL || [])[+c.getAttribute('data-sbn')] || {}).id || '' : '', title: txt(h) || txt(p) || 'Picture banner', sub: h ? txt(p) : '', cta: txt(cta), imgs: pics([c], 3), handles: pk.map(function (q) { return (window.__VID && __VID[q] && __VID[q].h) || P[q].h || ''; }), bg: getComputedStyle(c).backgroundImage, link: c.getAttribute('data-p') || c.getAttribute('data-go') || c.getAttribute('data-cat') || '' });
          });
        }
        els.filter(function (x) { return x.id !== 'bns' && !x.classList.contains('dots') && x.querySelector('h4'); }).forEach(function (x, i) { add((all ? 'row:' : 'x:') + i, 'hero', [x], txt(x.querySelector('h4'))); });
        return;
      }
      var hs = els.map(function (x) { return txt(x.querySelector('h4')) || ''; }).filter(Boolean);
      add('s:' + key, key, els, hs[0] || txt(els[0] && els[0].querySelector('b,h3')) || '', { all: hs });
    });
    return list;
  }
  function tint() {
    var t = ''; try { t = curTheme(); } catch (e) {}
    var p = TH[t] && TH[t].pal, sb = document.getElementById('sb'); if (sb) sb.className = p ? 'w' : '';
    var A = ''; try { A = window.__SET && __SET.ov && __SET.ov.k ? __SET.ov.k : autoTheme(simNow()); } catch (e) {}
    var s = t + S.scr + A; if (s === last) return; last = s;
    say({ k: 'theme', t: t, n: !t || t === 'default' ? '' : (TH[t] && TH[t].n) || '', c: p ? p[0] : '', scr: S.scr, auto: A, autoN: (TH[A] && TH[A].n) || '' });
  }
  function mark() {
    document.querySelectorAll('.msPick').forEach(function (e) { e.classList.remove('msPick'); });
    if (picked && mode === 'edit') document.querySelectorAll('[data-bk="' + picked + '"]').forEach(function (e) { e.classList.add('msPick'); });
  }
  function report() {
    var l = scan(); if (!l) return; mark();
    var j = JSON.stringify(l); if (j === lastBlocks) return; lastBlocks = j; say({ k: 'blocks', list: l });
  }
  var later = function () { clearTimeout(T); T = setTimeout(report, 60); };
  var R = window.render;
  render = window.render = function () { var r = R.apply(this, arguments); tint(); later(); return r; };
  new MutationObserver(later).observe(document.getElementById('app'), { childList: true, subtree: true });
  // Keep the picked thing in view while the page redraws, until the person scrolls the phone.
  var hold = 0; ['wheel', 'touchmove', 'pointerdown'].forEach(function (n) { addEventListener(n, function () { hold = 0; }, { passive: true, capture: true }); });
  setInterval(function () { if (hold && Date.now() < hold && picked && mode === 'edit' && S.scr === 'home') look(picked, true); }, 350);
  function look(id, still) {
    var b = body(); if (!b) return; if (id === 'top') { b.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    var el = b.querySelector('[data-bk="' + id + '"]'); if (!el) return;
    if (id.indexOf('bn:') === 0) { var bns = document.getElementById('bns'); var to = Math.max(0, Math.min(bns.scrollWidth - bns.clientWidth, el.offsetLeft - (bns.clientWidth - el.offsetWidth) / 2)); if (Math.abs(bns.scrollLeft - to) > 12) bns.scrollTo({ left: to, behavior: still ? 'auto' : 'smooth' }); el = bns; }
    var z = window.__ZOOMF || 0.9, br = b.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top > br.top + 90 && r.bottom < br.bottom - 90) return;
    b.scrollTo({ top: b.scrollTop + (r.top - br.top) / z - 130, behavior: still ? 'auto' : 'smooth' });
  }
  // In edit mode a tap picks the thing instead of opening it. Swiping and scrolling stay normal.
  document.addEventListener('click', function (e) {
    if (mode !== 'edit') return;
    var t = e.target.closest && e.target.closest('[data-bk]');
    if (S.scr !== 'home' || !e.target.closest('.screen')) return;
    if (e.target.closest('[data-htab]')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (t) { picked = t.getAttribute('data-bk'); mark(); if (picked.indexOf('bn:') === 0) look(picked); say({ k: 'pick', id: picked }); }
  }, true);
  addEventListener('message', function (e) {
    if (e.source !== parent) return; var d = e.data; if (!d || d.ms !== 2) return;
    try {
      if (d.mode) { mode = d.mode; window.__msHold = mode === 'edit'; document.documentElement.classList.toggle('msEdit', mode === 'edit'); mark(); }
      if (d.set) __applySet(d.set);
      if (d.scr === 'prod' && !S.prod) S.prod = 'juicer';
      if (d.scr) { if (d.scr === 'home') S.htab = undefined; if (S.scr !== d.scr || d.scr === 'home') go(d.scr, false); }
      if (d.tab && S.htab !== d.tab) { S.htab = d.tab; if (S.scr !== 'home') go('home', false); else render(true); }
      if ('pick' in d) { hold = d.pick ? Date.now() + 2500 : 0; picked = d.pick || ''; mark(); if (picked) setTimeout(function () { look(picked); }, d.set || d.scr ? 160 : 0); }
      if (d.look) setTimeout(function () { look(d.look); }, d.set || d.scr ? 160 : 0);
    } catch (x) { console.error(x); }
  });
  document.documentElement.classList.add('msEdit');
  render(true); tint();
  say({ k: 'ready', themes: Object.keys(TH).map(function (k) { return [k, TH[k].n || '', TH[k].pal ? TH[k].pal[0] : '#ca0914']; }) });
})();
