"use strict";
const $ = id => document.getElementById(id);
const DATA = JSON.parse($("app-data").textContent);
const SUBS = DATA.subs, QUIZ = DATA.quiz, DECK = DATA.gloss;
const QBY = new Map(QUIZ.map(q => [q.id, q]));
const keyOf = c => c.deck + "#" + c.rank;
const CARDS = new Map(DECK.cards.map(c => [keyOf(c), c]));
/* Illustrations are separate files (img/security-1.webp ...), fetched only when a card is revealed.
   Before, all 172 were base64 inside the page: 11 MB that every phone had to download and parse up front. */
const badImg = new Set();
const imgFor = k => CARDS.has(k) && !badImg.has(k) ? "img/" + k.replace("#", "-") + ".webp" : "";
const TOPICS = [];
SUBS.forEach((s,i) => { let t = TOPICS.find(x => x.id === s.t); if(!t){ t = {id:s.t, name:s.tn, subs:[]}; TOPICS.push(t); } t.subs.push(i); });
const SUBN = SUBS.map((_,i) => QUIZ.filter(q => q.s === i).length);
const DAY = 86400000, LETTERS = "ABCD";
const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
const pct = (a,b) => b ? Math.round(a/b*100) : 0;
const plural = (n,w) => n + " " + w + (n === 1 ? "" : "s");
function el(tag, cls, text){ const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
function setBar(box, parts, total){
  box.innerHTML = "";
  parts.forEach(([n,cls]) => { const i = el("i", cls); i.style.width = (total ? n/total*100 : 0) + "%"; box.appendChild(i); });
}
function segSet(box, val, attr){ box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset[attr] === String(val))); }
function fmtTime(ms){ const s = Math.max(0, Math.round(ms/1000)); const m = Math.floor(s/60); return m + ":" + String(s%60).padStart(2,"0"); }

/* ---------- storage: localStorage with an in-memory fallback ---------- */
let memory = {}, storageOK = true;
try{ localStorage.setItem("__p__","1"); localStorage.removeItem("__p__"); }catch(e){ storageOK = false; }
function rd(k){ try{ const r = storageOK ? localStorage.getItem(k) : memory[k]; return r ? JSON.parse(r) : null; }catch(e){ return null; } }
function wr(k,v){
  const raw = JSON.stringify(v);
  try{ if(storageOK) localStorage.setItem(k,raw); else memory[k] = raw; }
  catch(e){ storageOK = false; memory[k] = raw; noteStorage(); }
}
/* the glossary key is the same one the original glossary used, so earlier progress carries over */
const GKEY = "glossary-progress-itsec", QKEY = "soc-quiz-progress-v1", CKEY = "soc-training-config-v1";
/* Never trust stored or imported state: rebuild it from known question ids / card keys with typed, clamped
   numbers. Unknown keys (including "__proto__" tricks) are simply never copied. */
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v, d, lo, hi) => typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
function cleanQ(src){
  const out = {}; if(!isObj(src)) return out;
  for(const q of QUIZ){
    const r = Object.prototype.hasOwnProperty.call(src, q.id) ? src[q.id] : null; if(!isObj(r)) continue;
    out[q.id] = {s:Math.round(num(r.s,0,0,1e6)), r:Math.round(num(r.r,0,0,1e6)), l:r.l ? 1 : 0, t:num(r.t,0,0,8.64e15)};
  }
  return out;
}
function cleanG(src){
  const out = {}; if(!isObj(src)) return out;
  for(const k of CARDS.keys()){
    const r = Object.prototype.hasOwnProperty.call(src, k) ? src[k] : null; if(!isObj(r)) continue;
    out[k] = {ef:num(r.ef,2.5,1.3,3.2), reps:Math.round(num(r.reps,0,0,1e4)), ivl:num(r.ivl,0,0,36500), due:num(r.due,0,0,8.64e15)};
  }
  return out;
}
let gstate = cleanG(rd(GKEY));
let qstate = cleanQ(rd(QKEY));
const DEF_CFG = {theme:"auto", view:"overview", deck:"all", group:"all", order:"rank", limit:15, prompt:"mcq",
                 qmode:"practice", qpool:"all", qcount:20, qsubs:null, nsubs:16};
let cfg = Object.assign({}, DEF_CFG);
{ const stored = rd(CKEY);
  if(isObj(stored)) for(const k of Object.keys(DEF_CFG))
    if(Object.prototype.hasOwnProperty.call(stored, k) && (DEF_CFG[k] === null || typeof stored[k] === typeof DEF_CFG[k])) cfg[k] = stored[k]; }
if(!Array.isArray(cfg.qsubs) || !cfg.qsubs.every(i => SUBS[i])) cfg.qsubs = SUBS.map((_,i) => i);
/* Sections added in an update start switched on, even for learners who had narrowed their topic choice.
   nsubs = how many sections existed when the config was saved (v1 had 16). Only append new sections at the end of "subs". */
{ const known = Math.round(Math.min(Math.max(Number(cfg.nsubs) || 0, 0), SUBS.length));
  for(let i = known; i < SUBS.length; i++) if(!cfg.qsubs.includes(i)) cfg.qsubs.push(i);
  cfg.nsubs = SUBS.length; }
const saveG = () => wr(GKEY, gstate), saveQ = () => wr(QKEY, qstate), saveCfg = () => wr(CKEY, cfg);

function applyTheme(){
  const r = document.documentElement;
  if(cfg.theme === "auto"){ if(r.dataset.own){ r.removeAttribute("data-theme"); delete r.dataset.own; } }
  else { r.setAttribute("data-theme", cfg.theme); r.dataset.own = "1"; }
}

/* ---------- back button: Android's back button and iOS swipe-back close the open sheet or picture
   instead of leaving the app. Each open layer gets one history entry. ---------- */
const layers = [];            /* "sheet" | "viewer", bottom to top */
let popIgnore = 0, afterPop = [];
function pushLayer(name){ layers.push(name); try{ history.pushState({socLayer:layers.length}, ""); }catch(e){} }
function dropLayer(name){     /* closed from the UI: remove our history entry too */
  const i = layers.lastIndexOf(name); if(i < 0) return;
  layers.splice(i, 1);
  popIgnore++; try{ history.back(); }catch(e){ popIgnore--; }
}
/* run fn once any history.back() we started has landed, so a replaceState never lands on the wrong entry */
function whenHistoryIdle(fn){ if(popIgnore) afterPop.push(fn); else fn(); }
window.addEventListener("popstate", () => {
  if(popIgnore){ popIgnore--; if(!popIgnore){ const f = afterPop; afterPop = []; f.forEach(fn => fn()); } return; }
  const top = layers.pop();
  if(top === "viewer") closeViewer(true); else if(top === "sheet") hide(false, true);
});
const appEl = document.querySelector(".app");
function syncInert(){ appEl.inert = !!openSheet || $("viewer").classList.contains("on"); }

