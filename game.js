"use strict";

const { saveVersion, balance, tools, sections, catalog, bucketTiers, intakeSizes, swallowStarts, swallowWidth, placeholderNote } = CAKE_DATA;
const $ = (id) => document.getElementById(id);
const saveKey = "cake-factory-prototype-save";
const legacySavePrefix = "cake-factory-prototype-v";
const mosaicKey = "cake-factory-upgrade-mosaic";
const format = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const playBite = createBiteEffects($("particles"), $("sound-toggle"));
const groupById = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
const shopCards = [];
const sidebarModeButtons = document.querySelectorAll("[data-sidebar-mode]");
const purchasable = catalog.filter((entry) => entry.cost > 0);
const options = Object.keys(tools);
const foodStations = new Set(["cake", "toolStock"]);
let world = null;
let noticeTimer;
let lastSaved = "";
let lastShop = "";
let lastSidebar = "";
let lastEquipment = "";
let mosaicEnabled = readMosaic();
let upgradeHoldTimer;
let heldUpgradeButton = null;
let suctionPointer = null;

function readMosaic() {
  try { return localStorage.getItem(mosaicKey) !== "off"; } catch { return true; }
}

function parseSave(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function upgradeSave(saved) {
  if (!Number.isSafeInteger(saved?.version) || saved.version < 21 || saved.version > saveVersion ||
      !Number.isSafeInteger(saved.coins) || !Number.isSafeInteger(saved.eaten) ||
      !saved.levels || typeof saved.levels !== "object" || Array.isArray(saved.levels)) return null;
  const upgraded = { ...saved, version: saveVersion };
  const { state } = createCakeGame(upgraded);
  return state.coins === saved.coins && state.eaten === saved.eaten ? upgraded : null;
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
const pinnedUpgrades = new Set(savedPins.filter(id => Object.hasOwn(groupById, id)));
let sidebarMode = initialSave?.sidebarMode === "unlocked" ? "unlocked" : "pinned";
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
  playStartedAt = document.hidden ? null : performance.now();
}

function formatPlayTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, "0")).join(":");
}

function setPlayClock(running) {
  if (running) {
    playStartedAt ??= performance.now();
  } else {
    playedMilliseconds = playTime();
    playStartedAt = null;
    save();
  }
}

