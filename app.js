/* N3 漢字小卡 — 單檔前端，無後端。進度存在 localStorage。 */
(function () {
'use strict';
const KEY = 'n3kanji.v1';
const DATA = window.KANJI;
const BY = {}; DATA.forEach((d, i) => { BY[d.k] = d; d.i = i; });
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 日期（以本地時間的「天」為單位） ---------- */
function dayNum(d) { d = d || new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
const today = () => dayNum();

/* ---------- 排程器：SM-2 精簡版 ----------
   卡片欄位：e=難易度(ease) i=間隔(天) r=連續答對次數 d=下次複習日 l=忘記次數 s=首次學習日
   評分：0 忘了 / 1 模糊 / 2 記得 / 3 很熟 */
function schedule(card, rating, t) {
  const c = Object.assign({ e: 2.5, i: 0, r: 0, d: t, l: 0, s: t }, card || {});
  if (rating === 0) {
    if (c.r > 0) c.l += 1;
    c.r = 0; c.i = 0; c.d = t; c.e = Math.max(1.3, +(c.e - 0.2).toFixed(2));
  } else if (rating === 1) {
    if (c.r === 0) { c.d = t; c.e = Math.max(1.3, +(c.e - 0.05).toFixed(2)); }       // 學習中：今天再看一次
    else { c.i = Math.max(1, Math.round(c.i * 1.2)); c.d = t + c.i; c.e = Math.max(1.3, +(c.e - 0.15).toFixed(2)); }
  } else if (rating === 2) {
    if (c.r === 0) c.i = 1; else if (c.r === 1) c.i = 3; else c.i = Math.max(c.i + 1, Math.round(c.i * c.e));
    c.r += 1; c.d = t + c.i;
  } else {
    if (c.r === 0) c.i = 4; else c.i = Math.max(c.i + 2, Math.round(c.i * c.e * 1.3));
    c.r += 1; c.d = t + c.i; c.e = +(c.e + 0.15).toFixed(2);
  }
  return c;
}
function previewLabel(card, rating, t) {
  const c = schedule(card, rating, t);
  if (c.d <= t) return '稍後';
  const n = c.d - t;
  return n < 30 ? n + ' 天' : n < 365 ? Math.round(n / 30) + ' 個月' : '1 年+';
}

/* ---------- 狀態 ---------- */
function fresh() { return { v: 1, cards: {}, goal: 10, extra: 0, day: { d: today(), n: 0, r: 0 }, streak: { c: 0, last: -1 }, log: {}, set: { theme: 'auto', rate: 0.9, furi: true }, tipHide: false }; }
let S = load();
function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.v === 1) return Object.assign(fresh(), o, { set: Object.assign(fresh().set, o.set) }); } catch (e) {}
  return fresh();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function rollDay() { const t = today(); if (S.day.d !== t) { S.day = { d: t, n: 0, r: 0 }; S.extra = 0; save(); } }
function bumpStreak() {
  const t = today();
  if (S.streak.last === t) return;
  S.streak.c = S.streak.last === t - 1 ? S.streak.c + 1 : 1;
  S.streak.last = t;
}
const streakNow = () => (S.streak.last >= today() - 1 ? S.streak.c : 0);
function cardState(k) {
  const c = S.cards[k]; if (!c) return 'new';
  if (c.r === 0) return 'learn';
  return c.i >= 21 ? 'mature' : 'young';
}
function counts() {
  const o = { new: 0, learn: 0, young: 0, mature: 0 };
  DATA.forEach(d => o[cardState(d.k)]++);
  return o;
}
const dueList = () => { const t = today(); return DATA.filter(d => S.cards[d.k] && S.cards[d.k].d <= t).sort((a, b) => S.cards[a.k].d - S.cards[b.k].d || a.i - b.i); };
const newLeft = () => Math.max(0, S.goal + S.extra - S.day.n);
const newPool = () => DATA.filter(d => !S.cards[d.k]);
function buildQueue() {
  const due = dueList().map(d => d.k);
  const nw = newPool().slice(0, newLeft()).map(d => d.k);
  return due.concat(nw);
}

/* ---------- 語音 ---------- */
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang)); } catch (e) { voices = []; } }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text) {
  if (!('speechSynthesis' in window)) return toast('這個瀏覽器不支援語音朗讀');
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; u.rate = S.set.rate;
    loadVoices();
    const v = voices.find(v => /kyoko|o-ren|hattori|otoya/i.test(v.name)) || voices[0];
    if (v) u.voice = v; else if (!speak.warned) { speak.warned = true; toast('若沒有聲音：iPhone 請到「設定 > 輔助使用 > 語音內容 > 語音」下載日文語音'); }
    window.__lastSpoken = text;
    speechSynthesis.speak(u);
  } catch (e) { toast('語音朗讀失敗'); }
}
function kanjiSpeech(d) { // 單字漢字的 TTS 容易讀錯，改念「音讀、訓讀」的假名
  const on = d.on[0], kun = (d.kun[0] || '').replace(/\./g, '');
  return [on, kun].filter(Boolean).join('、');
}

