"use strict";

const { saveVersion, balance, tools, sections, catalog, bucketTiers, intakeSizes, swallowStarts, swallowWidth } = CAKE_DATA;
const $ = (id) => document.getElementById(id);
const saveKey = "cake-factory-prototype-save";
const slotKeyPrefix = saveKey + "-slot-";
const legacySavePrefix = "cake-factory-prototype-v";
const mosaicKey = "cake-factory-upgrade-mosaic";
const format = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const playBite = createBiteEffects($("particles"), $("sound-toggle"));
const groupById = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
const hiddenShopCards = new Set(["hand", "toilet"]);
const shopCards = [];
const sidebarModeButtons = document.querySelectorAll("[data-sidebar-mode]");
const purchasable = catalog.filter((entry) => entry.cost > 0);
const options = Object.keys(tools);
let world = null;
let noticeTimer;
let lastSaved = "";
let loadingSlot = false;
let lastShop = "";
let lastSidebar = "";
let lastEquipment = "";
let mosaicEnabled = readMosaic();
let upgradeHoldTimer;
let heldUpgradeButton = null;
let suctionPointer = null;
let gamePaused = false;

function readMosaic() {
  try { return localStorage.getItem(mosaicKey) !== "off"; } catch { return true; }
}

function parseSave(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function upgradeSave(saved) {
  if (!Number.isSafeInteger(saved?.version) || saved.version < 21 || saved.version > saveVersion ||
      !Number.isSafeInteger(saved.coins) || saved.coins < 0 || !Number.isSafeInteger(saved.eaten) ||
      !saved.levels || typeof saved.levels !== "object" || Array.isArray(saved.levels)) return null;
  const upgraded = { ...saved, version: saveVersion };
  if (saved.version < 73) {
    const {toolMaid, ...levels} = saved.levels;
    upgraded.levels = levels;
    if (Number.isSafeInteger(toolMaid) && toolMaid > 0 && !levels.takeoverDualShovel) {
      // Refund the retired prerequisite at its price in that save's release.
      const oldPrice = saved.version < 39 ? 315 : saved.version < 59 ? 3150 : 12000;
      upgraded.coins = Math.min(Number.MAX_SAFE_INTEGER, saved.coins + oldPrice);
    }
    if (Array.isArray(saved.pinnedUpgrades)) {
      upgraded.pinnedUpgrades = saved.pinnedUpgrades.map(id => id === "toolMaid" ? "takeoverDualShovel" : id);
    }
  }
  if (saved.version < 75) {
    const {vacLuckyMax, ...levels} = upgraded.levels;
    if (Number.isSafeInteger(vacLuckyMax) && vacLuckyMax > 0) levels.vacLucky = 3;
    upgraded.levels = levels;
    if (Array.isArray(upgraded.pinnedUpgrades)) {
      upgraded.pinnedUpgrades = upgraded.pinnedUpgrades.map(id => id === "vacLuckyMax" ? "vacLucky" : id);
    }
  }
  const previousDurationRank = upgraded.levels.digestCakeDuration;
  if (saved.version < 86 && Number.isSafeInteger(previousDurationRank) && previousDurationRank >= 2) {
    upgraded.levels = {...upgraded.levels, digestCakeDuration: previousDurationRank - 1};
  }
  if (saved.version < 92 && Object.hasOwn(upgraded.levels, "tonicMaid")) {
    const {tonicMaid, ...levels} = upgraded.levels;
    upgraded.levels = levels;
  }
  if (saved.version < 99) upgraded.refreshDistantCakes = true;
  const { state } = createCakeGame(upgraded);
  return state.coins === upgraded.coins && state.eaten === saved.eaten ? upgraded : null;
}

function readSave() {
  try {
    const raw = localStorage.getItem(saveKey);
    const current = parseSave(raw);
    if (current?.version > saveVersion) return {problem: "已有更新版本的存档"};
    const upgraded = upgradeSave(current);
    if (upgraded) return {data: upgraded};
    // v37 was the last release to write a version-specific key.
    for (let version = 37; version >= 21; version--) {
      const legacy = parseSave(localStorage.getItem(legacySavePrefix + version));
      if (legacy?.version !== version) continue;
      const upgraded = upgradeSave(legacy);
      if (upgraded) return {data: upgraded};
    }
    return raw === null ? {} : {problem: "本机存档读取失败"};
  } catch {
    return {problem: "本机存档不可用"};
  }
}

const { data: initialSave, problem: saveProblem } = readSave();
const savedPins = Array.isArray(initialSave?.pinnedUpgrades) ? initialSave.pinnedUpgrades : [];
const pinnedUpgrades = new Set(savedPins.filter(id => !hiddenShopCards.has(id) && Object.hasOwn(groupById, id)));
let sidebarMode = initialSave?.sidebarMode === "unlocked" ? "unlocked" : "pinned";
let maidGreetingSeen = initialSave?.maidGreetingSeen === true || initialSave?.levels?.takeoverDualShovel > 0;
let nurseGreetingSeen = initialSave?.nurseGreetingSeen === true;
const savedPlayTime = initialSave?.playedMilliseconds;
let playedMilliseconds = Number.isSafeInteger(savedPlayTime) && savedPlayTime >= 0 ? savedPlayTime : 0;
let playStartedAt = document.hidden ? null : performance.now();
const game = createCakeGame(initialSave, (event) => {
  if (typeof event === "string") {
    $("announcer").textContent = event;
    if (!shopOpen()) notify(event);
  } else if (world) playBite(event, world.getViewPosition());
});

function playTime() {
  const elapsed = playStartedAt === null ? 0 : Math.floor(performance.now() - playStartedAt);
  return Math.min(Number.MAX_SAFE_INTEGER, playedMilliseconds + elapsed);
}

function setPlayTime(milliseconds) {
  playedMilliseconds = milliseconds;
  playStartedAt = document.hidden || gamePaused ? null : performance.now();
}

function formatPlayTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, "0")).join(":");
}

function setPlayClock(running) {
  if (running && !gamePaused) {
    playStartedAt ??= performance.now();
  } else {
    playedMilliseconds = playTime();
    playStartedAt = null;
    save();
  }
}

function saveSnapshot() {
  return { ...game.save(), position: world.getPosition(), cakeDepletion: world.getCakeDepletion(), maidProgress: world.getMaidProgress(),
    nurseProgress: world.getNurseProgress(), pinnedUpgrades: [...pinnedUpgrades], sidebarMode, maidGreetingSeen, nurseGreetingSeen,
    playedMilliseconds: playTime() };
}

function save() {
  if (loadingSlot) return;
  if (saveProblem) {
    $("save-status").textContent = saveProblem;
    return;
  }
  const serialized = JSON.stringify(saveSnapshot());
  if (serialized === lastSaved) return;
  try {
    if (parseSave(localStorage.getItem(saveKey))?.version > saveVersion) {
      $("save-status").textContent = "已有更新版本的存档";
      return;
    }
    localStorage.setItem(saveKey, serialized);
    lastSaved = serialized;
    $("save-status").textContent = "已保存到本机";
  } catch {
    $("save-status").textContent = "本机存档不可用";
  }
}