function save() {
  if (saveProblem) {
    $("save-status").textContent = saveProblem;
    return;
  }
  const serialized = JSON.stringify({ ...game.save(), position: world.getPosition(), cakeDepletion: world.getCakeDepletion(),
    pinnedUpgrades: [...pinnedUpgrades],
    sidebarMode, playedMilliseconds: playTime() });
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
let lastChew = "";

function renderChewCursor() {
  const chewing = game.state.mouth > 0;
  const progress = chewing ? Math.min(100, 100 * game.state.chewing / balance.chew) : 0;
  const start = game.owns("swallow") ? game.swallowStart() : null;
  const ready = game.canSwallow();
  const stamp = [chewing, progress, start, ready].join("/");
  if (stamp === lastChew) return;
  lastChew = stamp;
  cursor.setAttribute("aria-valuenow", Math.round(progress));
  cursor.classList.toggle("is-ready", ready);
  chewFill.setAttribute("stroke-dasharray", progress + " 100");
  chewHead.toggleAttribute("hidden", !chewing);
  chewHead.setAttribute("transform", "rotate(" + progress * 3.6 + " 21 21)");
  chewZone.toggleAttribute("hidden", start === null);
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
  if (event.pointerType !== "mouse" || shopOpen()) return;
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
  return shopOpen() && Boolean(world?.near("shop"));
}

function cancelUpgradeHold() {
  clearTimeout(upgradeHoldTimer);
}

function openShop() {
  if (shopOpen()) return;
  world?.clearKeys();
  clearSuctionPointer();
  hidePointer();
  $("shop-dialog").showModal();
  $("shop-dialog").scrollTop = 0;
  renderShop();
}

function closeShop() {
  if (!shopOpen()) return;
  cancelUpgradeHold();
  $("shop-dialog").close();
  $("world-map").focus({preventScroll: true});
}

function contextAction(id) {
  const s = game.state;
  if (game.trip) return ["正在排空", "完成后可继续移动", false];
  switch (id) {
    case "cake": {
      if (suctionPointer !== null) return ["正在吸取", "松开左键进食", false];
      if (game.canSwallow()) return ["提前吞咽", "圆环已进入绿区，再点一下左键", true];
      if (s.mouth) return ["正在咀嚼", game.owns("swallow") ? "可在圆环绿区点击左键提前吞咽" : "吞下后可以继续吃", false];
      if (game.isSuctionTool()) {
        if (game.suctionStock() || game.suctionHasEnergy()) return ["吸取蛋糕", "按住左键吸取 · 松手进食", true];
        return [s.tool === "blackHole" ? "黑洞能量不足" : "吸尘器能量不足", "装备工具，在马桶旁按 E 补气", false];
      }
      if (s.stomach >= game.size()) return ["胃已满", "等待消化，肠道满时去马桶排空", false];
      return ["吃蛋糕", "左键点击附近的小蛋糕，入口即得糖币", true];
    }
    case "toilet": {
      if (game.chargeNeed()) {
        const tool = game.chargeTool();
        return [s.gut ? "排空并充能" : tool === "blackHole" ? "黑洞充能" : "吸尘器充能",
          "按 E 补气 · " + game.suctionChargeRate(tool) + " 单位/秒", game.canToilet()];
      }
      return ["排空", game.canToilet() ? "点击马桶或按 E 开始" : "目前没有需要排出的蛋糕或可用沼气", game.canToilet()];
    }
    case "shop": return ["查看升级", "在升级处用糖币购买天赋", true];
    case "compressor": {
      if (game.compressorFeeding()) return ["正在送料", "剩余 " + format.format(s.serving.bites) + " 口", false];
      const ready = game.canServeCompressed();
      if (s.serving) return ["继续提取", ready ? "按 E 继续 · 剩余 " + format.format(s.serving.bites) + " 口" : "胃满，腾出空间后继续", ready];
      return ["提取蛋糕", ready ? "按 E 提取 · 库存 " + format.format(s.compressed) + " 口" : s.compressed ? "胃满，腾出空间后提取" : "正在收集蛋糕", ready];
    }
    case "toolStock": return ["吃待取蛋糕", "待取 " + s.toolStock + " 口", Boolean(game.activeMaidTool() && s.toolStock && game.canEat())];
    case "rock": return [s.rock ? "停止摇摇车" : "启动摇摇车", "摇动时消化加快", true];
    case "workers": return [game.autoOn() ? "暂停女仆" : "启动女仆", "切换工作状态", game.hasWorkers()];
    default: return ["继续探索", "用 WASD 走到有蛋糕的地方。左侧可以继续探索。", false];
  }
}

function currentStation() {
  if (game.compressorFeeding()) return "compressor";
  const {mouth} = game.state;
  if (!game.trip && (mouth || suctionPointer !== null)) return "cake";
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
  $("test-coins-small").hidden = $("test-coins").hidden = !canBuy;
  const bought = purchasable.filter((entry) => game.owns(entry.id)).length;
  $("upgrade-count").textContent = bought + " / " + purchasable.length + " 项";
  $("toggle-mosaic").setAttribute("aria-pressed", String(mosaicEnabled));
  $("toggle-mosaic").textContent = mosaicEnabled ? "马赛克 开" : "马赛克 关";

  const automation = $("upgrade-category-auto");
  const revealAutomation = game.owns("compressor") || !game.locked(groupById.compressor).length;
  automation.textContent = revealAutomation ? "自动化" : "后续升级";
  $("tree-jump-auto").textContent = automation.textContent;
  automation.parentElement.classList.toggle("is-unrevealed", !revealAutomation);

  const sidebarRows = [];
  for (const card of shopCards) {
    const { entry, button, pin, detail, value, coin, name, icon, copy, cost } = card;
    const locked = game.locked(entry).length > 0;
    const level = game.level(entry.id);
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
    icon.hidden = copy.hidden = cost.hidden = masked;
    card.node.classList.toggle("learned", level > 0);
    if (card.references) card.references.hidden = Boolean(masked);
    if (masked) {
      button.removeAttribute("title");
      button.setAttribute("aria-label", "升级未解锁");
      name.textContent = detail.textContent = value.textContent = "";
      continue;
    }
    button.removeAttribute("aria-label");
    name.textContent = entry.name + (entry.max > 1 ? " · " + level + "/" + entry.max : "");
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
      detail.textContent = "每 " + balance.toolMaidInterval + " 秒带回 " + game.getTool(entry.deliveryTool).scoop + " 口。点击待取区进食。";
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
    button.title = detail.textContent;
    value.textContent = entry.autoUnlock ? (maxed ? "已点亮" : "未解锁")
      : entry.cost === 0 ? "初始" : maxed ? "已完成" : format.format(price);
    coin.hidden = maxed || entry.cost === 0;
  }
  renderSidebar(sidebarRows, s.coins);
  for (const {entry, references} of shopCards) {
    if (!references || references.hidden) continue;
    for (const link of references.children) {
      const source = $(link.dataset.target);
      const label = source.querySelector(".upgrade").classList.contains("is-masked") ? "未知升级" : groupById[link.dataset.skill].name;
      link.textContent = "↖ " + label + (link.dataset.rank > 1 ? " " + link.dataset.rank + "级" : "");
      link.title = "定位前置升级";
    }
  }
  for (const edge of treeEdges) edge.path.classList.toggle("met", game.level(edge.from) >= edge.rank);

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
  $("mouth").textContent = s.mouth ? "咀嚼中 · " + s.mouth + " 口" : "嘴里空闲";
  renderChewCursor();
  renderCakeStackCount();
  meter("stomach", s.stomach, game.size());
  meter("gut", s.gut, game.gutSize());
  $("stomach-count").textContent = s.stomach + " / " + game.size();
  $("gut-count").textContent = s.gut + " / " + game.gutSize();
  $("digest-rate").textContent = format.format(game.digestion()) + " 口 / 秒";
  const fuel = [];
  if (game.owns("gas")) fuel.push("沼气 " + format.format(s.gas));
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
    $("jet-label").textContent = "Shift 加速 · " + format.format(s.jetFuel) + " / " + jetMeter.max;
  }
  $("logistics").hidden = !game.owns("driver");
  $("logistics").textContent = "待卸货 " + s.delivery + " 口";
  const hasCompressor = game.owns("compressor");
  $("compressor-console").hidden = !hasCompressor;
  if (hasCompressor) {
    const capacity = game.compressorCapacity();
    const feedRate = game.compressorFeedRate();
    $("compressor-stock").textContent = "库存 " + format.format(s.compressed) + " / " + format.format(capacity)
      + " 口 · 收集 " + format.format(game.compressorCollectionRate()) + " · 出料 " + format.format(feedRate) + " 口/秒";
    $("compressor-meter").max = capacity;
    $("compressor-meter").value = s.compressed;
    const countdown = $("compressor-countdown");
    countdown.hidden = !game.compressorFeeding();
    countdown.value = countdown.hidden ? 0 : s.serving.bites / s.serving.total;
  }
  const maidTool = game.activeMaidTool();
  $("tool-stock-status").hidden = !maidTool;
  if (maidTool) {
    const tool = game.getTool(maidTool);
    const timer = game.autoOn() ? "还剩 " + Math.ceil(s.toolMaidWait) + " 秒" : "暂停中";
    $("tool-stock-status").textContent = tool.name + " " + tool.scoop + " 口/趟 · 待取 " + format.format(s.toolStock) + " 口 · " + timer;
  }
  $("portion").textContent = Math.min(game.manualBiteSize(), game.size()) + " 口";
  $("tool-reach").textContent = game.getTool(s.tool).reach + " 单位";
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
    $("tonic-label").textContent = active ? "强化中 · " + Math.ceil(s.tonicLeft) + " 秒"
      : ready ? "就绪" : "冷却 · " + Math.ceil(s.tonicWait) + " 秒";
  }
  $("auto-tag").hidden = !game.autoOn();
  world?.sync();
  const id = currentStation();
  const [action, message, enabled] = contextAction(id);
  $("action-title").textContent = action;
  $("hint").textContent = message;
  $("interact").hidden = id === "compressor";
  $("interact").disabled = !enabled;
  $("interact-key").textContent = !id || foodStations.has(id) ? "左键" : "E";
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

