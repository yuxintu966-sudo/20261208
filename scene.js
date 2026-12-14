const islandCenters = [ // 設定四座方形平台在水面上的中心位置
  new THREE.Vector3(-8.8, 0, -8.8), // 左上平台中心
  new THREE.Vector3(8.8, 0, -8.8), // 右上平台中心
  new THREE.Vector3(8.8, 0, 8.8), // 右下平台中心
  new THREE.Vector3(-8.8, 0, 8.8) // 左下平台中心
]; // 結束平台位置設定
let scene; // 儲存 three.js 場景
let camera; // 儲存透視攝影機
let renderer; // 儲存 three.js 渲染器
let viewSize = 52; // 設定攝影機與場景中心的初始距離以完整顯示四座島
let cameraAzimuth = Math.atan2(0.82, 1.05); // 設定攝影機初始水平方位角
let cameraPitch = Math.asin(0.9 / Math.sqrt(0.82 * 0.82 + 0.9 * 0.9 + 1.05 * 1.05)); // 設定攝影機初始俯視角度
let cameraPointer = null; // 儲存目前拖曳攝影機的滑鼠指標資料
let cameraControlsInstalled = false; // 記錄全域相機拖曳事件是否已安裝
let animatedPeople = []; // 儲存需要逐影格更新的行人與滑板手
let fishShadows = []; // 儲存水面下若隱若現的魚影動畫
let playerCharacter = null; // 儲存由玩家點擊控制的角色
let remoteCharacters = new Map(); // 依伺服器玩家識別碼保存其他連線玩家角色
let bridgeSegments = []; // 儲存可供角色隨機穿越的橋梁資料
let bridgeReservations = []; // 記錄目前被角色占用的橋梁
let lastPeopleUpdateTime = null; // 儲存前一影格時間以計算平順移動距離
let stampPoints = []; // 儲存地圖上的集章點與完成狀態
let selectedStampIndex = -1; // 儲存目前顯示地點說明的集章點索引
const platformSize = 9; // 設定每座方形平台的邊長
const platformTop = 1.48; // 設定平台草地表面的高度
const stampDefinitions = [ // 設定五個集章地點的島嶼座標與介紹
  { island: 0, x: 2.7, z: 0.8, name: "晨光碼頭", description: "從晨光碼頭出發，收下公園旅程的第一枚紀念章。" }, // 左上島東側的晨光碼頭
  { island: 1, x: -2.5, z: -2.2, name: "花語小徑", description: "沿著花語小徑散步，感受島上花朵帶來的清新氣息。" }, // 右上島西南側的花語小徑
  { island: 2, x: -2.7, z: 0.5, name: "雲影觀景台", description: "在雲影觀景台眺望水面與相連的四座島嶼。" }, // 右下島西側的雲影觀景台
  { island: 3, x: 2.7, z: 1.2, name: "微風廣場", description: "微風廣場是旅人休息、欣賞島景的悠閒角落。" }, // 左下島東側的微風廣場
  { island: 3, x: -2.4, z: -1.8, name: "星光郵局", description: "到星光郵局寄出祝福，完成這趟集章小旅行。" } // 左下島西北側的星光郵局
]; // 結束集章點資料
const flowerSpots = [ // 設定四島不規則散落的花朵位置
  [[-1.55, -1.8], [0.35, -1.25], [1.45, -2.35], [0.9, 0.45], [-1.35, 0.75], [1.7, 1.85], [-0.45, 2.35]], // 左上島採用偏西與下側的花朵配置
  [[1.5, -1.9], [0.2, -2.45], [-1.55, -1.05], [1.85, 0.35], [-0.7, 0.5], [-2.0, 2.05], [0.65, 2.65]], // 右上島採用疏密不一的花朵配置
  [[1.55, 1.8], [0.25, 2.5], [-1.65, 1.15], [1.85, -0.45], [-0.75, -0.25], [-2.05, -2.1], [0.6, -2.55]], // 右下島採用偏東與上側的花朵配置
  [[-1.45, 1.95], [0.25, 2.35], [-1.7, -1.05], [1.75, -0.55], [-0.55, 0.5], [2.15, 2.15], [-0.7, -2.55]] // 左下島採用錯落分布的花朵配置
]; // 結束各島花朵位置設定

function makeMaterial(color, roughness = 0.82) { // 建立具有柔和質感的標準材質
  return new THREE.MeshStandardMaterial({ color: color, roughness: roughness }); // 回傳指定顏色與粗糙度的材質
} // 結束材質建立函式

function createFishShadows() { // 在水面中央建立低對比的水下魚影
  fishShadows = []; // 清除先前建立的魚影動畫資料
  const schools = [ // 安排魚影在島嶼間的中央水域分散游動
    { x: -1.8, z: -1.6, radiusX: 0.8, radiusZ: 0.45, scale: 0.9, phase: 0.2 }, // 左上方的一尾小魚
    { x: 1.7, z: -1.5, radiusX: 0.75, radiusZ: 0.5, scale: 0.72, phase: 1.8 }, // 右上方的一尾小魚
    { x: -1.65, z: 1.65, radiusX: 0.85, radiusZ: 0.42, scale: 0.82, phase: 3.4 }, // 左下方的一尾小魚
    { x: 1.75, z: 1.55, radiusX: 0.7, radiusZ: 0.48, scale: 1, phase: 4.7 } // 右下方的一尾小魚
  ]; // 結束中央水域魚影位置設定
  for (const school of schools) { // 逐一建立游動中的低多邊形魚影
    const fish = new THREE.Group(); // 建立單一魚影的旋轉群組
    const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x286b79, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); // 使用透出水色的半透明藍綠材質
    const body = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10), shadowMaterial); // 建立簡化的橢圓魚身
    body.rotation.x = -Math.PI / 2; // 將魚身平放在水面方向
    body.scale.set(1.65, 0.78, 1); // 將圓形壓成細長的魚身輪廓
    body.renderOrder = 1; // 讓魚影顯示在水面材質上方
    fish.add(body); // 將魚身加入魚影
    const tailShape = new THREE.Shape(); // 建立魚尾的多邊形輪廓
    tailShape.moveTo(-0.2, 0); // 設定魚尾與魚身的連接點
    tailShape.lineTo(-0.58, 0.24); // 設定魚尾上側尖端
    tailShape.lineTo(-0.5, 0); // 設定魚尾中央凹口
    tailShape.lineTo(-0.58, -0.24); // 設定魚尾下側尖端
    tailShape.closePath(); // 封閉魚尾輪廓
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), shadowMaterial); // 以半透明多邊形建立魚尾
    tail.rotation.x = -Math.PI / 2; // 將魚尾平放在水面方向
    tail.renderOrder = 1; // 讓魚尾顯示在水面材質上方
    fish.add(tail); // 將魚尾加入魚影
    const finShape = new THREE.Shape(); // 建立魚背鰭的多邊形輪廓
    finShape.moveTo(-0.08, 0.16); // 設定魚鰭前側底點
    finShape.lineTo(0.04, 0.34); // 設定魚鰭尖端
    finShape.lineTo(0.2, 0.16); // 設定魚鰭後側底點
    finShape.closePath(); // 封閉魚鰭輪廓
    const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape), shadowMaterial); // 以半透明多邊形建立魚背鰭
    fin.rotation.x = -Math.PI / 2; // 將魚鰭平放在水面方向
    fin.renderOrder = 1; // 讓魚鰭顯示在水面材質上方
    fish.add(fin); // 將魚鰭加入魚影
    fish.scale.setScalar(school.scale); // 讓魚影有自然的大小差異
    fish.position.y = -0.024; // 將魚影放在水面下方並避免與水面重疊閃爍
    scene.add(fish); // 將魚影加入場景
    fishShadows.push({ group: fish, centerX: school.x, centerZ: school.z, radiusX: school.radiusX, radiusZ: school.radiusZ, phase: school.phase, speed: 0.24 + school.scale * 0.04 }); // 保存魚影的游動範圍與速度
  } // 結束魚影建立
} // 結束水下魚影建立函式

function updateFishShadows(time) { // 以緩慢弧線更新水下魚影位置
  for (const fish of fishShadows) { // 逐一更新每尾魚影
    const phase = time * fish.speed + fish.phase; // 計算目前魚影的游動相位
    const velocityX = -Math.sin(phase) * fish.radiusX; // 計算魚影 X 軸游動方向
    const velocityZ = Math.cos(phase) * fish.radiusZ; // 計算魚影 Z 軸游動方向
    fish.group.position.x = fish.centerX + Math.cos(phase) * fish.radiusX; // 讓魚影沿平緩橢圓路徑游動
    fish.group.position.z = fish.centerZ + Math.sin(phase) * fish.radiusZ; // 更新魚影水域中的深度座標
    fish.group.position.y = -0.024 + Math.sin(phase * 1.6) * 0.002; // 以細微起伏營造水底光影感
    fish.group.rotation.y = -Math.atan2(velocityZ, velocityX); // 讓魚頭順著游動方向
  } // 結束魚影動畫更新
} // 結束水下魚影更新函式

function addBox(parent, width, height, depth, material, x, y, z) { // 建立並加入方塊模型
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material); // 建立方塊網格
  mesh.position.set(x, y, z); // 設定方塊在場景中的位置
  mesh.castShadow = true; // 讓方塊投射柔和陰影
  mesh.receiveShadow = true; // 讓方塊接收其他物件的陰影
  parent.add(mesh); // 將方塊加入指定父物件
  return mesh; // 回傳方塊以便調整方向或其他屬性
} // 結束方塊建立函式

function addCylinderBetween(parent, start, end, radius, material, radialSegments = 8) { // 在兩點之間建立圓柱
  const direction = new THREE.Vector3().subVectors(end, start); // 計算圓柱方向與長度
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), radialSegments), material); // 建立低多邊形圓柱
  mesh.position.copy(start).add(end).multiplyScalar(0.5); // 將圓柱放在兩端點的正中央
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()); // 將圓柱旋轉至兩端點方向
  mesh.castShadow = true; // 讓圓柱投射陰影
  mesh.receiveShadow = true; // 讓圓柱接收陰影
  parent.add(mesh); // 將圓柱加入父物件
  return mesh; // 回傳建立完成的圓柱
} // 結束兩點圓柱建立函式

function addFlower(parent, x, y, z, color) { // 以橘黃花瓣與綠色花莖建立一朵小花
  const flower = new THREE.Group(); // 建立花朵群組
  flower.position.set(x, y, z); // 將花朵放在平台草地上
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.16, 5), makeMaterial(0x5d9b59)); // 建立短小的低多邊形花莖
  stem.position.y = 0.08; // 將花莖底端貼近草地
  flower.add(stem); // 將花莖加入花朵
  const petalMaterial = makeMaterial(color); // 建立橘色或黃色花瓣材質
  for (let petalIndex = 0; petalIndex < 5; petalIndex += 1) { // 均勻排列五片圓潤花瓣
    const angle = (petalIndex / 5) * Math.PI * 2; // 計算目前花瓣的環繞角度
    const petal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), petalMaterial); // 建立多面體花瓣
    petal.scale.set(1, 0.55, 0.8); // 將花瓣壓扁成自然的花瓣形狀
    petal.position.set(Math.cos(angle) * 0.09, 0.19, Math.sin(angle) * 0.09); // 將花瓣散開排列在花心周圍
    flower.add(petal); // 將花瓣加入花朵
  } // 結束花瓣排列
  const centerColor = color === 0xf29a38 ? 0xffd34d : 0xe88736; // 讓花心使用與花瓣對比的暖色
  const center = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), makeMaterial(centerColor)); // 建立小巧的多面花心
  center.position.y = 0.2; // 將花心放在花瓣中央
  flower.add(center); // 將花心加入花朵
  parent.add(flower); // 將完整花朵加入平台
} // 結束小花建立函式

function createStampPoints() { // 在指定島面建立五個橘色集章圓圈
  stampPoints = stampDefinitions.map(function (definition, index) { // 依地點資料建立集章模型
    const center = islandCenters[definition.island]; // 取得集章點所在島嶼中心
    const position = new THREE.Vector3(center.x + definition.x, 0, center.z + definition.z); // 計算集章點世界座標
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 40), makeMaterial(0xf28c28)); // 建立橘色地面環形標記
    ring.rotation.x = -Math.PI / 2; // 將圓環旋轉為水平地面方向
    ring.position.set(position.x, platformTop + 0.025, position.z); // 將圓環貼在草地表面上
    ring.material.side = THREE.DoubleSide; // 讓圓環正反面都能顯示
    ring.material.depthWrite = false; // 避免地面標記遮擋重疊物件
    ring.renderOrder = 1; // 讓圓環在地面上清楚呈現
    scene.add(ring); // 將集章圓環加入場景
    return { index: index, name: definition.name, description: definition.description, position: position, radius: 0.78, ring: ring, stamped: false }; // 儲存集章資料與完成狀態
  }); // 結束五個集章點建立
  selectedStampIndex = -1; // 重設目前選取的集章地點
} // 結束集章點建立函式

function getStampOverlayData() { // 提供 p5.js 繪製集章標籤與說明所需資料
  camera.updateMatrixWorld(true); // 確保滑鼠拖動鏡頭後投影矩陣立即更新
  const stamps = stampPoints.map(function (stamp) { // 逐一投影集章點到螢幕座標
    const labelPosition = stamp.position.clone(); // 複製集章點位置作為標籤投影基準
    labelPosition.y = platformTop + 2.45; // 將標籤放在圓圈上方
    const projected = labelPosition.project(camera); // 將 3D 座標投影至攝影機畫面
    const x = (projected.x + 1) * window.innerWidth / 2; // 換算成 p5.js 畫布水平座標
    const y = (1 - projected.y) * window.innerHeight / 2; // 換算成 p5.js 畫布垂直座標
    const visible = projected.z >= -1 && projected.z <= 1 && x >= -90 && x <= window.innerWidth + 90 && y >= -40 && y <= window.innerHeight + 40; // 判斷標籤是否位於攝影機可見範圍
    return { index: stamp.index, number: stamp.index + 1, name: stamp.name, description: stamp.description, x: x, y: y, width: 144, height: 34, visible: visible, stamped: stamp.stamped }; // 回傳螢幕標籤資料
  }); // 結束集章標籤投影
  const stampedCount = stampPoints.filter(function (stamp) { return stamp.stamped; }).length; // 計算已完成集章數量
  const selectedStamp = stampPoints[selectedStampIndex] || null; // 取得目前選取或剛完成的地點說明
  return { stamps: stamps, stampedCount: stampedCount, total: stampPoints.length, completed: stampedCount === stampPoints.length, selectedName: selectedStamp ? selectedStamp.name : "", selectedDescription: selectedStamp ? selectedStamp.description : "" }; // 回傳集章面板繪圖資料
} // 結束集章介面資料整理

