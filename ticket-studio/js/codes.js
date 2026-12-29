// 號碼清單與防偽驗證碼的計算（不碰畫面、不碰儲存）。
// 印券設計和抽獎網址頁（stage.html）都用這一份，兩邊算出來的號碼和驗證碼才會一模一樣。
import { CODE_CHARS } from "./constants.js";

// 「13, 100-105」→ [[13,13],[100,105]]
export function parseRanges(str) {
  const out = [];
  String(str || "").split(/[,，、;\s]+/).forEach((tok) => {
    if (!tok) return;
    const m = tok.match(/^(\d+)\s*[-~～]\s*(\d+)$/);
    if (m) { const a = +m[1], b = +m[2]; out.push([Math.min(a, b), Math.max(a, b)]); }
    else if (/^\d+$/.test(tok)) out.push([+tok, +tok]);
  });
  return out;
}

// 連續號碼：s～e，補零到 d 位，跳過含有 xd 裡任一數字的號碼、以及 xl 列出的號碼
export function seqNumbers(s, e, d, xd, xl) {
  const exD = [...new Set(String(xd || "").replace(/\D/g, ""))];
  const ranges = parseRanges(xl);
  const nums = [];
  for (let n = s; n <= e; n++) {
    const raw = String(n);
    if (exD.some((c) => raw.includes(c))) continue;
    if (ranges.some(([a, b]) => n >= a && n <= b)) continue;
    nums.push(raw.padStart(d, "0"));
  }
  return nums;
}

// ---------- 防偽驗證碼：由金鑰 + 編號（不含補零）算出，同一份範本永遠算出同一組 ----------
function hash32(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}
// len 已經限制在 3～8
export function codeOf(seed, len, numStr) {
  const n = String(parseInt(numStr, 10));
  let c = "";
  for (let i = 0; i < len; i++) c += CODE_CHARS[hash32(`${seed}:${n}:${i}`) & 31];
  return c;
}
