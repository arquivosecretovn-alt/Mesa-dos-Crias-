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
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function load(k) {
  if (!on) return null;
  if (FILE) { const v = readF()[k]; return v === undefined ? null : v; }
  try {
    const r = await fetch(`${URL}/rest/v1/kv?k=eq.${encodeURIComponent(k)}&select=v`, { headers });
    if (!r.ok) { console.warn('[db] load', k, r.status, (await r.text()).slice(0, 80)); state.fail++; return null; }
    const rows = await r.json();
    return rows[0] ? rows[0].v : null;
  } catch (e) { console.warn('[db] load', k, e.message); state.fail++; return null; }
}
// se o banco não respondeu ao ligar, NADA é gravado até ele voltar e tudo ser recarregado
// (senão o servidor gravaria listas vazias por cima das carreiras, placares e amigos de verdade)
const state = { fail: 0, ready: false };

// grava com atraso (junta várias mudanças numa só ida ao banco)
const pending = new Map();
let timer = null;
function save(k, fn) {
  if (!on || !state.ready) return;
  pending.set(k, fn);
  if (!timer) timer = setTimeout(flush, 5000);
}
async function flush() {
  timer = null;
  const jobs = [...pending.entries()];
  pending.clear();
  if (FILE) { const all = readF(); for (const [k, fn] of jobs) all[k] = typeof fn === 'function' ? fn() : fn; fs.writeFileSync(FILE, JSON.stringify(all)); return; }
  for (const [k, fn] of jobs) {
    try {
      const v = typeof fn === 'function' ? fn() : fn;
      const r = await fetch(`${URL}/rest/v1/kv?on_conflict=k`, {
        method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ k, v, updated_at: new Date().toISOString() })
      });
      if (!r.ok) console.warn('[db] save', k, r.status, await r.text());
    } catch (e) { console.warn('[db] save', k, e.message); }
  }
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

module.exports = { on, load, save, flush, futIndex, state };