function selectStamp(index) { // 選擇集章地點並命令玩家前往
  const stamp = stampPoints[index]; // 取得被選取的集章點
  if (!stamp || !playerCharacter) return false; // 忽略不存在的地點或尚未建立的玩家
  selectedStampIndex = index; // 更新下方地點說明內容
  return setPlayerDestination(playerCharacter, stamp.position); // 讓玩家走向該地點的集章圓圈
} // 結束集章點選取

function collectStampAtPlayer(person) { // 玩家走進集章圓圈時完成集章
  for (const stamp of stampPoints) { // 逐一檢查尚未完成的集章點
    if (stamp.stamped) continue; // 略過已完成的地點
    const dx = person.position.x - stamp.position.x; // 計算玩家與圓圈中心的水平距離
    const dz = person.position.z - stamp.position.z; // 計算玩家與圓圈中心的深度距離
    if (dx * dx + dz * dz > stamp.radius * stamp.radius) continue; // 玩家尚未走進橘色圓圈時繼續檢查
    stamp.stamped = true; // 標記此地點已經蓋章
    stamp.ring.material.color.setHex(0x49a66b); // 將完成的圓圈改為綠色
    selectedStampIndex = stamp.index; // 顯示剛完成地點的說明
  } // 結束玩家集章範圍檢查
} // 結束玩家集章判定

function addPlatform(center, index) { // 建立單座方形島嶼平台與斜紋側面
  const baseMaterial = makeMaterial(index === 1 ? 0x7d9c79 : 0x829b76); // 為平台底座選擇自然的綠褐色
  const topMaterial = makeMaterial(index === 1 ? 0xa8c995 : 0xb2d49a); // 為平台表面選擇柔和草綠色
  const island = new THREE.Group(); // 建立平台群組以便整體定位
  island.position.copy(center); // 將平台放到指定島嶼中心
  addBox(island, platformSize, 1.28, platformSize, baseMaterial, 0, 0.68, 0); // 建立厚實的方形平台底座
  addBox(island, platformSize - 0.2, 0.16, platformSize - 0.2, topMaterial, 0, platformTop - center.y - 0.08, 0); // 建立平台上的草地表面
  for (let flowerIndex = 0; flowerIndex < flowerSpots[index].length; flowerIndex += 1) { // 在草地上零散配置橘色與黃色小花
    const spot = flowerSpots[index][flowerIndex]; // 取得目前花朵在平台上的位置
    const color = flowerIndex % 2 === 0 ? 0xf29a38 : 0xf6d34a; // 交錯選用溫暖橘色與明亮黃色
    addFlower(island, spot[0], platformTop - center.y + 0.005, spot[1], color); // 將花朵貼近草地並加入平台
  } // 結束小花散佈
  const stripeMaterials = [makeMaterial(0xe4d86c), makeMaterial(0x9cbd56)]; // 建立黃綠相間的側面斜紋材質
  const stripeCount = 19; // 設定每一側斜紋的數量
  for (let side = 0; side < 4; side += 1) { // 依序裝飾平台的四個側面
    for (let stripe = 0; stripe < stripeCount; stripe += 1) { // 沿側面排列交錯斜紋
      const offset = -platformSize / 2 + 0.3 + stripe * ((platformSize - 0.6) / (stripeCount - 1)); // 計算每一道斜紋的側向位置
      const material = stripeMaterials[stripe % stripeMaterials.length]; // 交替選用黃綠色
      const mark = addBox(island, side < 2 ? 0.19 : 0.11, 1.08, side < 2 ? 0.11 : 0.19, material, 0, 0.68, 0); // 建立一條狹長斜紋色帶
      if (side === 0) { // 裝飾平台前側
        mark.position.set(offset, 0.68, platformSize / 2 + 0.015); // 將色帶貼在平台前側並設定位置
        mark.rotation.z = 0.27; // 讓色帶形成斜向條紋
      } else if (side === 1) { // 裝飾平台後側
        mark.position.set(offset, 0.68, -platformSize / 2 - 0.015); // 將色帶貼在平台後側並設定位置
        mark.rotation.z = -0.27; // 讓色帶形成反向斜向條紋
      } else if (side === 2) { // 裝飾平台右側
        mark.position.set(platformSize / 2 + 0.015, 0.68, offset); // 將色帶貼在平台右側並設定位置
        mark.rotation.x = -0.27; // 讓色帶形成斜向條紋
      } else { // 裝飾平台左側
        mark.position.set(-platformSize / 2 - 0.015, 0.68, offset); // 將色帶貼在平台左側並設定位置
        mark.rotation.x = 0.27; // 讓色帶形成反向斜向條紋
      } // 結束側面方向判斷
    } // 結束單側斜紋排列
  } // 結束四側斜紋裝飾
  scene.add(island); // 將完整平台加入場景
} // 結束平台建立函式

function addTree(x, z, darkLeaves, scale = 1) { // 使用圓柱樹幹與三顆多面球建立低多邊形樹
  const tree = new THREE.Group(); // 建立樹木群組
  tree.position.set(x, platformTop, z); // 將樹木放在平台表面
  tree.scale.setScalar(scale); // 設定樹木整體大小
  const trunkMaterial = makeMaterial(0x80563b); // 建立溫暖棕色樹幹材質
  const leafMaterial = makeMaterial(darkLeaves ? 0x347d50 : 0x8bcf83); // 依樹種挑選深綠或淺綠樹冠
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.8, 7), trunkMaterial); // 建立低多邊形圓柱樹幹
  trunk.position.y = 0.9; // 將樹幹底端放在地面
  trunk.castShadow = true; // 讓樹幹投射陰影
  trunk.receiveShadow = true; // 讓樹幹接收陰影
  tree.add(trunk); // 將樹幹加入樹木群組
  const crownSizes = [0.83, 0.67, 0.51]; // 設定三顆由大至小的多面樹冠尺寸
  const crownHeights = [2.05, 2.8, 3.42]; // 設定三顆樹冠的堆疊高度
  for (let crown = 0; crown < crownSizes.length; crown += 1) { // 逐一建立三層樹冠
    const geometry = new THREE.IcosahedronGeometry(crownSizes[crown], 1); // 使用二十面體細分形成多面球
    const foliage = new THREE.Mesh(geometry, leafMaterial); // 建立指定綠色的多面樹冠
    foliage.position.set((crown - 1) * 0.08, crownHeights[crown], 0); // 稍微錯開樹冠位置增加自然感
    foliage.rotation.set(0.12 * crown, 0.6 * crown, -0.08 * crown); // 旋轉樹冠以呈現多變的面向
    foliage.castShadow = true; // 讓樹冠投射柔和陰影
    foliage.receiveShadow = true; // 讓樹冠接收陰影
    tree.add(foliage); // 將樹冠加入樹木群組
  } // 結束三層樹冠建立
  scene.add(tree); // 將完整樹木加入場景
} // 結束樹木建立函式

function addBench(x, z, rotation = 0) { // 使用方塊木板建立平台長椅
  const bench = new THREE.Group(); // 建立長椅群組
  bench.position.set(x, platformTop, z); // 將長椅放在平台草地上
  bench.rotation.y = rotation; // 設定長椅朝向
  const wood = makeMaterial(0x9b6949); // 建立木質長椅材質
  const darkWood = makeMaterial(0x604735); // 建立深色椅腳材質
  addBox(bench, 1.8, 0.14, 0.48, wood, 0, 0.62, 0); // 建立長椅座面
  addBox(bench, 1.8, 0.13, 0.12, wood, 0, 1.12, -0.18); // 建立長椅靠背上方木板
  addBox(bench, 1.8, 0.13, 0.12, wood, 0, 0.91, -0.18); // 建立長椅靠背下方木板
  addBox(bench, 0.13, 0.58, 0.48, darkWood, -0.66, 0.31, 0); // 建立左側長椅支架
  addBox(bench, 0.13, 0.58, 0.48, darkWood, 0.66, 0.31, 0); // 建立右側長椅支架
  scene.add(bench); // 將長椅加入場景
} // 結束長椅建立函式

function addLamp(x, z, centerX, centerZ) { // 建立燈頭朝向島嶼中心的公園路燈
  const lamp = new THREE.Group(); // 建立路燈群組
  lamp.position.set(x, platformTop, z); // 將路燈底座放在平台表面
  lamp.rotation.y = -Math.atan2(centerZ - z, centerX - x); // 將燈臂與燈頭轉向島嶼中央
  const metal = makeMaterial(0x48566a); // 建立深藍灰色燈柱材質
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 2.8, 7), metal); // 建立細長多邊形燈柱
  pole.position.y = 1.4; // 將燈柱底部接觸平台
  pole.castShadow = true; // 讓燈柱投射陰影
  lamp.add(pole); // 將燈柱加入路燈群組
  addBox(lamp, 0.75, 0.09, 0.09, metal, 0.32, 2.76, 0); // 建立向外伸出的燈臂
  const lantern = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), new THREE.MeshStandardMaterial({ color: 0xffe6a1, emissive: 0x49320f, roughness: 0.42 })); // 建立柔暖發光多面燈罩
  lantern.position.set(0.65, 2.58, 0); // 將燈罩放在燈臂末端
  lantern.castShadow = true; // 讓燈罩投射陰影
  lamp.add(lantern); // 將燈罩加入路燈群組
  scene.add(lamp); // 將完整路燈加入場景
} // 結束路燈建立函式

function addBridge(start, end) { // 建立兩座平台之間的橋面與紫色欄杆
  const delta = new THREE.Vector3().subVectors(end, start); // 計算橋梁方向與長度
  const length = delta.length(); // 取得橋梁總長度
  const direction = delta.clone().normalize(); // 取得橋梁單位方向向量
  const midpoint = start.clone().add(end).multiplyScalar(0.5); // 計算橋梁中心點
  const yaw = -Math.atan2(direction.z, direction.x); // 計算橋面沿場景方向的旋轉角
  const bridge = new THREE.Group(); // 建立橋梁群組
  bridge.position.set(midpoint.x, platformTop - 0.14, midpoint.z); // 將橋梁放在兩平台之間並與平台表面齊平
  bridge.rotation.y = yaw; // 將橋梁沿連接方向旋轉
  const deckMaterial = makeMaterial(0xd0c8b7); // 建立淺米色橋面材質
  const railMaterial = makeMaterial(0x8e6ab8); // 建立柔和紫色欄杆材質
  addBox(bridge, length, 0.28, 2.05, deckMaterial, 0, 0, 0); // 建立寬敞的橋面
  const plankCount = Math.max(5, Math.floor(length / 1.15)); // 依橋長決定橋面板條數量
  for (let plank = 0; plank <= plankCount; plank += 1) { // 沿橋面均勻排列橫向木板線
    const x = -length / 2 + (length * plank) / plankCount; // 計算每一道橋面板的位置
    addBox(bridge, 0.075, 0.035, 1.95, makeMaterial(0xb9ad9b), x, 0.15, 0); // 加入淺褐色橋面接縫
  } // 結束橋面板排列
  for (const side of [-1, 1]) { // 在橋面兩側分別建立紫色欄杆
    const railZ = side * 1.08; // 計算欄杆與橋面中心的距離
    const postCount = Math.max(3, Math.floor(length / 2.25)); // 依橋長決定欄杆柱數量
    for (let post = 0; post <= postCount; post += 1) { // 沿橋側等距排列欄杆柱
      const x = -length / 2 + (length * post) / postCount; // 計算欄杆柱的橋面位置
      addBox(bridge, 0.14, 0.88, 0.14, railMaterial, x, 0.56, railZ); // 建立一支紫色方形欄杆柱
    } // 結束欄杆柱排列
    addBox(bridge, length, 0.14, 0.14, railMaterial, 0, 0.98, railZ); // 建立連續的紫色頂部扶手
    addBox(bridge, length, 0.1, 0.12, railMaterial, 0, 0.48, railZ); // 建立連續的紫色中段橫桿
  } // 結束橋梁兩側欄杆
  scene.add(bridge); // 將完整橋梁加入場景
} // 結束橋梁建立函式

function createCapsule(parent, radius, length, material, x, y, z) { // 建立並加入低多邊形膠囊模型
  const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 8), material); // 建立具有圓弧兩端的膠囊幾何
  capsule.position.set(x, y, z); // 設定膠囊在父群組中的位置
  capsule.castShadow = true; // 讓膠囊投射柔和陰影
  capsule.receiveShadow = true; // 讓膠囊接收場景陰影
  parent.add(capsule); // 將膠囊加入父群組
  return capsule; // 回傳膠囊供姿勢動畫使用
} // 結束膠囊模型建立函式

