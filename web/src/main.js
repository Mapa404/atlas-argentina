import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
import './style.css';
import { IND, BY_KEY, CAPAS, FUENTES } from './catalog.js';
import { fmtK, esc, norm, fmt, css, compact, setNumberLocale } from './util.js';
import { t, L, U, Dd, lang, setLang, LANGS } from './i18n.js';
import * as M from './map.js';
import { initFicha, renderPlace, renderPoint } from './ficha.js';
import { initExplorer, renderExplorer, renderFuentes } from './explorer.js';

const S = { level: 'p', ind: 'pob', layers: new Set(['relieve', 'rios']), sel: { level: 'pais', id: null }, view: 'mapa' };
window.__atlas = S;

const H = {
  select(level, id, fly = true) {
    S.sel = { level, id }; M.highlight(level, id); M.highlightPoint(null);
    if (fly && level !== 'pais') M.flyToBbox(level + id);
    if (level === 'pais') M.resetView();
    renderPlace(level, id); writeHash(); S.openFicha && S.openFicha();
  },
  selectPoint(layer, i) {
    S.sel = { level: 'pt', layer, i }; M.highlightPoint(layer, i); M.highlight(null, null);
    renderPoint(layer, i); writeHash(); S.openFicha && S.openFicha();
  },
  openOnMap(level, id) {
    setView('mapa');
    if (S.level !== level) setLevel(level);
    H.select(level, id);
  },
};

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('i') && BY_KEY[p.get('i')]) S.ind = p.get('i');
  if (p.get('i') === 'ninguno') S.ind = null;
  if (p.get('n') === 'd' || p.get('n') === 'p') S.level = p.get('n');
  if (p.get('c')) S.layers = new Set(p.get('c').split(',').filter(Boolean));
  if (p.get('v')) S.view = p.get('v');
  const s = p.get('s');
  return s;
}
function writeHash() {
  const p = new URLSearchParams();
  p.set('i', S.ind || 'ninguno'); p.set('n', S.level); p.set('c', [...S.layers].join(','));
  if (S.view !== 'mapa') p.set('v', S.view);
  if (S.sel.level === 'p' || S.sel.level === 'd') p.set('s', S.sel.level + ':' + S.sel.id);
  else if (S.sel.level === 'pt') p.set('s', `pt:${S.sel.layer}:${S.sel.i}`);
  try { history.replaceState(null, '', location.pathname + location.search + '#' + p.toString()); } catch (e) { /* marco sin historial */ }
}

