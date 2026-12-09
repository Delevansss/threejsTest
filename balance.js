"use strict";

globalThis.CAKE_DATA = (() => {
  // 发版时递增，读取旧存档时会转换为当前版本。
  const saveVersion = 54;
  // 速度以口/秒计，时长以秒计，升级花费以糖币计。
  const balance = {
    coins: 3, upgradePriceMultiplier: 10, testCoins: 1_000_000, stomach: 8, gut: 12, digestion: 0.5, drain: 14,
    bite: 1, chew: 1.56, trip: 0.42,
    vacuumEnergy: 6, vacuumCharge: 2, blackHoleEnergy: 8, blackHoleCharge: 3,
    walkSpeed: 235, skateSpeed: 55, jetBoost: 160, jetEnergy: 4, jetCharge: 1.25, jetDrain: 1,
    gasPerBite: 1, tonicDuration: 10, tonicCooldown: 35,
    tonicDigestion: 1.6, richChance: 12, richMultiplier: 3,
    digestCakeChance: 1, digestCakeDuration: 5, digestCakeMultiplier: 1.5, pressureDrain: 90,
    compressorCapacity: 1000, compressorSpeed: 60, compressorFeed: 65,
    toolMaidInterval: 15,
  };
  const bucketTiers = [
    { name: "大木桶", scoop: 64, delay: 0.48, reach: 57 },
    { name: "金属桶", scoop: 80, delay: 0.4, reach: 57 },
  ];
  const tools = {
    hand: { name: "徒手", scoop: 1, delay: 0.14, reach: 46 },
    shovel: { name: "蛋糕铲", scoop: 24, delay: 0.29, reach: 50 },
    dualShovel: { name: "双铲", scoop: 48, delay: 0.29, reach: 53 },
    bucket: bucketTiers[0],
    net: { name: "渔网", scoop: 96, delay: 0.57, reach: 65 },
    vacuum: { name: "沼气吸尘器", scoop: 768, delay: 1.4, reach: 245 },
    blackHole: { name: "劣质的沼气黑洞发生器", scoop: 2560, delay: 0.7, reach: 475 },
  };
  const intakeSizes = [balance.bite, 4, 8, 12, 16];
  const swallowStarts = [65, 45, 22.5, 2.5];
  const swallowWidth = 17.5;
  const drainRanks = 6;
  const moveRanks = 5;
  const gasToolRequirements = [["bucket", 2], "gas"];
  const vehicles = [
    { id: "driver", name: "送货车女仆", cost: 800, load: 12, interval: 3.3 },
    { id: "excavator", name: "挖掘机", cost: 1600, load: 24, interval: 3.3 },
    { id: "pickup", name: "皮卡车", cost: 3200, load: 48, interval: 3.3 },
    { id: "truck", name: "美式卡车", cost: 6400, load: 96, interval: 3.3 },
    { id: "fleet", name: "车队", cost: 13500, load: 192, interval: 1.65 },
  ];
  const toolMaidTiers = [
    { id: "takeoverDualShovel", tool: "dualShovel", name: "双铲", cost: 240 },
    { id: "takeoverBucket", tool: "bucket", name: "桶", cost: 640 },
    { id: "takeoverNet", tool: "net", name: "渔网", cost: 1400 },
    { id: "takeoverVacuum", tool: "vacuum", name: "吸尘器", cost: 4200 },
    { id: "takeoverBlackHole", tool: "blackHole", name: "黑洞", cost: 9600 },
  ];
  const placeholderNote = "（仅占位。未实装）";
  const vacuumUpgrades = [
    ["vacSpeed", "吸取速度", [650, 1150, 1950], "每级缩短 15% 基础吸取间隔。", ["vacuum"], {vacSpeed: 0.15}, 3],
    ["vacCapacity", "吸取容量", [1000, 1750, 2850, 4500, 6800], "每级提高 48 口吸取容量。", ["vacuum"], {vac: 48}, 5],
    ["vacCharge", "吸尘器充能速度", [420, 680, 1050, 1600], "每级提高 1 单位 / 秒充能速度。", ["vacuum"], {vacCharge: 1}, 4],
    ["vacEnergy", "吸尘器最大能量", [450, 740, 1150, 1750], "每级提高 3 单位最大能量。", ["vacuum"], {vacEnergy: 3}, 4],
    ["vacLucky", "2% 概率多吸一倍", 600, "每次吸取有 2% 概率产生额外一倍蛋糕。", ["vacuum"]],
    ["vacLuckyMax", "50% 概率多吸一倍", 5400, "双倍吸取概率提高到 50%。", ["vacLucky"]],
    ["vacRange", "吸取范围", [950, 1750, 3150, 5200],
      statDetail("vacReach", tools.vacuum.reach, " 单位", "吸取距离。每级也多吸 24 口。"),
      ["vacuum"], {vacRange: 24, vacReach: [45, 95, 155, 220]}, 4],
  ];
  const blackHoleRequirements = ["vacuum", ...vacuumUpgrades.map(row => [row[0], row[6] ?? 1])];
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
  const stomachBonusDetail = bodyDetail("stomach", "胃容量", " 口");
  function stomachDetail(current, effect, level) {
    const minimum = rankBonus(effect.stomachMinimum, level);
    const nextMinimum = effect.stomachMinimum[level];
    if (minimum || nextMinimum) {
      return (minimum ? "胃容量至少 " + minimum.toLocaleString("zh-CN") + " 口。" : "")
        + (nextMinimum ? "下一级将胃容量提高至至少 " + nextMinimum.toLocaleString("zh-CN") + " 口。" : "");
    }
    return stomachBonusDetail(current, effect, level);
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
        ["stomachUpgrade", "胃容量", [30, 75, 170, 400, 900, 1900, 3800, 7200, 19000, 50000, 100000, 200000, 400000, 800000, 1600000], stomachDetail, [],
          {stomach: [8, 20, 44, 84, 156, 276, 476, ...Array(8).fill(796)],
            stomachMinimum: [0, 0, 0, 0, 0, 0, 0, 0, 1800, 3800, 7000, 12500, 22500, 40000, 72000]}, 15],
        ["gutUpgrade", "大肠容量", [24, 66, 150, 360, 800, 1650, 3200, 6200, 16000, 42000, 85000, 170000, 340000, 680000, 1360000], bodyDetail("gut", "肠容量", " 口"), [],
          {gut: [30, 60, 108, 180, 300, 480, 750, 1200, 2000, 3300, 6000, 11000, 20000, 36000, 65000].map(capacity => capacity - balance.gut)}, 15],
        ["acid", "胃酸消化", [24, 66, 155, 340, 760, 1550, 3100, 6000, 11500, 23000, 46000, 92000, 184000, 368000, 736000], bodyDetail("digestion", "基础消化速度", " 口/秒"), [],
          {digestion: [1, 2.5, 5, 9, 15, 24, 38, 58, 88, 149.5, 259.5, 449.5, 779.5, 1349.5, 2349.5]}, 15],
        ["drain", "排泄速度", [40, 100, 255, 660, 1600, 3750], bodyDetail("drain", "排空速度", " 口/秒"), [], {drain: [8, 20, 38, 66, 106, 166]}, drainRanks],
      ], { alwaysVisible: true }],
      ["移动", [
        ["move", "移动速度", [45, 135, 405, 1215, 3645], statDetail("walkSpeed", balance.walkSpeed, " 单位/秒", "基础移速。"),
          [], {walkSpeed: [16, 34, 56, 82, 112]}, moveRanks],
        ["turn", "转身速度", 84, "转身速度惩罚降低，当然你也可以省点钱去直接修改鼠标灵敏度，抠死你得了", ["move"], {}, 3, undefined, { placeholder: true, alwaysVisible: true }],
      ], { alwaysVisible: true }],
    ]],
    ["tool", "工具", [
      ["徒手取食", [
        ["hand", "徒手取食", 0, "开局工具，左键点击附近的小蛋糕。"],
      ]],
      ["拾取", [
        ["pickSpeed", "拾取速度", 48, "", ["hand"], {}, 3, undefined, {placeholder: true, alwaysVisible: true}],
        ["handReach", "抓取距离", [8, 20, 45, 90], statDetail("handReach", 0, " 单位加成", "增加徒手、铲子和桶的近身取食距离。"),
          ["hand"], {handReach: [5, 10, 16, 22]}, 4],
      ], { alwaysVisible: true }],
      ["常规取食工具", [
        ["shovel", "蛋糕铲", 2000, "", [["intake", 4]], {}, 1, "shovel"],
        ["dualShovel", "双铲", 360, "", ["shovel"], {}, 1, "dualShovel"],
        ["bucket", "取食桶", [600, 900], "挥舞速度更快。", ["dualShovel"], {}, bucketTiers.length, "bucket"],
        ["net", "渔网", 1400, "", [["bucket", 2]], {}, 1, "net"],
        ["netArea", "渔网面积", [450, 1000, 2200], "每级让每张网多吃 32 口。", ["net"], {net: 32}, 3],
        ["netSpread", "广撒网", [1500, 4200], "", ["netArea"], {}, 2],
        ["netRange", "渔网抛出距离", [260, 610, 1400], statDetail("netReach", tools.net.reach, " 单位"),
          ["net"], {netReach: [55, 125, 210]}, 3, undefined, {alwaysVisible: true}],
      ]],
      ["高阶取食工具", [
        ["vacuum", "沼气吸尘器", 5200, "在马桶用沼气充能。按住左键吸入储罐，每次吸取消耗 1 能量，松手进食。", gasToolRequirements, {}, 1, "vacuum"],
        ...vacuumUpgrades,
        ["blackHole", tools.blackHole.name, 16800, "按住左键持续吸取，每次耗 1 能量。松开左键吃一口，胃装不下的留在黑洞里，储量无限。装备黑洞后在马桶按 E 补气。",
          blackHoleRequirements, {}, 1, "blackHole"],
        ["blackHoleSpeed", "黑洞吸收速度", 5400, "缩短吸收间隔 " + tools.blackHole.delay + " → 0.49 秒。", ["blackHole"], {blackHoleSpeed: 0.3}],
        ["blackHoleRange", "黑洞吸收距离", 6400, statDetail("blackHoleReach", tools.blackHole.reach, " 单位"),
          ["blackHole"], {blackHoleReach: [145]}],
        ["blackHoleCharge", "黑洞充能速度", 5200, statDetail("blackHoleCharge", balance.blackHoleCharge, " 单位/秒"),
          ["blackHole"], {blackHoleCharge: [2]}],
        ["blackHoleEnergy", "黑洞最大能量", 7200, statDetail("blackHoleEnergy", balance.blackHoleEnergy, " 单位"),
          ["blackHole"], {blackHoleEnergy: [8]}],
      ]],
      ["移动工具", [
        ["skates", "轮滑", 400, "常驻移动速度 +" + balance.skateSpeed + " 单位/秒。", [["move", moveRanks]], {skateSpeed: balance.skateSpeed}],
        ["jet", "沼气喷漆轮", 1450, "按住 Shift 移动时开启喷射，额外加速 " + balance.jetBoost
          + " 单位/秒，每秒耗 1 能量。松开 Shift 后用回收的沼气自动充能。", ["gas"]],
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
        ["tonic", "强化针", 650, "按 F 注射，消化速度变为 " + balance.tonicDigestion + " 倍，初始持续 " + balance.tonicDuration + " 秒，两针至少间隔 " + balance.tonicCooldown + " 秒。", ["rich", "digestCake"]],
        ["tonicCooldown", "强化针冷却", 170, "每级缩短 3 秒再注射间隔。", ["tonic"], {tonicCooldown: 3}, 5],
        ["tonicDuration", "强化针持续时间", 190, "每级延长 2 秒。", ["tonic"], {tonicDuration: 2}, 5],
        ["tonicDigest", "强化针消化加成", 225, "每级增加 25% 消化倍率。", ["tonic"], {tonicDigest: 0.25}, 5],
        ["tonicMove", "强化针移动加成", [165, 300, 550, 1000, 1800], statDetail("tonicMove", 0, "%", "仅在强化针生效时增加移速。"),
          ["tonic"], {tonicMove: [6, 12, 19, 27, 36]}, 5],
      ]],
    ]],
    ["facility", "设施", [
      ["地面蛋糕", [
        ["cakeMix", "混入高级蛋糕", 0, "取得取食桶后自动点亮，可分别解锁高价值蛋糕和助消化蛋糕。", ["bucket"], {}, 1, undefined, { autoUnlock: true }],
        ["rich", "混入高价值蛋糕", 240, ({ richChance, richMultiplier }) =>
          "每口有 " + richChance + "% 概率获得 " + richMultiplier + " 倍糖币。", ["cakeMix"]],
        ["richChance", "高价值蛋糕概率", [108, 420, 1450], (current, effect) =>
          "当前每口 " + current.richChance + "%，每级 +" + effect.richChance + " 个百分点。", ["rich"], {richChance: 6}, 3],
        ["richMultiplier", "高价值奖励倍率", [108, 420, 1450], (current, effect) =>
          "当前 " + current.richMultiplier + " 倍糖币，每级 +" + effect.richMultiplier + " 倍。", ["rich"], {richMultiplier: 1}, 3],
      ], { branch: true }],
      ["", [
        ["digestCake", "混入助消化蛋糕", 250, ({ digestCakeChance, digestCakeMultiplier, digestCakeDuration }) =>
          "每口独立判定，概率 " + digestCakeChance + "%。一次进食任意一口命中，就触发一次 "
          + digestCakeMultiplier + " 倍消化，持续 " + digestCakeDuration + " 秒。再次触发会刷新剩余时间。", ["cakeMix"]],
        ["digestCakeChance", "消化蛋糕概率", [125, 400, 950], (current, effect, level, portion) => {
          const batchChance = Math.round(100 * (1 - (1 - current.digestCakeChance / 100) ** portion));
          return "当前每口 " + current.digestCakeChance + "%，每级 +" + effect.digestCakeChance
            + " 个百分点。一次吃满 " + portion + " 口的触发率" + (batchChance === 100 ? "超过 99%" : "约 " + batchChance + "%") + "。";
        }, ["digestCake"], {digestCakeChance: 1}, 3],
        ["digestCakeMultiplier", "消化加成速度", 205, (current, effect) =>
          "当前 " + current.digestCakeMultiplier + " 倍消化速度，每级 +" + effect.digestCakeMultiplier + " 倍。", ["digestCake"], {digestCakeMultiplier: 0.25}, 3],
        ["digestCakeDuration", "消化蛋糕持续时间", 195, (current, effect) =>
          "当前持续 " + current.digestCakeDuration + " 秒，每级 +" + effect.digestCakeDuration + " 秒。", ["digestCake"], {digestCakeDuration: 2}, 3],
      ], { branch: true }],
      ["马桶", [
        ["toilet", "普通马桶", 0, "开局设施。去马桶可以清空肠道。"],
        ["gas", "沼气回收", 600, "排空时产生沼气，可为吸尘器、黑洞和沼气喷漆轮充能。", ["toilet", "compressor"]],
        ["pressure", "负压马桶", 2200, "额外提高 " + balance.pressureDrain + " 口 / 秒排空速度。", ["toilet", ["drain", drainRanks]]],
        ["pressureSpeed", "提升排空肠速度", 1050, bodyDetail("pressure", "排空速度", " 口/秒"), ["pressure"], {pressure: [120, 280, 490, 760, 1100]}, 5],
        ["pressureStomach", "吸出胃内容物", 6200, "肠道排空后还能直接清空胃。", ["pressure"]],
      ]],
      ["摇车设施", [
        ["rocker", "摇摇车", 350, "骑上摇摇车，消化速度 +25%。", ["compressor"]],
        ["giantRocker", "巨大摇摇车", 1050, "摇车消化加成提高到 +60%。", ["rocker"]],
        ["megaRocker", "超巨大摇摇车", 3300, "摇车消化加成提高到 +110%。", ["giantRocker"]],
        ["cart", "马桶摇摇车", 7200, "摇车消化加成提高到 +160%。肠道满了请手动排空。", ["megaRocker", "pressure"]],
        ["rockerSpeed", "摇摇车速度", 420, "每级增加 18% 摇车消化倍率。", ["rocker"], {rockerSpeed: 0.18}, 5],
      ]],
    ]],
    ["auto", "自动化", [
      ["供料与压缩", [
        ["compressor", "蛋糕压缩机", 1250, "起始库存上限 " + balance.compressorCapacity.toLocaleString("zh-CN")
          + " 口，持续收集。靠近按 E 直接送料入胃，边送边结算。胃满时暂停。", ["tonic"]],
        ["compressSpeed", "压缩速度", [250, 500, 950, 1700, 3000], statDetail("compressSpeed", balance.compressorSpeed, " 口/秒"),
          ["compressor"], {compressSpeed: [40, 100, 180, 290, 440]}, 5],
        ["compressCapacity", "压缩机最大容量", [300, 600, 1100, 1950, 3300], statDetail("compressCapacity", balance.compressorCapacity, " 口"),
          ["compressor"], {compressCapacity: [500, 1200, 2100, 3200, 4500]}, 5],
        ["compressFeed", "压缩机进食速度", [230, 480, 920, 1650, 2850], statDetail("compressFeed", balance.compressorFeed, " 口/秒"),
          ["compressor"], {compressFeed: [45, 110, 205, 335, 535]}, 5],
      ]],
      ["送货", [
        ...vehicles.map((vehicle, i) => [vehicle.id, vehicle.name, vehicle.cost,
          "每 " + vehicle.interval + " 秒送 " + vehicle.load + " 口，嘴里空闲时直接喂食。胃装不下的留到下一口。",
          [vehicles[i - 1]?.id ?? "compressor"]]),
      ]],
      ["特勤女仆", [
        ["toolMaid", "使用工具的女仆", 315, "购买接管档位后，女仆每 " + balance.toolMaidInterval + " 秒带回蛋糕，留在待取区。", ["compressor"]],
        ...toolMaidTiers.map((tier, index) => [
          tier.id, "接管" + tier.name + " · " + (index + 1) + "/5 档", tier.cost, "",
          [toolMaidTiers[index - 1]?.id ?? "toolMaid", tier.tool], {}, 1, undefined, { deliveryTool: tier.tool },
        ]),
        ["tonicMaid", "打强化的女仆", 510, "自动在有蛋糕待消化时注射强化针。", ["compressor", "tonic"]],
      ]],
    ]],
  ];

  const catalog = sections.flatMap(([section, , groups]) => groups.flatMap(([group, rows, groupOptions]) =>
    rows.map(([id, name, cost, detail, requires = [], effect = {}, max = 1, equipment, options = groupOptions]) => ({
      id, name, cost: Array.isArray(cost) ? cost[0] : cost, rankCosts: Array.isArray(cost) ? cost : null,
      detail, requires: requires.map((requirement) => typeof requirement === "string" ? [requirement, 1] : requirement),
      effect, max, equipment, section, group, ...options,
    }))));
  return { saveVersion, balance, tools, sections, catalog, bucketTiers, toolMaidTiers, vehicles, intakeSizes, swallowStarts, swallowWidth, placeholderNote, rankBonus };
})();
