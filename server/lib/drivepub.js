// Reads a Google Drive folder that is shared as "anyone with the link" (view only). No sign-in.
// With GOOGLE_API_KEY set it uses the Drive API; without it, Drive's public folder view page.
import { env } from './util.js';

const get = async (url, opt = {}) => {
  let last;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500 * i));
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(45e3), ...opt });
      if (r.ok) return r;
      last = new Error(`Google Drive answered ${r.status}`);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) { last = new Error(`Google Drive could not be reached (${e.name})`); }
  }
  throw last;
};

// Files in the folder: [{ id, name, modifiedTime? }]
export async function listFolder(folder) {
  if (!/^[\w-]{10,80}$/.test(folder)) throw new Error('odd folder id');
  const key = env('GOOGLE_API_KEY', false);
  if (key) {
    const q = `'${folder}' in parents and trashed = false`;
    const u = `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q, pageSize: '200', orderBy: 'modifiedTime desc', fields: 'files(id,name,modifiedTime)', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' })}`;
    return (await (await get(u, { headers: { 'x-goog-api-key': key } })).json()).files || [];
  }
  const html = await (await get(`https://drive.google.com/embeddedfolderview?id=${folder}`)).text();
  return parseFolderPage(html);
}

export function parseFolderPage(html) {
  const files = [];
  const re = /href="https:\/\/drive\.google\.com\/file\/d\/([\w-]+)[^"]*"[\s\S]*?flip-entry-title">([^<]+)</g;
  let m;
  while ((m = re.exec(html))) files.push({ id: m[1], name: m[2].replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim() });
  return files;
}

export async function download(id) {
  if (!/^[\w-]{10,80}$/.test(id)) throw new Error('odd file id');
  const key = env('GOOGLE_API_KEY', false);
  const r = key
    ? await get(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { 'x-goog-api-key': key } })
    : await get(`https://drive.google.com/uc?export=download&id=${id}`);
  const text = await r.text();
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error('Google Drive sent a web page instead of the file');
  return text;
}
