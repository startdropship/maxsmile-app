'use strict';
// The Handover screen: read the file, hand it on, add to it, and find any older copy.
// A small Markdown reader. Text goes in as text, never as HTML.
function inline(t) {
  return t.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((x) => (x.startsWith('`') && x.length > 2 ? h('code', {}, x.slice(1, -1)) : x.startsWith('**') && x.length > 4 ? h('b', {}, x.slice(2, -2)) : x));
}
function md(text) {
  const L = text.replace(/<!--.*?-->/g, '').split('\n'), out = [], item = /^(\s*)(-|\d+[a-z]?\.) +(.*)$/;
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  for (let i = 0; i < L.length;) {
    const l = L[i]; let m;
    if (!l.trim() || /^---+$/.test(l.trim())) { i++; continue; }
    if (/^```/.test(l)) { const c = []; i++; while (i < L.length && !/^```/.test(L[i])) c.push(L[i++]); i++; out.push(h('pre', {}, c.join('\n'))); continue; }
    if ((m = /^(#{1,4}) (.*)$/.exec(l))) { out.push(h(m[1].length < 3 ? 'h2' : 'h3', {}, inline(m[2]))); i++; continue; }
    if (/^\|/.test(l)) {
      const r = []; while (i < L.length && /^\|/.test(L[i])) r.push(L[i++]);
      const heads = cells(r[0]);
      out.push(h('div', { class: 'tw', tabindex: 0 }, h('table', {}, h('thead', {}, h('tr', {}, heads.map((c) => h('th', {}, inline(c))))), h('tbody', {}, r.slice(2).map((x) => h('tr', {}, cells(x).map((c, k) => h('td', { 'data-l': k ? heads[k] : null }, inline(c)))))))));
      continue;
    }
    if ((m = item.exec(l))) {
      const pad = m[1].length, num = m[2] !== '-', list = h(num ? 'ol' : 'ul', {});
      while (i < L.length && (m = item.exec(L[i])) && m[1].length === pad && (m[2] !== '-') === num) {
        const kid = [m[3]]; let gap = false; i++;
        for (; i < L.length; i++) {
          if (!L[i].trim()) { gap = true; continue; }
          const n = /^\s*/.exec(L[i])[0].length;
          if (n <= pad) break;
          if (gap) kid.push(''); gap = false; kid.push(L[i]);
        }
        const first = kid.findIndex((x, k) => k && (item.test(x) || !x)), head = kid.slice(0, first < 0 ? kid.length : first).map((x) => x.trim()).join(' ');
        list.append(h('li', num ? { value: parseInt(m[2], 10) } : {}, inline(head), first < 0 ? '' : md(kid.slice(first).join('\n'))));
      }
      out.push(list); continue;
    }
    const p = []; while (i < L.length && L[i].trim() && !/^(#|\||```)/.test(L[i]) && (!p.length || !item.test(L[i]))) p.push(L[i++].trim());
    out.push(h('p', {}, inline(p.join(' '))));
  }
  return out;
}
function handoverScreen() {
  const top = h('div', {}, h('p', { class: 'say' }, 'Loading…')), send = h('div', {}), read = h('div', {}), add = h('div', {}), old = h('div', {}), out = h('div', {});
  const day = (d, more = {}) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', ...more });
  const file = h('input', { type: 'file', accept: '.md,text/markdown,text/plain', class: 'hide', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const t = await f.text(); e.target.value = '';
    try {
      const { diff } = await api('POST', '/api/handover/preview', { text: t }), lost = diff.lostEntries.length + diff.lostHeads.length;
      out.replaceChildren(h('p', { class: 'say' }, `The new file adds ${diff.added} lines and takes out ${diff.removed}.`),
        lost ? h('div', { class: 'warn' }, h('p', {}, 'Stop: this file leaves out parts of the story. Entries are added, never taken out.'), h('ul', { class: 'lost' }, [...diff.lostHeads.map((x) => x.replace(/^#+ /, 'Part: ')), ...diff.lostEntries.map((x) => x.replace(/^[-|] ?/, '') + '…')].slice(0, 8).map((x) => h('li', {}, x))), lost > 8 && h('p', {}, `And ${lost - 8} more.`)) : h('p', { class: 'say' }, 'Every older entry is still in it.'),
        h('div', { class: 'acts' }, btn(lost ? 'Use it anyway' : 'Use this file', async () => { try { await api('POST', '/api/handover', { text: t, confirm: true }); toast('The new file is in place. The older copy is kept.'); out.replaceChildren(); load(); } catch (er) { toast(er.message, true); } }, lost ? '' : 'main'), btn('Cancel', () => out.replaceChildren())));
    } catch (er) { out.replaceChildren(h('p', { class: 'warn' }, er.message)); }
  } });
  const load = async () => {
    try {
      const r = await api('GET', '/api/handover/info');
      if (!r.exists) return top.replaceChildren(h('p', { class: 'say' }, 'No file here yet.'), h('div', { class: 'acts' }, btn('Upload the file', () => file.click(), 'main')), file, out);
      const res = await fetch('/api/handover', { credentials: 'same-origin' }); if (!res.ok) throw new Error('The file could not be read. Try again.');
      const t = await res.text(), msg = (/<!-- message:start -->\s*([\s\S]*?)\s*<!-- message:end -->/.exec(t) || [])[1];
      top.replaceChildren(h('p', { class: 'say' }, `Last changed on ${day(r.updated)}. `, r.older.length ? `${r.older.length} older ${r.older.length === 1 ? 'copy is' : 'copies are'} kept.` : 'Older copies are kept from the next change on.'),
        h('ol', { class: 'steps' },
          h('li', {}, h('b', {}, 'Download the file.'), h('p', {}, 'It has the whole story: what was built, why, how, what works and what does not.'), h('a', { class: 'btn main', href: '/api/handover', download: 'HANDOVER.md' }, 'Download the file')),
          msg && h('li', {}, h('b', {}, 'Copy the message.'), h('p', {}, 'It tells the new engineer or AI what to read first and what not to touch.'), btn('Copy the message', async (e) => { try { await navigator.clipboard.writeText(msg); toast('Message copied'); } catch { const d = e.target.closest('li').querySelector('details'); d.open = true; toast('Copy it from the box below', true); } }, 'main'), h('details', {}, h('summary', {}, 'See the message'), h('div', { class: 'msg' }, msg))),
          h('li', {}, h('b', {}, 'Send both to them.'), h('p', {}, 'Never send a password or a key. Invite them to each service instead.'))));
      const secs = t.split(/^(?=## )/m), nice = (x) => /^## (.*)/.exec(x)[1];
      read.replaceChildren(h('h2', {}, 'Read it here'), h('div', { class: 'doc' }, secs.filter((x) => x.startsWith('## ')).map((x) => { const d = h('details', { ontoggle: () => { if (d.open && d.childElementCount < 2) d.append(h('div', { class: 'md' }, md(x.replace(/^## .*\n/, '')))); } }, h('summary', {}, nice(x))); return d; })));
      const f = {}, big = (k, label, hint) => h('label', { class: 'f' }, h('span', {}, label), h('textarea', { rows: 2, placeholder: hint || null, oninput: (e) => { f[k] = e.target.value; } }));
      add.replaceChildren(h('h2', {}, 'Add what was done'), h('p', { class: 'say' }, 'For whoever changed something, a person or an AI. It goes on top of the log with today’s date. Nothing older is touched.'),
        h('details', {}, h('summary', {}, 'Write an entry'), h('form', { class: 'entry', onsubmit: async (e) => { e.preventDefault(); try { await api('POST', '/api/handover/entry', f); toast('Added to the log'); load(); } catch (er) { toast(er.message, true); } } }, field('Your name', text('', (v) => { f.who = v; })), big('what', 'What did you change?'), big('why', 'Why, and how?'), big('checked', 'How did you check it?', 'Say “not checked” if you did not.'), big('open', 'What is left?'), h('button', { class: 'btn main' }, 'Add to the log'))));
      old.replaceChildren(h('h2', {}, 'Newer file and older copies'), h('p', { class: 'say' }, 'When someone gives you a newer file, upload it here. You see what it changes before it is used.'), h('div', { class: 'acts' }, btn('Upload a newer file', () => file.click())), file, out,
        r.older.length ? h('details', {}, h('summary', {}, `Older copies (${r.older.length})`), h('ul', { class: 'olds' }, r.older.map((n) => h('li', {}, h('a', { href: '/api/handover/older/' + n, download: 'HANDOVER-' + n }, day(n.replace(/T(\d+)-(\d+)-(\d+)-(\d+)Z\.md$/, 'T$1:$2:$3.$4Z'), { hour: 'numeric', minute: '2-digit' })))))) : '');
    } catch (e) { top.replaceChildren(h('p', { class: 'warn' }, e.message), btn('Try again', load)); }
  };
  load();
  return h('div', { class: 'page hand' }, h('h1', {}, 'Handover'), h('p', { class: 'lead' }, 'Everything a new engineer or AI needs to take over the app, in one file.'), top, read, add, old);
}
