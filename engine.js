"use strict";

function createCakeGame(saved, emit = () => {}, random = Math.random) {
  const { saveVersion, balance, tools, catalog, bucketTiers, toolMaidTiers, vehicles, intakeSizes, swallowStarts, swallowWidth, rankBonus } = CAKE_DATA;
  const byId = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
  const rockerTiers = [["cart", 1.6], ["megaRocker", 1.1], ["giantRocker", 0.6], ["rocker", 0.25]];
  const suctionTools = {
    vacuum: {fuel: "vac", stock: "vacuumStock", pending: "vacuumMealPending", energy: "vacEnergy", charge: "vacCharge",
      baseEnergy: balance.vacuumEnergy, baseCharge: balance.vacuumCharge},
    blackHole: {fuel: "blackHoleFuel", stock: "blackHoleStock", pending: "blackHoleMealPending", energy: "blackHoleEnergy",
      charge: "blackHoleCharge", baseEnergy: balance.blackHoleEnergy, baseCharge: balance.blackHoleCharge},
  };
  let s;
  let m;
  let stomachCapacity;
  let cakeBonuses;
  let trip = null;
  let clock = 0;
  let lastPick = -100;
  let digestCarry = 0;
  let drainCarry = 0;
  let truckWait = 0;
  let compressCarry = 0;
  let feedCarry = 0;
  let feedFeedback = null;
  let feedFeedbackTime = 0;

  const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const duration = (value, max = 120) => Number.isFinite(value) && value >= 0 ? Math.min(value, max) : 0;
  function level(id) {
    const entry = byId[id];
    if (entry?.autoUnlock) return entry.requires.every(([parent, rank]) => level(parent) >= rank) ? 1 : 0;
    return s.levels[id] || 0;
  }
  function price(id) {
    const entry = byId[id];
    const rank = level(id);
    const basePrice = entry.rankCosts?.[rank] ?? Math.round(entry.cost * Math.pow(1.7, rank));
    return entry.section === "body" || id === "shovel" ? basePrice : basePrice * balance.upgradePriceMultiplier;
  }
  const owns = (id) => level(id) > 0;
  const locked = (entry) => entry.requires.filter(([id, required]) => level(id) < required);
  const size = () => stomachCapacity;
  const gutSize = () => balance.gut + (m.gut || 0);
  const biteSize = () => intakeSizes[level("intake")];
  const manualBiteSize = () => s.tool === "hand" ? biteSize() : getTool(s.tool).scoop;
  const isSuctionTool = (id = s.tool) => Object.hasOwn(suctionTools, id);
  const suctionFuel = (id = s.tool) => s[suctionTools[id].fuel];
  const maxSuctionFuel = (id = s.tool) => suctionTools[id].baseEnergy + (m[suctionTools[id].energy] || 0);
  const suctionChargeRate = id => suctionTools[id].baseCharge + (m[suctionTools[id].charge] || 0);
  const suctionStock = (id = s.tool) => s[suctionTools[id].stock];
  const suctionStockCapacity = id => id === "blackHole" ? Infinity : size();
  const suctionHasEnergy = () => isSuctionTool() && suctionFuel() >= 1 - 0.000001;
  const canSuck = () => !trip && !compressorFeeding() && suctionHasEnergy() && suctionStock() < suctionStockCapacity(s.tool);
  const vacuumLuck = () => owns("vacLuckyMax") ? 0.5 : owns("vacLucky") ? 0.02 : 0;
  const swallowStart = () => swallowStarts[level("earlySwallow")];
  const canSwallow = () => {
    const progress = 100 * s.chewing / balance.chew;
    return s.mouth > 0 && owns("swallow") && progress >= swallowStart() - 0.000001
      && progress <= swallowStart() + swallowWidth + 0.000001;
  };
  const canEat = () => !trip && !s.mouth && s.stomach < size();
  const activeMaidTool = () => owns("toolMaid") ? toolMaidTiers.findLast(tier => owns(tier.id))?.tool : undefined;
  const hasWorkers = () => owns("driver") || owns("tonicMaid") || Boolean(activeMaidTool());
  const autoOn = () => hasWorkers() && s.auto;
  const compressorCapacity = () => balance.compressorCapacity + (m.compressCapacity || 0);
  const compressorCollectionRate = () => balance.compressorSpeed + (m.compressSpeed || 0);
  const compressorFeedRate = () => balance.compressorFeed + (m.compressFeed || 0);
  const compressorFeeding = () => Boolean(s.serving && !s.serving.paused);
  const compressorRoom = () => size() - s.stomach - s.mouth;
  const canServeCompressed = () => owns("compressor") && !trip && compressorRoom() > 0
    && (s.serving ? Boolean(s.serving.paused) : s.compressed > 0);
  const tonicCooldown = () => balance.tonicCooldown - (m.tonicCooldown || 0);
  const tonicDuration = () => balance.tonicDuration + (m.tonicDuration || 0);
  const maxJetFuel = () => owns("jet") ? balance.jetEnergy + (m.jetEnergy || 0) : 0;
  const jetChargeRate = () => balance.jetCharge + (m.jetCharge || 0);
  const activeTruck = () => vehicles.findLast(vehicle => owns(vehicle.id));

  function fresh() {
    return {
      coins: 0, coinsEarned: 0, eaten: 0, disposed: 0, mouth: 0, chewing: 0, stomach: 0, gut: 0,
      gas: 0, vac: 0, jetFuel: 0, vacuumStock: 0, vacuumMealPending: false, toolStock: 0, toolMaidWait: balance.toolMaidInterval, compressed: 0, serving: null, delivery: 0,
      blackHoleFuel: 0, blackHoleStock: 0, blackHoleMealPending: false,
      tonicLeft: 0, tonicWait: 0, digestBoost: 0,
      auto: true, rock: false, tool: "hand",
      levels: { hand: 1, toilet: 1 },
    };
  }

  function modifiers() {
    m = {};
    for (const [id, quantity] of Object.entries(s.levels)) {
      for (const [name, perLevel] of Object.entries(byId[id].effect)) {
        m[name] = (m[name] || 0) + rankBonus(perLevel, quantity);
      }
    }
    cakeBonuses = {
      richChance: Math.min(100, balance.richChance + (m.richChance || 0)),
      richMultiplier: balance.richMultiplier + (m.richMultiplier || 0),
      digestCakeChance: Math.min(100, balance.digestCakeChance + (m.digestCakeChance || 0)),
      digestCakeMultiplier: balance.digestCakeMultiplier + (m.digestCakeMultiplier || 0),
      digestCakeDuration: balance.digestCakeDuration + (m.digestCakeDuration || 0),
    };
    // Let each unlocked tool fit its full batch into an empty stomach, even after switching tools.
    const toolCapacity = Object.keys(tools).filter((id) => id !== "hand" && owns(id)).map((id) => {
      const multiplier = id === "vacuum" && owns("vacLucky") ? 2 : 1;
      return getTool(id).scoop * multiplier;
    });
    const capacity = Math.max(balance.stomach, biteSize(), ...toolCapacity) + (m.stomach || 0);
    stomachCapacity = Math.max(capacity, m.stomachMinimum || 0);
  }

  function restore(current) {
    s = fresh();
    if (current?.version === saveVersion) {
      for (const key of ["coins", "coinsEarned", "eaten", "disposed", "mouth", "stomach", "gut", "vacuumStock", "blackHoleStock", "toolStock", "compressed", "delivery"]) {
        s[key] = count(current[key]);
      }
      for (const key of ["gas", "vac", "jetFuel", "blackHoleFuel"]) {
        s[key] = duration(current[key], Number.MAX_SAFE_INTEGER);
      }
      for (const key of ["chewing", "tonicLeft", "tonicWait", "digestBoost"]) s[key] = duration(current[key]);
      if (current.toolMaidWait > 0 && current.toolMaidWait <= balance.toolMaidInterval) {
        s.toolMaidWait = current.toolMaidWait;
      }
      for (const entry of catalog) {
        const amount = Math.min(count(current.levels?.[entry.id]), entry.max);
        if (amount) s.levels[entry.id] = amount;
      }
      s.tool = typeof current.tool === "string" && Object.hasOwn(tools, current.tool) && owns(current.tool) ? current.tool : "hand";
      for (const [id, {stock, pending}] of Object.entries(suctionTools)) {
        if (!owns(id)) s[stock] = 0;
        s[pending] = s[stock] > 0 && current[pending] === true;
      }
      s.auto = current.auto !== false;
      s.rock = Boolean(current.rock && owns("rocker"));
    }
    modifiers();
    s.jetFuel = Math.min(s.jetFuel, maxJetFuel());
    s.blackHoleFuel = owns("blackHole") ? Math.min(s.blackHoleFuel, maxSuctionFuel("blackHole")) : 0;
    if (!owns("compressor")) s.compressed = 0;
    const serving = current?.version === saveVersion ? current.serving : null;
    const bites = count(serving?.bites);
    if (bites > 0 && bites <= s.compressed) {
      s.serving = { bites, total: Math.max(bites, count(serving.total)), paused: serving.paused === true };
    }
    // A capacity downgrade can leave food in a full stomach or gut until it is processed.
    if (s.eaten !== s.mouth + s.stomach + s.gut + s.disposed) {
      s = fresh();
      modifiers();
    }
  }

  function getTool(id, lucky = false) {
    const tool = id === "bucket" ? bucketTiers[Math.max(0, level("bucket") - 1)] : tools[id];
    let { scoop, delay, reach } = tool;
    switch (id) {
      case "net":
        scoop = (scoop + (m.net || 0)) * (1 + level("netSpread"));
        reach += m.netReach || 0;
        break;
      case "vacuum":
        scoop += (m.vac || 0) + (m.vacRange || 0);
        reach += m.vacReach || 0;
        delay *= 1 - (m.vacSpeed || 0);
        if (lucky && random() < vacuumLuck()) scoop *= 2;
        break;
      case "blackHole":
        reach += m.blackHoleReach || 0;
        delay *= 1 - (m.blackHoleSpeed || 0);
        break;
      default:
        reach += m.handReach || 0;
    }
    return { ...tool, scoop: Math.ceil(scoop), delay, reach };
  }

  function moveSpeed(boosting = false) {
    const speed = balance.walkSpeed + (m.walkSpeed || 0) + (m.skateSpeed || 0) + (m.jetLow || 0);
    const boost = boosting && owns("jet") ? balance.jetBoost + (m.jetHigh || 0) : 0;
    const tonic = s.tonicLeft > 0 ? 1 + (m.tonicMove || 0) / 100 : 1;
    return (speed + boost) * tonic;
  }

  function stepMovement(dt, moving, shiftHeld) {
    if (trip || compressorFeeding()) return {distance: 0, boosting: false};
    const speed = moving ? moveSpeed() : 0;
    if (!owns("jet")) return {distance: speed * dt, boosting: false};
    if (moving && shiftHeld) {
      const boostedTime = Math.min(dt, s.jetFuel / balance.jetDrain);
      s.jetFuel = Math.max(0, s.jetFuel - boostedTime * balance.jetDrain);
      return {distance: speed * (dt - boostedTime) + moveSpeed(true) * boostedTime, boosting: boostedTime > 0};
    }
    if (!shiftHeld) {
      const filled = Math.min(s.gas, maxJetFuel() - s.jetFuel, jetChargeRate() * dt);
      s.gas -= filled;
      s.jetFuel += filled;
    }
    return {distance: speed * dt, boosting: false};
  }

  function digestion() {
    const rockerTier = s.rock && rockerTiers.find(([id]) => owns(id));
    const rocker = rockerTier ? rockerTier[1] + (m.rockerSpeed || 0) : 0;
    const tonic = s.tonicLeft > 0 ? balance.tonicDigestion + (m.tonicDigest || 0) : 1;
    const food = s.digestBoost > 0 ? cakeBonuses.digestCakeMultiplier : 1;
    return (balance.digestion + (m.digestion || 0)) * (1 + rocker) * tonic * food;
  }

  function chargeTool() {
    if (trip) return trip.chargeTool;
    if (isSuctionTool()) return s.tool;
    return Object.keys(suctionTools).find(owns);
  }

  function chargeNeed() {
    const id = chargeTool();
    return Boolean(id && s.gas > 0 && suctionFuel(id) < maxSuctionFuel(id));
  }

  function canToilet() {
    return !trip && !compressorFeeding() && (s.gut > 0 || (owns("pressureStomach") && s.stomach > 0) || chargeNeed());
  }

  function startTrip() {
    if (!canToilet()) return false;
    trip = { phase: "out", left: balance.trip, chargeTool: chargeTool() };
    return true;
  }

  function canInject() {
    return owns("tonic") && s.tonicWait <= 0;
  }

  function inject() {
    if (!canInject()) return false;
    s.tonicWait = tonicCooldown();
    s.tonicLeft = tonicDuration();
    emit("注射强化针。");
    return true;
  }

  function grantCoins(amount) {
    s.coins += amount;
    s.coinsEarned += amount;
  }

  function rewardBites(bites) {
    let richBites = 0;
    let digestBites = 0;
    for (let i = 0; i < bites; i++) {
      if (owns("rich") && random() < cakeBonuses.richChance / 100) richBites++;
      if (owns("digestCake") && random() < cakeBonuses.digestCakeChance / 100) digestBites++;
    }
    if (digestBites) s.digestBoost = cakeBonuses.digestCakeDuration;
    const pay = (bites + richBites * (cakeBonuses.richMultiplier - 1)) * balance.coins;
    s.eaten += bites;
    grantCoins(pay);
    return { bites, pay, richBites, digestBites };
  }

  function putInMouth(bites) {
    s.mouth = bites;
    s.chewing = 0;
    emit(rewardBites(bites));
  }

  function finishChewing() {
    s.stomach += s.mouth;
    s.mouth = 0;
    s.chewing = 0;
  }

  function eatToolStock() {
    if (!activeMaidTool() || !s.toolStock || !canEat()) return false;
    const bites = Math.min(s.toolStock, size() - s.stomach);
    s.toolStock -= bites;
    putInMouth(bites);
    return true;
  }

  function pick(takeBites = amount => amount) {
    if (isSuctionTool()) {
      if (!canEat() || compressorFeeding()) return false;
      if (!suctionStock() && !suck(takeBites)) return false;
      return releaseSuctionStock();
    }
    if (!canEat() || clock - lastPick < getTool(s.tool).delay) return false;
    const portion = s.tool === "hand" ? biteSize() : getTool(s.tool, true).scoop;
    const bites = takeBites(Math.min(portion, size() - s.stomach));
    if (!bites) return false;
    lastPick = clock;
    putInMouth(bites);
    return true;
  }

  function beginSuction() {
    if (isSuctionTool()) s[suctionTools[s.tool].pending] = false;
  }

  function suck(takeBites = amount => amount) {
    if (!isSuctionTool()) return false;
    const {fuel, stock} = suctionTools[s.tool];
    beginSuction();
    if (!canSuck() || clock - lastPick < getTool(s.tool).delay) return false;
    const bites = takeBites(Math.min(suctionStockCapacity(s.tool) - s[stock], getTool(s.tool, true).scoop));
    if (!bites) return false;
    lastPick = clock;
    s[fuel] = Math.max(0, s[fuel] - 1);
    s[stock] += bites;
    return true;
  }

  function serveSuctionMeal() {
    if (!isSuctionTool() || !canEat() || compressorFeeding()) return;
    const {pending, stock} = suctionTools[s.tool];
    if (!s[pending]) return;
    s[pending] = false;
    const bites = Math.min(s[stock], size() - s.stomach);
    s[stock] -= bites;
    putInMouth(bites);
  }

  function releaseSuctionStock() {
    if (!isSuctionTool() || !suctionStock()) return false;
    s[suctionTools[s.tool].pending] = true;
    serveSuctionMeal();
    return true;
  }

  function tickMouth(dt) {
    if (s.mouth) {
      s.chewing += dt;
      const threshold = owns("autoSwallow") ? swallowStart() / 100 : 1;
      if (s.chewing >= balance.chew * threshold) finishChewing();
    }
    if (s.stomach && s.gut < gutSize()) {
      digestCarry += dt * digestion();
      const moved = Math.min(Math.floor(digestCarry + 0.000001), s.stomach, gutSize() - s.gut);
      digestCarry -= moved;
      s.stomach -= moved;
      s.gut += moved;
    } else digestCarry = 0;
  }

  function atStation(dt) {
    drainCarry += dt * (balance.drain + (m.drain || 0) + (owns("pressure") ? balance.pressureDrain + (m.pressure || 0) : 0));
    const gut = Math.min(s.gut, Math.floor(drainCarry));
    s.gut -= gut;
    drainCarry -= gut;
    const stomach = owns("pressureStomach") ? Math.min(s.stomach, Math.floor(drainCarry)) : 0;
    s.stomach -= stomach;
    drainCarry -= stomach;
    const cleared = gut + stomach;
    s.disposed += cleared;
    if (owns("gas")) s.gas += cleared * balance.gasPerBite;

    if (chargeNeed()) {
      const id = chargeTool();
      const charge = Math.min(dt * suctionChargeRate(id), maxSuctionFuel(id) - suctionFuel(id), s.gas);
      s[suctionTools[id].fuel] += charge;
      s.gas -= charge;
    }
    if (s.gut === 0 && (!owns("pressureStomach") || s.stomach === 0) && !chargeNeed()) {
      trip.phase = "back";
      trip.left = balance.trip;
    }
  }

  function tickTrip(dt) {
    if (!trip) return;
    if (trip.phase === "station") {
      atStation(dt);
      return;
    }
    trip.left -= dt;
    if (trip.left <= 0 && trip.phase === "out") {
      drainCarry = 0;
      trip.phase = "station";
      trip.left = 0;
    } else if (trip.left <= 0) {
      trip = null;
      emit("排空完成，可以继续吃。");
    }
  }

  function serveCompressed() {
    if (!canServeCompressed()) return false;
    if (s.serving) s.serving.paused = false;
    else s.serving = { bites: s.compressed, total: s.compressed, paused: false };
    return true;
  }

  function flushFeedFeedback() {
    const feedback = feedFeedback;
    feedFeedback = null;
    feedFeedbackTime = 0;
    if (feedback) emit(feedback);
  }

  function pauseCompressor() {
    if (s.serving) s.serving.paused = true;
    feedCarry = 0;
    flushFeedFeedback();
  }

  function tickCompressor(dt) {
    if (!owns("compressor")) return;
    const capacity = compressorCapacity();
    compressCarry += dt * compressorCollectionRate();
    const collected = Math.floor(compressCarry + 0.000001);
    s.compressed += Math.min(Math.max(0, capacity - s.compressed), collected);
    compressCarry = s.compressed >= capacity ? 0 : Math.max(0, compressCarry - collected);

    if (!compressorFeeding()) return;
    const room = compressorRoom();
    if (room <= 0) { pauseCompressor(); return; }
    feedCarry += dt * compressorFeedRate();
    feedFeedbackTime += dt;
    const portion = Math.min(s.serving.bites, room, Math.floor(feedCarry + 0.000001));
    if (!portion) return;
    feedCarry = Math.max(0, feedCarry - portion);
    s.serving.bites -= portion;
    s.compressed -= portion;
    s.stomach += portion;
    const payout = rewardBites(portion);
    if (!feedFeedback) feedFeedback = payout;
    else {
      for (const key of Object.keys(payout)) feedFeedback[key] += payout[key];
    }
    if (!s.serving.bites) {
      s.serving = null;
      feedCarry = 0;
      flushFeedFeedback();
    } else if (portion === room) {
      pauseCompressor();
    } else if (feedFeedbackTime >= 0.35) {
      flushFeedFeedback();
    }
  }

  function tickWorkers(dt) {
    truckWait = Math.max(0, truckWait - dt);
    if (!autoOn()) return;
    const shipment = activeTruck();
    if (shipment && truckWait === 0 && s.delivery === 0) {
      s.delivery = shipment.load;
      truckWait = shipment.interval;
    }
    const tool = activeMaidTool();
    if (tool) {
      s.toolMaidWait -= dt;
      if (s.toolMaidWait <= 0.000001) {
        const trips = 1 + Math.floor((0.000001 - s.toolMaidWait) / balance.toolMaidInterval);
        s.toolMaidWait = Math.min(balance.toolMaidInterval, s.toolMaidWait + trips * balance.toolMaidInterval);
        s.toolStock += trips * getTool(tool).scoop;
      }
    }
    if (owns("tonicMaid") && s.stomach > 0) inject();
    if (shipment && s.delivery && !compressorFeeding() && canEat()) {
      const bites = Math.min(s.delivery, size() - s.stomach);
      s.delivery -= bites;
      putInMouth(bites);
    }
  }

  function tick(dt) {
    clock += dt;
    s.tonicLeft = Math.max(0, s.tonicLeft - dt);
    s.tonicWait = Math.max(0, s.tonicWait - dt);
    s.digestBoost = Math.max(0, s.digestBoost - dt);
    tickMouth(dt);
    tickTrip(dt);
    tickCompressor(dt);
    serveSuctionMeal();
    tickWorkers(dt);
  }

  function equip(id) {
    if (!Object.hasOwn(tools, id) || !owns(id)) return;
    s.tool = id;
    lastPick = -100;
  }

  function buy(id) {
    const entry = byId[id];
    if (!entry || !entry.cost || locked(entry).length || level(id) >= entry.max || s.coins < price(id)) return false;
    s.coins -= price(id);
    s.levels[id] = level(id) + 1;
    modifiers();
    if (entry.equipment) equip(entry.equipment);
    if (id === "rocker") s.rock = true;
    emit("已升级 " + entry.name + "。");
    return true;
  }

  function downgrade(id) {
    const rank = level(id);
    if (!byId[id]?.cost || !rank) return false;
    const learned = catalog.filter(entry => entry.cost && owns(entry.id) && !locked(entry).length);
    s.levels[id] = rank - 1;
    if (learned.some(entry => locked(entry).length)) {
      s.levels[id] = rank;
      return false;
    }
    if (rank === 1) delete s.levels[id];
    modifiers();
    if (!owns(s.tool)) equip("hand");
    if (!owns("rocker")) s.rock = false;
    for (const [id, {fuel, stock, pending}] of Object.entries(suctionTools)) {
      if (owns(id)) s[fuel] = Math.min(s[fuel], maxSuctionFuel(id));
      else {
        s[fuel] = s[stock] = 0;
        s[pending] = false;
      }
    }
    s.jetFuel = Math.min(s.jetFuel, maxJetFuel());
    if (!owns("tonic")) s.tonicLeft = s.tonicWait = 0;
    if (!owns("digestCake")) s.digestBoost = 0;
    if (!owns("driver")) s.delivery = 0;
    if (!owns("compressor")) {
      s.compressed = compressCarry = feedCarry = feedFeedbackTime = 0;
      feedFeedback = null;
      s.serving = null;
    }
    return true;
  }

  function reset() {
    restore();
    trip = null;
    clock = digestCarry = drainCarry = truckWait = compressCarry = feedCarry = feedFeedbackTime = 0;
    feedFeedback = null;
    lastPick = -100;
  }

  restore(saved);
  return {
    get state() { return s; },
    get trip() { return trip; },
    get cakeBonuses() { return cakeBonuses; },
    save: () => ({ ...s, version: saveVersion }),
    pick, buy, downgrade, tick, reset, canEat, canSwallow, startTrip, canToilet, inject, canInject,
    level, owns, price, locked, size, gutSize, biteSize, manualBiteSize, getTool, digestion,
    moveSpeed, stepMovement, maxJetFuel,
    isSuctionTool, suctionFuel, maxSuctionFuel, suctionChargeRate, suctionStock, suctionHasEnergy,
    canSuck, beginSuction, suck, releaseSuctionStock, chargeTool, chargeNeed, swallowStart, autoOn, hasWorkers,
    maxVac: () => maxSuctionFuel("vacuum"), vacChargeRate: () => suctionChargeRate("vacuum"), vacuumStockCapacity: size,
    suckVacuum: takeBites => s.tool === "vacuum" && suck(takeBites),
    releaseVacuumStock: () => s.tool === "vacuum" && releaseSuctionStock(),
    serveCompressed, canServeCompressed, compressorFeeding, pauseCompressor, compressorCapacity, compressorCollectionRate, compressorFeedRate,
    tonicCooldown, tonicDuration, activeMaidTool, eatToolStock,
    swallow() {
      if (!canSwallow()) return false;
      finishChewing();
      return true;
    },
    equip,
    grantTestCoins(amount = balance.testCoins) { grantCoins(amount); },
    toggleWorkers() { if (hasWorkers()) s.auto = !s.auto; },
    toggleRock() { if (owns("rocker")) s.rock = !s.rock; },
  };
}

globalThis.createCakeGame = createCakeGame;

