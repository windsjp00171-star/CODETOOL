// 安裝成電腦上的 App（PWA）：註冊 service worker，選單裡的「安裝到電腦桌面」。
// Chrome／Edge 會給 beforeinstallprompt，可以直接跳出安裝視窗；其他瀏覽器改成說明怎麼裝。
import { $ } from "./util.js";

const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export function registerSW() {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* 不能離線而已，不影響使用 */ }));
}

function howTo() {
  const ua = navigator.userAgent;
  if (/Firefox\//.test(ua)) return "Firefox 不能安裝成 App。\n請用 Chrome 或 Edge 打開這個網站，再按一次「安裝到電腦桌面」。";
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) {
    return /iPhone|iPad/.test(ua) || navigator.maxTouchPoints > 1
      ? "iPhone／iPad：按下方的「分享」按鈕 →「加入主畫面」。"
      : "Mac 的 Safari：上方選單「檔案」→「加入 Dock」。\n（需要 macOS Sonoma 以上；舊版請改用 Chrome 或 Edge。）";
  }
  return "瀏覽器網址列右邊有一個「安裝」小圖示（螢幕加箭頭），按下去就可以。\n找不到的話：Chrome 選單 ⋮ →「投放、儲存及分享」→「安裝頁面為應用程式」；Edge 選單 … →「應用程式」→「將此網站安裝為應用程式」。";
}

export function initInstall() {
  const btn = $("btnInstall");
  if (standalone()) return; // 已經是從 App 打開的，不用再顯示
  let deferred = null;
  btn.hidden = false;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; });
  addEventListener("appinstalled", () => { btn.hidden = true; deferred = null; });
  btn.addEventListener("click", async () => {
    $("menuBox").hidden = true; $("btnMenu").setAttribute("aria-expanded", "false");
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      if (outcome === "accepted") btn.hidden = true;
      deferred = null;
    } else alert("安裝到電腦桌面\n\n" + howTo() + "\n\n裝好之後，桌面和開始選單會有「票券工作室」。資料和在瀏覽器裡用的是同一份。");
  });
}