function addCharacterDetails(parent, appearance, headPosition, petOffset) { // 加入角色球形頭髮型、帽子、背包與寵物
  const headGroup = new THREE.Group(); // 建立頭部配件群組
  const petLegs = []; // 儲存寵物四肢供步行動畫使用
  headGroup.position.copy(headPosition); // 將頭部群組放在軀幹上方
  parent.add(headGroup); // 將頭部配件群組加入角色
  const headRadius = 0.28; // 設定頭部球體半徑
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 12, 8), makeMaterial(0xf0bd8e)); // 建立圓形球狀頭部
  head.castShadow = true; // 讓球形頭部投射陰影
  headGroup.add(head); // 將球狀頭部加入頭部群組
  const hairGeometry = new THREE.SphereGeometry(headRadius * 1.04, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52); // 建立覆蓋頭頂的半球髮型
  const hair = new THREE.Mesh(hairGeometry, makeMaterial(appearance.hairColor)); // 建立可設定顏色的頭髮
  hair.position.y = 0.025; // 將頭髮放在頭頂
  hair.castShadow = true; // 讓頭髮投射陰影
  headGroup.add(hair); // 將頭髮加入頭部群組
  if (appearance.hat) { // 依設定為角色加上帽子
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.055, 10), makeMaterial(appearance.hatColor)); // 建立帽子帽沿
    brim.position.y = 0.245; // 將帽沿放在頭頂上方
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.18, 8), makeMaterial(appearance.hatColor)); // 建立帽子頂部
    crown.position.y = 0.34; // 將帽頂放在帽沿中央
    brim.castShadow = true; // 讓帽沿投射陰影
    crown.castShadow = true; // 讓帽頂投射陰影
    headGroup.add(brim); // 將帽沿加入頭部群組
    headGroup.add(crown); // 將帽頂加入頭部群組
  } // 結束帽子設定
  if (appearance.backpack) addBox(parent, 0.24, 0.46, 0.38, makeMaterial(appearance.backpackColor), -0.31, 1.24, 0); // 依設定在角色背後加上背包
  if (appearance.pet) { // 依設定建立跟隨角色的寵物
    const pet = new THREE.Group(); // 建立寵物群組
    pet.position.x = petOffset; // 將寵物放在角色前方
    const petMaterial = makeMaterial(appearance.petColor); // 建立寵物毛色材質
    const petBody = createCapsule(pet, 0.12, 0.16, petMaterial, 0, 0.34, 0); // 建立寵物膠囊身體
    petBody.rotation.z = Math.PI / 2; // 將寵物身體轉為水平姿勢
    if (appearance.petBreed === "corgi") petBody.scale.x = 1.35; // 柯基使用較長身體比例
    if (appearance.petBreed === "poodle") petBody.scale.set(0.9, 0.9, 0.9); // 貴賓犬使用較小巧的身體比例
    const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), petMaterial); // 建立寵物球形頭部
    petHead.position.set(0.22, 0.46, 0); // 將寵物頭部朝向角色前方
    petHead.castShadow = true; // 讓寵物頭部投射陰影
    pet.add(petHead); // 將寵物頭部加入群組
    if (appearance.petBreed === "shiba" || appearance.petBreed === "corgi") { // 為柴犬與柯基建立直立耳朵
      for (const earSide of [-1, 1]) { // 在頭頂兩側配置三角耳朵
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, appearance.petBreed === "corgi" ? 0.2 : 0.16, 5), petMaterial); // 建立低多邊形直立耳
        ear.position.set(0.19, 0.61, earSide * 0.085); // 將耳朵放在寵物頭部上方
        ear.rotation.z = -0.22; // 讓耳朵稍微朝向前方
        ear.castShadow = true; // 讓耳朵投射陰影
        pet.add(ear); // 將耳朵加入寵物
      } // 結束直立耳朵建立
    } else if (appearance.petBreed === "labrador") { // 為拉布拉多建立下垂耳朵
      for (const earSide of [-1, 1]) { // 在頭部兩側配置垂耳
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), petMaterial); // 建立圓潤的垂耳
        ear.scale.set(0.7, 1.5, 0.75); // 將耳朵拉長成下垂形狀
        ear.position.set(0.16, 0.42, earSide * 0.14); // 將耳朵放到頭部兩側
        ear.castShadow = true; // 讓耳朵投射陰影
        pet.add(ear); // 將耳朵加入寵物
      } // 結束垂耳建立
    } else { // 為貴賓犬建立蓬鬆毛球
      const curlMaterial = makeMaterial(0xd8c6b3); // 建立淺色蓬鬆毛球材質
      for (const curl of [[0.15, 0.58, 0], [0.24, 0.51, 0.07], [0.24, 0.51, -0.07]]) { // 在額頭及耳側排列毛球
        const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), curlMaterial); // 建立多面體捲毛
        tuft.position.set(curl[0], curl[1], curl[2]); // 設定捲毛位置
        pet.add(tuft); // 將捲毛加入寵物
      } // 結束貴賓犬捲毛建立
    } // 結束寵物耳朵與品種特徵
    for (const legX of [-0.12, 0.12]) { // 建立寵物前後腿
      for (const legZ of [-0.09, 0.09]) { // 在寵物身體兩側配置腿部
        const leg = new THREE.Group(); // 建立可擺動的寵物腿關節
        leg.position.set(legX, 0.13, legZ); // 將腿部關節放在寵物身體下方
        createCapsule(leg, 0.04, appearance.petBreed === "corgi" ? 0.035 : 0.08, petMaterial, 0, -0.05, 0); // 使用符合品種身形的短膠囊建立寵物腿
        pet.add(leg); // 將可動腿部加入寵物
        petLegs.push({ group: leg, phase: legX * legZ > 0 ? 0 : Math.PI }); // 儲存對角交替步伐相位
      } // 結束寵物左右腿配置
    } // 結束寵物四腿建立
    addCylinderBetween(pet, new THREE.Vector3(-0.2, 0.42, 0), new THREE.Vector3(-0.34, 0.56, 0), 0.035, petMaterial, 5); // 建立寵物上揚尾巴
    addCylinderBetween(parent, new THREE.Vector3(0.25, 1.05, 0), new THREE.Vector3(petOffset - 0.18, 0.48, 0), 0.018, makeMaterial(0x806b57), 4); // 建立連接角色與前方寵物的牽繩
    parent.add(pet); // 將寵物加入角色群組
  } // 結束寵物設定
  return { headGroup: headGroup, petLegs: petLegs }; // 回傳頭部群組與寵物可動腿
} // 結束角色外觀配件建立函式

function createWalker(appearance) { // 建立球形頭部與膠囊身體四肢的步行角色
  const person = new THREE.Group(); // 建立行人根群組
  const shirt = makeMaterial(appearance.shirtColor); // 建立可設定顏色的上衣材質
  const trousers = makeMaterial(0x465b68); // 建立深藍灰色褲子材質
  const torso = createCapsule(person, 0.21, 0.42, shirt, 0, 1.23, 0); // 建立高度為頭部直徑一點五倍的膠囊軀幹
  const headPosition = new THREE.Vector3(0, 1.93, 0); // 設定球形頭部中心並與軀幹相接
  const details = addCharacterDetails(person, appearance, headPosition, 0.86); // 加入頭髮帽子背包及位於前方的可選寵物
  const legs = []; // 儲存髖關節與膝關節供走路動畫使用
  const arms = []; // 儲存肩關節與手肘關節供擺臂動畫使用
  for (const side of [-1, 1]) { // 依序建立行人的左右手腳關節群組
    const hip = new THREE.Group(); // 建立腿部髖關節群組
    hip.position.set(0, 0.84, side * 0.13); // 將髖關節放在軀幹下緣
    createCapsule(hip, 0.09, 0.18, trousers, 0, -0.18, 0); // 建立大腿膠囊
    const knee = new THREE.Group(); // 建立可彎曲的膝關節群組
    knee.position.y = -0.36; // 將膝關節連接在大腿下端
    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), trousers); // 建立圓形膝關節
    kneeJoint.castShadow = true; // 讓膝關節投射陰影
    knee.add(kneeJoint); // 將膝關節球體加入膝關節群組
    createCapsule(knee, 0.075, 0.16, trousers, 0, -0.16, 0); // 建立小腿膠囊
    const foot = createCapsule(knee, 0.065, 0.09, trousers, 0.045, -0.34, 0); // 建立膠囊形腳部
    foot.rotation.z = Math.PI / 2; // 將腳部膠囊轉為水平姿勢
    hip.add(knee); // 將膝關節群組接在髖關節下方
    person.add(hip); // 將腿部關節群組加入角色
    legs.push({ hip: hip, knee: knee }); // 儲存髖關節與膝關節供擺腿使用
    const shoulder = new THREE.Group(); // 建立手臂肩關節群組
    shoulder.position.set(0, 1.55, side * 0.27); // 將肩關節放在軀幹兩側
    createCapsule(shoulder, 0.075, 0.16, shirt, 0, -0.15, 0); // 建立上臂膠囊
    const elbow = new THREE.Group(); // 建立可彎曲的手肘關節群組
    elbow.position.y = -0.3; // 將手肘連接在上臂末端
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), shirt); // 建立圓形手肘關節
    elbowJoint.castShadow = true; // 讓手肘關節投射陰影
    elbow.add(elbowJoint); // 將手肘球體加入手肘群組
    createCapsule(elbow, 0.065, 0.14, shirt, 0, -0.14, 0); // 建立前臂膠囊
    const hand = createCapsule(elbow, 0.055, 0.07, makeMaterial(0xf0bd8e), 0, -0.29, 0); // 建立膠囊形手掌
    hand.rotation.z = Math.PI / 2; // 將手掌膠囊轉為水平姿勢
    shoulder.add(elbow); // 將手肘關節群組接在肩關節下方
    person.add(shoulder); // 將手臂關節群組加入角色
    arms.push({ shoulder: shoulder, elbow: elbow }); // 儲存肩關節與手肘關節供擺臂使用
  } // 結束左右手腳關節建立
  torso.receiveShadow = true; // 讓膠囊軀幹接收柔和陰影
  return { group: person, legs: legs, arms: arms, petLegs: details.petLegs }; // 回傳角色模型與人物及寵物可動關節
} // 結束行人建立函式

function createSkateboard() { // 建立包含可旋轉輪子的低多邊形滑板
  const skateboard = new THREE.Group(); // 建立滑板根群組
  const deckMaterial = makeMaterial(0xe0a44c); // 建立暖橘色滑板板面材質
  const gripMaterial = makeMaterial(0x394251); // 建立深色止滑板面材質
  const truckMaterial = makeMaterial(0xb8c3c8); // 建立銀灰色滑板支架材質
  const wheelMaterial = makeMaterial(0x586783); // 建立藍灰色滑板輪材質
  addBox(skateboard, 0.98, 0.08, 0.34, deckMaterial, 0, 0.32, 0); // 建立滑板木質板身
  addBox(skateboard, 0.78, 0.012, 0.26, gripMaterial, 0, 0.366, 0); // 建立板面止滑層
  const wheels = []; // 儲存四個滑板輪供轉動動畫使用
  for (const x of [-0.34, 0.34]) { // 在板身前後端建立輪架
    addCylinderBetween(skateboard, new THREE.Vector3(x, 0.23, -0.27), new THREE.Vector3(x, 0.23, 0.27), 0.035, truckMaterial, 6); // 建立橫跨板身的金屬輪架
    for (const side of [-1, 1]) { // 在每側各建立一個可旋轉滑板輪
      const wheel = new THREE.Group(); // 建立單一滑板輪旋轉群組
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 6, 10), wheelMaterial); // 建立小型多面體輪胎
      tire.castShadow = true; // 讓滑板輪投射陰影
      wheel.add(tire); // 將輪胎加入旋轉群組
      for (let spokeIndex = 0; spokeIndex < 6; spokeIndex += 1) { // 加入輻條使輪子旋轉清楚可見
        const spokeAngle = (spokeIndex / 6) * Math.PI * 2; // 計算目前輪輻的角度
        const spokeEnd = new THREE.Vector3(Math.cos(spokeAngle) * 0.095, Math.sin(spokeAngle) * 0.095, 0); // 設定輪輻外側端點
        addCylinderBetween(wheel, new THREE.Vector3(0, 0, 0), spokeEnd, 0.009, truckMaterial, 4); // 建立細金屬輪輻
      } // 結束單輪輻條建立
      wheel.position.set(x, 0.14, side * 0.28); // 將輪子放到板身下方兩側
      skateboard.add(wheel); // 將輪子加入滑板
      wheels.push(wheel); // 保存輪子供動畫更新
    } // 結束單側輪子建立
  } // 結束前後輪架建立
  return { group: skateboard, wheels: wheels }; // 回傳滑板與可旋轉輪子
} // 結束滑板模型建立函式

function createSkater(appearance) { // 建立不帶寵物的滑板手與滑板模型
  const skaterAppearance = Object.assign({}, appearance, { pet: false }); // 強制滑板手不攜帶寵物
  const rider = createWalker(skaterAppearance); // 使用球頭膠囊四肢建立滑板手
  const skateboard = createSkateboard(); // 建立滑板與輪子
  const group = new THREE.Group(); // 建立滑板手與滑板共用的移動群組
  rider.group.position.y = 0.28; // 讓滑板手雙腳自然站在板面上
  rider.group.rotation.y = Math.PI / 2; // 讓滑板手側身站立並使雙腳沿著滑板長度排列
  group.add(skateboard.group); // 將滑板置於移動群組底部
  group.add(rider.group); // 將滑板手放到滑板上方
  return { group: group, walker: rider, skateboard: skateboard }; // 回傳滑板手關節與滑板輪動畫資料
} // 結束滑板手模型建立函式

function randomBetween(minimum, maximum) { // 在指定範圍內產生不規則隨機數值
  return minimum + Math.random() * (maximum - minimum); // 回傳範圍內的隨機位置或動畫相位
} // 結束隨機數值函式

function randomIslandPoint(islandIndex, range = 1.7) { // 在指定島嶼的安全內部區域取隨機點
  const center = islandCenters[islandIndex]; // 取得目標島嶼中心
  return new THREE.Vector3(center.x + randomBetween(-range, range), 0, center.z + randomBetween(-range, range)); // 回傳不靠近島邊的隨機地面座標
} // 結束島上隨機座標函式

function releaseBridge(person) { // 釋放角色完成穿越的橋梁通行權
  if (person.bridgeReservation === null) return; // 沒有保留橋梁時不需處理
  bridgeReservations[person.bridgeReservation] = null; // 讓其他角色可以使用這座橋
  person.bridgeReservation = null; // 清除角色持有的橋梁編號
} // 結束橋梁通行權釋放函式

function isOnBridgePosition(position) { // 判斷角色目前是否位於橋面中央區域
  for (const bridge of bridgeSegments) { // 逐一檢查橋梁所在範圍
    const relative = new THREE.Vector3(position.x - bridge.start.x, 0, position.z - bridge.start.z); // 計算角色相對橋頭的水平位置
    const along = relative.dot(bridge.direction); // 計算角色沿橋梁方向的距離
    const lateral = Math.abs(relative.x * bridge.direction.z - relative.z * bridge.direction.x); // 計算角色離橋梁中心線的距離
    if (along >= 0 && along <= bridge.length && lateral <= 1.02) return true; // 確認角色位於橋板範圍
  } // 結束橋面位置檢查
  return false; // 角色目前不在任何橋面上
} // 結束橋面位置判斷

function nearestIslandIndex(position) { // 找出角色所在位置最近的島嶼
  let nearestIndex = 0; // 預設最近島嶼索引
  let nearestDistance = Infinity; // 預設最近島嶼距離
  for (let index = 0; index < islandCenters.length; index += 1) { // 逐一比較角色與各島中心距離
    const distance = position.distanceToSquared(islandCenters[index]); // 計算水平位置的平方距離
    if (distance < nearestDistance) { // 找到更靠近的島嶼時更新索引
      nearestDistance = distance; // 保存目前最短距離
      nearestIndex = index; // 保存最近島嶼編號
    } // 結束最近距離更新
  } // 結束島嶼距離比較
  return nearestIndex; // 回傳最近島嶼索引
} // 結束最近島嶼查找

