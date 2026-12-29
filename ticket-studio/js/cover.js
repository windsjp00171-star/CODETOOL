// PDF 第一頁：主辦單位用的抽獎封面。
// 上面有抽獎網址的 QR Code：做券和抽獎常常不同天、不同電腦，封面跟著那疊券走，
// 現場掃一下就能登記，不用記得存檔、搬檔案。
// jsPDF 內建字型沒有中文，所以整頁畫在 canvas 上，再當成圖片放進 PDF（券上的字也是這樣做）。

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Heiti TC", sans-serif';
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';

// 中文沒有空格可以斷行，一個字一個字量
function wrap(ctx, text, maxW) {
  const lines = []; let cur = "";
  for (const ch of String(text)) {
    if (ch === "\n") { lines.push(cur); cur = ""; continue; }
    // 標點不放在行首：寧可讓這一行稍微超出一點
    if (cur && ctx.measureText(cur + ch).width > maxW && !/[，。、；：！？）」』,.;:!?)]/.test(ch)) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

function makeQR(text) {
  const lib = window.qrcode; if (!lib) return null;
  try { const q = lib(0, "L"); q.addData(text); q.make(); return q; } catch (e) { return null; } // 太長放不下
}

/**
 * @param {{pw:number, ph:number}} paper 紙張大小（mm）
 * @param {number} pxmm 每 mm 幾個像素
 * @param {{title:string, url:string, range:string, skip:string, code:boolean, prizes:string, stack:string[]|null}} info
 * @returns {{canvas:HTMLCanvasElement, qr:boolean}}
 */
export function coverCanvas(paper, pxmm, info) {
  const c = document.createElement("canvas");
  c.width = Math.round(paper.pw * pxmm); c.height = Math.round(paper.ph * pxmm);
  const ctx = c.getContext("2d"), mm = (v) => v * pxmm;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  const left = mm(18), width = c.width - 2 * left;
  let y = mm(22);
  const text = (t, size, { bold = false, color = "#111", font = FONT, gap = 1.5, center = false } = {}) => {
    ctx.font = `${bold ? 700 : 400} ${mm(size)}px ${font}`; ctx.fillStyle = color; ctx.textBaseline = "top";
    ctx.textAlign = center ? "center" : "left";
    for (const line of wrap(ctx, t, width)) { ctx.fillText(line, center ? c.width / 2 : left, y); y += mm(size * 1.35); }
    y += mm(gap);
  };

  // 標頭：黑底白字，一眼看出這張不是券
  ctx.fillStyle = "#111"; ctx.fillRect(0, 0, c.width, mm(14));
  ctx.font = `700 ${mm(6)}px ${FONT}`; ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  ctx.fillText("主辦單位用・不要發出", left, mm(7));
  y = mm(24);
  if (info.title) text(info.title, 8, { bold: true, gap: 3 });
  text("活動當天現場抽獎：用手機或平板掃下面的 QR Code，或在電腦打開網址，就能登記抽出的券。換電腦也可以，不用另外存檔。", 4.2, { gap: 5 });

  const qr = makeQR(info.url);
  if (qr) {
    const size = Math.min(mm(80), width), n = qr.getModuleCount(), quiet = 4, cell = size / (n + 2 * quiet);
    const x0 = (c.width - size) / 2, y0 = y;
    ctx.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) {
      if (qr.isDark(r, col)) ctx.fillRect(Math.floor(x0 + (col + quiet) * cell), Math.floor(y0 + (r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
    }
    y += size + mm(3);
  } else {
    text("（網址太長，QR Code 放不下：請到票券工作室的「抽獎」分頁，按「產生抽獎網址」複製給工作人員。）", 4.2, { bold: true, color: "#b42318", gap: 4 });
  }
  if (info.url.length <= 600) text(info.url, 2.6, { font: MONO, color: "#444", gap: 6 });
  else y += mm(4);

  ctx.fillStyle = "#ddd"; ctx.fillRect(left, y, width, Math.max(1, mm(0.3))); y += mm(5);
  text(`這批券：${info.range}`, 4.4, { bold: true });
  if (info.skip) text(`跳過的號碼：${info.skip}`, 3.8);
  if (info.prizes) text(`獎項：${info.prizes}（抽獎頁還可以改）`, 3.8);
  if (info.code) text("券上有防偽驗證碼：登記時要連驗證碼一起輸入。這個網址算得出驗證碼，只給工作人員，不要拍照貼到公開的群組。", 3.8, { color: "#b42318" });
  if (info.stack && info.stack.length) {
    y += mm(2);
    text("裁好之後，依這個順序把各疊疊起來：", 3.8, { bold: true, gap: 0.5 });
    info.stack.forEach((t) => text(t, 3.4, { color: "#333", gap: 0 }));
  }
  // 頁尾
  ctx.font = `400 ${mm(3)}px ${FONT}`; ctx.fillStyle = "#777"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText("這一頁不用裁，請跟券一起收好，帶到抽獎現場。　票券工作室", c.width / 2, c.height - mm(12));
  return { canvas: c, qr: !!qr };
}