/* ---------- sheets ---------- */
let openSheet = null, lastFocus = null;
function show(id){
  if(openSheet) hideUI(openSheet, true);           /* swap sheets in place: keep the same history entry */
  else { lastFocus = document.activeElement; pushLayer("sheet"); }
  const s = $(id); s.hidden = false;
  requestAnimationFrame(() => { s.classList.add("on"); $("scrim").classList.add("on"); });
  openSheet = id; syncInert();
  const c = s.querySelector(".close"); if(c) setTimeout(() => c.focus({preventScroll:true}), 30);
}
function hideUI(id, quick){
  const s = $(id); s.classList.remove("on"); $("scrim").classList.remove("on");
  setTimeout(() => { if(!s.classList.contains("on")) s.hidden = true; }, quick ? 0 : 220);
}
function hide(quick, fromPop){
  if(!openSheet) return;
  hideUI(openSheet, quick);
  openSheet = null; syncInert();
  if(!fromPop) dropLayer("sheet");
  if(lastFocus && lastFocus.focus) try{ lastFocus.focus({preventScroll:true}); }catch(e){}
}
$("scrim").onclick = () => hide();
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => hide());

/* ---------- views ---------- */
const VIEWS = {overview:"v-home", quiz:"v-quiz", glossary:"v-gloss"};
let view = "overview";
function go(v){
  if(!VIEWS[v]) v = "overview";
  view = v;
  for(const [k,id] of Object.entries(VIEWS)) $(id).classList.toggle("on", k === v);
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.view === v));
  cfg.view = v; saveCfg();
  whenHistoryIdle(() => { try{ if(location.hash !== "#" + v) history.replaceState(history.state, "", "#" + v); }catch(e){} });
  if(v === "overview") renderHome();
  if(v === "quiz" && !qs) showQ("setup");
  if(v === "glossary"){ if(!gStarted) setMode("study"); else renderG(); }
}
document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => go(b.dataset.view));
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if(VIEWS[h] && h !== view) go(h); });

/* =====================================================================
   QUIZ
   ===================================================================== */
const isNew = q => !qstate[q.id];
const isMissed = q => !!qstate[q.id] && !qstate[q.id].l;
function recQ(id, ok){
  const r = qstate[id] || {s:0, r:0, l:0, t:0};
  r.s++; if(ok) r.r++; r.l = ok ? 1 : 0; r.t = Date.now();
  qstate[id] = r; saveQ();
}
function stats(filter){
  let n=0, seen=0, right=0, wrong=0;
  QUIZ.forEach(q => { if(!filter(q)) return; n++; const r = qstate[q.id]; if(r){ seen++; if(r.l) right++; else wrong++; } });
  return {n, seen, right, wrong};
}