function renderIndicators() {
  const el = document.getElementById('lista-indicadores');
  const groups = {};
  for (const i of IND) (groups[i.t] ||= []).push(i);
  const openT = BY_KEY[S.ind]?.t;
  el.innerHTML = `<label class="ind ${!S.ind ? 'is-on' : ''}"><input type="radio" name="ind" value="" ${!S.ind ? 'checked' : ''}> <span>${t('Sin indicador (mapa físico)')}</span></label>` +
    Object.entries(groups).map(([th, is]) => `<details class="group" ${th === openT || (!openT && th === 'Población') ? 'open' : ''}><summary>${esc(t(th))}</summary>
    ${is.map((i) => {
      const ok = i.lv.includes(S.level);
      const lvl = i.lv === 'p' ? t('sólo provincias') : i.lv === 'd' ? t('sólo deptos.') : '';
      return `<label class="ind ${S.ind === i.k ? 'is-on' : ''} ${ok ? '' : 'is-off'}" title="${esc(Dd(i) || U(i))}"><input type="radio" name="ind" value="${i.k}" ${S.ind === i.k ? 'checked' : ''}> <span>${esc(L(i))}</span>${lvl && !ok ? `<span class="lvl">${lvl}</span>` : ''}</label>`;
    }).join('')}</details>`).join('');
  el.querySelectorAll('input[name=ind]').forEach((r) => r.onchange = () => setIndicator(r.value || null));
}
function renderLayers() {
  const sw = { localidades: '--pt-localidad', aglomerados: '--pt-pobreza', escuelas: '--pt-escuela-est', universidades: '--pt-univ', centrales: '--div-neg-2', aeropuertos: '--pt-aero', puertos: '--pt-puerto', parques: '--pt-parque', rios: '--ln-rio', rutas: '--ln-ruta', ferrocarriles: '--ln-tren', glaciares: '--line-2', relieve: '--seq-3' };
  const ln = new Set(['rios', 'rutas', 'ferrocarriles']);
  document.getElementById('lista-capas').innerHTML = CAPAS.map((c) => `<label class="capa" title="${esc(t('Fuente') + ': ' + t(FUENTES[c.s].nombre))}"><input type="checkbox" value="${c.k}" ${S.layers.has(c.k) ? 'checked' : ''}><span class="sw ${ln.has(c.k) ? 'ln' : ''}" style="background:var(${sw[c.k]})"></span>${esc(t(c.l))}</label>`).join('');
  document.querySelectorAll('#lista-capas input').forEach((cb) => cb.onchange = () => {
    cb.checked ? S.layers.add(cb.value) : S.layers.delete(cb.value);
    M.setLayer(cb.value, cb.checked); writeHash();
  });
}
function renderLegend(br) {
  const el = document.getElementById('legend'); const i = BY_KEY[S.ind];
  if (!i || !br) { el.innerHTML = `<h3>${t('Mapa físico')}</h3><p class="u">${t('Relieve, ríos y lagos')}</p>`; return; }
  const f = i.f === 'n' ? 'n' : i.f;
  const F = (v) => Math.abs(v) >= 10000 ? compact(v) : fmt(v, f);
  const ticks = br.diverging ? [F(br.min), F(br.center), F(br.max)] : [F(br.min), ...br.cuts.filter((_, k) => k % 2 === 1).map(F), F(br.max)];
  el.innerHTML = `<h3>${esc(L(i))}</h3><p class="u">${esc(U(i))} · ${t(S.level === 'd' ? 'por departamento' : 'por provincia')}</p>
    <div class="bar">${br.colors.map((c) => `<span style="background:${c}"></span>`).join('')}</div>
    <div class="ticks">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>
    <div class="nd"><i></i> ${t('Sin dato')}</div>
    <p class="src">${br.diverging ? t('Colores divergentes alrededor de {c}.', { c: fmt(br.center, f) }) : t('Clases por cuantiles.')} ${esc(t('Fuente: {n} ({a}).', { n: t(FUENTES[i.s].nombre), a: t(FUENTES[i.s].anio) }))}</p>`;
}
function setIndicator(k) {
  S.ind = k;
  const i = BY_KEY[k];
  if (i && !i.lv.includes(S.level)) { setLevel(i.lv.includes('p') ? 'p' : 'd', true); }
  renderLegend(M.paint()); renderIndicators(); writeHash();
  if (S.sel.level === 'p' && S.level === 'p') renderPlace('p', S.sel.id);
}
function setLevel(l, silent = false) {
  S.level = l;
  document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === l)));
  if (BY_KEY[S.ind] && !BY_KEY[S.ind].lv.includes(l)) S.ind = 'pob';
  if (!silent) { renderLegend(M.paint()); renderIndicators(); writeHash(); }
  S.updLabels && S.updLabels();
}
function setView(v) {
  S.view = v;
  for (const x of ['mapa', 'explorador', 'fuentes']) document.getElementById('view-' + x).hidden = x !== v;
  document.querySelectorAll('[data-view]').forEach((b) => (b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (v === 'explorador') renderExplorer();
  if (v === 'fuentes') renderFuentes();
  if (v === 'mapa') setTimeout(M.resize, 0);
  writeHash();
}

// --- búsqueda ---
function buildIndex() {
  const idx = [];
  for (const [id, p] of Object.entries(S.data.provincias)) idx.push({ t: p.nombre, k: t(id === '02' ? 'Ciudad autónoma' : 'Provincia'), go: () => H.openOnMap('p', id), w: 3 });
  for (const [id, n] of Object.entries(S.data.nombres)) idx.push({ t: n.n, k: `${t(n.p === '06' ? 'Partido' : n.p === '02' ? 'Comuna' : 'Depto.')} · ${S.data.provincias[n.p].nombre}`, go: () => H.openOnMap('d', id), w: 2 });
  S.points.loc.forEach((l, i) => idx.push({ t: l[3], k: `${t('Localidad')} · ${S.data.nombres[l[4]]?.n || ''}`, go: () => { setView('mapa'); if (!S.layers.has('localidades')) { S.layers.add('localidades'); M.setLayer('localidades', true); renderLayers(); } M.flyTo(l[0], l[1], 9); H.selectPoint('localidades', i); }, w: 1, pob: l[2] }));
  S.points.uni.forEach((u, i) => idx.push({ t: u.n, k: t('Universidad'), go: () => { setView('mapa'); if (!S.layers.has('universidades')) { S.layers.add('universidades'); M.setLayer('universidades', true); renderLayers(); } M.flyTo(u.x, u.y, 9); H.selectPoint('universidades', i); }, w: 1 }));
  S.points.par.forEach((u, i) => idx.push({ t: u.n, k: t('Parque nacional'), go: () => { setView('mapa'); if (!S.layers.has('parques')) { S.layers.add('parques'); M.setLayer('parques', true); renderLayers(); } M.flyTo(u.x, u.y, 7); H.selectPoint('parques', i); }, w: 1 }));
  for (const x of idx) x.nt = norm(x.t);
  return idx;
}
function wireSearch() {
  const inp = document.getElementById('q'), ul = document.getElementById('q-results');
  let res = [], act = -1;
  const close = () => { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); act = -1; };
  const draw = () => {
    ul.innerHTML = res.map((r, i) => `<li role="option" id="qr${i}" aria-selected="${i === act}"><span>${esc(r.t)}</span><span class="kind">${esc(r.k)}</span></li>`).join('');
    ul.hidden = !res.length; inp.setAttribute('aria-expanded', String(!!res.length));
    if (act >= 0) inp.setAttribute('aria-activedescendant', 'qr' + act); else inp.removeAttribute('aria-activedescendant');
    ul.querySelectorAll('li').forEach((li, i) => li.onmousedown = (e) => { e.preventDefault(); pick(i); });
  };
  const pick = (i) => { const r = res[i]; if (!r) return; inp.value = r.t; close(); r.go(); };
  inp.oninput = () => {
    const q = norm(inp.value.trim()); if (q.length < 2) { res = []; draw(); return; }
    res = S.index.filter((x) => x.nt.includes(q)).sort((a, b) => (b.nt.startsWith(q) - a.nt.startsWith(q)) || (b.w - a.w) || ((b.pob || 0) - (a.pob || 0))).slice(0, 12);
    act = res.length ? 0 : -1; draw();
  };
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { act = Math.min(res.length - 1, act + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { act = Math.max(0, act - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { pick(act); }
    else if (e.key === 'Escape') close();
  };
  inp.onblur = () => setTimeout(close, 100);
}

// --- idioma ---
const META = {
  es: ['Atlas de datos de Argentina · Mapa de datos públicos por provincia y departamento', 'Mapa de consulta con datos públicos de Argentina por provincia, departamento y localidad: población, vivienda, educación, trabajo, agro, energía y territorio, cada dato con su fuente.'],
  en: ['Argentina Data Atlas · Map of public data by province and department', 'Reference map with public data on Argentina by province, department and locality: population, housing, education, work, agriculture, energy and territory, each figure with its source.'],
  de: ['Datenatlas Argentinien · Karte öffentlicher Daten nach Provinz und Departamento', 'Nachschlagekarte mit öffentlichen Daten zu Argentinien nach Provinz, Departamento und Ort: Bevölkerung, Wohnen, Bildung, Arbeit, Landwirtschaft, Energie und Gebiet, jeder Wert mit Quelle.'],
};
function applyStatic() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.title = META[lang][0];
  document.querySelector('meta[name=description]')?.setAttribute('content', META[lang][1]);
  for (const side of ['left', 'right']) {
    const b = document.getElementById('toggle-' + side); if (!b) continue;
    const open = b.getAttribute('aria-expanded') === 'true';
    b.querySelector('.sr-only').textContent = t((open ? 'Ocultar ' : 'Mostrar ') + (side === 'left' ? 'indicadores y capas' : 'ficha del lugar'));
    b.title = b.querySelector('.sr-only').textContent;
  }
}
function changeLang(l) {
  setLang(l); setNumberLocale(); applyStatic();
  try { const u = new URL(location.href); if (l === 'es') u.searchParams.delete('lang'); else u.searchParams.set('lang', l); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* marco sin historial */ }
  renderIndicators(); renderLayers(); renderLegend(M.paint());
  if (S.sel.level === 'pt') renderPoint(S.sel.layer, S.sel.i);
  else renderPlace(S.sel.level, S.sel.id);
  if (S.view === 'explorador') renderExplorer();
  if (S.view === 'fuentes') renderFuentes();
  if (S.points) S.index = buildIndex();
}

async function boot() {
  setLang(lang); setNumberLocale(); applyStatic();
  document.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => changeLang(b.dataset.lang));
  const sel = readHash();
  S.data = await fetch(import.meta.env.BASE_URL + 'data/datos.json').then((r) => r.json());
  initFicha(S, H); initExplorer(S, H);
  renderIndicators(); renderLayers();
  document.querySelectorAll('[data-level]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.level === S.level)); b.onclick = () => setLevel(b.dataset.level); });
  document.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => setView(b.dataset.view));
  // paneles plegables (se recuerda la elección en este navegador)
  const vm = document.getElementById('view-mapa');
  const mobile = matchMedia('(max-width: 1100px)').matches;
  const setPanel = (side, open) => {
    vm.classList.toggle(side + '-closed', !open);
    const b = document.getElementById('toggle-' + side);
    b.setAttribute('aria-expanded', String(open));
    b.querySelector('.sr-only').textContent = t((open ? 'Ocultar ' : 'Mostrar ') + (side === 'left' ? 'indicadores y capas' : 'ficha del lugar'));
    b.title = b.querySelector('.sr-only').textContent;
    try { localStorage.setItem('atlas-panel-' + side, open ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
    setTimeout(M.resize, 0);
  };
  const saved = (side, def) => { try { const v = localStorage.getItem('atlas-panel-' + side); return v === null ? def : v === '1'; } catch (e) { return def; } };
  setPanel('left', mobile ? false : saved('left', true));
  setPanel('right', saved('right', true));
  for (const side of ['left', 'right']) document.getElementById('toggle-' + side).onclick = () => setPanel(side, vm.classList.contains(side + '-closed'));
  S.openFicha = () => { if (vm.classList.contains('right-closed')) setPanel('right', true); };
  // clicks dentro de la ficha
  document.getElementById('ficha').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ind) { setIndicator(b.dataset.ind); return; }
    if (b.dataset.go) { const [l, id] = b.dataset.go.split(':'); if (l === 'pais') H.select('pais'); else { if (l !== S.level) setLevel(l); H.select(l, id); } return; }
    if (b.dataset.pt) { const [layer, i] = b.dataset.pt.split(':'); if (!S.layers.has(layer)) { S.layers.add(layer); M.setLayer(layer, true); renderLayers(); } const P = { localidades: (j) => S.points.loc[j], aglomerados: (j) => S.points.agl[j] }[layer](+i); M.flyTo(P.x ?? P[0], P.y ?? P[1], 8); H.selectPoint(layer, +i); }
  });
  await M.loadPoints(S);
  S.index = buildIndex(); wireSearch();
  try {
    await M.initMap(S, H);
    for (const c of CAPAS) if (c.k !== 'relieve') M.setLayer(c.k, S.layers.has(c.k));
    renderLegend(M.paint());
  } catch (e) {
    console.error(e);
    document.getElementById('map').innerHTML = `<p class="map-error">${t('El mapa no pudo cargarse en este navegador (necesita WebGL). Las fichas, el explorador y las fuentes funcionan igual.')}</p>`;
    document.getElementById('legend').hidden = true;
  }
  // selección inicial
  if (sel && sel.startsWith('pt:')) { const [, layer, i] = sel.split(':'); H.selectPoint(layer, +i); }
  else if (sel) { const [l, id] = sel.split(':'); H.select(l, id); }
  else renderPlace('pais');
  setView(S.view);
}
boot();