/* ---------- 假名標註 → ruby ---------- */
function ruby(t, hl) {
  let out = '', last = 0; const re = /\[([^\]]+)\]/g; let m;
  const plain = s => Array.from(s).map(ch => ch === hl ? '<mark class="hl">' + esc(ch) + '</mark>' : esc(ch)).join('');
  while ((m = re.exec(t))) {
    out += plain(t.slice(last, m.index));
    const p = m[1].split('|'), base = Array.from(p[0]), rd = p.slice(1);
    if (rd.length === base.length && base.length > 1) out += base.map((ch, i) => '<ruby>' + plain(ch) + '<rt>' + esc(rd[i]) + '</rt></ruby>').join('');
    else out += '<ruby>' + plain(p[0]) + '<rt>' + esc(rd.join('')) + '</rt></ruby>';
    last = m.index + m[0].length;
  }
  return out + plain(t.slice(last));
}
const plainJa = t => t.replace(/\[([^\]]+)\]/g, (_, s) => s.split('|')[0]);
const kunHtml = r => { const p = r.split('.'); return esc(p[0]) + (p[1] ? '<i>' + esc(p[1]) + '</i>' : ''); };

/* ---------- UI helpers ---------- */
let toastT;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }
function applyTheme() {
  const t = S.set.theme; const r = document.documentElement;
  if (t === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', t);
}
let tab = 'home', study = null, sheet = null;

/* ---------- 畫面：卡片背面 ---------- */
function backHtml(d) {
  const [sj, sz, sid] = d.s;
  return '<div class="bk">' +
    '<div class="bkHead"><div class="k" lang="ja">' + esc(d.k) + '</div><div class="m">' + esc(d.m) + '<small>' + d.n + ' 畫・N3</small></div>' +
    '<button class="spk" data-say="k:' + d.i + '" aria-label="朗讀漢字">🔊</button></div>' +
    '<div class="sec"><h4>音讀 ON</h4><div class="chips" lang="ja">' + (d.on.length ? d.on.map(x => '<span class="chip on">' + esc(x) + '</span>').join('') : '<span class="chip">—</span>') + '</div></div>' +
    '<div class="sec"><h4>訓讀 KUN</h4><div class="chips" lang="ja">' + (d.kun.length ? d.kun.map(x => '<span class="chip kun">' + kunHtml(x) + '</span>').join('') : '<span class="chip">—</span>') + '</div></div>' +
    '<div class="sec"><h4>例詞</h4>' + d.w.map((w, j) => '<div class="ex"><div class="t"><span class="w" lang="ja">' + esc(w[0]) + '</span><span class="rd" lang="ja">' + esc(w[1]) + '</span><div class="zh">' + esc(w[2]) + '</div></div><button class="spk sm" data-say="w:' + d.i + ':' + j + '" aria-label="朗讀例詞">🔊</button></div>').join('') + '</div>' +
    '<div class="sec sent"><h4>例句</h4><div class="ex" style="border:0;padding:0"><div class="t"><div class="jp" lang="ja">' + ruby(sj, d.k) + '</div><div class="zh">' + esc(sz) + '</div></div><button class="spk sm" data-say="s:' + d.i + '" aria-label="朗讀例句">🔊</button></div>' +
    '<div class="src">例句來源：<a href="https://tatoeba.org/zh-tw/sentences/show/' + sid + '" target="_blank" rel="noopener">Tatoeba #' + sid + '</a>（CC BY 2.0 FR）</div></div>' +
    '</div>';
}
function say(spec) {
  const p = spec.split(':'), d = DATA[+p[1]];
  if (p[0] === 'k') speak(kanjiSpeech(d));
  else if (p[0] === 'w') speak(d.w[+p[2]][1]);   // 例詞：念假名讀法，避免 TTS 誤判漢字讀音
  else speak(plainJa(d.s[0]));
}

/* ---------- 畫面：今天 ---------- */
function homeView() {
  rollDay();
  const due = dueList().length, nl = Math.min(newLeft(), newPool().length), total = due + nl;
  const goalDone = Math.min(S.day.n, S.goal + S.extra);
  const pct = Math.min(100, Math.round(S.goal + S.extra ? goalDone / (S.goal + S.extra) * 100 : 0));
  const c = counts();
  const allDone = total === 0;
  const learnedN = c.young + c.mature;
  let tip = '';
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone && !S.tipHide && /iPhone|iPad/.test(navigator.userAgent))
    tip = '<div class="tip">📲 請先用 Safari 的「分享 ⬆️ → 加入主畫面」，再從主畫面圖示開啟。學習進度會存在 App 裡，離線也能用。<button data-act="hidetip" aria-label="關閉">✕</button></div>';
  return '<div class="hdr"><div><h1>N3 漢字小卡 🌸</h1><div class="sub">每天一點點，慢慢就會了</div></div><div class="pill" title="連續學習天數">🔥 ' + streakNow() + ' 天</div></div>' + tip +
    '<div class="card hero"><div class="ring" style="--p:' + pct + '"><div><div><b>' + goalDone + '</b><small>/ ' + (S.goal + S.extra) + ' 新字</small></div></div></div>' +
    '<div class="heroR"><h2>' + (allDone ? '今天完成囉 🎉' : '今天要學') + '</h2><p>' + (allDone ? '複習和新字都做完了，明天再見！' : '待複習 <b>' + due + '</b> 張・新字 <b>' + nl + '</b> 張') + '</p></div></div>' +
    '<button class="btn" data-act="start"' + (allDone ? ' disabled' : '') + '>開始學習</button>' +
    (allDone && newPool().length ? '<button class="btn ghost" data-act="more">再多學 5 個新字</button>' : '') +
    '<div class="stats" style="margin-top:14px"><div class="stat"><b>' + learnedN + '</b><span>已學會</span></div><div class="stat"><b>' + c.learn + '</b><span>學習中</span></div><div class="stat"><b>' + c.new + '</b><span>未學習</span></div></div>' +
    '<div class="card"><div class="row"><b>整體進度</b><span class="muted">' + learnedN + ' / ' + DATA.length + '</span></div><div class="bar" style="margin-top:10px"><i style="width:' + (learnedN / DATA.length * 100).toFixed(1) + '%"></i></div></div>';
}

