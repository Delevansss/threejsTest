"use strict";

function createFactoryWorld({map, game, act, openShop, closeShop, shopOpen, isPaused, notify, suctionActive,
  savedPosition, savedDepletion, savedMaid, savedNurse, refreshDistantCakes}) {
  const art = globalThis.FactoryArt;
  const width = 1000, height = 600;
  const startingPoint = {x: 423, y: 340, direction: "down"};
  const tickInterval = 100;
  const rulerTicks = document.getElementById("distance-ticks");
  const rulerMarker = document.getElementById("distance-marker");
  const rulerReadout = document.getElementById("distance-readout");
  const ticks = Array.from({length: Math.floor(width / tickInterval) + 1}, (_, index) => {
    const tick = document.createElement("span");
    tick.className = "distance-tick";
    tick.style.left = (index * tickInterval / width * 100) + "%";
    tick.append(document.createElement("span"));
    rulerTicks.append(tick);
    return tick;
  });
  let lastFirstTick;
  const playable = {right: 945, top: 85, bottom: 552};
  const workerSpeed = {gathering: 210, towardsPlayer: 280};
  const directions = new Map([
    ["KeyW", "up"], ["KeyS", "down"], ["KeyA", "left"], ["KeyD", "right"],
    ["ArrowUp", "up"], ["ArrowDown", "down"], ["ArrowLeft", "left"], ["ArrowRight", "right"],
  ]);
  const keys = new Set();
  const objects = new Map();
  const backdrops = document.createElement("div");
  const scene = document.createElement("div");
  backdrops.className = "world-backdrops";
  scene.className = "world-scene";
  map.append(backdrops, scene);
  const floorSections = new Map();
  let position = {...startingPoint};
  let cameraX = 0;
  let suctionPoint = null;
  let inShopRange = false;
  let lastFrame;
  let stepPhase = 0;
  let walking = false;
  let boosting = false;
  let lastPlayerLook = "";

  // Coordinates denote feet on the floor. Obstacles cover only the base of each sprite.
  function place(node, x, y, w, h) {
    Object.assign(node.style, {
      position: "absolute", left: (x / width * 100) + "%", top: (y / height * 100) + "%",
      width: (w / width * 100) + "%", height: (h / height * 100) + "%",
      transform: "translate(-50%, -100%)", zIndex: String(Math.round(y)),
    });
  }

  function addObject(id, name, x, y, w, h, radiusX, radiusY, unlock) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "world-object";
    node.dataset.object = id;
    node.id = "world-" + id;
    node.setAttribute("aria-label", name);
    place(node, x, y, w, h);
    const sprite = art.create(id);
    const caption = document.createElement("span");
    caption.className = "world-caption";
    const label = document.createElement("span");
    label.className = "world-label";
    label.textContent = name;
    const readout = document.createElement("span");
    readout.className = "world-readout";
    readout.hidden = true;
    caption.append(label, readout);
    node.append(sprite, caption);
    if (id === "compressor" || id === "rock") node.setAttribute("aria-keyshortcuts", "E");
    if (id !== "compressor") node.addEventListener("click", () => useObject(id));
    scene.append(node);
    objects.set(id, {id, name, x, y, radiusX, radiusY, unlock, node, sprite, label, readout, visible: false, lastLook: ""});
  }

  addObject("shop", "升级台", 785, 190, 133, 115, 49, 22);
  addObject("toilet", "马桶", 800, 438, 94, 88, 31, 16);
  addObject("compressor", "蛋糕压缩机", 545, 161, 110, 100, 39, 19, "compressor");
  addObject("rock", "摇摇车", 600, 441, 95, 88, 33, 17);
  const rocker = objects.get("rock");
  const toilet = objects.get("toilet");
  const gasRadius = 95;
  const gasRing = document.createElement("div");
  let gasStation = toilet;
  gasRing.id = "gas-refill-ring";
  gasRing.setAttribute("aria-hidden", "true");
  place(gasRing, toilet.x, toilet.y, gasRadius * 2, gasRadius * 2);
  gasRing.style.transform = "translate(-50%, -50%)";
  gasRing.style.zIndex = "0";
  scene.prepend(gasRing);

  function isInGasRange() {
    return (position.x - gasStation.x) ** 2 + (position.y - gasStation.y) ** 2 <= gasRadius ** 2;
  }
  // Keep the bases of facilities clear even before their upgrades are purchased.
  const maidHome = {x: 355, y: 490, radiusX: 27, radiusY: 16};
  // Keep the existing floor layout for saves that used the stationary maid.
  const stations = [...objects.values(), maidHome];
  const floor = createCakeFloor({map, game, width, height, right: playable.right, originX: startingPoint.x,
    savedDepletion, refreshDistantCakes,
    isClear: (x, y) => stations.every(object => footprint(object, x, y, 13) > 1)});

  function addDecoration(kind, x, y, w, h) {
    const node = document.createElement("div");
    node.className = "world-decoration";
    node.dataset.decoration = kind;
    place(node, x, y, w, h);
    node.style.pointerEvents = "none";
    node.append(art.create(kind));
    node.hidden = true;
    scene.append(node);
    return node;
  }
  const gasTank = addDecoration("gas", 862, 433, 56, 70);
  const shop = objects.get("shop");
  const techMaid = addDecoration("techMaid", shop.x + 95, shop.y + 2, 61, 75);
  const techMaidName = "科技女仆";
  techMaid.id = "world-tech-maid";
  techMaid.classList.add("world-maid");
  techMaid.setAttribute("role", "img");
  techMaid.setAttribute("aria-label", techMaidName);
  const techCaption = document.createElement("span");
  techCaption.className = "world-caption world-maid-name";
  techCaption.setAttribute("aria-hidden", "true");
  const techLabel = document.createElement("span");
  techLabel.className = "world-label";
  techLabel.textContent = techMaidName;
  techCaption.append(techLabel);
  techMaid.append(techCaption);
  techMaid.hidden = false;
  const nursePickup = {x: shop.x, y: shop.y - shop.radiusY * .6};
  const nurse = addDecoration("nurse", nursePickup.x, nursePickup.y, 56, 74);
  nurse.id = "world-nurse-maid";
  const nurseSprite = nurse.firstElementChild;
  const nurseCaption = document.createElement("span");
  nurseCaption.className = "world-caption world-maid-name";
  const nurseLabel = document.createElement("span");
  nurseLabel.className = "world-label";
  nurseLabel.textContent = "护士女仆";
  const nurseReadout = document.createElement("span");
  nurseReadout.className = "world-readout";
  nurseCaption.append(nurseLabel, nurseReadout);
  nurse.append(nurseCaption);
  const nursePosition = { ...nursePickup, direction: "down", steps: 0 };
  if (Number.isFinite(savedNurse?.x) && savedNurse.x <= playable.right &&
      Number.isFinite(savedNurse?.y) && savedNurse.y >= playable.top && savedNurse.y <= playable.bottom) {
    Object.assign(nursePosition, {x: savedNurse.x, y: savedNurse.y});
  }
  let nurseHasDose = savedNurse?.hasDose === true;
  let nurseInjectionElapsed = nurseHasDose && Number.isFinite(savedNurse.injectElapsed)
    ? Math.max(0, Math.min(savedNurse.injectElapsed, CAKE_DATA.balance.nurseInjectionTime)) : 0;
  let nurseSawPlayerRiding = false;
  const delivery = addDecoration("driver", 158, 161, 105, 88);
  let lastTruckTier = -1;
  const maid = document.createElement("div");
  maid.id = "world-tool-maid";
  maid.className = "world-maid";
  maid.hidden = true;
  place(maid, maidHome.x, maidHome.y, 85, 80);
  const maidSprite = art.create("toolStock");
  const maidCaption = document.createElement("span");
  maidCaption.className = "world-caption world-maid-name";
  const maidLabel = document.createElement("span");
  maidLabel.className = "world-label";
  maidCaption.append(maidLabel);
  const maidStockCaption = document.createElement("span");
  maidStockCaption.className = "world-caption";
  const maidStock = document.createElement("span");
  maidStock.className = "world-readout world-maid-stock";
  maidStockCaption.append(maidStock);
  maid.append(maidSprite, maidCaption, maidStockCaption);
  scene.append(maid);
  const maidPosition = {x: maidHome.x, y: maidHome.y, direction: "down", steps: 0};
  if (Number.isFinite(savedMaid?.x) && savedMaid.x <= playable.right &&
      Number.isFinite(savedMaid.y) && savedMaid.y >= playable.top && savedMaid.y <= playable.bottom) {
    Object.assign(maidPosition, {x: savedMaid.x, y: savedMaid.y});
  }
  let maidReturning = Boolean(game.state.toolStock && (savedMaid?.returning ?? true));
  let maidTarget = null;
  let maidLook = "";
  let maidStatus = "前往取食";
  const player = document.createElement("div");
  player.id = "world-player";
  player.className = "world-player";
  player.setAttribute("role", "img");
  player.setAttribute("aria-label", "玩家");
  player.style.pointerEvents = "none";
  place(player, position.x, position.y, 56, 74);
  const playerSprite = art.create("player");
  player.append(playerSprite);
  scene.append(player);
  const suctionStream = document.createElement("span");
  suctionStream.id = "vacuum-stream";
  suctionStream.hidden = true;
  suctionStream.setAttribute("aria-hidden", "true");
  scene.append(suctionStream);
  const compressor = objects.get("compressor");
  // The brass outlet is 43 world units right and 32 above the machine's feet.
  const outlet = {x: compressor.x + 43, y: compressor.y - 32};
  const hose = document.createElement("canvas");
  hose.id = "compressor-hose";
  hose.width = width;
  hose.height = height;
  hose.hidden = true;
  hose.setAttribute("aria-hidden", "true");
  scene.append(hose);
  const hosePen = hose.getContext("2d");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function viewPoint(event) {
    const bounds = map.getBoundingClientRect();
    return {x: (event.clientX - bounds.left) / bounds.width * width,
      y: (event.clientY - bounds.top) / bounds.height * height};
  }
  function pointAt(event) {
    const point = viewPoint(event);
    return {x: point.x + cameraX, y: point.y};
  }
  function suctionTarget() {
    if (!suctionPoint || suctionPoint.x < 0 || suctionPoint.x > width ||
        suctionPoint.y < playable.top || suctionPoint.y > playable.bottom) return null;
    const point = {x: suctionPoint.x + cameraX, y: suctionPoint.y};
    return point.x <= playable.right && floor.isInReach(position, point) ? point : null;
  }
  function paintSuction() {
    const target = suctionActive() && suctionTarget();
    const active = Boolean(target);
    if (suctionStream.hidden === active) suctionStream.hidden = !active;
    if (!active) return;
    suctionStream.classList.toggle("is-black-hole", game.state.tool === "blackHole");
    const direction = position.x < target.x ? 1 : -1;
    const startX = target.x;
    const startY = target.y - 6;
    const dx = position.x + direction * 21 - startX;
    const dy = position.y - 31 - startY;
    suctionStream.style.left = startX / width * 100 + "%";
    suctionStream.style.top = startY / height * 100 + "%";
    suctionStream.style.width = Math.hypot(dx, dy) / width * 100 + "%";
    suctionStream.style.transform = "translateY(-50%) rotate(" + Math.atan2(dy, dx) + "rad)";
  }

  function paintHose(now) {
    const active = game.compressorFeeding() && near("compressor");
    if (hose.hidden === active) hose.hidden = !active;
    if (!active || !hosePen) return;
    // The outlet and the profile mouth share the map's world coordinates.
    const direction = position.x < outlet.x ? 1 : -1;
    const mouthX = position.x + direction * 7;
    const mouthY = position.y - 32;
    const bend = Math.max(17, Math.min(42, Math.abs(outlet.x - mouthX) * 0.55));
    hosePen.clearRect(0, 0, width, height);
    hosePen.beginPath();
    hosePen.moveTo(outlet.x, outlet.y);
    hosePen.bezierCurveTo(outlet.x + 22, outlet.y + 16, mouthX + direction * bend, mouthY + 13, mouthX, mouthY);
    hosePen.lineCap = "round";
    hosePen.setLineDash([]);
    hosePen.lineWidth = 12;
    hosePen.strokeStyle = "#513a38";
    hosePen.stroke();
    hosePen.lineWidth = 8;
    hosePen.strokeStyle = "#dd9860";
    hosePen.stroke();
    hosePen.lineWidth = 3;
    hosePen.strokeStyle = "#fff1bd";
    hosePen.setLineDash([6, 9]);
    hosePen.lineDashOffset = reducedMotion.matches ? 0 : -now / 48;
    hosePen.stroke();
    hosePen.fillStyle = "#65453c";
    hosePen.fillRect(outlet.x - 4, outlet.y - 6, 8, 12);
    hosePen.fillStyle = "#f4ca78";
    hosePen.fillRect(outlet.x - 2, outlet.y - 5, 4, 10);
  }

  // Extend the small solid footprint to form a reachable ring on every side.
  function footprint(object, x, y, margin) {
    const dx = (x - object.x) / (object.radiusX + margin);
    const dy = (y - object.y + object.radiusY * 0.6) / (object.radiusY + margin);
    return dx * dx + dy * dy;
  }
  function passable(x, y) {
    if (x > playable.right || y < playable.top || y > playable.bottom) return false;
    for (const object of objects.values()) {
      if (object.visible && footprint(object, x, y, 0) < 1) return false;
    }
    return true;
  }
  function near(id, extra = 0) {
    const object = objects.get(id);
    return Boolean(object?.visible && footprint(object, position.x, position.y, 60 + extra) <= 1);
  }
  function nearest(accept = () => true) {
    let best = null;
    let distance = Infinity;
    for (const object of objects.values()) {
      if (!object.visible || !accept(object.id)) continue;
      const score = footprint(object, position.x, position.y, 60);
      if (score <= 1 && score < distance) {
        best = object.id;
        distance = score;
      }
    }
    return best;
  }

  function clearKeys() {
    keys.clear();
    walking = false;
    boosting = false;
    stepPhase = 0;
    lastFrame = undefined;
    paintPlayer();
  }
  function useObject(id) {
    const object = objects.get(id);
    if (!object?.visible || shopOpen() || isPaused()) return false;
    if (!near(id)) {
      notify("走到" + object.label.textContent + "旁再互动。");
      return false;
    }
    if (id === "shop") {
      clearKeys();
      inShopRange = true;
      openShop();
    } else {
      act(id);
      sync();
    }
    return true;
  }
  function interact(accept) {
    const id = nearest(accept);
    if (id) return useObject(id);
    notify("走到可互动的设施旁。");
    return false;
  }
  function refreshProximity() {
    for (const object of objects.values()) {
      object.node.classList.toggle("is-near", near(object.id));
    }
    if (!inShopRange && near("shop")) {
      inShopRange = true;
      clearKeys();
      if (!shopOpen()) openShop();
    } else if (inShopRange && !near("shop", 8)) {
      inShopRange = false;
      if (shopOpen()) closeShop();
    }
  }
  function paintPosition() {
    cameraX = Math.min(0, Math.round(position.x - 390));
    const firstSection = Math.floor(cameraX / width);
    const lastSection = Math.ceil((cameraX + width) / width) - 1;
    for (const [section, node] of floorSections) {
      if (section >= firstSection && section <= lastSection) continue;
      node.remove();
      floorSections.delete(section);
    }
    for (let section = firstSection; section <= lastSection; section++) {
      if (floorSections.has(section)) continue;
      const node = art.backdrop(section);
      node.style.left = (section * 100) + "%";
      floorSections.set(section, node);
      backdrops.append(node);
    }
    const offset = "translateX(" + (-cameraX / width * 100) + "%)";
    backdrops.style.transform = scene.style.transform = offset;
    floor.paint(cameraX);
    player.dataset.x = position.x.toFixed(1);
    player.dataset.y = position.y.toFixed(1);
    paintDistanceRuler();
  }
  function paintDistanceRuler() {
    const left = cameraX - startingPoint.x;
    const first = Math.ceil(left / tickInterval) * tickInterval;
    const offset = first - left;
    rulerTicks.style.transform = "translateX(" + (offset / width * 100) + "%)";
    ticks.forEach((tick, index) => {
      const positionOnScale = offset + index * tickInterval;
      const label = tick.firstElementChild;
      if (first !== lastFirstTick) label.textContent = (first + index * tickInterval).toLocaleString("zh-CN");
      label.style.visibility = positionOnScale < 34 || positionOnScale > width - 34 ? "hidden" : "";
    });
    lastFirstTick = first;
    rulerMarker.style.left = ((position.x - cameraX) / width * 100) + "%";
    const distance = Math.round(position.x - startingPoint.x);
    const direction = distance < 0 ? "向左 " : distance > 0 ? "向右 " : " ";
    const readout = "距起点" + direction + Math.abs(distance).toLocaleString("zh-CN") + " 单位";
    if (rulerReadout.textContent !== readout) rulerReadout.textContent = readout;
  }
  function paintPlayer() {
    const state = game.state;
    const riding = state.rock;
    // Keep the player's spot on the floor free for dismounting.
    player.style.left = ((riding ? rocker.x - 6 : position.x) / width * 100) + "%";
    player.style.top = ((riding ? rocker.y - 32 : position.y) / height * 100) + "%";
    player.style.zIndex = String(Math.round(riding ? rocker.y + 1 : position.y));
    const tool = state.tool;
    const feeding = game.compressorFeeding() && near("compressor");
    const suctionAim = suctionActive() && suctionTarget();
    const suction = Boolean(suctionAim);
    if (feeding) position.direction = position.x < outlet.x ? "right" : "left";
    if (suction) position.direction = position.x < suctionAim.x ? "right" : "left";
    const frame = walking ? Math.floor(stepPhase) % 2 : 0;
    const skates = game.owns("skates"), jet = game.owns("jet");
    const tier = tool === "bucket" ? game.level("bucket") - 1 : 0;
    const active = state.mouth > 0 || suction;
    const direction = riding ? "right" : position.direction;
    const look = [tool, direction, walking, frame, tier, skates, jet, boosting, active, feeding, riding].join("/");
    if (look !== lastPlayerLook) {
      lastPlayerLook = look;
      art.update(playerSprite, "player", {tool, direction, walking, frame, tier, skates, jet, boosting, active, feeding, riding});
      player.dataset.tool = tool;
      player.dataset.direction = direction;
      player.setAttribute("aria-label", riding ? "玩家坐在摇摇车上" : "玩家");
      player.classList.toggle("is-walking", walking);
    }
    player.classList.toggle("is-boosted", state.digestBoost > 0 || state.tonicLeft > 0);
    player.classList.toggle("is-emptying", Boolean(game.trip) || game.usingToiletRocker());
    player.classList.toggle("is-being-fed", feeding);
  }

  function paintMaid(maidTier, moving = false) {
    maid.hidden = !maidTier;
    if (maid.hidden) return;
    const {tool, name} = maidTier;
    const label = name + "女仆";
    const stock = "库存 " + game.state.toolStock.toLocaleString("zh-CN") + " 口";
    if (maidLabel.textContent !== label) maidLabel.textContent = label;
    if (maidStock.textContent !== stock) maidStock.textContent = stock;
    maid.style.left = (maidPosition.x / width * 100) + "%";
    maid.style.top = (maidPosition.y / height * 100) + "%";
    maid.style.zIndex = String(Math.round(maidPosition.y));
    maid.dataset.x = maidPosition.x.toFixed(1);
    maid.dataset.y = maidPosition.y.toFixed(1);
    const {direction, steps} = maidPosition;
    const frame = moving ? Math.floor(steps) % 2 : 0;
    const active = game.state.toolStock > 0;
    const tier = tool === "bucket" ? game.level("bucket") - 1 : 0;
    const look = [tool, moving, frame, direction, active, tier].join("/");
    if (look !== maidLook) {
      maidLook = look;
      art.update(maidSprite, "toolStock", {tool, walking: moving, frame, direction, active, tier});
    }
  }

  function stepWorker(worker, target, dt, stopDistance, speed) {
    const dx = target.x - worker.x, dy = target.y - worker.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= stopDistance) return true;
    const distanceToGo = distance - stopDistance;
    const travel = Math.min(speed * dt, distanceToGo);
    worker.x += dx / distance * travel;
    worker.y += dy / distance * travel;
    worker.direction = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    worker.steps += travel / 39;
    return travel >= distanceToGo;
  }

  function updateNurse(dt) {
    const hidden = !game.owns("tonicMaid");
    if (nurse.hidden !== hidden) nurse.hidden = hidden;
    if (hidden) return false;
    const riding = game.state.rock;
    const playerTarget = riding ? rocker : position;
    if (riding !== nurseSawPlayerRiding && nurseHasDose && nurseInjectionElapsed > 0) {
      // The player snaps to the seat or back to the floor. Keep the nurse beside them mid-injection.
      const previousTarget = nurseSawPlayerRiding ? rocker : position;
      nursePosition.x += playerTarget.x - previousTarget.x;
      nursePosition.y += playerTarget.y - previousTarget.y;
    }
    nurseSawPlayerRiding = riding;
    const target = nurseHasDose ? playerTarget : nursePickup;
    const speed = (nurseHasDose ? workerSpeed.towardsPlayer : workerSpeed.gathering) * game.nurseMoveMultiplier();
    const withinReach = nurseHasDose && Math.hypot(nursePosition.x - target.x, nursePosition.y - target.y) <= 20;
    const arrived = stepWorker(nursePosition, target, dt, nurseHasDose ? 14 : 1, speed);
    const injectionTime = game.nurseInjectionTime();
    let injected = false;
    if (nurseHasDose) {
      nurseInjectionElapsed = withinReach ? nurseInjectionElapsed + dt : 0;
      if (nurseInjectionElapsed + 0.000001 >= injectionTime) {
        injected = game.receiveNurseTonic();
        nurseHasDose = false;
        nurseInjectionElapsed = 0;
      }
    } else if (arrived) {
      nurseHasDose = true;
    }
    const {x, y, direction, steps} = nursePosition;
    nurse.style.left = (x / width * 100) + "%";
    nurse.style.top = (y / height * 100) + "%";
    nurse.style.zIndex = String(Math.round(y));
    nurse.dataset.x = x.toFixed(1);
    nurse.dataset.y = y.toFixed(1);
    const secondsLeft = Math.ceil((injectionTime - nurseInjectionElapsed) * 10) / 10;
    const status = !nurseHasDose ? "返回升级处取药"
      : nurseInjectionElapsed > 0 ? "注射中 · " + secondsLeft + " 秒" : "携带强化剂";
    if (nurseReadout.textContent !== status) nurseReadout.textContent = status;
    art.update(nurseSprite, "nurse", {direction, walking: !arrived, frame: Math.floor(steps) % 2, active: nurseHasDose});
    return injected;
  }

  function updateToolMaid(dt) {
    const maidTier = game.activeMaidTier();
    if (!maidTier) {
      maidStatus = "等待接管工具";
      paintMaid();
      return false;
    }
    const state = game.state;
    const {scoop} = game.getTool(maidTier.tool);
    if (state.toolStock >= scoop) maidReturning = true;
    let moving = false, changed = false;
    if (maidReturning) {
      moving = !stepWorker(maidPosition, position, dt, 28, workerSpeed.towardsPlayer);
      if (moving) {
        maidStatus = "跟随中";
      } else {
        changed = !suctionActive() && game.eatMaidStock();
        if (!state.toolStock) {
          maidReturning = false;
          maidTarget = null;
        }
        maidStatus = !maidReturning ? "前往取食" : state.mouth ? "等待吞咽" : "等待进食";
      }
    } else {
      maidTarget ??= floor.nearest(maidPosition, 320) ?? {x: maidPosition.x - 220, y: maidPosition.y, scouting: true};
      moving = !stepWorker(maidPosition, maidTarget, dt, 5, workerSpeed.gathering);
      maidStatus = "前往取食";
      if (!moving) {
        if (maidTarget.scouting) maidTarget = null;
        else {
          changed = game.collectMaidStock((amount, reach) => floor.take(maidPosition, maidTarget, amount, reach)) > 0;
          maidTarget = null;
          if (state.toolStock >= scoop) {
            maidReturning = true;
            maidStatus = "跟随中";
          }
        }
      }
    }
    paintMaid(maidTier, moving);
    return changed;
  }

  function showObject(object, name, text, kind, tier = 0, active = false, tool = "hand") {
    if (object.label.textContent !== name) {
      object.label.textContent = name;
      object.node.setAttribute("aria-label", name);
    }
    if (object.readout.textContent !== text) object.readout.textContent = text;
    object.readout.hidden = !text;
    const look = [kind, tier, active, tool].join("/");
    if (look === object.lastLook) return;
    object.lastLook = look;
    object.node.dataset.kind = kind;
    object.node.dataset.tier = String(tier);
    object.node.dataset.tool = tool;
    object.node.classList.toggle("is-running", active);
    art.update(object.sprite, kind, {tier, active, tool});
  }
  const truckTiers = ["driver", "excavator", "pickup", "truck", "fleet"];
  const names = new Map(CAKE_DATA.catalog.map(entry => [entry.id, entry.name]));
  function sync() {
    const state = game.state;
    const hasToiletRocker = game.owns("cart");
    const nextGasStation = hasToiletRocker ? rocker : toilet;
    if (nextGasStation !== gasStation) {
      gasStation = nextGasStation;
      gasRing.style.left = (gasStation.x / width * 100) + "%";
      gasRing.style.top = (gasStation.y / height * 100) + "%";
      place(gasTank, gasStation.x + 62, gasStation.y - 5, 56, 70);
    }
    for (const object of objects.values()) {
      object.visible = object.id === "rock" ? game.hasRocker()
        : object.id === "toilet" ? !hasToiletRocker : !object.unlock || game.owns(object.unlock);
      object.node.hidden = !object.visible;
      if (!object.visible) continue;
      switch (object.id) {
        case "shop":
          showObject(object, object.name, "按 Q 显示、靠近升级", "shop");
          break;
        case "toilet": {
          const pressure = game.owns("pressure");
          const charging = isInGasRange() && game.chargeNeed();
          const label = game.trip ? "排空中" : charging ? "自动补气中"
            : game.owns("gas") ? "蓝圈内自动补气" : "";
          showObject(object, pressure ? "负压马桶" : "马桶", label, "toilet", Number(pressure), Boolean(game.trip));
          break;
        }
        case "compressor": {
          const label = game.compressorFeeding()
            ? "送料 · 剩余 " + state.serving.bites + " 口"
            : state.serving ? "库存 " + state.compressed + " / " + game.compressorCapacity()
              : "按 E 提取 · " + state.compressed + " / " + game.compressorCapacity();
          showObject(object, object.name, label, "compressor", game.level("compressCapacity"), game.compressorFeeding());
          break;
        }
        case "rock": {
          const {id, tier} = game.rockerTier();
          const label = !state.rock ? "靠近按 E 上车"
            : game.usingToiletRocker() ? "消化加速并排空 · 按 E 下车" : "消化加速中 · 按 E 下车";
          showObject(object, names.get(id), label, "rock", tier, state.rock);
          break;
        }
        default:
          showObject(object, object.name, "", object.id);
      }
    }
    gasTank.hidden = !game.owns("gas");
    gasRing.classList.toggle("is-charging", isInGasRange() && game.chargeNeed());
    const truckTier = truckTiers.indexOf(game.activeTruck()?.id);
    delivery.hidden = truckTier < 0;
    if (truckTier >= 0 && truckTier !== lastTruckTier) {
      art.update(delivery.firstElementChild, "driver", {tier: truckTier, active: true});
    }
    lastTruckTier = truckTier;
    if (!game.activeMaidTier()) paintMaid();
    if (!passable(position.x, position.y)) {
      position = {...startingPoint};
      paintPosition();
    }
    paintPlayer();
    paintHose(performance.now());
    paintSuction();
    // Handle geometry changes after buying an upgrade without triggering a dialog during construction.
    for (const object of objects.values()) object.node.classList.toggle("is-near", near(object.id));
  }

  function getPosition() {
    return {x: Math.round(position.x * 100) / 100, y: Math.round(position.y * 100) / 100, direction: position.direction};
  }
  function reset() {
    position = {...startingPoint};
    inShopRange = false;
    Object.assign(maidPosition, {x: maidHome.x, y: maidHome.y, direction: "down", steps: 0});
    Object.assign(nursePosition, {...nursePickup, direction: "down", steps: 0});
    nurseHasDose = false;
    nurseInjectionElapsed = 0;
    nurseSawPlayerRiding = false;
    nurse.hidden = true;
    maidReturning = false;
    maidTarget = null;
    maidStatus = "前往取食";
    floor.reset();
    clearKeys();
    paintPosition();
    sync();
  }
  function keyDown(event) {
    if (isPaused() || shopOpen() || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.("input,textarea,select,[contenteditable=true],dialog[open]")) return;
    if (directions.has(event.code)) {
      event.preventDefault();
      if (!event.repeat && game.state.rock) act("rock");
    }
    else if (event.code !== "ShiftLeft" && event.code !== "ShiftRight") return;
    if (!event.repeat && !game.compressorFeeding()) keys.add(event.code);
  }
  function move(time) {
    if (isPaused()) {
      lastFrame = undefined;
      requestAnimationFrame(move);
      return;
    }
    const dt = lastFrame === undefined ? 0 : Math.min((time - lastFrame) / 1000, 0.06);
    lastFrame = time;
    let dx = 0, dy = 0;
    if (!shopOpen() && !game.trip && !game.compressorFeeding()) {
      for (const code of keys) {
        switch (directions.get(code)) {
          case "left": dx--; break;
          case "right": dx++; break;
          case "up": dy--; break;
          case "down": dy++; break;
        }
      }
    }
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    const moving = Boolean(dx || dy);
    const shiftHeld = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const step = game.stepMovement(dt, moving, shiftHeld);
    if (moving) {
      const oldX = position.x, oldY = position.y;
      // Substeps keep a fast boost from skipping over the base of a facility.
      const steps = Math.max(1, Math.ceil(step.distance / 10));
      const stride = step.distance / (steps * Math.hypot(dx, dy));
      for (let i = 0; i < steps; i++) {
        const x = Math.min(playable.right, position.x + dx * stride);
        const y = Math.max(playable.top, Math.min(playable.bottom, position.y + dy * stride));
        if (passable(x, position.y)) position.x = x;
        if (passable(position.x, y)) position.y = y;
      }
      walking = oldX !== position.x || oldY !== position.y;
      boosting = walking && step.boosting;
      position.direction = dx < 0 ? "left" : dx > 0 ? "right" : dy < 0 ? "up" : "down";
      if (walking) {
        stepPhase += dt * 8;
        paintPosition();
      }
      refreshProximity();
      paintPlayer();
    } else if (walking) {
      walking = false;
      boosting = false;
      stepPhase = 0;
      paintPlayer();
    }
    if (game.compressorFeeding() || !hose.hidden || suctionActive() || !suctionStream.hidden) {
      paintPlayer();
      paintHose(time);
      paintSuction();
    }
    requestAnimationFrame(move);
  }
  document.addEventListener("keydown", keyDown);
  document.addEventListener("keyup", event => keys.delete(event.code));
  window.addEventListener("blur", clearKeys);
  window.addEventListener("pagehide", clearKeys);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearKeys(); });

  sync();
  if (savedPosition && Number.isFinite(savedPosition.x) && Number.isFinite(savedPosition.y) &&
      passable(savedPosition.x, savedPosition.y)) {
    position = {x: savedPosition.x, y: savedPosition.y,
      direction: ["up", "down", "left", "right"].includes(savedPosition.direction) ? savedPosition.direction : "down"};
  }
  paintPosition();
  paintPlayer();
  paintMaid(game.activeMaidTier());
  // An existing save may resume beside the shop. Wait until the game has a world reference.
  requestAnimationFrame(() => { refreshProximity(); requestAnimationFrame(move); });
  return {
    sync, interact, near, nearest, reset, getPosition, clearKeys, pointAt, suctionTarget, isInGasRange, updateToolMaid, updateNurse,
    getMaidProgress: () => ({x: maidPosition.x, y: maidPosition.y, returning: maidReturning}),
    getNurseProgress: () => ({x: nursePosition.x, y: nursePosition.y, hasDose: nurseHasDose, injectElapsed: nurseInjectionElapsed}),
    getMaidStatus: () => maidStatus,
    getViewPosition: () => ({x: position.x - cameraX, y: position.y}),
    getCakeDepletion: floor.getDepletion,
    getCakeStackAt: event => floor.targetAt(pointAt(event))?.count ?? 0,
    hasNearbyCake: () => Boolean(floor.nearest(position)),
    aimSuction: event => { suctionPoint = viewPoint(event); },
    pickCake(point) {
      const target = point ? floor.targetAt(point) : floor.nearest(position);
      if (!target) return false;
      if (!floor.isInReach(position, target)) {
        notify("走近一点再吃。");
        return false;
      }
      return game.pick(amount => floor.take(position, target, amount));
    },
    suckCake() {
      const target = suctionTarget();
      return Boolean(target && game.suck(amount => floor.take(position, target, amount)));
    },
  };
}

globalThis.createFactoryWorld = createFactoryWorld;
