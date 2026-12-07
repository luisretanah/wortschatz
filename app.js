(() => {
'use strict';

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ART = { m: 'der', f: 'die', n: 'das', p: 'die' };
const GENUS_WORD = { m: 'maskulin', f: 'feminin', n: 'neutral' };
const DAY = 86400000;
const view = $('#view');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const today = () => new Date().toISOString().slice(0, 10);
const plainEx = t => t.replace(/[⟦⟧]/g, '');
const markEx = t => esc(t).replace(/⟦(.*?)⟧/g, '<mark>$1</mark>');
const svg = (d, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  speak: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  play: svg('<path d="M8 5.5v13l10-6.5z"/>'),
  chev: svg('<path d="m9.5 6 6 6-6 6"/>'),
  back: svg('<path d="m14.5 6-6 6 6 6"/>'),
  more: svg('<circle cx="5.5" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="18.5" cy="12" r="1.1"/>'),
  cards: svg('<rect x="3.5" y="7" width="13" height="13" rx="2"/><path d="M8 3.5h10.5a2 2 0 0 1 2 2V16"/>'),
  share: svg('<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M6 11v8.5h12V11"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>'),
  check: svg('<path d="m5.5 12.5 4 4 9-9"/>'),
  x: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  heart: svg('<path d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z"/>'),
  pen: svg('<path d="M4.5 19.5l1-4L15.8 5.2a2 2 0 0 1 2.9 0l.1.1a2 2 0 0 1 0 2.9L8.5 18.5z"/><path d="M13.5 7.5l3 3"/>'),
  spark: svg('<path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z"/>'),
};

// ---------- storage ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('ws.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ws.' + k, JSON.stringify(v)); } catch (e) { toast('Speicher ist voll'); } },
};
let words = store.get('words', {});
let history = store.get('history', []);
let cache = store.get('cache', {});
let prefs = store.get('prefs', { dir: 'mix' });
// 2026-11-23: practice now starts on all words; reset an earlier 'mine' choice once.
if (!prefs.v2) { delete prefs.src; prefs.v2 = 1; store.set('prefs', prefs); }

let stats = store.get('stats', { days: {}, gender: {} });
const saveWords = () => store.set('words', words);
const saveStats = () => store.set('stats', stats);

function cachePut(q, r) {
  cache['v2|' + q] = { t: Date.now(), r };  // exact spelling: Gift and gift are different words
  const keys = Object.keys(cache);
  if (keys.length > 160) keys.sort((a, b) => cache[a].t - cache[b].t).slice(0, keys.length - 160).forEach(k => delete cache[k]);
  store.set('cache', cache);
}
function cacheGet(q) {
  const c = cache['v2|' + q];
  return c && Date.now() - c.t < 30 * DAY ? c.r : null;
}

// ---------- simple explanations (build/: subtitle frequency top words, written at B1) ----------
let SIMPLE = {};
let POOL = [];
let pwCache = {};
const poolReady = fetch('pool.json').then(r => r.ok ? r.json() : []).then(d => { POOL = d || []; pwCache = {}; }).catch(() => {});
const simpleReady = fetch('simple.json').then(r => r.ok ? r.json() : {}).then(d => { SIMPLE = d || {}; SIMPLE_LC = null; }).catch(() => {});
let SIMPLE_LC = null;
function simpleFor(title) {
  if (!title) return null;
  if (SIMPLE[title]) return SIMPLE[title];
  // "Abendessen" falls back to "abendessen" (and the other way round): nearly the same meaning
  if (!SIMPLE_LC) { SIMPLE_LC = {}; for (const k in SIMPLE) SIMPLE_LC[k.toLowerCase()] = SIMPLE[k]; }
  return SIMPLE_LC[title.toLowerCase()] || null;
}
// Word family (2026-11-24, "Vertrautheit"): a rarer word without its own simple explanation
// borrows the one of the word it is built from (vertraut -> Vertrautheit, Freund -> freundlich).
// -heit/-keit/-ung only from verbs and adjectives ("Satzung" is not about a Satz).
const FAM_RULES = [
  ['lichkeit', ['lich'], false], ['igkeit', ['ig', ''], false], ['heit', [''], false], ['keit', ['', 'ig', 'lich'], false],
  ['ung', ['en', 'n'], false], ['schaft', ['', 'en', 'n'], true], ['ität', ['', 'isch'], false],
  ['lich', ['', 'e', 'en'], true], ['isch', ['', 'e'], true], ['ig', ['', 'e', 'en'], true],
  ['los', ['', 'e', 'en'], true], ['bar', ['en', 'n'], false], ['sam', ['en', 'n'], false],
];
function familyOf(title) {
  if (!title || /\s/.test(title) || SIMPLE[title]) return null;
  const w = title.toLowerCase();
  for (const [suf, ends, nouns] of FAM_RULES) {
    if (!w.endsWith(suf) || w.length - suf.length < 3) continue;
    const st = w.slice(0, -suf.length);
    const cands = ends.map(e => st + e);
    const caps = nouns ? cands.map(c => c[0].toUpperCase() + c.slice(1)) : [];
    // adjectives from nouns look for the noun first ("seitlich" -> Seite, not seit)
    const order = suf.length <= 4 && nouns ? caps.concat(cands) : cands.concat(caps);
    for (const c of order) if (c.toLowerCase() !== w && SIMPLE[c]) return { base: c, sim: SIMPLE[c] };
  }
  return null;
}
// The plain meaning a learner should see first: the simple one if we have it, else Wiktionary's.
function plainMeaning(e, sense) {
  const s = simpleFor(e.title);
  if (s && (!sense || sense === e.senses[0])) return s[0][0];
  return splitLabel((sense || e.senses[0] || { text: '' }).text).text;
}

// ---------- themes ----------
const THEMES = (window.THEMES || []).map(t => ({
  ...t,
  items: t.words.map(item => {
    const raw = typeof item === 'string' ? item : item.w;
    const m = raw.match(/^(der|die|das) (.+)$/);
    const g = m ? { der: 'm', die: 'f', das: 'n' }[m[1]] : null;
    const lemma = m ? m[2] : raw.replace(/^sich /, '');
    return { raw, lemma, g, hint: typeof item === 'string' ? '' : item.hint, bare: raw.replace(/^(der|die|das) /, '') };
  }),
}));
const PLURAL_ONLY = new Set(window.PLURAL_ONLY || []);
const HINTS = {};
THEMES.forEach(t => t.items.forEach(i => { if (i.hint) HINTS[i.lemma] = i.hint; }));
const ALL_THEME = THEMES.flatMap(t => t.items);

// ---------- entry helpers ----------
const isNoun = e => /Substantiv/.test(e.pos || '');
function gclass(e) {
  if (e.pluralOnly) return 'p';
  if (e.genus && e.genus.length === 1) return e.genus[0];
  return '';
}
function artOf(e) {
  if (e.pluralOnly) return 'die';
  return (e.genus || []).map(g => ART[g]).join('/');
}
function wordKey(title, e) { return title + '|' + e.pos + '|' + (e.plural || ''); }
function examplesFor(e, n) {
  return e.examples.filter(x => x.n === n).sort((a, b) => ((a.old || 0) - (b.old || 0)) || (a.quote - b.quote) || (a.text.length - b.text.length));
}
function snapshot(title, e) {
  const senses = e.senses.slice(0, 6);
  const examples = [];
  senses.forEach(s => examplesFor(e, s.n).slice(0, 3).forEach(x => examples.push(x)));
  return {
    title, pos: e.pos, genus: e.genus, plural: e.plural, pluralOnly: e.pluralOnly, genitive: e.genitive,
    verb: e.verb, adj: e.adj, hyph: e.hyph, ipa: e.ipa, senses, examples,
    syn: e.syn.slice(0, 10), ant: e.ant.slice(0, 6), combos: e.combos.slice(0, 6), idioms: e.idioms.slice(0, 3),
    en: e.en.slice(0, 8), notes: e.notes.slice(0, 2),
  };
}
function level(w) {
  const s = w.srs;
  if (!s || !s.reps) return 0;
  if (s.ivl < 1) return 1;
  if (s.ivl < 7) return 2;
  if (s.ivl < 21) return 3;
  return 4;
}
const lvlDots = n => `<span class="dots" aria-label="Lernstand ${n} von 4">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`;
function artSpan(e, extra = '') {
  if (!isNoun(e)) return '';
  const a = artOf(e);
  return a ? `<span class="art ${gclass(e)}"${extra}>${esc(a)}</span>` : '';
}
function displayWord(w) {
  const e = w.snap || { genus: w.g ? [w.g] : [], pos: w.g ? 'Substantiv' : '' };
  return artSpan(e) + esc(w.display || w.title);
}
// Ent·schei·dung, the way a printed dictionary shows syllables
function syllables(e, title) {
  if (e.hyph && e.hyph.replace(/·/g, '') === title && e.hyph.includes('·'))
    return e.hyph.split('·').map(esc).join('<span class="syl">·</span><wbr>');
  return esc(title);
}
const verbAux = (aux, part) => (aux === 'sein' ? 'ist ' : 'hat ') + part;
function gramHTML(e, short, noKind) {
  const p = [];
  if (isNoun(e)) {
    if (e.pluralOnly) { if (!noKind) p.push('<i>Substantiv, nur Plural</i>'); }
    else {
      const g = (e.genus || []).map(x => GENUS_WORD[x]).join(' oder ');
      if (!noKind) p.push(`<i>Substantiv${g ? ', ' + g : ''}</i>`);
      if (e.plural) p.push(`Plural <b>die ${esc(e.plural)}</b>`);
      else p.push('kein Plural');
      if (e.genitive && !short) p.push(`Genitiv <b>${e.genus[0] === 'f' ? 'der' : 'des'} ${esc(e.genitive)}</b>`);
    }
  } else if (e.verb) {
    if (!noKind) p.push('<i>Verb</i>');
    if (e.verb.er) p.push(`er <b>${esc(e.verb.er)}</b>`);
    if (e.verb.praet) p.push(`<b>${esc(e.verb.praet)}</b>`);
    if (e.verb.part) p.push(`<b>${esc(verbAux(e.verb.aux, e.verb.part))}</b>${e.verb.aux2 ? ` / <b>${esc(verbAux(e.verb.aux2, e.verb.part))}</b>` : ''}`);
  } else if (e.adj) {
    if (!noKind) p.push('<i>Adjektiv</i>');
    if (e.adj.komp && e.adj.komp !== '—') p.push(`<b>${esc(e.adj.komp)}</b>`);
    if (e.adj.sup && e.adj.sup !== '—') p.push(`am <b>${esc(e.adj.sup)}</b>`);
  } else if (!noKind) p.push(`<i>${esc(e.pos || '')}</i>`);
  return p.map(x => `<span class="g">${x}</span>`).join(' ');
}
function splitLabel(text) {
  const lm = text.match(/^([^:]{2,60}):\s+(.+)$/);
  let label = '';
  if (lm && lm[1].split(' ').length <= 5) { label = lm[1]; text = lm[2]; }
  label = label.replace(/\brefl\./g, 'reflexiv').replace(/\bintrans\./g, 'intransitiv').replace(/\btrans\./g, 'transitiv')
    .replace(/\bugs\./g, 'umgangssprachlich').replace(/\bübertr\./g, 'übertragen');
  return { label, text };
}

// ---------- speech ----------
let deVoice = null;
// Apple's joke voices (Grandpa, Bubbles ...) are German too; never pick them
const NOVELTY = /Eddy|Flo\b|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bahh|Bells|Boing|Bubbles|Cellos|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Albert|News/i;
function pickVoice() {
  const all = speechSynthesis.getVoices().filter(v => /^de(-|_|$)/i.test(v.lang) && !NOVELTY.test(v.name));
  const local = all.filter(v => v.localService !== false);       // voices on the device work offline and never stall
  const pool = local.length ? local : all;
  const de = pool.filter(v => /^de[-_]DE/i.test(v.lang));
  const vs = de.length ? de : pool;
  deVoice = vs.find(v => /premium|enhanced|erweitert/i.test(v.name)) || vs.find(v => /Anna|Helena|Petra|Markus|Yannick|Martin/i.test(v.name)) || vs[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', pickVoice) : (speechSynthesis.onvoiceschanged = pickVoice); }
// iPhone and iPad (iPadOS reports itself as a Mac with touch)
const APPLE_TOUCH = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let talking = [], speakBtn = null;  // keep the sentences referenced, or phones drop them mid-sentence
function speakState(btn, on) {
  if (speakBtn && speakBtn !== btn) speakBtn.classList.remove('speaking');
  speakBtn = on ? btn : null;
  if (btn) btn.classList.toggle('speaking', on);
}
function speak(text, btn, opts = {}) {
  const S = window.speechSynthesis;
  if (!S || !window.SpeechSynthesisUtterance) return toast('Vorlesen geht hier nicht');
  if (!deVoice) pickVoice();
  // on the iPhone the plainest call is the one that works: German language, the phone's own German voice
  const ownVoice = opts.voice !== undefined ? opts.voice : (APPLE_TOUCH ? null : deVoice);
  const parts = (String(text).match(/[^.!?]+[.!?]*/g) || [String(text)]).map(t => t.trim()).filter(Boolean);
  let warned = false;
  talking = parts.map((t, i) => {
    const u = new SpeechSynthesisUtterance(t);
    u.lang = ownVoice ? ownVoice.lang.replace('_', '-') : 'de-DE';
    if (!APPLE_TOUCH) u.rate = 0.92;
    if (ownVoice) u.voice = ownVoice;
    if (opts.log) ['start', 'end', 'error'].forEach(k => u.addEventListener(k, e => opts.log(k + (e.error ? ': ' + e.error : ''))));
    u.onerror = e => { speakState(btn, false); if (!warned && !/interrupted|canceled/.test(e.error)) { warned = true; toast('Vorlesen geht gerade nicht'); } };
    if (i === parts.length - 1) u.onend = () => speakState(btn, false);
    return u;
  });
  speakState(btn, true);
  setTimeout(() => { if (speakBtn === btn && !S.speaking) speakState(btn, false); }, 4000);
  // the iPhone only speaks from inside a tap, so speak right away; stop first only if something is playing
  const busy = S.speaking || S.pending, mine = talking;
  if (busy) S.cancel();
  if (S.paused) S.resume();
  mine.forEach(u => S.speak(u));
  if (opts.log) opts.log('speak ' + (ownVoice ? ownVoice.name : 'Standard') + (busy ? ' (nach Stopp)' : ''));
  // some phones swallow the sentence right after a stop: try once more if nothing started (not needed on the iPhone)
  if (busy && !APPLE_TOUCH) setTimeout(() => { if (talking === mine && !S.speaking && !S.pending) mine.forEach(u => S.speak(u)); }, 300);
}

// Sound check: #/ton shows what this phone offers and logs what happens on each test
function renderSoundCheck() {
  view.className = '';
  const S = window.speechSynthesis;
  const vs = S ? S.getVoices().filter(v => /^de/i.test(v.lang)) : [];
  view.innerHTML = `<div class="head"><h1 class="page-title">Ton-Test</h1><p class="page-sub">Tipp auf einen Knopf. Kommt ein Ton?</p></div>
    <div class="card" style="padding:18px">
      <button class="btn primary wide" data-t="std">Test 1: Standardstimme</button>
      <button class="btn wide" style="margin-top:10px" data-t="pick">Test 2: ${esc(deVoice ? deVoice.name : 'keine Stimme gewählt')}</button>
      <button class="btn wide" style="margin-top:10px" data-t="first">Test 3: ${esc(vs[0] ? vs[0].name : 'keine deutsche Stimme')}</button>
    </div>
    <pre id="tlog" style="white-space:pre-wrap;font-size:13px;margin-top:16px">${esc([
      'Gerät: ' + navigator.userAgent.replace(/^Mozilla\/5.0 /, ''),
      'iPhone/iPad: ' + APPLE_TOUCH + ' · als App: ' + !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches),
      'Vorlesen vorhanden: ' + !!S,
      'Deutsche Stimmen (' + vs.length + '): ' + vs.map(v => v.name + (v.localService ? '' : ' (online)')).join(', '),
    ].join('\n'))}</pre>`;
  if (S && !vs.length && !renderSoundCheck.retried) { renderSoundCheck.retried = true; setTimeout(() => location.hash === '#/ton' && renderSoundCheck(), 1000); }  // voices can arrive late
  const log = m => { $('#tlog').textContent += '\n' + new Date().toLocaleTimeString('de-DE') + '  ' + m; };
  $$('[data-t]').forEach(b => b.onclick = () => {
    const t = b.dataset.t;
    speak('Hallo, das ist ein Test.', b, { log, voice: t === 'std' ? null : t === 'pick' ? deVoice : (vs[0] || null) });
  });
}

// ---------- toast & sheet ----------
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1900);
}
function sheet(html, bind) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg) close(); });
  document.body.appendChild(bg);
  bind && bind(bg, close);
  return close;
}

