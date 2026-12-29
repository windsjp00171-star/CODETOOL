// 抽獎網址頁（stage.html#…）：資料都在網址裡，打開就能抽，不用先進票券工作室設定。
// 兩種網址：
//   名單直接抽：網址裡有名單，按「抽出」由電腦抽。
//   印好的券（k:"t"）：網址裡有這批券怎麼印的（號碼範圍、跳過的號碼、驗證碼金鑰），
//     從箱子抽出券後把券號打進來，擋掉不在範圍、作廢、重複、驗證碼不符的券。做券和抽獎不同天、不同電腦也能用。
// 給同工用，也可以放進 PowerPoint 的 Web Viewer 增益集。
// 不用 confirm()：放在簡報裡時對話框可能被擋，危險的動作改成「再按一次確認」。
import { $, ls, downloadCSV } from "./util.js";
import { confetti } from "./projector.js";
import { renderGroups, fitShow } from "./showlist.js";
import { unpackStage, stageKey } from "./stagelink.js";
import { seqNumbers, parseRanges, codeOf } from "./codes.js";

const code = location.hash.slice(1);
const rnd = (k) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % k; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let data, KEY, people, prizes, W = [], shown = null, rolling = false;
// 印好的券：T = { nums:[], set:Set, label:Map(號碼→名字), seed, len, verify, voids, basePrizes }
let T = null;

function say(text, bad) {
  const m = $("stageMsg"); m.textContent = text; m.className = bad ? "bad" : ""; m.hidden = false;
  clearTimeout(say.t); say.t = setTimeout(() => (m.hidden = true), bad ? 6000 : 4000);
}
// 存起來的東西：得獎紀錄；印好的券另外存現場改過的獎項、作廢號碼、要不要核對驗證碼
function save() {
  const st = { winners: W };
  if (T) Object.assign(st, { prizes: T.prizesEdited ? prizes.map((p) => [p.name, p.qty]) : null, voids: T.voids, verify: T.verify });
  if (!ls.set(KEY, JSON.stringify(st))) say("⚠ 無法存到瀏覽器，請記得另外記下得獎名單", true);
}
const okCount = (i) => W.filter((w) => w.p === i && w.s === "ok").length;
const curIdx = () => prizes.findIndex((p, i) => okCount(i) < p.qty);
function avail() {
  const left = new Map(); W.forEach((w) => left.set(w.key, (left.get(w.key) || 0) + 1));
  return people.filter((p) => { const n = left.get(p.key) || 0; if (n > 0) { left.set(p.key, n - 1); return false; } return true; });
}
// 印好的券：還可以被抽到的號碼（不是作廢、還沒登記過）
function ticketPool() {
  const voids = parseRanges(T.voids), used = new Set(W.map((w) => w.num));
  return T.nums.filter((n) => !used.has(n) && !voids.some(([a, b]) => +n >= a && +n <= b));
}
const winLabel = (w) => (T ? (T.label.get(w.num) ? `${w.num} ${T.label.get(w.num)}` : w.num) : w.name);

function render() {
  $("showTitle").textContent = data.t || "";
  const ci = curIdx();
  const di = shown ? shown.p : ci;
  const disp = prizes[di];
  $("showPrize").textContent = disp ? disp.name : prizes.length ? "所有獎項都抽完了" : "沒有設定獎項";
  $("showProg").textContent = disp ? `已抽 ${okCount(di)} / ${disp.qty} 名` : "";
  if (!rolling) {
    const big = $("showNum");
    if (T) {
      big.textContent = shown ? shown.num : " ";
      $("showName").textContent = shown ? T.label.get(shown.num) || "" : "";
      $("showCode").textContent = shown ? (T.seed ? `驗證碼 ${codeOf(T.seed, T.len, shown.num)}` : "")
        : ci < 0 ? "" : !ticketPool().length ? "所有的券都登記過了" : "抽出券後，在右下角輸入券號";
    } else {
      big.textContent = shown ? shown.name : " ";
      $("showName").textContent = shown ? shown.info : "";
      $("showCode").textContent = shown || ci < 0 ? "" : !avail().length ? "名單上的人都抽過了" : "按「抽出」，或用簡報筆按下一頁";
    }
  }
  renderGroups($("showList"), prizes.map((p, i) => ({ name: p.name, cur: i === di,
    items: W.filter((w) => w.p === i && w.s === "ok").map(winLabel) })).filter((g) => g.items.length));
  fitShow($("show"));
  $("sbAbsent").disabled = !W.some((w) => w.s === "ok");
}

