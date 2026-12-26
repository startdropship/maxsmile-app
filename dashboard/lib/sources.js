// What brought the visit that ended in an order, in plain names. Orders keep only 'source|medium|campaign|click'
// (see cameFrom in orders.js); the names are worked out here, so a better name also counts for older orders.
//
// One rule when a link says two things: its own tag (utm_source) wins over the ad click on it, because the tag was
// written by the shop. The chat helper on the website (engage_ai) is not where a visit came from, so there the click wins.
const NAMES = { google: 'Google Ads', meta: 'Facebook and Instagram', whatsapp: 'WhatsApp', email: 'Email', app: 'The app', chat: 'Chat helper on the website', chatgpt: 'ChatGPT', bing: 'Microsoft Ads', direct: 'No tag on the link', none: 'Not recorded' };
export function placeOf(u) {
  const [s, m, , k] = u.split('|');
  if (s === 'app') return 'app';
  if (/whats ?app|^wa$/.test(s + ' ' + m) || /^engage_360/.test(s)) return 'whatsapp';
  if (/e-?mail|klaviyo|mailchimp|newsletter/.test(s + ' ' + m)) return 'email';
  if (s && !/^engage_ai/.test(s)) {
    if (/face ?book|^fb|instagram|^ig|^meta/.test(s) || /^sr_facebook/.test(s)) return 'meta';
    if (/^google|^g-ad|adwords/.test(s)) return k === 'g' || /ad-ac|cpc|shopping|demand|performance|paid/.test(s + m) ? 'google' : 'Google search';
    if (/chatgpt|openai/.test(s)) return 'chatgpt';
    if (/bing|microsoft/.test(s)) return 'bing';
    return s;
  }
  return k === 'g' ? 'google' : k === 'f' ? 'meta' : k === 'b' ? 'bing' : s ? 'chat' : k === 'x' ? 'none' : 'direct';
}
// all: { 'source|medium|campaign|click': [orders, amount] }. named: { campaign number: the name the owner gave it }.
export function sources(all, named = {}) {
  const out = new Map();
  for (const [u, [n, sum]] of Object.entries(all)) {
    if (n <= 0) continue;
    const id = placeOf(u), camp = u.split('|')[2], src = u.split('|')[0];
    const p = out.get(id) || { id, name: NAMES[id] || id.replace(/^./, (c) => c.toUpperCase()), n: 0, sum: 0, camps: new Map() };
    p.n += n; p.sum += sum;
    const num = /^#\d+$/.test(camp) ? camp.slice(1) : '';
    const key = num || camp.toLowerCase(), c = p.camps.get(key) || { name: num ? named[num] || '' : camp.replace(/[_-]+/g, ' ').trim(), raw: num || (camp && camp + (/^g-ad-ac-(\d+)/.test(src) ? ` (Google Ads account ending ${src.match(/^g-ad-ac-(\d+)/)[1]})` : '')), num, n: 0, sum: 0 };
    c.n += n; c.sum += sum; p.camps.set(key, c); out.set(id, p);
  }
  const by = (a, b) => b.n - a.n || b.sum - a.sum || String(a.name || a.raw).localeCompare(String(b.name || b.raw));
  return [...out.values()].sort(by).map((p) => { const l = [...p.camps.values()].sort(by).map((c) => ({ ...c, sum: Math.round(c.sum) })); return { ...p, sum: Math.round(p.sum), camps: l.length === 1 && !l[0].raw ? [] : l.slice(0, 60) }; });
}