// ---------- router ----------
function route() {
  const h = decodeURIComponent(location.hash.slice(2) || 'suchen');
  const [tab, ...rest] = h.split('/');
  const arg = rest.join('/');
  $$('.tabbar a').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  document.body.classList.toggle('in-session', tab === 'ueben' && !!arg);
  window.scrollTo(0, 0);
  if (tab === 'ton') return renderSoundCheck();
  if (tab === 'woerter') return renderWords(arg);
  if (tab === 'ueben') return arg ? startSession(arg) : renderPractice();
  if (tab === 'themen') return arg ? renderTheme(arg) : renderThemes();
  return renderSearch(arg);
}
window.addEventListener('hashchange', route);
const go = h => { if (location.hash === h) route(); else location.hash = h; };

// ---------- search ----------
function searchBar(value) {
  return `<div class="search-wrap">
    <form class="search" role="search" autocomplete="off">
      ${ICON.search}
      <input id="q" type="text" inputmode="search" enterkeyhint="search" placeholder="Wort suchen" value="${esc(value)}"
        autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Wort suchen">
      <button type="button" class="clear" aria-label="Eingabe löschen" ${value ? '' : 'hidden'}>${ICON.x.replace('class="i"', 'class="i" style="width:14px;height:14px;stroke-width:2.4"')}</button>
    </form>
    <ul class="suggest" hidden></ul>
  </div>`;
}

function bindSearch() {
  const form = $('.search'), input = $('#q'), list = $('.suggest'), clear = $('.clear');
  let t, last = '';
  input.addEventListener('input', () => {
    clear.hidden = !input.value;
    clearTimeout(t);
    const v = input.value.trim();
    if (v.length < 2) { list.hidden = true; return; }
    t = setTimeout(async () => {
      last = v;
      const s = await Wiki.suggest(v);
      if (last !== v || input.value.trim() !== v) return;
      list.innerHTML = s.map(x => `<li><button type="button" data-w="${esc(x)}">${esc(x)}</button></li>`).join('');
      list.hidden = !s.length;
    }, 200);
  });
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { input.blur(); go('#/suchen/' + encodeURIComponent(b.dataset.w)); } });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value.trim(); if (v) { input.blur(); list.hidden = true; go('#/suchen/' + encodeURIComponent(v)); } });
  clear.addEventListener('click', () => { input.value = ''; clear.hidden = true; list.hidden = true; input.focus(); });
}

function localDay() { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); }
// A new word at local midnight, from the middle level of the pool (useful B1-B2 words with a simple explanation).
function wordOfDay() {
  const list = POOL.filter(p => p[3] === 2 && 'nva'.includes(p[2]) && !/\s/.test(p[0]));
  if (list.length) {
    const p = list[(localDay() * 7919) % list.length];
    return { raw: p[0], lemma: p[0], bare: p[0], g: { der: 'm', die: 'f', das: 'n' }[p[1]] || null, hint: '', kind: POSNAME[p[2]] };
  }
  return ALL_THEME[(localDay() * 7919) % ALL_THEME.length];
}

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;

function renderSearch(q) {
  view.className = q ? '' : 'home';
  if (q) {
    view.innerHTML = searchBar(q) + '<div id="result"></div>';
    bindSearch();
    return doLookup(q);
  }
  const date = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const due = Object.values(words).filter(x => x.snap && (!x.srs || x.srs.due <= Date.now())).length;
  const total = Object.keys(words).length;
  const showInstall = isIOS && !standalone && !store.get('installSeen', false);
  view.innerHTML = `
    ${showInstall ? `<div class="banner" id="install">${ICON.share}<div>Als App speichern: unten auf <b>Teilen</b> tippen, dann <b>Zum Home-Bildschirm</b>.</div><button id="install-ok">OK</button></div>` : ''}
    <div class="brand"><span class="mark">W</span><span class="name">Wort für Wort</span><span class="tag">${esc(date)}</span></div>
    <header class="hero"><svg class="art-ill" viewBox="0 0 92 92" aria-hidden="true">
      <circle cx="50" cy="46" r="34" fill="var(--accent-soft)"/>
      <path d="M24 34c8-4 15-4 22 1v30c-7-5-14-5-22-1z" fill="var(--page-solid)" stroke="var(--accent-2)" stroke-width="2" stroke-linejoin="round"/>
      <path d="M68 34c-8-4-15-4-22 1v30c7-5 14-5 22-1z" fill="var(--page-solid)" stroke="var(--accent-2)" stroke-width="2" stroke-linejoin="round"/>
      <path d="M30 42c4-1.5 7-1.5 10 0M30 48c4-1.5 7-1.5 10 0M52 42c3-1.5 6-1.5 10 0M52 48c3-1.5 6-1.5 10 0" stroke="var(--accent-2)" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>
      <path d="M74 14l2.2 5.6 5.8 2.2-5.8 2.2L74 30l-2.2-5.8-5.8-2.2 5.8-2.2z" fill="#E7A24A"/>
      <path d="M18 66l1.4 3.6 3.6 1.4-3.6 1.4L18 76l-1.4-3.6-3.6-1.4 3.6-1.4z" fill="var(--accent-2)"/>
      <circle cx="20" cy="22" r="2.6" fill="#E58AA8"/>
    </svg>
      <h1>Jeden Tag ein neues Wort. <em>Auf Deutsch erklärt.</em></h1>
      <p>Suchen, verstehen, üben. In deinem Tempo.</p>
      ${total ? `<a class="treasure" href="#/woerter"><i>${ICON.spark.replace('class="i"', 'class="i" style="width:13px;height:13px;fill:currentColor;stroke:none"')}</i>Meine Wörter: <b>${total}</b></a>` : ''}
    </header>
    ${searchBar('')}
    <div class="lbl">Wort des Tages</div>
    <a class="card wotd" id="wotd" href="#/suchen">
      <div class="hw" id="wotd-hw"><div class="skel w60" style="height:30px"></div></div>
      <div class="gram" id="wotd-gram"></div>
      <div id="wotd-body"><div class="skel w80"></div><div class="skel w60"></div></div>
      <span class="open">Mehr lesen ${ICON.chev.replace('class="i"', 'class="i" style="width:16px;height:16px"')}</span>
    </a>
    ${total ? `<a class="card due" href="${due ? '#/ueben/karten' : '#/ueben'}" style="margin-top:14px">
      <span class="stack">${ICON.cards}</span>
      <div><h2>${due ? `${due} ${due === 1 ? 'Wort wartet' : 'Wörter warten'} auf dich` : 'Für heute alles geübt'}</h2><p>${due ? 'Karteikarten jetzt üben' : `${total} Wörter in deiner Sammlung`}</p></div>
      <span class="chev">${ICON.chev}</span></a>` : ''}
    ${history.length ? `<div class="lbl">Zuletzt gesucht</div>
      <div class="index">${history.slice(0, 6).map(h => `<a class="row" href="#/suchen/${encodeURIComponent(h)}"><div class="main"><div class="w">${esc(h)}</div></div><span class="chev">${ICON.chev}</span></a>`).join('')}</div>` : ''}`;
  bindSearch();
  const ok = $('#install-ok');
  if (ok) ok.onclick = () => { store.set('installSeen', true); $('#install').remove(); };
  Promise.all([poolReady, simpleReady]).then(() => {
    const w = wordOfDay();
    const card = $('#wotd');
    if (!card) return;
    card.href = '#/suchen/' + encodeURIComponent(w.lemma);
    $('#wotd-hw').innerHTML = (w.g ? `<span class="art ${PLURAL_ONLY.has(w.raw) ? 'p' : w.g}">${ART[w.g]}</span>` : '') + esc(w.bare);
    const theme = THEMES.find(t => t.items.includes(w));
    $('#wotd-gram').textContent = theme ? theme.name : (w.kind || '');
    fillWotd(w);
  });
}