function layoutBranch(board, cards) {
  const local = new Map(cards.map(card => [card.entry.id, card]));
  const lines = document.createElementNS(svgNS, "svg");
  lines.setAttribute("class", "skill-lines");
  lines.setAttribute("aria-hidden", "true");
  board.prepend(lines);
  const edges = [];
  for (const card of cards) {
    card.children = [];
    card.parents = card.entry.requires.filter(([id]) => local.has(id));
    for (const [id, rank] of card.entry.requires) {
      if (local.has(id)) {
        const path = document.createElementNS(svgNS, "path");
        lines.append(path);
        const edge = {path, from: id, rank, source: local.get(id).button, target: card.button};
        edges.push(edge);
        treeEdges.push(edge);
      }
      if (!local.has(id) || rank > 1 || card.entry.requires.length > 1) {
        if (!card.references) {
          card.references = element("div", "skill-refs");
          card.node.append(card.references);
        }
        const link = element("button", "skill-ref");
        link.type = "button";
        link.dataset.target = "skill-" + id;
        link.dataset.skill = id;
        link.dataset.rank = rank;
        link.addEventListener("click", () => {
          const target = $(link.dataset.target);
          target.scrollIntoView({block: "center", inline: "center"});
          target.focus({preventScroll: true});
        });
        card.references.append(link);
      }
    }
  }
  if (!edges.length) {
    board.classList.add("root-nodes");
    board.closest(".skill-block").style.setProperty("--units", Math.min(4, cards.length));
    return;
  }
  function depth(card) {
    if (card.depth === undefined) card.depth = Math.max(0, ...card.parents.map(([id]) => depth(local.get(id)) + 1));
    return card.depth;
  }
  for (const card of cards) {
    depth(card);
    const parent = card.parents.map(([id]) => local.get(id)).find(other => other.depth === card.depth - 1);
    if (parent) parent.children.push(card);
  }
  let row = 1;
  function place(card) {
    const start = row;
    if (card.children.length) card.children.forEach(place);
    else row++;
    card.node.style.gridArea = start + " / " + (card.depth + 1) + " / " + row + " / span 1";
  }
  cards.filter(card => !card.depth).forEach(place);
  const columns = 1 + Math.max(...cards.map(card => card.depth));
  board.style.setProperty("--columns", columns);
  board.closest(".skill-block").style.setProperty("--units", columns);
  // Card heights change when a mosaic clears or a description wraps.
  const draw = () => {
    const origin = board.getBoundingClientRect();
    for (const {path, source, target} of edges) {
      const a = source.getBoundingClientRect(), b = target.getBoundingClientRect();
      const x = a.right - origin.left, y = a.top + a.height / 2 - origin.top;
      const endX = b.left - origin.left, endY = b.top + b.height / 2 - origin.top;
      const mid = (x + endX) / 2;
      path.setAttribute("d", "M" + x + " " + y + " C" + mid + " " + y + " " + mid + " " + endY + " " + endX + " " + endY);
    }
  };
  const observer = new ResizeObserver(draw);
  observer.observe(board);
  cards.forEach(card => observer.observe(card.node));
}