function setupSaveSlots() {
  const timestamp = new Intl.DateTimeFormat("zh-CN", {month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"});
  for (const slot of document.querySelectorAll("[data-save-slot]")) {
    const number = slot.dataset.saveSlot;
    const key = slotKeyPrefix + number;
    const summary = slot.querySelector(".save-slot-summary");
    const quickSave = slot.querySelector("[data-quick-save]");
    const quickLoad = slot.querySelector("[data-quick-load]");

    function refresh() {
      try {
        const raw = localStorage.getItem(key);
        const saved = parseSave(raw);
        const newer = saved?.version > saveVersion;
        const snapshot = upgradeSave(saved);
        quickSave.disabled = newer;
        quickLoad.disabled = !snapshot;
        if (snapshot) {
          const date = new Date(saved.savedAt);
          const time = Number.isFinite(date.getTime()) ? timestamp.format(date) + " · " : "";
          summary.textContent = time + format.format(saved.coins) + " 糖币";
        } else {
          summary.textContent = newer ? "来自更新版本" : raw === null ? "空存档" : "存档无法读取";
        }
      } catch {
        quickSave.disabled = quickLoad.disabled = true;
        summary.textContent = "本机存档不可用";
      }
    }

    quickSave.addEventListener("click", () => {
      try {
        if (parseSave(localStorage.getItem(key))?.version > saveVersion) {
          notify("存档 " + number + " 来自更新版本。");
        } else {
          localStorage.setItem(key, JSON.stringify({ ...saveSnapshot(), savedAt: Date.now() }));
          notify("已保存到存档 " + number + "。");
        }
      } catch {
        notify("存档 " + number + " 保存失败。");
      }
      refresh();
    });

    quickLoad.addEventListener("click", () => {
      try {
        const snapshot = upgradeSave(parseSave(localStorage.getItem(key)));
        if (!snapshot) {
          notify("存档 " + number + " 无法读取。");
          refresh();
          return;
        }
        if (parseSave(localStorage.getItem(saveKey))?.version > saveVersion) {
          notify("当前进度来自更新版本。");
          return;
        }
        localStorage.setItem(saveKey, JSON.stringify(snapshot));
        // The old page's pagehide handler must not write over the selected snapshot.
        loadingSlot = true;
        location.reload();
      } catch {
        loadingSlot = false;
        notify("存档 " + number + " 读取失败。");
      }
    });

    window.addEventListener("storage", event => { if (event.key === key || event.key === null) refresh(); });
    refresh();
  }
}

function notify(message) {
  const box = $("world-notice");
  clearTimeout(noticeTimer);
  box.hidden = false;
  box.textContent = message;
  noticeTimer = setTimeout(() => { box.hidden = true; }, 1350);
}

function meter(group, value, max) {
  const gauge = $(group + "-meter");
  const fill = $(group + "-fill");
  const fraction = Math.max(0, Math.min(1, value / max));
  fill.setAttribute("y", 1 - fraction);
  fill.setAttribute("height", fraction);
  gauge.setAttribute("aria-valuemax", max);
  gauge.setAttribute("aria-valuenow", value);
  gauge.setAttribute("aria-valuetext", value + " / " + max + " 口");
}

const cursor = $("chew-meter");
const chewFill = $("chew-fill");
const chewHead = $("chew-head");
const chewZone = $("chew-zone");
const pickupMeter = $("pickup-meter");
const pickupFill = $("pickup-fill");
let lastChew = "";

function renderChewCursor() {
  const pickup = game.state.pickup;
  const pickupProgress = pickup ? Math.round((1 - pickup.remaining / pickup.total) * 100) : null;
  const chewing = game.state.mouth > 0;
  const progress = chewing ? Math.min(100, 100 * game.state.chewing / balance.chew) : 0;
  const start = game.owns("swallow") ? game.swallowStart() : null;
  const ready = game.canSwallow();
  const stamp = [chewing, progress, start, ready, pickupProgress].join("/");
  if (stamp === lastChew) return;
  lastChew = stamp;
  cursor.setAttribute("aria-label", pickup ? "拾取进度" : "咀嚼进度");
  cursor.setAttribute("aria-valuenow", pickupProgress ?? Math.round(progress));
  pickupMeter.toggleAttribute("hidden", !pickup);
  if (pickup) pickupFill.setAttribute("stroke-dasharray", pickupProgress + " 100");
  cursor.classList.toggle("is-ready", ready);
  chewFill.setAttribute("stroke-dasharray", progress + " 100");
  chewHead.toggleAttribute("hidden", !chewing);
  chewHead.setAttribute("transform", "rotate(" + progress * 3.6 + " 21 21)");
  chewZone.toggleAttribute("hidden", start === null || Boolean(pickup));
  if (start !== null) {
    chewZone.setAttribute("stroke-dasharray", swallowWidth + " " + (100 - swallowWidth));
    chewZone.setAttribute("stroke-dashoffset", -start);
  }
}

const worldMap = $("world-map");
const mapFrame = worldMap.closest(".map-frame");
const cakeStackCount = $("cake-stack-count");
let cakePointer = null;
function renderCakeStackCount() {
  const count = cakePointer && !game.isSuctionTool() ? world?.getCakeStackAt(cakePointer) : 0;
  cakeStackCount.hidden = !count;
  if (count && cakeStackCount.textContent !== "×" + count) cakeStackCount.textContent = "×" + count;
}
function followPointer(event) {
  if (event.pointerType !== "mouse" || shopOpen() || gamePaused) return;
  if (suctionPointer !== null) {
    world.aimSuction(event);
    const box = mapFrame.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
      hidePointer();
      return;
    }
  }
  cursor.style.transform = "translate3d(" + event.clientX + "px," + event.clientY + "px,0) translate(-50%,-50%)";
  cursor.classList.add("is-visible");
  mapFrame.classList.add("has-ring-cursor");
  cakePointer = event.target.closest(".world-object") ? null : {clientX: event.clientX, clientY: event.clientY};
  renderCakeStackCount();
}
function hidePointer() {
  cakePointer = null;
  cakeStackCount.hidden = true;
  cursor.classList.remove("is-visible");
  mapFrame.classList.remove("has-ring-cursor");
}
function clearSuctionPointer() {
  const pointer = suctionPointer;
  suctionPointer = null;
  if (pointer !== null && worldMap.hasPointerCapture(pointer)) worldMap.releasePointerCapture(pointer);
}
mapFrame.addEventListener("pointerenter", followPointer);
mapFrame.addEventListener("pointermove", followPointer);
mapFrame.addEventListener("pointerleave", hidePointer);
window.addEventListener("blur", () => { clearSuctionPointer(); hidePointer(); });

function selectItems(select, rows, current) {
  select.replaceChildren(...rows.map(([id, name]) => new Option(name, id)));
  select.value = current;
}

function renderEquipment() {
  const s = game.state;
  const unlocked = options.filter(game.owns).map((id) => [id, game.getTool(id).name]);
  const key = JSON.stringify([unlocked, s.tool]);
  if (key === lastEquipment) return;
  lastEquipment = key;
  selectItems($("tool-select"), unlocked, s.tool);
}

function shopOpen() {
  return $("shop-dialog").open;
}

function canBuyAtShop() {
  return !gamePaused && shopOpen() && Boolean(world?.near("shop"));
}

function cancelUpgradeHold() {
  clearTimeout(upgradeHoldTimer);
}

function openShop() {
  if (shopOpen() || gamePaused) return;
  world?.clearKeys();
  clearSuctionPointer();
  hidePointer();
  $("shop-dialog").showModal();
  $("upgrades").scrollTo(0, 0);
  renderShop();
}

function closeShop() {
  if (!shopOpen()) return;
  cancelUpgradeHold();
  $("shop-dialog").close();
  $("world-map").focus({preventScroll: true});
}

function showMaidUnlockDialog() {
  const dialog = $("maid-unlock-dialog");
  if (dialog.open) return false;
  let title, lines;
  if (!maidGreetingSeen && game.owns("takeoverDualShovel")) {
    maidGreetingSeen = true;
    title = "双铲女仆";
    lines = ["双铲女仆：哇你竟然有这么好的渔网我要伺候你一辈子"];
  } else if (!nurseGreetingSeen && game.owns("tonicMaid")) {
    nurseGreetingSeen = true;
    title = "护士女仆";
    lines = [
      "科技女仆：你竟然这么喜欢被扎，那就让我妹妹给你扎个够。",
      "护士女仆：嘿咻~来咯！",
      "【现在会有一个女仆不断在升级处取得强化剂并找到你然后注射】",
    ];
  } else return false;
  world.clearKeys();
  dialog.setAttribute("aria-label", title);
  $("maid-unlock-line").replaceChildren(...lines.map(line => element("p", "", line)));
  dialog.showModal();
  return true;
}

function contextAction(id) {
  const s = game.state;
  if (game.trip) return ["正在使用马桶", "按 E 中断", false];
  switch (id) {
    case "cake": {
      if (suctionPointer !== null) return ["正在吸取", "松开左键进食", false];
      if (s.pickup) return ["正在拾取", "外圈读满后蛋糕入口", false];
      if (game.canSwallow()) return ["提前吞咽", "圆环已进入绿区，再点一下左键", true];
      if (s.mouth) return ["正在咀嚼", game.owns("swallow") ? "可在圆环绿区点击左键提前吞咽" : "吞下后可以继续吃", false];
      if (game.isSuctionTool()) {
        if (game.suctionStock() || game.suctionHasEnergy()) return ["吸取蛋糕", "按住左键吸取 · 松手进食", true];
        return [s.tool === "blackHole" ? "黑洞能量不足" : "吸尘器能量不足", "站进马桶旁的蓝圈自动补气", false];
      }
      if (s.stomach >= game.size()) return ["胃已满", "等待消化，肠道满时去马桶排空", false];
      return ["吃蛋糕", "左键点击附近的小蛋糕，入口即得糖币", true];
    }
    case "toilet": {
      const draining = game.canToilet() && world.near("toilet");
      const charging = world.isInGasRange() && game.chargeNeed();
      if (charging) return [draining ? "排空" : "自动补气", draining ? "按 E 排空 · 正在自动补气" : "蓝圈内正在自动补能", draining];
      return ["排空", draining ? "点击马桶或按 E 开始" : "目前没有需要排出的蛋糕", draining];
    }
    case "shop": return ["查看升级", "在升级处用糖币购买天赋", true];
    case "compressor": {
      if (game.compressorFeeding()) return ["正在送料", "按 E 暂停 · 剩余 " + format.format(s.serving.bites) + " 口", false];
      const ready = game.canServeCompressed();
      if (s.serving) return ["提取蛋糕", "库存 " + format.format(s.compressed) + " / " + format.format(game.compressorCapacity()), ready];
      return ["提取蛋糕", ready ? "按 E 提取 · 库存 " + format.format(s.compressed) + " 口" : s.compressed ? "胃满，腾出空间后提取" : "正在收集蛋糕", ready];
    }
    case "rock": {
      if (!s.rock) return [game.owns("cart") ? "坐上马桶摇摇车" : "坐上摇摇车", "点击座椅或按 E 上车", true];
      return ["下车", game.usingToiletRocker() ? "消化加速并排空 · 按 E 或移动下车" : "消化加速中 · 按 E 或移动下车", true];
    }
    default: return ["继续探索", "用 WASD 走到有蛋糕的地方。左侧可以继续探索。", false];
  }
}

function currentStation() {
  if (game.compressorFeeding()) return "compressor";
  if (game.trip) return "toilet";
  if (game.state.rock) return "rock";
  const {mouth, pickup} = game.state;
  if (mouth || pickup || suctionPointer !== null) return "cake";
  if (!game.owns("cart") && world?.isInGasRange() && game.chargeNeed()) return "toilet";
  return world?.nearest() ?? (world?.hasNearbyCake() || (game.isSuctionTool() && game.suctionStock()) ? "cake" : null);
}

function renderSidebar(rows, coins) {
  const list = $("available-upgrade-list");
  const pinnedMode = sidebarMode === "pinned";
  if (!pinnedMode) rows.sort((a, b) => a.price - b.price);
  const stamp = sidebarMode + "|" + rows.map(({entry, level, price, masked, locked}) =>
    [entry.id, level, price, masked, locked].join("/")).join("|");
  if (stamp !== lastSidebar) {
    lastSidebar = stamp;
    for (const button of sidebarModeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.sidebarMode === sidebarMode));
    }
    list.setAttribute("aria-label", pinnedMode ? "已钉选的升级" : "已解锁且未满级的升级");
    $("available-upgrade-count").textContent = rows.length + " 项";
    list.hidden = !rows.length;
    const empty = $("available-upgrade-empty");
    empty.hidden = rows.length > 0;
    empty.textContent = pinnedMode ? "按 Q 查看升级，点 📌 钉到这里。" : "所有升级已完成。";
    list.replaceChildren(...rows.map(({entry, level, masked, locked}) => {
      const row = element("li");
      row.dataset.skill = entry.id;
      const label = element("div", "available-label");
      label.append(element("span", "", masked ? "未揭晓的升级" : entry.name));
      const meta = [];
      if (!masked && entry.max > 1 && level < entry.max) meta.push("下一级 " + (level + 1) + "/" + entry.max);
      if (!masked && entry.placeholder) meta.push("未实装");
      if (meta.length) label.append(element("small", "", meta.join(" · ")));
      const state = locked ? "未解锁" : entry.autoUnlock ? "已点亮"
        : entry.cost === 0 ? "初始" : level === entry.max ? "已完成" : "";
      row.append(label, element("span", "available-balance", state));
      return row;
    }));
  }
  rows.forEach(({entry, level, price, locked}, index) => {
    if (locked || entry.cost === 0 || level === entry.max) return;
    const shortfall = price - coins;
    const status = list.children[index].querySelector(".available-balance");
    const text = shortfall > 0 ? "−" + format.format(shortfall) : "可升级";
    if (status.textContent !== text) status.textContent = text;
    status.setAttribute("aria-label", shortfall > 0 ? "还差 " + format.format(shortfall) + " 糖币" : text);
    status.classList.toggle("is-short", shortfall > 0);
    status.classList.toggle("is-ready", shortfall <= 0);
  });
}