/* ---------- 畫面：進度 ---------- */
let q = '';
function listView() {
  const c = counts(), learnedN = c.young + c.mature;
  const cells = DATA.filter(d => !q || d.k.includes(q) || d.m.includes(q) || d.on.concat(d.kun).some(r => r.replace('.', '').includes(q))).map(d => '<button class="cell s-' + cardState(d.k) + '" data-open="' + d.i + '" lang="ja" aria-label="' + esc(d.k + ' ' + d.m) + '">' + esc(d.k) + '</button>').join('');
  return '<div class="hdr"><div><h1>進度 📈</h1><div class="sub">已學會 ' + learnedN + ' / ' + DATA.length + '・熟練 ' + c.mature + '</div></div></div>' +
    '<div class="card"><div class="bar"><i style="width:' + (learnedN / DATA.length * 100).toFixed(1) + '%"></i></div></div>' +
    '<input type="search" id="q" placeholder="搜尋漢字、意思或讀音" value="' + esc(q) + '">' +
    '<div class="legend"><span><i style="border-color:var(--line)"></i>未學</span><span><i style="border-color:var(--amber)"></i>學習中</span><span><i style="border-color:var(--mint)"></i>短期記憶</span><span><i style="border-color:var(--sky)"></i>熟練(≥21天)</span></div>' +
    '<div class="grid" id="grid">' + (cells || '<p class="muted">找不到符合的漢字</p>') + '</div>';
}