function createShop() {
  const icons = { body: "◒", tool: "◆", facility: "▣", auto: "✦" };
  for (const [id, title, groups] of sections) {
    const pane = element("section", "upgrade-pane");
    pane.dataset.category = id;
    const heading = element("h3", "upgrade-category", title);
    heading.id = "upgrade-category-" + id;
    pane.setAttribute("aria-labelledby", heading.id);
    pane.append(heading);
    const jump = element("a", "category-jump", title);
    jump.id = "tree-jump-" + id;
    jump.href = "#" + heading.id;
    jump.dataset.category = id;
    $("tree-nav").append(jump);
    const boards = [];
    for (const [group, rows, options] of groups) {
      if (group || !boards.length) {
        const block = element("div", "skill-block");
        block.append(element("h4", "upgrade-group", group + (options?.placeholder ? placeholderNote : "")));
        const viewport = element("div", "skill-viewport");
        const board = element("div", "skill-board");
        viewport.append(board);
        block.append(viewport);
        pane.append(block);
        boards.push({board, cards: []});
      }
      const {board, cards} = boards[boards.length - 1];
      for (const row of rows) {
        const entry = groupById[row[0]];
        const node = element("div", "skill-node");
        node.id = "skill-" + entry.id;
        node.tabIndex = -1;
        const button = element("button", "upgrade");
        button.type = "button";
        button.dataset.upgrade = entry.id;
        const icon = element("span", "upgrade-icon", icons[id]);
        icon.setAttribute("aria-hidden", "true");
        const copy = element("span", "upgrade-copy");
        const name = element("strong");
        const detail = element("small");
        copy.append(name, detail);
        const cost = element("span", "upgrade-value");
        const coin = element("span", "coin");
        coin.setAttribute("aria-hidden", "true");
        const value = element("span");
        cost.append(coin, value);
        if (entry.placeholder) cost.append(element("span", "upgrade-status", "未实装"));
        button.append(icon, copy, cost);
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
        const card = {entry, node, button, pin, detail, value, coin, name, icon, copy, cost};
        shopCards.push(card);
        cards.push(card);
        node.append(button, pin);
        board.append(node);
      }
    }
    $("upgrades").append(pane);
    boards.forEach(({board, cards}) => layoutBranch(board, cards));
  }
}

