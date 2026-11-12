/* Baby Monitor — lógica pura (sem DOM): cálculos de sono, rótulos, exportação e importação de anotações.
   Funciona no navegador (window.BM) e no Node (module.exports) para testes. */
(function (root) {
  const H = 3600000;
  const DEFAULT_CFG = { name: 'Bebê', dayStartH: 5, nightStartH: 19, wakeWindowMin: 0, caregivers: ['Mamãe', 'Papai'] };

  const pad = n => String(n).padStart(2, '0');
  const hhmm = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const ddmmyyyy = ts => { const d = new Date(ts); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const joinE = arr => { const a = (arr || []).filter(Boolean); return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; };
  const paren = arr => { const a = arr.filter(Boolean); return a.length ? ' (' + a.join(', ') + ')' : ''; };

  function dur(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return h + 'h' + (r ? pad(r) : '');
  }

  /* ---- dia da rotina: começa às cfg.dayStartH (ex.: 05:00) e vai até o mesmo horário do dia seguinte ---- */
  function dayStart(ts, cfg) {
    const d = new Date(ts);
    if (d.getHours() < cfg.dayStartH) d.setDate(d.getDate() - 1);
    d.setHours(cfg.dayStartH, 0, 0, 0);
    return d.getTime();
  }
  function shiftDay(d0, n) { const d = new Date(d0); d.setDate(d.getDate() + n); return d.getTime(); }
  const dayEnd = d0 => shiftDay(d0, 1);

  function isNight(ts, cfg) {
    const d = new Date(ts), h = d.getHours() + d.getMinutes() / 60;
    return cfg.nightStartH > cfg.dayStartH ? (h >= cfg.nightStartH || h < cfg.dayStartH) : (h >= cfg.nightStartH && h < cfg.dayStartH);
  }

  /* ---- pares dormiu → acordou ---- */
  function sleepIntervals(events, now) {
    const out = []; let start = null;
    for (const e of events) {
      if (e.type === 'dormiu' && !start) start = e;
      else if (e.type === 'acordou' && start) { out.push({ start: start.ts, end: e.ts, startEv: start, endEv: e }); start = null; }
    }
    if (start) out.push({ start: start.ts, end: Math.max(now, start.ts), open: true, startEv: start });
    return out;
  }

  /* ---- TA (tempo acordado antes de dormir) e TS (tempo de sono, soneca numerada no dia) ---- */
  function annotate(events, cfg) {
    const info = {}; let lastWake = null, sleeping = null; const naps = {};
    for (const e of events) {
      if (e.type === 'acordou') {
        if (sleeping) {
          const night = isNight(sleeping.ts, cfg);
          let n = null;
          if (!night) { const k = dayStart(sleeping.ts, cfg); n = naps[k] = (naps[k] || 0) + 1; }
          info[e.id] = { sleep: e.ts - sleeping.ts, napN: n, night };
          Object.assign(info[sleeping.id], { napN: n, night });
          sleeping = null;
        }
        lastWake = e.ts;
      } else if (e.type === 'dormiu' && !sleeping) {
        sleeping = e;
        info[e.id] = { awake: lastWake != null ? e.ts - lastWake : null, night: isNight(e.ts, cfg) };
      }
    }
    return info;
  }

  /* ---- rótulos ---- */
  function label(e) {
    const x = e.extra || {};
    switch (e.type) {
      case 'dormiu': return 'Dormiu';
      case 'acordou': return 'Acordou';
      case 'mamou': return 'Mamá' + paren([x.lado, x.min && x.min + ' min']);
      case 'mamadeira': return 'Mamadeira' + paren([x.ml && x.ml + ' ml']);
      case 'fralda': return 'TF' + paren([joinE([].concat(x.conteudo || []))]);
      case 'xixi': return 'TF (xixi)';
      case 'coco': return 'TF (cocô)';
      case 'comeu': return (x.refeicao || 'Refeição') + paren([x.aceitou]);
      case 'remedio': return x.nome || 'Remédio';
      case 'atividade': return x.qual || 'Atividade';
      case 'banho': return 'Banho';
      case 'febre': return 'Temperatura' + (x.temp ? ' ' + x.temp + ' °C' : '');
      case 'chorou': return cap(x.tipo || 'choro');
      case 'nota': return 'Anotação';
      default: return e.type;
    }
  }

  /* linhas de observação que vão abaixo do evento ("> - ...") */
  function noteLines(e) {
    const x = e.extra || {}, out = [];
    if (e.type === 'dormiu' && x.como) out.push('Dormiu ' + x.como);
    if (e.type === 'acordou' && x.motivo) out.push(cap(x.motivo));
    if (x.quem) out.push(x.quem + ' ficou com ele');
    if (x.nota && e.type !== 'nota') out.push(...String(x.nota).split('\n').map(s => s.trim()).filter(Boolean));
    return out;
  }

  const hasXixi = e => e.type === 'xixi' || (e.type === 'fralda' && [].concat(e.extra?.conteudo || []).includes('xixi'));
  const hasCoco = e => e.type === 'coco' || (e.type === 'fralda' && [].concat(e.extra?.conteudo || []).includes('cocô'));
  const isFeed = e => e.type === 'mamou' || e.type === 'mamadeira';

  /* ---- resumo de um dia da rotina ---- */
  /* pre = { info, ivs } pré-calculados (opcional) para acelerar quando se resume muitos dias */
  function daySummary(events, cfg, d0, now, pre) {
    const d1 = dayEnd(d0);
    const evs = events.filter(e => e.ts >= d0 && e.ts < d1);
    const info = pre ? pre.info : annotate(events, cfg);
    let napMs = 0, nightMs = 0, naps = 0, longestNap = 0, open = null; const napDurs = [];
    for (const iv of (pre ? pre.ivs : sleepIntervals(events, now))) {
      const s = Math.max(iv.start, d0), f = Math.min(iv.end, d1);
      const night = isNight(iv.start, cfg);
      if (f > s) { if (night) nightMs += f - s; else napMs += f - s; }
      if (iv.start >= d0 && iv.start < d1 && !night) { naps++; if (!iv.open) { napDurs.push(iv.end - iv.start); longestNap = Math.max(longestNap, iv.end - iv.start); } }
      if (iv.open && iv.start < d1 && iv.end >= d0) open = iv;
    }
    const tas = evs.filter(e => e.type === 'dormiu' && info[e.id] && info[e.id].awake != null).map(e => info[e.id].awake);
    const feeds = evs.filter(isFeed);
    return {
      evs, info, napMs, nightMs, sleepMs: napMs + nightMs, naps, longestNap, open, napDurs, tas,
      taAvg: tas.length ? tas.reduce((a, b) => a + b, 0) / tas.length : null,
      taMax: tas.length ? Math.max(...tas) : null,
      feeds: feeds.length,
      ml: evs.filter(e => e.type === 'mamadeira').reduce((s, e) => s + Number(e.extra?.ml || 0), 0),
      xixi: evs.filter(hasXixi).length,
      coco: evs.filter(hasCoco).length,
      meals: evs.filter(e => e.type === 'comeu').length,
    };
  }

  /* ---- exportação no formato da anotação ---- */
  function exportDay(events, cfg, d0, now) {
    const d1 = dayEnd(d0);
    const info = annotate(events, cfg);
    const evs = events.filter(e => e.ts >= d0 && e.ts < d1);
    const L = ['ROTINA ' + String(cfg.name || 'BEBÊ').toUpperCase() + ':', '', ddmmyyyy(d0), ''];
    for (const e of evs) {
      const i = info[e.id] || {};
      if (e.type === 'dormiu' || e.type === 'acordou') {
        L.push(hhmm(e.ts) + ' - ' + e.type);
        if (e.type === 'dormiu' && i.awake != null) L.push('> TA - ' + dur(i.awake));
        if (e.type === 'acordou' && i.sleep != null) L.push('> TS' + (i.napN || '') + ' - ' + dur(i.sleep));
        noteLines(e).forEach(l => L.push('> - ' + l));
      } else if (e.type === 'nota') {
        String(e.extra?.nota || '').split('\n').map(s => s.trim()).filter(Boolean).forEach((l, k) => L.push((k ? '> - ' : '> ') + l));
      } else {
        L.push('> ' + label(e) + ' - ' + hhmm(e.ts));
        noteLines(e).forEach(l => L.push('> - ' + l));
      }
    }
    const s = daySummary(events, cfg, d0, now);
    L.push('', 'RESUMO:',
      '- Sonecas: ' + s.naps + ' (' + dur(s.napMs) + ')',
      '- Sono noturno: ' + dur(s.nightMs),
      '- Sono total: ' + dur(s.sleepMs));
    if (s.taAvg != null) L.push('- TA médio: ' + dur(s.taAvg) + ' (maior ' + dur(s.taMax) + ')');
    L.push('- Mamadas: ' + s.feeds + (s.ml ? ' (' + s.ml + ' ml mamadeira)' : ''),
      '- Fraldas: ' + s.xixi + ' xixi, ' + s.coco + ' cocô');
    return L.join('\n');
  }

  /* ---- importação de anotação em texto (o formato que já era usado no bloco de notas/WhatsApp) ---- */
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function classify(name) {
    const n = norm(name), x = {};
    if (/^mama\b|^mamou|peito/.test(n)) return { type: 'mamou', extra: x };
    if (/mamadeira/.test(n)) { const m = n.match(/(\d+)\s*ml/); if (m) x.ml = m[1]; return { type: 'mamadeira', extra: x }; }
    if (/^tf\b|fralda/.test(n)) { x.conteudo = []; if (/xixi/.test(n)) x.conteudo.push('xixi'); if (/coco/.test(n)) x.conteudo.push('cocô'); return { type: 'fralda', extra: x }; }
    if (/banho/.test(n)) return { type: 'banho', extra: x };
    if (/cafe da|almoco|jantar|lanche|fruta|papinha|refeicao/.test(n)) { x.refeicao = name; return { type: 'comeu', extra: x }; }
    if (/choro|colica|irritad/.test(n)) { x.tipo = name.toLowerCase(); return { type: 'chorou', extra: x }; }
    if (/febre|temperatura/.test(n)) { const m = n.match(/(\d{2}[.,]\d)/); if (m) x.temp = m[1].replace(',', '.'); return { type: 'febre', extra: x }; }
    if (/remedio|adtil|ferro|vitamina|gotas|dipirona|paracetamol|simeticona|luftal|antibiotico|xarope/.test(n)) { x.nome = name; return { type: 'remedio', extra: x }; }
    x.qual = name; return { type: 'atividade', extra: x };
  }

  function parseNote(text, baseDate) {
    const out = []; let cur = baseDate ? new Date(baseDate) : null, lastTs = null, lastEv = null;
    if (cur) cur.setHours(0, 0, 0, 0);
    const resolve = (h, m) => {
      const d = new Date(cur); d.setHours(+h, +m, 0, 0);
      while (lastTs != null && d.getTime() < lastTs - 12 * H) d.setDate(d.getDate() + 1);
      lastTs = d.getTime(); cur = new Date(d); cur.setHours(0, 0, 0, 0);
      return lastTs;
    };
    const add = (type, ts, extra) => { const e = { type, ts, extra: extra || {} }; out.push(e); lastEv = e; return e; };
    const addNote = txt => {
      if (lastEv) { lastEv.extra.nota = lastEv.extra.nota ? lastEv.extra.nota + '\n' + txt : txt; }
      else if (cur) add('nota', lastTs ?? cur.getTime(), { nota: txt });
    };
    let inResumo = false;
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim(); if (!line) continue;
      if (/^rotina\b/i.test(line)) { inResumo = false; continue; }
      if (/^resumo:?$/i.test(line)) { inResumo = true; continue; }       // bloco gerado pelo próprio app
      const dm = line.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*$/);
      if (dm) { inResumo = false; const y = dm[3].length === 2 ? 2000 + +dm[3] : +dm[3]; cur = new Date(y, dm[2] - 1, +dm[1]); lastTs = null; lastEv = null; continue; }
      if (!cur || inResumo) continue;
      const mm = line.match(/^(\d{1,2})[:h](\d{2})\s*[-–]\s*(dormiu|acordou)\b[\s,.:-]*(.*)$/i);
      if (mm) { const e = add(mm[3].toLowerCase(), resolve(mm[1], mm[2])); if (mm[4]) e.extra.nota = mm[4]; continue; }
      const body = line.replace(/^>\s*/, '');
      if (/^TS\d*\s*[-–]\s*\d|^TA\s*[-–]\s*\d/i.test(body)) continue;           // TA/TS são recalculados
      if (/^[-–•]\s*/.test(body)) { const t = body.replace(/^[-–•]\s*/, ''); if (t) addNote(t); continue; }
      const sm = body.match(/^(.*?)\s*[-–]\s*(\d{1,2})[:h](\d{2})\s*$/);
      if (sm && sm[1]) { const c = classify(sm[1].trim()); add(c.type, resolve(sm[2], sm[3]), c.extra); continue; }
      add('nota', lastTs ?? cur.getTime(), { nota: body });
    }
    out.sort((a, b) => a.ts - b.ts);
    return out;
  }

  const api = { DEFAULT_CFG, pad, hhmm, ddmmyyyy, dur, cap, joinE, dayStart, dayEnd, shiftDay, isNight, sleepIntervals, annotate, label, noteLines, hasXixi, hasCoco, isFeed, daySummary, exportDay, parseNote, classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BM = api;
})(typeof window !== 'undefined' ? window : globalThis);
