/* ============================================================================
   Repeat — écoute en boucle de cours choisis (Classeur virtuel IFSI)
   Module autonome : sélection de cours, lecture vocale enchaînée via
   pdf.js + lecture-fidele.js (même chaîne que le lecteur intégré),
   modes Boucle / Une fois / Répéter le cours / Aléatoire, minuteur,
   Media Session et WakeLock. Aucune dépendance au code interne du site,
   hormis le catalogue embarqué (#starter) et les globaux pdfjsLib /
   IFSI_FIDELITE_AUDIO fournis par la page.
   ============================================================================ */
(() => {
'use strict';

/* ---------------- Constantes ---------------- */
const LS_SELECTION = 'ifsi.repeat.selection.v1';
const LS_MODE      = 'ifsi.repeat.mode.v1';
const LS_RATE      = 'ifsi.repeat.rate.v1';
const LS_VOICE     = 'ifsi.repeat.voice.v1';
const VOICES = [['siwis', 'Voix féminine'], ['tom', 'Voix masculine'], ['device', 'Voix du téléphone']];
const MODES = [
  ['boucle',        '🔁 Boucle — la sélection recommence'],
  ['une-fois',      '➡️ Une fois — puis arrêt'],
  ['repeter-cours', '🔂 Répéter le cours — le cours en cours boucle'],
  ['aleatoire',     '🔀 Aléatoire — ordre mélangé à chaque tour']
];
const RATES  = [['0.75', '0,75×'], ['1', '1×'], ['1.25', '1,25×'], ['1.5', '1,5×'], ['2', '2×']];
const TIMERS = [['0', 'Minuteur : aucun'], ['15', 'Arrêt dans 15 min'], ['30', 'Arrêt dans 30 min'], ['45', 'Arrêt dans 45 min'], ['60', 'Arrêt dans 60 min']];
const UE_NAMES = {
  A1: 'Sciences infirmières et raisonnement clinique',
  B1: 'Fondamentaux biomédicaux',
  B2: 'Psychologie et développement',
  B3: 'Pratiques et interventions',
  C1: 'Santé publique',
  C2: 'Santé environnementale',
  D1: 'Posture professionnelle',
  E3: 'Méthodes de travail'
};
const MIN_TEXT = 80; /* même seuil que le lecteur intégré */

/* ---------------- État ---------------- */
let catalog = [];            /* enregistrements retenus (non archivés, PDF) */
const selected = new Set();  /* ids cochés */
let mode = 'boucle';
let rate = 1;

/* Lecture */
let queue = [];              /* ordre de lecture courant */
let courseIdx = -1;          /* index dans queue */
let chunks = [];             /* passages du cours en cours [{text, page}] */
let chunkIdx = 0;
let serial = 0;              /* garde anti-chevauchement */
let playing = false;
let paused = false;
let consecutiveSkips = 0;
const chunkCache = new Map(); /* id -> Promise<chunks[]> */
let sleepTimerId = null;
let wakeLock = null;
let keepAliveId = null;

/* Voix naturelle (même moteur Piper que le lecteur intégré du classeur) */
let voiceChoice = 'siwis';   /* 'siwis' | 'tom' | 'device' */
let audioCtx = null;
let voiceWorker = null;
const voiceJobs = new Map();
let voiceReq = 0;
let currentSource = null;    /* AudioBufferSourceNode en cours */
let lookahead = null;        /* {index, promise} : passage suivant déjà rendu */
let naturalFails = 0;        /* échecs consécutifs de la voix naturelle */

/* ---------------- Petits utilitaires ---------------- */
const $ = (sel, root) => (root || document).querySelector(sel);
function el(tag, attrs, label) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style') e.style.cssText = v;
    else if (k === 'className') e.className = v;
    else e.setAttribute(k, v);
  }
  if (label != null) e.textContent = label;
  return e;
}
function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
function loadLS(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function saveLS(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
function formatOf(r) { return r.type === 'FICHE' ? 'A5' : 'A4'; } /* convention du site */
function groupKey(r) { return (r.sem || 'S?') + '|' + (r.ue || '??'); }
function groupLabel(key) {
  const [sem, ue] = key.split('|');
  return sem + ' · UE ' + ue + (UE_NAMES[ue] ? ' — ' + UE_NAMES[ue] : '');
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- Catalogue ---------------- */
function parseStarter(html) {
  const m = String(html).match(/<script id="starter" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : null; } catch (e) { return null; }
}
async function loadCatalog() {
  let raw = null;
  const node = document.getElementById('starter');
  if (node && node.textContent && node.textContent.trim()) {
    try { const d = JSON.parse(node.textContent); if (Array.isArray(d)) raw = d; } catch (e) {}
  }
  if (!raw) { /* repli : relire la page elle-même */
    try {
      const t = await (await fetch(location.href, { credentials: 'same-origin' })).text();
      raw = parseStarter(t);
    } catch (e) {}
  }
  if (!Array.isArray(raw)) return [];
  return raw.filter(r => r && !r.archived &&
    typeof r.filePath === 'string' && /\.pdf($|[?#])/i.test(r.filePath));
}

/* ---------------- Styles ---------------- */
function injectStyles() {
  if (document.getElementById('ifr-styles')) return;
  const css = `
.ifr-nav-btn{background:#183e46!important;color:#f0dfba!important;border:1px solid #d0aa72!important;border-radius:20px;padding:8px 13px;font-size:12px;font-weight:700;cursor:pointer}
.ifr-nav-btn:hover{background:#12333b!important}
.ifr-overlay{position:fixed;inset:0;background:rgba(9,24,29,.62);z-index:9990;display:flex;align-items:center;justify-content:center;padding:10px}
.ifr-panel{background:#12333b;color:#eef4f2;border:1px solid #d0aa72;border-radius:16px;width:min(680px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 18px 50px rgba(0,0,0,.45);font-size:14px}
.ifr-panel header{display:flex;align-items:center;gap:10px;padding:14px 16px 8px}
.ifr-panel h2{margin:0;font-size:17px;color:#d0aa72;flex:1}
.ifr-x{background:#183e46;color:#eef4f2;border:1px solid #3f6a72;border-radius:50%;width:32px;height:32px;font-size:15px;cursor:pointer;flex:none}
.ifr-search{margin:6px 16px 0;width:calc(100% - 32px);box-sizing:border-box;border:1px solid #3f6a72;border-radius:10px;padding:11px 12px;background:#0d2830;color:#eef4f2;font:inherit}
.ifr-search::placeholder{color:#9db8bc}
.ifr-quick{display:flex;flex-wrap:wrap;gap:7px;padding:11px 16px 4px}
.ifr-pill{background:#183e46;color:#eef4f2;border:1px solid #3f6a72;border-radius:20px;padding:7px 12px;font-size:12.5px;font-weight:700;cursor:pointer}
.ifr-pill:hover{border-color:#d0aa72;color:#f0dfba}
.ifr-modes{padding:9px 16px 2px;display:flex;flex-direction:column;gap:6px}
.ifr-modes legend,.ifr-modes .ifr-modes-title{font-size:12px;font-weight:700;color:#d0aa72;text-transform:uppercase;letter-spacing:.04em}
.ifr-modes label{display:flex;gap:8px;align-items:center;cursor:pointer;font-size:13.5px}
.ifr-list{overflow:auto;padding:8px 16px;flex:1;min-height:120px}
.ifr-group{margin:10px 0 4px}
.ifr-group-head{display:flex;gap:9px;align-items:center;background:#183e46;border:1px solid #2c5560;border-radius:10px;padding:8px 10px;cursor:pointer}
.ifr-group-head input{width:17px;height:17px;accent-color:#d0aa72;flex:none}
.ifr-group-head b{font-size:13px;color:#f0dfba}
.ifr-group-head span{font-size:11.5px;color:#9db8bc}
.ifr-item{display:flex;gap:9px;align-items:flex-start;padding:7px 10px 7px 14px;cursor:pointer;border-radius:8px}
.ifr-item:hover{background:#183e46}
.ifr-item input{width:17px;height:17px;accent-color:#d0aa72;flex:none;margin-top:1px}
.ifr-item .ifr-t{flex:1;line-height:1.3}
.ifr-item .ifr-meta{font-size:11px;color:#9db8bc;white-space:nowrap;margin-top:2px}
.ifr-badge{background:#d0aa72;color:#12333b;border-radius:9px;font-size:10px;font-weight:800;padding:1px 6px;margin-right:5px;vertical-align:1px}
.ifr-foot{display:flex;align-items:center;gap:10px;padding:12px 16px 15px;border-top:1px solid #2c5560;flex-wrap:wrap}
.ifr-count{font-size:13px;color:#f0dfba;font-weight:700;flex:1}
.ifr-go{background:#d0aa72;color:#12333b;border:0;border-radius:22px;padding:11px 20px;font-size:14px;font-weight:800;cursor:pointer}
.ifr-go:disabled{opacity:.45;cursor:default}
.ifr-bar{position:fixed;left:0;right:0;bottom:0;z-index:9980;background:#12333b;color:#eef4f2;border-top:2px solid #d0aa72;padding:9px 12px calc(9px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.35);font-size:13px}
.ifr-bar .ifr-line1{display:flex;gap:8px;align-items:baseline}
.ifr-bar .ifr-title{font-weight:800;color:#f0dfba;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.ifr-bar .ifr-msg{font-size:12px;color:#bcd2d4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ifr-bar .ifr-line2{display:flex;align-items:center;gap:7px;margin-top:7px;flex-wrap:wrap}
.ifr-prog{font-size:12px;color:#9db8bc;min-width:118px}
.ifr-ctrl{background:#183e46;color:#eef4f2;border:1px solid #3f6a72;border-radius:20px;padding:8px 13px;font-size:13px;font-weight:700;cursor:pointer}
.ifr-ctrl:hover{border-color:#d0aa72}
.ifr-ctrl.main{background:#d0aa72;color:#12333b;border-color:#d0aa72;min-width:52px}
.ifr-sel{background:#0d2830;color:#eef4f2;border:1px solid #3f6a72;border-radius:9px;padding:7px 6px;font:inherit;font-size:12.5px}
.ifr-hide{margin-left:auto}
@media (max-width:560px){.ifr-prog{min-width:0}.ifr-bar .ifr-msg{white-space:normal}}
`;
  const st = el('style', { id: 'ifr-styles' });
  st.textContent = css;
  document.head.appendChild(st);
}

/* ---------------- Panneau de sélection ---------------- */
let overlay = null, listBox = null, countBox = null, goBtn = null, searchInput = null;
const itemChecks = new Map();   /* id -> checkbox élément */
const groupChecks = new Map();  /* groupKey -> {box, ids} */

function persistSelection() { saveLS(LS_SELECTION, JSON.stringify([...selected])); }
function updateCount() {
  const n = selected.size;
  if (countBox) countBox.textContent = n === 0 ? 'Aucun cours sélectionné'
    : n + ' cours sélectionné' + (n > 1 ? 's' : '');
  if (goBtn) goBtn.disabled = n === 0;
}
function refreshGroupStates() {
  for (const [key, g] of groupChecks) {
    const on = g.ids.filter(id => selected.has(id)).length;
    g.box.checked = on > 0 && on === g.ids.length;
    g.box.indeterminate = on > 0 && on < g.ids.length;
  }
}
function setMany(ids, on) {
  for (const id of ids) {
    if (on) selected.add(id); else selected.delete(id);
    const c = itemChecks.get(id);
    if (c) c.checked = on;
  }
  persistSelection(); refreshGroupStates(); updateCount();
}

function buildPanel() {
  overlay = el('div', { className: 'ifr-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Repeat — choisir les cours à écouter' });
  const panel = el('section', { className: 'ifr-panel' });
  overlay.appendChild(panel);

  const head = el('header');
  head.appendChild(el('h2', null, '🔁 Repeat — Écoute en boucle'));
  const x = el('button', { className: 'ifr-x', type: 'button', 'aria-label': 'Fermer' }, '✕');
  x.onclick = closePanel;
  head.appendChild(x);
  panel.appendChild(head);

  searchInput = el('input', { className: 'ifr-search', type: 'search', placeholder: 'Rechercher un cours (titre, UE, mot-clé)…' });
  searchInput.addEventListener('input', applySearch);
  panel.appendChild(searchInput);

  const quick = el('div', { className: 'ifr-quick' });
  const mkQuick = (label, fn) => {
    const b = el('button', { className: 'ifr-pill', type: 'button' }, label);
    b.onclick = fn;
    quick.appendChild(b);
  };
  mkQuick('Tout cocher',   () => setMany(catalog.map(r => r.id), true));
  mkQuick('Tout décocher', () => setMany(catalog.map(r => r.id), false));
  mkQuick('Cours A4',      () => setMany(catalog.filter(r => formatOf(r) === 'A4').map(r => r.id), true));
  mkQuick('Fiches A5',     () => setMany(catalog.filter(r => formatOf(r) === 'A5').map(r => r.id), true));
  panel.appendChild(quick);

  const modesBox = el('fieldset', { className: 'ifr-modes' });
  modesBox.appendChild(el('legend', null, 'Mode de lecture'));
  for (const [val, label] of MODES) {
    const lab = el('label');
    const radio = el('input', { type: 'radio', name: 'ifr-mode', value: val });
    radio.checked = val === mode;
    radio.onchange = () => { mode = val; saveLS(LS_MODE, mode); };
    lab.appendChild(radio);
    lab.appendChild(document.createTextNode(label));
    modesBox.appendChild(lab);
  }
  panel.appendChild(modesBox);

  listBox = el('div', { className: 'ifr-list' });
  buildList();
  panel.appendChild(listBox);

  const foot = el('div', { className: 'ifr-foot' });
  countBox = el('span', { className: 'ifr-count' });
  foot.appendChild(countBox);
  const closeB = el('button', { className: 'ifr-pill', type: 'button' }, 'Fermer');
  closeB.onclick = closePanel;
  foot.appendChild(closeB);
  goBtn = el('button', { className: 'ifr-go', type: 'button' }, '▶ Écouter');
  goBtn.onclick = () => { closePanel(); startPlayback(); };
  foot.appendChild(goBtn);
  panel.appendChild(foot);

  overlay.addEventListener('click', e => { if (e.target === overlay) closePanel(); });
  document.body.appendChild(overlay);
  updateCount(); refreshGroupStates();
}

function buildList() {
  itemChecks.clear(); groupChecks.clear();
  listBox.textContent = '';
  const groups = new Map();
  for (const r of catalog) {
    const k = groupKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const keys = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  for (const key of keys) {
    const recs = groups.get(key).slice().sort((a, b) =>
      a.title.localeCompare(b.title, 'fr', { numeric: true }));
    const g = el('div', { className: 'ifr-group', 'data-group': key });
    const head = el('label', { className: 'ifr-group-head' });
    const gbox = el('input', { type: 'checkbox' });
    const ids = recs.map(r => r.id);
    groupChecks.set(key, { box: gbox, ids });
    gbox.onchange = () => setMany(ids, gbox.checked);
    head.appendChild(gbox);
    head.appendChild(el('b', null, groupLabel(key)));
    head.appendChild(el('span', null, recs.length + ' cours'));
    g.appendChild(head);
    for (const r of recs) {
      const lab = el('label', { className: 'ifr-item', 'data-search': normalize(r.title + ' ' + (r.topic || '') + ' ' + (r.keywords || '') + ' ue ' + r.ue + ' ' + r.sem) });
      const c = el('input', { type: 'checkbox' });
      c.checked = selected.has(r.id);
      itemChecks.set(r.id, c);
      c.onchange = () => {
        if (c.checked) selected.add(r.id); else selected.delete(r.id);
        persistSelection(); refreshGroupStates(); updateCount();
      };
      lab.appendChild(c);
      const t = el('span', { className: 'ifr-t' });
      const badge = el('span', { className: 'ifr-badge' }, formatOf(r));
      t.appendChild(badge);
      t.appendChild(document.createTextNode(r.title));
      lab.appendChild(t);
      lab.appendChild(el('span', { className: 'ifr-meta' },
        (r.pageCount ? r.pageCount + ' p.' : '') + (r.type ? ' · ' + r.type : '')));
      g.appendChild(lab);
    }
    listBox.appendChild(g);
  }
}

function applySearch() {
  const q = normalize(searchInput.value).trim();
  for (const g of listBox.querySelectorAll('.ifr-group')) {
    let visible = 0;
    for (const item of g.querySelectorAll('.ifr-item')) {
      const show = !q || item.getAttribute('data-search').includes(q);
      item.style.display = show ? '' : 'none';
      if (show) visible++;
    }
    g.style.display = visible ? '' : 'none';
  }
}

function openPanel() {
  if (!catalog.length) { alert('Le catalogue des cours n’a pas pu être lu. Recharge la page du classeur.'); return; }
  warmUpVoice();
  if (overlay) { overlay.style.display = ''; return; }
  buildPanel();
}
function closePanel() { if (overlay) overlay.style.display = 'none'; }

/* ---------------- Barre de lecture ---------------- */
let bar = null, barTitle = null, barMsg = null, barProg = null, playBtn = null, rateSel = null, timerSel = null, voiceSel = null;

function buildBar() {
  bar = el('div', { className: 'ifr-bar', role: 'region', 'aria-label': 'Repeat — lecture en cours' });
  const l1 = el('div', { className: 'ifr-line1' });
  barTitle = el('span', { className: 'ifr-title' }, 'Repeat');
  barMsg = el('span', { className: 'ifr-msg' });
  l1.appendChild(barTitle); l1.appendChild(barMsg);
  bar.appendChild(l1);

  const l2 = el('div', { className: 'ifr-line2' });
  barProg = el('span', { className: 'ifr-prog' });
  l2.appendChild(barProg);
  const mkCtrl = (label, aria, fn, main) => {
    const b = el('button', { className: 'ifr-ctrl' + (main ? ' main' : ''), type: 'button', 'aria-label': aria }, label);
    b.onclick = fn;
    l2.appendChild(b);
    return b;
  };
  mkCtrl('⏮', 'Cours précédent', () => stepCourse(-1));
  playBtn = mkCtrl('⏸', 'Lecture / Pause', togglePause, true);
  mkCtrl('⏭', 'Cours suivant', () => stepCourse(1));
  mkCtrl('⏹', 'Arrêter la lecture', () => stopPlayback('Lecture arrêtée.'));

  voiceSel = el('select', { className: 'ifr-sel', 'aria-label': 'Voix de lecture' });
  for (const [v, lab] of VOICES) voiceSel.add(new Option(lab, v));
  voiceSel.value = voiceChoice;
  voiceSel.onchange = () => {
    voiceChoice = voiceSel.value;
    saveLS(LS_VOICE, voiceChoice);
    naturalFails = 0;
    if (voiceChoice !== 'device') { voiceReady = false; warmUpVoice(); }
    if (playing) { /* relancer le passage en cours avec la nouvelle voix */
      const s = ++serial;
      haltSound();
      paused = false;
      speakCurrent(s);
    }
  };
  l2.appendChild(voiceSel);

  rateSel = el('select', { className: 'ifr-sel', 'aria-label': 'Vitesse de lecture' });
  for (const [v, lab] of RATES) rateSel.add(new Option(lab, v));
  rateSel.value = String(rate);
  rateSel.onchange = () => {
    rate = parseFloat(rateSel.value) || 1;
    saveLS(LS_RATE, String(rate));
    if (currentSource) { try { currentSource.playbackRate.value = rate; } catch (e) {} }
    if (mp3El) { try { mp3El.playbackRate = rate; } catch (e) {} }
  };
  l2.appendChild(rateSel);

  timerSel = el('select', { className: 'ifr-sel', 'aria-label': 'Minuteur d’arrêt' });
  for (const [v, lab] of TIMERS) timerSel.add(new Option(lab, v));
  timerSel.onchange = () => setSleepTimer(parseInt(timerSel.value, 10) || 0);
  l2.appendChild(timerSel);

  const hide = el('button', { className: 'ifr-ctrl ifr-hide', type: 'button', 'aria-label': 'Masquer la barre' }, '✕');
  hide.onclick = () => { stopPlayback(''); bar.style.display = 'none'; };
  l2.appendChild(hide);

  bar.appendChild(l2);
  bar.style.display = 'none';
  document.body.appendChild(bar);
}
function showBar() { if (bar) bar.style.display = ''; }
function setMsg(t) { if (barMsg) barMsg.textContent = t || ''; }
function updateBar() {
  const rec = queue[courseIdx];
  if (!rec) return;
  barTitle.textContent = '🔁 ' + rec.title;
  barProg.textContent = 'Cours ' + (courseIdx + 1) + '/' + queue.length + (mp3Active && mp3El
    ? ' · ' + fmtTime(mp3El.currentTime) + ' / ' + fmtTime(mp3El.duration)
    : ' · Passage ' + Math.min(chunkIdx + 1, chunks.length) + '/' + chunks.length);
  playBtn.textContent = paused ? '▶' : '⏸';
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.playbackState = paused ? 'paused' : 'playing'; } catch (e) {}
  }
}

/* ---------------- Extraction du texte (même chaîne que le lecteur intégré) ---------------- */
function waitForLibs(timeoutMs) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function check() {
      if (window.pdfjsLib && window.IFSI_FIDELITE_AUDIO) return resolve();
      if (Date.now() - t0 > (timeoutMs || 20000)) return reject(new Error('libs'));
      setTimeout(check, 150);
    })();
  });
}
async function fetchChunks(rec) {
  await waitForLibs();
  const fid = window.IFSI_FIDELITE_AUDIO;
  let blob = null;
  if (rec.embeddedPdf) { /* même repli que pdfSource() du site */
    try {
      const bin = atob(rec.embeddedPdf);
      const raw = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
      blob = new Blob([raw], { type: 'application/pdf' });
    } catch (e) {}
  }
  if (!blob) {
    const r = await fetch(rec.filePath);
    if (r.ok) blob = await r.blob();
  }
  if (!blob) throw new Error('PDF indisponible');
  const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  try {
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const data = await page.getTextContent();
      pages.push(fid.pdfPage(data));
    }
    if (pages.join(' ').trim().length < MIN_TEXT) return [];
    return pages.flatMap(t => fid.chunks(t));
  } finally {
    try { await pdf.destroy(); } catch (e) {}
  }
}
function loadChunks(rec) {
  if (chunkCache.has(rec.id)) return chunkCache.get(rec.id);
  const p = fetchChunks(rec).catch(err => { chunkCache.delete(rec.id); throw err; });
  chunkCache.set(rec.id, p);
  while (chunkCache.size > 8) { /* borne mémoire : évincer le plus ancien hors cours courant */
    const cur = queue[courseIdx];
    let evicted = false;
    for (const k of chunkCache.keys()) {
      if (!cur || k !== cur.id) { chunkCache.delete(k); evicted = true; break; }
    }
    if (!evicted) break;
  }
  return p;
}

