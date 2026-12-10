"use strict";

globalThis.CAKE_DATA = (() => {
  // 发版时递增，读取旧存档时会转换为当前版本。
  const saveVersion = 104;
  const compressorCapacity = 500;
  const compressorFillSeconds = 180;
  // 速度以口/秒计，时长以秒计，升级花费以糖币计。
  const balance = {
    coins: 3, upgradePriceMultiplier: 10, testCoins: 1_000_000, stomach: 8, gut: 12, digestion: 0.5, drain: 14,
    toolPurchaseMultiplier: 2,
    bite: 1, chew: 1.56, trip: 0.42,
    vacuumEnergy: 6, vacuumCharge: 2, blackHoleEnergy: 8, blackHoleCharge: 3,
    walkSpeed: 235, skateSpeed: 55, jetBoost: 160, jetEnergy: 4, jetCharge: 1.25, jetDrain: 1,
    tonicDuration: 5, tonicCooldown: 50,
    nurseInjectionTime: 5,
    tonicDigestion: 1.6, tonicMove: 20, richChance: 12, richMultiplier: 3,
    digestCakeChance: 1, digestCakeDuration: 2, digestCakeMultiplier: 1.25, pressureDrain: 90,
    compressorCapacity, compressorSpeed: compressorCapacity / compressorFillSeconds, compressorFeed: 65,
  };
  const bucketTiers = [
    { name: "大木桶", scoop: 64, delay: 0.48, reach: 57 },
    { name: "金属桶", scoop: 80, delay: 0.4, reach: 57 },
  ];
  const tools = {
    hand: { name: "徒手", scoop: 1, delay: 0.30, reach: 46 },
    shovel: { name: "蛋糕铲", scoop: 24, delay: 0.29, reach: 50 },
    dualShovel: { name: "双铲", scoop: 48, delay: 0.29, reach: 53 },
    bucket: bucketTiers[0],
    net: { name: "渔网", scoop: 96, delay: 0.57, reach: 65 },
    vacuum: { name: "沼气吸尘器", scoop: 768, delay: 1.4, reach: 245 },
    blackHole: { name: "劣质的沼气黑洞发生器", scoop: 2560, delay: 0.7, reach: 475 },
  };
  const intakeSizes = [balance.bite, 4, 8, 12, 16];
  const pickupTimes = [1.1, 0.77, 0.45];
  const pickupTime = (toolDelay, rank) => pickupTimes[rank] ?? toolDelay * 0.4;
  const swallowStarts = [65, 45, 22.5, 2.5];
  const swallowWidth = 17.5;
  const drainRanks = 6;
  const acidRanks = 8;
  const moveRanks = 5;
  const tonicRanks = 3;
  const tonicCooldownReduction = [7, 13, 20];
  const lateStagePrices = (firstPrice) => [firstPrice, ...Array.from({length: 4}, (_, index) =>
    Math.round(firstPrice * 2.4 ** (index + 1) / 10_000) * 10_000)];
  // Retain the former progression ratios with the new empty-to-full time and capacity.
  const compressSpeedBonuses = [40, 100, 180, 290, 440].map(bonus => bonus * balance.compressorSpeed / 60);
  const compressCapacityBonuses = [500, 1200, 2100, 3200, 4500].map(bonus => bonus * balance.compressorCapacity / 1000);
  const vehicles = [
    { id: "driver", name: "送货车女仆", cost: 0, unavailable: true },
    { id: "excavator", name: "挖掘机", cost: 3100, load: 24, interval: 3.3 },
    { id: "pickup", name: "皮卡车", cost: 6500, load: 48, interval: 3.3 },
    { id: "truck", name: "美式卡车", cost: 14000, load: 96, interval: 3.3 },
    { id: "fleet", name: "车队", cost: 32000, load: 192, interval: 3 },
  ];
  const toolMaidTiers = [
    { id: "takeoverDualShovel", tool: "dualShovel", name: "双铲", cost: 0 },
    { id: "takeoverBucket", tool: "bucket", name: "桶", cost: 0, unavailable: true },
    { id: "takeoverNet", tool: "net", name: "渔网", cost: 6000 },
    { id: "takeoverVacuum", tool: "vacuum", name: "吸尘器", cost: 12000 },
    { id: "takeoverBlackHole", tool: "blackHole", name: "黑洞", cost: 28000 },
  ];
  // 用当期参考工具的基础一口收入定起价。这里每级对应四步 15% 的增长，
  // 适合只有少数等级的分支。连续解锁的设备也沿同一条曲线向上走。
  const latePriceGrowth = 1.15 ** 4;
  const vacuumUnlockPrice = 1_000_000;
  const blackHoleUnlockPrice = 3_150_000;
  const latePriceBudgets = new Map();
  const rockerTiers = [
    {id: "cart", multiplier: 6.24, tier: 3},
    {id: "rocker", multiplier: 3, tier: 0},
  ];
  for (const [tool, portions, ids] of [
    ["net", 40, ["gas", "tonicCooldown", "tonicMove", "compressSpeed"]],
    ["net", 60, ["compressor", "tonicDuration", "tonicDigest",
      "jet", "jetLow", "jetEnergy", "jetCharge"]],
    ["net", 80, ["jetHigh"]],
    ["net", 90, ["pressure"]],
  ]) {
    const base = tools[tool].scoop * balance.coins * portions;
    ids.forEach(id => latePriceBudgets.set(id, {base, tier: 0}));
  }
  for (const {id, tier} of rockerTiers) {
    latePriceBudgets.set(id, {base: tools.net.scoop * balance.coins * 60, tier});
  }

  function latePriceFloor(id, rank) {
    const budget = latePriceBudgets.get(id);
    if (!budget) return 0;
    return Math.ceil(budget.base * latePriceGrowth ** (rank + budget.tier) / 1000) * 1000;
  }

  const cakeResearchScoops = [bucketTiers.at(-1).scoop, tools.net.scoop, tools.vacuum.scoop];
  // Rows use shop base prices. Round after estimating income in the displayed currency.
  function cakeResearchPrice(scoop, portions, roundTo) {
    return Math.ceil(scoop * balance.coins * portions / roundTo) * roundTo / balance.upgradePriceMultiplier;
  }
  const cakeResearchCosts = (first, second = first * 2, third = first * 3) =>
    [first, second, third].map((portions, index) => cakeResearchPrice(cakeResearchScoops[index], portions, 100));
  const cakeResearchDetail = (stat, unit, note = "") => (current, effect, level) => {
    const show = value => value.toLocaleString("zh-CN", {maximumFractionDigits: 2}) + unit;
    const next = effect[stat][level];
    return "当前 " + show(current[stat]) + "。" + (next === undefined ? "" :
      "下一级 " + show(current[stat] + next - rankBonus(effect[stat], level)) + "。") + note;
  };

  const placeholderNote = "（仅占位。未实装）";
  const vacuumUpgrades = [
    ["vacSpeed", "吸取速度", [36_000, 62_000, 104_000], "每级缩短 15% 基础吸取间隔。", ["vacuum"], {vacSpeed: 0.15}, 3],
    ["vacCapacity", "单次吸取量", [15_000, 26_000, 43_000, 70_000, 110_000],
      "每级单次多吸 48 口。储罐上限等于胃容量。", ["vacuum"], {vac: 48}, 5],
    ["vacCharge", "吸尘器充能速度", [14_000, 22_000, 34_000, 52_000], "每级提高 1 单位 / 秒充能速度。", ["vacuum"], {vacCharge: 1}, 4],
    ["vacEnergy", "吸尘器最大能量", [18_000, 31_000, 53_000, 88_000], "每级提高 3 单位最大能量。", ["vacuum"], {vacEnergy: 3}, 4],
    ["vacLucky", "双倍吸取概率", [6000, 45_000, 80_000],
      statDetail("vacDoubleChance", 0, "%", "每次吸取独立判定，命中时本次吸取量翻倍。"),
      ["vacuum"], {vacDoubleChance: [10, 25, 50]}, 3],
    ["vacRange", "吸取范围", [23_000, 39_000, 64_000, 95_000],
      statDetail("vacReach", tools.vacuum.reach, " 单位", "吸取距离。每级也多吸 24 口。"),
      ["vacuum"], {vacRange: 24, vacReach: [45, 95, 155, 220]}, 4],
  ];
  // 数组记录各级的累计加成，也用于生成升级台上的下一级预览。
  function rankBonus(effect, rank) {
    return Array.isArray(effect) ? (effect[rank - 1] ?? 0) : effect * rank;
  }
  const bodyDetail = (stat, label, unit) => (_, effect, level) => {
    const total = rankBonus(effect[stat], level);
    const next = effect[stat][level];
    return label + "已加成 " + total.toLocaleString("zh-CN") + unit + "。"
      + (next === undefined ? "" : "下一级再加 " + (next - total).toLocaleString("zh-CN") + unit + "。");
  };
  function statDetail(stat, base, unit, note = "") {
    return (_, effect, level) => {
      const value = bonus => (base + bonus).toLocaleString("zh-CN") + unit;
      const current = value(rankBonus(effect[stat], level));
      const next = effect[stat][level];
      return "当前 " + current + "。" + (next === undefined ? "" : "下一级 " + value(next) + "。") + note;
    };
  }
  const rockerDetail = id => "坐上后，消化速度变为 " + rockerTiers.find(tier => tier.id === id).multiplier + " 倍。";
  function cartUpgrade(id, name, firstPrice, growth, stat) {
    const prices = lateStagePrices(firstPrice).map(price => price / balance.upgradePriceMultiplier);
    const bonuses = prices.map((_, index) => growth ** (index + 1) - 1);
    return [id, name, prices, statDetail(id, 1, " 倍" + stat, "乘坐马桶摇摇车时生效。"),
      ["cart"], {[id]: bonuses}, bonuses.length];
  }
  const sections = [
    ["body", "玩家改造", [
      ["咀嚼与吞咽", [
        ["intake", "单次进食量", [12, 54, 132, 255], "", [], {}, 4, undefined, { alwaysVisible: true }],
        ["swallow", "解锁吞咽", 60, "咀嚼进度进入圆环绿区时，点击鼠标左键提前吞咽。", [["intake", 2]]],
        ["earlySwallow", "吞咽绿区提前", [110, 260, 600], "", ["swallow"], {}, 3],
        ["autoSwallow", "绿区自动吞咽", 5000, "咀嚼进度到达绿区起点时自动吞咽。", [["earlySwallow", 3]]],
      ]],
      ["储存与消化", [
        ["stomachUpgrade", "胃容量", [30, 75, 170, 400, 900, 1900, 3800, 7200, 19000, 50000, ...lateStagePrices(100_000)], "", [],
          {stomach: [8, 20, 44, 84, 156, 276, 476, ...Array(8).fill(796)],
            stomachMinimum: [0, 0, 0, 0, 0, 0, 0, 0, 1800, 3800, 7000, 12500, 22500, 40000, 72000]}, 15],
        ["gutUpgrade", "大肠容量", [24, 66, 150, 360, 800, 1650, 3200, 6200, 16000, 42000, ...lateStagePrices(85_000)], "", [],
          {gut: [30, 60, 108, 180, 300, 480, 750, 1200, 2000, 3300, 6000, 11000, 20000, 36000, 65000].map(capacity => capacity - balance.gut)}, 15],
        ["acid", "胃酸消化", [24, 66, 155, 340, 760, 1550, 3100, 6000], bodyDetail("digestion", "基础消化速度", " 口/秒"), [],
          {digestion: [1, 2.5, 5, 9, 15, 24, 38, 58]}, acidRanks],
        ["drain", "排泄速度", [40, 100, 255, 660, 1600, 3750], bodyDetail("drain", "排空速度", " 口/秒"), [], {drain: [8, 20, 38, 66, 106, 166]}, drainRanks],
      ], { alwaysVisible: true }],
      ["移动", [
        ["move", "移动速度", [45, 135, 405, 1215, 3645], statDetail("walkSpeed", balance.walkSpeed, " 单位/秒", "基础移速。"),
          [], {walkSpeed: [16, 34, 56, 82, 112]}, moveRanks],
        ["turn", "转身速度惩罚降低", [50_000, 500_000, 5_000_000],
          "转身速度惩罚降低，当然你也可以省点钱去直接修改鼠标灵敏度，抠死你得了", ["move"], {}, 3, undefined, { placeholder: true, alwaysVisible: true }],
      ], { alwaysVisible: true }],
    ]],
    ["tool", "工具", [
      ["徒手取食", [
        ["hand", "徒手取食", 0, "开局工具，左键点击附近的小蛋糕。"],
      ]],
      ["拾取", [
        ["pickSpeed", "拾取速度", [12, 36, 95], (_, effect, level) => {
          const time = rank => pickupTime(tools.hand.delay, rank).toFixed(2) + " 秒";
          return "徒手当前 " + time(level) + "。" + (level < pickupTimes.length ? "下一级 " + time(level + 1) + "。" : "")
            + "对徒手、铲子、桶和渔网生效。";
        }, [["intake", 1]], {}, pickupTimes.length],
        ["handReach", "抓取距离", [8, 20, 45, 90], statDetail("handReach", 0, " 单位加成", "增加徒手、铲子和桶的近身取食距离。"),
          [["intake", 1]], {handReach: [5, 10, 16, 22]}, 4],
      ], { alwaysVisible: true }],
      ["取食工具", [
        ["shovel", "蛋糕铲", 2000, "", [["intake", 4]], {}, 1, "shovel"],
        ["dualShovel", "双铲", 360, "", ["shovel"], {}, 1, "dualShovel"],
        ["bucket", "取食桶", [600, 900], "挥舞速度更快。", ["dualShovel"], {}, bucketTiers.length, "bucket"],
        ["net", "渔网", 1400, "", [["bucket", 2]], {}, 1, "net"],
        ["netArea", "渔网面积", [4500, 10000, 22000], statDetail("net", tools.net.scoop, " 口/张"),
          ["net"], {net: [150, 210, 280].map(scoop => scoop - tools.net.scoop)}, 3],
        ["netSpread", "广撒网", [30_000, 30_000], "", ["netArea"], {}, 2],
        ["netRange", "渔网抛出距离", [2600, 6100, 14000], statDetail("netReach", tools.net.reach, " 单位"),
          ["net"], {netReach: [55, 125, 210]}, 3],
        ["vacuum", "沼气吸尘器", vacuumUnlockPrice / (balance.upgradePriceMultiplier * balance.toolPurchaseMultiplier),
          "站在马桶旁的蓝圈内自动补气。按住左键吸入储罐，每次吸取消耗 1 能量，松手进食。", ["net", "gas"], {}, 1, "vacuum"],
        ...vacuumUpgrades,
        ["blackHole", tools.blackHole.name, blackHoleUnlockPrice / (balance.upgradePriceMultiplier * balance.toolPurchaseMultiplier),
          "按住左键持续吸取，每次耗 1 能量。松开左键吃一口，胃装不下的留在黑洞里，储量无限。站在马桶旁的蓝圈内自动补气。",
          ["vacuum"], {}, 1, "blackHole"],
        ["blackHoleSpeed", "黑洞吸收速度", 145_000, "缩短吸收间隔 " + tools.blackHole.delay + " → 0.49 秒。", ["blackHole"], {blackHoleSpeed: 0.3}],
        ["blackHoleRange", "黑洞吸收距离", 95_000, statDetail("blackHoleReach", tools.blackHole.reach, " 单位"),
          ["blackHole"], {blackHoleReach: [145]}],
        ["blackHoleCharge", "黑洞充能速度", 20_000, statDetail("blackHoleCharge", balance.blackHoleCharge, " 单位/秒"),
          ["blackHole"], {blackHoleCharge: [2]}],
        ["blackHoleEnergy", "黑洞最大能量", 115_000, statDetail("blackHoleEnergy", balance.blackHoleEnergy, " 单位"),
          ["blackHole"], {blackHoleEnergy: [8]}],
      ]],
      ["移动工具", [
        ["skates", "轮滑", 400, "常驻移动速度 +" + balance.skateSpeed + " 单位/秒。", [["move", moveRanks]], {skateSpeed: balance.skateSpeed}],
        ["jet", "沼气喷漆轮", 1450, "按住 Shift 移动时开启喷射，额外加速 " + balance.jetBoost
          + " 单位/秒，每秒耗 1 能量。站在马桶旁的蓝圈内自动补气。", ["gas"]],
        ["jetHigh", "最高速度", [780, 1450, 2700, 5000], statDetail("jetHigh", balance.jetBoost, " 单位/秒", "喷射时的额外速度。"),
          ["jet"], {jetHigh: [40, 90, 150, 225]}, 4],
        ["jetLow", "最低速度", [520, 980, 1800, 3250], statDetail("jetLow", 0, " 单位/秒加成", "常驻移速，能量耗尽后仍生效。"),
          ["jet"], {jetLow: [20, 45, 75, 110]}, 4],
        ["jetEnergy", "最大能量", [570, 1080, 2000, 3650], statDetail("jetEnergy", balance.jetEnergy, " 单位"),
          ["jet"], {jetEnergy: [2, 5, 9, 14]}, 4],
        ["jetCharge", "充能速度", [450, 820, 1500, 2750], statDetail("jetCharge", balance.jetCharge, " 单位/秒"),
          ["jet"], {jetCharge: [0.5, 1.25, 2.25, 3.75]}, 4],
      ]],
      ["人物技能", [
        ["tonic", "强化针", 650, "按 F 注射，消化速度变为 " + balance.tonicDigestion + " 倍，移速 +" + balance.tonicMove
          + "%。初始持续 " + balance.tonicDuration + " 秒，两针至少间隔 " + balance.tonicCooldown + " 秒。", ["rich", "digestCake"]],
        ["tonicCooldown", "强化针冷却", 170,
          "注射间隔 " + [0, ...tonicCooldownReduction].map(reduction => balance.tonicCooldown - reduction).join(" → ") + " 秒。",
          ["tonic"], {tonicCooldown: tonicCooldownReduction}, tonicRanks],
        ["tonicDuration", "强化针持续时间", 190, "每级延长 5 秒。", ["tonic"], {tonicDuration: 5}, tonicRanks],
        ["tonicDigest", "强化针消化加成", 225, statDetail("tonicDigest", balance.tonicDigestion, " 倍消化速度"),
          ["tonic"], {tonicDigest: [0.42, 0.83, 1.25]}, tonicRanks],
        ["tonicMove", "强化针移动加成", [165, 300, 550], statDetail("tonicMove", balance.tonicMove, "%", "仅在强化针生效时增加移速。"),
          ["tonic"], {tonicMove: [27, 53, 80]}, tonicRanks],
      ]],
    ]],
    ["facility", "设施", [
      ["地面蛋糕", [
        ["cakeMix", "混入高级蛋糕", 0, "取得取食桶后自动点亮，可分别解锁高价值蛋糕和助消化蛋糕。", ["bucket"], {}, 1, undefined, { autoUnlock: true }],
        ["rich", "混入高价值蛋糕", 240, ({ richChance, richMultiplier }) =>
          "每口有 " + richChance + "% 概率获得 " + richMultiplier + " 倍糖币。", ["cakeMix"]],
        ["richChance", "高价值蛋糕概率", [...cakeResearchCosts(14).slice(0, 2), 15_000], cakeResearchDetail("richChance", "% 每口概率"),
          ["rich"], {richChance: [6, 14, 24]}, 3],
        ["richMultiplier", "高价值奖励倍率", [...cakeResearchCosts(16).slice(0, 2), 19_000], cakeResearchDetail("richMultiplier", " 倍糖币"),
          ["rich"], {richMultiplier: [1, 3, 6]}, 3],
      ], { branch: true }],
      ["", [
        ["digestCake", "混入助消化蛋糕", 250, ({ digestCakeChance, digestCakeMultiplier, digestCakeDuration }) =>
          "每口独立判定，概率 " + digestCakeChance + "%。同批命中至少一口即获得 " + digestCakeMultiplier + " 倍消化，持续 "
          + digestCakeDuration + " 秒。每批只触发一次，再次触发会刷新剩余时间。", ["cakeMix"]],
        ["digestCakeMultiplier", "消化加成速度", cakeResearchCosts(30, 70, 100),
          cakeResearchDetail("digestCakeMultiplier", " 倍消化速度", "每批触发时使用的固定倍率。"),
          ["digestCake"], {digestCakeMultiplier: [0.25, 0.65, 1.25]}, 3],
        ["digestCakeDuration", "消化蛋糕持续时间",
          [cakeResearchPrice(cakeResearchScoops[0], 20, 100), cakeResearchPrice(cakeResearchScoops[2], 42, 100)],
          cakeResearchDetail("digestCakeDuration", " 秒"), ["digestCake"], {digestCakeDuration: [13, 58]}, 2],
      ], { branch: true }],
      ["马桶", [
        ["toilet", "普通马桶", 0, "开局设施。去马桶可以清空肠道。"],
        ["gas", "沼气回收", 600, "解锁后无限供应沼气。在马桶旁的蓝圈内，吸尘器、黑洞和沼气喷漆轮会自动充能。", ["compressor"]],
        ["pressure", "负压马桶", 2200, "额外提高 " + balance.pressureDrain + " 口 / 秒排空速度。", [["drain", drainRanks]]],
        ["pressureSpeed", "提升排空肠速度", [2400, 4100, 7100, 18_000, 36_000],
          bodyDetail("pressure", "排空速度", " 口/秒"), ["pressure"], {pressure: [120, 280, 490, 760, 2200]}, 5],
        ["pressureStomach", "吸出胃内容物", 40_000, "肠道排空后还能直接清空胃。", ["pressure"]],
      ]],
      ["摇车设施", [
        ["rocker", "摇摇车", 350, rockerDetail("rocker"), ["compressor"]],
        ["cart", "马桶摇摇车", 293_000 / balance.upgradePriceMultiplier,
          rockerDetail("cart") + "乘坐时自动排空，排空速度也乘以当前摇摇车倍率。", ["compressor"]],
        cartUpgrade("cartDigest", "摇摇消化加成速度", 450_000, 1.2, "消化速度"),
        cartUpgrade("cartDrain", "摇摇排出加成速度", 350_000, 1.15, "排空速度"),
        ["rockerSpeed", "摇摇车速度", [1200, 2100, 3600, 12_000, 25_000],
          "每级给乘坐时的消化倍率加 0.27，也提高马桶摇摇车的排空倍率。", ["rocker"], {rockerSpeed: 0.27}, 5],
      ]],
    ]],
    ["auto", "自动化", [
      ["供料与压缩", [
        ["compressor", "蛋糕压缩机", 1250, "起始库存上限 " + balance.compressorCapacity.toLocaleString("zh-CN")
          + " 口，初始空仓 " + compressorFillSeconds / 60
          + " 分钟收满。靠近按 E 直接送料入胃，边送边结算。只在送料时停止收集。", ["tonic"]],
        ["compressSpeed", "压缩速度", [250, 500, 950, 1700, 3000], statDetail("compressSpeed", balance.compressorSpeed, " 口/秒"),
          ["compressor"], {compressSpeed: compressSpeedBonuses}, 5],
        ["compressCapacity", "压缩机最大容量", [1500, 2500, 5000, 8500, 15_000], statDetail("compressCapacity", balance.compressorCapacity, " 口"),
          ["compressor"], {compressCapacity: compressCapacityBonuses}, 5],
        ["compressFeed", "压缩机进食速度", [1000, 1600, 2600, 4100, 6600], statDetail("compressFeed", balance.compressorFeed, " 口/秒"),
          ["compressor"], {compressFeed: [45, 110, 205, 335, 535]}, 5],
      ]],
      ["送货", [
        ...vehicles.map((vehicle, i) => [vehicle.id, vehicle.name, vehicle.cost,
          vehicle.unavailable ? "未实装" : "每 " + vehicle.interval + " 秒送 " + vehicle.load + " 口，嘴里空闲时直接喂食。胃装不下的留到下一口。",
          [vehicles[i - 1]?.id ?? "compressor"], {}, 1, undefined, {unavailable: vehicle.unavailable}]),
      ]],
      ["特勤女仆", [
        ...toolMaidTiers.map((tier, index) => {
          const previous = toolMaidTiers[index - 1];
          const requires = previous ? [previous.id, tier.tool] : [["netArea", 3]];
          const options = {deliveryTool: tier.tool, unavailable: tier.unavailable};
          if (!previous) Object.assign(options, {autoUnlock: true, hiddenUntilUnlocked: true, retainPurchasedLevel: true});
          return [tier.id, tier.name + "女仆 · " + (index + 1) + "/5 档", tier.cost, "", requires, {}, 1, undefined, options];
        }),
        ["tonicMaid", "强化剂女仆", 0, "护士女仆在升级处取药，走到你身边时注射当前等级的强化剂。你的 F 技能冷却独立计算。",
          ["tonicCooldown", "tonicDuration", "tonicDigest", "tonicMove"].map(id => [id, tonicRanks]),
          {}, 1, undefined, {autoUnlock: true, hiddenUntilUnlocked: true}],
        ["nurseMove", "护士女仆移动速度", [450_000, 1_350_000, 4_050_000].map(price => price / balance.upgradePriceMultiplier),
          statDetail("nurseMove", 1, " 倍移动速度"), ["tonicMaid"], {nurseMove: [1, 3, 7]}, 3,
          undefined, {hiddenUntilUnlocked: true}],
        ["nurseFastInjection", "急速注射", 2_400_000 / balance.upgradePriceMultiplier, "注射时间从 5 秒缩短至 0.1 秒。",
          ["tonicMaid"], {nurseInjectionTime: 0.1}, 1, undefined, {hiddenUntilUnlocked: true}],
      ]],
    ]],
  ];

  const catalog = sections.flatMap(([section, , groups]) => groups.flatMap(([group, rows, groupOptions]) =>
    rows.map(([id, name, cost, detail, requires = [], effect = {}, max = 1, equipment, options = groupOptions]) => ({
      id, name, cost: Array.isArray(cost) ? cost[0] : cost, rankCosts: Array.isArray(cost) ? cost : null,
      detail, requires: requires.map((requirement) => typeof requirement === "string" ? [requirement, 1] : requirement),
      effect, max, equipment, section, group, ...options,
    }))));
  return { saveVersion, balance, tools, sections, catalog, bucketTiers, toolMaidTiers, vehicles, intakeSizes, pickupTime, swallowStarts, swallowWidth, placeholderNote, rankBonus, latePriceFloor, rockerTiers };
})();