async function fillWotd(w) {
  const body = $('#wotd-body');
  if (!body) return;
  const sim = simpleFor(w.lemma);
  // the simple explanation shows at once; Wiktionary only adds the grammar line
  if (sim) body.innerHTML = `<p class="def">${esc(sim[0][0])}</p>` + (sim[1] ? `<p class="ex">${markEx(sim[1])}</p>` : '');
  let r = cacheGet(w.lemma);
  if (!r) { try { r = await Wiki.lookup(w.lemma); if (r) cachePut(w.lemma, r); } catch (e) { r = null; } }
  if (!document.body.contains(body)) return;
  if (!r) { if (!sim) body.innerHTML = w.hint ? `<p class="def">${esc(w.hint)}</p>` : ''; return; }
  let e = r.entries[0];
  if (w.g) e = r.entries.find(x => isNoun(x) && x.genus.includes(w.g)) || e;
  $('#wotd-gram').innerHTML = gramHTML(e, true);
  if (!sim) {
    const s = e.senses[0];
    const ex = s && examplesFor(e, s.n)[0];
    body.innerHTML = (s ? `<p class="def">${esc(splitLabel(s.text).text)}</p>` : '') + (ex && !ex.quote ? `<p class="ex">${markEx(ex.text)}</p>` : '');
  }
}

let lookupToken = 0;
async function doLookup(q) {
  const token = ++lookupToken;
  const out = $('#result');
  out.innerHTML = `<div class="loading"><div class="spinner"></div>Suche „${esc(q)}“ …</div>`;
  await simpleReady;
  let r = cacheGet(q);
  if (!r) {
    try {
      r = await Wiki.lookup(q);
      if (r) cachePut(q, r);
    } catch (e) {
      const saved = Object.values(words).filter(w => w.snap && w.title.toLowerCase() === q.toLowerCase());
      if (saved.length) r = { title: saved[0].title, entries: saved.map(w => w.snap), offline: true };
      else { if (token === lookupToken) out.innerHTML = `<div class="empty"><h2>Keine Verbindung</h2><p>Ohne Internet gehen nur deine gemerkten Wörter.</p></div>`; return; }
    }
  }
  if (token !== lookupToken || !document.body.contains(out)) return;
  if (!r || !r.entries.length) return notFound(q);
  history = [r.title, ...history.filter(h => h !== r.title)].slice(0, 20);
  store.set('history', history);
  out.innerHTML = renderResult(r);
  bindResult(r);
}

async function notFound(q) {
  const out = $('#result');
  out.innerHTML = `<div class="empty"><h2>Nicht gefunden</h2><p>„${esc(q)}“ steht nicht im Wörterbuch.</p>
    <p id="alts-l" hidden style="margin-top:18px">Meintest du vielleicht:</p><div class="chips" id="alts" style="justify-content:center;margin-top:12px"></div>
    <a class="btn" style="margin-top:24px" href="https://www.duden.de/suchen/dudenonline/${encodeURIComponent(q)}" target="_blank" rel="noopener">Im Duden suchen</a></div>`;
  const s = await Wiki.suggest(q.slice(0, Math.max(3, q.length - 2)));
  if (!$('#alts')) return;
  $('#alts').innerHTML = s.slice(0, 6).map(x => `<a class="chip" href="#/suchen/${encodeURIComponent(x)}">${esc(x)}</a>`).join('');
  $('#alts-l').hidden = !s.length;
}

function exHTML(x, hidden) {
  return `<p class="ex"${hidden ? ' hidden' : ''}>${markEx(x.text)}<button class="say" data-say="${esc(plainEx(x.text))}" aria-label="Satz vorlesen">${ICON.play}</button><a class="tr" href="https://www.deepl.com/translator#de/en/${encodeURIComponent(plainEx(x.text))}" target="_blank" rel="noopener">EN ↗</a></p>`;
}

function senseHTML(e, s, j, count) {
  const { label, text } = splitLabel(s.text);
  const exs = examplesFor(e, s.n);
  const extra = exs.slice(2, 8);
  return `<li class="sense"><span class="num">${count > 1 ? 'Bedeutung ' + esc(s.n) : 'Bedeutung'}</span>
    <div class="def">${label ? `<span class="label">${esc(label)}</span> ` : ''}${esc(text)}</div>
    <div class="exs">${exs.slice(0, 2).map(x => exHTML(x)).join('')}${extra.map(x => exHTML(x, true)).join('')}
    ${extra.length ? `<button class="more" data-more>Mehr Beispiele (${extra.length})</button>` : ''}</div>
  </li>`;
}

function entryHTML(r, e, i) {
  const title = r.title;
  const key = wordKey(title, e);
  const saved = !!words[key];
  const art = isNoun(e) ? artOf(e) : '';
  const hint = HINTS[title];
  const syn = e.syn.filter(s => s.close).concat(e.syn.filter(s => !s.close)).slice(0, 12);
  const idioms = e.idioms.slice(0, 5);
  const notes = e.notes.filter(n => !/Person|Indikativ|Konjunktiv/.test(n)).slice(0, 1);
  const simple = i === 0 ? simpleFor(title) : null;
  const fam = i === 0 && !simple ? familyOf(title) : null;
  const mySentences = [...(sentences[key] || []), ...(i === 0 ? sentences['pool|' + title] || [] : [])];
  // easy-first for words without a simple explanation: only synonyms that are common words themselves
  const near = simple ? [] : e.syn.filter(s => !/\s/.test(s.w) && simpleFor(s.w)).slice(0, 2);
  const kind = isNoun(e) ? (e.pluralOnly ? 'Substantiv · nur Plural' : 'Substantiv' + (e.genus.length ? ' · ' + e.genus.map(g => GENUS_WORD[g]).join(' oder ') : '')) : (e.pos || '');
  return `<article class="entry" data-i="${i}">
    <div class="entry-top">
      <div class="eyebrow">${esc(kind)}</div>
      <h1 class="headword" lang="de">${artSpan(e)}${syllables(e, title)}</h1>
      <p class="gram">${gramHTML(e, false, true)}</p>
      ${e.ipa ? `<p class="ipa">[${esc(e.ipa)}]</p>` : ''}
      ${!simple && near.length ? `<p class="near">≈ ${near.map(s => `<a href="#/suchen/${encodeURIComponent(s.w)}">${esc(s.w)}</a>`).join(', ')}</p>` : ''}
      <div class="actions">
        <button class="act" data-speak="${esc((art ? art.split('/')[0] + ' ' : '') + title)}">${ICON.speak}Anhören</button>
        <button class="act ${saved ? 'on' : ''}" data-save="${i}" aria-pressed="${saved}">${ICON.heart}<span>${saved ? 'Gemerkt' : 'Merken'}</span></button>
        <button class="act" data-en="${i}" aria-expanded="false">${ICON.globe}<span>Englisch</span></button>
      </div>
      <div class="en-slot"></div>
    </div>
    <div class="entry-body">
    ${simple ? `<div class="simple"><small>Einfach erklärt</small>${simple[0].length > 1 ? `<ol>${simple[0].map(m => `<li>${esc(m)}</li>`).join('')}</ol>` : `<p class="m">${esc(simple[0][0])}</p>`}${simple[1] ? exHTML({ text: simple[1] }) : ''}</div>` : ''}
    ${fam ? `<div class="simple fam"><small>Kommt von <a href="#/suchen/${encodeURIComponent(fam.base)}">${esc(fam.base)}</a></small><p class="m">${esc(fam.sim[0][0])}</p></div>` : ''}
    ${hint && i === 0 ? `<div class="usage"><small>Gut zu merken</small>${esc(hint)}</div>` : ''}
    ${simple || fam ? '<div class="lbl" style="margin-top:26px">Im Wörterbuch</div>' : ''}
    ${mySentences.length ? `<div class="mine"><small>Deine Sätze</small>${mySentences.map(s => `<p>${esc(s.text)}</p>`).join('')}</div>` : ''}
    ${notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}
    <ol class="senses">${e.senses.map((s, j) => senseHTML(e, s, j, e.senses.length)).join('')}</ol>
    ${syn.length ? `<div class="lbl">Synonyme</div><div class="chips">${syn.map(s => `<a class="chip" href="#/suchen/${encodeURIComponent(s.w)}">${esc(s.w)}</a>`).join('')}</div>` : ''}
    ${i === 0 ? '<div id="ot" hidden></div>' : ''}
    ${e.ant.length ? `<div class="lbl">Gegenteil</div><div class="chips">${e.ant.slice(0, 8).map(s => `<a class="chip" href="#/suchen/${encodeURIComponent(s.w)}">${esc(s.w)}</a>`).join('')}</div>` : ''}
    ${e.combos.length ? `<div class="lbl">Oft zusammen</div><ul class="combo-list">${e.combos.slice(0, 8).map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}
    ${idioms.length ? `<div class="lbl">Redewendungen</div><ul class="combo-list">${idioms.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}
    </div>
    <div class="entry-foot">
      <div class="links">
        <a href="https://www.duden.de/suchen/dudenonline/${encodeURIComponent(title)}" target="_blank" rel="noopener">Duden ↗</a>
        <a href="https://www.dwds.de/wb/${encodeURIComponent(title)}" target="_blank" rel="noopener">DWDS ↗</a>
        <a href="https://de.wiktionary.org/wiki/${encodeURIComponent(title)}" target="_blank" rel="noopener">Wiktionary ↗</a>
        <span class="src">Quelle: Wiktionary (CC BY-SA 4.0)${i === 0 ? ', weitere Synonyme: OpenThesaurus' : ''}${r.offline ? ' · offline gespeichert' : ''}</span>
      </div>
    </div>
  </article>`;
}

function renderResult(r) {
  return (r.formOf ? `<p class="formof"><b>${esc(r.formOf.form)}</b> ist eine Form von <b>${esc(r.title)}</b>${r.formOf.info ? ` (${esc(r.formOf.info.replace(/ des (Verbs|Substantivs|Adjektivs) .*$/, ''))})` : ''}</p>` : '')
    + (r.alsoForm ? `<p class="formof"><b>${esc(r.alsoForm.form)}</b> ist auch eine Form von <a href="#/suchen/${encodeURIComponent(r.alsoForm.base)}">${esc(r.alsoForm.base)}</a></p>` : '')
    + (r.also ? `<p class="formof">Gemeint war vielleicht: <a href="#/suchen/${encodeURIComponent(r.also)}">${esc(r.also)}</a></p>` : '')
    + r.entries.map((e, i) => entryHTML(r, e, i)).join('');
}

function bindResult(r) {
  const out = $('#result');
  out.addEventListener('click', async ev => {
    const t = ev.target.closest('button');
    if (!t) return;
    if (t.dataset.speak !== undefined) return speak(t.dataset.speak, t);
    if (t.dataset.say !== undefined) return speak(t.dataset.say, t);
    if (t.hasAttribute('data-more')) { $$('.ex[hidden]', t.parentElement).forEach(x => x.hidden = false); t.remove(); return; }
    if (t.dataset.save !== undefined) {
      const e = r.entries[+t.dataset.save];
      const key = wordKey(r.title, e);
      if (words[key]) { delete words[key]; toast('Nicht mehr gemerkt'); }
      else { words[key] = { key, title: r.title, snap: snapshot(r.title, e), added: Date.now(), srs: null, hint: HINTS[r.title] || '' }; toast('Gemerkt'); }
      saveWords();
      const on = !!words[key];
      t.classList.toggle('on', on);
      t.setAttribute('aria-pressed', on);
      t.querySelector('span').textContent = on ? 'Gemerkt' : 'Merken';
      return;
    }
    if (t.dataset.en !== undefined) return toggleEnglish(r, +t.dataset.en, t);
  });
  if (!r.offline) Wiki.thesaurus(r.title).then(list => {
    const have = new Set(r.entries.flatMap(e => e.syn.map(s => s.w)));
    const extra = list.filter(x => !have.has(x.w)).slice(0, 12);
    const box = $('#ot');
    if (!box || !extra.length) return;
    box.innerHTML = `<div class="lbl">Ähnliche Wörter</div><div class="chips">${extra.map(x => `<a class="chip" href="#/suchen/${encodeURIComponent(x.w)}">${esc(x.w)}${x.level ? ` <small>${esc(x.level)}</small>` : ''}</a>`).join('')}</div>`;
    box.hidden = false;
  });
}

const enCache = {};
async function toggleEnglish(r, i, btn) {
  const card = btn.closest('.entry');
  const slot = card.querySelector('.en-slot');
  if (btn.classList.contains('on')) { btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); slot.innerHTML = ''; card.classList.remove('en-mode'); return; }
  btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); card.classList.add('en-mode');
  const e = r.entries[i];
  slot.innerHTML = '<div class="en-panel"><div class="loading" style="padding:6px 0"><div class="spinner"></div></div></div>';
  if (!enCache[r.title]) enCache[r.title] = await Wiki.english(r.title);
  const gl = enCache[r.title];
  const posMatch = gl.filter(x => x.pos === e.pos);
  const show = posMatch.length ? posMatch : gl;
  const perSense = e.senses.map(s => ({ n: s.n, w: e.en.filter(x => x.n === s.n || x.n.split(/[,\s]+/).includes(s.n)).map(x => x.w) })).filter(x => x.w.length);
  slot.innerHTML = `<div class="en-panel">
    ${perSense.map(p => `<p><b>${esc(p.n)}</b> &nbsp;${esc(p.w.join(', '))}</p>`).join('')}
    ${show.length ? show.map(x => `<p class="pos">${esc(x.pos)}</p><ol>${x.glosses.slice(0, 6).map(g => `<li>${esc(g)}</li>`).join('')}</ol>`).join('') : (perSense.length ? '' : '<p>Keine englische Übersetzung gefunden.</p>')}
    <p class="fine">Die Beispielsätze haben jetzt einen Link „EN“ zu DeepL.</p>
  </div>`;
}