function renderShop() {
  const s = game.state;
  const canBuy = canBuyAtShop();
  const stamp = [s.coins, s.tool, JSON.stringify(s.levels), mosaicEnabled, sidebarMode, [...pinnedUpgrades].join(","), canBuy].join("|");
  if (stamp === lastShop) return;
  lastShop = stamp;
  $("shop-title").textContent = canBuy ? "升级处" : "升级预览";
  $("shop-preview-note").hidden = canBuy;
  $("test-coins-small").hidden = $("test-coins").hidden = $("test-coins-custom").hidden = !canBuy;
  const bought = purchasable.filter((entry) => game.owns(entry.id)).length;
  $("upgrade-count").textContent = bought + " / " + purchasable.length + " 项";
  $("toggle-mosaic").setAttribute("aria-pressed", String(mosaicEnabled));
  $("toggle-mosaic").textContent = mosaicEnabled ? "马赛克 开" : "马赛克 关";

  const automation = $("upgrade-category-auto");
  const revealAutomation = game.owns("takeoverDualShovel") || game.owns("tonicMaid")
    || game.owns("compressor") || !game.locked(groupById.compressor).length;
  automation.textContent = revealAutomation ? "女仆与送货" : "后续升级";
  $("tree-jump-auto").textContent = automation.textContent;

  const sidebarRows = [];
  for (const card of shopCards) {
    const { entry, button, pin, detail, value, coin, name, rank, copy, cost } = card;
    if (entry.unavailable) continue;
    const locked = game.locked(entry).length > 0;
    const level = game.level(entry.id);
    const concealed = entry.hiddenUntilUnlocked && locked && level === 0;
    card.node.classList.toggle("is-concealed", Boolean(concealed));
    if (concealed) continue;
    const maxed = level >= entry.max;
    const price = game.price(entry.id);
    const unlocked = entry.cost > 0 && !maxed && !locked;
    const available = canBuy && unlocked && s.coins >= price;
    const masked = mosaicEnabled && !entry.alwaysVisible && level === 0 && locked;
    const pinned = pinnedUpgrades.has(entry.id);
    if (sidebarMode === "pinned" ? pinned : unlocked) sidebarRows.push({entry, level, price, masked, locked});
    pin.setAttribute("aria-pressed", String(pinned));
    pin.setAttribute("aria-label", "钉选：" + (masked ? "未揭晓的升级" : entry.name));
    pin.title = pinned ? "取消钉选" : "钉到左栏";
    button.setAttribute("aria-disabled", String(!available));
    button.classList.toggle("is-owned", maxed && !masked);
    button.classList.toggle("is-masked", masked);
    button.classList.toggle("is-placeholder", Boolean(entry.placeholder));
    button.classList.toggle("is-ready", available);
    copy.hidden = cost.hidden = masked;
    rank.hidden = masked || entry.max <= 1;
    if (card.references) card.references.hidden = Boolean(masked);
    if (masked) {
      button.removeAttribute("title");
      button.setAttribute("aria-label", "升级未解锁");
      name.textContent = rank.textContent = detail.textContent = value.textContent = "";
      continue;
    }
    button.removeAttribute("aria-label");
    name.textContent = entry.name;
    rank.textContent = entry.max > 1 ? level + "/" + entry.max : "";
    detail.textContent = typeof entry.detail === "function"
      ? entry.detail(game.cakeBonuses, entry.effect, level, game.manualBiteSize()) : entry.detail;
    if (entry.id === "bucket") {
      detail.textContent = bucketTiers.map((tier, index) => (index + 1) + " 级 " + tier.name + " " + tier.scoop + " 口").join(" · ")
        + "。" + entry.detail;
    } else if (entry.equipment) {
      const portion = "单击最多吃 " + game.getTool(entry.equipment).scoop + " 口。";
      detail.textContent = portion + entry.detail;
    }
    if (entry.deliveryTool) {
      detail.textContent = "从地上取 " + game.getTool(entry.deliveryTool).scoop + " 口/趟。收满后走到你身边自动喂食。";
    }
    if (entry.id === "intake") {
      detail.textContent = "每次最多 " + game.biteSize() + " 口（" + format.format(game.biteSize() / 4) + " 块）"
        + (maxed ? "" : "，下一级 " + intakeSizes[level + 1] + " 口")
        + "。受胃容量限制。";
    }
    if (entry.id === "earlySwallow") {
      const start = game.swallowStart();
      const next = swallowStarts[level + 1];
      detail.textContent = "绿区 " + start + "%–" + (start + swallowWidth) + "%。"
        + (maxed ? "可解锁绿区自动吞咽。" : "下一级提前至 " + next + "%–" + (next + swallowWidth) + "%。");
    }
    if (entry.id === "netSpread") {
      detail.textContent = "一次抛出 " + (level + 1) + " 张网。"
        + (maxed ? "" : "下一级 " + (level + 2) + " 张。");
    }
    if (entry.id === "stomachUpgrade" || entry.id === "gutUpgrade") {
      const capacity = entry.id === "stomachUpgrade" ? game.size : game.gutSize;
      detail.textContent = "当前容量 " + format.format(capacity(level)) + " 口。"
        + (maxed ? "" : "下一级容量 " + format.format(capacity(level + 1)) + " 口。");
    }
    button.title = detail.textContent;
    value.textContent = entry.autoUnlock ? (maxed ? "已点亮" : "未解锁")
      : entry.cost === 0 ? "初始" : maxed ? "已完成" : format.format(price);
    coin.hidden = maxed || entry.cost === 0;
  }
  renderSidebar(sidebarRows, s.coins);
  for (const {node, references} of shopCards) {
    if (!references || references.hidden || node.classList.contains("is-concealed")) continue;
    for (const link of references.children) {
      const source = $(link.dataset.target);
      const label = source.querySelector(".upgrade").classList.contains("is-masked") ? "未知升级" : groupById[link.dataset.skill].name;
      link.textContent = "↖ " + label + (groupById[link.dataset.skill].max > 1 ? " " + link.dataset.rank + "级" : "");
      link.title = "定位前置升级";
    }
  }
  for (const {from, rank, line, label, source, target} of treeEdges) {
    const concealed = [source, target].some(button => button.parentElement.classList.contains("is-concealed"));
    line.classList.toggle("is-concealed", concealed);
    label?.classList.toggle("is-concealed", concealed);
    line.classList.toggle("met", game.level(from) >= rank);
  }

}

