// ===========================================================================
//  マイメディアビューア  ―  本体ロジック
//  ・Firebase の GitHub ログイン
//  ・File System Access API でローカルフォルダを読み込み、動画・画像を再生
// ===========================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GithubAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  getAdditionalUserInfo,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig, allowedGithubUsers } from "./firebase-config.js";

// ---- 対応する拡張子 -------------------------------------------------------
const VIDEO_EXT = ["mp4", "webm", "ogg", "ogv", "mov", "m4v", "mkv"];
const IMAGE_EXT = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "avif", "svg"];

// ---- 画面要素 -------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const loginBtn = $("login-btn");
const loginError = $("login-error");
const logoutBtn = $("logout-btn");
const userBadge = $("user-badge");
const pickBtn = $("pick-folder-btn");
const reopenBtn = $("reopen-folder-btn");
const statusEl = $("status");
const gallery = $("gallery");
const searchEl = $("search");
const typeFilter = $("type-filter");

// ---- 状態 -----------------------------------------------------------------
let allItems = [];      // スキャンした全メディア { name, path, type, getFile() }
let viewItems = [];     // 絞り込み後（プレイヤーの前後送り用）
const objectUrls = [];  // 後でまとめて解放する Blob URL

// ===========================================================================
//  ブラウザ対応チェック
// ===========================================================================
const SUPPORTS_FS = "showDirectoryPicker" in window;

// ===========================================================================
//  認証（Firebase）
// ===========================================================================
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const provider = new GithubAuthProvider();

// 許可ユーザー判定（空配列なら全員許可。大文字小文字は無視）
function isAllowed(username) {
  if (allowedGithubUsers.length === 0) return true;
  const u = (username || "").toLowerCase();
  return allowedGithubUsers.some((a) => a.toLowerCase() === u);
}

loginBtn.addEventListener("click", async () => {
  loginError.classList.add("hidden");
  try {
    const result = await signInWithPopup(auth, provider);
    const info = getAdditionalUserInfo(result);
    const username = info?.username || "";
    // ホワイトリストが設定されていれば、許可ユーザーかどうか判定
    if (!isAllowed(username)) {
      await signOut(auth);
      showLoginError(`このアカウント (@${username}) はログインを許可されていません。`);
      return;
    }
    localStorage.setItem("ghUsername", username);
  } catch (err) {
    console.error(err);
    showLoginError("ログインに失敗しました：" + (err?.message || err));
  }
});

logoutBtn.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  if (!user) {
    showLogin();
    return;
  }
  // 再読み込み時もホワイトリストを再確認
  if (allowedGithubUsers.length > 0) {
    const stored = localStorage.getItem("ghUsername");
    if (!isAllowed(stored)) {
      signOut(auth);
      showLogin();
      return;
    }
  }
  showApp(user);
});

function showLoginError(msg) {
  loginError.textContent = msg;
  loginError.classList.remove("hidden");
}

function showLogin() {
  appView.classList.add("hidden");
  loginView.classList.remove("hidden");
}

async function showApp(user) {
  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  const name = localStorage.getItem("ghUsername") || user.displayName || user.email || "";
  userBadge.textContent = name ? `@${name}` : "";

  if (!SUPPORTS_FS) {
    statusEl.innerHTML =
      "⚠ このブラウザはフォルダの読み込みに対応していません。<b>Chrome か Edge</b> で開いてください。";
    pickBtn.disabled = true;
    return;
  }
  // 前回開いたフォルダがあれば「再オープン」ボタンを出す
  const saved = await idbGet("dir").catch(() => null);
  if (saved) reopenBtn.classList.remove("hidden");
}

// ===========================================================================
//  フォルダの選択 / 復元
// ===========================================================================
pickBtn.addEventListener("click", async () => {
  try {
    const handle = await window.showDirectoryPicker();
    await idbSet("dir", handle).catch(() => {});
    await loadFolder(handle);
  } catch (err) {
    if (err?.name !== "AbortError") {
      console.error(err);
      statusEl.textContent = "フォルダを開けませんでした：" + (err?.message || err);
    }
  }
});

reopenBtn.addEventListener("click", async () => {
  const handle = await idbGet("dir").catch(() => null);
  if (!handle) return;
  // 再読み込み後はユーザー操作起点で許可を取り直す必要がある
  const perm = await handle.requestPermission({ mode: "read" });
  if (perm !== "granted") {
    statusEl.textContent = "フォルダへのアクセスが許可されませんでした。";
    return;
  }
  await loadFolder(handle);
});

async function loadFolder(dirHandle) {
  statusEl.textContent = "📂 読み込み中…";
  gallery.innerHTML = "";
  releaseUrls();
  allItems = [];
  await scan(dirHandle, "");
  // 名前順に並べる（パス → 名前）
  allItems.sort((a, b) =>
    (a.path + "/" + a.name).localeCompare(b.path + "/" + b.name, "ja")
  );
  render();
}

