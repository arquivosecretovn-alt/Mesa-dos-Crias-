// Banco grátis (Supabase) para o que não pode sumir quando o servidor do Render reinicia:
// placar, amigos, liga da semana e partidas salvas. Sem SUPABASE_URL/SUPABASE_KEY, tudo fica só na memória (como antes).
// Tabela no Supabase (SQL Editor):
//   create table if not exists kv (k text primary key, v jsonb not null, updated_at timestamptz default now());
const URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_KEY || '';
const FILE = !(URL && KEY) && process.env.DB_FILE; // só para testes no computador: guarda num arquivo .json
const on = !!(URL && KEY) || !!FILE;
const fs = require('fs');
const readF = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
// v133: o mundo da carreira (~3 MB) estourava o statement timeout do Supabase (erro 57014) e a gravação era perdida.
// Agora carreiras ('fut:' e 'futbk:') vão compactadas (gzip + base64, ~10x menor), com o resumo ao lado para a lista de carreiras.
const zlib = require('zlib');
const packable = k => /^fut(bk)?:/.test(k);
// v238: fotografia da carreira pronta para gravar; a compactação roda fora da linha principal (antes parava o servidor grátis por segundos)
class World { constructor(W) { this.raw = JSON.stringify(W); this.meta = { name: W.name, season: W.season, round: W.round, owner: W.owner, created: W.created, managers: { ...W.managers } }; this.z = null; } }
const world = W => new World(W);
const gz = raw => new Promise((ok, no) => zlib.gzip(raw, { level: 6 }, (e, b) => (e ? no(e) : ok(b.toString('base64')))));
async function packA(k, v) {
  if (!(v instanceof World)) return pack(k, v);
  if (v.raw.length < 200000) return JSON.parse(v.raw);
  if (!v.z) v.z = gz(v.raw);
  return { z: 1, d: await v.z, ...v.meta };
}
function pack(k, v) {
  if (!packable(k) || !v || typeof v !== 'object' || v.deleted) return v;
  const raw = JSON.stringify(v); if (raw.length < 200000) return v;
  return { z: 1, d: zlib.gzipSync(raw, { level: 6 }).toString('base64'), name: v.name, season: v.season, round: v.round, owner: v.owner, created: v.created, managers: v.managers };
}
function unpack(v) { if (v && v.z === 1 && typeof v.d === 'string') { try { return JSON.parse(zlib.gunzipSync(Buffer.from(v.d, 'base64')).toString('utf8')); } catch (e) { console.warn('[db] unpack', e.message); return null; } } return v; }
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function load(k) {
  if (!on) return null;
  if (FILE) { const v = readF()[k]; return v === undefined ? null : unpack(v); }
  try {
    const r = await fetch(`${URL}/rest/v1/kv?k=eq.${encodeURIComponent(k)}&select=v`, { headers });
    if (!r.ok) { console.warn('[db] load', k, r.status, (await r.text()).slice(0, 80)); state.fail++; return null; }
    const rows = await r.json();
    return rows[0] ? unpack(rows[0].v) : null;
  } catch (e) { console.warn('[db] load', k, e.message); state.fail++; return null; }
}
// se o banco não respondeu ao ligar, NADA é gravado até ele voltar e tudo ser recarregado
// (senão o servidor gravaria listas vazias por cima das carreiras, placares e amigos de verdade)
const state = { fail: 0, ready: false };

// grava com atraso (junta várias mudanças numa só ida ao banco)
// v132: gravação que falha (522, timeout, IO esgotado do Supabase) NÃO é mais descartada: volta para a fila e tenta de novo com espera maior.
// Antes ela sumia em silêncio e, no próximo reinício/deploy, a carreira voltava para a última gravação que tinha dado certo (rodadas perdidas).
const pending = new Map();
const unsaved = new Set(); // chaves com gravação na fila ou que falhou
let timer = null, backoff = 5000;
function save(k, fn) {
  if (!on || !state.ready) return;
  pending.set(k, fn); unsaved.add(k);
  if (!timer) timer = setTimeout(flush, backoff);
}
async function flush() {
  timer = null;
  const jobs = [...pending.entries()];
  pending.clear();
  if (FILE) { const vs = []; for (const [k, fn] of jobs) vs.push([k, await packA(k, typeof fn === 'function' ? fn() : fn)]); const all = readF(); for (const [k, v] of vs) { all[k] = v; unsaved.delete(k); } fs.writeFileSync(FILE, JSON.stringify(all)); return; }
  let failed = 0;
  for (const [k, fn] of jobs) {
    try {
      const v = await packA(k, typeof fn === 'function' ? fn() : fn);
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 30000);
      let r; try { r = await fetch(`${URL}/rest/v1/kv?on_conflict=k`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ k, v, updated_at: new Date().toISOString() }), signal: ac.signal }); } finally { clearTimeout(to); }
      if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 120));
      if (!pending.has(k)) unsaved.delete(k);
    } catch (e) { failed++; console.warn('[db] save FALHOU', k, e.message, '- vai tentar de novo'); if (!pending.has(k)) pending.set(k, fn); }
  }
  if (failed) { backoff = Math.min(120000, backoff * 2); } else backoff = 5000;
  if (pending.size && !timer) timer = setTimeout(flush, failed ? backoff : 5000);
}

// lista resumida das carreiras gravadas (sem baixar o mundo inteiro): usada para reconstruir a futlist se ela sumir
async function futIndex() {
  if (!on) return [];
  if (FILE) return Object.entries(readF()).filter(([k]) => k.startsWith('fut:')).map(([k, v]) => ({ k, name: v.name, season: v.season, round: v.round, owner: v.owner, created: v.created, managers: v.managers, deleted: v.deleted, mgrInfo: v.mgrInfo && Object.fromEntries(Object.entries(v.mgrInfo).map(([p, x]) => [p, { name: x.name }])) }));
  try {
    const sel = 'k,updated_at,name:v->>name,season:v->season,round:v->round,owner:v->>owner,created:v->created,managers:v->managers,deleted:v->deleted';
    const r = await fetch(`${URL}/rest/v1/kv?k=like.fut%3A*&select=${encodeURIComponent(sel)}`, { headers });
    if (!r.ok) { console.warn('[db] futIndex', r.status, await r.text()); return null; }
    return await r.json();
  } catch (e) { console.warn('[db] futIndex', e.message); return null; }
}

module.exports = { on, world, load, save, flush, futIndex, state, unsaved };