function celebrate(w) {
  shown = w; const big = $("showNum");
  big.classList.remove("rolling"); render();
  void big.offsetWidth; big.classList.add("pop"); confetti(document.body);
}

// ---------- 名單直接抽 ----------
async function pick() {
  if (rolling || T) return;
  const ci = curIdx();
  if (ci < 0) return say("所有獎項都抽完了");
  let pool = avail();
  if (!pool.length) return say("名單上的人都抽過了", true);
  rolling = true; $("sbPick").disabled = true; shown = null; render();
  const big = $("showNum"); big.classList.remove("pop"); big.classList.add("rolling");
  $("showName").textContent = ""; $("showCode").textContent = "";
  const end = performance.now() + 2200; let delay = 40;
  while (performance.now() < end) { big.textContent = pool[rnd(pool.length)].name; await sleep(delay); delay = Math.min(220, delay * 1.08); }
  pool = avail();
  const p = pool[rnd(pool.length)];
  const w = { p: ci, key: p.key, name: p.name, info: p.info, s: "ok", t: Date.now() };
  W.push(w); save();
  rolling = false; $("sbPick").disabled = false;
  celebrate(w);
}

// ---------- 印好的券：登記抽出的券號 ----------
// 接受「123」、「000123」、「000123-AB7K」、「000123 AB7K」
function register(raw, src) {
  const toks = String(raw || "").trim().toUpperCase().split(/[^0-9A-Z]+/).filter(Boolean);
  const numTok = toks[0] || "", codeTok = toks[1] || "";
  if (!/^\d+$/.test(numTok)) return say("請輸入券上的號碼（數字）", true), false;
  const n = String(parseInt(numTok, 10)).padStart(data.dg, "0");
  if (!T.set.has(n)) return say(`✗ ${n} 不在這批券的號碼裡，請確認是不是這次活動的券`, true), false;
  if (parseRanges(T.voids).some(([a, b]) => +n >= a && +n <= b)) return say(`✗ ${n} 登記為未發出／作廢，不能得獎`, true), false;
  const prev = W.find((w) => w.num === n);
  if (prev) return say(`✗ ${n} 已經登記過（${prizes[prev.p]?.name || ""}${prev.s === "ok" ? "" : "，不在現場"}），請放回並重抽`, true), false;
  const ci = curIdx();
  if (ci < 0) return say("所有獎項都抽完了", true), false;
  if (T.seed && T.verify && src !== "random") {
    if (!codeTok) return say(`請連驗證碼一起輸入，例如「${n} ${"A".repeat(T.len)}」`, true), false;
    if (codeTok !== codeOf(T.seed, T.len, n)) return say(`✗ ${n} 的驗證碼不符（輸入 ${codeTok}）。可能打錯，或是偽造的券，請人工確認`, true), false;
  }
  const w = { p: ci, num: n, s: "ok", t: Date.now(), src };
  W.push(w); save();
  const left = prizes[ci].qty - okCount(ci);
  say(`✓ ${prizes[ci].name}：${n}${T.label.get(n) ? `（${T.label.get(n)}）` : ""}${left > 0 ? `，還剩 ${left} 名` : "，這個獎抽滿了"}`);
  celebrate(w);
  return true;
}
async function randomTicket() {
  if (rolling) return;
  if (curIdx() < 0) return say("所有獎項都抽完了");
  const pool = ticketPool();
  if (!pool.length) return say("所有的券都登記過了", true);
  rolling = true; shown = null; render();
  const big = $("showNum"); big.classList.remove("pop"); big.classList.add("rolling");
  $("showName").textContent = ""; $("showCode").textContent = "";
  const end = performance.now() + 2200; let delay = 40;
  while (performance.now() < end) { big.textContent = pool[rnd(pool.length)]; await sleep(delay); delay = Math.min(220, delay * 1.08); }
  rolling = false;
  const now = ticketPool(); register(now[rnd(now.length)], "random");
}
function openSetup() {
  $("sbMore").open = false;
  $("setupPrizes").value = prizes.map((p) => `${p.name} ${p.qty}`).join("\n");
  $("setupVoids").value = T.voids;
  $("setupVerifyRow").hidden = !T.seed; $("setupVerify").checked = T.verify;
  try { $("setupDlg").showModal(); } catch (e) { $("setupDlg").setAttribute("open", ""); }
}
function saveSetup() {
  const lines = $("setupPrizes").value.split("\n").map((l) => l.trim()).filter(Boolean);
  const next = lines.map((l) => {
    const m = l.match(/^(.*?)[\s,，、:：xX×*]*(\d+)\s*(名|位|個|份)?$/);
    return m && m[1].trim() ? { name: m[1].trim(), qty: Math.max(1, +m[2]) } : { name: l, qty: 1 };
  });
  if (!next.length) return say("至少要有一個獎項", true), false;
  // 已經有人得獎的獎項不能被刪掉，不然得獎紀錄會對不上
  const maxUsed = W.reduce((m, w) => Math.max(m, w.p), -1);
  if (next.length <= maxUsed) return say(`第 ${maxUsed + 1} 個獎項已經有人得獎，不能刪掉`, true), false;
  prizes = next; T.prizesEdited = true;
  T.voids = $("setupVoids").value.trim();
  if (T.seed) T.verify = $("setupVerify").checked;
  save(); render(); say("已儲存");
  return true;
}