/* ---------- 畫面：設定 ---------- */
function setView() {
  const th = S.set.theme;
  return '<div class="hdr"><div><h1>設定 ⚙️</h1></div></div>' +
    '<div class="card"><div class="set"><div class="lbl">每日新字目標<small>每天新學幾個字（建議 5–20）</small></div><div class="stepper"><button data-act="goalm" aria-label="減少">−</button><b id="goalv">' + S.goal + '</b><button data-act="goalp" aria-label="增加">＋</button></div></div>' +
    '<div class="set"><div class="lbl">外觀</div><div class="seg">' + [['auto', '自動'], ['light', '淺色'], ['dark', '深色']].map(x => '<button data-theme="' + x[0] + '" class="' + (th === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="set"><div class="lbl">朗讀速度</div><div class="seg">' + [[0.7, '慢'], [0.9, '正常'], [1.1, '快']].map(x => '<button data-rate="' + x[0] + '" class="' + (S.set.rate === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="set"><div class="lbl">例句顯示假名<small>在漢字上方標註讀音</small></div><button class="sw ' + (S.set.furi ? 'on' : '') + '" data-act="furi" role="switch" aria-checked="' + S.set.furi + '" aria-label="顯示假名"></button></div></div>' +
    '<div class="card"><b>備份與還原</b><p class="muted">瀏覽器清除資料或換手機時進度會消失。可以複製備份文字，之後貼上還原。</p>' +
    '<button class="btn ghost" data-act="export" style="margin-top:4px">複製備份</button><textarea id="bk" placeholder="在這裡貼上備份文字，再按「還原」"></textarea><button class="btn ghost" data-act="import">還原</button>' +
    '<button class="btn ghost danger" data-act="reset">清除全部進度</button></div>' +
    '<div class="card credits"><b>關於與授權</b>' +
    '<p>N3 漢字小卡是學習用的試用版。N3 漢字清單採社群常用的非官方整理（日本語能力試驗已不公布官方範圍），共 ' + DATA.length + ' 字。</p>' +
    '<h3>資料來源</h3><ul>' +
    '<li>漢字清單與音訓讀：<a href="https://github.com/davidluzgouveia/kanji-data" target="_blank" rel="noopener">davidluzgouveia/kanji-data</a>（整合 <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" target="_blank" rel="noopener">KANJIDIC2</a>，© EDRDG，<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>）</li>' +
    '<li>例詞與讀音校對：<a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noopener">JMdict</a>（© EDRDG，CC BY-SA 4.0）</li>' +
    '<li>例句、假名標註與中文翻譯：<a href="https://tatoeba.org" target="_blank" rel="noopener">Tatoeba</a> 貢獻者（<a href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noopener">CC BY 2.0 FR</a>）。中文已轉為繁體，少數句子的翻譯經本站修改以更貼近原意；每個例句皆附原句編號。</li>' +
    '<li>漢字的繁體中文意思與例詞中文解釋：本站自行整理，可能有疏漏，歡迎自行對照辭典。</li>' +
    '<li>朗讀：瀏覽器內建語音合成（Web Speech API，ja-JP）。</li></ul>' +
    '<p>本站資料衍生自 CC BY-SA 資料集，故本站內容同樣以 CC BY-SA 4.0 分享。排程演算法為 SM-2 精簡版。所有進度只存在你的裝置，不會上傳。</p></div>';
}

/* ---------- 學習流程 ---------- */
function startStudy() {
  rollDay();
  const queue = buildQueue();
  if (!queue.length) return toast('今天沒有要學的卡片了');
  study = { queue, total: queue.length, done: 0, flipped: false, again: 0, good: 0, newCnt: 0, revCnt: 0 };
  render();
}
function studyView() {
  const s = study;
  if (!s.queue.length) {
    return '<div class="study"><div class="wrap"><div class="stTop"><button class="x" data-act="exit" aria-label="關閉">✕</button><div class="bar"><i style="width:100%"></i></div></div>' +
      '<div class="done"><div class="em">🎉</div><h2>今天的學習完成！</h2><p class="muted">新字 ' + s.newCnt + ' 張・複習 ' + s.revCnt + ' 次</p>' +
      '<p><b>🔥 連續 ' + streakNow() + ' 天</b></p>' + (newPool().length ? '<button class="btn ghost" data-act="more2">再多學 5 個新字</button>' : '') + '<button class="btn" style="margin-top:12px" data-act="exit">回到首頁</button></div></div></div>';
  }
  const k = s.queue[0], d = BY[k], isNew = !S.cards[k];
  const rate = rateBar();
  return '<div class="study"><div class="wrap"><div class="stTop"><button class="x" data-act="exit" aria-label="關閉">✕</button><div class="bar"><i style="width:' + (s.done / s.total * 100) + '%"></i></div><small>' + s.done + '/' + s.total + '</small></div>' +
    '<div class="scene"><div class="flip ' + (s.flipped ? 'on' : '') + '" id="flip" data-act="flip"><div class="face front"><span class="tag ' + (isNew ? 'nw' : 'rv') + '">' + (isNew ? '新字' : '複習') + '</span><button class="spk frontSpk" data-say="k:' + d.i + '" aria-label="朗讀漢字">🔊</button><div class="bigk" lang="ja" id="bigk">' + esc(d.k) + '</div><div class="hint">想想怎麼念、什麼意思，再點一下翻面</div></div>' +
    '<div class="face back ' + (S.set.furi ? '' : 'nofuri') + '">' + backHtml(d) + '</div></div></div></div></div>' + rate;
}
function rateBar() {
  const s = study, k = s.queue[0], t = today(), lbl = ['忘了', '模糊', '記得', '很熟'];
  return s.flipped
    ? '<div class="rate"><div class="in">' + lbl.map((l, i) => '<button class="r' + i + '" data-rate-card="' + i + '">' + l + '<small>' + previewLabel(S.cards[k], i, t) + '</small></button>').join('') + '</div></div>'
    : '<div class="rate show-flip"><div class="in"><button class="btn" data-act="flip">翻面看答案</button></div></div>';
}
function flipCard() {
  if (!study || !study.queue.length || study.flipped) return;
  study.flipped = true;
  const f = $('#flip'), r = document.querySelector('.rate');
  if (f && r) { f.classList.add('on'); r.outerHTML = rateBar(); } else render(true);
}
function rateCard(r) {
  const s = study; if (!s || !s.flipped || !s.queue.length) return;
  rollDay();
  const k = s.queue.shift(), t = today(), was = S.cards[k];
  const next = schedule(was, r, t);
  const isNew = !was;
  S.cards[k] = next;
  if (isNew) { S.day.n++; s.newCnt++; } else { S.day.r++; }
  s.revCnt += isNew ? 0 : 1;
  bumpStreak();
  const lg = S.log[t] || (S.log[t] = { n: 0, r: 0 }); if (isNew) lg.n++; else lg.r++;
  const keys = Object.keys(S.log).sort(); while (keys.length > 60) delete S.log[keys.shift()];
  if (r === 0) { s.again++; s.queue.splice(Math.min(3, s.queue.length), 0, k); }
  else if (r === 1 && next.r === 0) { s.queue.splice(Math.min(5, s.queue.length), 0, k); }
  else { s.done++; if (r >= 2) s.good++; }
  s.flipped = false;
  save(); render(true);
}

/* ---------- 渲染 ---------- */
function render(keepScroll) {
  const app = $('#app');
  const nav = '<nav class="tabs"><div class="in">' + [['home', '🏠', '今天'], ['list', '📚', '進度'], ['set', '⚙️', '設定']].map(x => '<button data-tab="' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '"><span>' + x[1] + '</span>' + x[2] + '</button>').join('') + '</div></nav>';
  const body = tab === 'home' ? homeView() : tab === 'list' ? listView() : setView();
  const sc = window.scrollY;
  app.innerHTML = body + (study ? '' : nav) + (sheet !== null ? sheetView() : '') + (study ? studyView() : '');
  if (study) document.body.style.overflow = 'hidden'; else document.body.style.overflow = '';
  if (!keepScroll) window.scrollTo(0, 0); else window.scrollTo(0, sc);
  if (study && !study.flipped) { const st = app.querySelector('.study'); if (st) st.scrollTop = 0; }
}
function sheetView() {
  const d = DATA[sheet], st = cardState(d.k), names = { new: '未學習', learn: '學習中', young: '短期記憶', mature: '熟練' };
  const c = S.cards[d.k];
  return '<div class="sheet" data-act="closesheet"><div class="p"><button class="close" data-act="closesheet" aria-label="關閉">✕</button><div class="muted" style="padding:8px 4px">' + names[st] + (c && c.r ? '・下次複習：' + (c.d <= today() ? '今天' : (c.d - today()) + ' 天後') : '') + '</div>' +
    '<div class="face back ' + (S.set.furi ? '' : 'nofuri') + '">' + backHtml(d) + '</div></div></div>';
}

/* ---------- 事件 ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const sp = t.closest('[data-say]'); if (sp) { e.stopPropagation(); say(sp.dataset.say); return; }
  const a = t.closest('[data-act],[data-tab],[data-open],[data-theme],[data-rate],[data-rate-card]'); if (!a) return;
  if (a.dataset.tab) { tab = a.dataset.tab; q = ''; render(); return; }
  if (a.dataset.open !== undefined) { sheet = +a.dataset.open; render(true); return; }
  if (a.dataset.theme) { S.set.theme = a.dataset.theme; save(); applyTheme(); render(true); return; }
  if (a.dataset.rate) { S.set.rate = +a.dataset.rate; save(); render(true); speak('こんにちは'); return; }
  if (a.dataset.rateCard !== undefined) { rateCard(+a.dataset.rateCard); return; }
  switch (a.dataset.act) {
    case 'start': startStudy(); break;
    case 'more': S.extra += 5; save(); startStudy(); break;
    case 'more2': S.extra += 5; save(); startStudy(); break;
    case 'exit': study = null; render(); break;
    case 'flip': if (study) { if (study.flipped) { /* 已翻面：不再翻回 */ } else flipCard(); } break;
    case 'hidetip': S.tipHide = true; save(); render(true); break;
    case 'closesheet': if (a.classList.contains('sheet') && t.closest('.p')) break; sheet = null; render(true); break;
    case 'goalm': S.goal = Math.max(1, S.goal - 1); save(); $('#goalv').textContent = S.goal; break;
    case 'goalp': S.goal = Math.min(60, S.goal + 1); save(); $('#goalv').textContent = S.goal; break;
    case 'furi': S.set.furi = !S.set.furi; save(); render(true); break;
    case 'export': {
      const txt = JSON.stringify(S);
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('已複製備份文字'), () => { $('#bk').value = txt; $('#bk').select(); toast('請手動複製文字框內容'); });
      break; }
    case 'import': {
      try { const o = JSON.parse($('#bk').value.trim()); if (!o || o.v !== 1 || !o.cards) throw 0; S = Object.assign(fresh(), o, { set: Object.assign(fresh().set, o.set) }); save(); applyTheme(); toast('已還原進度'); render(true); }
      catch (err) { toast('備份文字格式不正確'); }
      break; }
    case 'reset': if (confirm('確定要清除全部學習進度嗎？此動作無法復原。')) { S = fresh(); save(); applyTheme(); toast('已清除'); render(); } break;
  }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value.trim(); const pos = e.target.selectionStart; render(true); const i = $('#q'); i.focus(); i.setSelectionRange(pos, pos); } });
document.addEventListener('keydown', e => {
  if (!study || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipCard(); }
  else if (study.flipped && '1234'.includes(e.key) && e.key) rateCard(+e.key - 1);
  else if (e.key === 'Escape') { study = null; render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !study) { rollDay(); render(true); } });

/* ---------- 啟動 ---------- */
applyTheme(); rollDay(); render();
window.N3 = { schedule, state: () => S, dayNum, today, buildQueue, counts, DATA };
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