// ---------- my words ----------
function renderWords(filter) {
  view.className = '';
  filter = filter || 'alle';
  const all = Object.values(words);
  const now = Date.now();
  const due = w => !w.srs || w.srs.due <= now;
  const kind = w => { const p = (w.snap && w.snap.pos) || (w.g ? 'Substantiv' : ''); return /Substantiv/.test(p) ? 'nomen' : /Verb/.test(p) ? 'verben' : /Adjektiv/.test(p) ? 'adjektive' : 'andere'; };
  const groups = { alle: all, faellig: all.filter(due), nomen: all.filter(w => kind(w) === 'nomen'), verben: all.filter(w => kind(w) === 'verben'), adjektive: all.filter(w => kind(w) === 'adjektive'), andere: all.filter(w => kind(w) === 'andere') };
  const names = { alle: 'Alle', faellig: 'Fällig', nomen: 'Nomen', verben: 'Verben', adjektive: 'Adjektive', andere: 'Andere' };
  const list = (groups[filter] || all).slice().sort((a, b) => (a.display || a.title).localeCompare(b.display || b.title, 'de'));
  let lastL = '';
  const rows = [];
  let block = [];
  const flush = () => { if (block.length) rows.push(`<div class="index">${block.join('')}</div>`); block = []; };
  list.forEach(w => {
    const L = (w.display || w.title)[0].toUpperCase().replace(/[ÄÖÜ]/, c => ({ Ä: 'A', Ö: 'O', Ü: 'U' }[c]));
    if (L !== lastL) { flush(); rows.push(`<div class="letter">${esc(L)}</div>`); lastL = L; }
    const sub = w.hint || (simpleFor(w.title) ? simpleFor(w.title)[0][0] : w.snap ? splitLabel((w.snap.senses[0] || { text: '' }).text).text : 'wird geladen …');
    block.push(`<a class="row" href="#/suchen/${encodeURIComponent(w.title)}"><div class="main"><div class="w">${displayWord(w)}</div><div class="sub">${esc(sub)}</div></div>${lvlDots(level(w))}</a>`);
  });
  flush();
  view.innerHTML = `
    <div class="toolbar"><div><h1 class="page-title">Meine <em>Wörter</em></h1>${all.length ? `<p class="page-sub">${all.length} ${all.length === 1 ? 'Wort' : 'Wörter'} gesammelt</p>` : ''}</div>
      <button class="round" id="menu" aria-label="Kopie und Infos">${ICON.more}</button></div>
    ${all.length ? `<div class="seg" role="tablist">${Object.keys(names).filter(k => k === 'alle' || groups[k].length).map(k => `<button role="tab" aria-selected="${k === filter}" class="${k === filter ? 'on' : ''}" data-f="${k}">${names[k]}<span>${groups[k].length}</span></button>`).join('')}</div>` : ''}
    ${!all.length ? `<div class="empty"><h2>Noch leer</h2><p>Such ein Wort und tippe auf „Merken“. Oder speichere ein ganzes Thema.</p><a class="btn primary" href="#/themen">Themen ansehen</a></div>`
      : list.length ? rows.join('') : `<div class="empty"><p>In dieser Auswahl ist gerade nichts.</p></div>`}`;
  $$('.seg button').forEach(b => b.onclick = () => go('#/woerter/' + b.dataset.f));
  $('#menu').onclick = openMenu;
}

function openMenu() {
  const n = Object.keys(words).length;
  sheet(`<h2>Kopie speichern</h2>
    <p>Deine Wörter sind nur auf diesem iPhone. Speichere manchmal eine Kopie, zum Beispiel in der App „Dateien“.</p>
    <button class="btn primary wide" id="exp">Kopie speichern (${n} ${n === 1 ? 'Wort' : 'Wörter'})</button>
    <label class="btn wide">Kopie laden<input type="file" id="imp" accept="application/json,.json" hidden></label>
    <h2 style="margin-top:28px">Über Wort für Wort</h2>
    <p>Die Einträge kommen aus dem freien Wörterbuch Wiktionary (CC BY-SA 4.0), weitere Synonyme aus OpenThesaurus. Jeder Eintrag verlinkt zu Duden und DWDS. Englisch gibt es nur im Notfall: aus dem englischen Wiktionary, Sätze über DeepL.</p>`, (bg, close) => {
    $('#exp', bg).onclick = exportData;
    $('#imp', bg).onchange = ev => importData(ev.target.files[0], close);
  });
}

async function exportData() {
  const data = JSON.stringify({ app: 'wortschatz', v: 1, at: new Date().toISOString(), words, prefs, stats, sentences }, null, 1);
  const name = `wort-fuer-wort-${today()}.json`;
  const file = new File([data], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Wort für Wort Kopie' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function importData(file, close) {
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (d.app !== 'wortschatz' || !d.words) throw new Error('bad');
      let added = 0;
      Object.values(d.words).forEach(w => { if (!words[w.key]) { words[w.key] = w; added++; } else if ((w.srs?.reps || 0) > (words[w.key].srs?.reps || 0)) words[w.key] = w; });
      if (d.sentences) { sentences = { ...d.sentences, ...sentences }; store.set('sentences', sentences); }
      if (d.stats) stats = { ...d.stats, ...stats, days: { ...d.stats.days, ...stats.days }, gender: { ...d.stats.gender, ...stats.gender } };
      saveWords(); saveStats(); close(); toast(added + ' Wörter geladen'); route();
    } catch (e) { toast('Diese Datei passt nicht'); }
  };
  rd.readAsText(file);
}

// ---------- themes ----------
function renderThemes() {
  view.className = '';
  const savedTitles = new Set(Object.values(words).map(w => w.title));
  view.innerHTML = `<div class="head"><h1 class="page-title">Themen <em>für B2</em></h1><p class="page-sub">Wörter, die in B2-Kursen immer wieder vorkommen.</p></div>
    <div class="tiles">${THEMES.map((t, i) => {
      const s = t.items.filter(x => savedTitles.has(x.lemma)).length;
      const sample = t.items.slice(0, 3).map(x => x.bare).join(', ');
      return `<a class="tile" href="#/themen/${t.id}"><h2>${esc(t.name)}</h2><p class="sample">${esc(sample)} …</p>
        <div class="meta">${t.items.length} Wörter${s ? ` · <b>${s} gespeichert</b>` : ''}</div></a>`;
    }).join('')}</div>`;
}

function renderTheme(id) {
  view.className = '';
  const t = THEMES.find(x => x.id === id);
  if (!t) return go('#/themen');
  const savedTitles = new Set(Object.values(words).map(w => w.title));
  const left = t.items.filter(i => !savedTitles.has(i.lemma)).length;
  view.innerHTML = `<a class="back" href="#/themen">${ICON.back.replace('class="i"', 'class="i" style="width:20px;height:20px"')}Themen</a>
    <div class="head"><h1 class="page-title">${esc(t.name)}</h1><p class="page-sub">${t.items.length} Wörter${left < t.items.length ? ` · ${t.items.length - left} gespeichert` : ''}</p></div>
    <button class="btn ${left ? 'primary' : ''} wide" id="saveall" ${left ? '' : 'disabled'}>${left ? `Alle ${left} Wörter speichern` : 'Alle gespeichert'}</button>
    <div class="index" style="margin-top:16px">${t.items.map(i => `<a class="row" href="#/suchen/${encodeURIComponent(i.lemma)}">
      <div class="main"><div class="w">${i.g ? `<span class="art ${PLURAL_ONLY.has(i.raw) ? 'p' : i.g}">${ART[i.g]}</span>` : ''}${esc(i.bare)}</div>${i.hint ? `<div class="hint">${esc(i.hint)}</div>` : ''}</div>
      ${savedTitles.has(i.lemma) ? `<span class="tick" aria-label="gespeichert">${ICON.check}</span>` : `<span class="chev">${ICON.chev}</span>`}</a>`).join('')}</div>`;
  $('#saveall').onclick = () => {
    t.items.forEach(i => {
      if (savedTitles.has(i.lemma)) return;
      const key = 'stub|' + i.lemma;
      words[key] = { key, title: i.lemma, display: i.bare, g: i.g, hint: i.hint, snap: null, added: Date.now(), srs: null };
    });
    saveWords(); toast(left + ' Wörter gespeichert'); renderTheme(id); hydrate();
  };
}

// Theme words are saved as stubs and filled from Wiktionary in the background.
let hydrating = false;
async function hydrate() {
  if (hydrating || !navigator.onLine) return;
  hydrating = true;
  try {
    for (const w of Object.values(words).filter(w => !w.snap && !w.missing)) {
      try {
        const r = cacheGet(w.title) || await Wiki.lookup(w.title);
        if (!r) { w.missing = true; saveWords(); continue; }
        cachePut(w.title, r);
        let e = r.entries[0];
        if (w.g) e = r.entries.find(x => isNoun(x) && x.genus.includes(w.g)) || r.entries.find(isNoun) || e;
        const key = wordKey(r.title, e);
        delete words[w.key];
        if (!words[key]) words[key] = { ...w, key, title: r.title, snap: snapshot(r.title, e) };
        saveWords();
      } catch (err) { break; }
      await new Promise(res => setTimeout(res, 350));
    }
  } finally { hydrating = false; }
}

// ---------- practice ----------
const POSNAME = { n: 'Substantiv', v: 'Verb', a: 'Adjektiv', d: 'Adverb' };
function virtualWord(p) {
  const [w, art, pos] = p;
  const s = simpleFor(w);
  if (!s) return null;
  const g = { der: 'm', die: 'f', das: 'n' }[art];
  return { key: 'pool|' + w, title: w, virtual: true, g, snap: { title: w, pos: POSNAME[pos] || '', genus: g ? [g] : [],
    senses: s[0].map((m, i) => ({ n: String(i + 1), text: m })), examples: [], syn: [], ant: [], combos: [], idioms: [], en: [], notes: [] } };
}
function practiceWords() {
  const k = prefs.lvl || 2;
  if (!pwCache[k]) pwCache[k] = POOL.filter(p => p[3] === k && !/\s/.test(p[0])).map(virtualWord).filter(Boolean);
  const own = Object.values(words).filter(w => w.snap);
  const mine = new Set(own.map(w => w.title));
  return own.concat(pwCache[k].filter(v => !mine.has(v.title)));
}
// A round: up to a third from priority items (her saved words, her mistakes), the rest from the level's pool.
function pickMix(pool, n, pri = x => !x.virtual) {
  const a = shuffle(pool.filter(pri)), b = shuffle(pool.filter(x => !pri(x)));
  const k = Math.min(a.length, Math.ceil(n / 3));
  return shuffle(a.slice(0, k).concat(b.slice(0, n - k), a.slice(k)).slice(0, n));
}
function isSaved(title) { return Object.values(words).some(w => w.title === title); }
function keepBtn(title, g) {
  const on = isSaved(title);
  return `<button class="keep ${on ? 'on' : ''}" type="button" data-keep="${esc(title)}" data-g="${g || ''}">${ICON.heart}<span>${on ? 'Gemerkt' : 'Merken'}</span></button>`;
}
view.addEventListener('click', ev => {
  const b = ev.target.closest('[data-keep]');
  if (!b || b.classList.contains('on')) return;
  const title = b.dataset.keep;
  if (!isSaved(title)) {
    const key = 'stub|' + title;
    words[key] = { key, title, display: title, g: b.dataset.g || null, hint: HINTS[title] || '', snap: null, added: Date.now(), srs: null };
    saveWords(); hydrate();
  }
  b.classList.add('on'); b.querySelector('span').textContent = 'Gemerkt';
  toast('Gemerkt');
});
function practiceCounts() {
  const all = Object.values(words);
    const now = Date.now();
  return {
    total: all.length,
    due: all.filter(w => w.snap && (!w.srs || w.srs.due <= now)).length,
    nouns: genderPool().length,
    cloze: clozePool().length,
    forms: formsPool().length,
    meaning: meaningPool().length,
  };
}