// 危險的按鈕：第一次按變成「再按一次確認」，3 秒內再按才算
function twoStep(btn, label, run) {
  const orig = btn.textContent; let armed = false, t = null;
  btn.addEventListener("click", () => {
    if (!armed) { armed = true; btn.textContent = label; btn.classList.add("armed"); t = setTimeout(() => { armed = false; btn.textContent = orig; btn.classList.remove("armed"); }, 3000); return; }
    clearTimeout(t); armed = false; btn.textContent = orig; btn.classList.remove("armed"); run();
  });
}

function initTicket(saved) {
  const dg = Math.min(12, Math.max(1, Math.floor(data.dg)));
  data.dg = dg;
  const label = new Map();
  let nums;
  if (Array.isArray(data.L)) {
    nums = data.L.map((_, i) => String(data.s + i).padStart(dg, "0"));
    data.L.forEach((name, i) => { if (name) label.set(nums[i], String(name)); });
  } else nums = seqNumbers(data.s, data.e, dg, data.xd, data.xl);
  const [seed, len] = Array.isArray(data.c) ? data.c : [];
  T = { nums, set: new Set(nums), label, seed: seed ? String(seed) : "", len: Math.min(8, Math.max(3, Math.floor(len) || 4)),
    verify: saved.verify != null ? !!saved.verify : !!data.vf, voids: saved.voids != null ? String(saved.voids) : String(data.x || ""), prizesEdited: false };
  if (Array.isArray(saved.prizes) && saved.prizes.length) {
    prizes = saved.prizes.map(([name, qty]) => ({ name: String(name || "獎項"), qty: Math.max(1, Math.floor(Number(qty) || 1)) }));
    T.prizesEdited = true;
  }
  document.body.classList.add("ticket");
  $("sbPick").hidden = true; $("sbEntry").hidden = false; $("sbRandom").hidden = false; $("sbSetup").hidden = false;
  $("sbAbsent").textContent = "上一位未到場"; $("sbAbsent").title = "上一位未到場：這張券作廢，名額空出來再抽一張";
  $("showNum").classList.remove("is-name"); $("showList").classList.remove("is-name");
  $("sbEntry").addEventListener("submit", (e) => {
    e.preventDefault();
    if (register($("sbNum").value, "draw")) $("sbNum").value = "";
    $("sbNum").focus(); $("sbNum").select();
  });
  $("sbRandom").onclick = () => { $("sbMore").open = false; randomTicket(); };
  $("sbSetup").onclick = openSetup;
  $("setupCancel").onclick = () => $("setupDlg").close();
  $("setupForm").addEventListener("submit", (e) => { if (!saveSetup()) e.preventDefault(); });
  setTimeout(() => $("sbNum").focus(), 0);
}

