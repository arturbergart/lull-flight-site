// «Проверьте свой рейс»: маршрут считается здесь (бесплатно), рейсы — с сервера Lull (/site/departures)
// с невидимой проверкой «не робот». Правила сервера: 5 поисков в день, своя доля квоты, иначе — маршрут без расписания.
// Выбранный рейс → одна фраза о погоде; подробности — в приложении.
{
  const API = 'https://lull-api.lullflight.workers.dev/site/departures';
  const SITEKEY = '0x4AAAAAAGgbLInsOPymwqWq'; // Cloudflare Turnstile, открытый ключ (lullflight.app)
  const $ = id => document.getElementById(id);
  const EN = document.documentElement.lang === 'en', L = (ru, en) => EN ? en : ru; // one script for both pages
  const CI = EN ? 2 : 1, CO = EN ? 4 : 3; // city / country columns in airports.json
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
      const fmt = v => { const x = new Date(v + 'T00:00'), dd = Math.round((x - d0) / 864e5);
        const w = dd === 0 ? L('Сегодня', 'Today') : dd === 1 ? L('Завтра', 'Tomorrow') : x.toLocaleDateString(loc, { weekday: 'short' });
        return `${w}, ${x.toLocaleDateString(loc, { day: 'numeric', month: 'long' })}`; };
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
    $('cr-t').textContent = `${a[CI]} → ${b[CI]}`; $('cr-km').textContent = (km >= 1000 ? Math.round(km / 10) * 10 : Math.round(km)).toLocaleString(L('ru-RU','en-GB')) + L(' км',' km');
    $('cr-min').textContent = L(`≈ ${Math.floor(min / 60)} ч ${String(min % 60).padStart(2, '0')} мин`, `≈ ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);
    return { a, b };
  }
  load().then(route);
  document.addEventListener('picked', route);

  // ---------- Turnstile: invisible, one token per search ----------
  let tsReady = null, tsId = null;
  function turnstile(){
    if (!tsReady) tsReady = new Promise((ok, no) => {
      window.lullTs = () => ok(); const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=lullTs'; s.async = true; s.onerror = () => no(new Error('ts')); document.head.appendChild(s);
    });
    return tsReady.then(() => new Promise((ok, no) => {
      const opts = { sitekey: SITEKEY, size: 'invisible', execution: 'execute', callback: t => ok(t), 'error-callback': () => no(new Error('ts')) };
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
  const box = $('cr-fl'), say = html => box.innerHTML = html;
  const tm = s => (s && s.local ? s.local.slice(11, 16) : '—');
  let flights = [];
  let lastRoute = null;
  async function showVerdict(i){
    [...box.querySelectorAll('.fl button')].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const out = box.querySelector('.verdict'), f = flights[i], head = `<span class="cap">${L('Погода в пути', 'Weather on your route')} · ${esc(f.number || '')}</span>`;
    out.hidden = false; out.innerHTML = head + `<p class="muted" style="margin-top:8px">${L('Смотрим прогноз…', 'Checking the forecast…')}</p>`;
    const rr = $('cr-r'); if (rr) rr.textContent = L('Подробная погода в пути и помощь в полёте — в приложении.', 'Detailed weather on your route and help in flight are in the app.');
    let v; try { v = await verdict(f, lastRoute); } catch (e) { v = { fail: true }; }
    if (box.querySelector('.verdict') !== out) return;
    out.innerHTML = head + (v.later ? L('<p class="v">Прогноз на маршрут появится примерно за сутки до вылета.</p><p class="muted">В приложении Lull он появится сам.</p>', '<p class="v">The route forecast appears about a day before takeoff.</p><p class="muted">In the Lull app it shows up by itself.</p>')
      : v.fail || v.none ? L('<p class="v">Сейчас проверить не получилось.</p><p class="muted">Погода в пути для этого рейса — в приложении Lull.</p>', '<p class="v">Couldn’t check right now.</p><p class="muted">Weather on your route for this flight is in the Lull app.</p>')
      : `<p class="v">${L('«','“')}${esc(v.text)}${L('»','”')}</p><p class="muted">${L('Где именно, облака, ветер и солнце — в Lull. Первая проверка бесплатно.', 'Exactly where, plus clouds, wind and sun, in Lull. Your first check is free.')}</p><p class="muted" style="font-size:12px;margin-top:8px">${esc(v.src)} ${L('Официальные предупреждения о тряске — в приложении.', 'Official turbulence warnings are in the app.')}</p>`);
  }
  box.addEventListener('click', e => { const b = e.target.closest('.fl button'); if (b) showVerdict(+b.dataset.i); });

  async function search(){
    await load(); const r = route(); lastRoute = r;
    if (!r) { say(L('<p class="note">Выберите оба аэропорта из списка.</p>', '<p class="note">Choose both airports from the list.</p>')); return; }
    const d = $('cf-d');
    $('cr-d').textContent = new Date(d.value + 'T12:00').toLocaleDateString(L('ru-RU', 'en-GB'), { day: 'numeric', month: 'long' });
    const cres = $('cres'); if (cres && cres.hidden) { cres.hidden = false; }
    say(L('<p class="muted">Ищем рейсы…</p>', '<p class="muted">Looking for flights…</p>')); $('cf-go').disabled = true;
    try {
      const t = await turnstile();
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
}
