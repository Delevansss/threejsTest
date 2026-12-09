"use strict";

function createBiteEffects(layer, soundButton) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "width:100%;height:100%;display:block";
  layer.append(canvas);
  const pen = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const palette = ["#fff4c9", "#ffc651", "#f67f97", "#a5ebd6", "#fffaf2"];
  const wallet = document.querySelector(".wallet-title svg");
  const bursts = [];
  let width = 1, height = 1, frame = 0, count = 0;
  let audio, master, enabled = true;
  try { enabled = localStorage.getItem("cake-factory-sound") !== "off"; } catch {}

  function size() {
    width = Math.max(1, layer.clientWidth);
    height = Math.max(1, layer.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    pen?.setTransform(scale, 0, 0, scale, 0, 0);
  }
  new ResizeObserver(size).observe(layer);
  size();

  function labelSound() {
    soundButton.setAttribute("aria-pressed", String(enabled));
    soundButton.querySelector("span").textContent = enabled ? "音效开" : "音效关";
    soundButton.title = enabled ? "关闭游戏音效" : "开启游戏音效";
  }
  function armSound() {
    if (!enabled) return;
    try {
      if (!audio) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        audio = new Audio();
        master = audio.createGain();
        master.gain.value = 0.32;
        const limiter = audio.createDynamicsCompressor();
        limiter.threshold.value = -16;
        limiter.ratio.value = 8;
        master.connect(limiter);
        limiter.connect(audio.destination);
      }
      if (audio.state === "suspended") audio.resume().catch(() => {});
    } catch { /* The visual reward also works on devices without audio output. */ }
  }
  labelSound();
  window.addEventListener("pointerdown", armSound, {capture:true, passive:true});
  window.addEventListener("keydown", armSound, {capture:true});
  soundButton.addEventListener("click", () => {
    enabled = !enabled;
    if (enabled) armSound();
    if (master) master.gain.setTargetAtTime(enabled ? 0.32 : 0, audio.currentTime, 0.01);
    try { localStorage.setItem("cake-factory-sound", enabled ? "on" : "off"); } catch {}
    labelSound();
  });

  function note(frequency, start, duration, volume, type = "sine", endFrequency = frequency) {
    const voice = audio.createOscillator(), envelope = audio.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) voice.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    voice.connect(envelope);
    envelope.connect(master);
    voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
    voice.start(start);
    voice.stop(start + duration + 0.012);
  }
  function chime(bonus, bites) {
    if (!enabled || !audio || audio.state === "closed" || !master || document.hidden) return;
    const time = audio.currentTime + 0.012;
    const base = [660, 740, 830, 740][count % 4];
    // A short ball impact, a pair of steel pins, then a pitched payout bell.
    note(720, time, 0.050, 0.17, "triangle", 190);
    note(base * 3.2, time + .025, .049, .08, "sine", base * 2.4);
    note(base * 2, time + .067, .077, .105);
    const melody = bonus ? [1, 1.25, 1.5, 2, 2.5] : bites >= 16 ? [1, 1.25, 1.5, 2] : [1, 1.25, 1.5];
    melody.forEach((ratio, i) => {
      const t = time + .075 + .047 * i;
      note(base * ratio, t, i === melody.length - 1 ? .29 : .13, .17);
      note(base * ratio * 2.72, t, .068, .04);
    });
    note(base * 2.5, time + .25, .085, .065, "triangle", base * 2.25);
  }
  function star(x, y, radius, rotation) {
    pen.beginPath();
    for (let i=0; i<8; i++) {
      const angle = rotation + Math.PI * i / 4;
      const r = i % 2 ? radius * .28 : radius;
      const dx = x + Math.cos(angle) * r, dy = y + Math.sin(angle) * r;
      if (i) pen.lineTo(dx, dy); else pen.moveTo(dx, dy);
    }
    pen.closePath(); pen.fill();
  }
  const detailFont = '700 14px "Microsoft YaHei UI", sans-serif';

  function draw(now) {
    pen.clearRect(0, 0, width, height);
    for (let n = bursts.length - 1; n >= 0; n--) {
      const b = bursts[n], t = Math.max(0, (now - b.start) / 1000);
      if (t >= b.life) { bursts.splice(n,1); continue; }
      const x = b.x * width, y = b.y * height, scale = Math.min(1.35, Math.max(.72, width / 960));
      pen.save(); pen.translate(x,y); pen.scale(scale,scale);
      if (!reduced.matches) {
        if (t < .36) {
          const phase = t / .36, reach = b.bonus ? 96 : 72;
          pen.globalAlpha = Math.sin(Math.PI * phase) * .85;
          for (let ray = 0; ray < 9; ray++) {
            const angle = b.spin + ray * Math.PI * 2 / 9;
            pen.save(); pen.rotate(angle);
            const start = 10 + reach * phase, tip = start + (1-phase) * 28;
            pen.fillStyle = ray % 2 ? "#fff8d5" : "#ffd26e";
            pen.beginPath(); pen.moveTo(start,-2.4); pen.lineTo(tip,0); pen.lineTo(start,2.4); pen.closePath(); pen.fill();
            pen.restore();
          }
        }
        if (t < .25) {
          const phase = t / .25;
          pen.globalAlpha = (1-phase) * .9;
          pen.lineWidth = 3.5 * (1-phase) + .5;
          pen.strokeStyle = b.bonus ? "#fff0a5" : "#fff3c8";
          pen.beginPath(); pen.ellipse(0,0,(12+54*phase),(8+27*phase),0,0,Math.PI*2); pen.stroke();
        }
        for (const s of b.sparks) {
          if (t >= s.life) continue;
          const frac = t/s.life, px = s.vx*t, py = s.vy*t + 130*t*t;
          pen.globalAlpha = Math.min(1, (1-frac)*4);
          pen.fillStyle = s.color;
          const r = s.size * (1 - frac * .48);
          if (s.kind === 0) star(px, py, r, s.angle+t*2);
          else if (s.kind === 1) {
            pen.save(); pen.translate(px,py); pen.rotate(s.angle+t*6);
            pen.fillRect(-r/2,-r,r,r*2); pen.restore();
          } else {
            const gold = s.gold;
            pen.fillStyle = gold ? "#9e5e29" : "#516270";
            pen.beginPath(); pen.arc(px,py,r,0,Math.PI*2); pen.fill();
            pen.fillStyle = gold ? "#ffd46a" : "#bcd2d7";
            pen.beginPath(); pen.arc(px-r*.09,py-r*.15,r*.73,0,Math.PI*2); pen.fill();
            pen.fillStyle = "#ffffec"; pen.fillRect(px-r*.48,py-r*.54,r*.52,r*.43);
          }
        }
      }
      const rise = reduced.matches ? 24 : 20 + 48 * (1-Math.exp(-4*t));
      const pop = reduced.matches ? 1 : 1 + .21 * Math.sin(Math.min(1,t/.18)*Math.PI);
      pen.globalAlpha = Math.min(1, (b.life-t)*4);
      const inset = Math.min(width / 2, (b.textWidth / 2 + 5) * scale * pop);
      const textX = Math.max(inset, Math.min(width - inset, x));
      pen.translate((textX - x) / scale,-rise); pen.scale(pop,pop); pen.textAlign="center"; pen.lineJoin="round";
      pen.font = b.payFont;
      pen.lineWidth=5; pen.strokeStyle="#784134"; pen.fillStyle=b.bonus?"#fff0a5":"#ffe283";
      pen.strokeText(b.label,0,0); pen.fillText(b.label,0,0);
      pen.font = detailFont;
      pen.lineWidth = 3;
      b.details.forEach(({text, color}, index) => {
        const row = 17 + 17 * index;
        pen.fillStyle = color;
        pen.strokeText(text, 0, row);
        pen.fillText(text, 0, row);
      });
      pen.restore();
    }
    frame = bursts.length ? requestAnimationFrame(draw) : 0;
  }
  return function playBite(event, pos) {
    count++;
    const bonus = event.pay > event.bites * CAKE_DATA.balance.coins;
    chime(bonus, event.bites);
    if (!pen || document.hidden) return;
    if (!reduced.matches) {
      wallet.getAnimations().forEach(animation => animation.cancel());
      wallet.animate([{transform:"scale(1)"},{transform:"translateY(-3px) rotate(12deg) scale(1.3)"},{transform:"scale(1)"}],
        {duration:360, easing:"ease-out"});
    }
    const total = reduced.matches ? 0 : (bonus ? 43 : 24) + Math.min(10, Math.floor(Math.log2(event.bites)));
    const sparks = Array.from({length:total}, (_, i) => {
      const angle = (i+Math.random()*.6)*Math.PI*2/total, speed=80+Math.random()*(bonus?220:160);
      return {angle, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed*.75-45,
        kind:i%3, size:3+Math.random()*5, life:.42+Math.random()*.44, color:palette[i%palette.length], gold:i%2===0};
    });
    const format = value => value.toLocaleString("zh-CN");
    const label = "+" + format(event.pay);
    const details = [];
    if (event.richBites) details.push({text: "高价值蛋糕 ×" + format(event.richBites), color: "#fff6e3"});
    if (event.digestBites) details.push({text: "助消化蛋糕 ×" + format(event.digestBites), color: "#bcffd9"});
    const payFont = "900 " + (bonus ? 34 : 29) + "px Consolas, monospace";
    pen.save();
    pen.font = payFont;
    let textWidth = pen.measureText(label).width;
    pen.font = detailFont;
    for (const {text} of details) textWidth = Math.max(textWidth, pen.measureText(text).width);
    pen.restore();
    if (bursts.length >= 8) bursts.shift();
    bursts.push({start:performance.now(), x:pos.x/1000, y:Math.max(.13,pos.y/600-.05),
      label, payFont, details, textWidth, bonus, sparks, spin:count*.33, life:bonus ? 1.03 : .88});
    if (!frame) frame=requestAnimationFrame(draw);
  };
}