async function start() {
  try { data = await unpackStage(code); }
  catch (e) {
    $("showPrize").textContent = "這個抽獎網址不完整";
    $("showCode").textContent = /^這個/.test(e.message || "") ? e.message : "可能只複製到一半。請回票券工作室重新按「複製網址」，整串都要貼上";
    $("stageBar").hidden = true; return;
  }
  document.title = (data.t ? data.t + "｜" : "") + "抽獎";
  KEY = stageKey(code);
  prizes = data.p.map(([name, qty]) => ({ name: String(name || "獎項"), qty: Math.max(1, Math.floor(Number(qty) || 1)) }));
  let saved = {};
  try { saved = JSON.parse(ls.get(KEY) || "{}") || {}; if (Array.isArray(saved.winners)) W = saved.winners; } catch (e) { /* 沒有紀錄 */ }
  if (data.k === "t") initTicket(saved);
  else {
    const m = Math.max(0, Math.floor(Number(data.m) || 0));
    people = data.r.map((r) => {
      const name = String(r[m] || r.find(Boolean) || "");
      return { key: r.join("\t"), name, info: r.filter((v, i) => i !== m && v).join("・") };
    }).filter((p) => p.name);
  }
  render();
  if (W.length) say(`接續上次的結果（已抽 ${W.filter((w) => w.s === "ok").length} 位）`);

  $("sbPick").onclick = pick;
  twoStep($("sbAbsent"), T ? "確定未到場？再按一次" : "確定不在現場？再按一次", () => {
    const w = [...W].reverse().find((x) => x.s === "ok"); if (!w) return;
    w.s = "absent"; shown = null; save(); render();
    say(`${T ? w.num : w.name} ${T ? "未到場" : "不在現場"}，請再抽一位「${prizes[w.p]?.name || ""}」`);
  });
  twoStep($("sbReset"), "會清掉所有結果，再按一次", () => { W = []; shown = null; save(); render(); $("sbMore").open = false; say("已清除，可以重新抽"); });
  $("sbCsv").onclick = () => {
    if (!W.length) return say("還沒有人被抽中", true);
    const when = (w) => new Date(w.t).toLocaleString("zh-TW", { hour12: false });
    const rows = T
      ? [["順序", "獎項", "號碼", "姓名", "時間", "方式", "狀態"], ...W.map((w, i) => [i + 1, prizes[w.p]?.name || "", `="${w.num}"`, T.label.get(w.num) || "", when(w), w.src === "random" ? "電腦抽" : "實體抽", w.s === "ok" ? "有效" : "未到場"])]
      : [["順序", "獎項", "得獎者", "其他資料", "時間", "狀態"], ...W.map((w, i) => [i + 1, prizes[w.p]?.name || "", w.name, w.info, when(w), w.s === "ok" ? "有效" : "不在現場"])];
    downloadCSV(rows, `得獎名單_${new Date().toISOString().slice(0, 10)}.csv`);
  };
  $("sbFull").onclick = () => { $("sbMore").open = false; if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => say("這裡不能全螢幕", true)); };
  // 簡報筆：下一頁＝抽出（只有名單直接抽；印好的券要打券號，簡報筆不會誤觸）。
  // 按鈕上按 Space／Enter 交給按鈕自己處理，免得一次觸發兩個動作
  document.addEventListener("keydown", (e) => {
    if (T || !["PageDown", "ArrowRight", "ArrowDown", " ", "Enter"].includes(e.key) || e.repeat) return;
    if ((e.key === " " || e.key === "Enter") && /BUTTON|SUMMARY/.test(e.target.tagName)) return;
    e.preventDefault(); pick();
  });
  // 按完按鈕把焦點還給頁面，簡報筆的鍵才不會被按鈕吃掉（印好的券：還給輸入框）
  $("stageBar").addEventListener("click", (e) => {
    if (e.target.tagName !== "BUTTON" || e.target.type === "submit") return;
    setTimeout(() => { e.target.blur(); if (T && !$("setupDlg").open) $("sbNum").focus(); }, 0);
  });
}
// 另一個分頁抽了，這邊也跟著更新（例如同工開了兩個視窗）
window.addEventListener("resize", () => { if (prizes) fitShow($("show")); });
window.addEventListener("storage", (e) => {
  if (e.key !== KEY || rolling) return;
  try { W = JSON.parse(e.newValue || "{}").winners || []; shown = null; render(); } catch (err) { /* 忽略 */ }
});
start();
// 抽獎網址也能離線打開（例如活動現場網路不穩）
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