function render() {
  if (game.compressorFeeding() && !world.near("compressor")) game.pauseCompressor();
  const s = game.state;
  const wallet = $("coins");
  wallet.textContent = $("shop-coins").textContent = format.format(s.coins);
  wallet.style.setProperty("--fit-font-size", (165 / wallet.textContent.length) + "cqw");
  $("coins-earned").textContent = format.format(s.coinsEarned);
  $("play-time").textContent = formatPlayTime(playTime());
  $("eaten").textContent = "已吃 " + format.format(s.eaten) + " 口";
  $("disposed").textContent = "已排空 " + format.format(s.disposed) + " 口";
  $("mouth").textContent = s.pickup ? "拾取中 · " + s.pickup.bites + " 口" : s.mouth ? "咀嚼中 · " + s.mouth + " 口" : "嘴里空闲";
  renderChewCursor();
  renderCakeStackCount();
  meter("stomach", s.stomach, game.size());
  meter("gut", s.gut, game.gutSize());
  $("stomach-count").textContent = s.stomach + " / " + game.size();
  $("gut-count").textContent = s.gut + " / " + game.gutSize();
  $("digest-rate").textContent = format.format(game.digestion()) + " 口 / 秒";
  const fuel = [];
  if (game.owns("vacuum")) fuel.push("吸尘器 " + format.format(s.vac) + "/" + game.maxVac());
  if (game.owns("blackHole")) fuel.push("黑洞 " + format.format(s.blackHoleFuel) + "/" + game.maxSuctionFuel("blackHole"));
  $("fuel").hidden = fuel.length === 0;
  $("fuel").textContent = fuel.join(" · ");
  const vacuumMeter = $("vacuum-meter");
  vacuumMeter.hidden = !game.owns("vacuum");
  vacuumMeter.max = game.maxVac();
  vacuumMeter.value = s.vac;
  const vacuumGauges = $("vacuum-cursor-gauges");
  vacuumGauges.hidden = s.tool !== "vacuum";
  if (!vacuumGauges.hidden) {
    const cursorEnergy = $("vacuum-cursor-energy");
    cursorEnergy.max = vacuumMeter.max;
    cursorEnergy.value = s.vac;
    const cursorStock = $("vacuum-cursor-stock");
    cursorStock.max = game.vacuumStockCapacity();
    cursorStock.value = s.vacuumStock;
  }
  const blackHoleGauges = $("blackhole-cursor-gauges");
  blackHoleGauges.hidden = s.tool !== "blackHole";
  if (!blackHoleGauges.hidden) {
    const energy = $("blackhole-cursor-energy");
    energy.max = game.maxSuctionFuel("blackHole");
    energy.value = s.blackHoleFuel;
    $("blackhole-cursor-count").textContent = format.format(s.blackHoleStock) + " 口";
  }
  $("jet-status").hidden = !game.owns("jet");
  if (game.owns("jet")) {
    const jetMeter = $("jet-meter");
    jetMeter.max = game.maxJetFuel();
    jetMeter.value = s.jetFuel;
    $("jet-label").textContent = "Shift 加速 " + format.format(s.jetFuel) + " / " + jetMeter.max + " · 蓝圈内自动补气";
  }
  $("logistics").hidden = !game.activeTruck();
  $("logistics").textContent = "待卸货 " + s.delivery + " 口";
  const hasCompressor = game.owns("compressor");
  $("compressor-console").hidden = !hasCompressor;
  if (hasCompressor) {
    const capacity = game.compressorCapacity();
    const feedRate = game.compressorFeedRate();
    const collection = game.compressorFeeding() ? "送料中 · 停止收集" : "收集 " + format.format(game.compressorCollectionRate()) + " 口/秒";
    $("compressor-stock").textContent = "库存 " + format.format(s.compressed) + " / " + format.format(capacity)
      + " 口 · " + collection + " · 出料 " + format.format(feedRate) + " 口/秒";
    $("compressor-meter").max = capacity;
    $("compressor-meter").value = s.compressed;
    const countdown = $("compressor-countdown");
    countdown.hidden = !game.compressorFeeding();
    countdown.value = countdown.hidden ? 0 : s.serving.bites / s.serving.total;
  }
  const maidTier = game.activeMaidTier();
  $("tool-stock-status").hidden = !maidTier;
  if (maidTier) {
    const tool = game.getTool(maidTier.tool);
    $("tool-stock-status").textContent = maidTier.name + "女仆 " + tool.scoop + " 口/趟 · 携带 " + format.format(s.toolStock) + " 口 · " + world.getMaidStatus();
  }
  $("portion").textContent = Math.min(game.manualBiteSize(), game.size()) + " 口";
  const equipped = game.getTool(s.tool);
  $("tool-reach").textContent = equipped.reach + " 单位";
  $("pickup-time-line").hidden = game.isSuctionTool();
  $("pickup-time").textContent = equipped.delay.toFixed(2) + " 秒";
  $("move-speed").textContent = Math.round(game.moveSpeed()) + " 单位/秒";
  const tonicButton = $("tonic");
  tonicButton.hidden = !game.owns("tonic");
  if (!tonicButton.hidden) {
    const active = s.tonicLeft > 0;
    const ready = game.canInject();
    const fill = active ? s.tonicLeft / game.tonicDuration() : 1 - s.tonicWait / game.tonicCooldown();
    tonicButton.disabled = !ready;
    tonicButton.dataset.state = active ? "active" : ready ? "ready" : "cooling";
    tonicButton.style.setProperty("--tonic-fill", Math.max(0, Math.min(1, fill)) * 100 + "%");
    const skill = ready ? "就绪" : "冷却 " + Math.ceil(s.tonicWait) + " 秒";
    $("tonic-label").textContent = active && game.owns("tonicMaid")
      ? "强化 " + Math.ceil(s.tonicLeft) + " 秒 · F " + skill
      : active ? "强化中 · " + Math.ceil(s.tonicLeft) + " 秒" : skill;
  }
  $("auto-tag").hidden = !game.autoOn();
  world?.sync();
  const id = currentStation();
  const [action, message, enabled] = gamePaused ? ["已暂停", "点击右上角继续游戏", false] : contextAction(id);
  $("action-title").textContent = action;
  $("hint").textContent = message;
  $("interact").hidden = id === "compressor";
  $("interact").disabled = !enabled;
  $("interact-key").textContent = !id || id === "cake" ? "左键" : "E";
  $("interact").querySelector("span").textContent = id ? action : "交互";
  renderEquipment();
  renderShop();
}

