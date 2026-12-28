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
    speedLabel: document.getElementById('speedLabel')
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
    lastTs: 0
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
        var nvBig = ((M - m) / (M + m)) * vBig + (2 * m / (M + m)) * vSmall;
        var nvSmall = (2 * M / (M + m)) * vBig + ((m - M) / (M + m)) * vSmall;
        vBig = nvBig;
        vSmall = nvSmall;
        block++;
      }

      events.push({ t: t, type: type, xBig: xBig, xSmall: xSmall, vBig: vBig, vSmall: vSmall });
    }

    var theta = Math.atan(Math.sqrt(1 / ratio));
    var duration = events.length ? events[events.length - 1].t : 0;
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
    if (els.piStatus){
      if (state.finished) els.piStatus.textContent = '计算完成 · ' + state.hits + ' 次碰撞';
      else if (state.playing) els.piStatus.textContent = '运行中 · ' + state.hits + ' 次碰撞';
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
    state.lastTs = 0;
    updateReadouts();
    draw();
  }

  function advanceTo(t){
    var evs = state.sim.events;
    while (state.eventIdx < evs.length && evs[state.eventIdx].t <= t + 1e-12){
      var ev = evs[state.eventIdx];
      state.base = ev;
      state.eventIdx++;
      if (ev.type === 'w') state.wallHits++;
      else state.blockHits++;
      state.hits = state.eventIdx;
      state.flashType = ev.type;
      state.flashAt = performance.now();
      state.flashXWorld = ev.type === 'w' ? 0 : ev.xSmall + state.sim.halfSmall;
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
    advanceTo(state.sim.duration);
    state.finished = true;
    state.time = state.sim.duration;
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

    var target = Math.min(state.time + dt * state.speed, state.sim.duration);
    advanceTo(target);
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

  function drawBlock(x, y, side, fillA, fillB, label, labelColor){
    var r = Math.min(9, side * 0.2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.4)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    var g = ctx.createLinearGradient(0, y, 0, y + side);
    g.addColorStop(0, fillA);
    g.addColorStop(1, fillB);
    ctx.fillStyle = g;
    roundRect(ctx, x, y, side, side, r);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.42)';
    ctx.lineWidth = 1;
    roundRect(ctx, x + .5, y + .5, side - 1, side - 1, Math.max(0, r - .5));
    ctx.stroke();
    // soft upper glow
    var hl = ctx.createLinearGradient(0, y, 0, y + side * 0.5);
    hl.addColorStop(0, 'rgba(255,255,255,.18)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    roundRect(ctx, x + 1, y + 1, side - 2, side * 0.48, Math.max(0, r - 1));
    ctx.fill();
    if (label && side >= 16){
      var fs = Math.max(9, Math.min(22, side * 0.36));
      ctx.font = '600 ' + fs + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = labelColor;
      ctx.globalAlpha = .88;
      ctx.fillText(label, x + side / 2, y + side / 2 + fs * 0.04);
    }
    ctx.restore();
  }

  function draw(){
    if (!ctx || !W || !H || !state.sim) return;
    var sim = state.sim;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#081423');
    bg.addColorStop(.58, '#050b15');
    bg.addColorStop(1, '#03060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // faint speed-space rings in the background
    ctx.save();
    ctx.strokeStyle = 'rgba(116,150,192,.08)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 3; i++){
      ctx.beginPath();
      ctx.arc(W * 0.76, H * 0.28, 36 + i * 31, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    var padL = 30;
    var padR = 18;
    var span = Math.max(1, W - padL - padR);
    var floorY = Math.round(H * 0.79);

    // floor
    var fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, 'rgba(79,227,208,.08)');
    fg.addColorStop(.32, 'rgba(79,227,208,.025)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = 'rgba(148,176,210,.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL - 1, floorY + .5);
    ctx.lineTo(W - padR, floorY + .5);
    ctx.stroke();

    // wall
    var wallTop = floorY - H * 0.56;
    var wallGlow = 0;
    if (state.flashType === 'w' && state.flashAt >= 0){
      var wa = performance.now() - state.flashAt;
      if (wa >= 0 && wa < FLASH_MS) wallGlow = 1 - wa / FLASH_MS;
    }
    if (wallGlow > 0){
      var wg = ctx.createLinearGradient(padL - 25, 0, padL + 25, 0);
      wg.addColorStop(0, 'rgba(79,227,208,0)');
      wg.addColorStop(.5, 'rgba(79,227,208,' + (0.34 * wallGlow) + ')');
      wg.addColorStop(1, 'rgba(79,227,208,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(padL - 26, wallTop, 52, floorY - wallTop);
    }
    ctx.save();
    ctx.shadowColor = 'rgba(79,227,208,' + (0.25 + wallGlow * 0.5) + ')';
    ctx.shadowBlur = 12 + wallGlow * 20;
    ctx.fillStyle = 'rgba(154,196,224,.78)';
    roundRect(ctx, padL - 5, wallTop, 8, floorY - wallTop + 2, 4);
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
    var bigLeft = padL + (xBig - sim.halfBig) * span;
    var smallLeft = padL + (xSmall - sim.halfSmall) * span;
    var bigTop = floorY - sideBig;
    var smallTop = floorY - sideSmall;

    // block collision flash, behind the blocks
    if (state.flashType === 'b' && state.flashAt >= 0){
      var ba = performance.now() - state.flashAt;
      if (ba >= 0 && ba < FLASH_MS){
        var bt = 1 - ba / FLASH_MS;
        var fx = padL + state.flashXWorld * span;
        var fy = floorY - Math.min(sideBig, sideSmall) * 0.55;
        var rad = 22 + Math.min(sideBig, 90) * 0.35;
        var rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, rad);
        rg.addColorStop(0, 'rgba(255,203,126,' + (0.5 * bt) + ')');
        rg.addColorStop(1, 'rgba(255,203,126,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(fx, fy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // small block, then big block
    drawBlock(smallLeft, smallTop, sideSmall, '#ffd690', '#efab58', 'm', '#3b2008');
    drawBlock(bigLeft, bigTop, sideBig, '#79f6e7', '#2bb3aa', 'M', '#04211f');

    // tiny floor ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(140,170,205,.16)';
    ctx.lineWidth = 1;
    for (var k = 1; k < 7; k++){
      var tx = padL + (span * k / 7);
      ctx.beginPath();
      ctx.moveTo(tx, floorY + 1);
      ctx.lineTo(tx, floorY + 5);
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
    if (els.ratioInput) els.ratioInput.addEventListener('keydown', function(e){
      if (e.key === 'Enter'){ e.preventDefault(); applyCustom(); }
    });
    if (els.playBtn) els.playBtn.addEventListener('click', togglePlay);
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
