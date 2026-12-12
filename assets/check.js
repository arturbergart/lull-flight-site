// «Проверьте свой рейс»: маршрут считается здесь (бесплатно), рейсы — с сервера Lull (/site/departures)
// с невидимой проверкой «не робот». Правила сервера: 5 поисков в день, своя доля квоты, иначе — маршрут без расписания.
// Выбранный рейс → одна фраза о погоде; подробности — в приложении.
(() => { // a function scope: names inside must not leak to window (window.turnstile is Cloudflare's)
  const API = 'https://lull-api.lullflight.workers.dev/site/departures';
  const SITEKEY = '0x4AAAAAAGgbLInsOPymwqWq'; // Cloudflare Turnstile, открытый ключ (lullflight.app)
  const $ = id => document.getElementById(id);
  const EN = document.documentElement.lang === 'en', L = (ru, en) => EN ? en : ru; // one script for both pages
  const CI = EN ? 2 : 1, CO = EN ? 4 : 3; // city / country columns in airports.json
  // ---------- units: kilometres or miles (remembered; US English starts in miles) ----------
  let UNIT = (() => { try { const v = localStorage.getItem('lull:units'); if (v === 'km' || v === 'mi') return v; } catch (e) {} return EN && /^en-US/i.test(navigator.language || '') ? 'mi' : 'km'; })();
  const MI = () => UNIT === 'mi', nf = v => v.toLocaleString(L('ru-RU', 'en-GB'));
  const dist = km => MI() ? `${nf(Math.round(km * .621371 / 10) * 10)} ${L('миль', 'mi')}` : `${nf(km >= 1000 ? Math.round(km / 10) * 10 : Math.round(km))} ${L('км', 'km')}`;
  const spd = kmh => MI() ? `${nf(Math.round(kmh * .621371 / 10) * 10)} ${L('миль/ч', 'mph')}` : `${nf(kmh)} ${L('км/ч', 'km/h')}`;
  const cruise = () => MI() ? L('≈ 36 000 фт', '≈ 36,000 ft') : L('≈ 11 км', '≈ 11 km');
  const unitsHtml = () => `<span class="units" role="group" aria-label="${L('Единицы', 'Units')}"><button type="button" data-u="km" aria-pressed="${!MI()}">${L('км', 'km')}</button><button type="button" data-u="mi" aria-pressed="${MI()}">${L('мили', 'mi')}</button></span>`;
  const onUnits = [];
  document.addEventListener('click', e => { const b = e.target.closest('.units [data-u]'); if (!b || b.dataset.u === UNIT) return; UNIT = b.dataset.u; try { localStorage.setItem('lull:units', UNIT); } catch (_) {}
    document.querySelectorAll('.units [data-u]').forEach(x => x.setAttribute('aria-pressed', x.dataset.u === UNIT)); onUnits.forEach(f => f()); });
  let AP = null, BY = {};
  // big airports first when several cities start the same way (New York before New Orleans)
  const POP = Object.fromEntries('LHR CDG JFK DXB IST FRA AMS BCN MAD FCO MUC LGW EWR LAX ORD ATL SFO MIA SIN HND NRT ICN HKG BKK DOH SVO DME LED TLV ATH VIE ZRH CPH OSL ARN HEL DUB LIS PRG WAW BUD BER HAM DUS BRU MXP YYZ YVR SYD MEL DEL BOM PEK PVG GRU EZE MEX CUN JNB CAI'.split(' ').map((c, i) => [c, i]));
  const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  async function load(){ if (AP) return; try { AP = await (await fetch('/assets/airports.json')).json(); AP.forEach(r => BY[r[0]] = r); } catch (e) { AP = []; } }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // ---------- autocomplete for every airport field (.apin) ----------
  for (const inp of document.querySelectorAll('input.apin')) {
    const ul = document.createElement('ul'); ul.className = 'sug'; ul.hidden = true; ul.setAttribute('role', 'listbox'); (inp.closest('.slot') || inp.parentNode).appendChild(ul);
    let sel = -1, list = [];
    const badge = inp.parentNode.querySelector('.code'), show = c => { if (badge) badge.textContent = c || ''; };
    const pick = r => { inp.value = badge ? r[CI] : `${r[CI]} · ${r[0]}`; inp.dataset.code = r[0]; show(r[0]); ul.hidden = true; inp.dispatchEvent(new Event('picked', { bubbles: true })); };
    inp.addEventListener('focus', () => { load(); inp.select(); });
    inp.addEventListener('input', async () => {
      await load(); inp.dataset.code = ''; show(''); const q = fold(inp.value.trim()); sel = -1;
      if (!q) { ul.hidden = true; return; }
      const code = q.length === 3 ? BY[q.toUpperCase()] : null;
      list = AP.filter(r => r !== code && (fold(r[1]).startsWith(q) || fold(r[2]).startsWith(q) || r[0].toLowerCase() === q || fold(r[3]).startsWith(q) || fold(r[8]).startsWith(q)))
        .sort((x, y) => (fold(y[CI]).startsWith(q) - fold(x[CI]).startsWith(q)) || (POP[x[0]] ?? 99) - (POP[y[0]] ?? 99) || x[7] - y[7]).slice(0, code ? 5 : 6);
      if (code) list.unshift(code);
      ul.innerHTML = list.map((r, i) => `<li role="option" data-i="${i}"><div><b>${esc(r[CI])}</b><small>${esc(r[CO])}${EN && r[8] ? ' · ' + esc(r[8]) : ''}</small></div><span class="c">${r[0]}</span></li>`).join('');
      ul.hidden = !list.length;
    });
    inp.addEventListener('keydown', e => {
      if (ul.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); }
      if (e.key === 'Enter') { e.preventDefault(); pick(list[Math.max(0, sel)]); }
      if (e.key === 'Escape') ul.hidden = true;
    });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(list[+li.dataset.i]); } });
    inp.addEventListener('blur', () => setTimeout(() => ul.hidden = true, 150));
  }
  const today = new Date(), iso = x => new Date(x.getTime() - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  for (const d of document.querySelectorAll('input.dpin')) { d.value = iso(today); d.min = iso(today); d.max = iso(new Date(today.getTime() + 300 * 864e5)); }
  // ---------- date: a calendar in the app's style instead of the browser's date field ----------
  {
    const btn = $('cf-dbtn'), slot = $('cf-ds'), inp = $('cf-d');
    if (btn && slot && inp) {
      const loc = L('ru-RU', 'en-GB'), d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()), dMax = new Date(d0.getTime() + 300 * 864e5);
      const fmt = v => new Date(v + 'T00:00').toLocaleDateString(loc, { day: 'numeric', month: 'long' });
      const show = () => { btn.textContent = fmt(inp.value); }; show();
      const cal = document.createElement('div'); cal.className = 'cal'; cal.hidden = true; cal.setAttribute('role', 'dialog'); cal.setAttribute('aria-label', L('Дата вылета', 'Departure date')); slot.appendChild(cal);
      let ym = null;
      const WD = L(['Пн','Вт','Ср','Чт','Пт','Сб','Вс'], ['Mo','Tu','We','Th','Fr','Sa','Su']);
      const draw = () => {
        const [y, m] = ym, first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
        const title = first.toLocaleDateString(loc, { month: 'long', year: 'numeric' }).replace(/ г\.?$/, '');
        let h = `<div class="hd"><button type="button" class="nav" data-n="-1" aria-label="${L('Раньше', 'Previous month')}" ${y === d0.getFullYear() && m === d0.getMonth() ? 'disabled' : ''}>‹</button><b>${title[0].toUpperCase() + title.slice(1)}</b><button type="button" class="nav" data-n="1" aria-label="${L('Позже', 'Next month')}" ${new Date(y, m + 1, 1) > dMax ? 'disabled' : ''}>›</button></div><div class="gr">`;
        h += WD.map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(lead);
        for (let i = 1; i <= days; i++) { const x = new Date(y, m, i), v = iso(x);
          h += `<button type="button" class="d${v === iso(d0) ? ' t' : ''}${v === inp.value ? ' on' : ''}" data-v="${v}" ${x < d0 || x > dMax ? 'disabled' : ''}>${i}</button>`; }
        cal.innerHTML = h + '</div>';
      };
      const open = on => { cal.hidden = !on; btn.setAttribute('aria-expanded', on); if (on) { const x = new Date(inp.value + 'T12:00'); ym = [x.getFullYear(), x.getMonth()]; draw(); (cal.querySelector('.d.on') || cal.querySelector('.d:not(:disabled)')).focus(); } };
      slot.addEventListener('click', e => { if (e.target.closest('.cal')) return; open(cal.hidden); });
      cal.addEventListener('click', e => { const n = e.target.closest('.nav'), d = e.target.closest('.d');
        if (n) { const x = new Date(ym[0], ym[1] + +n.dataset.n, 1); ym = [x.getFullYear(), x.getMonth()]; draw(); }
        if (d) { inp.value = d.dataset.v; show(); open(false); btn.focus(); } });
      document.addEventListener('mousedown', e => { if (!cal.hidden && !slot.contains(e.target)) open(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !cal.hidden) { open(false); btn.focus(); } });
      new MutationObserver(show).observe(inp, { attributes: true, attributeFilter: ['value'] });
      inp.addEventListener('change', show);
    }
  }

  // ---------- route: distance and ≈ time, the same estimate as the app (800 km/h + 30 min) ----------
  function route(){
    const a = BY[$('cf-a').dataset.code], b = BY[$('cf-b').dataset.code]; if (!a || !b) return null;
    const R = Math.PI / 180, h = Math.sin((b[5] - a[5]) * R / 2) ** 2 + Math.cos(a[5] * R) * Math.cos(b[5] * R) * Math.sin((b[6] - a[6]) * R / 2) ** 2;
    const km = 2 * 6371 * Math.asin(Math.sqrt(h)), min = Math.round((km / 840 + .6) * 60);
    $('cr-t').textContent = `${a[CI]} → ${b[CI]}`; $('cr-km').textContent = dist(km); 
    const uh = $('cr-u'); if (uh && !uh.firstChild) uh.innerHTML = unitsHtml();
    $('cr-min').textContent = L(`≈ ${Math.floor(min / 60)} ч ${String(min % 60).padStart(2, '0')} мин`, `≈ ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);
    return { a, b };
  }
  load().then(route);
  onUnits.push(() => route());
  document.addEventListener('picked', route);

  // ---------- Turnstile: invisible, one token per search ----------
  let tsReady = null, tsId = null;
  function tsToken(){
    if (!tsReady) tsReady = new Promise((ok, no) => {
      window.lullTs = () => ok(); const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=lullTs'; s.async = true; s.onerror = () => no(new Error('ts')); document.head.appendChild(s);
    });
    return tsReady.then(() => new Promise((ok, no) => {
      const opts = { sitekey: SITEKEY, execution: 'execute', appearance: 'interaction-only', callback: t => ok(t), 'error-callback': () => no(new Error('ts')) };
      if (tsId !== null) window.turnstile.remove(tsId);
      tsId = window.turnstile.render('#ts', opts); window.turnstile.execute(tsId);
      setTimeout(() => no(new Error('ts timeout')), 15000);
    }));
  }

  // ---------- one weather phrase for the chosen flight ----------
  // Те же правила и те же слова, что в приложении (bumpSegs/bumpHead/airHead, r251), но только по прогнозу ECMWF
  // из пакета погоды нашего сервера (бесплатный файл). Официальные предупреждения NOAA — в приложении.
  const WXB = 'https://lull-api.lullflight.workers.dev/wx/';
  let WXP = null, WXPbusy = null;
  async function wxpLoad(){
    if (WXP) return WXP; if (WXPbusy) return WXPbusy;
    WXPbusy = (async () => {
      const m = await (await fetch(WXB + 'meta.json')).json();
      if (!m || m.v !== 1 || !m.text || !Array.isArray(m.slices) || !Array.isArray(m.fields)) throw new Error('meta');
      const t = atob((await (await fetch(WXB + m.text)).text()).replace(/\s+/g, '')), u = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
      if (u.length !== m.nlat * m.nlon * m.fields.length * m.slices.length) throw new Error('size');
      WXP = { m, b: u, T: m.slices.map(x => Date.parse(x)) }; return WXP;
    })();
    try { return await WXPbusy; } finally { WXPbusy = null; }
  }
  // one field at a place and time: bilinear in space, linear between the 6-hourly times; null outside the forecast (как wxpAt в приложении)
  function wxpAt(W, name, ll, t){
    const m = W.m, b = W.b, T = W.T, fi = m.fields.findIndex(x => x.name === name); if (fi < 0) return null;
    if (!(t >= T[0] - 3 * 36e5 && t <= T[T.length - 1] + 3 * 36e5)) return null;
    const fd = m.fields[fi], sg = fd.type === 'i1', n = m.nlat * m.nlon, F = m.fields.length, st = 180 / (m.nlat - 1);
    let k = 0; while (k < T.length - 1 && T[k + 1] <= t) k++;
    const k2 = Math.min(T.length - 1, k + 1), w = k2 === k ? 0 : Math.max(0, Math.min(1, (t - T[k]) / (T[k2] - T[k])));
    const y = Math.max(0, Math.min(m.nlat - 1.0001, (m.lat0 - ll[1]) / st)), x = ((ll[0] - m.lon0) % 360 + 360) % 360 / st,
      y0 = Math.floor(y), x0 = Math.floor(x) % m.nlon, x1 = (x0 + 1) % m.nlon, fy = y - y0, fx = x - Math.floor(x);
    const one = s => { const o = (s * F + fi) * n, v = (r, c) => { let q = b[o + r * m.nlon + c]; if (sg && q > 127) q -= 256; return q; };
      return (v(y0, x0) * (1 - fx) + v(y0, x1) * fx) * (1 - fy) + (v(y0 + 1, x0) * (1 - fx) + v(y0 + 1, x1) * fx) * fy; };
    return (one(k) * (1 - w) + one(k2) * w) / fd.scale;
  }
  // great circle between two airports, f = 0…1
  function gc(a, b){
    const R = Math.PI / 180, la1 = a[5] * R, lo1 = a[6] * R, la2 = b[5] * R, lo2 = b[6] * R;
    const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
    return { km: d * 6371, it: f => { if (d < 1e-9) return [a[6], a[5]]; const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2), y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2), z = A * Math.sin(la1) + B * Math.sin(la2);
      return [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R]; } };
  }
  // stretches, exactly as bumpSegs in the app (without warnings): gaps under 6 % closed, light stretches under 4 % dropped
  function segs(P){
    const n = P.length, on = P.map(p => p.k ? 1 : 0), S = [];
    for (let i = 0; i < n; i++) { if (!on[i] || (i && on[i - 1])) continue; let j = i; while (j < n - 1 && on[j + 1]) j++;
      const sl = P.slice(i, j + 1); S.push({ a: Math.max(0, P[i].f - .5 / n), b: Math.min(1, P[j].f + .5 / n), hi: sl.some(p => p.k >= 2) ? 1 : 0 }); i = j; }
    for (let k = 1; k < S.length; k++) if (S[k].a - S[k - 1].b < .06) { S[k - 1].b = S[k].b; S[k - 1].hi = S[k - 1].hi || S[k].hi; S.splice(k, 1); k--; }
    for (let k = 0; k < S.length; k++) if (!S[k].hi && S[k].b - S[k].a < .04) { S.splice(k, 1); k--; }
    return S;
  }
  const NUM = ['', 'одном участке', 'двух участках', 'трёх участках', 'четырёх участках'], NUME = ['', 'one stretch', 'two stretches', 'three stretches', 'four stretches'];
  async function verdict(f, r){
    const g = gc(r.a, r.b), t0 = Date.parse(((f.departure && f.departure.scheduledTime && f.departure.scheduledTime.utc) || '').replace(' ', 'T'));
    const t1 = Date.parse(((f.arrival && f.arrival.scheduledTime && f.arrival.scheduledTime.utc) || '').replace(' ', 'T'));
    if (!isFinite(t0)) return { none: true };
    const hours = isFinite(t1) && t1 > t0 ? (t1 - t0) / 36e5 : g.km / 840 + .6;
    const W = await wxpLoad();
    if (t0 > W.T[W.T.length - 1] + 3 * 36e5) return { later: true };
    const N = Math.max(24, Math.min(80, Math.round(g.km / 60))), P = []; let fcN = 0;
    for (let i = 0; i < N; i++) { const fr = (i + .5) / N, ll = g.it(fr), t = t0 + fr * hours * 36e5, cr = fr > .08 && fr < .92; let k = 0;
      const ti = wxpAt(W, 'ti', ll, t); if (ti != null) { fcN++; if (cr) k = ti >= 9 ? 2 : ti >= 4 ? 1 : 0; } P.push({ f: fr, k }); }
    P.forEach((p, i) => { if (p.k === 1 && !(P[i - 1] && P[i - 1].k) && !(P[i + 1] && P[i + 1].k)) p.k = 0; }); // a single light point is noise
    if (fcN < N * .8) return { later: true };
    const S = segs(P), run = String(new Date(W.m.run).getUTCHours()).padStart(2, '0');
    const md = W.m.src === 'gfs' ? 'NOAA GFS' : 'ECMWF', src = L(`Прогноз: ${md}, расчёт ${run}:00 UTC. Прогноз, а не обещание.`, `Forecast: ${md}, run ${run}:00 UTC. A forecast, not a promise.`);
    if (S.length) return { text: L(`Спокойно бо́льшую часть пути. Неровный воздух — на ${NUM[S.length] || S.length + ' участках'}.`, `Calm for most of the way. Uneven air on ${NUME[S.length] || S.length + ' stretches'}.`), src };
    return { text: L('По прогнозу на маршруте спокойно.', 'The forecast looks smooth along your route.'), src };
  }

  // ---------- wind on the route: the one free tab of «Погода в пути» (как wxpWind / wxpWindText и график ветра в приложении) ----------
  // u250/v250 из того же пакета ECMWF (м/с, ≈ 10,4 км). Глобус: d3-geo (assets/geo.js) и суша Natural Earth 110m (assets/land110.json).
  const ASSET = new URL('.', (document.currentScript && document.currentScript.src) || location.href).href;
  let GEO = null;
  function geoLoad(){
    if (GEO) return GEO;
    GEO = (async () => {
      if (!window.d3 || !d3.geoOrthographic) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = ASSET + 'geo.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const land = await (await fetch(ASSET + 'land110.json')).json(); return { land };
    })();
    return GEO;
  }
  const bearing = (a, b) => { const r = Math.PI / 180, y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r), x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r); return (Math.atan2(y, x) / r + 360) % 360; };
  const airWhen = m => { m = Math.max(5, Math.round(m / 5) * 5); return m < 60 ? L(`${m} мин`, `${m} min`) : L(`${Math.floor(m / 60)} ч${m % 60 ? ' ' + String(m % 60).padStart(2, '0') + ' мин' : ''}`, `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') + ' min' : ''}`); };
  // along-route wind: samples for the graph and the summary (TAS 880 km/h, cruise = 85 % of the time, as in the app)
  function windAlong(W, g, t0, hours, at){
    at = at || ((ll, t) => [wxpAt(W, 'u250', ll, t), wxpAt(W, 'v250', ll, t)]);
    const A = []; let s = 0, n = 0, mx = 0;
    for (let f = .02; f <= .9801; f += .02) { const a = g.it(f), b = g.it(Math.min(1, f + .005)), c = g.it(Math.max(0, f - .005)), t = t0 + f * hours * 36e5;
      const [u, v] = at(a, t); if (u == null || v == null) continue;
      const hd = bearing(c, b) * Math.PI / 180, al = (u * Math.sin(hd) + v * Math.cos(hd)) * 3.6, sp = Math.hypot(u, v) * 3.6;
      A.push({ f, al, sp }); if (f >= .1 && f <= .9) { s += al; n++; mx = Math.max(mx, sp); } }
    if (n < 20) return null;
    const w = s / n, min = Math.round(hours * 60 * .85 * (880 / (880 + w) - 1) / 5) * 5;
    return { A, w: Math.round(w / 10) * 10, min, jet: mx >= 180 };
  }
  function windText(R){
    const j = R.jet ? L(' Маршрут пересекает струйное течение — быстрый поток воздуха на высоте. Это обычное дело: пилоты знают о нём заранее и часто летят в нём, чтобы сэкономить время.', ' Your route crosses the jet stream, a fast river of air up high. That is normal: pilots know about it in advance and often ride it to save time.') : '';
    if (Math.abs(R.w) < 20 || !R.min) return L('На высоте полёта ветер слабый.', 'Light winds at cruise height.') + j;
    const sp = spd(Math.abs(R.w));
    return R.w > 0 ? L(`Попутный ветер на высоте полёта, ≈ ${sp}: полёт примерно на ${airWhen(-R.min)} быстрее, чем в штиль.`, `Tailwind at cruise height, ≈ ${sp}: about ${airWhen(-R.min)} quicker than in still air.`) + j
      : L(`Встречный ветер на высоте полёта, ≈ ${sp}: полёт примерно на ${airWhen(R.min)} дольше, чем в штиль.`, `Headwind at cruise height, ≈ ${sp}: about ${airWhen(R.min)} slower than in still air.`) + j;
  }
  // the graph: tailwind up, headwind down, hours along the bottom, the jet stream marked
  function windGraph(R, hours){
    const w = 520, h = 210, X = f => 44 + f * (w - 64), mid = 108, K = 200, Y = v => mid - Math.max(-K * 1.15, Math.min(K * 1.15, v)) / K * 72;
    const sm = R.A.map((p, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(R.A.length - 1, i + 2); k++) { s += R.A[k].al; n++; } return s / n; });
    let d = `M${X(0)} ${mid}`; R.A.forEach((p, i) => d += `L${X(p.f).toFixed(1)} ${Y(sm[i]).toFixed(1)}`); d += `L${X(1)} ${mid}Z`;
    let s = `<svg viewBox="0 0 ${w} ${h}" class="wgr" role="img" aria-label="${L('Ветер по ходу полёта', 'Wind along the flight')}">`;
    const tk = MI() ? [120, 60] : [200, 100], f = MI() ? 1 / .621371 : 1; // ticks in the chosen unit, drawn on the km/h scale
    [tk[0], tk[1], -tk[1], -tk[0]].forEach(v => s += `<line x1="${X(0)}" x2="${X(1)}" y1="${Y(v * f)}" y2="${Y(v * f)}" class="gl"/><text x="${X(0) - 8}" y="${Y(v * f) + 4}" text-anchor="end">${Math.abs(v)}</text>`);
    s += `<line x1="${X(0)}" x2="${X(1)}" y1="${mid}" y2="${mid}" class="z"/><text x="${X(0) - 8}" y="${mid + 4}" text-anchor="end">0</text>`;
    const un = MI() ? L('миль/ч', 'mph') : L('км/ч', 'km/h');
    s += `<text x="${X(0) + 6}" y="${Y(200) - 10}">${L('попутный', 'tailwind')}, ${un}</text><text x="${X(0) + 6}" y="${Y(-200) + 14}">${L('встречный', 'headwind')}, ${un}</text>`;
    s += `<path d="${d}" class="ar"/>`;
    const j = R.A.reduce((a, b) => b.sp > a.sp ? b : a, R.A[0]);
    if (j.sp >= 180) { const tx = `${L('струйное течение', 'jet stream')} ≈ ${spd(Math.round(j.sp / 10) * 10)}`, jx = X(j.f), wd = tx.length * 6.1 + 18, x0 = jx + 4 + wd <= X(1) ? jx + 4 : Math.max(X(0), jx - 4 - wd);
      s += `<line x1="${jx}" x2="${jx}" y1="${Y(220)}" y2="${Y(-220)}" class="jl"/><rect x="${x0.toFixed(1)}" y="${Y(200) - 4}" width="${wd.toFixed(1)}" height="20" rx="10" class="jb"/><text x="${(x0 + wd / 2).toFixed(1)}" y="${Y(200) + 10}" text-anchor="middle" class="jt">${tx}</text>`; }
    const H = Math.max(1, Math.round(hours)), step = H > 10 ? 2 : 1;
    const ks = []; for (let k = step; k / hours <= 1.001; k += step) ks.push(k);
    ks.forEach((k, i) => s += `<text x="${X(k / hours).toFixed(1)}" y="${h - 2}" text-anchor="middle">${k}${i === ks.length - 1 ? L(' ч', ' h') : ''}</text>`);
    return s + '</svg>';
  }
  // the globe: land, the route, and the wind at cruise height as moving lines (стиль экрана «Ветер» в приложении)
  let LAND50 = null;
  // wind by height: a second small file (6 levels, 2° grid) named in the pack's meta — как wxlLoad / wxlAt в приложении
  let WXL = null;
  async function wxlLoad(W){
    const w = W.m && W.m.wind; if (!w || w.v !== 1 || !w.text || !Array.isArray(w.levels)) return null;
    if (WXL && WXL.m.text === w.text) return WXL;
    const s = atob((await (await fetch(WXB + w.text)).text()).replace(/\s+/g, '')), u = new Int8Array(s.length);
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); u[i] = c > 127 ? c - 256 : c; }
    if (u.length !== w.nlat * w.nlon * w.levels.length * 2 * W.T.length) return null;
    return WXL = { m: w, b: u };
  }
  function wxlAt(W, li, c, ll, t){
    const m = WXL.m, b = WXL.b, T = W.T, n = m.nlat * m.nlon, L = m.levels.length, st = m.step || 2;
    let k = 0; while (k < T.length - 1 && T[k + 1] <= t) k++; const k2 = Math.min(T.length - 1, k + 1), w = k2 === k ? 0 : Math.max(0, Math.min(1, (t - T[k]) / (T[k2] - T[k])));
    const y = Math.max(0, Math.min(m.nlat - 1.0001, (m.lat0 - ll[1]) / st)), x = ((ll[0] - m.lon0) % 360 + 360) % 360 / st, y0 = Math.floor(y), x0 = Math.floor(x) % m.nlon, x1 = (x0 + 1) % m.nlon, fy = y - y0, fx = x - Math.floor(x);
    const one = q => { const o = ((q * L + li) * 2 + c) * n, v = (r, cc) => b[o + r * m.nlon + cc]; return (v(y0, x0) * (1 - fx) + v(y0, x1) * fx) * (1 - fy) + (v(y0 + 1, x0) * (1 - fx) + v(y0 + 1, x1) * fx) * fy; };
    return one(k) * (1 - w) + one(k2) * w;
  }
  async function windGlobe(cv, W, ap, bp, g, tW, reduce){
    const G = await geoLoad();
    const dpr = Math.min(2, window.devicePixelRatio || 1), S = cv.clientWidth || 440; cv.width = cv.height = Math.round(S * dpr);
    const ctx = cv.getContext('2d'), trail = document.createElement('canvas'); trail.width = trail.height = cv.width; const tc = trail.getContext('2d');
    // the wind field at one moment, 1° grid
    const nl = 181, no = 360, U = new Float32Array(nl * no), V = new Float32Array(nl * no);
    const fill = li => { for (let r = 0; r < nl; r++) for (let c = 0; c < no; c++) { const ll = [c, 90 - r], i = r * no + c;
      if (li == null) { U[i] = wxpAt(W, 'u250', ll, tW) || 0; V[i] = wxpAt(W, 'v250', ll, tW) || 0; } else { U[i] = wxlAt(W, li, 0, ll, tW) || 0; V[i] = wxlAt(W, li, 1, ll, tW) || 0; } } };
    fill(null);
    const uv = (lon, lat) => { const y = Math.max(0, Math.min(nl - 1.001, 90 - lat)), x = ((lon % 360) + 360) % 360, y0 = y | 0, x0 = x | 0, x1 = (x0 + 1) % no, fy = y - y0, fx = x - x0, i = (r, c) => r * no + c;
      const f = A => (A[i(y0, x0)] * (1 - fx) + A[i(y0, x1)] * fx) * (1 - fy) + (A[i(y0 + 1, x0)] * (1 - fx) + A[i(y0 + 1, x1)] * fx) * fy; return [f(U), f(V)]; };
    const A = [ap[6], ap[5]], B = [bp[6], bp[5]], mid = g.it(.5), d = d3.geoDistance(A, B);
    const base = S / 2 - 2, zz = S * .22 / Math.max(.02, Math.sin(Math.min(d / 2, 1.2))), scale = zz < base * 1.3 ? base : Math.min(base * 6, zz); // long routes: the whole globe; short ones: closer
    const P = d3.geoOrthographic().scale(scale * dpr).translate([cv.width / 2, cv.height / 2]).clipAngle(90).precision(.4).rotate([-mid[0], -mid[1] + (d > .4 ? 8 : 0)]);
    const path = d3.geoPath(P, ctx), grat = d3.geoGraticule10(), sphere = { type: 'Sphere' }, line = { type: 'LineString', coordinates: Array.from({ length: 65 }, (_, i) => g.it(i / 64)) };
    const vis = ll => d3.geoDistance(ll, [-P.rotate()[0], -P.rotate()[1]]) < Math.PI / 2 - .02;
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#111';
    function base_(){
      ctx.clearRect(0, 0, cv.width, cv.height);
      const r = P.scale(), cx = cv.width / 2, cy = cv.height / 2, gr = ctx.createRadialGradient(cx - r * .25, cy - r * .3, r * .1, cx, cy, r);
      gr.addColorStop(0, '#fbfaf7'); gr.addColorStop(1, '#e4e2dc'); ctx.fillStyle = gr; ctx.beginPath(); path(sphere); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.06)'; ctx.lineWidth = dpr * .6; ctx.beginPath(); path(grat); ctx.stroke();
      ctx.fillStyle = '#d9d7d1'; ctx.strokeStyle = '#c8c5be'; ctx.lineWidth = dpr * .5; ctx.beginPath(); path(LAND); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = dpr; ctx.beginPath(); path(sphere); ctx.stroke();
    }
    function top_(){
      ctx.save(); ctx.setLineDash([5 * dpr, 5 * dpr]); ctx.strokeStyle = '#333'; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); path(line); ctx.stroke(); ctx.restore();
      [[A, ap[0], 0], [B, bp[0], 1]].forEach(([ll, code, end]) => { if (!vis(ll)) return; const [x, y] = P(ll); ctx.beginPath(); ctx.arc(x, y, 5 * dpr, 0, 7);
        ctx.fillStyle = end ? ink : '#fff'; ctx.fill(); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = ink; ctx.stroke();
        const o = P(end ? A : B) || [x + 1, y], left = o[0] > x; // the code goes on the side away from the other airport
        ctx.font = `500 ${12 * dpr}px Jost, sans-serif`; ctx.fillStyle = ink; ctx.letterSpacing = 2 * dpr + 'px'; ctx.textAlign = left ? 'right' : 'left'; ctx.fillText(code, x + (left ? -10 : 10) * dpr, y + (o[1] > y ? -9 : 17) * dpr); ctx.textAlign = 'left'; });
    }
    let LAND = G.land; if (scale > base * 1.8) { try { LAND = LAND50 || (LAND50 = await (await fetch(ASSET + 'land50.json')).json()); } catch (e) {} } const parts = []; const NP = reduce ? 0 : Math.round(900 * (S / 440) ** 2);
    const spawn = p => { for (let k = 0; k < 20; k++) { const x = Math.random() * cv.width, y = Math.random() * cv.height, ll = P.invert([x, y]); if (ll && vis(ll)) { p.ll = ll; p.age = Math.random() * 80 | 0; return; } } p.ll = null; };
    let raf = 0, dirty = true;
    function frame(){
      if (!cv.isConnected) return;
      if (dirty) { base_(); dirty = false; snap = ctx.getImageData(0, 0, cv.width, cv.height); tc.clearRect(0, 0, trail.width, trail.height); }
      else ctx.putImageData(snap, 0, 0);
      if (NP) {
        tc.globalCompositeOperation = 'destination-in'; tc.fillStyle = 'rgba(0,0,0,.93)'; tc.fillRect(0, 0, trail.width, trail.height); tc.globalCompositeOperation = 'source-over';
        tc.lineCap = 'round';
        for (const p of parts) {
          if (!p.ll || p.age++ > 90) { spawn(p); continue; }
          const [u, v] = uv(p.ll[0], p.ll[1]), sp = Math.hypot(u, v), k = .003 / Math.max(1, scale / base);
          const nl2 = [p.ll[0] + u * k / Math.max(.2, Math.cos(p.ll[1] * Math.PI / 180)), p.ll[1] + v * k];
          if (!vis(nl2)) { p.ll = null; continue; }
          const a = P(p.ll), b = P(nl2); p.ll = nl2;
          tc.strokeStyle = `rgba(63,155,132,${Math.min(.9, .25 + sp / 70).toFixed(2)})`; tc.lineWidth = (.6 + Math.min(2, sp / 35)) * dpr;
          tc.beginPath(); tc.moveTo(a[0], a[1]); tc.lineTo(b[0], b[1]); tc.stroke();
        }
        ctx.drawImage(trail, 0, 0);
      } else if (reduce && !frame.still) { // no motion: short static streaks
        frame.still = true; ctx.lineCap = 'round';
        for (let n = 0; n < 1400; n++) { let ll = P.invert([Math.random() * cv.width, Math.random() * cv.height]); if (!ll || !vis(ll)) continue; ctx.beginPath(); let q = P(ll); ctx.moveTo(q[0], q[1]); let sp = 0;
          for (let k = 0; k < 10; k++) { const [u, v] = uv(ll[0], ll[1]); sp = Math.hypot(u, v); ll = [ll[0] + u * .02 / Math.max(.2, Math.cos(ll[1] * Math.PI / 180)), ll[1] + v * .02]; if (!vis(ll)) break; q = P(ll); ctx.lineTo(q[0], q[1]); }
          ctx.strokeStyle = `rgba(63,155,132,${Math.min(.9, .25 + sp / 70).toFixed(2)})`; ctx.lineWidth = (.6 + Math.min(2, sp / 35)) * dpr; ctx.stroke(); }
        snap = ctx.getImageData(0, 0, cv.width, cv.height);
      }
      top_();
      raf = NP ? requestAnimationFrame(frame) : 0;
    }
    let snap = null;
    for (let i = 0; i < NP; i++) parts.push({ ll: null, age: 0 });
    // drag to turn the globe
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, r: P.rotate() }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; const k = 75 / (P.scale() / dpr) ; P.rotate([drag.r[0] + (e.clientX - drag.x) * k, Math.max(-80, Math.min(80, drag.r[1] - (e.clientY - drag.y) * k))]); dirty = true; frame.still = false; parts.forEach(p => p.ll = null); if (!NP) frame(); });
    const end = () => { drag = null; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    // zoom: the + / − buttons (the page keeps the mouse wheel for scrolling)
    const zmin = base, zmax = Math.max(base, Math.min(base * 8, S * .36 / Math.max(.02, Math.sin(Math.min(d / 2, 1.2))))), home = P.rotate();
    const zoom = async f => { const n = Math.max(zmin, Math.min(zmax, P.scale() / dpr * f)); if (Math.abs(n - P.scale() / dpr) < .5) return;
      if (n > base * 1.8 && !LAND50) { try { LAND50 = await (await fetch(ASSET + 'land50.json')).json(); } catch (e) {} }
      if (n > base * 1.8 && LAND50) LAND = LAND50; P.scale(n * dpr); if (f > 1) P.rotate(home); dirty = true; frame.still = false; parts.forEach(p => p.ll = null); if (!NP) frame(); };
    frame();
    return { zoom, zoomable: zmax > base * 1.15, canZoom: () => [P.scale() / dpr > zmin + .5, P.scale() / dpr < zmax - .5], level(li){ fill(li); parts.forEach(p => p.ll = null); tc.clearRect(0, 0, trail.width, trail.height); frame.still = false; if (!NP) { dirty = true; frame(); } } };
  }
  // the flight card above the globe: the plane, departure and arrival in local time, and the arrival on the visitor's own clock
  const offMin = s => { const m = /([+-])(\d\d):?(\d\d)$/.exec(s || ''); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : null; };
  function flightCard(f, r){
    const d = f.departure || {}, a = f.arrival || {}, ds = d.scheduledTime || {}, as = a.scheduledTime || {}, ter = t => t ? L(`, терминал ${esc(t)}`, `, terminal ${esc(t)}`) : '';
    const it = [];
    if (f.aircraft && f.aircraft.model) it.push(`<div><span class="cap">${L('Самолёт', 'Aircraft')}</span><b>${esc(f.aircraft.model)}</b>${f.airline ? `<small>${esc(f.airline)}</small>` : ''}</div>`);
    if (ds.local) it.push(`<div><span class="cap">${L('Вылет', 'Departs')}</span><b>${tm(ds)}${L(' местное', ' local')}</b><small>${esc(r.a[CI])}${ter(d.terminal)}</small></div>`);
    if (as.local) { const t1 = Date.parse((as.utc || '').replace(' ', 'T')), ao = offMin(as.local), me = -new Date(t1).getTimezoneOffset();
      let you = '';
      if (isFinite(t1) && ao != null) { const df = ao - me, h = Math.abs(df) / 60, hs = Number.isInteger(h) ? String(h) : nf(Math.round(h * 10) / 10), my = new Date(t1).toLocaleTimeString(L('ru-RU', 'en-GB'), { hour: '2-digit', minute: '2-digit' });
        you = df === 0 ? L('то же время, что у вас', 'same time as yours') : L(`у вас будет ${my} · разница ${df > 0 ? '+' : '−'}${hs} ч`, `${my} your time · ${df > 0 ? '+' : '−'}${hs} h`); }
      it.push(`<div><span class="cap">${L('Прилёт', 'Arrives')}</span><b>${tm(as)}${L(' местное', ' local')}</b><small>${esc(r.b[CI])}${ter(a.terminal)}</small>${you ? `<small>${you}</small>` : ''}</div>`); }
    return it.length ? `<div class="wfl">${it.join('')}</div>` : '';
  }
  const LOCK = '<svg viewBox="0 0 12 14" width="10" height="12" aria-hidden="true"><rect x="1" y="6" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M3.5 6V4.2a2.5 2.5 0 0 1 5 0V6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  async function showWind(f, r){
    const el = $('cwind'); if (!el) return;
    const g = gc(r.a, r.b), t0 = Date.parse(((f.departure && f.departure.scheduledTime && f.departure.scheduledTime.utc) || '').replace(' ', 'T'));
    const t1 = Date.parse(((f.arrival && f.arrival.scheduledTime && f.arrival.scheduledTime.utc) || '').replace(' ', 'T'));
    const hours = isFinite(t0) && isFinite(t1) && t1 > t0 ? (t1 - t0) / 36e5 : g.km / 840 + .6;
    const tabs = `<div class="wtabs" role="tablist"><button type="button" class="lk" data-t="b">${L('Тряска', 'Bumps')} ${LOCK}</button><button type="button" class="lk" data-t="c">${L('Облака', 'Clouds')} ${LOCK}</button><button type="button" class="on" aria-selected="true">${L('Ветер', 'Wind')}</button><button type="button" class="lk" data-t="s">${L('Солнце', 'Sun')} ${LOCK}</button></div>`;
    el.hidden = false;
    el.innerHTML = `<div class="whd"><b>${esc(r.a[CI])} → ${esc(r.b[CI])}${f.number ? ' · ' + esc(f.number) : ''}</b>${unitsHtml()}</div>${flightCard(f, r)}
      <div class="wbody"><div class="wglobe"><div class="wcv"><canvas aria-label="${L('Глобус: ветер на высоте полёта и ваш маршрут', 'Globe: wind at flight height and your route')}" role="img"></canvas><div class="wzm" hidden><button type="button" data-z="1" aria-label="${L('Приблизить', 'Zoom in')}">+</button><button type="button" data-z="-1" aria-label="${L('Отдалить', 'Zoom out')}">−</button></div></div><p class="muted whint">${L('Потяните, чтобы повернуть', 'Drag to turn')}</p></div>
      <div class="wside">${tabs}<p class="wlock" hidden></p><div class="wtxt"><p class="muted">${L('Смотрим ветер на маршруте…', 'Checking the wind on your route…')}</p></div>
      <div class="wcta"><p>${L('Тряска, облака и солнце на этом рейсе — только в приложении Lull.', 'Bumps, clouds and sun on this flight are only in the Lull app.')}</p><a class="pill dark" href="https://apps.apple.com/app/id6835087575">${L('Взять этот рейс в Lull', 'Take this flight to Lull')}</a></div></div></div>`;
    el.querySelector('.wtabs').addEventListener('click', e => { const b = e.target.closest('.lk'); if (!b) return; const n = el.querySelector('.wlock'); n.hidden = false;
      n.textContent = L(`«${b.textContent.trim()}» — только в приложении Lull. На сайте бесплатно показываем ветер.`, `“${b.textContent.trim()}” is only in the Lull app. Here on the website the wind is free.`); });
    let W; try { W = await wxpLoad(); } catch (e) { el.querySelector('.wtxt').innerHTML = `<p class="v">${L('Сейчас проверить не получилось.', 'Couldn’t check right now.')}</p>`; return; }
    const inPack = isFinite(t0) && t0 <= W.T[W.T.length - 1] + 3 * 36e5 && t0 + hours * 36e5 >= W.T[0] - 3 * 36e5;
    const R = inPack ? windAlong(W, g, t0, hours) : null;
    const run = String(new Date(W.m.run).getUTCHours()).padStart(2, '0'), md = W.m.src === 'gfs' ? 'NOAA GFS' : 'ECMWF';
    const now = Date.now(), tW = R ? t0 + hours * 18e5 : Math.max(W.T[0], Math.min(W.T[W.T.length - 1], now));
    const alt = () => MI() ? L('около 34 000 фт', 'about 34,000 ft') : L('около 10 км', 'about 10 km');
    let gli = null, X = null; // the height the graph shows: null = cruise (the pack's 10.4 km), else a level of the small wind file
    const hkm = km => MI() ? L(`около ${(Math.round(km * 3.28084) * 1000).toLocaleString('ru-RU')} фт`, `about ${(Math.round(km * 3.28084) * 1000).toLocaleString('en-US')} ft`) : L(`${nf(km)} км`, `${nf(km)} km`);
    const graph = () => { if (gli == null || !X) return `<p class="gcap">${X ? L(`Ветер по ходу полёта на высоте ${hkm(X.m.km[X.m.levels.indexOf(250)])} — высота полёта`, `Wind along the flight at ${hkm(X.m.km[X.m.levels.indexOf(250)])}, cruise height`) : L('Ветер по ходу полёта на высоте полёта', 'Wind along the flight at cruise height')}</p>${windGraph(R, hours)}`;
      const RG = windAlong(W, g, t0, hours, (ll, t) => [wxlAt(W, gli, 0, ll, t), wxlAt(W, gli, 1, ll, t)]);
      return RG ? `<p class="gcap">${L(`Ветер по ходу полёта на высоте ${hkm(X.m.km[gli])}`, `Wind along the flight at ${hkm(X.m.km[gli])}`)}</p>${windGraph(RG, hours)}` : ''; };
    const paint = () => { const t = el.querySelector('.wtxt'); if (!t) return; t.innerHTML = R
      ? `<p class="v">${L('«', '“')}${esc(windText(R))}${L('»', '”')}</p><p class="src">${L(`Прогноз: ${md}, расчёт ${run}:00 UTC, ветер на высоте ${alt()}. Прогноз, а не обещание.`, `Forecast: ${md}, run ${run}:00 UTC, wind at ${alt()}. A forecast, not a promise.`)}</p>${graph()}`
      : `<p class="v">${L('Прогноз ветра на ваш рейс появится примерно за сутки до вылета.', 'The wind forecast for your flight appears about a day before takeoff.')}</p><p class="src">${L(`На глобусе — ветер на высоте полёта сейчас. ${md}, расчёт ${run}:00 UTC.`, `The globe shows the wind at flight height now. ${md}, run ${run}:00 UTC.`)}</p>`; };
    paint(); onUnits.length = Math.min(onUnits.length, 1); onUnits.push(paint);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let GL = null;
    try { GL = await windGlobe(el.querySelector('canvas'), W, r.a, r.b, g, tW, reduce); } catch (e) { console.error('globe', e); el.querySelector('.wglobe').hidden = true; return; }
    const zm = el.querySelector('.wzm'), zs = () => { const [o, i] = GL.canZoom(); zm.children[0].disabled = !i; zm.children[1].disabled = !o; };
    zm.hidden = !GL.zoomable; zs(); zm.addEventListener('click', async e => { const b = e.target.closest('[data-z]'); if (!b || b.disabled) return; await GL.zoom(+b.dataset.z > 0 ? 1.6 : 1 / 1.6); zs(); });
    // heights, as the pill bar on the app's wind screen: the pack's 10.4 km first, the others from the small wind file
    try { X = await wxlLoad(W); } catch (e) {}
    if (!X) return;
    const bar = document.createElement('div'); bar.className = 'wla'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', L('Высота', 'Height'));
    let cur = X.m.levels.indexOf(250);
    const hl = km => MI() ? `${Math.round(km * 3.28084)}k` : nf(km);
    const draw = () => { bar.innerHTML = `<span class="u">${MI() ? L('фт', 'ft') : L('км', 'km')}</span>` + X.m.km.map((km, i) => `<button type="button" data-li="${i}" aria-pressed="${i === cur}">${hl(km)}</button>`).join(''); };
    draw(); paint(); el.querySelector('.whint').before(bar); onUnits.push(draw);
    bar.addEventListener('click', e => { const b = e.target.closest('[data-li]'); if (!b) return; cur = +b.dataset.li; draw(); const li = X.m.levels[cur] === 250 ? null : cur; GL.level(li); gli = li; paint(); });
  }
  const box = $('cr-fl'), say = html => box.innerHTML = html;
  const tm = s => (s && s.local ? s.local.slice(11, 16) : '—');
  let flights = [];
  let lastRoute = null;
  // the chosen flight: its weather is the wind block below the card (the bumps phrase is in the app now)
  function showVerdict(i){
    [...box.querySelectorAll('.fl button')].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const out = box.querySelector('.verdict'); if (out) out.hidden = true;
    const rr = $('cr-r'); if (rr) rr.textContent = L('Ветер на маршруте — ниже. Тряска, облака и солнце — в приложении Lull.', 'The wind on your route is below. Bumps, clouds and sun are in the Lull app.');
  }
  box.addEventListener('click', e => { const b = e.target.closest('.fl button'); if (!b) return; const i = +b.dataset.i; showVerdict(i); showWind(flights[i], lastRoute).then(() => { const el = $('cwind'); if (el && !el.hidden) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }); });
  window.__lullWind = showWind;

  async function search(){
    await load(); const r = route(); lastRoute = r;
    if (!r) { say(L('<p class="note">Выберите оба аэропорта из списка.</p>', '<p class="note">Choose both airports from the list.</p>')); return; }
    const d = $('cf-d');
    $('cr-d').textContent = new Date(d.value + 'T12:00').toLocaleDateString(L('ru-RU', 'en-GB'), { day: 'numeric', month: 'long' });
    const cres = $('cres'); if (cres && cres.hidden) { cres.hidden = false; }
    say(L('<p class="muted">Ищем рейсы…</p>', '<p class="muted">Looking for flights…</p>')); $('cf-go').disabled = true;
    try {
      const t = await tsToken();
      const res = await fetch(`${API}?a=${r.a[0]}&b=${r.b[0]}&d=${d.value}&t=${encodeURIComponent(t)}`);
      const j = await res.json().catch(() => ({}));
      if (res.status === 429 && j.error === 'daily') say(L(`<p class="note">Сегодня вы уже искали ${j.limit} раз. Остальные рейсы — в приложении Lull.</p>`, `<p class="note">You have searched ${j.limit} times today. More flights are in the Lull app.</p>`));
      else if (j.fallback || !res.ok) say(L('<p class="note">Расписание сейчас не показываем. Маршрут выше посчитан, а точные рейсы — в приложении Lull.</p>', '<p class="note">Schedules are not shown right now. The route above is worked out; exact flights are in the Lull app.</p>'));
      else if (j.error === 'out of range') say(L('<p class="muted">Рейсы появятся ближе к дате.</p>', '<p class="muted">Flights will appear closer to the date.</p>'));
      else if (!Array.isArray(j) || !j.length) say(L('<p class="muted">Прямых рейсов на этот день не нашли.</p>', '<p class="muted">No direct flights found on this day.</p>'));
      else {
        flights = j.slice(0, 8);
        say(L('<p class="muted" style="margin-bottom:6px">Выберите рейс — покажем погоду в пути.</p>', '<p class="muted" style="margin-bottom:6px">Choose a flight to see the weather on your route.</p>') + '<ul class="fl">' + flights.map((f, i) => `<li><button type="button" data-i="${i}" aria-pressed="false"><b>${tm(f.departure && f.departure.scheduledTime)}</b><span>${esc(f.number || '')} · ${esc(f.airline || '')}</span><em>${L('прилёт', 'arrives')} ${tm(f.arrival && f.arrival.scheduledTime)}</em></button></li>`).join('') + '</ul>'
          + (j.length > 8 ? L(`<p class="muted" style="margin-top:8px">И ещё ${j.length - 8} — в приложении.</p>`, `<p class="muted" style="margin-top:8px">${j.length - 8} more in the app.</p>`) : '')
          + (res.headers.get('x-site-left') === '0' ? L('<p class="muted" style="margin-top:8px">Это был последний поиск на сегодня. Дальше — в приложении.</p>', '<p class="muted" style="margin-top:8px">That was your last search for today. Carry on in the app.</p>') : '')
          + '<div class="verdict" hidden></div>');
      }
    } catch (err) { say(L('<p class="note">Не удалось связаться с сервером. Маршрут выше посчитан, а точные рейсы — в приложении Lull.</p>', '<p class="note">Couldn’t reach the server. The route above is worked out; exact flights are in the Lull app.</p>')); }
    finally { $('cf-go').disabled = false; }
  }
  $('cf').addEventListener('submit', e => { e.preventDefault(); search(); });
  // the search in the first screen fills the same form below and runs it there
  const hf = $('hf');
  if (hf) hf.addEventListener('submit', e => {
    e.preventDefault();
    for (const [from, to] of [['hf-a', 'cf-a'], ['hf-b', 'cf-b']]) { $(to).value = $(from).value; $(to).dataset.code = $(from).dataset.code || ''; }
    $('cf-d').value = $('hf-d').value;
    $('check').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    search();
  });
  window.__lullSearch = search;
  window.__lullTest = { verdict, load, ap: c => BY[c] };
})();