/* ---------------- Voix ---------------- */
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices() || [];
    const fr = vs.filter(v => (v.lang || '').replace('_', '-').toLowerCase().startsWith('fr'));
    return fr.find(v => v.default) || fr.find(v => v.localService) || fr[0] || null;
  } catch (e) { return null; }
}

/* Voix naturelle Piper : même worker et même protocole que le lecteur intégré
   (./audio/lecteur-voix.mjs ; messages {request, voice, text} -> {request, buffer|error}). */
function dropWorker() {
  voiceReady = false; voiceWarming = false;
  if (voiceWorker) { try { voiceWorker.terminate(); } catch (e) {} voiceWorker = null; }
  for (const job of voiceJobs.values()) { clearTimeout(job.timer); job.reject(new Error('worker')); }
  voiceJobs.clear();
  lookahead = null;
}
function renderNatural(text) {
  if (!voiceWorker) {
    voiceWorker = new Worker(new URL('./audio/lecteur-voix.mjs', location.href), { type: 'module' });
    voiceWorker.onmessage = ({ data }) => {
      const job = voiceJobs.get(data.request);
      if (!job) return;
      voiceJobs.delete(data.request);
      clearTimeout(job.timer);
      if (data.error) job.reject(new Error(data.error)); else job.resolve(data.buffer);
    };
    voiceWorker.onerror = () => dropWorker();
  }
  const request = ++voiceReq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => dropWorker(), 120000);
    voiceJobs.set(request, { resolve, reject, timer });
    voiceWorker.postMessage({ request, voice: voiceChoice, text });
  });
}
let voiceReady = false;   /* le modèle de voix est chargé et a déjà répondu */
let voiceWarming = false;
function warmUpVoice() { /* précharger la voix dès l'ouverture du panneau : le premier rendu télécharge le modèle */
  if (voiceChoice === 'device' || voiceReady || voiceWarming) return;
  voiceWarming = true;
  renderNatural('Prêt.').then(() => { voiceReady = true; voiceWarming = false; })
    .catch(() => { voiceWarming = false; });
}
function haltSound() { /* coupe le son en cours, sans toucher à l'état de lecture */
  if (currentSource) {
    currentSource.onended = null;
    try { currentSource.stop(); } catch (e) {}
    try { currentSource.disconnect(); } catch (e) {}
    currentSource = null;
  }
  if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
  lookahead = null;
}

