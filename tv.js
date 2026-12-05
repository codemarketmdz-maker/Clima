/* TiempoMDZ · modo TV. JARAtiempoMDZ. Se activa SOLO al abrir  https://…/Clima/tv/  (o con ?tv=1 al final de la dirección normal).
   - Botones grandes con teclas F1 a F10 (también teclas 1-9 y 0), táctil, mouse, flechas y OK del control remoto.
   - Selector de los 18 departamentos de Mendoza: acerca el mapa y muestra hoy + 3 días.
   No cambia nada de la web normal: usa los mismos botones y capas que ya existen. */
(function () {
  'use strict';
  if (!/[?&]tv(=1|=true)?(&|#|$)/.test(location.search) && !/\/tv\/?(index\.html)?$/.test(location.pathname)) return;

  /* nombre, latitud, longitud, zoom (centros aproximados de cada departamento) */
  const DEPS = [
    ['Capital', -32.8908, -68.8272, 12], ['Godoy Cruz', -32.9270, -68.8450, 12], ['Guaymallén', -32.8900, -68.7600, 11],
    ['Las Heras', -32.8530, -68.8280, 11], ['Lavalle', -32.7170, -68.5830, 10], ['Luján de Cuyo', -33.0330, -68.8830, 11],
    ['Maipú', -32.9830, -68.7830, 11], ['San Martín', -33.0830, -68.4670, 11], ['Junín', -33.1500, -68.4830, 12],
    ['Rivadavia', -33.1900, -68.4670, 11], ['Santa Rosa', -33.2500, -68.1500, 10], ['La Paz', -33.4600, -67.5500, 10],
    ['San Carlos', -33.7670, -69.0500, 10], ['Tunuyán', -33.5670, -69.0170, 10], ['Tupungato', -33.3670, -69.1500, 10],
    ['San Rafael', -34.6170, -68.3330, 9], ['General Alvear', -34.9670, -67.7000, 9], ['Malargüe', -35.4670, -69.5830, 8]
  ];
  const $ = id => document.getElementById(id);
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const LSget = k => safe(() => localStorage.getItem(k));
  const LSset = (k, v) => safe(() => localStorage.setItem(k, v));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  document.documentElement.classList.add('tv');
  document.body.classList.add('tv');
  const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = 'tv.css?v=7'; document.head.appendChild(lk);

  /* ---------- botones F1 a F10 ---------- */
  const chip = k => { const b = document.querySelector('.mx-dock .mx-chip[data-k="' + k + '"]'); if (b) b.click(); };
  const chipOn = k => () => { const b = document.querySelector('.mx-dock .mx-chip[data-k="' + k + '"]'); return !!(b && b.classList.contains('on')); };
  const radarOpen = () => { const m = $('rdModal'); return !!(m && m.classList.contains('active')); };
  const BTNS = [
    ['F1', '☁️', 'Nubes', () => chip('ir'), chipOn('ir')],
    ['F2', '🌧️', 'Lluvia', () => chip('rain'), chipOn('rain')],
    ['F3', '⚡', 'Rayos', () => chip('rayos'), chipOn('rayos')],
    ['F4', '💨', 'Viento', () => chip('wind'), chipOn('wind')],
    ['F5', '🧭', 'Rumbo', () => chip('dir'), chipOn('dir')],
    ['F6', '🌡️', 'Temp.', () => chip('temp'), chipOn('temp')],
    ['F7', '📍', 'Estaciones', () => chip('stn'), chipOn('stn')],
    ['F8', '🔔', 'Alertas', () => chip('act:alerts'), null],
    ['F9', '📡', 'Radar SMN', () => { if (radarOpen()) { const c = $('rdClose'); if (c) c.click(); } else if (typeof window.openRadar === 'function') window.openRadar(); }, radarOpen],
    ['F10', '⛶', 'Pantalla', () => { safe(() => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }); }, () => !!document.fullscreenElement]
  ];

  let root, listEl, deptEl, selBtn, fcEl, barEl, idx = 0, token = 0, fcTimer = 0, rayTimer = 0, lastFc = null;

  function build() {
    const wrap = $('mapWrap') || document.body;
    root = document.createElement('div'); root.id = 'tv';
    root.innerHTML =
      '<div class="tv-top"><div class="tv-dept" id="tvDept"><button type="button" class="tv-dsel" id="tvSel" aria-haspopup="listbox" aria-expanded="false"><span>📍</span><span class="nm">Departamento</span><span class="hint">▾ cambiar (D)</span></button>' +
      '<div class="tv-list" id="tvList" role="listbox" aria-label="Departamentos de Mendoza"></div><div class="tv-note">Al elegir uno, el mapa se acerca a ese departamento</div></div>' +
      '<div class="tv-fc" id="tvFc" aria-live="polite"></div><button type="button" class="tv-ft" id="tvFt"></button></div><div class="tv-bar" id="tvBar" role="toolbar" aria-label="Capas y funciones"></div>';
    wrap.appendChild(root);
    deptEl = $('tvDept'); selBtn = $('tvSel'); listEl = $('tvList'); fcEl = $('tvFc'); barEl = $('tvBar');
    DEPS.forEach((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.setAttribute('role', 'option'); b.textContent = d[0]; b.onclick = () => choose(i); listEl.appendChild(b); });
    BTNS.forEach(([k, ic, tx, fn]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tv-btn'; b.dataset.k = k;
      b.setAttribute('aria-label', (k === 'F10' ? 'Pantalla completa' : tx) + ' (tecla ' + k + ')');
      b.innerHTML = '<span class="e">' + ic + '</span><span class="l">' + esc(tx) + '</span><span class="k">' + k + '</span>';
      b.onclick = () => { fn(); setTimeout(syncOn, 120); }; barEl.appendChild(b);
    });
    selBtn.onclick = () => toggleList();
    $('tvFt').onclick = () => setFc(fcEl.classList.contains('off'));
    setFc(LSget('tv_fc') !== '0');
  }

  function setFc(show) {
    fcEl.classList.toggle('off', !show); LSset('tv_fc', show ? '1' : '0');
    const t = $('tvFt'); t.textContent = show ? '✕' : '📅 Pronóstico'; t.title = show ? 'Cerrar el pronóstico (P)' : 'Mostrar el pronóstico (P)'; t.setAttribute('aria-label', t.title);
  }
  function syncOn() {
    barEl.querySelectorAll('.tv-btn').forEach((b, i) => { const f = BTNS[i][4]; b.classList.toggle('on', !!(f && safe(f, false))); });
  }

  /* ---------- selector de departamentos ---------- */
  const listOpen = () => deptEl.classList.contains('open');
  function toggleList(force) {
    const open = force == null ? !listOpen() : force;
    deptEl.classList.toggle('open', open); selBtn.setAttribute('aria-expanded', String(open));
    if (open) { const cur = listEl.querySelector('[data-i="' + idx + '"]'); if (cur) cur.focus(); }
    else if (document.activeElement && listEl.contains(document.activeElement)) selBtn.focus();
  }
  function markSel() {
    listEl.querySelectorAll('button').forEach(b => { const on = +b.dataset.i === idx; b.classList.toggle('sel', on); b.setAttribute('aria-selected', String(on)); });
    selBtn.querySelector('.nm').textContent = DEPS[idx][0];
  }
  function choose(i, keepList) {
    idx = (i + DEPS.length) % DEPS.length; LSset('tv_dept', String(idx)); markSel();
    const d = DEPS[idx];
    safe(() => { located = true; });                       // que el GPS no vuelva a mover el mapa
    safe(() => map.setView([d[1], d[2]], d[3], { animate: true }));
    if (!keepList) toggleList(false);
    loadForecast();
  }

  /* ---------- pronóstico: hoy + 3 días ---------- */
  const WX = c => c === 0 ? ['☀️', 'Despejado'] : c === 1 ? ['🌤️', 'Mayormente despejado'] : c === 2 ? ['⛅', 'Parcialmente nublado'] : c === 3 ? ['☁️', 'Nublado'] :
    (c === 45 || c === 48) ? ['🌫️', 'Niebla'] : (c >= 51 && c <= 57) ? ['🌦️', 'Llovizna'] : (c >= 61 && c <= 67) ? ['🌧️', 'Lluvia'] :
    (c >= 71 && c <= 77) ? ['🌨️', 'Nieve'] : (c >= 80 && c <= 82) ? ['🌦️', 'Chubascos'] : (c === 85 || c === 86) ? ['🌨️', 'Nevadas'] :
    c === 95 ? ['⛈️', 'Tormenta'] : (c === 96 || c === 99) ? ['⛈️', 'Tormenta con granizo'] : ['🌡️', 'Variable'];
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const R = v => v == null ? '–' : Math.round(v);
  const cache = {};
  async function jget(url, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || 9000);
    try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  function card(j, i, now) {
    const dd = j.daily, code = dd.weather_code[i], w = WX(code), t = dd.time[i], dt = new Date(t + 'T12:00:00');
    const lbl = i === 0 ? 'Hoy · ' + DOW[dt.getDay()].toLowerCase() + ' ' + dt.getDate() : DOW[dt.getDay()] + ' ' + dt.getDate();
    const wind = R(dd.wind_speed_10m_max[i]), gust = R(dd.wind_gusts_10m_max[i]), pp = dd.precipitation_probability_max[i], mm = dd.precipitation_sum[i];
    const strong = (dd.wind_gusts_10m_max[i] || 0) >= 55 ? ' · viento fuerte' : '';
    const hoy = i === 0;
    return '<div class="tv-d' + (hoy ? ' hoy' : '') + '"><div class="q">' + esc(lbl) + (hoy && now != null ? ' · ahora ' + R(now) + '°' : '') + '</div>' +
      '<div class="r"><span class="ic">' + w[0] + '</span><span class="tm">' + R(dd.temperature_2m_max[i]) + '° <small>/ ' + R(dd.temperature_2m_min[i]) + '°</small></span></div>' +
      '<div class="ds"><b>' + esc(w[1]) + '</b>' + esc(strong) + '</div>' +
      '<div class="ds">💧' + (pp == null ? '–' : pp + '%') + (mm >= 1 ? ' ' + R(mm) + 'mm' : '') + ' 💨' + wind + (hoy ? ' (ráf. ' + gust + ')' : '') + ' km/h</div>' +
      (hoy ? '<div id="tvRay" class="ds"></div><div id="tvAl"></div>' : '') + '</div>';
  }
  async function loadForecast() {
    const my = ++token, d = DEPS[idx]; clearTimeout(fcTimer);
    const c = cache[idx];
    if (c && Date.now() - c.at < 10 * 60e3) { paint(c.j, my); return; }
    fcEl.innerHTML = '<div class="tv-msg">Cargando el pronóstico de ' + esc(d[0]) + '…</div>';
    try {
      const j = await jget('https://api.open-meteo.com/v1/forecast?latitude=' + d[1] + '&longitude=' + d[2] +
        '&current=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max' +
        '&timezone=America%2FArgentina%2FMendoza&forecast_days=4&wind_speed_unit=kmh', 10000);
      if (!j || !j.daily || !j.daily.time) throw new Error('sin datos');
      cache[idx] = { at: Date.now(), j }; if (my === token) paint(j, my);
    } catch (e) {
      if (my !== token) return;
      fcEl.innerHTML = '<div class="tv-msg">No pude traer el pronóstico de ' + esc(d[0]) + ' ahora. Reintento en un minuto.</div>';
      fcTimer = setTimeout(loadForecast, 60e3);
    }
  }
  function paint(j, my) {
    const now = j.current ? j.current.temperature_2m : null;
    fcEl.innerHTML = [0, 1, 2, 3].map(i => j.daily.time[i] != null ? card(j, i, now) : '').join('');
    fcTimer = setTimeout(loadForecast, 15 * 60e3);
    extras(my);
  }
  /* rayos cercanos y avisos oficiales del SMN para el departamento elegido */
  async function extras(my) {
    const d = DEPS[idx], ray = $('tvRay'), al = $('tvAl');
    if (ray) {
      try {
        const feed = await window.fetchRayos(60000);
        if (my !== token || !$('tvRay')) return;
        if (!feed) $('tvRay').textContent = '⚡ Rayos: sin datos';
        else {
          const age = feed.t ? Math.round((Date.now() - feed.t) / 60e3) : null, s = window.lightningSummary(feed, d[1], d[2], Date.now(), 50);
          $('tvRay').textContent = '⚡ ' + (age != null && age > 15 ? 'Rayos (datos de hace ' + age + ' min): ' : '') + (s.n10 ? s.n10 + ' en 10 min a menos de 50 km' + (s.nearKm != null ? ' · más cercano a ' + s.nearKm + ' km' : '') : 'sin rayos cerca (50 km)');
        }
      } catch (e) { if ($('tvRay')) $('tvRay').textContent = ''; }
    }
    if (al) {
      try {
        const a = await window.fetchOfficialAlertsForPoint({ name: d[0], lat: d[1], lon: d[2] });
        if (my !== token || !$('tvAl')) return;
        const down = /no disponible/i.test(String(window.officialAlertsStatus || ''));
        $('tvAl').innerHTML = down ? '<div class="ds">⚠️ No pude consultar los avisos del SMN ahora</div>' : a && a.length ? a.slice(0, 2).map(x => '<div class="al' + (x.level >= 3 ? ' l3' : '') + '">⚠️ ' + esc(x.title) + '</div>').join('') : '<div class="ok">✅ Sin avisos del SMN para este departamento</div>';
      } catch (e) { }
    }
    clearTimeout(rayTimer); rayTimer = setTimeout(() => { if (my === token) extras(my); }, 3 * 60e3);
  }

  /* ---------- teclado, flechas y control remoto ---------- */
  const typing = t => t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t && t.isContentEditable);
  const modalOpen = () => !!document.querySelector('.mx-sheet.show, .modal-bg.active');
  function closeTop() {
    if (listOpen()) { toggleList(false); return true; }
    const sh = document.querySelector('.mx-sheet.show');
    if (sh && window.__mx && window.__mx.sheet) { window.__mx.sheet.close(); return true; }
    const m = document.querySelector('.modal-bg.active .close-btn');
    if (m) { m.click(); return true; }
    return false;
  }
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  function move(dir) {
    const els = [...document.querySelectorAll(listOpen() ? '#tvList button' : '#tvSel, #tvFt, #tvBar .tv-btn')].filter(vis);
    if (!els.length) return;
    let a = document.activeElement;
    if (!els.includes(a)) { (listOpen() ? (listEl.querySelector('.sel') || els[0]) : els.find(e => e.dataset.k === 'F1') || els[0]).focus(); return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
    els.forEach(e => {
      if (e === a) return; const q = e.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy; let p, s;
      if (dir === 'ArrowLeft') { if (dx > -4) return; p = -dx; s = Math.abs(dy); } else if (dir === 'ArrowRight') { if (dx < 4) return; p = dx; s = Math.abs(dy); }
      else if (dir === 'ArrowUp') { if (dy > -4) return; p = -dy; s = Math.abs(dx); } else { if (dy < 4) return; p = dy; s = Math.abs(dx); }
      const sc = p + s * 2; if (sc < bs) { bs = sc; best = e; }
    });
    if (best) best.focus(); else if (!listOpen() && (dir === 'ArrowLeft' || dir === 'ArrowRight') && a.id === 'tvSel') choose(idx + (dir === 'ArrowRight' ? 1 : -1), true);
  }
  function run(k) { const i = BTNS.findIndex(b => b[0] === k); if (i < 0) return; const b = barEl.children[i]; b.classList.add('on'); BTNS[i][3](); setTimeout(syncOn, 150); }
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return;
    const k = e.key;
    if (/^F([1-9]|10)$/.test(k)) { e.preventDefault(); e.stopPropagation(); run(k); return; }
    if (!modalOpen() || k === 'Escape') {
      if (/^[1-9]$/.test(k) && !listOpen()) { e.preventDefault(); run('F' + k); return; }
      if (k === '0' && !listOpen()) { e.preventDefault(); run('F10'); return; }
    }
    if (k === 'Escape' || k === 'Backspace' || k === 'BrowserBack') { if (closeTop()) { e.preventDefault(); e.stopPropagation(); } return; }
    if (k === 'p' || k === 'P') { if (!modalOpen()) { e.preventDefault(); setFc(fcEl.classList.contains('off')); } return; }
    if (k === 'd' || k === 'D') { if (!modalOpen()) { e.preventDefault(); toggleList(); } return; }
    if (k === '+' || k === '=') { safe(() => map.zoomIn()); return; }
    if (k === '-' || k === '_') { safe(() => map.zoomOut()); return; }
    if (/^Arrow(Left|Right|Up|Down)$/.test(k) && !modalOpen()) { e.preventDefault(); e.stopPropagation(); move(k); }
  }, true);

  function brand() {
    safe(() => { const bn = document.querySelector('#appHead .bn'); if (bn) bn.innerHTML = '<span class="jara">JARA</span>tiempo<b>MDZ</b>'; });
    safe(() => { const i = document.querySelector('#appHead .hIcon'); if (i) i.src = 'tv/jara-icon.svg'; });
    safe(() => { document.title = 'JARAtiempoMDZ'; document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]').forEach(l => { l.href = 'tv/jara-icon.svg'; l.removeAttribute('sizes'); l.type = 'image/svg+xml'; }); });
  }
  /* los círculos de tormenta del mapa explican qué son al pasar el mouse (o tocar) */
  const CELL = {
    '#f9a825': ['🌦️ Tormenta débil', 'Lluvia o chaparrones leves'],
    '#c62828': ['⛈️ Tormenta fuerte', 'Lluvia intensa y actividad eléctrica'],
    '#7b1fa2': ['🧊 Tormenta severa / granizo', 'Posible granizo: topes de nube muy fríos o tormenta muy inestable']
  };
  function tipCells() {
    safe(() => {
      if (typeof overlay === 'undefined' || !overlay.eachLayer) return;
      overlay.eachLayer(l => {
        if (l._tvTip || !l.options || !l.getRadius) return;
        const c = CELL[String(l.options.color || '').toLowerCase()]; if (!c) return;
        l._tvTip = 1;
        const km = Math.round(l.getRadius() / 1000);
        l.bindTooltip('<div style="max-width:260px;white-space:normal"><b>' + c[0] + '</b><br>' + c[1] + '.<br><span style="opacity:.85">Zona de unos ' + km + ' km de radio donde el modelo meteorológico indica este tipo de tormenta ahora.</span></div>', { sticky: true, direction: 'top', opacity: .97 });
      });
    });
  }
  function init() {
    if ($('tv')) return;
    setInterval(tipCells, 2000);
    brand();
    build();
    safe(() => map.keyboard.disable());                      // las flechas mueven el foco, no el mapa
    const saved = parseInt(LSget('tv_dept'), 10);
    idx = saved >= 0 && saved < DEPS.length ? saved : 0;
    markSel(); choose(idx, true); syncOn();
    // el mapa se mide de nuevo cuando cambia el tamaño del lugar donde está (sin esto queda una franja sin mapa abajo)
    const fix = () => safe(() => map.invalidateSize({ animate: false }));
    [150, 700, 1600, 3500].forEach(t => setTimeout(fix, t)); window.addEventListener('resize', fix);
    safe(() => { const w = $('mapWrap'); if (w && window.ResizeObserver) new ResizeObserver(fix).observe(w); });
    setInterval(syncOn, 800);
  }
  if (document.readyState === 'complete') setTimeout(init, 300); else window.addEventListener('load', () => setTimeout(init, 300));
})();
