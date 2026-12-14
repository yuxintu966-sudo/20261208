function setup() { // 建立 p5.js 執行環境並初始化 3D 場景
  const p5Canvas = createCanvas(windowWidth, windowHeight); // 建立供 p5.js 繪製集章介面的透明畫布
  p5Canvas.elt.classList.add("p5-stamp-overlay"); // 將 p5.js 畫布設為透明互動介面覆層
  window.initializeScene(); // 建立水面、平台、橋梁與場景物件
  window.addEventListener("wheel", window.handleSceneWheel, { passive: false }); // 將滾輪事件交給攝影機縮放處理
} // 結束場景初始化

function draw() { // 每個影格更新行人並繪製 three.js 場景
  clear(); // 清除前一影格的 p5.js 介面避免文字殘影
  window.renderScene(millis() / 1000); // 使用 p5.js 時間作為場景動畫時鐘
  drawStampOverlay(); // 在 3D 場景上繪製集章進度、標籤與地點說明
} // 結束每影格更新

function drawStampOverlay() { // 使用 p5.js 繪製集章進度與白色膠囊標籤
  if (!window.getStampOverlayData) return; // 場景尚未初始化時略過集章介面
  const data = window.getStampOverlayData(); // 取得集章狀態與投影後的標籤位置
  push(); // 保存目前 p5.js 繪圖狀態
  textFont("sans-serif"); // 使用清晰易讀的無襯線字型
  noStroke(); // 預設不繪製外框
  rectMode(CORNER); // 使用左上角座標繪製固定介面卡片
  fill(255, 255, 255, 235); // 設定半透明白色卡片
  rect(18, 18, 172, 44, 16); // 在畫面左上角繪製集章進度膠囊
  fill(42, 62, 74); // 設定進度文字顏色
  textAlign(LEFT, CENTER); // 將進度文字靠左並垂直置中
  textSize(16); // 設定進度字體大小
  text("集章進度  " + data.stampedCount + " / " + data.total, 32, 40); // 顯示已完成與總集章數
  if (data.completed) { // 全部集章完成時顯示完成訊息
    fill(73, 166, 107, 238); // 使用完成狀態的綠色卡片
    rect(18, 72, 172, 38, 15); // 繪製集章完成提示底板
    fill(255); // 使用白色完成提示文字
    textSize(14); // 設定完成訊息字體大小
    text("全部集章完成！", 32, 91); // 顯示全部集滿訊息
  } // 結束完成狀態提示
  rectMode(CENTER); // 使用中心點定位地圖上的膠囊標籤
  for (const stamp of data.stamps) { // 逐一繪製目前可見的地圖標籤
    if (!stamp.visible) continue; // 略過攝影機畫面外的標籤
    fill(255, 255, 255, 245); // 設定白色膠囊標籤底色
    rect(stamp.x, stamp.y, stamp.width, stamp.height, 18); // 繪製標籤圓角膠囊外觀
    fill(stamp.stamped ? color(52, 132, 82) : color(42, 62, 74)); // 已完成標籤改用綠色字體
    textAlign(CENTER, CENTER); // 將標籤文字置中
    textSize(13); // 設定標籤文字大小
    text(stamp.number + ". " + stamp.name + (stamp.stamped ? " ✓" : ""), stamp.x, stamp.y); // 顯示集章編號與地點名稱
  } // 結束地圖標籤繪製
  const panelWidth = Math.min(width - 32, 480); // 依畫面寬度限制底部說明卡片
  const contentWidth = Math.max(panelWidth - 32, 1); // 計算白色卡片內文可使用的寬度
  const title = data.completed ? "集章完成！" : data.selectedName || "集章小旅行"; // 選擇完成標題或目前地點名稱
  const description = data.completed ? "五個集章地點都已完成，感謝你探索這座島嶼公園！" : data.selectedDescription || "點擊地圖上方的白色標籤，讓玩家前往並完成集章。"; // 選擇地點介紹或操作提示
  const descriptionLines = []; // 儲存依白色卡片寬度換行後的地點說明
  let currentLine = ""; // 暫存目前正在組合的文字行
  textSize(12); // 設定文字測量與地點說明一致的字體大小
  for (const character of description) { // 逐字測量並手動換行避免文字超出卡片
    const nextLine = currentLine + character; // 組合加入目前字元後的候選文字行
    if (currentLine && textWidth(nextLine) > contentWidth) { // 候選文字超出卡片內文寬度時換行
      descriptionLines.push(currentLine); // 保存已完成的文字行
      currentLine = character; // 以目前字元開始下一行
    } else { // 目前文字行仍可放入白色卡片
      currentLine = nextLine; // 保留目前組合後的文字
    } // 結束文字行寬度判斷
  } // 結束地點說明逐字換行
  if (currentLine) descriptionLines.push(currentLine); // 保存最後一行地點說明
  const panelHeight = Math.max(84, 48 + descriptionLines.length * 15); // 依說明行數計算可容納所有文字的卡片高度
  const panelY = height - panelHeight / 2 - 16; // 將白色說明卡片固定於畫面下方並保留邊距
  rectMode(CENTER); // 使用中心點定位底部說明卡片
  fill(255, 255, 255, 245); // 使用白色底框清楚包住標題與地點說明
  rect(width / 2, panelY, panelWidth, panelHeight, 18); // 繪製包住標題與說明文字的底部卡片
  const panelTop = panelY - panelHeight / 2; // 計算白色卡片上緣供文字定位
  const textLeft = width / 2 - panelWidth / 2 + 16; // 計算卡片內文左側邊界
  fill(42, 62, 74); // 設定地點標題文字顏色
  textAlign(LEFT, TOP); // 以卡片內部左上角作為文字定位基準
  textSize(14); // 設定地點標題字體大小
  text(title, textLeft, panelTop + 12); // 在白色卡片內上方顯示目前地點或完成標題
  fill(82, 101, 111); // 設定地點說明文字顏色
  textSize(12); // 設定地點說明字體大小
  textLeading(15); // 固定說明行距以便精準配置在白色框內
  for (let index = 0; index < descriptionLines.length; index += 1) { // 逐行繪製已換行的地點說明
    text(descriptionLines[index], textLeft, panelTop + 36 + index * 15); // 將每行文字定位在白色卡片內
  } // 結束地點說明逐行繪製
  pop(); // 還原 p5.js 繪圖狀態
} // 結束集章介面繪製

function windowResized() { // 當瀏覽器視窗尺寸改變時同步渲染器
  resizeCanvas(windowWidth, windowHeight); // 更新 p5.js 對視窗尺寸的追蹤
  window.resizeScene(windowWidth, windowHeight); // 更新 three.js 畫布與透視攝影機
} // 結束視窗尺寸更新