/* ---------------- Moteur de lecture ---------------- */
let utterErrors = 0;   /* erreurs de voix consécutives */
let chunksSpoken = 0;  /* passages réellement lus dans le cours courant */
function speakCurrent(s) {
  const ser = s != null ? s : serial;
  if (!playing || ser !== serial) return;
  if (chunkIdx >= chunks.length) { onCourseEnd(); return; }
  updateBar();
  if (voiceChoice === 'device') speakDevice(ser);
  else void speakNatural(ser);
}

/* Lecture par la voix naturelle (audio généré, joué via AudioContext) */
async function speakNatural(s) {
  const index = chunkIdx;
  try {
    if (!audioCtx) throw new Error('audio');
    if (audioCtx.state === 'suspended' && !paused) { try { await audioCtx.resume(); } catch (e) {} }
    let wave;
    if (lookahead && lookahead.index === index) { wave = await lookahead.promise; lookahead = null; }
    else {
      if (!voiceReady) setMsg('Préparation de la voix… le premier chargement peut prendre une minute, ne ferme pas la page.');
      wave = await renderNatural(chunks[index].text);
      voiceReady = true;
    }
    if (s !== serial || !playing) return;
    const buffer = await audioCtx.decodeAudioData(wave);
    if (s !== serial || !playing) return;
    if (audioCtx.state !== 'running') throw new Error('audio');
    naturalFails = 0;
    setMsg('');
    updateBar();
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(audioCtx.destination);
    source.onended = () => {
      if (s !== serial || !playing) return;
      currentSource = null;
      chunksSpoken++;
      chunkIdx++;
      const pauseMs = /[.!?]$/.test(chunks[index].text) ? 165 : 50;
      setTimeout(() => speakCurrent(s), pauseMs);
    };
    currentSource = source;
    source.start();
    /* Rendre le passage suivant pendant l'écoute : enchaînement sans blanc */
    if (index + 1 < chunks.length) {
      const p = renderNatural(chunks[index + 1].text);
      p.catch(() => {});
      lookahead = { index: index + 1, promise: p };
    }
  } catch (e) {
    if (s !== serial || !playing) return;
    naturalFails++;
    if (naturalFails === 1) { setMsg('La voix peine à démarrer, nouvel essai…'); speakCurrent(s); return; }
    if (naturalFails >= 2 && voiceChoice !== 'device') {
      /* Repli sur la voix du téléphone, comme le propose le lecteur intégré */
      voiceChoice = 'device';
      if (voiceSel) voiceSel.value = 'device';
      saveLS(LS_VOICE, voiceChoice);
      setMsg('La voix naturelle n’a pas démarré : je bascule sur la voix du téléphone.');
      speakCurrent(s);
      return;
    }
    stopPlayback('La voix n’a pas pu démarrer. Vérifie le son de l’appareil, puis réessaie.');
  }
}

