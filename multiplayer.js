"use strict"; // 使用嚴格模式避免意外建立全域變數
const SERVER_URL = 'https://github.com/yuxintu966-sudo/20261208'; // 固定使用指定的 GitHub 倉庫網址作為連線目標
const nicknameInput = document.getElementById("multiplayer-nickname"); // 取得玩家暱稱欄位
const roleInput = document.getElementById("multiplayer-role"); // 取得角色編號欄位
const joinButton = document.getElementById("multiplayer-join"); // 取得加入遊戲按鈕
const statusLabel = document.getElementById("multiplayer-status"); // 取得連線狀態文字
const playerCountLabel = document.getElementById("multiplayer-count"); // 取得線上人數文字
const rankingList = document.getElementById("multiplayer-rank"); // 取得排行榜清單
const chatBox = document.getElementById("multiplayer-chat"); // 取得聊天訊息區
const chatInput = document.getElementById("multiplayer-chat-input"); // 取得聊天輸入欄位
const chatSendButton = document.getElementById("multiplayer-chat-send"); // 取得聊天送出按鈕
let playerId = null; // 保存老師伺服器核發的玩家識別碼
let isJoined = false; // 記錄目前連線是否已加入遊戲
let moveTimer = null; // 保存定時傳送玩家位置的計時器
let mpEventsRegistered = false; // 避免重試連線時重複註冊事件
function setStatus(message) { // 更新畫面上的連線狀態
  statusLabel.textContent = message; // 使用純文字顯示連線狀態
} // 結束連線狀態更新
function clearMoveTimer() { // 停止定時位置更新
  if (moveTimer !== null) window.clearInterval(moveTimer); // 清除已建立的位置更新計時器
  moveTimer = null; // 清除計時器識別值
} // 結束位置更新計時器清理
function appendChatMessage(message) { // 安全地顯示伺服器轉送的聊天訊息
  if (!message || typeof message.text !== "string") return; // 略過格式錯誤的聊天訊息
  const line = document.createElement("p"); // 建立單筆聊天訊息
  line.textContent = message.sys ? message.text : `${message.name || "玩家"}：${message.text}`; // 以純文字呈現系統訊息或玩家訊息
  chatBox.appendChild(line); // 將訊息加入聊天區
  chatBox.scrollTop = chatBox.scrollHeight; // 自動捲動至最新訊息
  while (chatBox.children.length > 50) chatBox.firstElementChild.remove(); // 限制畫面保留的聊天訊息數量
} // 結束聊天訊息顯示
function renderRanking(data) { // 安全地更新老師伺服器回傳的排行榜
  const entries = Array.isArray(data) ? data : Array.isArray(data && data.entries) ? data.entries : []; // 接受排行榜陣列或 entries 欄位
  rankingList.replaceChildren(); // 清除前一份排行榜內容
  for (const entry of entries) { // 逐一顯示伺服器回傳的完成紀錄
    const item = document.createElement("li"); // 建立一筆排行榜項目
    const name = typeof entry.name === "string" ? entry.name : typeof entry.nickname === "string" ? entry.nickname : "玩家"; // 取得安全的玩家暱稱
    const elapsed = Number.isFinite(entry.elapsedMs) ? `${(entry.elapsedMs / 1000).toFixed(1)} 秒` : ""; // 顯示伺服器提供的用時
    item.textContent = elapsed ? `${name} — ${elapsed}` : name; // 以純文字呈現排行榜項目
    rankingList.appendChild(item); // 將完成紀錄加入排行榜
  } // 結束排行榜項目繪製
} // 結束排行榜更新
function registerMPEvents() { // 註冊老師多人連線工具提供的事件
  const MP = window.MP; // 取得老師伺服器提供的 MP 工具
  if (!MP) { setStatus("找不到老師伺服器的 mp.js，請確認網路連線後重新整理。"); return false; } // 明確顯示多人連線工具未載入
  if (mpEventsRegistered) return true; // 避免重複加入事件監聽器
  MP.on("status", (state, message) => { // 顯示老師伺服器的連線狀態
    setStatus(message || state); // 顯示工具回報的狀態說明
    if (state === "online") { isJoined = true; joinButton.disabled = true; joinButton.textContent = "已加入"; } // 連線成功後鎖定加入按鈕
    if (state === "offline" || state === "error") { isJoined = false; joinButton.disabled = false; joinButton.textContent = "重新連線"; clearMoveTimer(); } // 斷線或錯誤時允許重新連線
  }); // 結束連線狀態事件
  MP.on("welcome", (info) => { // 接收老師伺服器核發的玩家資訊
    playerId = info.id; // 保存本機玩家識別碼
    isJoined = true; // 標記本機玩家已加入遊戲
    if (typeof window.setLocalPlayerName === "function") window.setLocalPlayerName(info.name); // 將伺服器確認的暱稱顯示在本機角色頭上
    clearMoveTimer(); // 避免重新連線時重複建立位置計時器
    moveTimer = window.setInterval(() => { // 定時傳送本機玩家的移動狀態
      if (!isJoined || !window.MP || typeof window.getLocalPlayerState !== "function") return; // 等待連線與場景資料準備完成
      const state = window.getLocalPlayerState(); // 讀取場景內玩家的位置與面向
      if (state) window.MP.move(state.x, state.z, state.facing); // 使用 MP.move 回報伺服器位置
    }, 100); // 每 0.1 秒呼叫一次位置更新
  }); // 結束玩家加入事件
  MP.on("players", (players) => { // 接收老師伺服器廣播的玩家清單
    const playerList = Array.isArray(players) ? players : []; // 拒絕非陣列的玩家清單
    playerCountLabel.textContent = `目前 ${playerList.length} 位玩家`; // 更新目前連線玩家數
    if (typeof window.setRemotePlayers === "function") { // 場景已提供遠端角色同步介面時更新角色
      const remotePlayers = playerList.filter((player) => !player.me).map((player) => ({ playerId: player.id, nickname: player.name, roleId: player.look, x: player.x, z: player.z, facing: player.r })); // 轉換老師工具的欄位為場景使用格式
      window.setRemotePlayers(remotePlayers, playerId); // 將其他玩家的位置交給 3D 場景繪製
    } // 結束遠端角色更新
  }); // 結束玩家清單事件
  MP.on("chat", appendChatMessage); // 顯示老師伺服器轉送的聊天訊息
  MP.on("rank", renderRanking); // 顯示老師伺服器的完成排行榜
  mpEventsRegistered = true; // 記錄老師工具事件已完成註冊
  return true; // 回報事件註冊成功
} // 結束老師工具事件註冊
function connectToClassServer() { // 使用老師指定的固定伺服器加入遊戲
  const nickname = nicknameInput.value.trim(); // 移除暱稱前後空白
  const look = Number(roleInput.value); // 讀取角色編號並作為角色外觀編號
  if (!nickname || Array.from(nickname).length > 12) return setStatus("暱稱必須為 1 至 12 個字。"); // 驗證暱稱長度
  if (!Number.isInteger(look) || look < 0 || look > 99) return setStatus("角色編號必須是 0 至 99 的整數。"); // 驗證角色編號範圍
  if (!registerMPEvents()) return; // mp.js 未載入時停止連線並顯示錯誤
  joinButton.disabled = true; // 避免連線過程中重複送出加入要求
  joinButton.textContent = "連線中…"; // 顯示正在連線的按鈕狀態
  window.MP.connect(SERVER_URL, { name: nickname, look, room: "" }); // 使用老師的 MP.connect 加入共用房間
} // 結束老師伺服器連線
function sendChat() { // 使用老師提供的聊天介面送出訊息
  const text = chatInput.value.trim(); // 移除聊天內容前後空白
  if (!text) return; // 不送出空白聊天訊息
  if (!isJoined || !window.MP) return setStatus("請先加入多人遊戲再聊天。"); // 未加入時提示先連線
  window.MP.chat(text); // 使用 MP.chat 傳送聊天訊息
  chatInput.value = ""; // 清空已送出的聊天內容
} // 結束聊天訊息送出
joinButton.addEventListener("click", connectToClassServer); // 按下加入時連線至老師共用伺服器
chatSendButton.addEventListener("click", sendChat); // 按下送出時使用 MP.chat 傳送訊息
chatInput.addEventListener("keydown", (event) => { if (event.key === "Enter") sendChat(); }); // 按下 Enter 時送出聊天訊息
window.sendGameProgress = (correctCount, firstTryCorrectCount) => { // 提供答題程式同步進度的公開介面
  if (!isJoined || !window.MP) return setStatus("請先加入多人遊戲再同步答題進度。"); // 未加入時不送出進度
  window.MP.progress(correctCount, firstTryCorrectCount); // 使用 MP.progress 回報答對題數與首次答對題數
}; // 結束答題進度同步介面
window.sendMPMessage = (type, data) => { // 提供遊戲其他模組傳送自訂多人訊息的介面
  if (isJoined && window.MP) window.MP.send(type, data); // 使用 MP.send 傳送自訂訊息
}; // 結束自訂多人訊息傳送介面
window.onMPMessage = (type, handler) => { // 提供遊戲其他模組監聽自訂多人訊息的介面
  if (window.MP && typeof handler === "function") window.MP.onMessage(type, handler); // 使用 MP.onMessage 註冊自訂訊息監聽器
}; // 結束自訂多人訊息監聽介面
window.addEventListener("beforeunload", clearMoveTimer); // 關閉頁面前停止位置更新計時器
