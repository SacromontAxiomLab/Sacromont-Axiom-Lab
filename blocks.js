(function(){
  "use strict";

  var canvas = document.getElementById('piCanvas');
  var stage = document.getElementById('piStage');
  if (!canvas || !stage) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var els = {
    hitCount: document.getElementById('hitCount'),
    ratioBadge: document.getElementById('ratioBadge'),
    piStatus: document.getElementById('piStatus'),
    ratioBtns: document.getElementById('ratioBtns'),
    ratioInput: document.getElementById('ratioInput'),
    ratioApply: document.getElementById('ratioApply'),
    ratioHint: document.getElementById('ratioHint'),
    totalHits: document.getElementById('totalHits'),
    blockHits: document.getElementById('blockHits'),
    wallHits: document.getElementById('wallHits'),
    predictedHits: document.getElementById('predictedHits'),
    thetaLine: document.getElementById('thetaLine'),
    piMatch: document.getElementById('piMatch'),
    playBtn: document.getElementById('playBtn'),
    resetBtn: document.getElementById('resetBtn'),
    skipBtn: document.getElementById('skipBtn'),
    deriveLink: document.getElementById('deriveLink'),
    speedRange: document.getElementById('speedRange'),
    speedLabel: document.getElementById('speedLabel'),
    vBigNow: document.getElementById('vBigNow'),
    vSmallNow: document.getElementById('vSmallNow'),
    ratioRange: document.getElementById('ratioRange'),
    ratioRangeLabel: document.getElementById('ratioRangeLabel')
  };

  var PRESETS = [
    { n: 0, ratio: 1 },
    { n: 1, ratio: 100 },
    { n: 2, ratio: 10000 },
    { n: 3, ratio: 1000000 },
    { n: 4, ratio: 100000000 }
  ];
  var PI_DIGITS = '3141592653589793238462643383279502884197169399375105820974944592';

  // Physics / drawing geometry. Mass enters only through the elastic collision formulas.
  var HALF_SMALL = 0.033;       // small block half-width in world units
  var BIG_GROWTH = 0.28;         // big block size = small size * (1 + BIG_GROWTH*log10(ratio))
  var START_BIG_X = 0.82;
  var START_SMALL_X = HALF_SMALL + 0.03;
  var START_V = -1.0;
  var MAX_EVENTS = 60000;
  var FLASH_MS = 170;
  var FX_MAX_PARTICLES = 180;
  var FX_MAX_RINGS = 24;

  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var W = 0, H = 0, DPR = 1;
  var state = {
    ratio: 100,
    n: 1,
    sim: null,
    time: 0,
    speed: 0.35,
    playing: false,
    finished: false,
    eventIdx: 0,
    hits: 0,
    blockHits: 0,
    wallHits: 0,
    base: null,
    flashType: null,
    flashAt: -1,
    flashXWorld: 0,
    raf: 0,
    lastTs: 0,
    fx: [],
    rings: [],
    fxLastBurst: 0,
    countPulseAt: 0,
    pointer: { x: 0, y: 0, active: false },
    bgDots: []
  };

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

  function fmtRatio(r){
    if (Math.abs(r - Math.round(r)) < 1e-10) return Math.round(r).toLocaleString('en-US');
    return String(Math.round(r * 1000000) / 1000000);
  }

  function presetIndex(r){
    for (var i = 0; i < PRESETS.length; i++){
      if (Math.abs(r - PRESETS[i].ratio) <= Math.max(1e-9, r * 1e-12)) return PRESETS[i].n;
    }
    return null;
  }

  function formatAngle(theta){
    var deg = theta * 180 / Math.PI;
    return deg.toFixed(4) + '°';
  }

  function formatVelocity(v){
    if (Math.abs(v) < 0.0005) return '0.000';
    return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(3);
  }

  function countPrediction(ratio){
    // C = ceil(pi / arctan(sqrt(m/M))) - 1. The tiny epsilon protects exact integers.
    var theta = Math.atan(Math.sqrt(1 / ratio));
    return Math.ceil(Math.PI / theta - 1e-9) - 1;
  }

  function buildSimulation(ratio){
    var M = ratio;
    var m = 1;
    var halfSmall = HALF_SMALL;
    var halfBig = halfSmall * (1 + BIG_GROWTH * Math.log10(ratio));
    var xBig = START_BIG_X;
    var xSmall = START_SMALL_X;
    var vBig = START_V;
    var vSmall = 0;
    var t = 0;
    var events = [];
    var wall = 0;
    var block = 0;
    var contact = halfSmall + halfBig;

    while (events.length < MAX_EVENTS){
      var tw = null;
      var tb = null;
      if (vSmall < 0) tw = (xSmall - halfSmall) / (-vSmall);
      if (vBig < vSmall) tb = ((xBig - xSmall) - contact) / (vSmall - vBig);

      var dt = null;
      var type = null;
      if (tw !== null && tw >= -1e-12){
        dt = Math.max(0, tw);
        type = 'w';
      }
      if (tb !== null && tb >= -1e-12){
        var tbClamped = Math.max(0, tb);
        if (dt === null || tbClamped < dt){
          dt = tbClamped;
          type = 'b';
        }
      }
      if (dt === null) break;

      t += dt;
      xBig += vBig * dt;
      xSmall += vSmall * dt;

      if (type === 'w'){
        xSmall = halfSmall;
        vSmall = -vSmall;
        wall++;
      } else {
        xBig = xSmall + contact;
        // Exact 1D elastic collision from momentum and kinetic-energy conservation.
        var nvBig = ((M - m) / (M + m)) * vBig + (2 * m / (M + m)) * vSmall;
        var nvSmall = (2 * M / (M + m)) * vBig + ((m - M) / (M + m)) * vSmall;
        vBig = nvBig;
        vSmall = nvSmall;
        block++;
      }

      events.push({ t: t, type: type, xBig: xBig, xSmall: xSmall, vBig: vBig, vSmall: vSmall });
    }

    var theta = Math.atan(Math.sqrt(1 / ratio));
    var finalState = events.length ? events[events.length - 1] : {
      t: 0, xBig: START_BIG_X, xSmall: START_SMALL_X, vBig: START_V, vSmall: 0
    };
    var exitEdge = 1.035;
    var coastPhysical = 0;
    if (finalState.vBig > 1e-9) coastPhysical = Math.max(coastPhysical, (exitEdge - (finalState.xBig - halfBig)) / finalState.vBig);
    if (finalState.vSmall > 1e-9) coastPhysical = Math.max(coastPhysical, (exitEdge - (finalState.xSmall - halfSmall)) / finalState.vSmall);
    if (!isFinite(coastPhysical) || coastPhysical < 0.1) coastPhysical = 0.1;
    coastPhysical += 0.06;
    var lastEventTime = finalState.t;
    var duration = lastEventTime + coastPhysical;
    return {
      ratio: ratio,
      halfSmall: halfSmall,
      halfBig: halfBig,
      initial: {
        t: 0,
        xBig: START_BIG_X,
        xSmall: START_SMALL_X,
        vBig: START_V,
        vSmall: 0
      },
      events: events,
      total: events.length,
      wall: wall,
      block: block,
      duration: duration,
      coastPhysical: coastPhysical,
      lastEventTime: lastEventTime,
      theta: theta,
      predicted: countPrediction(ratio)
    };
  }

  function updateRatioUi(){
    if (!state.sim) return;
    var n = state.n;
    var r = state.ratio;
    var ratioText = fmtRatio(r);
    if (els.ratioInput) els.ratioInput.value = String(r);
    if (els.ratioBadge) els.ratioBadge.textContent = 'M / m = ' + ratioText;
    var logR = Math.log10(r);
    if (els.ratioRange) els.ratioRange.value = String(clamp(logR, 0, 8));
    if (els.ratioRangeLabel) els.ratioRangeLabel.textContent = logR.toFixed(2);

    var btns = els.ratioBtns ? els.ratioBtns.querySelectorAll('.ratio-btn') : [];
    for (var i = 0; i < btns.length; i++){
      btns[i].classList.toggle('on', Number(btns[i].getAttribute('data-n')) === n);
    }

    if (els.ratioHint){
      els.ratioHint.textContent = n !== null
        ? 'M / m = 100^' + n + ' = ' + ratioText + '；碰撞数会给出 π 的前 ' + (n + 1) + ' 位。'
        : '自定义质量比 M / m = ' + ratioText + '；只有 M / m = 100^N 时才会得到 π 的数字前缀。';
    }
    if (els.predictedHits) els.predictedHits.textContent = String(state.sim.predicted);
    if (els.thetaLine) els.thetaLine.textContent = 'θ = arctan√(m/M) ≈ ' + formatAngle(state.sim.theta);
    if (els.piMatch){
      if (n !== null){
        els.piMatch.innerHTML = 'π 的前 ' + (n + 1) + ' 位：<b>' + PI_DIGITS.slice(0, n + 1) + '</b>';
      } else {
        els.piMatch.textContent = '不是 100^N：实际次数由上方公式预测，但不对应 π 的数字前缀。';
      }
    }
  }

  function updateReadouts(){
    var hits = String(state.hits);
    if (els.hitCount) els.hitCount.textContent = hits;
    if (els.totalHits) els.totalHits.textContent = hits;
    if (els.blockHits) els.blockHits.textContent = String(state.blockHits);
    if (els.wallHits) els.wallHits.textContent = String(state.wallHits);
    if (state.sim && state.base){
      if (els.vBigNow) els.vBigNow.textContent = formatVelocity(state.base.vBig);
      if (els.vSmallNow) els.vSmallNow.textContent = formatVelocity(state.base.vSmall);
    }
    if (els.piStatus){
      if (state.finished) els.piStatus.textContent = '计算完成 · ' + state.hits + ' 次碰撞';
      else if (state.playing){
        if (state.sim && state.eventIdx >= state.sim.events.length) els.piStatus.textContent = '碰撞结束 · 向右滑出';
        else els.piStatus.textContent = '运行中 · ' + state.hits + ' 次碰撞';
      }
      else if (state.time > 0) els.piStatus.textContent = '已暂停 · ' + state.hits + ' 次碰撞';
      else els.piStatus.textContent = '准备就绪';
    }
    updatePlayButton();
  }

  function updatePlayButton(){
    if (!els.playBtn) return;
    if (state.playing) els.playBtn.textContent = '⏸ 暂停';
    else if (state.finished) els.playBtn.textContent = '▶ 重播';
    else els.playBtn.textContent = '▶ 播放';
  }

  function cancelLoop(){
    if (state.raf){
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
  }

  function resetAnimation(){
    cancelLoop();
    state.playing = false;
    state.finished = false;
    state.time = 0;
    state.eventIdx = 0;
    state.hits = 0;
    state.blockHits = 0;
    state.wallHits = 0;
    state.base = {
      t: 0,
      xBig: state.sim.initial.xBig,
      xSmall: state.sim.initial.xSmall,
      vBig: state.sim.initial.vBig,
      vSmall: state.sim.initial.vSmall
    };
    state.flashType = null;
    state.flashAt = -1;
    state.fx = [];
    state.rings = [];
    state.fxLastBurst = 0;
    state.countPulseAt = 0;
    state.lastTs = 0;
    updateReadouts();
    draw();
  }

  function advanceTo(t){
    var evs = state.sim.events;
    var now = performance.now();
    while (state.eventIdx < evs.length && evs[state.eventIdx].t <= t + 1e-12){
      var ev = evs[state.eventIdx];
      state.base = ev;
      state.eventIdx++;
      if (ev.type === 'w') state.wallHits++;
      else state.blockHits++;
      state.hits = state.eventIdx;
      state.flashType = ev.type;
      state.flashAt = now;
      state.flashXWorld = ev.type === 'w' ? 0 : ev.xSmall + state.sim.halfSmall;
      triggerHitFx(ev, now);
    }
    state.time = Math.min(t, state.sim.duration);
  }

  function startPlaying(){
    if (state.playing) return;
    if (state.finished) resetAnimation();
    state.playing = true;
    state.finished = false;
    state.lastTs = 0;
    updateReadouts();
    state.raf = requestAnimationFrame(loop);
  }

  function pausePlaying(){
    if (!state.playing) return;
    state.playing = false;
    cancelLoop();
    state.lastTs = 0;
    updateReadouts();
    draw();
  }

  function togglePlay(){
    if (state.playing) pausePlaying();
    else startPlaying();
  }

  function skipToEnd(){
    if (!state.sim) return;
    cancelLoop();
    state.playing = false;
    var target = state.sim.lastEventTime + Math.min(0.10, state.sim.coastPhysical * 0.12);
    advanceTo(target);
    state.fx = [];
    state.rings = [];
    state.finished = true;
    state.time = target;
    state.lastTs = 0;
    updateReadouts();
    draw();
  }

  function loop(ts){
    state.raf = 0;
    if (!state.playing) return;
    if (!state.lastTs) state.lastTs = ts;
    var dt = Math.min(80, ts - state.lastTs) / 1000;
    state.lastTs = ts;

    // The time-scale slider only changes playback speed. Positions and velocities
    // always follow the exact momentum/energy solution, including the post-collision runout.
    var target = Math.min(state.time + dt * state.speed, state.sim.duration);
    advanceTo(target);
    updateFx(dt);
    if (target >= state.sim.duration - 1e-10){
      state.playing = false;
      state.finished = true;
      state.time = state.sim.duration;
      updateReadouts();
      draw();
      return;
    }
    updateReadouts();
    draw();
    state.raf = requestAnimationFrame(loop);
  }

  function setRatio(ratio, opts){
    opts = opts || {};
    if (!isFinite(ratio) || ratio < 1 || ratio > 100000000){
      if (els.ratioHint) els.ratioHint.textContent = '请输入 1 到 100,000,000 之间的质量比。';
      return false;
    }
    state.ratio = ratio;
    state.n = presetIndex(ratio);
    state.sim = buildSimulation(ratio);
    updateRatioUi();
    resetAnimation();
    if (opts.autoplay){
      if (reducedMotion) skipToEnd();
      else startPlaying();
    }
    return true;
  }

  function applyCustom(){
    if (!els.ratioInput) return;
    var v = parseFloat(els.ratioInput.value);
    if (!isFinite(v) || v < 1 || v > 100000000){
      if (els.ratioHint) els.ratioHint.textContent = '请输入 1 到 100,000,000 之间的质量比。';
      els.ratioInput.focus();
      return;
    }
    setRatio(v, { autoplay: true });
  }

  /* ------------------------------------------------------------
     visual feedback helpers
     ------------------------------------------------------------ */
  function geometry(){
    var padL = 30;
    var padR = 18;
    var span = Math.max(1, W - padL - padR);
    var floorY = Math.round(H * 0.79);
    return { padL: padL, padR: padR, span: span, floorY: floorY };
  }

  function addParticle(x, y, vx, vy, life, size, color){
    if (state.fx.length >= FX_MAX_PARTICLES) state.fx.shift();
    state.fx.push({ x: x, y: y, vx: vx, vy: vy, life: life, age: 0, size: size, color: color });
  }

  function addRing(x, y, type, color, maxR){
    if (state.rings.length >= FX_MAX_RINGS) state.rings.shift();
    state.rings.push({ x: x, y: y, type: type, color: color, age: 0, life: 0.42, maxR: maxR });
  }

  function pulseCounter(now){
    if (!els.hitCount || reducedMotion) return;
    if (now - state.countPulseAt < 70) return;
    state.countPulseAt = now;
    els.hitCount.classList.remove('pop');
    void els.hitCount.offsetWidth;
    els.hitCount.classList.add('pop');
  }

  function triggerHitFx(ev, now){
    if (!state.sim || !W || !H) return;
    if (now - state.fxLastBurst < 38) return;
    state.fxLastBurst = now;
    pulseCounter(now);

    var geo = geometry();
    var x, y, i;
    if (ev.type === 'w'){
      x = geo.padL + 4;
      y = geo.floorY - H * 0.30;
      for (i = 0; i < 6; i++){
        var a = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.25;
        var sp = 65 + Math.random() * 140;
        addParticle(x, y, Math.cos(a) * sp + 28, Math.sin(a) * sp, 0.24 + Math.random() * 0.24, 1 + Math.random() * 2.1, i % 2 ? '143,240,255' : '121,246,231');
      }
      addRing(x, y, 'w', '121,246,231', 50 + Math.random() * 10);
    } else {
      x = geo.padL + (ev.xSmall + state.sim.halfSmall) * geo.span;
      y = geo.floorY - Math.min(state.sim.halfSmall, state.sim.halfBig) * geo.span * 0.92;
      for (i = 0; i < 8; i++){
        var a2 = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
        var sp2 = 60 + Math.random() * 190;
        addParticle(x, y, Math.cos(a2) * sp2, Math.sin(a2) * sp2, 0.24 + Math.random() * 0.30, 1 + Math.random() * 2.4, i % 2 ? '121,246,231' : '255,203,126');
      }
      addRing(x, y, 'b', '255,203,126', 36 + Math.min(34, state.sim.halfSmall * geo.span * 0.7));
    }
  }

  function updateFx(dt){
    for (var i = state.fx.length - 1; i >= 0; i--){
      var p = state.fx[i];
      p.age += dt;
      if (p.age >= p.life){ state.fx.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
    for (var j = state.rings.length - 1; j >= 0; j--){
      state.rings[j].age += dt;
      if (state.rings[j].age >= state.rings[j].life) state.rings.splice(j, 1);
    }
  }

  function buildBgDots(){
    var dots = [];
    var seed = (((W * 73856093) ^ (H * 19349663)) >>> 0) || 1;
    function rnd(){
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var i = 0; i < 54; i++){
      dots.push({ x: rnd(), y: rnd() * 0.7, r: 0.5 + rnd() * 1.3, a: 0.045 + rnd() * 0.10 });
    }
    state.bgDots = dots;
  }

  /* ------------------------------------------------------------
     canvas sizing and drawing
     ------------------------------------------------------------ */
  function measure(){
    var rect = stage.getBoundingClientRect();
    return {
      w: Math.max(1, Math.round(rect.width)),
      h: Math.max(1, Math.round(rect.height))
    };
  }

  function resizeCanvas(){
    var m = measure();
    var ndpr = Math.min(window.devicePixelRatio || 1, 2);
    if (m.w === W && m.h === H && ndpr === DPR) return;
    W = m.w;
    H = m.h;
    DPR = ndpr;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    buildBgDots();
    draw();
  }

  function roundRect(c, x, y, w, h, r){
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBlock(x, y, w, h, fillA, fillB, label, labelColor, glowColor){
    var r = Math.min(10, Math.min(w, h) * 0.2);
    ctx.save();
    if (glowColor){
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 0;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 7;
    }
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, fillA);
    g.addColorStop(1, fillB);
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // bottom inner shade
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    roundRect(ctx, x + 1, y + h * 0.72, w - 2, h * 0.27, Math.max(0, r - 1));
    ctx.fill();

    // top gloss
    var hl = ctx.createLinearGradient(0, y, 0, y + h * 0.56);
    hl.addColorStop(0, 'rgba(255,255,255,.32)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    roundRect(ctx, x + 1, y + 1, w - 2, h * 0.5, Math.max(0, r - 1));
    ctx.fill();

    // inner edge
    ctx.strokeStyle = 'rgba(255,255,255,.38)';
    ctx.lineWidth = 1;
    roundRect(ctx, x + .5, y + .5, w - 1, h - 1, Math.max(0, r - .5));
    ctx.stroke();

    // glint
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    roundRect(ctx, x + w * 0.16, y + h * 0.14, w * 0.24, Math.max(2, h * 0.06), 2);
    ctx.fill();

    if (label && w >= 16 && h >= 16){
      var fs = Math.max(9, Math.min(22, Math.min(w, h) * 0.36));
      ctx.font = '600 ' + fs + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = labelColor;
      ctx.globalAlpha = .92;
      ctx.fillText(label, x + w / 2, y + h / 2 + fs * 0.04);
    }
    ctx.restore();
  }

  function drawRings(){
    if (!state.rings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < state.rings.length; i++){
      var r = state.rings[i];
      var k = clamp(r.age / r.life, 0, 1);
      var radius = r.maxR * (0.2 + 0.8 * Math.sqrt(k));
      var alpha = (1 - k) * (1 - k);
      ctx.strokeStyle = 'rgba(' + r.color + ',' + (alpha * 0.72).toFixed(3) + ')';
      ctx.lineWidth = 1 + 1.8 * (1 - k);
      ctx.beginPath();
      if (r.type === 'w') ctx.arc(r.x, r.y, radius, -Math.PI * 0.5, Math.PI * 0.5);
      else ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (r.type === 'b'){
        ctx.strokeStyle = 'rgba(' + r.color + ',' + (alpha * 0.38).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius * 0.64, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles(){
    if (!state.fx.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < state.fx.length; i++){
      var p = state.fx[i];
      var k = clamp(p.age / p.life, 0, 1);
      var alpha = (1 - k) * (1 - k);
      var col = 'rgba(' + p.color + ',' + alpha.toFixed(3) + ')';
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(0.8, p.size * 0.85);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, p.size * (1 - k * 0.35)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVelocityArrow(cx, top, v, color, span){
    if (Math.abs(v) < 0.02) return;
    var len = Math.min(span * 0.17, 20 + Math.abs(v) * span * 0.045);
    var y = top - 15;
    var dir = v < 0 ? -1 : 1;
    var x1 = cx;
    var x2 = cx + dir * len;
    ctx.save();
    ctx.globalAlpha = .78;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2 + dir * 1, y);
    ctx.lineTo(x2 - dir * 7, y - 4.5);
    ctx.lineTo(x2 - dir * 7, y + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(){
    if (!ctx || !W || !H || !state.sim) return;
    var sim = state.sim;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1728');
    bg.addColorStop(.55, '#050b15');
    bg.addColorStop(1, '#03060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // soft colored room light
    var l1 = ctx.createRadialGradient(W * .83, H * .16, 0, W * .83, H * .16, Math.max(W, H) * .68);
    l1.addColorStop(0, 'rgba(79,227,208,.08)');
    l1.addColorStop(.5, 'rgba(79,227,208,.025)');
    l1.addColorStop(1, 'rgba(79,227,208,0)');
    ctx.fillStyle = l1;
    ctx.fillRect(0, 0, W, H);
    var l2 = ctx.createRadialGradient(W * .14, H * .78, 0, W * .14, H * .78, Math.max(W, H) * .68);
    l2.addColorStop(0, 'rgba(246,185,104,.075)');
    l2.addColorStop(.55, 'rgba(246,185,104,.018)');
    l2.addColorStop(1, 'rgba(246,185,104,0)');
    ctx.fillStyle = l2;
    ctx.fillRect(0, 0, W, H);

    // dust / micro stars
    for (var di = 0; di < state.bgDots.length; di++){
      var dot = state.bgDots[di];
      ctx.fillStyle = 'rgba(190,220,255,' + dot.a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(W * dot.x, H * dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // pointer light
    if (state.pointer.active){
      var pg = ctx.createRadialGradient(state.pointer.x, state.pointer.y, 0, state.pointer.x, state.pointer.y, 170);
      pg.addColorStop(0, 'rgba(79,227,208,.11)');
      pg.addColorStop(.45, 'rgba(79,227,208,.035)');
      pg.addColorStop(1, 'rgba(79,227,208,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, W, H);
    }

    // speed-space reference rings
    ctx.save();
    ctx.strokeStyle = 'rgba(116,150,192,.075)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 3; i++){
      ctx.beginPath();
      ctx.arc(W * 0.76, H * 0.28, 36 + i * 31, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // vignette
    var vg = ctx.createRadialGradient(W * .5, H * .46, Math.min(W, H) * .26, W * .5, H * .5, Math.max(W, H) * .72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.36)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    var geo = geometry();
    var padL = geo.padL, padR = geo.padR, span = geo.span, floorY = geo.floorY;

    // floor
    var fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, 'rgba(79,227,208,.10)');
    fg.addColorStop(.28, 'rgba(79,227,208,.027)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, floorY, W, H - floorY);

    // perspective floor seams
    ctx.save();
    ctx.strokeStyle = 'rgba(120,155,196,.07)';
    ctx.lineWidth = 1;
    for (var fi = 0; fi < 7; fi++){
      var fx0 = padL + span * (fi + .5) / 7;
      var fx1 = W * .5 + (fx0 - W * .5) * 1.22;
      ctx.beginPath();
      ctx.moveTo(fx0, floorY + 1);
      ctx.lineTo(fx1, H);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(148,176,210,.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL - 1, floorY + .5);
    ctx.lineTo(W - padR, floorY + .5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(79,227,208,.10)';
    ctx.beginPath();
    ctx.moveTo(padL, floorY + 5.5);
    ctx.lineTo(W - padR, floorY + 5.5);
    ctx.stroke();

    // wall
    var wallTop = floorY - H * 0.57;
    var wallGlow = 0;
    if (state.flashType === 'w' && state.flashAt >= 0){
      var wa = performance.now() - state.flashAt;
      if (wa >= 0 && wa < FLASH_MS) wallGlow = 1 - wa / FLASH_MS;
    }
    if (wallGlow > 0){
      var wg = ctx.createLinearGradient(padL - 30, 0, padL + 30, 0);
      wg.addColorStop(0, 'rgba(79,227,208,0)');
      wg.addColorStop(.5, 'rgba(79,227,208,' + (0.34 * wallGlow) + ')');
      wg.addColorStop(1, 'rgba(79,227,208,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(padL - 31, wallTop - 10, 62, floorY - wallTop + 22);
    }
    ctx.save();
    ctx.shadowColor = 'rgba(79,227,208,' + (0.28 + wallGlow * 0.45) + ')';
    ctx.shadowBlur = 14 + wallGlow * 26;
    var wallGrad = ctx.createLinearGradient(padL - 7, 0, padL + 7, 0);
    wallGrad.addColorStop(0, 'rgba(30,58,82,.9)');
    wallGrad.addColorStop(.45, 'rgba(176,216,238,.92)');
    wallGrad.addColorStop(1, 'rgba(49,81,104,.75)');
    ctx.fillStyle = wallGrad;
    roundRect(ctx, padL - 6, wallTop, 11, floorY - wallTop + 2, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(207,248,250,.92)';
    roundRect(ctx, padL - 2, wallTop + 2, 3, floorY - wallTop - 2, 1.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(126,174,201,.7)';
    roundRect(ctx, padL - 14, floorY + 2, 27, 5, 2.5);
    ctx.fill();
    ctx.restore();

    // current positions
    var base = state.base || sim.initial;
    var dt = state.time - base.t;
    var xBig = base.xBig + base.vBig * dt;
    var xSmall = base.xSmall + base.vSmall * dt;

    var halfBigPx = sim.halfBig * span;
    var halfSmallPx = sim.halfSmall * span;
    var sideBig = halfBigPx * 2;
    var sideSmall = halfSmallPx * 2;
    var bigCX = padL + xBig * span;
    var smallCX = padL + xSmall * span;

    // quick squash pulse
    var now = performance.now();
    var pulse = 0;
    if (state.flashAt >= 0){
      var age = now - state.flashAt;
      if (age >= 0 && age < 130) pulse = 1 - age / 130;
    }
    var bigW = sideBig, bigH = sideBig, smallW = sideSmall, smallH = sideSmall;
    if (pulse > 0){
      if (state.flashType === 'b'){
        bigW *= 1 - 0.055 * pulse;
        bigH *= 1 + 0.035 * pulse;
        smallW *= 1 - 0.055 * pulse;
        smallH *= 1 + 0.035 * pulse;
      } else if (state.flashType === 'w'){
        smallW *= 1 - 0.09 * pulse;
        smallH *= 1 + 0.045 * pulse;
      }
    }
    var bigLeft = bigCX - bigW / 2;
    var smallLeft = smallCX - smallW / 2;
    var bigTop = floorY - bigH;
    var smallTop = floorY - smallH;

    // floor glows
    ctx.save();
    var glowS = ctx.createRadialGradient(smallCX, floorY, 0, smallCX, floorY, Math.max(smallW * .9, 26));
    glowS.addColorStop(0, 'rgba(246,185,104,.22)');
    glowS.addColorStop(1, 'rgba(246,185,104,0)');
    ctx.fillStyle = glowS;
    ctx.beginPath();
    ctx.ellipse(smallCX, floorY + 2, Math.max(smallW * .75, 18), 9, 0, 0, Math.PI * 2);
    ctx.fill();
    var glowB = ctx.createRadialGradient(bigCX, floorY, 0, bigCX, floorY, Math.max(bigW * .95, 36));
    glowB.addColorStop(0, 'rgba(79,227,208,.22)');
    glowB.addColorStop(1, 'rgba(79,227,208,0)');
    ctx.fillStyle = glowB;
    ctx.beginPath();
    ctx.ellipse(bigCX, floorY + 2, Math.max(bigW * .78, 24), 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // collision flash, behind the blocks
    if (state.flashType === 'b' && state.flashAt >= 0){
      var ba = now - state.flashAt;
      if (ba >= 0 && ba < FLASH_MS){
        var bt = 1 - ba / FLASH_MS;
        var fx = padL + state.flashXWorld * span;
        var fy = floorY - Math.min(sideBig, sideSmall) * 0.55;
        var rad = 28 + Math.min(sideBig, 90) * 0.5;
        var rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, rad);
        rg.addColorStop(0, 'rgba(255,214,150,' + (0.62 * bt) + ')');
        rg.addColorStop(.35, 'rgba(255,203,126,' + (0.24 * bt) + ')');
        rg.addColorStop(1, 'rgba(255,203,126,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(fx, fy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawRings();

    // velocity arrows (strictly from the momentum/energy solution)
    drawVelocityArrow(bigCX, bigTop, base.vBig, 'rgba(121,246,231,.9)', span);
    drawVelocityArrow(smallCX, smallTop, base.vSmall, 'rgba(255,203,126,.9)', span);

    // blocks
    drawBlock(smallLeft, smallTop, smallW, smallH, '#ffdfa4', '#e9a14a', 'm', '#3b2008', 'rgba(246,185,104,.55)');
    drawBlock(bigLeft, bigTop, bigW, bigH, '#8affef', '#269f9d', 'M', '#04211f', 'rgba(79,227,208,.60)');

    // sparks over the blocks
    drawParticles();

    // floor ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(140,170,205,.16)';
    ctx.lineWidth = 1;
    for (var k = 1; k < 7; k++){
      var tx = padL + (span * k / 7);
      ctx.beginPath();
      ctx.moveTo(tx, floorY + 7);
      ctx.lineTo(tx, floorY + 11);
      ctx.stroke();
    }
    ctx.restore();
  }


  /* ------------------------------------------------------------
     events
     ------------------------------------------------------------ */
  function bindEvents(){
    if (els.ratioBtns){
      els.ratioBtns.addEventListener('click', function(e){
        var btn = e.target.closest ? e.target.closest('.ratio-btn') : null;
        if (!btn) return;
        var n = Number(btn.getAttribute('data-n'));
        var p = PRESETS[n];
        if (p) setRatio(p.ratio, { autoplay: true });
      });
    }
    if (els.ratioApply) els.ratioApply.addEventListener('click', applyCustom);
    if (els.ratioRange){
      els.ratioRange.addEventListener('input', function(){
        var lv = parseFloat(els.ratioRange.value);
        if (isFinite(lv)) setRatio(Math.pow(10, lv), { autoplay: false });
      });
      els.ratioRange.addEventListener('change', function(){
        if (!state.sim) return;
        if (reducedMotion) skipToEnd(); else startPlaying();
      });
    }
    if (els.ratioInput) els.ratioInput.addEventListener('keydown', function(e){
      if (e.key === 'Enter'){ e.preventDefault(); applyCustom(); }
    });
    if (els.playBtn) els.playBtn.addEventListener('click', togglePlay);
    if (canvas){
      canvas.addEventListener('pointerdown', function(e){
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        togglePlay();
      });
      canvas.addEventListener('pointermove', function(e){
        if (e.pointerType === 'touch') return;
        var rect = canvas.getBoundingClientRect();
        state.pointer.x = e.clientX - rect.left;
        state.pointer.y = e.clientY - rect.top;
        state.pointer.active = true;
        if (!state.playing) draw();
      });
      canvas.addEventListener('pointerleave', function(){
        state.pointer.active = false;
        if (!state.playing) draw();
      });
    }
    document.addEventListener('keydown', function(e){
      if (e.code !== 'Space' && e.key !== ' ') return;
      var t = e.target;
      if (t && t.closest && t.closest('input,button,select,textarea,a')) return;
      e.preventDefault();
      togglePlay();
    });
    if (els.resetBtn) els.resetBtn.addEventListener('click', function(){
      resetAnimation();
    });
    if (els.skipBtn) els.skipBtn.addEventListener('click', skipToEnd);
    if (els.deriveLink) els.deriveLink.addEventListener('click', function(){
      var target = document.getElementById('derivation');
      if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    });
    if (els.speedRange){
      els.speedRange.addEventListener('input', function(){
        var v = clamp(parseFloat(els.speedRange.value) / 100, 0.1, 1.5);
        if (isFinite(v)){
          state.speed = v;
          if (els.speedLabel) els.speedLabel.textContent = v.toFixed(2) + '×';
        }
      });
    }

    if (window.ResizeObserver){
      var ro = new ResizeObserver(function(){ resizeCanvas(); });
      ro.observe(stage);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }
  }

  function init(){
    if (els.speedRange) els.speedRange.value = String(Math.round(state.speed * 100));
    if (els.speedLabel) els.speedLabel.textContent = state.speed.toFixed(2) + '×';
    bindEvents();
    resizeCanvas();
    setRatio(100, { autoplay: true });

    // Debug / power-user handle.
    window.BlocksPi = {
      state: state,
      setRatio: setRatio,
      skipToEnd: skipToEnd,
      reset: resetAnimation,
      play: startPlaying,
      pause: pausePlaying,
      buildSimulation: buildSimulation,
      countPrediction: countPrediction
    };
  }

  init();
})();