/* Lecture par la synthèse vocale de l'appareil (repli) */
function speakDevice(s) {
  if (!window.speechSynthesis) {
    stopPlayback('La voix n’est pas disponible dans ce navigateur. Ouvre le classeur dans Chrome pour écouter tes cours.');
    return;
  }
  const u = new SpeechSynthesisUtterance(chunks[chunkIdx].text);
  u.lang = 'fr-FR';
  u.rate = rate;
  const v = pickVoice();
  if (v) u.voice = v;
  u.onend = () => { if (s !== serial || !playing) return; utterErrors = 0; chunksSpoken++; chunkIdx++; speakCurrent(s); };
  u.onerror = ev => {
    if (s !== serial || !playing) return;
    if (ev.error === 'interrupted' || ev.error === 'canceled') return;
    utterErrors++;
    if (utterErrors >= 3 && chunksSpoken === 0) {
      stopPlayback('La voix n’a pas pu démarrer dans ce navigateur. Essaie d’ouvrir le classeur dans Chrome.');
      return;
    }
    chunkIdx++; speakCurrent(s);
  };
  try { speechSynthesis.speak(u); } catch (e) { chunkIdx++; speakCurrent(s); }
}

/* ---------------- Audio enregistré (MP3 hébergés sur le classeur) ----------------
   Moteur principal : un vrai fichier audio lu par la balise <audio>, qui
   fonctionne dans tous les navigateurs, y compris intégrés. Les cours sans
   MP3 retombent sur les voix de secours (naturelle puis téléphone). */