// フォルダを再帰的に走査してメディアファイルを集める
async function scan(dirHandle, path) {
  for await (const entry of dirHandle.values()) {
    if (entry.kind === "file") {
      const ext = entry.name.split(".").pop()?.toLowerCase() || "";
      let type = null;
      if (VIDEO_EXT.includes(ext)) type = "video";
      else if (IMAGE_EXT.includes(ext)) type = "image";
      if (type) {
        allItems.push({
          name: entry.name,
          path,
          type,
          getFile: () => entry.getFile(),
        });
      }
    } else if (entry.kind === "directory") {
      await scan(entry, path ? `${path}/${entry.name}` : entry.name);
    }
  }
}

// ===========================================================================
//  ギャラリー表示
// ===========================================================================
searchEl.addEventListener("input", render);
typeFilter.addEventListener("change", render);

// スクロールで見えたカードだけサムネを読み込む（重い処理を遅延）
const thumbObserver = new IntersectionObserver(
  (entries, obs) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        loadThumb(e.target);
        obs.unobserve(e.target);
      }
    }
  },
  { rootMargin: "200px" }
);

function render() {
  const q = searchEl.value.trim().toLowerCase();
  const t = typeFilter.value;
  viewItems = allItems.filter((it) => {
    if (t !== "all" && it.type !== t) return false;
    if (q && !it.name.toLowerCase().includes(q)) return false;
    return true;
  });

  gallery.innerHTML = "";
  if (allItems.length === 0) {
    statusEl.textContent = "このフォルダには再生できる動画・画像が見つかりませんでした。";
    return;
  }
  const vids = allItems.filter((i) => i.type === "video").length;
  const imgs = allItems.length - vids;
  statusEl.textContent = `🎞 動画 ${vids} 件 / 🖼 画像 ${imgs} 件　（表示中: ${viewItems.length} 件）`;

  viewItems.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="thumb">
        <span class="badge">${item.type === "video" ? "動画" : "画像"}</span>
        ${item.type === "video" ? '<span class="play">▶</span>' : '<span class="icon">🖼</span>'}
      </div>
      <div class="meta" title="${escapeHtml(item.path ? item.path + "/" + item.name : item.name)}">
        ${escapeHtml(item.name)}
        ${item.path ? `<div class="path">${escapeHtml(item.path)}</div>` : ""}
      </div>`;
    card.querySelector(".thumb").dataset.index = index;
    card.addEventListener("click", () => openPlayer(index));
    gallery.appendChild(card);
    // 画像だけサムネを遅延読み込み
    if (item.type === "image") thumbObserver.observe(card.querySelector(".thumb"));
  });
}

async function loadThumb(thumbEl) {
  const item = viewItems[Number(thumbEl.dataset.index)];
  if (!item || item.type !== "image") return;
  try {
    const file = await item.getFile();
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    const img = document.createElement("img");
    img.loading = "lazy";
    img.src = url;
    thumbEl.querySelector(".icon")?.remove();
    thumbEl.prepend(img);
  } catch (e) {
    /* サムネ生成失敗は無視 */
  }
}

// ===========================================================================
//  全画面プレイヤー
// ===========================================================================
const player = $("player");
const stage = $("player-stage");
const caption = $("player-caption");
let currentUrl = null;

$("player-close").addEventListener("click", closePlayer);
$("player-prev").addEventListener("click", () => step(-1));
$("player-next").addEventListener("click", () => step(1));
player.addEventListener("click", (e) => {
  if (e.target === player) closePlayer();
});
document.addEventListener("keydown", (e) => {
  if (player.classList.contains("hidden")) return;
  if (e.key === "Escape") closePlayer();
  else if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
});

let currentIndex = -1;

async function openPlayer(index) {
  currentIndex = index;
  const item = viewItems[index];
  if (!item) return;
  cleanupStage();
  player.classList.remove("hidden");
  caption.textContent = item.path ? `${item.path}/${item.name}` : item.name;

  const file = await item.getFile();
  currentUrl = URL.createObjectURL(file);

  if (item.type === "video") {
    const v = document.createElement("video");
    v.src = currentUrl;
    v.controls = true;
    v.autoplay = true;
    stage.appendChild(v);
  } else {
    const img = document.createElement("img");
    img.src = currentUrl;
    stage.appendChild(img);
  }
}

function step(dir) {
  let i = currentIndex + dir;
  if (i < 0) i = viewItems.length - 1;
  if (i >= viewItems.length) i = 0;
  openPlayer(i);
}

function cleanupStage() {
  stage.innerHTML = "";
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

function closePlayer() {
  cleanupStage();
  player.classList.add("hidden");
}

// ===========================================================================
//  ユーティリティ
// ===========================================================================
function releaseUrls() {
  while (objectUrls.length) URL.revokeObjectURL(objectUrls.pop());
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

// ---- IndexedDB（フォルダのハンドルを保存して次回も使えるように）----------
const DB_NAME = "media-viewer";
const STORE = "handles";

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbSet(key, val) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function idbGet(key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readonly");
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