let qs = null, qTick = null, resFilter = "missed";
function showQ(which){
  $("qSetup").hidden = which !== "setup";
  $("qRun").hidden = which !== "run";
  $("qRes").hidden = which !== "res";
  clearInterval(qTick); qTick = null;
  if(which === "setup") renderSetup();
  if(which === "run") qTick = setInterval(() => { if(qs && !qs.end) $("qTimer").textContent = fmtTime(Date.now() - qs.start); }, 1000);
}
function poolList(){
  return QUIZ.filter(q => cfg.qsubs.includes(q.s) &&
    (cfg.qpool === "all" || (cfg.qpool === "new" ? isNew(q) : isMissed(q))));
}
function renderSetup(){
  segSet($("qModeSeg"), cfg.qmode, "v"); segSet($("qPoolSeg"), cfg.qpool, "v"); segSet($("qCountSeg"), cfg.qcount, "v");
  const box = $("qTopicBox"); box.innerHTML = "";
  TOPICS.forEach(t => {
    const g = el("div", "tgroup");
    const on = t.subs.filter(i => cfg.qsubs.includes(i)).length;
    const tb = el("button", "tall");
    tb.setAttribute("aria-pressed", on === t.subs.length ? "true" : on ? "mixed" : "false");
    const bx = el("span", "box", on === t.subs.length ? "✓" : on ? "–" : "");
    tb.append(bx, el("span", null, t.name), el("span", "n", String(t.subs.reduce((a,i) => a + SUBN[i], 0))));
    tb.onclick = () => {
      if(on === t.subs.length) cfg.qsubs = cfg.qsubs.filter(i => !t.subs.includes(i));
      else cfg.qsubs = [...new Set(cfg.qsubs.concat(t.subs))];
      saveCfg(); renderSetup();
    };
    const chips = el("div", "chips");
    t.subs.forEach(i => {
      const c = el("button", "chip");
      c.setAttribute("aria-pressed", cfg.qsubs.includes(i));
      c.append(el("span", null, SUBS[i].s), el("span", "n", String(SUBN[i])));
      c.onclick = () => {
        cfg.qsubs = cfg.qsubs.includes(i) ? cfg.qsubs.filter(x => x !== i) : cfg.qsubs.concat(i);
        saveCfg(); renderSetup();
      };
      chips.appendChild(c);
    });
    g.append(tb, chips); box.appendChild(g);
  });
  const avail = poolList().length;
  const n = cfg.qcount === 0 ? avail : Math.min(cfg.qcount, avail);
  $("qStart").disabled = !n;
  $("qStart").textContent = n ? "Start " + plural(n, "question") : "No questions match";
  $("qAvail").textContent = !cfg.qsubs.length ? "Pick at least one topic."
    : avail ? plural(avail, "question") + " match these settings."
    : cfg.qpool === "missed" ? "No mistakes to review in these topics yet."
    : "You have answered every question in these topics. Choose All to go again.";
}
$("qModeSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.qmode = b.dataset.v; saveCfg(); renderSetup(); };
$("qPoolSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.qpool = b.dataset.v; saveCfg(); renderSetup(); };
$("qCountSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.qcount = parseInt(b.dataset.v,10); saveCfg(); renderSetup(); };
$("qStart").onclick = () => {
  const pool = shuffle(poolList());
  startQuiz(cfg.qmode, cfg.qcount === 0 ? pool : pool.slice(0, cfg.qcount));
};

function startQuiz(mode, list){
  if(!list.length) return;
  qs = {mode, items: list.map(q => ({id:q.id, order:shuffle([0,1,2,3]), pick:null})), i:0, start:Date.now(), end:0};
  if(view !== "quiz") go("quiz");
  $("qTimer").textContent = "0:00";
  showQ("run"); renderQ(true);
}
/* missed first, then unseen, then the rest; shuffled inside each group */
function smartPick(pool, n){
  const a = shuffle(pool.filter(isMissed)), b = shuffle(pool.filter(isNew)), c = shuffle(pool.filter(q => !isNew(q) && !isMissed(q)));
  return shuffle(a.concat(b, c).slice(0, n));
}
const practiceSubs = subs => startQuiz("practice", smartPick(QUIZ.filter(q => subs.includes(q.s)), 20));

const cur = () => qs.items[qs.i];
const isRight = it => it.pick !== null && it.order[it.pick] === QBY.get(it.id).a;

function renderQ(resetScroll){
  const it = cur(), q = QBY.get(it.id), sub = SUBS[q.s], prac = qs.mode === "practice";
  const answered = it.pick !== null, last = qs.i === qs.items.length - 1;
  $("qMode").textContent = prac ? "Practice" : "Exam";
  $("qTag").textContent = sub.s;
  $("qCount").textContent = (qs.i + 1) + " / " + qs.items.length;
  let ok = 0, bad = 0, sel = 0;
  qs.items.forEach(x => { if(x.pick === null) return; if(prac){ if(isRight(x)) ok++; else bad++; } else sel++; });
  setBar($("qMeter"), prac ? [[ok,"ok"],[bad,"bad"]] : [[sel,"g2"]], qs.items.length);
  $("qMeta").textContent = "Q" + q.id + " · " + sub.tn;
  $("qText").textContent = q.q;
  $("qCode").hidden = !q.code;
  if(q.code){ $("qSh").textContent = q.sh; $("qCodeTxt").textContent = q.code; }
  const box = $("qChoices"); box.innerHTML = ""; box.classList.toggle("mono", !!q.m);
  it.order.forEach((oi, pos) => {
    const b = el("button");
    b.append(el("span", "k", LETTERS[pos]), el("span", "x", q.o[oi]));
    if(prac && answered) b.className = oi === q.a ? "hit" : pos === it.pick ? "miss" : "dim";
    else if(!prac && pos === it.pick) b.className = "sel";
    b.setAttribute("aria-pressed", pos === it.pick);
    b.onclick = () => qChoose(pos);
    box.appendChild(b);
  });
  const reveal = prac && answered;
  $("qAns").hidden = !reveal;
  if(reveal){
    const right = isRight(it);
    $("qVerdict").className = "verdict" + (right ? "" : " no");
    $("qVerdictTxt").textContent = right ? "Correct" : "Not quite. The answer is " + LETTERS[it.order.indexOf(q.a)] + ".";
    $("qExpl").textContent = q.x;
    renderRel($("qRel"), q.r);
  }
  $("qPrev").disabled = qs.i === 0;
  const main = $("qMain");
  const label = prac ? (!answered ? "Skip" : last ? "See results" : "Next question")
                     : (last ? "Finish exam" : answered ? "Next" : "Skip");
  main.querySelector(".l").textContent = label;
  main.querySelector(".k").textContent = (!answered && prac) ? "→" : "enter";
  main.classList.toggle("solid", answered);
  if(resetScroll) $("qStage").scrollTop = 0;
}
function qChoose(pos){
  if(!qs || qs.end) return;
  const it = cur(), q = QBY.get(it.id);
  if(qs.mode === "practice"){
    if(it.pick !== null) return;
    it.pick = pos; recQ(q.id, isRight(it));
    renderQ(false);
    requestAnimationFrame(() => { try{ $("qAns").scrollIntoView({block:"nearest", behavior: reduceMotion ? "auto" : "smooth"}); }catch(e){} });
  } else { it.pick = pos; renderQ(false); }
}
function qNext(){ if(!qs) return; if(qs.i < qs.items.length - 1){ qs.i++; renderQ(true); } else finishQ(); }
function qBack(){ if(qs && qs.i > 0){ qs.i--; renderQ(true); } }
$("qMain").onclick = qNext;
$("qPrev").onclick = qBack;
$("qEnd").onclick = () => {
  if(qs.mode === "practice" && !qs.items.some(x => x.pick !== null)){ qs = null; showQ("setup"); return; }
  finishQ();
};
function finishQ(){
  if(!qs.end){
    if(qs.mode === "exam") qs.items.forEach(it => { if(it.pick !== null) recQ(it.id, isRight(it)); });
    qs.end = Date.now();
  }
  resFilter = "missed";
  showQ("res"); renderRes();
  $("qRes").scrollTop = 0;
}
function renderRel(box, keys){
  box.innerHTML = "";
  box.hidden = !keys || !keys.length;
  if(box.hidden) return;
  box.appendChild(el("span", "l", "glossary"));
  keys.forEach(k => { const c = CARDS.get(k); if(!c) return; const b = el("button", null, c.term); b.onclick = () => peek(k); box.appendChild(b); });
}
function renderRes(){
  const prac = qs.mode === "practice";
  const rows = qs.items.map(it => ({it, q:QBY.get(it.id), ans:it.pick !== null, ok:isRight(it)}));
  const counted = prac ? rows.filter(r => r.ans) : rows;
  const ok = counted.filter(r => r.ok).length, tot = counted.length;
  const skipped = rows.filter(r => !r.ans).length;
  const sc = $("rScore"); sc.textContent = ok; sc.appendChild(el("small", null, "/" + tot));
  $("rPct").textContent = pct(ok, tot) + "% correct";
  $("rMeta").textContent = (prac ? "Practice" : "Exam") + " · " + fmtTime(qs.end - qs.start) + (skipped ? " · " + skipped + " skipped" : "");
  const missed = rows.filter(r => !r.ok);
  $("rRetry").hidden = !missed.length;
  $("rRetryN").textContent = missed.length;
  $("rRetry").onclick = () => startQuiz("practice", shuffle(missed.map(r => r.q)));
  const tbox = $("rTopics"); tbox.innerHTML = "";
  const bySub = new Map();
  counted.forEach(r => { const s = bySub.get(r.q.s) || {n:0, ok:0}; s.n++; if(r.ok) s.ok++; bySub.set(r.q.s, s); });
  [...bySub.entries()].sort((a,b) => a[1].ok/a[1].n - b[1].ok/b[1].n).forEach(([i,s]) => {
    const b = el("button", "trow");
    const bar = el("span", "bar"); setBar(bar, [[s.ok,"ok"],[s.n - s.ok,"bad"]], s.n);
    b.append(el("span", "nm", SUBS[i].s), el("span", "n", SUBS[i].tn), bar, el("span", "pc", s.ok + "/" + s.n));
    b.title = "Practise " + SUBS[i].s;
    b.onclick = () => practiceSubs([i]);
    tbox.appendChild(b);
  });
  segSet($("rFilter"), resFilter, "v");
  const list = $("rList"); list.innerHTML = "";
  const shown = resFilter === "all" ? rows : missed;
  if(!shown.length) list.appendChild(el("p", "note", "Nothing missed. Every question in this round was answered correctly."));
  shown.forEach(r => {
    const q = r.q, card = el("div", "rv" + (r.ok ? "" : r.ans ? " bad" : " skip"));
    const h = el("h4"); h.append(el("span", null, "Q" + q.id), document.createTextNode(q.q)); card.appendChild(h);
    if(q.code){ const p = el("pre", "code"); p.append(el("span", "sh", q.sh), el("code", null, q.code)); card.appendChild(p); }
    if(!r.ok){
      const y = el("p", "ln y"); y.append(el("b", null, "yours"), el("span", null, r.ans ? q.o[r.it.order[r.it.pick]] : "skipped")); card.appendChild(y);
    }
    const c = el("p", "ln c"); c.append(el("b", null, "answer"), el("span", null, q.o[q.a])); card.appendChild(c);
    card.appendChild(el("p", "expl", q.x));
    const rel = el("div", "rel"); renderRel(rel, q.r); card.appendChild(rel);
    list.appendChild(card);
  });
}
$("rFilter").onclick = e => { const b = e.target.closest("button"); if(!b) return; resFilter = b.dataset.v; renderRes(); };
$("rNew").onclick = () => { qs = null; showQ("setup"); $("qSetup").scrollTop = 0; };
$("rHome").onclick = () => { qs = null; showQ("setup"); go("overview"); };

/* peek at a glossary card from a quiz question */
let peekKey = null;
function peek(k){
  const c = CARDS.get(k); if(!c) return;
  peekKey = k;
  $("pTerm").textContent = c.term;
  $("pFull").textContent = c.full || ""; $("pFull").hidden = !c.full;
  $("pDef").textContent = c.def;
  $("pWhy").hidden = !c.why;
  $("pWhyLab").textContent = whyLabel(c); $("pWhyTxt").textContent = c.why;
  const src = imgFor(k);
  $("pShotBtn").hidden = !src;
  if(src){ $("pShot").dataset.k = k; $("pShot").src = src; $("pShot").alt = "Illustration for " + c.term; }
  show("sh-peek");
}
$("pShotBtn").onclick = () => openViewer($("pShot").src, $("pShot").alt);
$("pOpen").onclick = () => { hide(true); const c = CARDS.get(peekKey); if(c) jumpTo(c); };

/* =====================================================================
   GLOSSARY (spaced repetition, ported from the original glossary app)
   ===================================================================== */
const LABELS = {security:"Security", itinfra:"IT infrastructure", security_roles:"Security roles", IT_roles:"IT roles"};
const SHORT  = {security:"Security", itinfra:"IT infra", security_roles:"Sec roles", IT_roles:"IT roles"};
const human = id => String(id).replace(/[_-]+/g, " ").replace(/^./, m => m.toUpperCase());
const deckName  = id => LABELS[id] || human(id);
const deckShort = id => SHORT[id]  || human(id);
const deckIdx = {}; DECK.decks.forEach((d,i) => { deckIdx[d.id] = i; });
const byDeck = (a,b) => (deckIdx[a.deck] ?? 99) - (deckIdx[b.deck] ?? 99);
const whyLabel = c => /roles$/i.test(c.deck) ? "where it fits" : "why it matters in a SOC";

function grec(k){ if(!gstate[k]) gstate[k] = {ef:2.5, reps:0, ivl:0, due:0}; return gstate[k]; }
function grade(k, g){
  const c = grec(k);
  if(g === "again"){ c.reps = 0; c.ivl = 0; c.ef = Math.max(1.3, c.ef - 0.2); c.due = Date.now(); }
  else if(g === "good"){ c.ivl = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.round(c.ivl * c.ef); c.reps++; c.due = Date.now() + c.ivl*DAY; }
  else { c.ef = Math.min(3.2, c.ef + 0.1); c.ivl = c.reps === 0 ? 3 : Math.round(c.ivl * c.ef * 1.25); c.reps++; c.due = Date.now() + c.ivl*DAY; }
  saveG();
}
function stage(c){ const s = gstate[keyOf(c)]; if(!s) return 0; if(!s.reps) return 1; return s.ivl >= 21 ? 3 : 2; }
function inScope(c){
  if(cfg.deck !== "all" && c.deck !== cfg.deck) return false;
  if(cfg.group !== "all" && c.group !== cfg.group) return false;
  return true;
}
const scoped = () => DECK.cards.filter(inScope);
function groupsFor(deck){ return [...new Set(DECK.cards.filter(c => deck === "all" || c.deck === deck).map(c => c.group).filter(Boolean))].sort(); }
let rnd = Math.random();
function hash(s){ let h = 2166136261; for(let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h>>>0) % 100000) / 100000; }
function ordered(){
  const l = scoped();
  if(cfg.order === "alpha") return l.sort((a,b) => a.term.toLowerCase().localeCompare(b.term.toLowerCase()));
  if(cfg.order === "random") return l.sort((a,b) => hash(keyOf(a) + rnd) - hash(keyOf(b) + rnd));
  return l.sort((a,b) => a.deck === b.deck ? a.rank - b.rank : byDeck(a,b));
}

let gmode = "study", gStarted = false, revealed = false, picked = null, opts = null;
let queue = [], hist = [], hp = -1, current = null, flip = [], fi = 0;
function buildQueue(){
  const now = Date.now(), due = [], fresh = [];
  scoped().forEach(c => { const s = gstate[keyOf(c)]; if(!s) fresh.push(c); else if(s.due <= now) due.push(c); });
  fresh.sort((a,b) => a.deck === b.deck ? a.rank - b.rank : byDeck(a,b));
  queue = shuffle(shuffle(due).concat(fresh.slice(0, cfg.limit)));
  hist = []; hp = -1;
}
function startStudy(){ buildQueue(); pullNext(); }
function goTo(c){ hist = hist.slice(0, hp + 1); hist.push(c); hp = hist.length - 1; current = c; revealed = false; picked = null; opts = null; renderG(); }
function pullNext(){ const c = queue.length ? queue.shift() : null; if(!c){ current = null; revealed = false; renderG(); return; } goTo(c); }
function startFlip(){
  flip = ordered();
  if(!flip.length){ current = null; renderG(); return; }
  fi = Math.min(fi, flip.length - 1);
  current = flip[fi]; revealed = false; picked = null; opts = null; renderG();
}
function flipTo(i){ if(!flip.length) return; fi = (i + flip.length) % flip.length; current = flip[fi]; revealed = false; picked = null; opts = null; renderG(); }
function makeOptions(c){
  const same  = DECK.cards.filter(x => x !== c && x.deck === c.deck && x.group === c.group && x.def);
  const other = DECK.cards.filter(x => x !== c && x.deck === c.deck && x.group !== c.group && x.def);
  const wide  = DECK.cards.filter(x => x !== c && x.deck !== c.deck && x.def);
  const pick = shuffle(same.slice()).slice(0, 3);
  const spill = shuffle(other.slice()).concat(shuffle(wide.slice()));
  while(pick.length < 3 && spill.length) pick.push(spill.shift());
  return shuffle([c].concat(pick));
}
function renderG(){
  const has = !!current;
  $("gCard").hidden = !has; $("gDone").hidden = has;
  if(!has){ renderDone(); renderChrome(); return; }
  const c = current;
  $("gTerm").textContent = c.term;
  const showFull = revealed && c.full;
  $("gFull").hidden = !showFull; if(showFull) $("gFull").textContent = c.full;
  const mcq = gmode === "study" && cfg.prompt === "mcq" && !revealed;
  $("gChoices").hidden = !mcq;
  if(mcq){ if(!opts) opts = makeOptions(c); renderChoices(); }
  $("gAns").hidden = !revealed;
  if(revealed){
    const v = $("gVerdict"); v.hidden = !picked;
    if(picked){
      const right = picked === c;
      v.className = "verdict" + (right ? "" : " no");
      $("gVerdictTxt").textContent = right ? "Correct" : "You picked the definition of " + picked.term;
    }
    $("gDef").textContent = c.def || "";
    $("gWhy").hidden = !c.why;
    if(c.why){ $("gWhyLab").textContent = whyLabel(c); $("gWhyTxt").textContent = c.why; }
    const k = keyOf(c), src = imgFor(k), img = $("gShot");
    $("gShotBtn").hidden = !src;
    if(src && img.dataset.k !== k){ img.dataset.k = k; img.src = src; img.alt = "Illustration for " + c.term; }
    $("gFoot").textContent = deckShort(c.deck) + " / " + c.group + " / " + c.rank;
  } else {
    /* warm the picture while the learner is still thinking, so it is there the moment they reveal */
    const src = imgFor(keyOf(c)); if(src){ const pre = new Image(); pre.decoding = "async"; pre.src = src; }
  }
  renderAct(); renderChrome();
  $("gStage").scrollTop = 0;
}
function renderChoices(){
  const box = $("gChoices"); box.innerHTML = "";
  opts.forEach((o,i) => {
    const b = el("button");
    b.append(el("span", "k", String(i + 1)), el("span", "x", o.def));
    if(picked){ b.className = o === current ? "hit" : o === picked ? "miss" : "dim"; }
    b.onclick = () => choose(o);
    box.appendChild(b);
  });
}
function choose(o){ if(picked) return; picked = o; revealed = true; renderG(); }
function renderAct(){
  const act = $("gAct"); act.innerHTML = "";
  const add = (cls, label, key, fn) => {
    const b = el("button", cls || null);
    b.append(el("span", "l", label), el("span", "k", key));
    b.onclick = fn; act.appendChild(b);
  };
  if(!current) return;
  if(!revealed){ add("solid", cfg.prompt === "mcq" && gmode === "study" ? "Reveal" : "Show answer", "space", reveal); return; }
  if(gmode === "flip"){ add("", "Hide", "space", () => { revealed = false; renderG(); }); return; }
  const wrong = picked && picked !== current;
  add("again" + (wrong ? " nudge" : ""), "Again", "1", () => answer("again"));
  add("good", "Got it", "2", () => answer("good"));
  add("easy", "Easy", "3", () => answer("easy"));
}
function reveal(){ revealed = true; renderG(); }
function answer(g){
  const c = current;
  grade(keyOf(c), g);
  if(g === "again") queue.push(c);
  if(hp < hist.length - 1){ hp++; current = hist[hp]; revealed = false; picked = null; opts = null; renderG(); }
  else pullNext();
}
function renderDone(){
  const sc = scoped(), left = sc.filter(c => !gstate[keyOf(c)]).length;
  if(!sc.length){ $("gDoneTitle").textContent = "Nothing selected"; $("gDoneText").textContent = "This deck and category pair has no terms. Widen it from the button at the top left."; }
  else if(gmode === "flip"){ $("gDoneTitle").textContent = "Nothing selected"; $("gDoneText").textContent = "Widen the deck or category from the button at the top left."; }
  else if(left){ $("gDoneTitle").textContent = "Session clear"; $("gDoneText").textContent = plural(left, "term") + " in this selection " + (left === 1 ? "is" : "are") + " still untouched."; }
  else { $("gDoneTitle").textContent = "All caught up"; $("gDoneText").textContent = "Everything here is scheduled for a later day. Switch to Flip to read through it, or widen the selection."; }
  $("gDoneMore").hidden = !left;
}
$("gDoneMore").onclick = () => startStudy();
$("gDoneFlip").onclick = () => setMode("flip");
function renderChrome(){
  $("scopeDeck").textContent = cfg.deck === "all" ? "All" : deckShort(cfg.deck);
  $("scopeCat").textContent = cfg.group === "all" ? "all categories" : cfg.group;
  const sc = scoped(), n = sc.length || 1;
  let a = 0, b = 0, c3 = 0;
  sc.forEach(c => { const s = stage(c); if(s === 1) a++; else if(s === 2) b++; else if(s === 3) c3++; });
  const m = $("gMeter").children;
  m[0].style.width = (a/n*100) + "%"; m[1].style.width = (b/n*100) + "%"; m[2].style.width = (c3/n*100) + "%";
  if(gmode === "study") $("gridBtn").textContent = current ? (queue.length + 1) + " left" : (b + c3) + "/" + sc.length;
  else $("gridBtn").textContent = flip.length ? (fi + 1) + "/" + flip.length : "0/0";
  $("gPrev").disabled = !canPrev(); $("gNext").disabled = !canNext();
  if(openSheet === "sh-grid") paintRacks();
}
function canPrev(){ return gmode === "flip" ? flip.length > 1 : hp > 0; }
function canNext(){ if(gmode === "flip") return flip.length > 1; if(!current) return false; return hp < hist.length - 1 || queue.length > 0; }
$("gPrev").onclick = () => {
  if(gmode === "flip") return flipTo(fi - 1);
  if(hp > 0){ hp--; current = hist[hp]; revealed = false; picked = null; opts = null; renderG(); }
};
$("gNext").onclick = () => {
  if(gmode === "flip") return flipTo(fi + 1);
  if(hp < hist.length - 1){ hp++; current = hist[hp]; revealed = false; picked = null; opts = null; renderG(); }
  else if(current && queue.length){ queue.push(current); pullNext(); }
};
function setMode(m){
  gmode = m; gStarted = true;
  $("mStudy").setAttribute("aria-pressed", m === "study");
  $("mFlip").setAttribute("aria-pressed", m === "flip");
  if(m === "study") startStudy(); else startFlip();
}
$("mStudy").onclick = () => setMode("study");
$("mFlip").onclick = () => setMode("flip");
$("scopeBtn").onclick = () => { paintScope(); show("sh-scope"); };
$("gridBtn").onclick = () => { paintRacks(); show("sh-grid"); };
$("gShotBtn").onclick = () => { if(current) openViewer(imgFor(keyOf(current)), "Illustration for " + current.term); };

function paintScope(){
  const ds = $("deckSeg"); ds.innerHTML = "";
  ds.className = "seg asrows";
  const mk = (id, label, count) => {
    const b = el("button"); b.dataset.d = id;
    b.append(el("span", "l", label), el("span", "n", String(count)));
    b.setAttribute("aria-pressed", cfg.deck === id);
    b.onclick = () => { cfg.deck = id; if(cfg.group !== "all" && !groupsFor(id).includes(cfg.group)) cfg.group = "all"; saveCfg(); paintScope(); restart(); };
    ds.appendChild(b);
  };
  mk("all", "Everything", DECK.cards.length);
  DECK.decks.forEach(d => mk(d.id, deckName(d.id), DECK.cards.filter(c => c.deck === d.id).length));
  segSet($("orderSeg"), cfg.order, "o");
  const rows = $("catRows"); rows.innerHTML = "";
  const row = (g, label) => {
    const list = DECK.cards.filter(c => (cfg.deck === "all" || c.deck === cfg.deck) && (g === "all" || c.group === g));
    const b = el("button"); b.setAttribute("aria-pressed", cfg.group === g);
    let s1 = 0, s2 = 0, s3 = 0;
    list.forEach(c => { const s = stage(c); if(s === 1) s1++; else if(s === 2) s2++; else if(s === 3) s3++; });
    const bar = el("span", "bar"); setBar(bar, [[s1,"g1"],[s2,"g2"],[s3,"g3"]], list.length);
    b.append(el("span", "nm", label), bar, el("span", "n", String(list.length)));
    b.onclick = () => { cfg.group = g; saveCfg(); paintScope(); restart(); };
    rows.appendChild(b);
  };
  row("all", "All categories");
  groupsFor(cfg.deck).forEach(g => row(g, g));
}
$("orderSeg").onclick = e => {
  const b = e.target.closest("button"); if(!b) return;
  cfg.order = b.dataset.o; if(cfg.order === "random") rnd = Math.random();
  saveCfg(); segSet($("orderSeg"), cfg.order, "o");
  if(gmode === "flip") startFlip(); else renderChrome();
};
function restart(){ if(gmode === "study") startStudy(); else { fi = 0; startFlip(); } }
$("find").oninput = () => {
  const q = $("find").value.trim().toLowerCase(), box = $("hits");
  $("scopePicker").hidden = !!q; box.hidden = !q; box.innerHTML = "";
  if(!q) return;
  const found = DECK.cards.filter(c => c.term.toLowerCase().includes(q) || (c.full || "").toLowerCase().includes(q) || (c.def || "").toLowerCase().includes(q));
  if(!found.length){ box.appendChild(el("p", "note", "No card matches “" + $("find").value.trim() + "”.")); return; }
  found.slice(0, 40).forEach(c => {
    const b = el("button"), d = el("span", "dot"), s = stage(c);
    if(s) d.classList.add("s" + s);
    b.append(d, el("span", "t", c.term), el("span", "d", c.full || c.def));
    b.onclick = () => { hide(true); jumpTo(c); };
    box.appendChild(b);
  });
};
function jumpTo(c){
  $("find").value = ""; $("find").oninput();
  if(cfg.deck !== "all" && c.deck !== cfg.deck) cfg.deck = "all";
  if(cfg.group !== "all" && c.group !== cfg.group) cfg.group = "all";
  saveCfg();
  gmode = "flip"; gStarted = true;
  $("mStudy").setAttribute("aria-pressed", false); $("mFlip").setAttribute("aria-pressed", true);
  flip = ordered();
  const i = flip.findIndex(x => keyOf(x) === keyOf(c));
  if(view !== "glossary") go("glossary");
  flipTo(i < 0 ? 0 : i);
  revealed = true; renderG();
}
const cellMap = new Map();
function paintRacks(){
  const host = $("racks");
  if(!cellMap.size){
    DECK.decks.forEach(d => {
      const cards = DECK.cards.filter(c => c.deck === d.id).sort((a,b) => a.rank - b.rank);
      if(!cards.length) return;
      const wrap = el("div", "rack"), h = el("h3");
      h.append(el("span", null, deckName(d.id)), el("span"));
      wrap.appendChild(h);
      const ports = el("div", "ports");
      cards.forEach(c => {
        const b = el("button", "port"); b.title = c.rank + ". " + c.term; b.setAttribute("aria-label", c.term);
        b.onclick = () => { hide(true); jumpTo(c); };
        ports.appendChild(b); cellMap.set(keyOf(c), b);
      });
      wrap.appendChild(ports); wrap._head = h.lastChild; wrap._cards = cards;
      host.appendChild(wrap);
    });
  }
  let tot = 0, seen = 0;
  DECK.cards.forEach(c => {
    const b = cellMap.get(keyOf(c)); if(!b) return;
    const s = stage(c);
    b.className = "port" + (s ? " s" + s : "") + (inScope(c) ? "" : " out") + (current && keyOf(current) === keyOf(c) ? " now" : "");
    tot++; if(s >= 2) seen++;
  });
  host.querySelectorAll(".rack").forEach(w => { w._head.textContent = w._cards.filter(c => stage(c) >= 2).length + " of " + w._cards.length; });
  $("gridTitle").textContent = seen + " of " + tot + " known";
}

/* a picture that fails to load (offline and not cached yet) hides its button instead of showing a broken image */
[["gShot","gShotBtn"],["pShot","pShotBtn"]].forEach(([i,b]) => { $(i).onerror = () => { if($(i).dataset.k) badImg.add($(i).dataset.k); $(b).hidden = true; }; });

/* ---------- image viewer ---------- */
let viewerFocus = null;
function openViewer(src, alt){
  if(!src) return;
  const v = $("viewer"), wasOn = v.classList.contains("on");
  $("viewerImg").src = src; $("viewerImg").alt = alt || "";
  if(wasOn) return;
  viewerFocus = document.activeElement;
  v.classList.add("on"); pushLayer("viewer"); syncInert();
  setTimeout(() => $("viewerClose").focus({preventScroll:true}), 30);
}
function closeViewer(fromPop){
  const v = $("viewer"); if(!v.classList.contains("on")) return;
  v.classList.remove("on"); syncInert();
  if(!fromPop) dropLayer("viewer");
  if(viewerFocus && viewerFocus.focus) try{ viewerFocus.focus({preventScroll:true}); }catch(e){}
}
$("viewer").onclick = () => closeViewer();

/* =====================================================================
   OVERVIEW
   ===================================================================== */
function topicRow(name, n, parts, right, extra){
  const b = el("button", "trow");
  const bar = el("span", "bar"); setBar(bar, parts, n);
  b.append(el("span", "nm", name), el("span", "n", extra != null ? extra : String(n)), bar, el("span", "pc", right));
  return b;
}
function renderHome(){
  $("hCountQ").textContent = QUIZ.length; $("hCountG").textContent = DECK.cards.length;
  const s = stats(() => true);
  $("hQSeen").textContent = s.seen; $("hQTotal").textContent = "of " + s.n + " answered";
  $("hQAcc").textContent = s.seen ? pct(s.right, s.seen) + "%" : "–";
  setBar($("hQBar"), [[s.right,"ok"],[s.wrong,"bad"]], s.n);
  const fresh = s.n - s.seen;
  $("hPractice").querySelector(".l").textContent = fresh ? "Practise new questions" : "Practise random questions";
  $("hPractice").querySelector(".k").textContent = Math.min(20, fresh || s.n);
  $("hMistakes").querySelector(".k").textContent = s.wrong; $("hMistakes").disabled = !s.wrong;
  let weak = null;
  SUBS.forEach((_,i) => { const t = stats(q => q.s === i); if(t.seen >= 5){ const a = t.right / t.seen; if(!weak || a < weak.a) weak = {i, a}; } });
  const wb = $("hWeak");
  wb.hidden = !weak || weak.a >= 0.85;
  if(weak && !wb.hidden){
    wb.querySelector(".l").textContent = "Weakest topic: " + SUBS[weak.i].s;
    wb.querySelector(".k").textContent = Math.round(weak.a * 100) + "%";
    wb.onclick = () => practiceSubs([weak.i]);
  }
  let learning = 0, known = 0, secure = 0, due = 0; const now = Date.now();
  DECK.cards.forEach(c => { const st = stage(c); if(st === 1) learning++; else if(st === 2) known++; else if(st === 3) secure++; const r = gstate[keyOf(c)]; if(r && r.due <= now) due++; });
  $("hGKnown").textContent = known + secure; $("hGTotal").textContent = "of " + DECK.cards.length + " known";
  $("hGDue").textContent = due;
  setBar($("hGBar"), [[learning,"g1"],[known,"g2"],[secure,"g3"]], DECK.cards.length);
  const box = $("hTopics"); box.innerHTML = "";
  TOPICS.forEach(t => {
    box.appendChild(el("div", "tgh", t.name));
    t.subs.forEach(i => {
      const st = stats(q => q.s === i);
      const b = topicRow(SUBS[i].s, st.n, [[st.right,"ok"],[st.wrong,"bad"]], st.seen ? pct(st.right, st.seen) + "%" : "–", st.seen + "/" + st.n);
      b.title = "Practise " + SUBS[i].s;
      b.onclick = () => practiceSubs([i]);
      box.appendChild(b);
    });
  });
  const dbox = $("hDecks"); dbox.innerHTML = "";
  DECK.decks.forEach(d => {
    const cs = DECK.cards.filter(c => c.deck === d.id); let a = 0, b2 = 0, c3 = 0;
    cs.forEach(c => { const st = stage(c); if(st === 1) a++; else if(st === 2) b2++; else if(st === 3) c3++; });
    const row = topicRow(deckName(d.id), cs.length, [[a,"g1"],[b2,"g2"],[c3,"g3"]], (b2 + c3) + "/" + cs.length, plural(cs.length, "card"));
    row.onclick = () => { cfg.deck = d.id; cfg.group = "all"; saveCfg(); go("glossary"); setMode("study"); };
    dbox.appendChild(row);
  });
}
$("hPractice").onclick = () => {
  const fresh = shuffle(QUIZ.filter(isNew));
  startQuiz("practice", (fresh.length ? fresh : shuffle(QUIZ.slice())).slice(0, 20));
};
$("hMistakes").onclick = () => startQuiz("practice", shuffle(QUIZ.filter(isMissed)));
$("hExam").onclick = () => startQuiz("exam", shuffle(QUIZ.slice()).slice(0, 30));
$("hBuild").onclick = () => { qs = null; go("quiz"); showQ("setup"); };
$("hStudy").onclick = () => { go("glossary"); setMode("study"); };
$("hBrowse").onclick = () => { cfg.deck = "all"; cfg.group = "all"; saveCfg(); go("glossary"); fi = 0; setMode("flip"); };

/* =====================================================================
   SETTINGS + PROGRESS TRANSFER
   ===================================================================== */
function paintSettings(){
  segSet($("themeSeg"), cfg.theme, "v");
  segSet($("promptSeg"), cfg.prompt, "p");
  segSet($("limitSeg"), cfg.limit, "l");
  paintInstall();
  noteStorage();
}

/* ---------- install to home screen ----------
   Android Chrome fires beforeinstallprompt, so we can show a real Install button.
   iPhone/iPad never does: there it is Share > Add to Home Screen, so we explain that instead. */
let installEvt = null;
const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if(openSheet === "sh-set") paintInstall(); });
window.addEventListener("appinstalled", () => { installEvt = null; if(openSheet === "sh-set") paintInstall(); });
function paintInstall(){
  const b = $("installBtn"), n = $("installNote");
  b.hidden = true;
  if(standalone()) n.textContent = "Installed. It opens full screen and works without internet. Progress stays on this device.";
  else if(location.protocol === "file:") n.textContent = "Opened as a file, so it cannot be installed. To use it on a phone, open it from its web address (for example a GitHub Pages link).";
  else if(installEvt){ b.hidden = false; n.textContent = "Adds an icon to your home screen. It then opens full screen and works without internet."; }
  else if(isIOS()) n.textContent = "On iPhone or iPad, tap Share (the square with an arrow), then “Add to Home Screen”. Do this soon: Safari can erase the progress of a site you have not opened for 7 days, but not of a home-screen app. The home-screen app keeps its own progress, separate from Safari, so use Export and Import to move it across.";
  else n.textContent = "In Chrome on Android, open the ⋮ menu and choose “Add to Home screen” or “Install app”. On a computer, use the install icon in the address bar.";
}
$("installBtn").onclick = async () => {
  if(!installEvt) return;
  const e = installEvt; installEvt = null;
  try{ e.prompt(); await e.userChoice; }catch(_){}
  paintInstall();
};
$("menuBtn").onclick = () => { paintSettings(); $("exportBox").hidden = true; $("importBox").hidden = true; show("sh-set"); };
$("themeSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.theme = b.dataset.v; saveCfg(); applyTheme(); paintSettings(); };
$("promptSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.prompt = b.dataset.p; saveCfg(); paintSettings(); if(gStarted) renderG(); };
$("limitSeg").onclick = e => { const b = e.target.closest("button"); if(!b) return; cfg.limit = parseInt(b.dataset.l,10); saveCfg(); paintSettings(); if(gStarted && gmode === "study") startStudy(); };
const exportText = () => JSON.stringify({app:"soc-training", version:1, saved:new Date().toISOString(), quiz:qstate, glossary:gstate});
$("exportBtn").onclick = () => { $("importBox").hidden = true; $("exportBox").hidden = false; $("exportTxt").value = exportText(); };
$("importBtn").onclick = () => { $("exportBox").hidden = true; $("importBox").hidden = false; $("importTxt").focus(); };
$("copyBtn").onclick = async () => {
  const t = $("exportTxt"); t.select();
  try{ await navigator.clipboard.writeText(t.value); noteStorage("Copied. Paste it into Import on the other device."); }
  catch(e){ try{ document.execCommand("copy"); noteStorage("Copied."); }catch(_){ noteStorage("Copy was blocked here. Select the text and copy it by hand."); } }
};
$("saveFile").onclick = () => {
  try{
    const blob = new Blob([exportText()], {type:"application/json"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "soc-training-progress-" + new Date().toISOString().slice(0,10) + ".json"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    noteStorage("If no file appeared, use Copy instead.");
  }catch(e){ noteStorage("Downloads are blocked here. Use Copy instead."); }
};
function importData(raw){
  try{
    if(typeof raw !== "string" || raw.length > 2e6) throw 0;           /* real progress is a few KB */
    const d = JSON.parse(raw);
    if(isObj(d) && d.app === "soc-training"){ qstate = cleanQ(d.quiz); gstate = cleanG(d.glossary); }
    else if(isObj(d) && isObj(d.state)){ gstate = cleanG(d.state); }   /* progress file from the old glossary app */
    else throw 0;
    saveQ(); saveG(); cellMap.clear(); $("racks").innerHTML = "";
    if(gStarted) restart();
    renderHome(); if(!$("qSetup").hidden) renderSetup();
    noteStorage("Progress loaded.");
  }catch(e){ noteStorage("That could not be read as progress data. Export it again and paste the whole text."); }
}
$("loadTxt").onclick = () => importData($("importTxt").value);
$("loadFile").onchange = e => { const f = e.target.files[0]; if(!f) return;
  if(f.size > 2e6){ e.target.value = ""; noteStorage("That file is far too big to be progress data."); return; }
  const r = new FileReader(); r.onload = () => importData(r.result); r.readAsText(f); e.target.value = ""; };
function armed(btn, label, fn){
  if(btn.classList.contains("armed")){ btn.classList.remove("armed"); btn.textContent = label; fn(); return; }
  btn.classList.add("armed"); btn.textContent = "Tap again to erase";
  setTimeout(() => { if(btn.classList.contains("armed")){ btn.classList.remove("armed"); btn.textContent = label; } }, 4000);
}
$("resetQ").onclick = () => armed($("resetQ"), "Reset quiz", () => { qstate = {}; saveQ(); qs = null; showQ("setup"); renderHome(); noteStorage("Quiz progress cleared."); });
$("resetG").onclick = () => armed($("resetG"), "Reset glossary", () => { gstate = {}; saveG(); cellMap.clear(); $("racks").innerHTML = ""; if(gStarted) restart(); renderHome(); noteStorage("Glossary progress cleared."); });
function noteStorage(msg){
  const n = $("storageNote");
  n.className = "note" + (storageOK ? "" : " warn");
  n.textContent = (msg ? msg + " " : "") + (storageOK
    ? "Progress is kept in this browser only. Export it to move it to another device."
    : "This browser will not keep progress after you close the page. Export it before you leave.");
}

/* =====================================================================
   KEYBOARD
   ===================================================================== */
document.addEventListener("keydown", e => {
  const t = e.target.tagName;
  if(t === "INPUT" || t === "TEXTAREA" || t === "SELECT"){ if(e.key === "Escape"){ e.target.blur(); hide(); } return; }
  if(e.key === "Escape"){ if($("viewer").classList.contains("on")) closeViewer(); else hide(); return; }
  if(openSheet || $("viewer").classList.contains("on") || e.metaKey || e.ctrlKey || e.altKey) return;
  if(view === "quiz") quizKeys(e); else if(view === "glossary") glossKeys(e);
});
function quizKeys(e){
  if(!qs || $("qRun").hidden) return;
  const k = e.key.toLowerCase();
  let idx = "1234".indexOf(k); if(idx < 0) idx = "abcd".indexOf(k);
  if(k.length === 1 && idx >= 0){ e.preventDefault(); qChoose(idx); return; }
  if(e.key === "Enter" || e.key === " "){ e.preventDefault(); if(cur().pick !== null) qNext(); return; }
  if(e.key === "ArrowRight"){ e.preventDefault(); qNext(); return; }
  if(e.key === "ArrowLeft"){ e.preventDefault(); qBack(); }
}
function glossKeys(e){
  if(e.key === "ArrowLeft"){ if(canPrev()){ e.preventDefault(); $("gPrev").click(); } return; }
  if(e.key === "ArrowRight"){ if(canNext()){ e.preventDefault(); $("gNext").click(); } return; }
  if(e.key === " " || e.key === "Enter"){
    if(!current) return; e.preventDefault();
    if(!revealed) reveal(); else if(gmode === "flip"){ revealed = false; renderG(); }
    return;
  }
  if(e.key === "f"){ setMode(gmode === "study" ? "flip" : "study"); return; }
  if(e.key === "g"){ paintRacks(); show("sh-grid"); return; }
  if(e.key === "/"){ e.preventDefault(); paintScope(); show("sh-scope"); setTimeout(() => $("find").focus(), 220); return; }
  if(!current) return;
  if(!revealed && opts && !$("gChoices").hidden && "1234".includes(e.key)){ const o = opts[parseInt(e.key,10) - 1]; if(o){ e.preventDefault(); choose(o); } return; }
  if(revealed && gmode === "study" && "123".includes(e.key)){ e.preventDefault(); answer({1:"again", 2:"good", 3:"easy"}[e.key]); }
}

/* =====================================================================
   TOUCH
   ===================================================================== */
/* iOS Safari only shows :active press feedback if the page listens for touches */
document.addEventListener("touchstart", () => {}, {passive:true});
/* swipe left / right on a glossary card = next / previous card (same as the arrow buttons) */
(function(){
  const st = $("gStage"); let x0 = null, y0 = 0, t0 = 0;
  st.addEventListener("touchstart", e => {
    const t = e.touches[0];
    /* ignore multi-touch (pinch) and the screen edges, where iOS and Android run their own back gestures */
    if(e.touches.length !== 1 || t.clientX < 24 || t.clientX > innerWidth - 24){ x0 = null; return; }
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
  }, {passive:true});
  st.addEventListener("touchend", e => {
    if(x0 === null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - t0 > 700) return;
    if(dx < 0){ if(canNext()) $("gNext").click(); }
    else if(canPrev()) $("gPrev").click();
  }, {passive:true});
})();
$("viewerClose").onclick = e => { e.stopPropagation(); closeViewer(); };

/* =====================================================================
   OFFLINE
   ===================================================================== */
/* Service workers need http(s): they do nothing when the page is opened as a local file, which is fine. */
if(/^https?:$/.test(location.protocol)){
  if("serviceWorker" in navigator) window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  /* ask the browser not to evict saved progress under storage pressure (granted silently where supported) */
  try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }catch(e){}
}

/* ---------- go ---------- */
applyTheme();
if(cfg.group !== "all" && !groupsFor(cfg.deck).includes(cfg.group)) cfg.group = "all";
noteStorage();
const startView = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : (VIEWS[cfg.view] ? cfg.view : "overview");
go(startView);