let mp3El = null, mp3Active = false;
function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return '–:--';
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function ensureMp3El() {
  if (mp3El) return mp3El;
  mp3El = new Audio();
  mp3El.preload = 'auto';
  mp3El.addEventListener('ended', () => {
    if (!mp3Active || !playing) return;
    if (mode === 'repeter-cours') { mp3El.currentTime = 0; void mp3El.play().catch(() => {}); return; }
    const next = nextIndex(1);
    if (next == null) { finishSelection(); return; }
    serial++;
    playCourse(next, serial);
  });
  mp3El.addEventListener('timeupdate', () => { if (mp3Active) updateBar(); });
  return mp3El;
}
function stopMp3() {
  mp3Active = false;
  if (mp3El) { try { mp3El.pause(); } catch (e) {} }
}
function tryMp3(rec, s) { /* true si le MP3 du cours démarre vraiment */
  return new Promise(resolve => {
    const a = ensureMp3El();
    let done = false;
    const finish = ok => {
      if (done) return;
      done = true;
      a.removeEventListener('playing', onPlay);
      a.removeEventListener('error', onErr);
      resolve(ok);
    };
    const onPlay = () => finish(true);
    const onErr = () => finish(false);
    a.addEventListener('playing', onPlay);
    a.addEventListener('error', onErr);
    a.playbackRate = rate;
    a.src = './audio/mp3/' + rec.id + '.mp3';
    const p = a.play();
    if (p && p.catch) p.catch(() => finish(false));
    setTimeout(() => finish(!a.paused && a.readyState > 2), 8000);
    void s;
  });
}

