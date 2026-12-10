"use strict";

function createCakeGame(saved, emit = () => {}, random = Math.random) {
  const { saveVersion, balance, tools, catalog, bucketTiers, toolMaidTiers, vehicles, intakeSizes, pickupTime, swallowStarts, swallowWidth, rankBonus, latePriceFloor, rockerTiers } = CAKE_DATA;
  const byId = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
  const suctionTools = {
    vacuum: {fuel: "vac", stock: "vacuumStock", pending: "vacuumMealPending", energy: "vacEnergy", charge: "vacCharge",
      baseEnergy: balance.vacuumEnergy, baseCharge: balance.vacuumCharge},
    blackHole: {fuel: "blackHoleFuel", stock: "blackHoleStock", pending: "blackHoleMealPending", energy: "blackHoleEnergy",
      charge: "blackHoleCharge", baseEnergy: balance.blackHoleEnergy, baseCharge: balance.blackHoleCharge},
  };
  const gasTanks = {...suctionTools, jet: {fuel: "jetFuel", energy: "jetEnergy", charge: "jetCharge",
    baseEnergy: balance.jetEnergy, baseCharge: balance.jetCharge}};
  let s;
  let m;
  let baseStomachCapacity;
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
    if (entry?.autoUnlock) return locked(entry).length ? 0 : 1;
    return s.levels[id] || 0;
  }
  function price(id) {
    const entry = byId[id];
    const rank = level(id);
    const basePrice = entry.rankCosts?.[rank] ?? Math.round(entry.cost * Math.pow(1.7, rank));
    const previousPrice = entry.section === "body" || id === "shovel" ? basePrice : basePrice * balance.upgradePriceMultiplier;
    const price = Math.max(previousPrice, latePriceFloor(id, rank));
    return entry.equipment ? price * balance.toolPurchaseMultiplier : price;
  }
  const owns = (id) => level(id) > 0;
  const locked = (entry) => entry.retainPurchasedLevel && s.levels[entry.id] ? []
    : entry.requires.filter(([id, required]) => level(id) < required);
  const rockerTier = () => rockerTiers.find(({id}) => owns(id));
  const hasRocker = () => Boolean(rockerTier());
  const usingToiletRocker = () => s.rock && owns("cart");
  const {stomach, stomachMinimum} = byId.stomachUpgrade.effect;
  const size = (rank = level("stomachUpgrade")) =>
    Math.max(baseStomachCapacity + rankBonus(stomach, rank), rankBonus(stomachMinimum, rank));
  const gutSize = (rank = level("gutUpgrade")) => balance.gut + rankBonus(byId.gutUpgrade.effect.gut, rank);
  const biteSize = () => intakeSizes[level("intake")];
  const manualBiteSize = () => s.tool === "hand" ? biteSize() : getTool(s.tool).scoop;
  const isSuctionTool = (id = s.tool) => Object.hasOwn(suctionTools, id);
  const tankFuel = (id = s.tool) => s[gasTanks[id].fuel];
  const maxTankFuel = (id = s.tool) => gasTanks[id].baseEnergy + (m[gasTanks[id].energy] || 0);
  const tankChargeRate = id => gasTanks[id].baseCharge + (m[gasTanks[id].charge] || 0);
  const suctionStock = (id = s.tool) => s[suctionTools[id].stock];
  const suctionStockCapacity = id => id === "blackHole" ? Infinity : size();
  const suctionHasEnergy = () => isSuctionTool() && tankFuel() >= 1 - 0.000001;
  const canSuck = () => !trip && !compressorFeeding() && suctionHasEnergy() && suctionStock() < suctionStockCapacity(s.tool);
  const vacuumLuck = () => (m.vacDoubleChance || 0) / 100;
  const swallowStart = () => swallowStarts[level("earlySwallow")];
  const canSwallow = () => {
    const progress = 100 * s.chewing / balance.chew;
    return s.mouth > 0 && owns("swallow") && progress >= swallowStart() - 0.000001
      && progress <= swallowStart() + swallowWidth + 0.000001;
  };
  const canEat = () => !trip && !s.pickup && !s.mouth && s.stomach < size();
  const activeMaidTier = () => toolMaidTiers.findLast(tier => !tier.unavailable && owns(tier.id));
  const autoOn = () => owns("tonicMaid") || Boolean(activeTruck() || activeMaidTier());
  const compressorCapacity = () => balance.compressorCapacity + (m.compressCapacity || 0);
  const compressorCollectionRate = () => balance.compressorSpeed + (m.compressSpeed || 0);
  const compressorFeedRate = () => balance.compressorFeed + (m.compressFeed || 0);
  const compressorFeeding = () => Boolean(s.serving && !s.serving.paused);
  const compressorRoom = () => size() - s.stomach - s.mouth;
  const canServeCompressed = () => owns("compressor") && !trip && !s.pickup && compressorRoom() > 0
    && (s.serving ? Boolean(s.serving.paused) : s.compressed > 0);
  const tonicCooldown = () => balance.tonicCooldown - (m.tonicCooldown || 0);
  const tonicDuration = () => balance.tonicDuration + (m.tonicDuration || 0);
  const nurseMoveMultiplier = () => 1 + (m.nurseMove || 0);
  const nurseInjectionTime = () => m.nurseInjectionTime || balance.nurseInjectionTime;
  const maxJetFuel = () => owns("jet") ? maxTankFuel("jet") : 0;
  const activeTruck = () => vehicles.findLast(vehicle => !vehicle.unavailable && owns(vehicle.id));

  function fresh() {
    return {
      coins: 0, coinsEarned: 0, eaten: 0, disposed: 0, mouth: 0, chewing: 0, stomach: 0, gut: 0,
      pickup: null,
      vac: 0, jetFuel: 0, vacuumStock: 0, vacuumMealPending: false, toolStock: 0, compressed: 0, serving: null, delivery: 0,
      blackHoleFuel: 0, blackHoleStock: 0, blackHoleMealPending: false,
      tonicLeft: 0, tonicWait: 0, digestBoost: 0,
      rock: false, tool: "hand",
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
      digestCakeChance: balance.digestCakeChance,
      digestCakeMultiplier: balance.digestCakeMultiplier + (m.digestCakeMultiplier || 0),
      digestCakeDuration: balance.digestCakeDuration + (m.digestCakeDuration || 0),
    };
    // Let each unlocked tool fit its full batch into an empty stomach, even after switching tools.
    const toolCapacity = Object.keys(tools).filter((id) => id !== "hand" && owns(id)).map((id) => {
      const multiplier = id === "vacuum" && owns("vacLucky") ? 2 : 1;
      return getTool(id).scoop * multiplier;
    });
    baseStomachCapacity = Math.max(balance.stomach, biteSize(), ...toolCapacity);
  }

  function restore(current) {
    s = fresh();
    if (current?.version === saveVersion) {
      for (const key of ["coins", "coinsEarned", "eaten", "disposed", "mouth", "stomach", "gut", "vacuumStock", "blackHoleStock", "toolStock", "compressed", "delivery"]) {
        s[key] = count(current[key]);
      }
      for (const key of ["vac", "jetFuel", "blackHoleFuel"]) {
        s[key] = duration(current[key], Number.MAX_SAFE_INTEGER);
      }
      for (const key of ["chewing", "tonicLeft", "tonicWait", "digestBoost"]) s[key] = duration(current[key]);
      for (const entry of catalog) {
        const amount = Math.min(count(current.levels?.[entry.id]), entry.max);
        if (amount) s.levels[entry.id] = amount;
      }
      s.tool = typeof current.tool === "string" && Object.hasOwn(tools, current.tool) && owns(current.tool) ? current.tool : "hand";
      for (const [id, {stock, pending}] of Object.entries(suctionTools)) {
        if (!owns(id)) s[stock] = 0;
        s[pending] = s[stock] > 0 && current[pending] === true;
      }
    }
    modifiers();
    s.digestBoost = Math.min(s.digestBoost, cakeBonuses.digestCakeDuration);
    s.jetFuel = Math.min(s.jetFuel, maxJetFuel());
    s.blackHoleFuel = owns("blackHole") ? Math.min(s.blackHoleFuel, maxTankFuel("blackHole")) : 0;
    if (!owns("compressor")) s.compressed = 0;
    const serving = current?.version === saveVersion ? current.serving : null;
    const bites = count(serving?.bites);
    if (bites > 0 && bites <= s.compressed) {
      // Older versions could collect extra cake while a batch was still open.
      const extra = s.compressed - bites;
      s.serving = { bites: s.compressed, total: Math.max(bites, count(serving.total)) + extra,
        paused: serving.paused === true };
    }
    if (current?.version === saveVersion && !s.mouth && !compressorFeeding()) {
      const pickup = current.pickup;
      const total = duration(pickup?.total);
      const remaining = duration(pickup?.remaining, total);
      const amount = count(pickup?.bites);
      if (remaining > 0 && amount > 0) s.pickup = {bites: amount, total, remaining};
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
    if (!isSuctionTool(id)) delay = pickupTime(delay, level("pickSpeed"));
    return { ...tool, scoop: Math.ceil(scoop), delay, reach };
  }

  function moveSpeed(boosting = false) {
    const speed = balance.walkSpeed + (m.walkSpeed || 0) + (m.skateSpeed || 0) + (m.jetLow || 0);
    const boost = boosting && owns("jet") ? balance.jetBoost + (m.jetHigh || 0) : 0;
    const tonic = s.tonicLeft > 0 ? 1 + (balance.tonicMove + (m.tonicMove || 0)) / 100 : 1;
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
    return {distance: speed * dt, boosting: false};
  }

  function rockerMultiplier() {
    const activeRocker = s.rock && rockerTier();
    return activeRocker ? activeRocker.multiplier + (m.rockerSpeed || 0) : 1;
  }

  function digestion() {
    const tonic = s.tonicLeft > 0 ? balance.tonicDigestion + (m.tonicDigest || 0) : 1;
    const food = s.digestBoost > 0 ? cakeBonuses.digestCakeMultiplier : 1;
    const cartDigest = usingToiletRocker() ? 1 + (m.cartDigest || 0) : 1;
    return (balance.digestion + (m.digestion || 0)) * rockerMultiplier() * cartDigest * tonic * food;
  }

  function chargeTargets() {
    if (!owns("gas")) return [];
    return Object.keys(gasTanks).filter(id => owns(id) && tankFuel(id) < maxTankFuel(id));
  }

  function chargeNeed() {
    return chargeTargets().length > 0;
  }

  function canToilet() {
    return !trip && !owns("cart") && !compressorFeeding() && (s.gut > 0 || (owns("pressureStomach") && s.stomach > 0));
  }

  function startTrip() {
    if (!canToilet()) return false;
    trip = { phase: "out", left: balance.trip };
    return true;
  }

  function interruptTrip() {
    if (!trip) return;
    trip = null;
    drainCarry = 0;
    emit("已中断马桶互动。");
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

  function receiveNurseTonic() {
    if (!owns("tonicMaid")) return false;
    s.tonicLeft = Math.max(s.tonicLeft, tonicDuration());
    return true;
  }

  function grantCoins(amount) {
    s.coins = Math.min(Number.MAX_SAFE_INTEGER, s.coins + amount);
    s.coinsEarned = Math.min(Number.MAX_SAFE_INTEGER, s.coinsEarned + amount);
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

  function collectMaidStock(takeBites) {
    const tool = activeMaidTier()?.tool;
    if (!tool) return 0;
    const {scoop, reach} = getTool(tool);
    if (s.toolStock >= scoop) return 0;
    const collected = takeBites(scoop - s.toolStock, reach);
    s.toolStock += collected;
    return collected;
  }

  function eatMaidStock() {
    if (!activeMaidTier() || !s.toolStock || !canEat() || compressorFeeding()) return false;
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
    if (!canEat() || compressorFeeding()) return false;
    const tool = getTool(s.tool);
    const portion = s.tool === "hand" ? biteSize() : tool.scoop;
    const bites = takeBites(Math.min(portion, size() - s.stomach));
    if (!bites) return false;
    s.pickup = {bites, total: tool.delay, remaining: tool.delay};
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

  function drainContents(dt, emptyStomach, speedMultiplier = 1) {
    const speed = balance.drain + (m.drain || 0) + (owns("pressure") ? balance.pressureDrain + (m.pressure || 0) : 0);
    drainCarry += dt * speed * speedMultiplier;
    const gut = Math.min(s.gut, Math.floor(drainCarry));
    s.gut -= gut;
    drainCarry -= gut;
    const stomach = emptyStomach ? Math.min(s.stomach, Math.floor(drainCarry)) : 0;
    s.stomach -= stomach;
    drainCarry -= stomach;
    s.disposed += gut + stomach;
  }

  function atStation(dt) {
    const emptyStomach = owns("pressureStomach");
    drainContents(dt, emptyStomach);
    if (s.gut === 0 && (!emptyStomach || s.stomach === 0)) {
      trip.phase = "back";
      trip.left = balance.trip;
    }
  }

  function refillGasTanks(dt) {
    for (const id of chargeTargets()) {
      const charge = Math.min(dt * tankChargeRate(id), maxTankFuel(id) - tankFuel(id));
      s[gasTanks[id].fuel] += charge;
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
    else {
      s.serving = { bites: s.compressed, total: s.compressed, paused: false };
      compressCarry = 0;
    }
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
    if (compressorFeeding() && compressorRoom() <= 0) pauseCompressor();
    if (!compressorFeeding()) {
      const capacity = compressorCapacity();
      compressCarry += dt * compressorCollectionRate();
      const collected = Math.floor(compressCarry + 0.000001);
      const stored = Math.min(Math.max(0, capacity - s.compressed), collected);
      s.compressed += stored;
      if (s.serving) {
        s.serving.bites += stored;
        s.serving.total += stored;
      }
      compressCarry = s.compressed >= capacity ? 0 : Math.max(0, compressCarry - collected);
      return;
    }

    const room = compressorRoom();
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
    const shipment = activeTruck();
    if (!shipment) return;
    if (truckWait === 0 && s.delivery === 0) {
      s.delivery = shipment.load;
      truckWait = shipment.interval;
    }
    if (s.delivery && !compressorFeeding() && canEat()) {
      const bites = Math.min(s.delivery, size() - s.stomach);
      s.delivery -= bites;
      putInMouth(bites);
    }
  }

  function tick(dt, insideGasRange = false) {
    clock += dt;
    s.tonicLeft = Math.max(0, s.tonicLeft - dt);
    s.tonicWait = Math.max(0, s.tonicWait - dt);
    s.digestBoost = Math.max(0, s.digestBoost - dt);
    const onToiletRocker = usingToiletRocker();
    if (onToiletRocker) drainContents(dt, false, rockerMultiplier() * (1 + (m.cartDrain || 0)));
    const pickup = s.pickup;
    if (pickup) {
      const wait = Math.min(dt, pickup.remaining);
      tickMouth(wait);
      pickup.remaining -= wait;
      if (pickup.remaining <= 0.000001) {
        s.pickup = null;
        putInMouth(pickup.bites);
        tickMouth(dt - wait);
      }
    } else tickMouth(dt);
    if (onToiletRocker) {
      // Digest first, then use any remaining drain capacity or unlocked stomach suction.
      const emptyStomach = owns("pressureStomach");
      drainContents(0, emptyStomach);
      if (!s.gut && (!emptyStomach || !s.stomach)) drainCarry = 0;
    }
    tickTrip(dt);
    if (insideGasRange) refillGasTanks(dt);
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
    if (!hasRocker()) s.rock = false;
    for (const [id, {fuel, stock, pending}] of Object.entries(suctionTools)) {
      if (owns(id)) s[fuel] = Math.min(s[fuel], maxTankFuel(id));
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
    save: () => ({ ...s, rock: false, version: saveVersion }),
    pick, buy, downgrade, tick, reset, canEat, canSwallow, startTrip, interruptTrip, canToilet, inject, canInject, receiveNurseTonic,
    level, owns, price, locked, size, gutSize, biteSize, manualBiteSize, getTool, digestion,
    moveSpeed, stepMovement, maxJetFuel,
    isSuctionTool, suctionFuel: tankFuel, maxSuctionFuel: maxTankFuel, suctionChargeRate: tankChargeRate, suctionStock, suctionHasEnergy,
    canSuck, beginSuction, suck, releaseSuctionStock, chargeNeed, tankChargeRate, swallowStart, autoOn,
    maxVac: () => maxTankFuel("vacuum"), vacChargeRate: () => tankChargeRate("vacuum"), vacuumStockCapacity: size,
    suckVacuum: takeBites => s.tool === "vacuum" && suck(takeBites),
    releaseVacuumStock: () => s.tool === "vacuum" && releaseSuctionStock(),
    serveCompressed, canServeCompressed, compressorFeeding, pauseCompressor, compressorCapacity, compressorCollectionRate, compressorFeedRate,
    tonicCooldown, tonicDuration, nurseMoveMultiplier, nurseInjectionTime, activeMaidTier, activeTruck, collectMaidStock, eatMaidStock,
    swallow() {
      if (!canSwallow()) return false;
      finishChewing();
      return true;
    },
    equip,
    grantTestCoins(amount = balance.testCoins) { grantCoins(amount); },
    hasRocker, rockerTier, usingToiletRocker,
    toggleRock() {
      if (!hasRocker()) return false;
      s.rock = !s.rock;
      if (owns("cart")) drainCarry = 0;
      return true;
    },
  };
}

globalThis.createCakeGame = createCakeGame;

