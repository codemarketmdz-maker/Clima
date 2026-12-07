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
  const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = 'tv.css?v=15'; document.head.appendChild(lk);

  /* ---------- botones F1 a F10 ---------- */
  const chip = k => { const b = document.querySelector('.mx-dock .mx-chip[data-k="' + k + '"]'); if (b) b.click(); };
  const chipOn = k => () => { const b = document.querySelector('.mx-dock .mx-chip[data-k="' + k + '"]'); return !!(b && b.classList.contains('on')); };
  /* F1: satélite GOES. Cada toque pasa a la siguiente vista: topes de nubes (infrarrojo) → visible (foto real, de día) → las dos → apagado */
  /* Visible (banda 2): en GIBS esta capa es de 1 km y usa la grilla de zoom 7, no la 6 de la web normal (por eso no mostraba nada).
     Si aun así no carga, prueba la otra grilla (hasta 2 veces). Y se hace más opaca para que se vea sobre el mapa claro. */
  let visLvl = 7, visOk = 0, visBad = 0, visFlips = 0;
  function visApply() {
    safe(() => { visL.options.maxNativeZoom = visLvl; visL.setUrl(VIS_URL.replace(/Level\d+/, 'Level' + visLvl)); });
  }
  safe(() => {
    visL.setOpacity(.8); visApply();
    visL.on('tileload', () => { visOk++; });
    visL.on('tileerror', () => {
      visBad++;
      if (visBad >= 8 && visOk === 0 && visFlips < 2) { visFlips++; visLvl = visLvl === 7 ? 6 : 7; visBad = 0; visApply(); }
    });
  });

  /* Satélite en color real (GeoColor, NASA GIBS GOES-East): de día color verdadero, de noche infrarrojo */
  let geoOn = false, geoL = null, geoLvl = 7, geoOk = 0, geoErr = 0;
  const geoUrl = () => 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default/default/GoogleMapsCompatible_Level' + geoLvl + '/{z}/{y}/{x}.png?t={b}';
  const geoBucket = () => Math.floor(Date.now() / 600000);
  function geoMake() {
    if (geoL) { try { map.removeLayer(geoL); } catch (e) {} }
    geoOk = geoErr = 0;
    geoL = L.tileLayer(geoUrl(), { b: geoBucket(), opacity: .9, maxNativeZoom: geoLvl, maxZoom: 18, zIndex: 5, attribution: 'NASA GIBS / GOES GeoColor' });
    geoL.on('tileload', () => { geoOk++; });
    geoL.on('tileerror', () => {   // si la matriz de zoom no es la correcta, prueba la otra (6 ↔ 7)
      geoErr++;
      if (geoErr === 6 && geoOk === 0 && geoOn) { geoLvl = geoLvl === 7 ? 6 : 7; geoMake(); geoL.addTo(map); }
    });
  }
  function geoSet(on) {
    geoOn = on;
    if (on) { geoMake(); geoL.addTo(map); } else if (geoL) { map.removeLayer(geoL); }
  }
  setInterval(() => { if (geoOn && geoL) { geoL.options.b = geoBucket(); geoL.redraw(); } }, 600000);
  /* F1: satélite. Cada toque pasa a la vista siguiente:
     topes IR → visible → IR+visible → color real (GeoColor) → apagado */
  const satState = () => geoOn ? 4 : safe(() => (irOn ? 1 : 0) + (visibleOn ? 2 : 0), 0);   // 0 nada · 1 IR · 2 visible · 3 las dos · 4 color real
  const SAT_LBL = ['Satélite', 'Topes IR', 'Visible', 'IR + Visible', 'Color real'];
  function satCycle() {
    const s = satState(), c = $('clouds'), v = $('visible');
    if (!c || !v) { chip('ir'); return; }
    if (s === 0) c.click();                         // → infrarrojo
    else if (s === 1) { c.click(); v.click(); }     // → visible
    else if (s === 2) c.click();                    // → las dos
    else if (s === 3) { c.click(); v.click(); geoSet(true); }   // → color real
    else geoSet(false);                             // → apagado
  }
  const radarOpen = () => { const m = $('rdModal'); return !!(m && m.classList.contains('active')); };
  const BTNS = [
    ['F1', '☁️', 'Satélite', () => satCycle(), () => satState() !== 0],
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

  /* Fondo del mapa: calles o relieve, con control de visibilidad (debajo de los botones de zoom) para que nubes, radar y datos se vean mejor */
  let osmL = null, relL = null, lblL = null, baseMode = LSget('tv_base') || 'calles', baseOp = Number(LSget('tv_op')) || 100;
  function baseApply() {
    if (!osmL) map.eachLayer(l => { if (l._url && /openstreetmap\.org/.test(l._url)) osmL = l; });
    if (!relL) {
      relL = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 18, zIndex: 1, attribution: 'Relieve © Esri' });
      if (!map.getPane('tvLbl')) { const p = map.createPane('tvLbl'); p.style.zIndex = 450; p.style.pointerEvents = 'none'; }
      lblL = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 18, pane: 'tvLbl', attribution: 'Nombres © Esri' });
    }
    const rel = baseMode === 'relieve', op = Math.max(.1, Math.min(1, baseOp / 100));
    if (rel) { if (!map.hasLayer(relL)) relL.addTo(map); if (!map.hasLayer(lblL)) lblL.addTo(map); if (osmL && map.hasLayer(osmL)) map.removeLayer(osmL); relL.setOpacity(op); }
    else { if (osmL && !map.hasLayer(osmL)) osmL.addTo(map); if (map.hasLayer(relL)) map.removeLayer(relL); if (map.hasLayer(lblL)) map.removeLayer(lblL); if (osmL) osmL.setOpacity(op); }
    const b = $('tvRel'), s = $('tvOp'), v = $('tvOpV');
    if (b) { b.classList.toggle('on', rel); b.querySelector('.l').textContent = rel ? 'Relieve' : 'Calles'; }
    if (s) s.value = baseOp; if (v) v.textContent = baseOp + '%';
  }
  function baseToggle() { baseMode = baseMode === 'relieve' ? 'calles' : 'relieve'; LSset('tv_base', baseMode); baseApply(); }
  function baseOpac(d) { baseOp = Math.max(10, Math.min(100, baseOp + d)); LSset('tv_op', baseOp); baseApply(); }
  function baseCtl() {
    const w = $('mapWrap') || document.body, d = document.createElement('div'); d.id = 'tvBase';
    d.innerHTML = '<button type="button" id="tvRel" title="Cambiar fondo: calles / relieve (R)"><span class="i">🏔️</span><span class="l">Calles</span></button>' +
      '<div class="tv-op"><span>Fondo <b id="tvOpV">100%</b></span><input type="range" id="tvOp" min="10" max="100" step="5" value="100" aria-label="Visibilidad del fondo" title="Visibilidad del fondo ( [ y ] )"></div>';
    w.appendChild(d);
    $('tvRel').onclick = baseToggle;
    $('tvOp').oninput = e => { baseOp = Number(e.target.value); LSset('tv_op', baseOp); baseApply(); };
    ['mousedown', 'dblclick', 'wheel', 'touchstart'].forEach(ev => d.addEventListener(ev, e => e.stopPropagation()));
    baseApply();
  }

  function build() {
    const wrap = $('mapWrap') || document.body;
    root = document.createElement('div'); root.id = 'tv';
    root.innerHTML =
      '<div class="tv-top"><div class="tv-dept" id="tvDept"><button type="button" class="tv-dsel" id="tvSel" aria-haspopup="listbox" aria-expanded="false"><span>📍</span><span class="nm">Departamento</span><span class="hint">▾ cambiar (D)</span></button>' +
      '<div class="tv-list" id="tvList" role="listbox" aria-label="Departamentos de Mendoza"></div><div class="tv-note">Al elegir uno, el mapa se acerca a ese departamento</div></div>' +
      '<div class="tv-fc" id="tvFc" aria-live="polite"></div><button type="button" class="tv-ft" id="tvFt"></button></div><div class="tv-bar" id="tvBar" role="toolbar" aria-label="Capas y funciones"></div>';
    wrap.appendChild(root);
    safe(baseCtl);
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
    const l0 = barEl.querySelector('.tv-btn .l'); if (l0) l0.textContent = SAT_LBL[satState()];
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
  /* Condición según lo que realmente se espera: lluvia medida (mm), nubosidad y si es de día o de noche.
     El código "llovizna" del modelo aparece por cualquier gota en el día, por eso no se usa solo. */
  const CC_FROM_CODE = c => c === 0 ? 5 : c === 1 ? 25 : c === 2 ? 55 : c === 3 ? 90 : 60;
  const CLOUD = (cc, day) => cc < 15 ? (day ? ['☀️', 'Despejado'] : ['🌙', 'Despejado']) : cc < 40 ? (day ? ['🌤️', 'Poco nublado'] : ['🌙', 'Poco nublado']) :
    cc < 70 ? (day ? ['⛅', 'Parcialmente nublado'] : ['☁️', 'Parcialmente nublado']) : ['☁️', 'Nublado'];
  function cond(code, pr, prob, cc, day) {
    pr = pr || 0; if (cc == null) cc = CC_FROM_CODE(code);
    if (code === 45 || code === 48) return ['🌫️', 'Niebla'];
    if (code >= 95 && (pr >= 0.3 || (prob || 0) >= 50)) return ['⛈️', 'Tormenta'];
    if (((code >= 71 && code <= 77) || code === 85 || code === 86) && pr >= 0.2) return ['🌨️', 'Nieve'];
    if (pr >= 2.5) return ['🌧️', 'Lluvia'];
    if (pr >= 0.5) return [day ? '🌦️' : '🌧️', 'Lluvia débil'];
    if (pr >= 0.2) return [day ? '🌦️' : '🌧️', 'Gotas aisladas'];
    return CLOUD(cc, day);
  }
  function dayCond(j, key) {
    const h = j.hourly; let sum = 0, rainH = 0, thunder = false, ccS = 0, ccN = 0;
    h.time.forEach((t, i) => {
      if (t.slice(0, 10) !== key) return; const pr = h.precipitation[i] || 0, hr = +t.slice(11, 13);
      sum += pr; if (pr >= 0.5) rainH++;
      if (h.weather_code[i] >= 95 && (pr >= 0.3 || (h.precipitation_probability[i] || 0) >= 50)) thunder = true;
      if (hr >= 8 && hr <= 20 && h.cloud_cover[i] != null) { ccS += h.cloud_cover[i]; ccN++; }
    });
    if (thunder) return ['⛈️', 'Tormentas'];
    if (sum >= 10) return ['🌧️', 'Lluvia'];
    if (sum >= 3) return ['🌦️', 'Lluvias'];
    if (sum >= 0.8 && rainH >= 1) return ['🌦️', 'Chaparrones aislados'];
    return CLOUD(ccN ? ccS / ccN : 50, true);
  }
  const DIR8 = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const dirTxt = deg => deg == null ? '' : DIR8[Math.round((((deg % 360) + 360) % 360) / 45) % 8] + ' ';
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const R = v => v == null ? '–' : Math.round(v);
  const cache = {};
  async function jget(url, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || 9000);
    try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  function card(j, i, nowC) {
    const dd = j.daily, t = dd.time[i], dt = new Date(t + 'T12:00:00'), hoy = i === 0;
    let w;
    if (hoy && nowC) {
      const hh = j.hourly, k = hh.time.indexOf(String(nowC.time).slice(0, 13) + ':00');
      w = cond(nowC.weather_code, nowC.precipitation, k >= 0 ? hh.precipitation_probability[k] : null, nowC.cloud_cover, nowC.is_day === 1);
    } else w = dayCond(j, t);
    const lbl = hoy ? 'Hoy · ' + DOW[dt.getDay()].toLowerCase() + ' ' + dt.getDate() : DOW[dt.getDay()] + ' ' + dt.getDate();
    const wind = R(dd.wind_speed_10m_max[i]), gust = R(dd.wind_gusts_10m_max[i]), pp = dd.precipitation_probability_max[i], mm = dd.precipitation_sum[i];
    const strong = (dd.wind_gusts_10m_max[i] || 0) >= 55 ? ' · viento fuerte' : '';
    const nowWind = hoy && nowC && nowC.wind_speed_10m != null ? '<span id="tvWd">' + dirTxt(nowC.wind_direction_10m) + R(nowC.wind_speed_10m) + ' km/h (ráf. ' + R(nowC.wind_gusts_10m) + ')</span>' : wind + (hoy ? ' (ráf. ' + gust + ')' : '') + ' km/h';
    return '<div class="tv-d' + (hoy ? ' hoy' : '') + '"><div class="q">' + esc(lbl) + (hoy && nowC ? ' · ahora <span id="tvNowT">' + R(nowC.temperature_2m) + '°</span>' : '') + '</div>' +
      '<div class="r"><span class="ic"' + (hoy ? ' id="tvIc"' : '') + '>' + w[0] + '</span><span class="tm">' + R(dd.temperature_2m_max[i]) + '° <small>/ ' + R(dd.temperature_2m_min[i]) + '°</small></span></div>' +
      '<div class="ds"><b' + (hoy ? ' id="tvCond"' : '') + '>' + esc(w[1]) + '</b>' + esc(strong) + '</div>' + (hoy ? '<div class="src" id="tvSrc">según el modelo</div>' : '') +
      '<div class="ds">💧' + (pp == null ? '–' : pp + '%') + (mm >= 1 ? ' ' + R(mm) + 'mm' : '') + ' 💨' + nowWind + '</div>' +
      (hoy ? '<div id="tvRay" class="ds"></div><div id="tvAl"></div>' : '') + '</div>';
  }
  /* clima por hora: cada 2 horas, las próximas 24; de día claro, de noche oscuro */
  function hourly(j) {
    const h = j.hourly, cur = j.current && j.current.time ? String(j.current.time).slice(0, 13) : '', i0 = Math.max(0, h.time.findIndex(t => t.slice(0, 13) >= cur));
    let i = i0 + 1; while (i < h.time.length && +h.time[i].slice(11, 13) % 2 !== 0) i++;
    let out = '';
    for (let n = 0; n < 12 && i < h.time.length; n++, i += 2) {
      const day = h.is_day[i] === 1, w = cond(h.weather_code[i], h.precipitation[i], h.precipitation_probability[i], h.cloud_cover[i], day), p = h.precipitation_probability[i];
      out += '<div class="tv-h ' + (day ? 'dia' : 'noche') + '" title="' + esc(w[1]) + '"><div class="hr">' + h.time[i].slice(11, 13) + ' h</div><div class="ic">' + w[0] + '</div><div class="tt">' + R(h.temperature_2m[i]) + '°</div><div class="pp">' + (p >= 20 ? '💧' + p + '%' : '&nbsp;') + '</div></div>';
    }
    return '<div class="tv-hr" aria-label="Clima por hora">' + out + '</div>';
  }
  async function loadForecast() {
    const my = ++token, d = DEPS[idx]; clearTimeout(fcTimer);
    const c = cache[idx];
    if (c && Date.now() - c.at < 10 * 60e3) { paint(c.j, my); return; }
    fcEl.innerHTML = '<div class="tv-msg">Cargando el pronóstico de ' + esc(d[0]) + '…</div>';
    try {
      const j = await jget('https://api.open-meteo.com/v1/forecast?latitude=' + d[1] + '&longitude=' + d[2] +
        '&current=temperature_2m,weather_code,precipitation,cloud_cover,is_day,wind_speed_10m,wind_gusts_10m,wind_direction_10m&hourly=temperature_2m,weather_code,precipitation,precipitation_probability,cloud_cover,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max' +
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
    fcEl.innerHTML = [0, 1, 2, 3].map(i => j.daily.time[i] != null ? card(j, i, j.current) : '').join('') + hourly(j);
    fcTimer = setTimeout(loadForecast, 15 * 60e3);
    extras(my); refreshNow(my, j);
  }
  /* "Ahora" con lo que realmente se mide: rayos detectados > aeropuerto más cercano (METAR) > modelo */
  async function refreshNow(my, j) {
    const d = DEPS[idx], c = j.current || {}, day = c.is_day === 1;
    let cnd = null, src = 'según el modelo', temp = c.temperature_2m, wind = c.wind_speed_10m, gust = c.wind_gusts_10m, wdir = c.wind_direction_10m;
    try {
      const O = window.__obs, list = await window.fetchMetars(false), per = {};
      (list || []).forEach(o => { if (!per[o.id] || o.time > per[o.id].time) per[o.id] = o; });
      let best = null;
      Object.keys(per).forEach(k => {
        const o = per[k], st = O.STATIONS.find(s => s.id === o.id); if (!st) return;
        const km = O.distKm(d[1], d[2], st.lat, st.lon), age = (Date.now() - o.time) / 60e3;
        if (km <= 60 && age <= 100 && (!best || km < best.km)) best = { o, st, km, age };
      });
      if (best) {
        const o = best.o, w = o.wx || [], real = w.filter(k => !/VC/.test(k));
        const ts = real.some(k => /TS/.test(k)), vcts = w.some(k => /VCTS/.test(k)), ra = real.some(k => /RA|DZ|SH/.test(k)), gr = real.some(k => /GR/.test(k));
        const cc = o.cavok ? 5 : o.cover ? [5, 15, 40, 70, 95][o.cover] : 5;
        cnd = gr ? ['🧊', 'Granizo'] : ts ? ['⛈️', 'Tormenta eléctrica'] : vcts ? ['🌩️', 'Tormenta eléctrica cerca'] : ra ? [day ? '🌦️' : '🌧️', 'Lluvia'] : CLOUD(cc, day);
        src = 'medido en el ' + best.st.name.replace('Aeropuerto', 'aeropuerto') + ' · hace ' + Math.round(best.age) + ' min';
        if (best.km <= 40) {
          if (o.temp != null) temp = o.temp;
          if (o.wspd != null) { wind = o.wspd * 1.852; gust = o.gust != null ? o.gust * 1.852 : wind; wdir = o.wdir; }
        }
      }
    } catch (e) { }
    try {
      const feed = await window.fetchRayos(60000);
      if (feed) {
        const s = window.lightningSummary(feed, d[1], d[2], Date.now(), 25), s50 = window.lightningSummary(feed, d[1], d[2], Date.now(), 50);
        if (s.n10 >= 1) { cnd = ['⛈️', 'Tormenta eléctrica']; src = 'rayos detectados a menos de 25 km (' + s.n10 + ' en 10 min)'; }
        else if (s50.n10 >= 5 && !(cnd && /Tormenta/.test(cnd[1]))) { cnd = ['🌩️', 'Tormentas eléctricas cerca']; src = 'rayos detectados a ' + (s50.nearKm != null ? s50.nearKm : '<50') + ' km'; }
      }
    } catch (e) { }
    if (my !== token) return;
    if (cnd) { if ($('tvIc')) $('tvIc').textContent = cnd[0]; if ($('tvCond')) $('tvCond').textContent = cnd[1]; }
    if ($('tvSrc')) $('tvSrc').textContent = src;
    if ($('tvNowT') && temp != null) $('tvNowT').textContent = R(temp) + '°';
    if ($('tvWd') && wind != null) $('tvWd').textContent = dirTxt(wdir) + R(wind) + ' km/h (ráf. ' + R(gust != null ? gust : wind) + ')';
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
        const pts = [[0, 0], [.12, 0], [-.12, 0], [0, .12], [0, -.12]], seen = {};
        const rs = await Promise.all(pts.map(p => window.fetchOfficialAlertsForPoint({ name: d[0], lat: d[1] + p[0], lon: d[2] + p[1] }).catch(() => [])));
        const a = []; rs.forEach(r => (r || []).forEach(x => { if (!seen[x.key]) { seen[x.key] = 1; a.push(x); } }));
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
    if (k === 'v' || k === 'V') { if (!modalOpen()) { const b = $('visible'); if (b) { e.preventDefault(); b.click(); setTimeout(syncOn, 120); } } return; }
    if (k === 'i' || k === 'I') { if (!modalOpen()) { const b = $('clouds'); if (b) { e.preventDefault(); b.click(); setTimeout(syncOn, 120); } } return; }
    if (k === 'r' || k === 'R') { if (!modalOpen()) { e.preventDefault(); baseToggle(); } return; }
    if (k === '[' || k === ']') { if (!modalOpen()) { e.preventDefault(); baseOpac(k === '[' ? -10 : 10); } return; }
    if (k === 'g' || k === 'G') { if (!modalOpen()) { e.preventDefault(); geoSet(!geoOn); setTimeout(syncOn, 120); } return; }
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
  /* Los círculos de "tormenta" del modelo (amarillo, rojo y violeta) son estimaciones en puntos de referencia, no nubes reales:
     en la TV no se dibujan. Lo que se ve en el mapa es lo observado: radar SMN, rayos, satélite y estaciones. */
  const MODEL_COLORS = ['#f9a825', '#c62828', '#7b1fa2'];
  function tipCells() {
    safe(() => {
      if (typeof overlay === 'undefined' || !overlay.eachLayer) return;
      const drop = [];
      overlay.eachLayer(l => { if (l.options && l.getRadius && MODEL_COLORS.includes(String(l.options.color || '').toLowerCase())) drop.push(l); });
      drop.forEach(l => overlay.removeLayer(l));
    });
  }
  function init() {
    if ($('tv')) return;
    setInterval(tipCells, 700);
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