function streak() {
  let n = 0; const d = new Date();
  if (!stats.days[today()]) d.setDate(d.getDate() - 1);
  while (stats.days[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

async function renderPractice() {
  view.className = '';
  await Promise.all([simpleReady, poolReady]);
  if (!location.hash.startsWith('#/ueben') || location.hash.split('/')[2]) return;
    const c = practiceCounts();
    const st = streak(), td = stats.days[today()] || 0;
  backTo = '#/ueben';
  const mixes = ['bedeutung', 'luecken', 'artikel', 'regeln-quiz', 'redewendungen-quiz'].filter(k => k !== 'artikel' || c.nouns).filter(k => /quiz/.test(k) || c.meaning);
  const mix = mixes[new Date().getDate() % mixes.length] || 'regeln-quiz';
  const daily = c.due ? 'karten' : mix;
  view.innerHTML = `<div class="head"><h1 class="page-title">Üben, <em>jeden Tag ein bisschen.</em></h1>
    <p class="page-sub">${td ? `Heute ${td} ${td === 1 ? 'Aufgabe' : 'Aufgaben'} geübt` : 'Heute noch nicht geübt'}${st > 1 ? ` · ${st} Tage in Folge` : ''}</p></div>
    <button class="card today" data-go="${daily}"><div><h2>Heute üben</h2><p>${c.due ? 'Deine Karteikarten sind dran' : 'Eine gemischte Runde'}</p></div><span class="go-pill">Los</span></button>
    <div class="lbl" style="margin-top:22px">Oder selbst wählen</div>
    <button class="card mode" data-go="woerter"><span class="ico cards">${ICON.cards}</span><div><h2>Wörter</h2><p>Karteikarten, Bedeutung, Lückentext, eigener Satz</p></div><span class="chev">${ICON.chev}</span></button>
    <button class="card mode" data-go="grammatik"><span class="ico tricks">der</span><div><h2>Grammatik</h2><p>Artikel, Formen, Satzbau wie USADO und je … desto</p></div><span class="chev">${ICON.chev}</span></button>
    <button class="card mode" data-go="redewendungen"><span class="ico tricks idi">„“</span><div><h2>Redewendungen</h2><p>Da haben wir den Salat! Bedeutung, Englisch, üben</p></div><span class="chev">${ICON.chev}</span></button>`;
  $$('[data-go]').forEach(b => b.onclick = () => go('#/ueben/' + b.dataset.go));
  hydrate();
}

function wordsPage() {
  backTo = '#/ueben/woerter';
  const c = practiceCounts();
  view.innerHTML = `<div class="session-top"><button class="round" id="quit" aria-label="Zurück">${ICON.x}</button><div class="progress" style="visibility:hidden"></div></div>
    <div class="head"><h1 class="page-title">Wörter</h1><p class="page-sub">Welche Wörter? Wähl die Stufe.</p></div>
    <div class="seg level" role="group" aria-label="Stufe">${[[1, 'Leicht'], [2, 'Mittel'], [3, 'Schwer']].map(([k, n]) => `<button class="${(prefs.lvl || 2) === k ? 'on' : ''}" data-lvl="${k}" aria-pressed="${(prefs.lvl || 2) === k}">${n}</button>`).join('')}</div>
    <button class="card mode" data-go="karten" ${c.total ? '' : 'disabled'}>
      <span class="ico cards">${ICON.cards}</span><div><h2>Karteikarten</h2><p>${c.total ? `${c.due ? `Heute ${c.due} fällig` : 'Heute nichts fällig'}` : 'Erst Wörter merken'}</p></div><span class="chev">${ICON.chev}</span></button>
    ${c.total ? `<div class="dir">Zuerst zeigen:<div class="seg">${[['mix', 'Gemischt'], ['wb', 'Wort'], ['bw', 'Bedeutung']].map(([k, n]) => `<button class="${prefs.dir === k ? 'on' : ''}" data-dir="${k}">${n}</button>`).join('')}</div></div>` : ''}
    <button class="card mode" data-go="bedeutung" style="margin-top:14px" ${c.meaning ? '' : 'disabled'}>
      <span class="ico opts"><i></i><i></i><i class="on"></i><i></i></span><div><h2>Bedeutung wählen</h2><p>${c.meaning ? 'Was passt? Wähl ein Wort.' : 'Erst Wörter merken'}</p></div><span class="chev">${ICON.chev}</span></button>
    <button class="card mode" data-go="luecken" ${c.cloze ? '' : 'disabled'}>
      <span class="ico gap">a_c</span><div><h2>Lückentext</h2><p>${c.cloze ? 'Das passende Wort im Satz ergänzen' : 'Erst Wörter merken'}</p></div><span class="chev">${ICON.chev}</span></button>
    <button class="card mode" data-go="satz" ${c.meaning ? '' : 'disabled'}>
      <span class="ico pen">${ICON.pen}</span><div><h2>Eigener Satz</h2><p>${c.meaning ? 'Selbst schreiben und prüfen' : 'Erst Wörter merken'}</p></div><span class="chev">${ICON.chev}</span></button>`;
  $('#quit').onclick = () => go('#/ueben');
  $$('[data-go]').forEach(b => b.onclick = () => go('#/ueben/' + b.dataset.go));
  $$('[data-dir]').forEach(b => b.onclick = () => { prefs.dir = b.dataset.dir; store.set('prefs', prefs); wordsPage(); });
  $$('[data-lvl]').forEach(b => b.onclick = () => { prefs.lvl = +b.dataset.lvl; store.set('prefs', prefs); wordsPage(); });
}
let backTo = '#/ueben';
function countPractice() { stats.days[today()] = (stats.days[today()] || 0) + 1; saveStats(); }

function sessionTop(i, n) {
  return `<div class="session-top"><button class="round" id="quit" aria-label="Üben beenden">${ICON.x}</button><div class="progress" role="progressbar" aria-valuenow="${i}" aria-valuemax="${n}"><i style="width:${Math.round(i / n * 100)}%"></i></div><span class="num">${Math.min(i + 1, n)} / ${n}</span>${sndBtn()}</div>`;
}
const sndBtn = () => `<button class="round snd${prefs.sound ? ' on' : ''}" id="snd" aria-pressed="${!!prefs.sound}" aria-label="Antworten vorlesen">${prefs.sound ? ICON.speak : ICON.mute}</button>`;
const autoSay = t => { if (prefs.sound) speak(t); };
function bindQuit() {
  $('#quit').onclick = () => go(backTo);
  const b = $('#snd');
  if (b) b.onclick = () => {
    prefs.sound = !prefs.sound; store.set('prefs', prefs);
    b.outerHTML = sndBtn(); bindQuit();
    toast(prefs.sound ? 'Antworten werden vorgelesen' : 'Ton aus');
    if (prefs.sound) speak('Ton an');
  };
}

function doneScreen(title, statsHTML, again) {
  view.innerHTML = `<div class="done"><div class="glyph">${ICON.check.replace('class="i"', 'class="i" style="width:56px;height:56px;stroke-width:1.6"')}</div><div class="big">${title}</div>${statsHTML}
    <div class="btn-row"><a class="btn" href="${backTo}">Fertig</a><button class="btn primary" id="again">Noch eine Runde</button></div></div>`;
  $('#again').onclick = again;
}

async function startSession(kind) {
  view.className = '';
  await Promise.all([simpleReady, poolReady]);
  if (kind === 'karten') return flashSession();
  if (kind === 'artikel') return genderSession();
  if (kind === 'luecken') return clozeSession();
  if (kind === 'formen') return formsSession();
  if (kind === 'bedeutung') return meaningSession();
  if (kind === 'satz') return sentenceSession();
  if (kind === 'woerter') return wordsPage();
  if (kind === 'regeln' || kind === 'grammatik') return rulesPage();
  if (kind === 'regeln-quiz') return rulesQuiz();
  if (kind === 'redewendungen') return idiomsPage();
  if (kind === 'redewendungen-quiz') return idiomQuiz();
  if (kind.startsWith('regeln-')) return rulesQuiz(kind.slice(7));
  go('#/ueben');
}

// --- flashcards (spaced repetition) ---
function schedule(w, grade) {
  const s = w.srs || { ivl: 0, ease: 2.5, reps: 0, lapses: 0, due: 0 };
  const now = Date.now();
  if (grade === 0) { s.ivl = 0; s.ease = Math.max(1.3, s.ease - 0.2); s.lapses++; s.due = now + 60000; }
  else {
    if (grade === 1) { s.ivl = Math.max(1, (s.ivl || 1) * 1.2); s.ease = Math.max(1.3, s.ease - 0.15); }
    if (grade === 2) { s.ivl = s.reps === 0 || s.ivl < 1 ? 1 : s.ivl < 3 ? 3 : s.ivl * s.ease; }
    if (grade === 3) { s.ivl = Math.max(4, (s.ivl || 1) * s.ease * 1.3); s.ease += 0.15; }
    s.due = now + s.ivl * DAY;
  }
  s.reps++;
  w.srs = s;
}
function nextLabel(w, grade) {
  const c = JSON.parse(JSON.stringify(w)); schedule(c, grade);
  const d = c.srs.ivl;
  if (grade === 0) return 'gleich';
  if (d < 1.5) return 'morgen';
  if (d < 30) return Math.round(d) + ' Tage';
  return Math.round(d / 30) + ' Mon.';
}

function flashSession(extra) {
  const now = Date.now();
  const pool = Object.values(words).filter(w => w.snap);
  let queue = pool.filter(w => !w.srs || w.srs.due <= now).sort((a, b) => (a.srs ? a.srs.due : 0) - (b.srs ? b.srs.due : 0)).slice(0, 20);
  if (!queue.length && extra) queue = shuffle(pool.slice()).slice(0, 10);
  if (!queue.length) {
    const next = pool.filter(w => w.srs).sort((a, b) => a.srs.due - b.srs.due)[0];
    const when = next ? Math.ceil((next.srs.due - now) / DAY) : 0;
    view.innerHTML = `<div class="done"><div class="glyph">${ICON.check.replace('class="i"', 'class="i" style="width:56px;height:56px;stroke-width:1.6"')}</div><div class="big">Alles wiederholt</div><p>Für heute ist nichts mehr fällig.${next ? ` Die nächste Karte kommt ${when <= 1 ? 'morgen' : `in ${when} Tagen`}.` : ''}</p>
      <div class="btn-row" style="margin-top:26px"><a class="btn" href="#/ueben">Zurück</a><button class="btn primary" id="extra">Trotzdem üben</button></div></div>`;
    $('#extra').onclick = () => flashSession(true);
    return;
  }
  let done = 0, right = 0;
  const show = () => {
    const w = queue[0];
    if (!w) return doneScreen('Geschafft', `<div class="stat-row"><div><b>${done}</b><span>Karten</span></div><div><b>${right}</b><span>gewusst</span></div></div>`, () => flashSession(true));
    const e = w.snap;
    const dir = prefs.dir === 'mix' ? (Math.random() < 0.5 ? 'wb' : 'bw') : prefs.dir;
    const s0 = e.senses[0] || { text: '', n: '1' };
    const sim = simpleFor(e.title);
    const def0 = sim ? sim[0][0] : splitLabel(s0.text).text;
    const ex = (sim && sim[1] ? { text: sim[1] } : null) || e.examples.find(x => x.n === s0.n && !x.quote) || e.examples.find(x => !x.quote) || e.examples[0];
    const noun = isNoun(e);
    const front = dir === 'wb'
      ? `<div class="prompt">${noun ? 'Welcher Artikel? Was bedeutet es?' : 'Was bedeutet das?'}</div><div class="big">${esc(e.title)}</div>`
      : `<div class="prompt">Welches Wort ist gemeint? ${esc(e.pos)}, mit „${esc(e.title[0])}“</div><div class="defq">${esc(def0)}</div>${ex ? `<p class="ex" style="text-align:left;margin-top:16px">${esc(ex.text).replace(/⟦(.*?)⟧/g, '<span style="letter-spacing:1px;font-style:normal">______</span>')}</p>` : ''}`;
    view.innerHTML = sessionTop(done, done + queue.length) + `
      <div class="indexcard"><div class="face">${front}</div><div class="answer" hidden>
        <div class="big">${artSpan(e)}<span>${esc(e.title)}</span><button class="say-btn" data-speak="${esc((noun ? artOf(e).split('/')[0] + ' ' : '') + e.title)}" aria-label="Vorlesen">${ICON.speak}</button></div>
        <p class="gram">${gramHTML(e, true)}</p>
        ${sim ? `<ol class="senses">${sim[0].map((m, j) => `<li class="sense"><span class="num">${sim[0].length > 1 ? 'Bedeutung ' + (j + 1) : 'Einfach erklärt'}</span><div class="def">${esc(m)}</div></li>`).join('')}</ol>`
          : `<ol class="senses">${e.senses.slice(0, 2).map((s, j, a) => `<li class="sense"><span class="num">Bedeutung ${esc(s.n)}</span><div class="def">${esc(splitLabel(s.text).text)}</div></li>`).join('')}</ol>`}
        ${ex ? `<p class="ex" style="margin-top:12px">${markEx(ex.text)}</p>` : ''}
      </div></div>
      <div class="dock"><button class="btn primary wide" id="flip">Antwort zeigen</button>
      <div class="rate" hidden>
        <button class="again" data-g="0">Nochmal<small>${nextLabel(w, 0)}</small></button>
        <button data-g="1">Schwer<small>${nextLabel(w, 1)}</small></button>
        <button class="good" data-g="2">Gut<small>${nextLabel(w, 2)}</small></button>
        <button data-g="3">Leicht<small>${nextLabel(w, 3)}</small></button>
      </div></div>`;
    bindQuit();
    $('#flip').onclick = () => { $('.answer').hidden = false; $('#flip').hidden = true; $('.rate').hidden = false; };
    $('[data-speak]').onclick = ev => speak(ev.currentTarget.dataset.speak, ev.currentTarget);
    $$('.rate button').forEach(b => b.onclick = () => {
      const g = +b.dataset.g;
      schedule(w, g); saveWords(); countPractice();
      queue.shift(); done++;
      if (g === 0) queue.push(w); else right++;
      show();
    });
  };
  show();
}

// --- der / die / das ---
const RULES = [
  [/ung$/, 'Wörter auf <b>-ung</b> sind immer feminin: <b>die</b>.'],
  [/(heit|keit)$/, 'Wörter auf <b>-heit</b> und <b>-keit</b> sind immer feminin: <b>die</b>.'],
  [/schaft$/, 'Wörter auf <b>-schaft</b> sind immer feminin: <b>die</b>.'],
  [/(tion|sion)$/, 'Wörter auf <b>-tion</b> und <b>-sion</b> sind feminin: <b>die</b>.'],
  [/tät$/, 'Wörter auf <b>-tät</b> sind feminin: <b>die</b>.'],
  [/(enz|anz)$/, 'Wörter auf <b>-enz</b> und <b>-anz</b> sind feminin: <b>die</b>.'],
  [/ie$/, 'Wörter auf <b>-ie</b> sind meist feminin: <b>die</b>.'],
  [/ik$/, 'Wörter auf <b>-ik</b> sind meist feminin: <b>die</b>.'],
  [/(chen|lein)$/, 'Verkleinerungen auf <b>-chen</b> und <b>-lein</b> sind immer neutral: <b>das</b>.'],
  [/ment$/, 'Wörter auf <b>-ment</b> sind meist neutral: <b>das</b>.'],
  [/um$/, 'Wörter auf <b>-um</b> (aus dem Lateinischen) sind meist neutral: <b>das</b>.'],
  [/nis$/, 'Wörter auf <b>-nis</b> sind meist neutral (<b>das</b>), manche feminin (<b>die</b> Kenntnis).'],
  [/ling$/, 'Wörter auf <b>-ling</b> sind maskulin: <b>der</b>.'],
  [/ismus$/, 'Wörter auf <b>-ismus</b> sind maskulin: <b>der</b>.'],
  [/(or|ist)$/, 'Wörter auf <b>-or</b> und <b>-ist</b> sind meist maskulin: <b>der</b>.'],
  [/e$/, 'Viele Wörter auf <b>-e</b> sind feminin (<b>die</b>), aber nicht alle.'],
];
function ruleFor(word) {
  const w = word.toLowerCase().split(/[\s-]/).pop();
  const r = RULES.find(([re]) => re.test(w));
  return r ? r[1] : '';
}

function genderPool() {
  const k = prefs.lvl || 2;
  const map = new Map();
  POOL.forEach(p => { if (p[3] === k && p[2] === 'n' && p[1] && !/\s/.test(p[0])) map.set(p[0], { word: p[0], g: { der: 'm', die: 'f', das: 'n' }[p[1]], plural: '', virtual: true }); });
  Object.values(words).forEach(w => {
    const e = w.snap;
    if (e && isNoun(e) && e.genus.length === 1 && !e.pluralOnly && !/\s/.test(e.title)) map.set(e.title, { word: e.title, g: e.genus[0], plural: e.plural || '', saved: true });
  });
  return [...map.values()];
}

function genderSession() {
  const pool = genderPool();
  const picked = pickMix(pool, 20, x => x.saved || stats.gender[x.word] > 0);
  let idx = 0, right = 0;
  const wrong = [];
  const show = () => {
    if (location.hash !== '#/ueben/artikel') return;
    const x = picked[idx];
    if (!x) return doneScreen(right === picked.length ? 'Alles richtig' : 'Runde geschafft',
      `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>
       ${wrong.length ? `<p style="margin-bottom:24px">Noch einmal ansehen: ${wrong.map(w => `<span class="art ${w.g}">${ART[w.g]}</span> ${esc(w.word)}`).join(', ')}</p>` : ''}`, genderSession);
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="gender-word"><div class="big">${esc(x.word)}</div><div class="res" aria-live="polite"></div></div>
      <div class="gender-btns">${['m', 'f', 'n'].map(g => `<button class="${g}" data-g="${g}">${ART[g]}</button>`).join('')}</div>
      <div id="after"></div>`;
    bindQuit();
    let answered = false;
    $$('.gender-btns button').forEach(b => b.onclick = () => {
      if (answered) return; answered = true;
      const ok = b.dataset.g === x.g;
      countPractice();
      $$('.gender-btns button').forEach(o => o.classList.add(o.dataset.g === x.g ? 'right' : 'wrong'));
      const rule = ruleFor(x.word);
      $('.res').innerHTML = `<span class="${ok ? 'ok' : 'bad'}">${ok ? 'Richtig' : 'Leider nicht'}:</span> <span class="art ${x.g}">${ART[x.g]}</span> ${esc(x.word)}${x.plural ? `<br><span class="pl">Plural: die ${esc(x.plural)}</span>` : ''}${x.virtual && simpleFor(x.word) ? `<br><span class="pl">${esc(simpleFor(x.word)[0][0])}</span>` : ''}`;
      autoSay(ART[x.g] + ' ' + x.word);
      if (ok && !x.virtual) { right++; stats.gender[x.word] = Math.max(0, (stats.gender[x.word] || 0) - 1); saveStats(); setTimeout(() => { idx++; show(); }, 900); }
      else if (ok) { right++; $('#after').innerHTML = `<div class="btn-row">${keepBtn(x.word, x.g)}<button class="btn primary" id="next">Weiter</button></div>`; $('#next').onclick = () => { idx++; show(); }; }
      else {
        wrong.push(x); stats.gender[x.word] = (stats.gender[x.word] || 0) + 1; saveStats();
        $('#after').innerHTML = `${rule ? `<div class="rule">Tipp: ${rule}</div>` : ''}<div class="btn-row">${x.virtual ? keepBtn(x.word, x.g) : ''}<button class="btn primary${x.virtual ? '' : ' wide'}" id="next">Weiter</button></div>`;
        $('#next').onclick = () => { idx++; show(); };
      }
    });
  };
  show();
}

// --- cloze ---
function clozePool() {
  const out = [];
  practiceWords().forEach(w => {
    const e = w.snap; if (!e) return;
    const sim = simpleFor(e.title);
    const exs = sim && sim[1] ? [{ text: sim[1], n: (e.senses[0] || {}).n, quote: false, simple: true }, ...e.examples] : e.examples;
    exs.forEach(x => {
      if (!/⟦/.test(x.text) || x.text.length > 170) return;
      const marks = [...x.text.matchAll(/⟦(.*?)⟧/g)].map(m => m[1]);
      if (marks.length > 1) return;   // split verbs ("legt ... ein") make a poor gap
      const stem = e.title.toLowerCase().slice(0, 3);
      const target = marks.find(m => m.toLowerCase().includes(stem)) || marks.sort((a, b) => b.length - a.length)[0];
      if (!target || target.split(' ').length > 2 || /…/.test(target)) return;
      out.push({ w, e, x, target, quote: x.quote || x.old });
    });
  });
  return out;
}

function clozeSession() {
  const pool = clozePool();
  const byWord = new Map();
  shuffle(pool.slice()).sort((a, b) => (b.x.simple ? 1 : 0) - (a.x.simple ? 1 : 0) || a.quote - b.quote).forEach(c => { if (!byWord.has(c.e.title)) byWord.set(c.e.title, c); });
  const picked = pickMix([...byWord.values()], 10, c => !c.w.virtual);
  let idx = 0, right = 0;
  const norm = s => s.toLowerCase().replace(/[.,;:!?„“"']/g, '').replace(/\s+/g, ' ').trim();
  const show = () => {
    if (location.hash !== '#/ueben/luecken') return;
    const c = picked[idx];
    if (!c) return doneScreen('Runde geschafft', `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>`, clozeSession);
    const sense = c.e.senses.find(s => s.n === c.x.n) || c.e.senses[0] || { text: '' };
    let used = false;
    const sentence = esc(c.x.text).replace(/⟦(.*?)⟧/g, (m, inner) => {
      if (!used && inner === esc(c.target)) { used = true; return `<span class="gap">${inner}</span>`; }
      return inner;
    });
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="cloze card">
        <div class="clue">Gesucht: <b>${esc(c.x.simple ? plainMeaning(c.e) : splitLabel(sense.text).text)}</b><span class="hintline">${esc(c.e.pos)} · ${c.target.length} Buchstaben · beginnt mit „${esc(c.target[0])}“</span></div>
        <p class="sentence">${sentence}</p>
        <form id="cf"><input id="ans" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Wort eintippen" aria-label="Antwort"></form>
        <div class="verdict" aria-live="polite"></div>
        <div class="btn-row"><button class="btn" id="reveal" type="button">Lösung</button><button class="btn primary" id="check" type="button">Prüfen</button></div>
      </div>`;
    bindQuit();
    const input = $('#ans');
    setTimeout(() => input.focus(), 50);
    let finished = false;
    const finish = (ok, msg) => {
      finished = true; countPractice();
      const gap = $('.gap'); gap.classList.add('shown'); if (!ok) gap.classList.add('bad');
      $('.verdict').innerHTML = msg;
      if (ok) right++;
      $('.btn-row').innerHTML = `${c.w.virtual ? keepBtn(c.e.title, c.w.g) : ''}<button class="btn primary${c.w.virtual ? '' : ' wide'}" id="next" type="button">Weiter</button>`;
      $('#next').onclick = () => { idx++; show(); };
      $('#next').focus();
    };
    const check = () => {
      if (finished) return;
      const a = norm(input.value);
      if (!a) return input.focus();
      if (a === norm(c.target)) finish(true, `<span class="ok">Richtig!</span>`);
      else if (a === norm(c.e.title)) finish(false, `<span class="bad">Fast.</span> Das Wort stimmt, aber im Satz heißt es <b>${esc(c.target)}</b>.`);
      else finish(false, `<span class="bad">Richtig wäre:</span> <b>${esc(c.target)}</b>`);
      autoSay(plainEx(c.x.text));
    };
    $('#cf').onsubmit = ev => { ev.preventDefault(); finished ? (idx++, show()) : check(); };
    $('#check').onclick = check;
    $('#reveal').onclick = () => { if (!finished) finish(false, `Lösung: <b>${esc(c.target)}</b>`); };
  };
  show();
}

// --- forms: plural, past tense, perfect, comparative ---
function formsPool() {
  const out = [];
  Object.values(words).forEach(w => {
    const e = w.snap; if (!e) return;
    if (isNoun(e) && e.plural && !e.pluralOnly && e.genus.length === 1)
      out.push({ e, q: `Plural von <span class="art ${e.genus[0]}">${ART[e.genus[0]]}</span> ${esc(e.title)}`, pre: 'die', answer: e.plural, label: 'Plural' });
    if (e.verb && e.verb.praet)
      out.push({ e, q: `Präteritum von <b>${esc(e.title)}</b>`, pre: 'er/sie', answer: e.verb.praet, label: 'Präteritum' });
    if (e.verb && e.verb.part && e.verb.aux)
      out.push({ e, q: `Perfekt von <b>${esc(e.title)}</b>`, pre: 'er/sie', answer: verbAux(e.verb.aux, e.verb.part), part: e.verb.part, aux: e.verb.aux, label: 'Perfekt' });
    if (e.adj && e.adj.komp && e.adj.komp !== '—')
      out.push({ e, q: `Komparativ von <b>${esc(e.title)}</b>`, pre: '', answer: e.adj.komp, label: 'Komparativ' });
  });
  return out;
}

function formsSession() {
  const picked = shuffle(formsPool()).slice(0, 12);
  let idx = 0, right = 0;
  const norm = s => s.toLowerCase().replace(/[.,;:!?]/g, '').replace(/\s+/g, ' ').trim();
  const show = () => {
    if (location.hash !== '#/ueben/formen') return;
    const c = picked[idx];
    if (!c) return doneScreen('Runde geschafft', `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>`, formsSession);
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="card ex-card">
        <div class="eyebrow">${esc(c.label)}</div>
        <h2 class="ex-q">${c.q}?</h2>
        <form id="ff" class="form-line">${c.pre ? `<span class="pre">${esc(c.pre)}</span>` : ''}<input id="ans" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Form eintippen" aria-label="Antwort"></form>
        <div class="verdict" aria-live="polite"></div>
        <div class="btn-row"><button class="btn" id="reveal" type="button">Lösung</button><button class="btn primary" id="check" type="button">Prüfen</button></div>
      </div>`;
    bindQuit();
    const input = $('#ans');
    setTimeout(() => input.focus(), 50);
    let finished = false;
    const finish = (ok, msg) => {
      finished = true; countPractice();
      if (ok) right++;
      $('.verdict').innerHTML = msg;
      $('.btn-row').innerHTML = `<button class="btn primary wide" id="next" type="button">Weiter</button>`;
      $('#next').onclick = () => { idx++; show(); };
      $('#next').focus();
      autoSay((c.pre && c.pre !== 'er/sie' ? c.pre + ' ' : c.pre === 'er/sie' ? 'er ' : '') + c.answer);
    };
    const check = () => {
      if (finished) return;
      let a = norm(input.value);
      if (!a) return input.focus();
      if (c.pre === 'die') a = a.replace(/^die /, '');
      if (c.pre === 'er/sie') a = a.replace(/^(er|sie|es|er\/sie) /, '');
      const sol = `<b>${esc((c.pre ? c.pre + ' ' : '') + c.answer)}</b>`;
      if (a === norm(c.answer)) return finish(true, `<span class="ok">Richtig!</span> ${sol}`);
      if (c.part && a === norm(c.part)) return finish(false, `<span class="bad">Fast.</span> Das Partizip stimmt, aber das Hilfsverb fehlt: ${sol}`);
      if (c.part && a.endsWith(norm(c.part))) return finish(false, `<span class="bad">Fast.</span> Das Partizip stimmt, das Hilfsverb ist <b>${c.aux === 'sein' ? 'sein' : 'haben'}</b>: ${sol}`);
      finish(false, `<span class="bad">Richtig wäre:</span> ${sol}`);
    };
    $('#ff').onsubmit = ev => { ev.preventDefault(); finished ? (idx++, show()) : check(); };
    $('#check').onclick = check;
    $('#reveal').onclick = () => { if (!finished) finish(false, `Lösung: <b>${esc((c.pre ? c.pre + ' ' : '') + c.answer)}</b>`); };
  };
  show();
}

// --- meaning: one definition, four words ---
function meaningPool() { return practiceWords().filter(w => w.snap && w.snap.senses.length); }

function meaningSession() {
  const pool = meaningPool();
  const picked = pickMix(pool, 10);
  let idx = 0, right = 0;
  const label = e => (isNoun(e) && e.genus.length ? `<span class="art ${gclass(e)}">${esc(artOf(e))}</span> ` : '') + esc(e.title);
  const show = () => {
    if (location.hash !== '#/ueben/bedeutung') return;
    const w = picked[idx];
    if (!w) return doneScreen(right === picked.length ? 'Alles richtig' : 'Runde geschafft', `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>`, meaningSession);
    const e = w.snap;
    const sense = e.senses[0];
    // wrong answers: other saved words first (same word class if possible), then theme words
    const others = shuffle(pool.filter(x => x !== w && x.snap.title !== e.title)).sort((a, b) => (b.snap.pos === e.pos) - (a.snap.pos === e.pos));
    const opts = others.slice(0, 3).map(x => ({ html: label(x.snap), ok: false }));
    const themeFill = shuffle(ALL_THEME.filter(t => t.lemma !== e.title && !others.some(o => o.snap.title === t.lemma)));
    while (opts.length < 3 && themeFill.length) {
      const t = themeFill.shift();
      opts.push({ html: (t.g ? `<span class="art ${PLURAL_ONLY.has(t.raw) ? 'p' : t.g}">${ART[t.g]}</span> ` : '') + esc(t.bare), ok: false });
    }
    opts.push({ html: label(e), ok: true });
    shuffle(opts);
    const simQ = simpleFor(e.title);
    const ex = simQ && simQ[1] ? { text: simQ[1] } : examplesFor(e, sense.n).find(x => !x.quote);
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="card ex-card">
        <div class="eyebrow">Welches Wort passt?</div>
        <p class="ex-def">${esc(plainMeaning(e))}</p>
        <div class="options">${opts.map((o, i) => `<button class="option" data-i="${i}">${o.html}</button>`).join('')}</div>
        <div id="after" aria-live="polite"></div>
      </div>`;
    bindQuit();
    let answered = false;
    $$('.option').forEach(b => b.onclick = () => {
      if (answered) return; answered = true;
      const ok = opts[+b.dataset.i].ok;
      countPractice();
      $$('.option').forEach(o => { o.disabled = true; if (opts[+o.dataset.i].ok) o.classList.add('right'); });
      if (!ok) b.classList.add('wrong'); else right++;
      autoSay((isNoun(e) && e.genus.length ? artOf(e).split('/')[0] + ' ' : '') + e.title);
      $('#after').innerHTML = `${ex ? `<p class="ex">${markEx(ex.text)}</p>` : ''}<div class="btn-row">${w.virtual ? keepBtn(e.title, w.g) : ''}<button class="btn primary${w.virtual ? '' : ' wide'}" id="next">Weiter</button></div>`;
      $('#next').onclick = () => { idx++; show(); };
    });
  };
  show();
}

// --- Eselsbrücken: grammar memory tricks (rules.js) ---
const RD = () => window.RULES_DAF || [];
const VP = () => window.VERB_PREP || [];
const CASE = { A: 'Akkusativ', D: 'Dativ' };
const VERB_RULE = { id: 'verben', name: 'Verben mit Präposition' };
function verbItems() {
  return VP().flatMap(([v, pr, c, sent, wrong]) => [
    { r: VERB_RULE, q: sent, opts: [pr, ...wrong], why: `${v} ${pr} + ${CASE[c]}` },
    { r: VERB_RULE, q: `${v} ${pr} + ___`, opts: [CASE[c], CASE[c === 'A' ? 'D' : 'A']], why: `${v} ${pr} + ${CASE[c]}`, kind: 'case' },
  ]);
}
const RULE_GROUPS = [
  ['Satzbau', ['usado', 'nebensatz', 'tekamolo', 'nicht', 'paare', 'vergleich', 'umzu', 'passiv']],
  ['Präpositionen und Fälle', ['verben', 'dogfu', 'dativ', 'wechsel', 'genitiv']],
  ['Verben', ['vorsilben', 'perfekt']],
];
function rulesPage() {
  backTo = '#/ueben/grammatik';
  const c = practiceCounts();
  const card = (id, name, sub, body) => `<details class="card rcard" id="r-${id}"><summary><span><b>${esc(name)}</b><small>${esc(sub)}</small></span>${ICON.chev}</summary>${body}<button class="link-btn" data-one="${id}">Nur das üben</button></details>`;
  const html = {};
  html.verben = card('verben', 'Verben mit Präposition', 'warten auf, träumen von …',
    ['A', 'D'].map(cs => `<div class="vp-head">+ ${CASE[cs]}</div><ul class="vp">${VP().filter(x => x[2] === cs).map(([v, pr]) => `<li>${esc(v)} <b>${esc(pr)}</b></li>`).join('')}</ul>`).join('') +
    `<p class="rule-tip">${esc(window.VERB_PREP_TIP || '')}</p>`);
  RD().forEach(r => { html[r.id] = card(r.id, r.name, r.words.join(', '), `<p class="rule-text">${esc(r.rule)}</p><p class="ex">${markEx(r.ex)}</p><p class="rule-tip">${esc(r.tip)}</p>`); });
  view.innerHTML = `<div class="session-top"><button class="round" id="quit" aria-label="Zurück">${ICON.x}</button><div class="progress" style="visibility:hidden"></div></div>
    <div class="head"><h1 class="page-title">Grammatik</h1><p class="page-sub">Tipp auf eine Regel, dann „Nur das üben“.</p></div>
    <button class="btn primary wide" id="all">Alles gemischt üben</button>
    <div class="lbl" style="margin-top:22px">Artikel und Formen</div>
    <button class="card mode" data-go="artikel" ${c.nouns ? '' : 'disabled'}>
      <span class="ico art3"><i style="background:var(--der)"></i><i style="background:var(--die)"></i><i style="background:var(--das)"></i></span>
      <div><h2>der, die oder das?</h2><p>${c.nouns ? 'Den Artikel finden, mit Tipps' : 'Erst Nomen merken'}</p></div><span class="chev">${ICON.chev}</span></button>
    <button class="card mode" data-go="formen" ${c.forms ? '' : 'disabled'}>
      <span class="ico gap">Pl.</span><div><h2>Formen üben</h2><p>${c.forms ? 'Plural, Vergangenheit, Komparativ' : 'Erst Wörter merken'}</p></div><span class="chev">${ICON.chev}</span></button>
    ${html.endungen || ''}
    ${RULE_GROUPS.map(([name, ids]) => `<div class="lbl" style="margin-top:22px">${name}</div>${ids.map(id => html[id] || '').join('')}`).join('')}`;
  $('#quit').onclick = () => go('#/ueben');
  $('#all').onclick = () => go('#/ueben/regeln-quiz');
  $$('[data-go]').forEach(b => b.onclick = () => go('#/ueben/' + b.dataset.go));
  $$('[data-one]').forEach(b => b.onclick = () => go('#/ueben/regeln-' + b.dataset.one));
}
function rulesQuiz(only) {
  const rules = only ? RD().filter(r => r.id === only) : RD();
  if (!rules.length && only !== 'verben') return go('#/ueben/regeln');
  const hash = location.hash;
  const vItems = verbItems();
  // one round of verbs: 7 "which preposition?" and 3 "which case?"
  const items = only === 'verben' ? shuffle(vItems.filter(x => !x.kind)).slice(0, 7).concat(shuffle(vItems.filter(x => x.kind)).slice(0, 3))
    : rules.flatMap(r => r.quiz.map(([q, opts]) => ({ r, q, opts }))).concat(only ? [] : shuffle(vItems.filter(x => !x.kind)).slice(0, 8));
  // "which rule?" questions from the word lists (all rules only)
  const groups = RD().filter(r => r.group !== false);
  const which = only ? [] : groups.flatMap(r => r.words.map(w => ({ r, q: `Zu welcher Regel gehört „${w}“?`, opts: [r.name, ...shuffle(groups.filter(g => g !== r)).slice(0, 2).map(g => g.name)] })));
  const n = only ? Math.min(10, items.length) : 10;
  const picked = shuffle(shuffle(items).slice(0, only ? n : 7).concat(shuffle(which).slice(0, only ? 0 : 3)));
  let idx = 0, right = 0;
  const again = () => rulesQuiz(only);
  const show = () => {
    if (location.hash !== hash) return;
    const it = picked[idx];
    if (!it) return doneScreen(right === picked.length ? 'Alles richtig' : 'Runde geschafft', `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>`, again);
    const opts = shuffle(it.opts.map((t, i) => ({ t, ok: i === 0 })));
    const q = esc(it.q).replace('___', '<span class="gap-line">___</span>');
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="card ex-card">
        <div class="eyebrow">${esc(only ? it.r.name : 'Grammatik')}</div>
        <p class="ex-def">${q}</p>
        <div class="options">${opts.map((o, i) => `<button class="option" data-i="${i}">${esc(o.t)}</button>`).join('')}</div>
        <div id="after" aria-live="polite"></div>
      </div>`;
    bindQuit();
    let answered = false;
    $$('.option').forEach(b => b.onclick = () => {
      if (answered) return; answered = true;
      const ok = opts[+b.dataset.i].ok;
      countPractice();
      $$('.option').forEach(o => { o.disabled = true; if (opts[+o.dataset.i].ok) o.classList.add('right'); });
      if (!ok) b.classList.add('wrong'); else right++;
      $('#after').innerHTML = `<div class="rule-why">${it.why ? `<b>${esc(it.why)}</b>` : `<b>${esc(it.r.name)}:</b> ${esc(it.r.rule)}`}</div><div class="btn-row"><button class="btn primary wide" id="next">Weiter</button></div>`;
      $('#next').onclick = () => { idx++; show(); };
    });
  };
  show();
}


// --- Redewendungen: browse by group, then a mixed round (meaning, fill in, which idiom fits) ---
const IDS = () => window.IDIOMS || [];
let idiomMiss = store.get('idiomMiss', {});
function idiomsPage() {
  backTo = '#/ueben/redewendungen';
  const card = (x, i) => `<details class="card rcard idiom"><summary><span><b lang="de">${esc(x.de)}</b><small>${esc(x.m)}</small></span>${ICON.chev}</summary>
      <p class="rule-text">${esc(x.m)}</p>
      <p class="ex">${esc(x.ex)}</p>
      <p class="idi-en"><span>Englisch</span>${esc(x.en)}</p>
      ${x.note ? `<p class="rule-tip">${esc(x.note)}</p>` : ''}
      <button class="link-btn" data-say="${i}">${ICON.speak}Anhören</button></details>`;
  view.innerHTML = `<div class="session-top"><button class="round" id="quit" aria-label="Zurück">${ICON.x}</button><div class="progress" style="visibility:hidden"></div></div>
    <div class="head"><h1 class="page-title">Redewendungen</h1><p class="page-sub">Tipp auf eine Redewendung: Bedeutung, Beispiel, Englisch.</p></div>
    <button class="btn primary wide" id="all">Redewendungen üben</button>
    ${window.IDIOM_GROUPS.map((g, gi) => `<div class="lbl" style="margin-top:22px">${esc(g)}</div>${IDS().map((x, i) => x.g === gi ? card(x, i) : '').join('')}`).join('')}`;
  $('#quit').onclick = () => go('#/ueben');
  $('#all').onclick = () => go('#/ueben/redewendungen-quiz');
  $$('[data-say]').forEach(b => b.onclick = () => speak(IDS()[+b.dataset.say].de, b));
}
function idiomQuiz() {
  const hash = location.hash, all = IDS();
  const others = (x, n) => shuffle(all.filter(y => y.s !== x.s)).slice(0, n);
  // the ones she got wrong come back first, then the rest at random
  const order = shuffle(all.slice()).sort((a, b) => (idiomMiss[b.de] || 0) - (idiomMiss[a.de] || 0));
  const picked = order.slice(0, 10).map((x, i) => {
    const kinds = ['bed', 'rev'].concat(x.k ? ['gap', 'gap'] : []);
    const kind = kinds[(i + Math.floor(Math.random() * kinds.length)) % kinds.length];
    if (kind === 'gap') return { x, eyebrow: 'Ergänze die Redewendung', q: esc(x.de).replace(esc(x.k), '<span class="gap-line">___</span>'), opts: [x.k, ...x.d] };
    if (kind === 'rev') return { x, eyebrow: 'Was sagt man dazu?', q: esc(x.m), opts: [x.de, ...others(x, 3).map(y => y.de)] };
    return { x, eyebrow: 'Was bedeutet das?', q: `<span lang="de">${esc(x.de)}</span>`, opts: [x.m, ...others(x, 3).map(y => y.m)] };
  });
  let idx = 0, right = 0;
  const show = () => {
    if (location.hash !== hash) return;
    const it = picked[idx];
    if (!it) return doneScreen(right === picked.length ? 'Alles richtig' : 'Runde geschafft', `<div class="stat-row"><div><b>${right} / ${picked.length}</b><span>richtig</span></div></div>`, idiomQuiz);
    const opts = shuffle(it.opts.map((t, i) => ({ t, ok: i === 0 })));
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="card ex-card">
        <div class="eyebrow">${it.eyebrow}</div>
        <p class="ex-def">${it.q}</p>
        <div class="options">${opts.map((o, i) => `<button class="option" data-i="${i}">${esc(o.t)}</button>`).join('')}</div>
        <div id="after" aria-live="polite"></div>
      </div>`;
    bindQuit();
    let answered = false;
    $$('.option').forEach(b => b.onclick = () => {
      if (answered) return; answered = true;
      const ok = opts[+b.dataset.i].ok, x = it.x;
      countPractice();
      $$('.option').forEach(o => { o.disabled = true; if (opts[+o.dataset.i].ok) o.classList.add('right'); });
      if (!ok) { b.classList.add('wrong'); idiomMiss[x.de] = (idiomMiss[x.de] || 0) + 2; }
      else { right++; if (idiomMiss[x.de]) idiomMiss[x.de]--; if (!idiomMiss[x.de]) delete idiomMiss[x.de]; }
      store.set('idiomMiss', idiomMiss);
      autoSay(x.de);
      $('#after').innerHTML = `<div class="idi-after"><p class="idi-de"><b lang="de">${esc(x.de)}</b><button class="say-btn" id="isay" aria-label="Vorlesen">${ICON.speak}</button></p>
          <p>${esc(x.m)}</p><p class="ex">${esc(x.ex)}</p><p class="idi-en"><span>Englisch</span>${esc(x.en)}</p></div>
        <div class="btn-row"><button class="btn primary wide" id="next">Weiter</button></div>`;
      $('#isay').onclick = ev => speak(x.de, ev.currentTarget);
      $('#next').onclick = () => { idx++; show(); };
    });
  };
  show();
}

// --- own sentence with a self-check (nothing is graded automatically) ---
let sentences = store.get('sentences', {});
function sentencePool() {
  return pickMix(practiceWords(), 5, w => !w.virtual && !sentences[w.key]);
}

function sentenceSession() {
  const pool = sentencePool();
  const picked = pool.slice(0, 5);
  let idx = 0, written = 0;
  const show = () => {
    if (location.hash !== '#/ueben/satz') return;
    const w = picked[idx];
    if (!w) return doneScreen('Gut gemacht', `<div class="stat-row"><div><b>${written}</b><span>eigene Sätze</span></div></div><p style="margin-bottom:24px">Deine Sätze stehen jetzt auch im Eintrag des Wortes.</p>`, sentenceSession);
    const e = w.snap;
    const sense = e.senses[0] || { text: '' };
    const hint = w.hint || HINTS[e.title] || '';
    const prev = (sentences[w.key] || []).slice(-1)[0];
    view.innerHTML = sessionTop(idx, picked.length) + `
      <div class="card ex-card">
        <div class="eyebrow">Dein eigener Satz</div>
        <h2 class="ex-word">${label3(e)}</h2>
        <p class="ex-mean">${esc(plainMeaning(e))}</p>
        ${hint ? `<div class="usage"><small>Gut zu merken</small>${esc(hint)}</div>` : ''}
        <p class="ex-task">Schreib einen Satz mit diesem Wort. Am besten über dein Leben.</p>
        <textarea id="draft" rows="3" placeholder="Mein Satz …" autocapitalize="sentences" spellcheck="false" aria-label="Dein Satz">${esc(prev ? prev.text : '')}</textarea>
        <div id="check" aria-live="polite"></div>
        <div class="btn-row" id="row"><button class="btn" id="skip" type="button">Überspringen</button><button class="btn primary" id="selfcheck" type="button">Prüfen</button></div>
      </div>`;
    bindQuit();
    const ta = $('#draft');
    setTimeout(() => ta.focus(), 50);
    $('#skip').onclick = () => { idx++; show(); };
    $('#selfcheck').onclick = () => {
      const t = ta.value.trim();
      if (!t) { toast('Schreib zuerst deinen Satz'); return ta.focus(); }
      const stem = e.title.toLowerCase().slice(0, Math.max(4, Math.min(6, e.title.length - 2)));
      const verbStems = e.verb ? [e.verb.praet, e.verb.part, e.verb.er].filter(Boolean).map(x => x.toLowerCase().slice(0, 4)) : [];
      const hasWord = t.toLowerCase().includes(stem) || verbStems.some(v => t.toLowerCase().includes(v));
      const tips = [];
      if (!hasWord) tips.push(`Ich finde <b>${esc(e.title)}</b> nicht in deinem Satz. Hast du das Wort benutzt?`);
      if (!/^[A-ZÄÖÜ„"]/.test(t)) tips.push('Ein Satz beginnt mit einem Großbuchstaben.');
      if (!/[.!?…“"]$/.test(t)) tips.push('Am Ende fehlt ein Satzzeichen.');
      if (t.split(/\s+/).length < 5) tips.push('Schreib etwas mehr: wer, wo, warum?');
      const simS = simpleFor(e.title);
      const ex = simS && simS[1] ? { text: simS[1] } : e.examples.find(x => !x.quote);
      $('#check').innerHTML = `<div class="checklist">
        ${tips.length ? `<div class="tips">${tips.map(x => `<p>${x}</p>`).join('')}</div>` : '<p class="ok" style="font-weight:600">Sieht gut aus. Prüfe noch selbst:</p>'}
        <label><input type="checkbox"> Das Wort passt in meinen Satz.</label>
        ${isNoun(e) ? `<label><input type="checkbox"> Der Artikel stimmt (<span class="art ${gclass(e)}">${esc(artOf(e))}</span>, im Satz vielleicht dem, den, der …).</label>` : ''}
        ${e.verb ? `<label><input type="checkbox"> Das Verb steht an der richtigen Stelle.</label>` : ''}
        <label><input type="checkbox"> Ich habe ihn einmal laut gelesen.</label>
        ${ex ? `<p class="compare">Zum Vergleich:</p><p class="ex">${markEx(ex.text)}</p>` : ''}
      </div>`;
      $('#row').innerHTML = `<button class="btn" id="say" type="button">${ICON.speak} Anhören</button><button class="btn primary" id="keep" type="button">Speichern</button>`;
      $('#say').onclick = () => speak(ta.value.trim());
      $('#keep').onclick = () => {
        const v = ta.value.trim();
        if (v) {
          sentences[w.key] = [...(sentences[w.key] || []).filter(s => s.text !== v), { text: v, at: Date.now() }].slice(-3);
          store.set('sentences', sentences); written++; countPractice();
        }
        idx++; show();
      };
    };
  };
  show();
}
function label3(e) { return (isNoun(e) && e.genus.length ? `<span class="art ${gclass(e)}">${esc(artOf(e))}</span> ` : '') + esc(e.title); }

// ---------- boot ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.addEventListener('online', hydrate);
route();
setTimeout(hydrate, 1500);
})();
