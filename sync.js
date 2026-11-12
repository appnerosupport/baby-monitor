/* Baby Monitor — sincronização com Supabase.
   Modelo "local primeiro": tudo é salvo no aparelho e enviado para a nuvem em segundo plano.
   A família é identificada por um código secreto (sem login). Conflitos: vence a edição mais recente (mtime). */
(function (root) {
  const SB_URL = 'https://fxsytrnrsswbfxblavmj.supabase.co';
  const SB_KEY = 'sb_publishable__3hNP2n4MBHzqX33nWI2NA_yIIMIrgB';   // chave pública (publishable) — pode ficar no front
  const SB_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  const SKEY = 'babymonitor.sync';

  let st = loadState(), app = null, busy = false, again = false, timer = null;
  let channel = null, rtFamily = null, status = 'local', statusMsg = '';

  function loadState() {
    let s = null; try { s = JSON.parse(localStorage.getItem(SKEY)); } catch {}
    s = s || {}; s.pending = s.pending || {}; s.tombs = s.tombs || {};
    return s;
  }
  function persist() { try { localStorage.setItem(SKEY, JSON.stringify(st)); } catch {} }
  function setStatus(s, msg) { status = s; statusMsg = msg || ''; app && app.onStatus && app.onStatus(s, statusMsg); }

  async function rpc(fn, body) {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((j && j.message) || ('HTTP ' + r.status)); e.code = j && j.code; throw e; }
    return j;
  }

  const toRemote = e => ({ id: e.id, type: e.type, ts: e.ts, extra: e.extra || {}, deleted: false, mtime: e.mtime || 0 });

  /* ---- marcações de alterações locais ---- */
  function mark(id) { if (!st.secret) return; st.pending[id] = 1; delete st.tombs[id]; persist(); schedule(); }
  function markDeleted(id) { if (!st.secret) return; st.tombs[id] = Date.now(); st.pending[id] = 1; persist(); schedule(); }
  function markCfg() { if (!st.secret) return; st.cfgDirty = true; persist(); schedule(); }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(syncNow, ms == null ? 400 : ms); }

  /* ---- ciclo de sincronização: envia pendentes → baixa novidades ---- */
  let running = null;
  function syncNow() {
    if (!st.secret || !app) return Promise.resolve();
    if (running) { again = true; return running; }          // espera a rodada atual + a próxima
    running = doSync().finally(() => {
      running = null;
      if (again) { again = false; return syncNow(); }
    });
    return running;
  }

  async function doSync() {
    busy = true; setStatus('syncing');
    const sending = st.pending, tombs = { ...st.tombs }, cfgDirty = st.cfgDirty;
    st.pending = {}; st.cfgDirty = false; persist();
    let pushed = false;
    try {
      const db = app.getDb();
      const ids = Object.keys(sending);
      if (ids.length) {
        const byId = new Map(db.events.map(e => [e.id, e]));
        const batch = ids.map(id => byId.has(id) ? toRemote(byId.get(id))
          : tombs[id] != null ? { id, type: 'x', ts: 0, extra: {}, deleted: true, mtime: tombs[id] } : null).filter(Boolean);
        for (let k = 0; k < batch.length; k += 500) await rpc('bm_push', { p_secret: st.secret, p_events: batch.slice(k, k + 500) });
        for (const id of ids) if (!st.pending[id]) delete st.tombs[id];
        pushed = batch.length > 0;
      }
      if (cfgDirty) { await rpc('bm_set_cfg', { p_secret: st.secret, p_cfg: db.cfg, p_mtime: db.cfgMtime || Date.now() }); pushed = true; }

      const since = st.since ? new Date(new Date(st.since).getTime() - 120000).toISOString() : null; // 2 min de folga
      const r = await rpc('bm_pull', { p_secret: st.secret, p_since: since });
      const changed = applyRemote(r);
      st.since = r.server_time; st.familyId = r.family_id; persist();
      ensureRealtime();
      if (pushed) broadcast();
      if (changed) app.onRemote();
      setStatus('ok', 'Sincronizado às ' + new Date().toTimeString().slice(0, 5));
    } catch (e) {
      Object.assign(st.pending, sending); if (cfgDirty) st.cfgDirty = true; persist();   // tenta de novo depois
      if (e.code === 'P0002') setStatus('error', 'Família não encontrada na nuvem — confira o código');
      else setStatus('offline', 'Sem conexão — os registros ficam guardados e sobem depois');
    } finally {
      busy = false;
    }
  }

  function applyRemote(r) {
    const db = app.getDb(); let changed = false;
    const byId = new Map(db.events.map(e => [e.id, e]));
    for (const re of r.events || []) {
      const loc = byId.get(re.id);
      const lm = loc ? (loc.mtime || 0) : (st.tombs[re.id] != null ? st.tombs[re.id] : -1);
      if (re.mtime < lm) continue;                                   // a versão local é mais nova
      if (re.mtime === lm && (!loc || !re.deleted)) continue;          // já igual
      if (re.deleted) { if (loc) { db.events = db.events.filter(e => e.id !== re.id); byId.delete(re.id); changed = true; } }
      else if (loc) { Object.assign(loc, { type: re.type, ts: Number(re.ts), extra: re.extra || {}, mtime: re.mtime }); changed = true; }
      else { const e = { id: re.id, type: re.type, ts: Number(re.ts), extra: re.extra || {}, mtime: re.mtime }; db.events.push(e); byId.set(e.id, e); changed = true; }
      delete st.pending[re.id]; delete st.tombs[re.id];
    }
    if (r.cfg && Object.keys(r.cfg).length && Number(r.cfg_mtime) > (db.cfgMtime || 0) && !st.cfgDirty) {
      db.cfg = { ...db.cfg, ...r.cfg }; db.cfgMtime = Number(r.cfg_mtime); changed = true;
    }
    if (changed) app.saveLocal();
    return changed;
  }

  /* ---- tempo real: um aviso "mudou" entre os aparelhos da família (os dados vêm sempre pelo pull) ---- */
  let libLoading = null;
  function loadLib() {
    if (root.supabase) return Promise.resolve(root.supabase);
    if (!libLoading) libLoading = new Promise((ok, fail) => {
      const s = document.createElement('script'); s.src = SB_LIB; s.async = true;
      s.onload = () => ok(root.supabase); s.onerror = () => { libLoading = null; fail(); };
      document.head.appendChild(s);
    });
    return libLoading;
  }
  let client = null;
  async function ensureRealtime() {
    if (!st.familyId || rtFamily === st.familyId) return;
    try {
      const lib = await loadLib();
      client = client || lib.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      if (channel) { client.removeChannel(channel); channel = null; }
      rtFamily = st.familyId;
      channel = client.channel('bm-' + st.familyId, { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'changed' }, () => schedule(150))
        .subscribe();
    } catch { rtFamily = null; }   // sem tempo real: segue com a sincronização periódica
  }
  function broadcast() { try { channel && channel.send({ type: 'broadcast', event: 'changed', payload: {} }); } catch {} }
  function stopRealtime() { try { channel && client && client.removeChannel(channel); } catch {} channel = null; rtFamily = null; }

  /* ---- família ---- */
  async function createFamily() {
    const db = app.getDb();
    const secret = await rpc('bm_create_family', { p_cfg: db.cfg });
    st = { secret, since: null, pending: {}, tombs: {} };
    db.events.forEach(e => { st.pending[e.id] = 1; });
    persist(); await syncNow(); return secret;
  }
  function parseCode(input) {
    const s = String(input || '').trim(); const m = s.match(/familia=([A-Za-z0-9_-]{20,})/);
    return m ? m[1] : (/^[A-Za-z0-9_-]{20,}$/.test(s) ? s : null);
  }
  async function joinFamily(input, keepLocal) {
    const secret = parseCode(input); if (!secret) throw new Error('Código inválido');
    await rpc('bm_pull', { p_secret: secret, p_since: new Date().toISOString() });  // valida o código
    const db = app.getDb();
    if (!keepLocal) { db.events = []; db.cfgMtime = 0; app.saveLocal(); }
    stopRealtime();
    st = { secret, since: null, pending: {}, tombs: {} };
    if (keepLocal) db.events.forEach(e => { st.pending[e.id] = 1; });
    db.cfgMtime = 0;   // configurações da família prevalecem
    persist(); await syncNow();
  }
  function leave() { stopRealtime(); st = { pending: {}, tombs: {} }; persist(); setStatus('local'); }
  const inviteLink = () => st.secret ? location.href.split('#')[0].split('?')[0] + '#familia=' + st.secret : '';

  function init(a) {
    app = a;
    setStatus(st.secret ? 'syncing' : 'local');
    if (st.secret) schedule(50);
    setInterval(() => { if (st.secret && !document.hidden) syncNow(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && st.secret) schedule(100); });
    root.addEventListener('online', () => { if (st.secret) schedule(100); });
  }

  root.BMSync = {
    init, mark, markDeleted, markCfg, syncNow, createFamily, joinFamily, leave, parseCode, inviteLink,
    state: () => ({ connected: !!st.secret, code: st.secret || '', pending: Object.keys(st.pending).length, status, statusMsg }),
  };
})(window);