function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label) node.textContent = label;
  return node;
}

const treeEdges = [];
const svgNS = "http://www.w3.org/2000/svg";
const skillRows = [
  [42, {pickSpeed:210}],
  [106, {intake:82, swallow:283, earlySwallow:488, autoSwallow:693}],
  [165, {handReach:210}],
  [237, {vacSpeed:988, vacCapacity:1180, vacRange:1372, blackHoleRange:1559, blackHoleSpeed:1750}],
  [249, {netRange:693}],
  [310, {shovel:82, dualShovel:283, bucket:488, net:693, vacuum:1180, blackHole:1655}],
  [381, {turn:296, netArea:588, netSpread:784, vacCharge:988, vacEnergy:1180, vacLucky:1372,
    blackHoleEnergy:1559, blackHoleCharge:1750}],
  [400, {move:104}],
  [431, {richChance:891}],
  [444, {skates:296}],
  [470, {stomachUpgrade:104}],
  [485, {rich:693, richMultiplier:891, tonicCooldown:1070, tonicDuration:1235, gas:1427}],
  [541, {gutUpgrade:104}],
  [554, {cakeMix:488, tonic:988, compressor:1404}],
  [573, {jetHigh:1719, jetLow:1885}],
  [610, {acid:104}],
  [622, {digestCake:693, tonicDigest:1070, tonicMove:1235}],
  [643, {compressSpeed:1558}],
  [652, {jet:1741}],
  [680, {drain:104}],
  [692, {digestCakeMultiplier:891, compressCapacity:1558}],
  [700, {pressureSpeed:306}],
  [707, {jetEnergy:1719, jetCharge:1885}],
  [741, {digestCakeDuration:891, compressFeed:1558}],
  [753, {pressure:104}],
  [777, {pressureStomach:306}],
  [785, {cartDigest:1618}],
  [825, {cart:1410}],
  [832, {rocker:1250}],
  [900, {cartDrain:1618}],
  [904, {rockerSpeed:1250}],
  [1037, {takeoverDualShovel:321, takeoverBucket:629, takeoverNet:937, takeoverVacuum:1245, takeoverBlackHole:1553}],
  [1120, {driver:321, excavator:629, pickup:937, truck:1245, fleet:1553}],
  [1179, {nurseMove:629}],
  [1203, {tonicMaid:321}],
  [1234, {nurseFastInjection:629}],
];
const maidUpgrades = new Set(["driver", "excavator", "pickup", "truck", "fleet", "takeoverDualShovel",
  "takeoverBucket", "takeoverNet", "takeoverVacuum", "takeoverBlackHole", "tonicMaid", "nurseMove", "nurseFastInjection"]);