async function playCourse(idx, keepSerial) {
  const s = keepSerial != null ? keepSerial : ++serial;
  courseIdx = idx;
  chunkIdx = 0; chunks = [];
  const rec = queue[courseIdx];
  if (!rec) { stopPlayback('Sélection terminée.'); return; }
  showBar();
  barTitle.textContent = '🔁 ' + rec.title;
  barProg.textContent = 'Cours ' + (courseIdx + 1) + '/' + queue.length + ' · Chargement…';
  setMsg('Chargement…');
  updateMediaSession(rec);
  /* 1) Audio enregistré, si le cours en possède un */
  stopMp3();
  const mp3ok = await tryMp3(rec, s);
  if (s !== serial || !playing) { stopMp3(); return; }
  if (mp3ok) {
    mp3Active = true;
    consecutiveSkips = 0;
    setMsg('');
    updateBar();
    return;
  }
  stopMp3();
  /* 2) Repli : lecture du texte du PDF par les voix de secours */
  setMsg('Chargement du texte…');
  let list = null;
  try { list = await loadChunks(rec); } catch (e) { list = null; }
  if (s !== serial || !playing) return;
  if (!list || !list.length) {
    consecutiveSkips++;
    setMsg('« ' + rec.title + ' » : pas de texte lisible à voix haute, cours suivant…');
    if (consecutiveSkips >= queue.length) { stopPlayback('Aucun cours lisible dans la sélection.'); return; }
    const next = nextIndex(1);
    if (next == null) { finishSelection(); return; }
    return playCourse(next, s);
  }
  consecutiveSkips = 0;
  utterErrors = 0; chunksSpoken = 0; naturalFails = 0;
  chunks = list;
  setMsg('');
  /* Préchargement du cours suivant : enchaînement sans blanc */
  const nIdx = nextIndex(1);
  if (nIdx != null && queue[nIdx]) loadChunks(queue[nIdx]).catch(() => {});
  speakCurrent();
}