function beginRandomRoute(person) { // 為角色隨機選擇島內漫遊或跨島橋梁行程
  const options = []; // 儲存目前島嶼可用的鄰接橋梁
  for (let index = 0; index < bridgeSegments.length; index += 1) { // 搜尋連接目前島嶼且尚未被占用的橋
    const bridge = bridgeSegments[index]; // 取得目前橋梁
    if (bridgeReservations[index] !== null) continue; // 略過正在使用中的橋梁
    if (bridge.startIsland === person.islandIndex || bridge.endIsland === person.islandIndex) options.push({ bridge: bridge, index: index }); // 收集可由目前島嶼前往的橋梁
  } // 結束可用橋梁搜尋
  const route = new THREE.CurvePath(); // 建立本次點到點移動路徑
  let destinationIsland = person.islandIndex; // 預設本次旅程留在目前島嶼
  let crossing = false; // 記錄本次旅程是否跨越橋梁
  if (options.length > 0 && Math.random() < 0.34) { // 偶爾選擇鄰島，避免持續繞固定路線
    const choice = options[Math.floor(Math.random() * options.length)]; // 隨機挑選一座可用橋梁
    const bridge = choice.bridge; // 取得被選中的橋梁資料
    const forward = bridge.startIsland === person.islandIndex; // 判斷目前角色是否沿橋梁原方向前進
    const direction = forward ? bridge.direction.clone() : bridge.direction.clone().negate(); // 取得角色實際跨橋方向
    const normal = new THREE.Vector3(direction.z, 0, -direction.x); // 計算橋面上角色專屬的側向位置
    const entry = (forward ? bridge.start : bridge.end).clone().addScaledVector(normal, person.lane); // 將入口偏移至步行或滑板側道
    const exit = (forward ? bridge.end : bridge.start).clone().addScaledVector(normal, person.lane); // 將出口保持在同一側道
    destinationIsland = forward ? bridge.endIsland : bridge.startIsland; // 設定跨橋後所在島嶼
    const approachControl = person.position.clone().addScaledVector(person.heading, 0.8); // 沿角色當前朝向平順接近橋口
    const approachHandle = entry.clone().addScaledVector(direction, -1.35); // 將接橋曲線的末端控制在島面範圍
    const arrivalHandle = exit.clone().addScaledVector(direction, 1.35); // 將離橋曲線的起點控制在目的島範圍
    const arrival = randomIslandPoint(destinationIsland, 2.4); // 在目的島分散挑選跨島目的地
    const arrivalDirection = arrival.clone().sub(exit).normalize(); // 計算角色離橋後的行進方向
    const destinationControl = arrival.clone().addScaledVector(arrivalDirection, -0.65); // 讓離橋路線末端朝向目的地
    route.add(new THREE.CubicBezierCurve3(person.position.clone(), approachControl, approachHandle, entry)); // 在出發島面內平順接近橋口
    route.add(new THREE.LineCurve3(entry, exit)); // 只沿實際橋面直線穿越水面
    route.add(new THREE.CubicBezierCurve3(exit, arrivalHandle, destinationControl, arrival)); // 平順離橋並進入目的島
    bridgeReservations[choice.index] = person; // 保留橋梁避免迎面角色互相穿模
    person.bridgeReservation = choice.index; // 記錄角色目前預約的橋梁
    crossing = true; // 標記本次路徑包含跨島移動
  } else { // 留在島上進行隨機漫遊
    const destination = randomIslandPoint(person.islandIndex, 2.4); // 在島上較分散的位置挑選下一個停留點
    const departureControl = person.position.clone().addScaledVector(person.heading, 0.8); // 沿角色當前朝向平順離開目前位置
    const destinationDirection = destination.clone().sub(person.position).normalize(); // 計算島內路徑的目的方向
    const arrivalControl = destination.clone().addScaledVector(destinationDirection, -0.65); // 讓路徑末端順著目的方向抵達
    route.add(new THREE.CubicBezierCurve3(person.position.clone(), departureControl, arrivalControl, destination)); // 使用平滑曲線在島內移動
  } // 結束本次路徑種類選擇
  person.route = route; // 設定角色目前要走的隨機路徑
  person.routeLength = Math.max(route.getLength(), 0.001); // 計算本次路徑長度並避免零長度造成無效進度
  person.distance = 0; // 從新路徑起點開始前進
  person.destinationIsland = destinationIsland; // 保存到達路徑終點後的島嶼
  person.crossing = crossing; // 保存本次路徑是否正在跨島
} // 結束隨機路徑選擇函式

function isLandPosition(position) { // 確認角色位置落在島面或橋面上
  const islandHalf = platformSize / 2 - 0.1; // 以草地表面實際邊界作為島面範圍
  for (const center of islandCenters) { // 逐一檢查四座島嶼的平台範圍
    if (Math.abs(position.x - center.x) <= islandHalf && Math.abs(position.z - center.z) <= islandHalf) return true; // 島面內的位置可以通行
  } // 結束島面範圍檢查
  for (const bridge of bridgeSegments) { // 檢查角色是否位於任一橋面範圍
    const relative = new THREE.Vector3(position.x - bridge.start.x, 0, position.z - bridge.start.z); // 計算相對橋頭的平面位置
    const along = relative.dot(bridge.direction); // 計算角色沿橋梁方向的位置
    const lateral = Math.abs(relative.x * bridge.direction.z - relative.z * bridge.direction.x); // 計算角色離橋面中心線的距離
    if (along >= -0.08 && along <= bridge.length + 0.08 && lateral <= 1.0) return true; // 只允許角色留在橋板有效寬度內
  } // 結束橋面範圍檢查
  return false; // 不在島面或橋面上的位置一律禁止
} // 結束陸地範圍檢查函式

function getCharacterCollisionRadius(kind, appearance) { // 依角色與寵物尺寸取得安全碰撞半徑
  if (kind === "skater") return 1.0; // 滑板手使用與滑板及四輪相符的安全半徑
  return appearance.pet ? 1.25 : 0.55; // 步行者攜帶寵物時加上牽繩與寵物所需空間
} // 結束角色碰撞半徑計算

function collidesWithPerson(position, person) { // 檢查移動目標是否會與其他角色重疊
  for (const other of animatedPeople) { // 逐一檢查場景中的其他步行者與滑板手
    if (other === person) continue; // 不與角色本身比較
    const dx = position.x - other.group.position.x; // 計算兩角色的 X 軸距離
    const dz = position.z - other.group.position.z; // 計算兩角色的 Z 軸距離
    const personRadius = getCharacterCollisionRadius(person.kind, person.appearance); // 依移動角色與寵物尺寸計算半徑
    const otherRadius = getCharacterCollisionRadius(other.kind, other.appearance); // 取得另一角色與寵物的碰撞半徑
    const minimumDistance = personRadius + otherRadius + 0.5; // 留出明顯的角色與寵物錯身空間
    if (dx * dx + dz * dz < minimumDistance * minimumDistance) return true; // 距離不足時改道避免人物與車體相撞
  } // 結束角色碰撞檢查
  return false; // 目標位置與其他角色保持安全間隔
} // 結束角色碰撞檢查函式

function getPersonPositionAhead(person, seconds) { // 預測角色在短時間後的移動位置
  if (!person.route || person.routeLength <= 0) return person.position.clone(); // 靜止角色維持目前位置
  const futureDistance = Math.min(person.distance + person.speed * seconds, person.routeLength); // 推算角色未來沿路徑前進的距離
  return person.route.getPointAt(futureDistance / person.routeLength); // 回傳未來路徑上的位置
} // 結束角色位置預測

function routeHasPredictedCollision(person, route, routeLength, startDistance, horizon = 1.5) { // 提前檢查路徑是否會與其他角色相遇
  const sampleTimes = [horizon / 3, horizon * 2 / 3, horizon]; // 以數個未來時刻檢查交會風險
  for (const other of animatedPeople) { // 逐一預測其他角色的行進位置
    if (other === person) continue; // 忽略角色本身
    if (person.priority < other.priority) continue; // 優先序較高者維持原路，避免雙方同時改道
    const personRadius = getCharacterCollisionRadius(person.kind, person.appearance); // 取得目前角色碰撞半徑
    const otherRadius = getCharacterCollisionRadius(other.kind, other.appearance); // 取得對方角色碰撞半徑
    const safeDistance = personRadius + otherRadius + 0.75; // 提早預留更大的錯身空間
    const currentDistance = person.position.distanceTo(other.position); // 計算兩角色目前的水平距離
    const maxReach = (person.speed + other.speed) * horizon + safeDistance; // 計算預測時段內可能接近的最大距離
    if (currentDistance > maxReach) continue; // 忽略短時間內不可能相遇的遠處角色
    for (const seconds of sampleTimes) { // 比較雙方在各預測時刻的位置
      const progress = Math.min((startDistance + person.speed * seconds) / routeLength, 1); // 推算目前路徑角色的未來進度
      const personPosition = route.getPointAt(progress); // 取得目前路徑角色的未來位置
      const otherPosition = getPersonPositionAhead(other, seconds); // 取得另一角色的未來位置
      const dx = personPosition.x - otherPosition.x; // 計算未來水平間距
      const dz = personPosition.z - otherPosition.z; // 計算未來深度間距
      if (dx * dx + dz * dz < safeDistance * safeDistance) return true; // 兩條路徑將過近時提早避讓
    } // 結束各時刻路徑比較
  } // 結束所有角色未來位置檢查
  return false; // 預測時間內不會與其他角色過近
} // 結束路徑預測碰撞檢查

function getRouteAvoidanceDirection(person, route, routeLength, startDistance) { // 依最接近的預測交會點決定側向避讓方向
  let closestGap = Infinity; // 保存最近一次預測交會的間距
  let avoidanceDirection = null; // 保存對應的側向避讓方向
  const horizon = 1.5; // 與路徑預測使用相同的提前時間
  for (const other of animatedPeople) { // 逐一搜尋可能交會的其他角色
    if (other === person) continue; // 忽略角色本身
    const safeDistance = getCharacterCollisionRadius(person.kind, person.appearance) + getCharacterCollisionRadius(other.kind, other.appearance) + 0.75; // 計算需要保留的錯身距離
    if (person.position.distanceTo(other.position) > (person.speed + other.speed) * horizon + safeDistance) continue; // 忽略短時間內不會接近的角色
    for (let sample = 1; sample <= 10; sample += 1) { // 密集取樣以找出最接近的預測交會時刻
      const seconds = (horizon * sample) / 10; // 計算目前預測時間
      const progress = Math.min((startDistance + person.speed * seconds) / routeLength, 1); // 推算角色沿目前路徑的進度
      const personPosition = route.getPointAt(progress); // 取得角色的預測位置
      const otherPosition = getPersonPositionAhead(other, seconds); // 取得對方角色的預測位置
      const offset = personPosition.clone().sub(otherPosition); // 計算兩角色未來位置的分離方向
      const gap = offset.length(); // 計算預測交會時的最短間距
      if (gap >= safeDistance + 0.9 || gap >= closestGap) continue; // 忽略安全或不如目前威脅接近的時刻
      if (offset.lengthSq() < 0.04) { // 兩條路徑幾乎正面相交時改用行進方向的側向量
        const tangent = route.getTangentAt(progress); // 取得角色接近交會點時的切線方向
        offset.set(tangent.z, 0, -tangent.x); // 固定往行進方向右側錯開
      } // 結束正面交會的側向處理
      avoidanceDirection = offset.normalize(); // 儲存最接近威脅的遠離方向
      closestGap = gap; // 更新目前最接近的預測間距
    } // 結束未來交會時刻搜尋
  } // 結束其他角色搜尋
  if (avoidanceDirection) return avoidanceDirection; // 有預測交會時回傳明確的側向避讓方向
  const tangent = route.getTangentAt(Math.min(startDistance / routeLength, 1)); // 取得目前路線的前進方向
  return new THREE.Vector3(tangent.z, 0, -tangent.x).normalize(); // 沒有明確威脅時仍往行進方向右側輕微錯開
} // 結束側向避讓方向計算

function normalizeCharacterAppearance(options) { // 為角色外觀選項補上安全且可自訂的預設值
  return { shirtColor: options.shirtColor === undefined ? 0xe77b67 : options.shirtColor, hairColor: options.hairColor === undefined ? 0x493326 : options.hairColor, hat: options.hat === true, hatColor: options.hatColor === undefined ? 0x536d9b : options.hatColor, backpack: options.backpack === true, backpackColor: options.backpackColor === undefined ? 0x795b43 : options.backpackColor, pet: options.pet === true, petColor: options.petColor === undefined ? 0xb77b50 : options.petColor, petBreed: options.petBreed || "shiba" }; // 回傳完整角色造型設定
} // 結束角色外觀選項正規化

function disposeCharacterModel(group) { // 移除舊角色模型前釋放其專屬 GPU 資源
  const geometries = new Set(); // 避免重複釋放共用幾何
  const materials = new Set(); // 避免重複釋放共用材質
  group.traverse(function (object) { // 逐一檢查角色模型中的網格
    if (object.isSprite) { if (object.material.map) object.material.map.dispose(); object.material.dispose(); return; } // 釋放玩家名稱標籤的貼圖與材質
    if (!object.isMesh) return; // 略過非網格物件
    if (object.geometry && !geometries.has(object.geometry)) { geometries.add(object.geometry); object.geometry.dispose(); } // 釋放角色幾何
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material]; // 統一處理單一或多重材質
    for (const material of objectMaterials) { if (material && !materials.has(material)) { materials.add(material); material.dispose(); } } // 釋放角色材質
  }); // 結束角色網格資源檢查
} // 結束角色模型資源釋放函式

function createPlayerNameTag(name) { // 建立顯示在玩家頭頂的暱稱標籤
  const canvas = document.createElement("canvas"); // 建立文字貼圖畫布
  canvas.width = 320; // 設定文字貼圖寬度
  canvas.height = 64; // 設定文字貼圖高度
  const context = canvas.getContext("2d"); // 取得畫布繪圖環境
  if (!context) throw new Error("無法建立玩家暱稱畫布。"); // 明確回報畫布環境不可用
  context.fillStyle = "rgba(35, 54, 68, 0.82)"; // 設定暱稱底色
  context.fillRect(4, 4, 312, 56); // 繪製暱稱背景底板
  context.fillStyle = "#ffffff"; // 設定暱稱文字顏色
  context.font = "bold 28px system-ui, sans-serif"; // 設定清晰的暱稱字型
  context.textAlign = "center"; // 將暱稱水平置中
  context.textBaseline = "middle"; // 將暱稱垂直置中
  context.fillText(name, 160, 32, 292); // 繪製玩家輸入的暱稱
  const texture = new THREE.CanvasTexture(canvas); // 將文字畫布轉為 Three.js 貼圖
  texture.colorSpace = THREE.SRGBColorSpace; // 使用正確的螢幕色彩空間
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })); // 建立永遠面向攝影機的名稱標籤
  sprite.position.set(0, 2.48, 0); // 將標籤放在角色頭頂上方
  sprite.scale.set(1.6, 0.34, 1); // 設定名稱標籤尺寸
  return sprite; // 回傳玩家暱稱標籤
} // 結束玩家暱稱標籤建立函式