function act(fn) {
  fn();
  render();
  save();
}

const actions = {
  toilet: game.startTrip, compressor: game.serveCompressed,
  toolStock: game.eatToolStock, rock: game.toggleRock,
  workers: game.toggleWorkers,
};

function activate(id) {
  if (shopOpen() || game.compressorFeeding() || !actions[id]) return;
  if (!world.near(id)) { notify("请先走到设施旁。"); return; }
  const [, message, enabled] = contextAction(id);
  if (!enabled) { notify(message); return; }
  act(() => {
    if (actions[id]() && id === "compressor") world.clearKeys();
  });
}

function clickToEat(point) {
  if (shopOpen() || game.trip || game.compressorFeeding()) return;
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
  if (event.button !== 0 || event.pointerType !== "mouse" || !game.isSuctionTool() ||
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
  if (object && !foodStations.has(object.dataset.object)) return;
  if (game.state.mouth || !object) {
    event.stopPropagation();
    clickToEat(world.pointAt(event));
  }
}, {capture:true});
$("interact").addEventListener("click", () => {
  if (currentStation() === "cake") clickToEat();
  else if (currentStation() !== "compressor") world.interact(id => id !== "compressor");
});
$("close-shop").addEventListener("click", closeShop);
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
for (const [id, amount] of [["test-coins-small", 100], ["test-coins", balance.testCoins]]) {
  const button = $(id);
  const label = format.format(amount);
  button.textContent = "测试 +" + label;
  button.setAttribute("aria-label", "测试用，增加 " + label + " 糖币");
  button.addEventListener("click", () => {
    if (canBuyAtShop()) act(() => game.grantTestCoins(amount));
  });
}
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
  if (!confirm("重新开始？这会清除本机的当前进度。")) return;
  closeShop();
  clearSuctionPointer();
  game.reset();
  setPlayTime(0);
  if (!timeEditor.hidden) closeTimeEditor();
  pinnedUpgrades.clear();
  sidebarMode = "pinned";
  world.reset();
  render();
  save();
  $("world-map").focus({preventScroll:true});
});
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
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
    if (world.near("compressor")) activate("compressor");
    else world.interact(id => !foodStations.has(id));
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
world = createFactoryWorld({map:$("world-map"), game, act:activate, openShop, closeShop, shopOpen, notify, suctionActive,
  savedPosition: initialSave?.position, savedDepletion: initialSave?.cakeDepletion});
render();
save();
let lastTick = performance.now();
let lastPaint = lastTick;
function advance(now) {
  if (now <= lastTick) return;
  game.tick(Math.min(0.5, (now - lastTick) / 1000));
  lastTick = now;
  if (suctionActive() && world.suckCake()) {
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