// Spread these connections across card edges so the straight lines clear sibling cards.
const skillPorts = {
  "gas:vacuum": [[.04, 0], [.78, 1]],
  "digestCake:digestCakeDuration": [[.46, 1], [0, .5]],
  "compressor:compressCapacity": [[.52, 1], [0, .5]],
  "compressor:compressFeed": [[.39, 1], [0, .5]],
  "compressor:cart": [[.12, 1], [.5, 0]],
  "compressor:rocker": [[.04, 1], [.5, 0]],
};

function focusSkill(id, topMargin = 28) {
  const node = $("skill-" + id);
  const viewport = $("upgrades");
  const bounds = node.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  viewport.scrollBy(bounds.left - view.left - 20, bounds.top - view.top - topMargin);
  node.focus({preventScroll: true});
}

function layoutSkillTree(board) {
  const positions = new Map(skillRows.flatMap(([y, row]) =>
    Object.entries(row).map(([id, x]) => [id, [x, y]])));
  const cards = new Map(shopCards.map(card => [card.entry.id, card]));
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "skill-lines");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<defs><marker id="skill-arrow" markerWidth="8" markerHeight="8" refX="8" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L8 4 L0 8 Z"/></marker></defs>';
  board.prepend(svg);
  for (const card of shopCards) {
    const {entry, node} = card;
    const [x, y] = positions.get(entry.id);
    node.style.setProperty("--skill-x", x * 1.18 + 14 + "px");
    node.style.setProperty("--skill-y", y);
    node.dataset.category = entry.section;
    node.classList.toggle("maid-skill", maidUpgrades.has(entry.id));
    for (const [from, rank] of entry.requires) {
      if (maidUpgrades.has(entry.id) && !maidUpgrades.has(from)) {
        if (entry.unavailable) continue;
        if (!card.references) {
          card.references = element("div", "skill-refs");
          node.append(card.references);
        }
        const link = element("button", "skill-ref");
        link.type = "button";
        link.dataset.skill = from;
        link.dataset.target = "skill-" + from;
        link.dataset.rank = rank;
        link.addEventListener("click", () => focusSkill(from));
        card.references.append(link);
        continue;
      }
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("data-category", groupById[from].section);
      line.setAttribute("marker-end", "url(#skill-arrow)");
      svg.append(line);
      const label = groupById[from].max > 1 ? document.createElementNS(svgNS, "text") : null;
      if (label) {
        label.textContent = rank + "级";
        svg.append(label);
      }
      treeEdges.push({from, rank, line, label, source: cards.get(from).button, target: card.button});
    }
  }
  new ResizeObserver(() => {
    const boxFor = button => {
      const style = getComputedStyle(button.parentElement);
      return {x:parseFloat(style.left), y:parseFloat(style.top), width:button.offsetWidth, height:button.offsetHeight};
    };
    for (const {from, line, label, source, target} of treeEdges) {
      const a = boxFor(source), b = boxFor(target);
      const {x:ax, y:ay} = a, {x:bx, y:by} = b;
      const dx = bx - ax, dy = by - ay;
      const end = box => Math.min(box.width / (2 * Math.abs(dx)), box.height / (2 * Math.abs(dy)));
      const start = end(a), finish = end(b);
      const ports = skillPorts[from + ":" + target.dataset.upgrade];
      const portPosition = (box, [x, y]) => [box.x + box.width * (x - .5), box.y + box.height * (y - .5)];
      const [[x1, y1], [x2, y2]] = ports ? [portPosition(a, ports[0]), portPosition(b, ports[1])]
        : [[ax + dx * start, ay + dy * start], [bx - dx * finish, by - dy * finish]];
      const points = {x1, y1, x2, y2};
      for (const [name, value] of Object.entries(points)) line.setAttribute(name, value);
      if (label) {
        const diagonal = dx !== 0 && dy !== 0;
        const along = diagonal ? .54 : .72;
        label.setAttribute("x", x1 + (x2 - x1) * along + (dx === 0 ? 13 : 0));
        label.setAttribute("y", y1 + (y2 - y1) * along + (diagonal && y2 < y1 ? 12 : -5));
      }
    }
  }).observe(board);
}