function updatePlayerNameTag(person, name) { // 更新玩家暱稱並重繪頭頂標籤
  person.nickname = name.trim() || "玩家"; // 儲存暱稱並提供空白名稱預設值
  if (person.nameTag) { person.group.remove(person.nameTag); disposeCharacterModel(person.nameTag); } // 釋放舊暱稱標籤資源
  person.nameTag = createPlayerNameTag(person.nickname); // 建立更新後的暱稱標籤
  person.group.add(person.nameTag); // 將新暱稱標籤加入玩家模型
} // 結束玩家暱稱更新函式

function rebuildCharacterModel(person) { // 依照目前外觀重建角色並保留移動狀態
  const oldGroup = person.group; // 暫存待更換的角色模型
  const position = oldGroup.position.clone(); // 保存角色目前的世界位置
  const rotation = oldGroup.rotation.clone(); // 保存角色目前的面向
  scene.remove(oldGroup); // 從場景移除舊角色模型
  disposeCharacterModel(oldGroup); // 釋放舊模型佔用的 GPU 資源
  if (person.kind === "skater") { // 重建滑板手及其滑板
    const skater = createSkater(person.appearance); // 建立套用新外觀的滑板手
    person.group = skater.group; // 更新角色根群組
    person.walker = skater.walker; // 更新手腳關節動畫參照
    person.skateboard = skater.skateboard; // 更新滑板輪子動畫參照
  } else { // 重建步行者
    const walker = createWalker(person.appearance); // 建立套用新外觀的步行者
    person.group = walker.group; // 更新角色根群組
    person.walker = walker; // 更新手腳關節動畫參照
    if (person.kind === "player") { person.nameTag = createPlayerNameTag(person.nickname); person.group.add(person.nameTag); } // 為玩家重建頭頂暱稱標籤
  } // 結束角色種類判斷
  person.group.position.copy(position); // 還原角色目前的位置
  person.group.rotation.copy(rotation); // 還原角色目前的面向
  scene.add(person.group); // 將新角色模型重新加入場景
} // 結束角色模型重建函式

function createCharacterSettings() { // 建立右上角人物外觀設定面板
  const wrapper = document.createElement("section"); // 建立設定面板外層
  wrapper.className = "scene-settings"; // 指定設定面板樣式
  const toggle = document.createElement("button"); // 建立右上角設定開關
  toggle.className = "scene-settings-toggle"; // 指定設定按鈕樣式
  toggle.type = "button"; // 避免按鈕觸發表單提交
  toggle.textContent = "⚙ 設定"; // 顯示設定按鈕文字
  toggle.setAttribute("aria-expanded", "false"); // 初始表示面板收合
  const panel = document.createElement("div"); // 建立面板內容容器
  panel.className = "scene-settings-panel"; // 指定面板容器樣式
  panel.hidden = true; // 初始隱藏設定內容
  const heading = document.createElement("h2"); // 建立面板標題
  heading.textContent = "人物設定"; // 設定面板標題文字
  panel.appendChild(heading); // 將標題加入面板
  const personSelect = document.createElement("select"); // 建立角色選擇器
  personSelect.multiple = false; // 限制設定面板一次只能選取一位人物
  personSelect.setAttribute("aria-label", "選擇人物"); // 提供角色選擇器的無障礙名稱
  animatedPeople.forEach(function (person, index) { // 將場景中的每個人物加入選單
    const option = document.createElement("option"); // 建立人物選項
    const kind = person.kind === "player" ? "玩家" : person.kind === "skater" ? "滑板手" : "步行者"; // 取得人物類型的繁體中文名稱
    const count = animatedPeople.slice(0, index + 1).filter(function (item) { return item.kind === person.kind; }).length; // 計算同類人物編號
    option.value = String(index); // 使用人物陣列索引作為選項值
    option.textContent = person.kind === "player" ? kind : kind + " " + count; // 顯示角色類型與編號
    personSelect.appendChild(option); // 將人物選項加入選單
  }); // 結束人物清單建立
  panel.appendChild(createSettingsLabel("選擇人物", personSelect)); // 加入人物選擇欄位
  const nicknameInput = document.createElement("input"); // 建立玩家暱稱輸入欄位
  nicknameInput.type = "text"; // 設定暱稱欄位為文字輸入
  nicknameInput.maxLength = 18; // 限制暱稱長度避免標籤過寬
  nicknameInput.placeholder = "輸入玩家暱稱"; // 顯示暱稱輸入提示
  const nicknameRow = createSettingsLabel("玩家暱稱", nicknameInput); // 建立玩家暱稱設定列
  panel.appendChild(nicknameRow); // 將暱稱設定列加入面板
  const shirtColorInput = document.createElement("input"); // 建立玩家上衣顏色選擇器
  shirtColorInput.type = "color"; // 設定上衣顏色欄位為色彩選擇器
  const shirtColorRow = createSettingsLabel("上衣顏色", shirtColorInput); // 建立玩家上衣顏色設定列
  panel.appendChild(shirtColorRow); // 將上衣顏色設定列加入面板
  const hairColorInput = document.createElement("input"); // 建立玩家頭髮顏色選擇器
  hairColorInput.type = "color"; // 設定頭髮顏色欄位為色彩選擇器
  const hairColorRow = createSettingsLabel("頭髮顏色", hairColorInput); // 建立玩家頭髮顏色設定列
  panel.appendChild(hairColorRow); // 將頭髮顏色設定列加入面板
  const hatToggle = document.createElement("input"); // 建立帽子配件開關
  hatToggle.type = "checkbox"; // 設定為核取方塊
  panel.appendChild(createSettingsLabel("戴帽子", hatToggle)); // 加入帽子配件開關
  const backpackToggle = document.createElement("input"); // 建立背包配件開關
  backpackToggle.type = "checkbox"; // 設定為核取方塊
  panel.appendChild(createSettingsLabel("背背包", backpackToggle)); // 加入背包配件開關
  const petToggle = document.createElement("input"); // 建立寵物開關
  petToggle.type = "checkbox"; // 設定為核取方塊
  panel.appendChild(createSettingsLabel("攜帶寵物", petToggle)); // 加入寵物開關
  const breedSelect = document.createElement("select"); // 建立寵物品種選擇器
  breedSelect.setAttribute("aria-label", "寵物品種"); // 提供品種選擇器的無障礙名稱
  const breeds = [["shiba", "柴犬"], ["corgi", "柯基"], ["poodle", "貴賓犬"], ["labrador", "拉布拉多"]]; // 設定可選寵物品種
  for (const breed of breeds) { const option = document.createElement("option"); option.value = breed[0]; option.textContent = breed[1]; breedSelect.appendChild(option); } // 加入各種寵物品種選項
  panel.appendChild(createSettingsLabel("寵物品種", breedSelect)); // 加入寵物品種欄位
  wrapper.appendChild(toggle); // 將開關按鈕加入面板外層
  wrapper.appendChild(panel); // 將設定內容加入面板外層
  document.body.appendChild(wrapper); // 將設定 UI 加入網頁
  function selectedPerson() { return animatedPeople[Number(personSelect.value)]; } // 取得目前選取的人物
  function syncControls() { // 依目前人物外觀更新控制項狀態
    const person = selectedPerson(); // 取得選取的人物
    if (!person) return; // 沒有角色時停止更新控制項
    const isPlayer = person.kind === "player"; // 判斷目前是否選取玩家角色
    nicknameRow.hidden = !isPlayer; // 只在選取玩家時顯示暱稱欄位
    shirtColorRow.hidden = !isPlayer; // 只在選取玩家時顯示上衣顏色欄位
    hairColorRow.hidden = !isPlayer; // 只在選取玩家時顯示頭髮顏色欄位
    nicknameInput.value = isPlayer ? person.nickname : ""; // 載入玩家暱稱
    shirtColorInput.value = colorToHex(person.appearance.shirtColor); // 載入玩家上衣顏色
    hairColorInput.value = colorToHex(person.appearance.hairColor); // 載入玩家頭髮顏色
    hatToggle.checked = person.appearance.hat; // 顯示人物目前的帽子狀態
    backpackToggle.checked = person.appearance.backpack; // 顯示人物目前的背包狀態
    const canHavePet = person.kind !== "skater"; // 判斷目前人物是否允許攜帶寵物
    petToggle.checked = canHavePet && person.appearance.pet; // 顯示人物目前的寵物設定
    petToggle.disabled = !canHavePet; // 禁止滑板手使用寵物開關
    breedSelect.value = person.appearance.petBreed; // 顯示目前寵物品種
    breedSelect.disabled = !canHavePet || !person.appearance.pet; // 僅允許攜帶寵物的人物選擇品種
  } // 結束控制項狀態同步
  function applyControls(event) { // 將控制項設定套用到選取人物
    const person = selectedPerson(); // 取得選取的人物
    if (!person) return; // 沒有角色時停止套用設定
    if (person.kind === "player" && event.target === shirtColorInput) person.appearance.shirtColor = parseInt(shirtColorInput.value.slice(1), 16); // 單獨套用玩家上衣顏色
    if (person.kind === "player" && event.target === hairColorInput) person.appearance.hairColor = parseInt(hairColorInput.value.slice(1), 16); // 單獨套用玩家頭髮顏色
    person.appearance.hat = hatToggle.checked; // 套用帽子開關
    person.appearance.backpack = backpackToggle.checked; // 套用背包開關
    person.appearance.pet = person.kind !== "skater" && petToggle.checked; // 只允許步行者與玩家攜帶寵物
    person.appearance.petBreed = breedSelect.value; // 套用寵物品種
    if (person.appearance.pet) person.appearance.petColor = getPetBreedColor(person.appearance.petBreed); // 依寵物品種更新毛色
    rebuildCharacterModel(person); // 即時重建人物外觀並保留其行進狀態
    syncControls(); // 同步更新受人物類型限制的控制項
  } // 結束設定套用
  toggle.addEventListener("click", function () { panel.hidden = !panel.hidden; toggle.setAttribute("aria-expanded", String(!panel.hidden)); }); // 點擊設定按鈕展開或收合面板
  personSelect.addEventListener("change", syncControls); // 切換人物時載入其外觀設定
  nicknameInput.addEventListener("input", function () { const person = selectedPerson(); if (person && person.kind === "player") updatePlayerNameTag(person, nicknameInput.value); }); // 即時更新玩家暱稱
  for (const input of [shirtColorInput, hairColorInput, hatToggle, backpackToggle, petToggle, breedSelect]) input.addEventListener("change", applyControls); // 任一外觀設定變更時即時套用
  syncControls(); // 初始化設定控制項
} // 結束人物外觀設定面板

function createSettingsLabel(text, control) { // 建立設定欄位的標題與控制項
  const label = document.createElement("label"); // 建立可點擊的欄位標籤
  label.className = "scene-settings-row"; // 指定欄位列樣式
  const title = document.createElement("span"); // 建立欄位說明文字
  title.textContent = text; // 設定欄位繁體中文名稱
  label.appendChild(title); // 將欄位說明加入標籤
  label.appendChild(control); // 將控制項加入標籤
  return label; // 回傳完成的設定欄位
} // 結束設定欄位建立函式

function getPetBreedColor(breed) { // 依寵物品種回傳容易辨識的毛色
  const colors = { shiba: 0xc47a43, corgi: 0xd89556, poodle: 0xb58a68, labrador: 0xd6b36f }; // 設定柴犬柯基貴賓與拉布拉多代表色
  return colors[breed] || colors.shiba; // 回傳指定品種毛色並以柴犬作為安全預設
} // 結束品種毛色選擇

function colorToHex(color) { // 將數值色彩轉成 HTML 色彩欄位字串
  return "#" + color.toString(16).padStart(6, "0"); // 回傳六位十六進位色碼
} // 結束 HTML 色彩字串轉換

function addMovingPerson(kind, options, speed, islandIndex, lane) { // 建立一位外觀可設定的島嶼漫遊角色
  const appearance = normalizeCharacterAppearance(options); // 統一處理上衣頭髮帽子背包與寵物設定
  if (kind === "skater") appearance.pet = false; // 強制所有滑板手都不配有寵物
  const walker = kind === "walker" ? createWalker(appearance) : null; // 依角色種類建立步行者模型
  const skater = kind === "skater" ? createSkater(appearance) : null; // 依角色種類建立禁止帶寵物的滑板手
  const group = kind === "walker" ? walker.group : skater.group; // 取得步行者或滑板手移動群組
  let position = randomIslandPoint(islandIndex); // 在指定島嶼內隨機挑選安全起點
  for (let attempt = 0; attempt < 36; attempt += 1) { // 避免角色初始位置互相重疊
    const tooClose = animatedPeople.some(function (other) { // 檢查目前候選起點與既有角色間距
      const dx = position.x - other.group.position.x; // 計算候選起點與既有角色的 X 軸差
      const dz = position.z - other.group.position.z; // 計算候選起點與既有角色的 Z 軸差
      const personRadius = getCharacterCollisionRadius(kind, appearance); // 依新角色造型計算起始碰撞半徑
      const otherRadius = getCharacterCollisionRadius(other.kind, other.appearance); // 取得既有角色與寵物的碰撞半徑
      const minimumDistance = personRadius + otherRadius + 0.5; // 預留明顯空間避免角色剛出現便互相靠近
      return dx * dx + dz * dz < minimumDistance * minimumDistance; // 起始間距不足時重新抽選
    }); // 結束起始位置碰撞判斷
    if (!tooClose) break; // 找到不重疊位置後停止抽選
    position = randomIslandPoint(islandIndex); // 重新抽取同島內的起始位置
  } // 結束起始位置抽選
  group.position.set(position.x, platformTop, position.z); // 將角色放在陸地範圍內
  group.rotation.y = randomBetween(-Math.PI, Math.PI); // 隨機設定角色初始面向
  const heading = new THREE.Vector3(Math.cos(group.rotation.y), 0, -Math.sin(group.rotation.y)); // 將初始面向保存為平滑路徑方向
  scene.add(group); // 將角色加入場景
  animatedPeople.push({ kind: kind, group: group, walker: walker || skater.walker, skateboard: skater ? skater.skateboard : null, appearance: appearance, heading: heading, speed: speed, lane: lane, priority: animatedPeople.length, islandIndex: islandIndex, position: position, route: null, routeLength: 0, distance: 0, destinationIsland: islandIndex, crossing: false, bridgeReservation: null }); // 儲存角色狀態與固定避讓優先序
} // 結束移動角色建立函式

