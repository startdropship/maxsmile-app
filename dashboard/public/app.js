'use strict';
// Signing in, moving between screens, and the Health and Handover screens.
const SCREENS = [['home', 'Overview', 'chart'], ['edit', 'Edit app', 'phone'], ['health', 'Health', 'heart'], ['handover', 'Handover', 'doc']];
let at = '';
const page = (title, lead, ...kids) => h('div', { class: 'page' }, h('h1', {}, title), h('p', { class: 'lead' }, lead), kids);

const screens = {
  home() {
    if (!S) return h('div', { class: 'loading' }, h('p', {}, 'Opening your dashboard…'));
    return overviewScreen();
  },
  edit() {
    if (!S) return h('div', { class: 'loading' }, h('p', {}, 'Reading your app’s settings from Shopify…'));
    return editor();
  },
  health() {
    const box = h('div', { class: 'checks' }, h('p', { class: 'say' }, 'Checking…'));
    const run = async (force) => {
      try {
        const r = await api('GET', '/api/health' + (force ? '?run=1' : ''));
        const L = Object.values(r.checks || {}), bad = L.filter((c) => c.state === 'bad').length;
        box.replaceChildren(
          h('div', { class: 'verdict ' + (bad ? 'bad' : 'ok') }, h('b', {}, bad ? `${bad} ${bad === 1 ? 'thing needs' : 'things need'} you` : 'The app is working'), h('span', {}, 'Checked ' + new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })), btn('Check now', () => { box.classList.add('again'); run(true).then(() => box.classList.remove('again')); })),
          h('ul', { class: 'chk' }, [...L].sort((a, b) => 'bad warn ok'.indexOf(a.state) - 'bad warn ok'.indexOf(b.state)).map((c) => h('li', { class: c.state }, h('i', {}, c.state === 'ok' ? 'Fine' : c.state === 'warn' ? 'Note' : 'Problem'), h('div', {}, c.msg, c.fix && h('small', {}, c.fix))))));
      } catch (e) { box.replaceChildren(h('p', { class: 'warn' }, e.message), btn('Try again', () => run(false))); }
    };
    run(false);
    return page('Health', 'The dashboard checks the app every 6 hours by itself. Anything wrong shows here first.', box);
  },
  handover: () => handoverScreen(),
};

function open(name) {
  at = SCREENS.some(([k]) => k === name) ? name : 'home';
  if (location.hash.slice(1) !== at) history.replaceState(null, '', '#' + at);
  document.body.className = document.body.classList.contains('dirty') ? 'dirty' : '';
  document.body.dataset.at = at;
  $('#nav').replaceChildren(...SCREENS.map(([k, l, i]) => h('a', { href: '#' + k, 'aria-current': k === at ? 'page' : null, onclick: (e) => { e.preventDefault(); open(k); } }, icon(i), l)), h('button', { type: 'button', class: 'out', onclick: signOut }, icon('out'), 'Sign out'));
  $('#main').replaceChildren(screens[at]());
  drawSave();
}
async function load() {
  try { S = await api('GET', '/api/state'); D = D || draftOf(S); if (at === 'edit' || at === 'home') open(at); } catch (e) {
    if (at === 'edit' || at === 'home') $('#main').replaceChildren(h('div', { class: 'page' }, h('h1', {}, 'Your store did not answer'), h('p', { class: 'warn' }, e.message), btn('Try again', () => { open(at); load(); }, 'main')));
  }
}
function showSignin() { $('#app').hidden = true; $('#signin').hidden = false; $('#pw').focus(); }
async function signOut() {
  if (document.body.classList.contains('dirty') && !confirm('Your changes are not live yet. Sign out and lose them?')) return;
  await api('POST', '/api/logout', {}).catch(() => {});
  S = D = null; showSignin();
}
$('#signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#signinMsg').textContent = '';
  try { await api('POST', '/api/login', { password: $('#pw').value }); $('#pw').value = ''; start(); } catch (err) { $('#signinMsg').textContent = err.message; }
});
function start() { $('#signin').hidden = true; $('#app').hidden = false; open(location.hash.slice(1)); if (!S) load(); }
api('GET', '/api/me').then((r) => (r.signedIn ? start() : showSignin())).catch(showSignin);