/* Index suivant selon le mode ; null si fin de sélection */
function nextIndex(dir) {
  const n = queue.length;
  if (!n) return null;
  let i = courseIdx + dir;
  if (mode === 'boucle' || mode === 'aleatoire') {
    if (i >= n) {
      if (dir > 0 && mode === 'aleatoire') queue = shuffle(queue.slice());
      i = 0;
    }
    if (i < 0) i = n - 1;
    return i;
  }
  return (i >= 0 && i < n) ? i : null;
}

function onCourseEnd() {
  if (mode === 'repeter-cours') { chunkIdx = 0; speakCurrent(); return; }
  const next = nextIndex(1);
  if (next == null) { finishSelection(); return; }
  playCourse(next);
}

function finishSelection() {
  stopPlayback('Sélection terminée 🎉');
}

function stepCourse(dir) {
  if (!playing || !queue.length) return;
  if (dir > 0 && mode === 'repeter-cours') { playCourse(nextIndex(1) == null ? courseIdx : (courseIdx + 1) % queue.length); return; }
  const n = nextIndex(dir);
  if (n == null) {
    if (dir > 0) finishSelection();
    return;
  }
  serial++;
  haltSound();
  paused = false;
  if (audioCtx && audioCtx.state === 'suspended') { try { void audioCtx.resume(); } catch (e) {} }
  playCourse(n, serial);
}

function togglePause() {
  if (!playing) return;
  if (mp3Active && mp3El) {
    if (mp3El.paused) { void mp3El.play().catch(() => {}); paused = false; }
    else { mp3El.pause(); paused = true; }
    updateBar();
    return;
  }
  try {
    if (voiceChoice === 'device') {
      if (paused) { speechSynthesis.resume(); paused = false; }
      else { speechSynthesis.pause(); paused = true; }
    } else if (audioCtx) {
      if (paused) { void audioCtx.resume(); paused = false; }
      else { void audioCtx.suspend(); paused = true; }
    }
  } catch (e) {}
  updateBar();
}