function addPlayerCharacter(options, nickname, islandIndex) { // 建立由玩家點擊控制的專屬角色
  const appearance = normalizeCharacterAppearance(options); // 正規化玩家可自訂的外觀
  const walker = createWalker(appearance); // 使用步行者骨架建立玩家角色
  let position = randomIslandPoint(islandIndex); // 在指定島嶼抽取玩家起始位置
  for (let attempt = 0; attempt < 36; attempt += 1) { // 避免玩家與其他角色初始重疊
    if (!collidesWithPerson(position, { kind: "player", appearance: appearance })) break; // 找到不會與其他角色碰撞的位置
    position = randomIslandPoint(islandIndex); // 重新抽取同島安全位置
  } // 結束玩家起始位置抽選
  walker.group.position.set(position.x, platformTop, position.z); // 將玩家放在島嶼地面上
  walker.group.rotation.y = randomBetween(-Math.PI, Math.PI); // 隨機設定玩家初始面向
  const person = { kind: "player", group: walker.group, walker: walker, skateboard: null, appearance: appearance, nickname: nickname, nameTag: null, heading: new THREE.Vector3(Math.cos(walker.group.rotation.y), 0, -Math.sin(walker.group.rotation.y)), speed: 2.4, lane: 0, priority: animatedPeople.length, islandIndex: islandIndex, position: position, route: null, routeLength: 0, distance: 0, destinationIsland: islandIndex, crossing: false, bridgeReservation: null, moveTarget: null }; // 儲存玩家外觀、點擊移動狀態與固定避讓優先序
  person.nameTag = createPlayerNameTag(person.nickname); // 建立玩家暱稱標籤
  person.group.add(person.nameTag); // 將暱稱標籤加入玩家模型
  scene.add(person.group); // 將玩家角色加入 3D 場景
  animatedPeople.push(person); // 將玩家納入其他角色的碰撞判斷
  return person; // 回傳玩家供設定面板與點擊控制使用
} // 結束玩家角色建立函式

function updateRemotePlayerCharacters(incomingPlayers, localPlayerId) { // 依伺服器快照建立、更新與移除其他玩家
  if (!scene || !Array.isArray(incomingPlayers)) return; // 場景或玩家快照尚未準備好時停止更新
  const activePlayerIds = new Set(); // 記錄目前仍在線上的其他玩家識別碼
  const shirtColors = [0x4e91c2, 0xc76c7a, 0x57b8a9, 0xe0a44c, 0x9b7ac4, 0x70a86f]; // 為不同角色編號準備可辨識的上衣顏色
  for (const entry of incomingPlayers) { // 逐一處理伺服器廣播的玩家資料
    if (!entry || typeof entry.playerId !== "string" || entry.playerId === localPlayerId) continue; // 略過無效資料與本機玩家
    if (typeof entry.nickname !== "string" || !Number.isInteger(entry.roleId) || entry.roleId < 0 || entry.roleId > 99 || !Number.isFinite(entry.x) || !Number.isFinite(entry.z) || !Number.isFinite(entry.facing)) continue; // 再次檢查遠端玩家欄位型別
    if (Math.abs(entry.x) > 10000 || Math.abs(entry.z) > 10000 || Math.abs(entry.facing) > 10000) continue; // 拒絕超出伺服器允許範圍的遠端資料
    activePlayerIds.add(entry.playerId); // 記錄此玩家仍在線上
    let remote = remoteCharacters.get(entry.playerId); // 查找已建立的遠端角色
    if (!remote) { // 首次看見玩家時建立其角色模型
      const appearance = normalizeCharacterAppearance({ shirtColor: shirtColors[entry.roleId % shirtColors.length], pet: false }); // 依角色編號設定遠端角色外觀
      const walker = createWalker(appearance); // 建立遠端玩家步行角色模型
      remote = { group: walker.group, walker: walker, appearance: appearance, nickname: entry.nickname, position: new THREE.Vector3(entry.x, 0, entry.z), nameTag: null }; // 保存遠端角色模型與位置狀態
      remote.nameTag = createPlayerNameTag(remote.nickname); // 建立遠端玩家頭頂暱稱
      remote.group.add(remote.nameTag); // 將暱稱標籤加入遠端角色模型
      remote.group.position.set(entry.x, platformTop, entry.z); // 將遠端角色放到伺服器回報的位置
      remote.group.rotation.y = entry.facing; // 設定遠端角色面向
      scene.add(remote.group); // 將遠端角色加入 3D 場景
      remoteCharacters.set(entry.playerId, remote); // 保存遠端角色以便後續更新
      continue; // 新角色已套用完整狀態，不需再執行更新
    } // 結束遠端角色初次建立
    const nextPosition = new THREE.Vector3(entry.x, 0, entry.z); // 建立伺服器最新地面位置
    const isMoving = remote.position.distanceToSquared(nextPosition) > 0.0025; // 判斷玩家是否移動以切換行走姿勢
    remote.position.copy(nextPosition); // 更新遠端角色的伺服器位置
    remote.group.position.set(entry.x, platformTop, entry.z); // 更新遠端角色的場景座標
    remote.group.rotation.y = entry.facing; // 更新遠端角色面向
    animateCharacterLimbs(remote.walker, performance.now() / 1000, 1, isMoving ? 0.55 : 0, true, false); // 依位置變化更新遠端角色手腳動畫
    if (remote.nickname !== entry.nickname) updatePlayerNameTag(remote, entry.nickname); // 暱稱更新時同步重繪頭頂標籤
  } // 結束伺服器玩家快照處理
  for (const [remotePlayerId, remote] of remoteCharacters) { // 清除已離線的遠端角色
    if (activePlayerIds.has(remotePlayerId)) continue; // 保留仍在線上的玩家模型
    scene.remove(remote.group); // 從場景移除離線玩家角色
    disposeCharacterModel(remote.group); // 釋放離線玩家角色佔用的 GPU 資源
    remoteCharacters.delete(remotePlayerId); // 從遠端角色清單移除離線玩家
  } // 結束離線玩家清理
} // 結束遠端玩家同步

function findIslandAtPosition(position) { // 依水平座標判斷點擊位置所屬的平台
  const half = platformSize / 2 - 0.1; // 使用草地平台可通行的有效邊界
  for (let index = 0; index < islandCenters.length; index += 1) { // 逐一檢查四座島嶼
    const center = islandCenters[index]; // 取得目前島嶼中心
    if (Math.abs(position.x - center.x) <= half && Math.abs(position.z - center.z) <= half) return index; // 回傳點擊所在島嶼索引
  } // 結束島嶼位置檢查
  return -1; // 點擊位置不在任何島面上
} // 結束島嶼位置查找

function findBridgeAtPosition(position) { // 查找滑鼠點擊所在的橋面
  for (let index = 0; index < bridgeSegments.length; index += 1) { // 逐一檢查橋梁範圍
    const bridge = bridgeSegments[index]; // 取得目前橋梁
    const relative = new THREE.Vector3(position.x - bridge.start.x, 0, position.z - bridge.start.z); // 計算點擊位置相對橋頭的座標
    const along = relative.dot(bridge.direction); // 計算點擊位置沿橋梁方向的距離
    const lateral = Math.abs(relative.x * bridge.direction.z - relative.z * bridge.direction.x); // 計算點擊位置偏離橋中心線的距離
    if (along >= 0 && along <= bridge.length && lateral <= 1) return index; // 回傳點擊所在橋梁索引
  } // 結束橋面範圍檢查
  return -1; // 點擊位置不在橋面上
} // 結束橋梁位置查找

function findBridgePath(startIsland, destinationIsland) { // 以廣度優先搜尋島嶼間的最短橋梁路徑
  const queue = [startIsland]; // 初始化待探索島嶼佇列
  const previousIsland = new Map(); // 記錄每座島嶼的前一個節點
  const previousBridge = new Map(); // 記錄抵達各島所經過的橋梁
  previousIsland.set(startIsland, null); // 標記起點島已經拜訪
  while (queue.length > 0) { // 持續探索尚未拜訪的鄰接島嶼
    const currentIsland = queue.shift(); // 取出下一座待探索島嶼
    if (currentIsland === destinationIsland) break; // 找到目的島後停止搜尋
    for (let index = 0; index < bridgeSegments.length; index += 1) { // 檢查目前島嶼相連的橋梁
      const bridge = bridgeSegments[index]; // 取得目前橋梁
      const nextIsland = bridge.startIsland === currentIsland ? bridge.endIsland : bridge.endIsland === currentIsland ? bridge.startIsland : -1; // 找出橋梁另一端的島嶼
      if (nextIsland < 0 || previousIsland.has(nextIsland)) continue; // 略過不相連或已拜訪的島嶼
      previousIsland.set(nextIsland, currentIsland); // 記錄探索來源
      previousBridge.set(nextIsland, index); // 記錄抵達此島使用的橋梁
      queue.push(nextIsland); // 將鄰島加入搜尋佇列
    } // 結束鄰接橋梁探索
  } // 結束最短路徑搜尋
  if (!previousIsland.has(destinationIsland)) return null; // 沒有連通路徑時回傳空值
  const path = []; // 儲存由起點前往目的地的橋梁索引
  let island = destinationIsland; // 從目的島反向回溯
  while (island !== startIsland) { path.push(previousBridge.get(island)); island = previousIsland.get(island); } // 依前置節點回溯並收集橋梁
  return path.reverse(); // 反轉路徑以便依行進順序通行
} // 結束島嶼橋梁路徑搜尋

function addLandRouteSegment(route, start, end) { // 在單座島面上加入平順移動曲線
  const firstControl = start.clone().lerp(end, 0.34); // 設定曲線前段控制點
  const secondControl = start.clone().lerp(end, 0.68); // 設定曲線後段控制點
  route.add(new THREE.CubicBezierCurve3(start.clone(), firstControl, secondControl, end.clone())); // 加入保持在平台範圍內的平順路段
} // 結束島面移動路段建立

function setPlayerDestination(person, destination) { // 為玩家建立前往點擊地點的島面與橋梁路徑
  let destinationIsland = findIslandAtPosition(destination); // 確認點擊目標所在島嶼
  if (destinationIsland < 0) { // 點擊位置不在島面時檢查是否位於橋上
    const bridgeIndex = findBridgeAtPosition(destination); // 查找滑鼠點擊所在的橋梁
    if (bridgeIndex >= 0) { // 點擊位置位於可通行橋面
      const bridge = bridgeSegments[bridgeIndex]; // 取得目標橋梁
      const startDistance = destination.distanceToSquared(bridge.start); // 計算與橋梁起點的距離
      const endDistance = destination.distanceToSquared(bridge.end); // 計算與橋梁終點的距離
      destinationIsland = startDistance <= endDistance ? bridge.startIsland : bridge.endIsland; // 以較近橋頭作為目的島嶼
    } // 結束橋面目的地判斷
  } // 結束島面或橋面位置判斷
  if (destinationIsland < 0) return false; // 忽略水面或場景外的點擊位置
  const target = destination.clone(); // 複製點擊位置避免修改射線結果
  target.y = 0; // 將路徑點高度設定為角色地面座標
  const start = person.position.clone(); // 從玩家目前地面位置開始規劃
  if (start.distanceToSquared(target) < 0.04) { person.route = null; person.moveTarget = null; return true; } // 點擊目前所在位置時停止移動
  const startIsland = findIslandAtPosition(start); // 取得玩家目前所在島嶼
  const bridgePath = findBridgePath(startIsland < 0 ? nearestIslandIndex(start) : startIsland, destinationIsland); // 搜尋連接玩家與目的島的橋梁
  if (!bridgePath) return false; // 無法連通目的島時不建立路徑
  const route = new THREE.CurvePath(); // 建立玩家點擊移動路徑
  let current = start; // 記錄目前路徑的起始位置
  let currentIsland = startIsland < 0 ? nearestIslandIndex(start) : startIsland; // 記錄目前規劃所在的島嶼
  for (const bridgeIndex of bridgePath) { // 依序加入每座跨島橋梁
    const bridge = bridgeSegments[bridgeIndex]; // 取得目前路徑橋梁
    const forward = bridge.startIsland === currentIsland; // 判斷目前方向是否沿橋梁起點前進
    const direction = forward ? bridge.direction.clone() : bridge.direction.clone().negate(); // 取得角色實際跨橋方向
    const entry = (forward ? bridge.start : bridge.end).clone(); // 取得橋梁入口位置
    const exit = (forward ? bridge.end : bridge.start).clone(); // 取得橋梁出口位置
    addLandRouteSegment(route, current, entry); // 在島面上平順接近橋口
    route.add(new THREE.LineCurve3(entry, exit)); // 僅沿橋面直線通過水面
    current = exit; // 將下一段起點移至橋梁出口
    currentIsland = forward ? bridge.endIsland : bridge.startIsland; // 更新目前所在島嶼
  } // 結束跨島橋梁路段建立
  addLandRouteSegment(route, current, target); // 在目的島面上前往滑鼠點擊位置
  person.route = route; // 套用玩家新的移動路徑
  person.routeLength = Math.max(route.getLength(), 0.001); // 計算路徑長度並防止零長度
  person.distance = 0; // 從新路徑起點開始移動
  person.destinationIsland = destinationIsland; // 設定抵達後的所在島嶼
  person.crossing = bridgePath.length > 0; // 記錄本次路徑是否需要跨橋
  person.moveTarget = target; // 保存目標供碰撞時重新規劃
  return true; // 回報路徑建立成功
} // 結束玩家目的地路徑建立