function createShop() {
  const starts = {body: "intake", tool: "shovel", facility: "cakeMix", auto: "takeoverDualShovel"};
  const topMargins = {body: 180, tool: 170, facility: 180, auto: 110};
  for (const [id, title] of sections) {
    const jump = element("button", "category-jump", title);
    jump.type = "button";
    jump.id = "tree-jump-" + id;
    jump.dataset.category = id;
    jump.addEventListener("click", () => {
      const start = id === "auto" && !game.owns("takeoverDualShovel") ? "driver" : starts[id];
      focusSkill(start, topMargins[id]);
    });
    $("tree-nav").append(jump);
  }
  const board = element("div", "skill-board");
  const maidHeading = element("h3", "maid-heading", "后续升级");
  maidHeading.id = "upgrade-category-auto";
  board.append(maidHeading);
  for (const entry of catalog) {
    if (hiddenShopCards.has(entry.id)) continue;
    const node = element("div", "skill-node");
    node.id = "skill-" + entry.id;
    node.tabIndex = -1;
    const button = element("button", "upgrade");
    button.type = "button";
    button.dataset.upgrade = entry.id;
    const copy = element("span", "upgrade-copy");
    const name = element("strong");
    const detail = element("small");
    copy.append(name, detail);
    const rank = element("span", "upgrade-rank");
    const cost = element("span", "upgrade-value");
    const coin = element("span", "coin");
    coin.setAttribute("aria-hidden", "true");
    const value = element("span");
    cost.append(coin, value);
    if (entry.placeholder) cost.append(element("span", "upgrade-status", "未实装"));
    if (entry.unavailable) {
      button.classList.add("is-unavailable");
      button.disabled = true;
      name.textContent = "未实装";
      button.append(copy);
    } else button.append(copy, cost, rank);
    button.addEventListener("pointerdown", event => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      cancelUpgradeHold();
      heldUpgradeButton = null;
      if (!canBuyAtShop()) return;
      upgradeHoldTimer = setTimeout(() => {
        heldUpgradeButton = button;
        if (canBuyAtShop() && game.downgrade(entry.id)) {
          render();
          save();
        }
      }, 650);
    });
    button.addEventListener("pointerleave", cancelUpgradeHold);
    button.addEventListener("click", event => {
      if (event.detail && heldUpgradeButton === button) return;
      if (canBuyAtShop() && game.buy(entry.id)) {
        render();
        showMaidUnlockDialog();
        save();
      }
    });
    const pin = element("button", "upgrade-pin", "📌");
    pin.type = "button";
    pin.addEventListener("click", () => {
      if (!pinnedUpgrades.delete(entry.id)) pinnedUpgrades.add(entry.id);
      renderShop();
      save();
    });
    shopCards.push({entry, node, button, pin, detail, value, coin, name, rank, copy, cost});
    node.append(button);
    if (!entry.unavailable) node.append(pin);
    board.append(node);
  }
  $("upgrades").append(board);
  layoutSkillTree(board);
}

function act(fn) {
  if (gamePaused) return;
  fn();
  render();
  save();
}

const actions = {
  toilet: game.startTrip, compressor: game.serveCompressed,
  rock: game.toggleRock,
};

function activate(id) {
  if (shopOpen() || game.compressorFeeding() || !actions[id]) return;
  if (!world.near(id)) { notify("请先走到设施旁。"); return; }
  const [, message, enabled] = contextAction(id);
  if (!enabled) { notify(message); return; }
  act(() => {
    if (actions[id]() && (id === "compressor" || (id === "rock" && game.state.rock))) world.clearKeys();
  });
}

function clickToEat(point) {
  if (gamePaused || shopOpen() || game.trip || game.compressorFeeding() || game.state.pickup) return;
  if (game.state.mouth) {
    if (game.canSwallow()) act(game.swallow);
  } else if (game.isSuctionTool() && game.suctionStock()) {
    act(game.releaseSuctionStock);
  } else if (game.canEat()) {
    act(() => world.pickCake(point));
  } else if (!point || world.hasNearbyCake()) {
    notify("胃已满，等消化后继续吃。");
  }
}

function suctionActive() {
  return suctionPointer !== null && cursor.classList.contains("is-visible") && !shopOpen() && game.canSuck();
}

worldMap.addEventListener("pointerdown", event => {
  const object = event.target.closest(".world-object");
  if (gamePaused || event.button !== 0 || event.pointerType !== "mouse" || !game.isSuctionTool() ||
      object || shopOpen() || game.trip || game.compressorFeeding()) return;
  suctionPointer = event.pointerId;
  worldMap.setPointerCapture(event.pointerId);
  followPointer(event);
  act(() => {
    game.beginSuction();
    if (game.canSwallow()) game.swallow();
    world.suckCake();
  });
});
function finishSuction() {
  if (suctionPointer === null) return;
  clearSuctionPointer();
  act(game.releaseSuctionStock);
}
window.addEventListener("pointerup", event => {
  if (event.button === 0 && suctionPointer === event.pointerId) finishSuction();
});
window.addEventListener("mouseup", event => {
  // When another mouse button is held, releasing the left button only emits mouseup.
  if (event.button === 0) finishSuction();
});
worldMap.addEventListener("lostpointercapture", event => {
  if (suctionPointer === event.pointerId) clearSuctionPointer();
});
$("world-map").addEventListener("click", event => {
  if (event.button !== 0) return;
  const object = event.target.closest(".world-object");
  if (event.detail > 0 && game.isSuctionTool() && !object) {
    event.stopPropagation();
    return;
  }
  if (object) return;
  event.stopPropagation();
  clickToEat(world.pointAt(event));
}, {capture:true});
$("interact").addEventListener("click", () => {
  if (game.state.rock) activate("rock");
  else if (currentStation() === "cake") clickToEat();
  else if (currentStation() !== "compressor") world.interact(id => id !== "compressor");
});
$("close-shop").addEventListener("click", closeShop);
$("pause-game").addEventListener("click", event => {
  gamePaused = !gamePaused;
  event.currentTarget.textContent = gamePaused ? "继续" : "暂停";
  event.currentTarget.setAttribute("aria-pressed", String(gamePaused));
  document.querySelector(".factory-layout").inert = gamePaused;
  world.clearKeys();
  clearSuctionPointer();
  hidePointer();
  setPlayClock(!document.hidden);
  lastTick = lastPaint = performance.now();
  render();
});
for (const button of sidebarModeButtons) {
  button.addEventListener("click", () => {
    if (sidebarMode === button.dataset.sidebarMode) return;
    sidebarMode = button.dataset.sidebarMode;
    $("available-upgrade-list").scrollTop = 0;
    renderShop();
    save();
  });
}
$("available-upgrade-list").addEventListener("keydown", event => {
  if (event.key === "ArrowUp" || event.key === "ArrowDown") event.stopPropagation();
});
$("shop-dialog").addEventListener("cancel", event => { event.preventDefault(); closeShop(); });
$("maid-unlock-dialog").addEventListener("close", () => {
  if (showMaidUnlockDialog()) save();
});
for (const [id, amount] of [["test-coins-small", 100], ["test-coins", balance.testCoins]]) {
  const button = $(id);
  const label = format.format(amount);
  button.textContent = "测试 +" + label;
  button.setAttribute("aria-label", "测试用，增加 " + label + " 糖币");
  button.addEventListener("click", () => {
    if (canBuyAtShop()) act(() => game.grantTestCoins(amount));
  });
}
$("test-coins-custom").addEventListener("click", () => {
  if (!canBuyAtShop()) return;
  const input = window.prompt("要增加多少糖币？请输入正整数。");
  if (input === null) return;
  const text = input.normalize("NFKC").trim();
  const amount = Number(text.replaceAll(",", ""));
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(text) || !Number.isSafeInteger(amount) || amount <= 0) {
    window.alert("请输入有效的正整数金额。");
    return;
  }
  const {coins, coinsEarned} = game.state;
  if (amount > Number.MAX_SAFE_INTEGER - Math.max(coins, coinsEarned)) {
    window.alert("金额过大，无法加入当前存档。");
    return;
  }
  act(() => game.grantTestCoins(amount));
});
$("toggle-details").addEventListener("click", (event) => {
  const expanded = event.currentTarget.closest(".shop").classList.toggle("show-details");
  event.currentTarget.setAttribute("aria-pressed", String(expanded));
  event.currentTarget.textContent = expanded ? "收起说明" : "展开说明";
});
$("toggle-mosaic").addEventListener("click", () => {
  mosaicEnabled = !mosaicEnabled;
  try { localStorage.setItem(mosaicKey, mosaicEnabled ? "on" : "off"); } catch {}
  renderShop();
});
$("tonic").addEventListener("click", () => act(game.inject));
$("tool-select").addEventListener("change", event => {
  clearSuctionPointer();
  act(() => game.equip(event.target.value));
  $("world-map").focus({preventScroll:true});
});