function startPlayback() {
  buildBarOnce();
  showBar();
  try {
    const chosen = catalog.filter(r => selected.has(r.id));
    if (!chosen.length) { setMsg('Aucun cours coché : rouvre le panneau Repeat et coche des cours.'); return; }
    setMsg('Préparation…');
    /* Activer le son dans le geste de l'utilisateur (clic sur Écouter) */
    try {
      if (window.AudioContext) {
        if (!audioCtx) audioCtx = new AudioContext();
        void audioCtx.resume();
      }
    } catch (e) {}
    if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} } /* ne pas se superposer au lecteur intégré */
    serial++;
    queue = mode === 'aleatoire' ? shuffle(chosen.slice()) : chosen.slice();
    playing = true; paused = false; consecutiveSkips = 0;
    requestWakeLock();
    startKeepAlive();
    playCourse(0, serial);
  } catch (err) {
    setMsg('Oups, un souci technique au démarrage de la lecture. Réessaie, ou rouvre le classeur dans Chrome.');
  }
}

function stopPlayback(message) {
  serial++;
  playing = false; paused = false;
  chunks = []; chunkIdx = 0;
  stopMp3();
  haltSound();
  if (audioCtx && audioCtx.state === 'suspended') { try { void audioCtx.resume(); } catch (e) {} }
  releaseWakeLock();
  stopKeepAlive();
  if (bar && queue.length) {
    barTitle.textContent = '🔁 Repeat';
    barProg.textContent = '';
    if (playBtn) playBtn.textContent = '▶';
  }
  if (message != null) setMsg(message);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'none'; } catch (e) {} }
}

/* ---------------- Minuteur d'arrêt ---------------- */
function setSleepTimer(minutes) {
  if (sleepTimerId) { clearTimeout(sleepTimerId); sleepTimerId = null; }
  if (!minutes) { setMsg('Minuteur désactivé.'); return; }
  setMsg('⏲ Arrêt automatique dans ' + minutes + ' min.');
  sleepTimerId = setTimeout(() => {
    sleepTimerId = null;
    if (timerSel) timerSel.value = '0';
    stopPlayback('⏲ Minuteur : lecture arrêtée. Bonne révision !');
  }, minutes * 60000);
}

/* ---------------- WakeLock + garde Chrome ---------------- */
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { wakeLock = null; }
}
function releaseWakeLock() {
  try { if (wakeLock) wakeLock.release(); } catch (e) {}
  wakeLock = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && playing && !wakeLock) requestWakeLock();
});
function startKeepAlive() { /* Chrome met parfois la synthèse en pause tout seul */
  stopKeepAlive();
  keepAliveId = setInterval(() => {
    if (playing && !paused && window.speechSynthesis && speechSynthesis.speaking) {
      try { speechSynthesis.resume(); } catch (e) {}
    }
  }, 10000);
}
function stopKeepAlive() { if (keepAliveId) { clearInterval(keepAliveId); keepAliveId = null; } }

/* ---------------- Media Session ---------------- */
function updateMediaSession(rec) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: rec.title,
      artist: 'Classeur IFSI — Repeat',
      album: 'UE ' + (rec.ue || '') + ' · ' + (rec.sem || '')
    });
    navigator.mediaSession.setActionHandler('play', () => { if (paused) togglePause(); });
    navigator.mediaSession.setActionHandler('pause', () => { if (!paused) togglePause(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => stepCourse(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => stepCourse(1));
    navigator.mediaSession.setActionHandler('stop', () => stopPlayback('Lecture arrêtée.'));
  } catch (e) {}
}

/* ---------------- Démarrage ---------------- */
let barBuilt = false;
function buildBarOnce() { if (!barBuilt) { buildBar(); barBuilt = true; } }

async function init() {
  injectStyles();
  /* Préférences persistées */
  const savedSel = loadLS(LS_SELECTION);
  if (savedSel) { try { JSON.parse(savedSel).forEach(id => selected.add(id)); } catch (e) {} }
  const savedMode = loadLS(LS_MODE);
  if (savedMode && MODES.some(m => m[0] === savedMode)) mode = savedMode;
  const savedRate = parseFloat(loadLS(LS_RATE) || '');
  if (savedRate && RATES.some(r => parseFloat(r[0]) === savedRate)) rate = savedRate;
  const savedVoice = loadLS(LS_VOICE);
  if (savedVoice && VOICES.some(v => v[0] === savedVoice)) voiceChoice = savedVoice;

  catalog = await loadCatalog();
  /* Ne conserver de la sélection restaurée que les ids encore présents */
  if (savedSel) for (const id of [...selected]) if (!catalog.some(r => r.id === id)) selected.delete(id);

  const nav = document.querySelector('.learning-nav');
  if (nav) {
    const btn = el('button', { className: 'ifr-nav-btn', type: 'button', id: 'ifr-open' }, '🔁 Repeat');
    btn.onclick = openPanel;
    nav.appendChild(btn);
  }
  if ('speechSynthesis' in window) {
    try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => pickVoice(); } catch (e) {}
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && overlay) closePanel(); });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