function handlePlayerPointerClick(event) { // 將滑鼠放開位置轉換為玩家島面移動目標
  if (!playerCharacter || !renderer) return; // 場景或玩家尚未建立時不處理點擊
  const overlay = getStampOverlayData(); // 取得目前集章標籤與面板投影資料
  const clickedStamp = overlay.stamps.find(function (stamp) { return stamp.visible && Math.abs(event.clientX - stamp.x) <= stamp.width / 2 && Math.abs(event.clientY - stamp.y) <= stamp.height / 2; }); // 檢查是否點擊 p5.js 繪製的集章標籤
  if (clickedStamp) { selectStamp(clickedStamp.index); return; } // 點擊標籤時顯示介紹並前往集章點
  const progressPanelClicked = event.clientX >= 18 && event.clientX <= 190 && event.clientY >= 18 && event.clientY <= (overlay.completed ? 110 : 62); // 判斷點擊是否位於左上角進度面板
  const descriptionPanelWidth = Math.min(window.innerWidth - 32, 480); // 取得底部說明面板寬度
  const descriptionPanelClicked = Math.abs(event.clientX - window.innerWidth / 2) <= descriptionPanelWidth / 2 && Math.abs(event.clientY - (window.innerHeight - 52)) <= 36; // 判斷點擊是否位於底部說明面板
  if (progressPanelClicked || descriptionPanelClicked) return; // 點擊介面卡片時不移動玩家
  const bounds = renderer.domElement.getBoundingClientRect(); // 取得渲染畫布實際範圍
  const pointer = new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1); // 將滑鼠座標換算成標準化裝置座標
  const raycaster = new THREE.Raycaster(); // 建立從攝影機穿過點擊位置的射線
  raycaster.setFromCamera(pointer, camera); // 依目前視角設定點擊射線
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -platformTop); // 建立島面高度的水平平面
  const destination = raycaster.ray.intersectPlane(ground, new THREE.Vector3()); // 取得射線與島面高度平面的交點
  if (!destination || !isLandPosition(destination)) return; // 忽略水面或非可行走區域的點擊
  setPlayerDestination(playerCharacter, destination); // 讓玩家移動到點擊的島面位置
} // 結束玩家滑鼠點擊移動處理

function updateSkateboardAnimation(person, delta) { // 持續轉動滑板四個輪子
  for (const wheel of person.skateboard.wheels) { // 逐一更新滑板前後左右輪子
    wheel.rotation.z += (person.speed * delta) / 0.13; // 依滑板輪半徑推進轉動角度
  } // 結束滑板輪子轉動
} // 結束滑板動畫更新函式

function animateCharacterLimbs(character, time, speed, amplitude, animateLegs = true, animatePet = true) { // 讓人物手腳與寵物四肢依步行狀態擺動
  const stride = Math.sin(time * speed * 5) * amplitude; // 計算左右肢體交替擺動的步伐
  if (animateLegs) { // 只讓步行者擺動人物腿部
    character.legs[0].hip.rotation.z = stride * 0.42; // 前後擺動左髖關節
    character.legs[0].knee.rotation.z = Math.max(0, -stride) * 0.32; // 配合左腿擺動彎曲膝關節
    character.legs[1].hip.rotation.z = -stride * 0.42; // 反向擺動右髖關節
    character.legs[1].knee.rotation.z = Math.max(0, stride) * 0.32; // 配合右腿擺動膝關節
  } // 結束人物腿部動畫更新
  character.arms[0].shoulder.rotation.z = -stride * 0.3; // 前後擺動左肩關節
  character.arms[0].elbow.rotation.z = Math.max(0, stride) * 0.12; // 微彎左手肘關節
  character.arms[1].shoulder.rotation.z = stride * 0.3; // 反向擺動右肩關節
  character.arms[1].elbow.rotation.z = Math.max(0, -stride) * 0.12; // 微彎右手肘關節
  for (const leg of character.petLegs) { // 逐一更新前方寵物的四條腿
    leg.group.rotation.z = animatePet ? Math.sin(time * speed * 8 + leg.phase) * 0.42 : 0; // 寵物移動時交替踏步，停止時將腳放回地面
  } // 結束寵物步行動畫
} // 結束四肢關節動畫函式

function createAvoidanceRoute(person, delta, avoidanceDirection) { // 以連續曲線從威脅旁側向繞行
  const start = person.position.clone(); // 從角色目前位置開始改道
  const center = islandCenters[person.islandIndex]; // 取得角色目前所在島嶼中心
  const forward = person.heading.clone(); // 保存目前前進方向以維持改道曲線自然
  const side = avoidanceDirection.clone().normalize(); // 使用預測出的威脅遠離方向
  const directions = [side.clone().addScaledVector(forward, 0.45), side.clone().addScaledVector(forward, -0.45), side, side.clone().addScaledVector(forward, 0.9), side.clone().addScaledVector(forward, -0.9)]; // 先嘗試側向繞開，再微調前後方向
  for (const candidateDirection of directions) { // 搜尋保有側向間距的平順改道
    const direction = candidateDirection.normalize(); // 正規化目前側向改道方向
    const destination = start.clone().addScaledVector(direction, 2.8); // 朝側方移動一段距離，避免僅在碰撞邊緣抖動
    destination.x = THREE.MathUtils.clamp(destination.x, center.x - platformSize / 2 + 0.45, center.x + platformSize / 2 - 0.45); // 將目的地限制在島面 X 軸安全範圍
    destination.z = THREE.MathUtils.clamp(destination.z, center.z - platformSize / 2 + 0.45, center.z + platformSize / 2 - 0.45); // 將目的地限制在島面 Z 軸安全範圍
    if (destination.distanceTo(start) < 1.2) continue; // 避免島邊限制造成過短的無效改道
    const departureControl = start.clone().addScaledVector(forward, 0.25).addScaledVector(direction, 0.75); // 讓角色自然轉向側邊而非突然橫移
    const arrivalControl = destination.clone().addScaledVector(direction, -0.7); // 平順安排側向改道的抵達方向
    const route = new THREE.CurvePath(); // 建立新的避讓路線
    route.add(new THREE.CubicBezierCurve3(start.clone(), departureControl, arrivalControl, destination)); // 以三次貝茲曲線從威脅旁側繞行
    const routeLength = Math.max(route.getLength(), 0.001); // 計算避讓路徑長度並保護零長度情況
    const distance = Math.min(person.speed * delta, routeLength); // 計算本影格沿避讓路線前進的距離
    const progress = distance / routeLength; // 將前進距離換算為曲線比例
    const candidate = route.getPointAt(progress); // 取得本影格避讓路線上的候選位置
    if (!isLandPosition(candidate) || collidesWithPerson(candidate, person) || routeHasPredictedCollision(person, route, routeLength, 0)) continue; // 略過超出陸地或預測會與其他角色過近的路線
    person.route = route; // 套用連續平滑的避讓路徑
    person.routeLength = routeLength; // 保存避讓路徑長度
    person.distance = distance; // 直接推進至本影格候選位置
    person.destinationIsland = person.islandIndex; // 將改道目的地保留在目前島嶼
    person.crossing = false; // 確認避讓路徑不會穿越橋梁
    return { candidate: candidate, distance: distance, progress: progress }; // 回傳已驗證的移動狀態
  } // 結束平順改道方向搜尋
  return null; // 沒有安全路線時保留角色目前位置
} // 結束連續避讓路線建立函式

function updatePeople(time) { // 逐影格更新隨機漫遊並限制角色留在陸地上
  const delta = lastPeopleUpdateTime === null ? 1 / 60 : Math.min(Math.max(time - lastPeopleUpdateTime, 0), 0.05); // 限制單影格步進避免跳出地面
  lastPeopleUpdateTime = time; // 保存目前影格時間供下次計算
  for (const person of animatedPeople) { // 逐一更新玩家、步行者與滑板手
    if (person.kind === "player") collectStampAtPlayer(person); // 檢查玩家目前是否位於集章圓圈內
    if (!person.route && person.kind === "player") { animateCharacterLimbs(person.walker, time, person.speed, 0, true, false); continue; } // 玩家尚未收到移動目標時保持站立
    if (!person.route) beginRandomRoute(person); // 自動漫遊角色路徑結束後立即選擇下一個目的地
    if (person.kind === "skater") updateSkateboardAnimation(person, delta); // 持續轉動滑板底部四個輪子
    animateCharacterLimbs(person.walker, time, person.speed, person.kind === "skater" ? 0.58 : 1, person.kind !== "skater", true); // 行走者與玩家移動時擺腿並固定滑板手雙腳
    let nextDistance = Math.min(person.distance + person.speed * delta, person.routeLength); // 計算本影格預計前進距離
    let progress = nextDistance / person.routeLength; // 將預計前進距離換算為曲線比例
    let candidate = person.route.getPointAt(progress); // 取得目前路徑的候選位置
    if (!isLandPosition(candidate) || collidesWithPerson(candidate, person) || routeHasPredictedCollision(person, person.route, person.routeLength, person.distance)) { // 禁止踏出島面或橋面並提前避免角色交會
      if (person.crossing && isOnBridgePosition(person.position)) continue; // 橋上持續保留路徑避免改道走入水面
      if (person.kind === "player") { // 玩家受阻時保留點擊目標並等待重新規劃
        const target = person.moveTarget && person.moveTarget.clone(); // 暫存玩家原本點擊的目的地
        person.route = null; // 清除目前受阻的玩家路徑
        person.distance = 0; // 重設受阻路徑進度
        person.crossing = false; // 清除舊路徑跨橋狀態
        if (target) setPlayerDestination(person, target); // 依原目的地重新規劃玩家路徑
        continue; // 本影格等待新路徑再繼續移動
      } // 結束玩家路徑碰撞處理
      const avoidanceDirection = getRouteAvoidanceDirection(person, person.route, person.routeLength, person.distance); // 在清除受阻路徑前記錄應避讓的方向
      if (person.crossing) person.islandIndex = nearestIslandIndex(person.position); // 改道前更新角色所在島嶼
      releaseBridge(person); // 釋放舊路徑可能占用的橋梁
      person.route = null; // 取消目前受阻的路徑
      person.distance = 0; // 從目前位置重新規劃路徑
      person.crossing = false; // 清除舊的跨島狀態
      let foundDetour = false; // 記錄是否成功找到可立即前進的替代路徑
      const sideStep = createAvoidanceRoute(person, delta, avoidanceDirection); // 優先建立直接遠離威脅的側向繞行路徑
      if (sideStep) { // 找到不會碰撞的側向路徑時立即採用
        nextDistance = sideStep.distance; // 套用側向路徑本影格的前進距離
        progress = sideStep.progress; // 套用側向路徑的曲線進度
        candidate = sideStep.candidate; // 套用已驗證安全的側向位置
        foundDetour = true; // 記錄已成功側向避讓
      } // 結束側向路徑套用
      for (let attempt = 0; attempt < 16 && !foundDetour; attempt += 1) { // 側向路徑無法通行時再嘗試其他安全路徑
        beginRandomRoute(person); // 即時規劃新的島內或跨島路線
        const detourDistance = Math.min(person.speed * delta, person.routeLength); // 計算替代路徑本影格前進距離
        const detourProgress = detourDistance / person.routeLength; // 換算替代路徑的曲線比例
        const detourCandidate = person.route.getPointAt(detourProgress); // 取得替代路線的候選位置
        if (isLandPosition(detourCandidate) && !collidesWithPerson(detourCandidate, person) && !routeHasPredictedCollision(person, person.route, person.routeLength, 0)) { // 確認替代路線安全且不會即將與其他角色交會
          nextDistance = detourDistance; // 套用替代路線本影格距離
          progress = detourProgress; // 套用替代路線曲線進度
          candidate = detourCandidate; // 套用替代路線安全座標
          foundDetour = true; // 記錄已成功避開障礙
          break; // 停止嘗試其他路徑
        } // 結束替代路線安全檢查
        releaseBridge(person); // 無法通行時釋放本次替代路線的橋梁
        person.route = null; // 清除無法通行的替代路線
      } // 結束隨機改道嘗試
      if (!foundDetour) continue; // 只有所有候選都受阻時才維持目前安全位置
    } // 結束陸地與角色碰撞保護
    person.distance = nextDistance; // 保存更新後的路徑進度
    person.position.set(candidate.x, 0, candidate.z); // 保存角色目前的地面座標
    person.group.position.set(candidate.x, platformTop, candidate.z); // 將角色放在已確認的陸地位置
    if (person.kind === "player") collectStampAtPlayer(person); // 玩家踏進橘色圓圈時蓋章並更新顏色
    const direction = person.route.getTangentAt(progress); // 取得路徑切線作為角色朝向
    const targetYaw = -Math.atan2(direction.z, direction.x); // 計算角色應朝向的目標角度
    const yawDifference = Math.atan2(Math.sin(targetYaw - person.group.rotation.y), Math.cos(targetYaw - person.group.rotation.y)); // 將角度差限制在最短旋轉方向
    person.group.rotation.y += THREE.MathUtils.clamp(yawDifference, -3.2 * delta, 3.2 * delta); // 以有限轉速平滑轉向避免方向閃跳
    person.heading.set(Math.cos(person.group.rotation.y), 0, -Math.sin(person.group.rotation.y)).normalize(); // 保存平滑後朝向供下一段路徑接續
    if (person.distance >= person.routeLength - 0.001) { // 抵達目的地後立即銜接下一段漫遊
      person.islandIndex = person.destinationIsland; // 更新角色目前所在島嶼
      releaseBridge(person); // 抵達後釋放曾穿越的橋梁
      person.route = null; // 清除已完成的路徑
      person.distance = 0; // 重設路徑進度
      person.crossing = false; // 結束跨島狀態
      if (person.kind === "player") person.moveTarget = null; // 玩家抵達點擊位置後清除移動目標
    } // 結束目的地抵達處理
  } // 結束所有角色更新
} // 結束隨機漫遊動畫函式

function resizeScene(width, height) { // 依照視窗尺寸更新攝影機與渲染器
  if (!renderer || !camera) return; // 場景尚未初始化時不進行尺寸更新
  camera.aspect = width / Math.max(height, 1); // 更新透視攝影機的畫面比例
  camera.updateProjectionMatrix(); // 套用新的攝影機投影矩陣
  renderer.setSize(width, height); // 更新 three.js 畫布大小
} // 結束場景尺寸更新

function updateCamera() { // 依照 viewSize 更新斜俯視透視攝影機
  const target = new THREE.Vector3(0, 0.65, 0); // 將攝影機對準四座島嶼的中心
  const horizontalDistance = viewSize * Math.cos(cameraPitch); // 依俯視角度計算攝影機水平距離
  camera.position.set(target.x + Math.sin(cameraAzimuth) * horizontalDistance, target.y + Math.sin(cameraPitch) * viewSize, target.z + Math.cos(cameraAzimuth) * horizontalDistance); // 依水平方位與俯視角設定攝影機位置
  camera.lookAt(target); // 讓攝影機持續注視場景中心
} // 結束攝影機更新

function handleCameraPointerDown(event) { // 使用滑鼠左鍵開始拖曳攝影機
  if (event.button !== 0 || !renderer) return; // 僅接受滑鼠左鍵操作
  cameraPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false }; // 記錄拖曳起點並辨識點擊或旋轉
  renderer.domElement.setPointerCapture(event.pointerId); // 即使游標離開畫布也持續接收拖曳
  event.preventDefault(); // 避免拖曳時選取網頁內容
} // 結束攝影機拖曳開始處理