const editTimeButton = $("edit-play-time");
const timeEditor = $("play-time-editor");
const timeInput = $("play-time-input");
function closeTimeEditor() {
  timeEditor.hidden = true;
  editTimeButton.setAttribute("aria-expanded", "false");
  editTimeButton.focus({preventScroll:true});
}
editTimeButton.addEventListener("click", () => {
  if (!timeEditor.hidden) { closeTimeEditor(); return; }
  timeInput.value = formatPlayTime(playTime());
  timeInput.removeAttribute("aria-invalid");
  $("play-time-error").hidden = true;
  timeEditor.hidden = false;
  editTimeButton.setAttribute("aria-expanded", "true");
  timeInput.focus();
  timeInput.select();
});
timeEditor.addEventListener("submit", event => {
  event.preventDefault();
  const parts = timeInput.value.trim().match(/^(\d+)[:：]([0-5]?\d)[:：]([0-5]?\d)$/);
  const milliseconds = parts ? (Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3])) * 1000 : NaN;
  if (!Number.isSafeInteger(milliseconds)) {
    timeInput.setAttribute("aria-invalid", "true");
    $("play-time-error").hidden = false;
    timeInput.focus();
    return;
  }
  setPlayTime(milliseconds);
  closeTimeEditor();
  render();
  save();
});
timeEditor.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); closeTimeEditor(); }
});
$("cancel-play-time").addEventListener("click", closeTimeEditor);

$("reset").addEventListener("click", () => {
  if (!confirm("重新开始？这会重置当前进度，三个手动存档会保留。")) return;
  closeShop();
  clearSuctionPointer();
  game.reset();
  setPlayTime(0);
  if (!timeEditor.hidden) closeTimeEditor();
  pinnedUpgrades.clear();
  sidebarMode = "pinned";
  maidGreetingSeen = false;
  nurseGreetingSeen = false;
  world.reset();
  render();
  save();
  $("world-map").focus({preventScroll:true});
});
document.addEventListener("keydown", (event) => {
  if (gamePaused || $("maid-unlock-dialog").open || event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
      event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  if (event.code === "KeyQ") {
    event.preventDefault();
    if (shopOpen()) closeShop();
    else openShop();
  }
  if (event.code === "KeyF") {
    event.preventDefault();
    if (game.canInject()) act(game.inject);
    return;
  }
  if (shopOpen()) return;
  if (event.code === "KeyE") {
    event.preventDefault();
    if (game.trip) act(game.interruptTrip);
    else if (game.compressorFeeding()) act(game.pauseCompressor);
    else if (game.state.rock) activate("rock");
    else if (world.near("compressor")) activate("compressor");
    else world.interact();
  }
});
for (const event of ["pointerup", "pointercancel", "blur"]) window.addEventListener(event, cancelUpgradeHold);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelUpgradeHold();
    clearSuctionPointer();
  }
  setPlayClock(!document.hidden);
});
window.addEventListener("pagehide", () => {
  cancelUpgradeHold();
  clearSuctionPointer();
  setPlayClock(false);
});
window.addEventListener("pageshow", () => setPlayClock(!document.hidden));

createShop();
$("tonic-icon").append(FactoryArt.create("tonic"));
world = createFactoryWorld({map:$("world-map"), game, act:activate, openShop, closeShop, shopOpen, isPaused: () => gamePaused, notify, suctionActive,
  savedPosition: initialSave?.position, savedDepletion: initialSave?.cakeDepletion, savedMaid: initialSave?.maidProgress,
  savedNurse: initialSave?.nurseProgress, refreshDistantCakes: initialSave?.refreshDistantCakes === true});
setupSaveSlots();
render();
save();
requestAnimationFrame(() => {
  if (showMaidUnlockDialog()) save();
});
let lastTick = performance.now();
let lastPaint = lastTick;
function advance(now) {
  if (gamePaused || now <= lastTick) return;
  const pickingUp = Boolean(game.state.pickup);
  const serving = Boolean(game.state.serving);
  const dt = Math.min(0.5, (now - lastTick) / 1000);
  game.tick(dt, world.isInGasRange());
  lastTick = now;
  const maidChanged = world.updateToolMaid(dt);
  const nurseInjected = world.updateNurse(dt);
  const sucked = suctionActive() && world.suckCake();
  if (maidChanged || nurseInjected || sucked || (pickingUp && !game.state.pickup) || (serving && !game.state.serving)) {
    lastPaint = now;
    render();
    save();
  }
  renderChewCursor();
  if (now - lastPaint >= 90) {
    lastPaint = now;
    render();
  }
}
function frame() {
  if (!document.hidden) advance(performance.now());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => { if (document.hidden) advance(performance.now()); }, 50);
setInterval(save, 850);

