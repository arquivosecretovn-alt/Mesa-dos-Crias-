// Banco grátis (Supabase) para o que não pode sumir quando o servidor do Render reinicia:
// placar, amigos, liga da semana e partidas salvas. Sem SUPABASE_URL/SUPABASE_KEY, tudo fica só na memória (como antes).
// Tabela no Supabase (SQL Editor):
//   create table if not exists kv (k text primary key, v jsonb not null, updated_at timestamptz default now());
const URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_KEY || '';
const on = !!(URL && KEY);
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function load(k) {
  if (!on) return null;
  try {
    const r = await fetch(`${URL}/rest/v1/kv?k=eq.${encodeURIComponent(k)}&select=v`, { headers });
    if (!r.ok) { console.warn('[db] load', k, r.status, await r.text()); return null; }
    const rows = await r.json();
    return rows[0] ? rows[0].v : null;
  } catch (e) { console.warn('[db] load', k, e.message); return null; }
}

// grava com atraso (junta várias mudanças numa só ida ao banco)
const pending = new Map();
let timer = null;
function save(k, fn) {
  if (!on) return;
  pending.set(k, fn);
  if (!timer) timer = setTimeout(flush, 5000);
}
async function flush() {
  timer = null;
  const jobs = [...pending.entries()];
  pending.clear();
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

module.exports = { on, load, save, flush };