function handleCameraPointerMove(event) { // 依滑鼠拖曳更新攝影機方位與俯視角度
  if (!cameraPointer || event.pointerId !== cameraPointer.id) return; // 僅更新目前按住的滑鼠指標
  const deltaX = event.clientX - cameraPointer.x; // 計算滑鼠水平移動距離
  const deltaY = event.clientY - cameraPointer.y; // 計算滑鼠垂直移動距離
  if (Math.hypot(event.clientX - cameraPointer.startX, event.clientY - cameraPointer.startY) > 5) cameraPointer.moved = true; // 超過五像素才視為攝影機拖曳
  cameraPointer.x = event.clientX; // 更新拖曳起點的水平位置
  cameraPointer.y = event.clientY; // 更新拖曳起點的垂直位置
  cameraAzimuth -= deltaX * 0.006; // 依水平拖曳旋轉攝影機方位
  cameraPitch = THREE.MathUtils.clamp(cameraPitch - deltaY * 0.006, THREE.MathUtils.degToRad(15), THREE.MathUtils.degToRad(90)); // 依垂直拖曳調整俯視角並限制在十五至九十度
  updateCamera(); // 套用新的攝影機角度
} // 結束攝影機拖曳更新處理

function handleCameraPointerUp(event) { // 左鍵放開時結束攝影機旋轉
  if (!cameraPointer || event.pointerId !== cameraPointer.id) return; // 忽略非目前拖曳指標的放開事件
  if (!cameraPointer.moved) handlePlayerPointerClick(event); // 未拖曳時將滑鼠放開位置作為玩家目的地
  if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId); // 釋放滑鼠指標捕捉
  cameraPointer = null; // 清除目前拖曳資料
} // 結束攝影機拖曳結束處理

function handleSceneWheel(event) { // 使用滑鼠滾輪縮放場景
  if (event.target.closest && event.target.closest(".scene-settings")) return; // 滑鼠位於設定面板時不縮放場景
  event.preventDefault(); // 避免頁面跟著滾動
  viewSize = THREE.MathUtils.clamp(viewSize + event.deltaY * 0.025, 23, 68); // 限制攝影機距離並更新 viewSize
  updateCamera(); // 套用新的攝影機距離
} // 結束滾輪縮放處理

function initializeScene() { // 建立完整的 three.js 低多邊形島嶼場景
  if (!window.THREE) throw new Error("three.js 尚未載入，請確認 index.html 的 three.js script 網址。"); // 明確指出 three.js 載入失敗
  const previousSettings = document.querySelector(".scene-settings"); // 查找可能存在的舊設定面板
  if (previousSettings) previousSettings.remove(); // 重新初始化時移除舊設定面板
  animatedPeople = []; // 重設場景中的行人與滑板手
  fishShadows = []; // 重設場景中的魚影動畫
  bridgeSegments = []; // 重設橋梁導航資料
  bridgeReservations = []; // 重設橋梁通行狀態
  playerCharacter = null; // 重設玩家角色參照
  remoteCharacters = new Map(); // 清除前一個場景的遠端玩家清單
  lastPeopleUpdateTime = null; // 重設角色動畫時鐘
  scene = new THREE.Scene(); // 建立 three.js 場景
  scene.background = new THREE.Color(0xc8e9f2); // 設定淡藍色天空背景
  scene.fog = new THREE.Fog(0xc8e9f2, 55, 125); // 以柔和霧氣淡化遠方水面
  camera = new THREE.PerspectiveCamera(39, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 220); // 建立透視攝影機
  updateCamera(); // 設定初始右上方斜俯視位置
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); // 建立抗鋸齒 WebGL 渲染器
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 限制像素比例以平衡畫質與效能
  renderer.setSize(window.innerWidth, window.innerHeight); // 讓渲染畫布填滿瀏覽器視窗
  renderer.shadowMap.enabled = true; // 啟用場景陰影
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 使用柔和的過濾陰影
  renderer.outputColorSpace = THREE.SRGBColorSpace; // 使用正確的螢幕色彩空間
  renderer.domElement.className = "three-scene-canvas"; // 為 three.js 畫布指定樣式類別
  renderer.domElement.style.touchAction = "none"; // 避免觸控或拖曳手勢干擾攝影機控制
  document.body.appendChild(renderer.domElement); // 將 three.js 畫布加入網頁
  renderer.domElement.addEventListener("pointerdown", handleCameraPointerDown); // 在渲染畫布上啟用滑鼠左鍵拖曳
  if (!cameraControlsInstalled) { // 避免重複註冊全域拖曳事件
    window.addEventListener("pointermove", handleCameraPointerMove); // 持續接收攝影機拖曳移動
    window.addEventListener("pointerup", handleCameraPointerUp); // 偵測滑鼠放開並結束拖曳
    window.addEventListener("pointercancel", handleCameraPointerUp); // 偵測指標取消並結束拖曳
    cameraControlsInstalled = true; // 記錄全域拖曳事件已註冊
  } // 結束相機事件初始化
  const hemisphere = new THREE.HemisphereLight(0xe8f7ff, 0x718078, 2.0); // 建立柔和天空與地面環境光
  scene.add(hemisphere); // 將環境光加入場景
  const sunlight = new THREE.DirectionalLight(0xfff0d7, 3.1); // 建立溫暖的日光
  sunlight.position.set(-18, 30, 20); // 從左上方照亮平台與樹木
  sunlight.castShadow = true; // 啟用日光投射陰影
  sunlight.shadow.mapSize.set(2048, 2048); // 提升陰影貼圖細節
  sunlight.shadow.camera.left = -34; // 設定陰影攝影機左側範圍
  sunlight.shadow.camera.right = 34; // 設定陰影攝影機右側範圍
  sunlight.shadow.camera.top = 34; // 設定陰影攝影機上側範圍
  sunlight.shadow.camera.bottom = -34; // 設定陰影攝影機下側範圍
  sunlight.shadow.bias = -0.00025; // 減少陰影表面瑕疵
  scene.add(sunlight); // 將日光加入場景
  const water = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), makeMaterial(0x91d5e6, 0.46)); // 建立淡藍色水面
  water.rotation.x = -Math.PI / 2; // 將水面轉為水平面
  water.position.y = -0.035; // 將水面放在平台底部下方
  water.receiveShadow = true; // 讓水面接收島嶼與橋梁的柔和陰影
  scene.add(water); // 將水面加入場景
  createFishShadows(); // 在島嶼間的水面加入緩慢游動的魚影
  for (let index = 0; index < islandCenters.length; index += 1) { // 建立四座方形平台
    addPlatform(islandCenters[index], index); // 加入平台底座、草地、斜紋與零散小花
  } // 結束四座平台建立
  const bridgeReach = platformSize / 2 - 0.1; // 將橋頭對齊草地邊緣確保角色不會踏入水面
  const bridgePairs = [[0, 1], [1, 2], [2, 3], [3, 0]]; // 依順時針順序設定四座橋的連接關係
  for (const pair of bridgePairs) { // 逐一建立連接四島的短橋
    const startCenter = islandCenters[pair[0]]; // 取得橋梁起點島中心
    const endCenter = islandCenters[pair[1]]; // 取得橋梁終點島中心
    const direction = new THREE.Vector3().subVectors(endCenter, startCenter).normalize(); // 計算橋梁前進方向
    const start = startCenter.clone().addScaledVector(direction, bridgeReach); // 將橋頭放到起點島邊緣
    const end = endCenter.clone().addScaledVector(direction, -bridgeReach); // 將橋尾放到終點島邊緣
    addBridge(start, end); // 建立橋面與紫色欄杆
    bridgeSegments.push({ start: start, end: end, direction: direction, length: start.distanceTo(end), startIsland: pair[0], endIsland: pair[1] }); // 保存橋梁幾何與連接島嶼資料
    bridgeReservations.push(null); // 標記新橋目前尚未被角色使用
  } // 結束四座橋梁建立
  const sceneryOffsets = [ // 設定各島景觀位置並保留橋梁入口與通道
    { trees: [[-3.35, -3.35, false, 0.88], [3.2, -3.45, true, 1], [-3.45, 3.15, false, 0.94]], bench: [1.2, -3.35], lamp: [-1.25, -3.25] }, // 左上島的樹分散在避開彎道的三個角落
    { trees: [[-3.25, -3.45, true, 0.88], [3.4, -3.3, false, 1], [3.35, 3.2, false, 0.94]], bench: [-1.25, -3.35], lamp: [1.35, -3.25] }, // 右上島的樹分散在避開彎道的三個角落
    { trees: [[3.3, -3.35, false, 0.88], [3.45, 3.15, true, 1], [-3.3, 3.35, false, 0.94]], bench: [-1.25, 3.35], lamp: [1.35, 3.25] }, // 右下島的樹分散在避開彎道的三個角落
    { trees: [[-3.3, -3.35, true, 0.88], [-3.45, 3.2, false, 1], [3.35, 3.35, false, 0.94]], bench: [1.25, 3.35], lamp: [-1.35, 3.25] } // 左下島的樹分散在避開彎道的三個角落
  ]; // 結束四島景觀位置設定
  for (let island = 0; island < islandCenters.length; island += 1) { // 為每座平台配置樹木、長椅與路燈
    const center = islandCenters[island]; // 取得目前平台中心
    const scenery = sceneryOffsets[island]; // 取得目前島嶼專屬的景觀配置
    for (const tree of scenery.trees) { // 依照配置在島上種植三棵樹
      addTree(center.x + tree[0], center.z + tree[1], tree[2], tree[3]); // 在預留入口外建立深綠或淺綠多面樹
    } // 結束目前島嶼樹木配置
    const benchX = center.x + scenery.bench[0]; // 計算長椅的世界座標 X
    const benchZ = center.z + scenery.bench[1]; // 計算長椅的世界座標 Z
    addBench(benchX, benchZ, Math.atan2(center.x - benchX, center.z - benchZ)); // 讓長椅座位正面朝向島嶼中心
    const lampX = center.x + scenery.lamp[0]; // 計算路燈的世界座標 X
    const lampZ = center.z + scenery.lamp[1]; // 計算路燈的世界座標 Z
    addLamp(lampX, lampZ, center.x, center.z); // 將路燈燈頭朝向所在島嶼的中心
  } // 結束平台景觀配置
  createStampPoints(); // 在四座島嶼上加入五個橘色集章圓圈
  const walkerLooks = [ // 設定步行者上衣髮色帽子背包及寵物外觀
    { shirtColor: 0xe77b67, hairColor: 0x493326, hat: false, backpack: true, backpackColor: 0x795b43, pet: true, petColor: 0xb77b50 }, // 紅衣深髮並背包牽著棕色寵物
    { shirtColor: 0xc07fb7, hairColor: 0x6a432d, hat: true, hatColor: 0x71569b, backpack: false, pet: false }, // 紫衣棕髮並戴帽子
    { shirtColor: 0x70a86f, hairColor: 0x352a25, hat: false, backpack: true, backpackColor: 0x456b56, pet: false }, // 綠衣深髮並背著綠色背包
    { shirtColor: 0xe2ba55, hairColor: 0x8a5833, hat: true, hatColor: 0xd58d45, backpack: false, pet: true, petColor: 0xe6d6b7 } // 黃衣淺棕髮戴帽並牽著淺色寵物
  ]; // 結束步行者外觀選項
  const skaterLooks = [ // 設定滑板手上衣髮色帽子與背包外觀並禁止寵物
    { shirtColor: 0x648ec1, hairColor: 0x352a25, hat: true, hatColor: 0x425982, backpack: false, pet: false }, // 藍衣深髮並戴深藍帽
    { shirtColor: 0xe0a44c, hairColor: 0x593b2a, hat: false, backpack: true, backpackColor: 0x73503b, pet: false }, // 橘衣棕髮並背著棕色背包
    { shirtColor: 0x57b8a9, hairColor: 0x80502e, hat: false, backpack: false, pet: false }, // 青綠衣淺棕髮不攜帶寵物
    { shirtColor: 0xc76c7a, hairColor: 0x38252b, hat: true, hatColor: 0x784658, backpack: true, backpackColor: 0x584450, pet: false } // 粉衣深髮戴帽並背著深色背包
  ]; // 結束滑板手外觀選項
  playerCharacter = addPlayerCharacter({ shirtColor: 0x4e91c2, hairColor: 0x493326, hat: false, backpack: false, pet: false }, "玩家", 0); // 在第一座島建立可自訂與點擊移動的玩家
  for (let index = 0; index < walkerLooks.length; index += 1) { // 在四座島嶼配置外觀各異的步行者
    addMovingPerson("walker", walkerLooks[index], 1.0, index, -0.42); // 將步行者分散放到不同島嶼並安排隨機漫遊
  } // 結束步行者配置
  for (let index = 0; index < skaterLooks.length; index += 1) { // 在四座島嶼配置外觀各異的滑板手
    addMovingPerson("skater", skaterLooks[index], 1.9, index, 0.42); // 將滑板手分散放到不同島嶼並以較快速度漫遊
  } // 結束滑板手配置
  createCharacterSettings(); // 建立右上角人物外觀與寵物品種設定面板
  window.initializeScene = initializeScene; // 提供 p5.js 使用的場景初始化函式
  window.handleSceneWheel = handleSceneWheel; // 提供 p5.js 使用的滾輪縮放處理函式
  window.resizeScene = resizeScene; // 提供 p5.js 使用的視窗尺寸更新函式
  window.getStampOverlayData = getStampOverlayData; // 提供 p5.js 繪製集章標籤與說明資料
  window.selectStamp = selectStamp; // 提供集章標籤點擊後的玩家移動控制
  window.getLocalPlayerState = function () { return playerCharacter ? { x: playerCharacter.position.x, z: playerCharacter.position.z, facing: playerCharacter.group.rotation.y } : null; }; // 提供 MP.move 讀取本機玩家位置與面向
  window.setLocalPlayerName = function (name) { if (playerCharacter) updatePlayerNameTag(playerCharacter, name); }; // 讓多人連線設定同步本機角色暱稱
  window.setRemotePlayers = updateRemotePlayerCharacters; // 提供 MP.on players 更新其他玩家角色的介面
  window.renderScene = function (time) { updatePeople(time); updateFishShadows(time); renderer.render(scene, camera); }; // 提供 p5.js 每影格更新人物與水下魚影並繪製場景
} // 結束場景初始化
window.initializeScene = initializeScene; // 在 p5.js 執行 setup 前公開場景初始化函式
