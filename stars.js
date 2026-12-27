/* SacroMont Observatory — interactive sky map
 * Pure vanilla JS + Canvas 2D. No network requests at runtime.
 * Star/constellation data: see sky-LICENSES.txt; ephemerides: Astronomy Engine (MIT).
 */
(function(){
  "use strict";

  var A = window.Astronomy;
  var DATA = window.SKY_DATA;
  var canvas = document.getElementById('skyCanvas');
  var stage = document.getElementById('skyStage');
  var loadingEl = document.getElementById('skyLoading');
  var ctx = (canvas && canvas.getContext) ? canvas.getContext('2d') : null;

  if (!A || !DATA || !canvas || !stage || !ctx) {
    if (loadingEl) loadingEl.textContent = '星图数据加载失败，请刷新重试';
    return;
  }

  var DEG = Math.PI / 180;
  var RAD = 180 / Math.PI;

  var BODY_DEFS = [
    { id: 'Sun',     zh: '太阳',   en: 'Sun',     type: '恒星', color: '#ffd27a', r: 9.0 },
    { id: 'Moon',    zh: '月亮',   en: 'Moon',    type: '卫星', color: '#dfe7f5', r: 8.0 },
    { id: 'Mercury', zh: '水星',   en: 'Mercury', type: '行星', color: '#c5c1b6', r: 3.2 },
    { id: 'Venus',   zh: '金星',   en: 'Venus',   type: '行星', color: '#f2e2a8', r: 4.6 },
    { id: 'Mars',    zh: '火星',   en: 'Mars',    type: '行星', color: '#ef8a63', r: 4.0 },
    { id: 'Jupiter', zh: '木星',   en: 'Jupiter', type: '行星', color: '#e8d2a5', r: 6.0 },
    { id: 'Saturn',  zh: '土星',   en: 'Saturn',  type: '行星', color: '#e6c887', r: 5.4 },
    { id: 'Uranus',  zh: '天王星', en: 'Uranus',  type: '行星', color: '#9fd8e2', r: 3.6 },
    { id: 'Neptune', zh: '海王星', en: 'Neptune', type: '行星', color: '#7aa3f0', r: 3.6 }
  ];

  var CITIES = [
    { name: '北京',     lat: 39.9042,  lon: 116.4074, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '上海',     lat: 31.2304,  lon: 121.4737, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '广州',     lat: 23.1291,  lon: 113.2644, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '深圳',     lat: 22.5431,  lon: 114.0579, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '成都',     lat: 30.5728,  lon: 104.0668, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '西安',     lat: 34.3416,  lon: 108.9398, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '哈尔滨',   lat: 45.8038,  lon: 126.5350, tz: 'Asia/Shanghai',       group: '中国' },
    { name: '拉萨',     lat: 29.6520,  lon: 91.1721,  tz: 'Asia/Shanghai',       group: '中国' },
    { name: '乌鲁木齐', lat: 43.8256,  lon: 87.6168,  tz: 'Asia/Shanghai',       group: '中国' },
    { name: '香港',     lat: 22.3193,  lon: 114.1694, tz: 'Asia/Hong_Kong',      group: '中国' },
    { name: '台北',     lat: 25.0330,  lon: 121.5654, tz: 'Asia/Taipei',         group: '中国' },
    { name: '东京',     lat: 35.6762,  lon: 139.6503, tz: 'Asia/Tokyo',          group: '世界' },
    { name: '首尔',     lat: 37.5665,  lon: 126.9780, tz: 'Asia/Seoul',          group: '世界' },
    { name: '新加坡',   lat: 1.3521,   lon: 103.8198, tz: 'Asia/Singapore',      group: '世界' },
    { name: '悉尼',     lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney',    group: '世界' },
    { name: '伦敦',     lat: 51.5074,  lon: -0.1278,  tz: 'Europe/London',       group: '世界' },
    { name: '纽约',     lat: 40.7128,  lon: -74.0060, tz: 'America/New_York',    group: '世界' },
    { name: '洛杉矶',   lat: 34.0522,  lon: -118.2437,tz: 'America/Los_Angeles', group: '世界' }
  ];

  var FALLBACK_ZONES = [
    'UTC', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul',
    'Asia/Singapore', 'Asia/Bangkok', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Jerusalem',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow', 'Europe/Athens',
    'Africa/Cairo', 'Africa/Johannesburg', 'Australia/Sydney', 'Australia/Perth',
    'Pacific/Auckland', 'America/New_York', 'America/Chicago', 'America/Denver',
    'America/Los_Angeles', 'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo'
  ];

  var BROWSER_TZ = 'UTC';
  try {
    BROWSER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch (e) {}

  var state = {
    date: new Date(),
    cityIndex: 0,
    custom: false,
    locName: CITIES[0].name,
    lat: CITIES[0].lat,
    lon: CITIES[0].lon,
    tz: CITIES[0].tz,
    centerAlt: 28,
    centerAz: 180,
    fov: 100,
    playing: false,
    speed: 600,
    selected: null,
    showLines: true,
    showCons: true,
    showStarNames: true,
    showBodies: true,
    showHorizon: true,
    showGrid: false,
    minimal: false,
    magLimit: (DATA && typeof DATA.magLimit === 'number') ? DATA.magLimit : 6.0,
    observer: null,
    R: null,
    camera: null,
    bodies: [],
    theme: null,
    sunAlt: -90,
    starAlpha: 1,
    searchResults: []
  };

  function $(id){ return document.getElementById(id); }

  var els = {
    timeIn: $('timeIn'), nowBtn: $('nowBtn'), playBtn: $('playBtn'), speedSel: $('speedSel'), timeNote: $('timeNote'),
    citySel: $('citySel'), geoBtn: $('geoBtn'), customLoc: $('customLoc'), latIn: $('latIn'), lonIn: $('lonIn'),
    tzSel: $('tzSel'), locApply: $('locApply'), locNote: $('locNote'), locStatus: $('locStatus'),
    searchBox: $('searchBox'), searchIn: $('searchIn'), searchResults: $('searchResults'),
    optLines: $('optLines'), optCons: $('optCons'), optStarNames: $('optStarNames'), optBodies: $('optBodies'),
    optHorizon: $('optHorizon'), optGrid: $('optGrid'),
    optMinimal: $('optMinimal'), magRange: $('magRange'), magLabel: $('magLabel'), starCount: $('starCount'),
    viewToggles: $('viewToggles'), visBlock: $('visBlock'), skyApp: $('skyApp'),
    btnReset: $('btnReset'), btnZenith: $('btnZenith'), btnZoomIn: $('btnZoomIn'), btnZoomOut: $('btnZoomOut'),
    infoCard: $('infoCard'), visibleList: $('visibleList'), moonLine: $('moonLine'),
    hudCenter: $('hudCenter'), hudFov: $('hudFov'), hudLst: $('hudLst')
  };

  /* ------------------------------------------------------------
     small helpers
     ------------------------------------------------------------ */
  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
  function normDeg(v){ v = v % 360; return v < 0 ? v + 360 : v; }
  function normHours(v){ v = v % 24; return v < 0 ? v + 24 : v; }
  function pad2(n){ n = Math.floor(n); return (n < 10 ? '0' : '') + n; }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dist(a, b, c, d){ return Math.hypot(a - c, b - d); }

  function raDecVec(raDeg, decDeg){
    var ra = raDeg * DEG, dec = decDeg * DEG, cd = Math.cos(dec);
    return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
  }
  function altAzVec(alt, az){
    var a = alt * DEG, z = az * DEG, ca = Math.cos(a);
    return [ca * Math.cos(z), -ca * Math.sin(z), Math.sin(a)];
  }

  /* ------------------------------------------------------------
     time zones
     ------------------------------------------------------------ */
  var dtfCache = {};
  function tzFormatter(tz){
    if (!dtfCache[tz]){
      dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    }
    return dtfCache[tz];
  }
  function tzParts(date, tz){
    var parts = tzFormatter(tz).formatToParts(date), o = {};
    for (var i = 0; i < parts.length; i++){
      if (parts[i].type !== 'literal') o[parts[i].type] = parts[i].value;
    }
    return {
      year: +o.year, month: +o.month, day: +o.day,
      hour: (+o.hour) % 24, minute: +o.minute, second: +o.second
    };
  }
  function tzOffsetMs(date, tz){
    var s = Math.floor(date.getTime() / 1000) * 1000;
    var p = tzParts(new Date(s), tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - s;
  }
  function localToUtc(y, mo, d, h, mi, tz){
    var target = Date.UTC(y, mo - 1, d, h, mi, 0);
    var off1 = tzOffsetMs(new Date(target), tz);
    var utc = target - off1;
    var off2 = tzOffsetMs(new Date(utc), tz);
    if (off2 !== off1) utc = target - off2;
    return new Date(utc);
  }
  function fmtLocalInput(date, tz){
    var p = tzParts(date, tz);
    return p.year + '-' + pad2(p.month) + '-' + pad2(p.day) + 'T' + pad2(p.hour) + ':' + pad2(p.minute);
  }
  function fmtLocalText(date, tz){
    var p = tzParts(date, tz);
    return p.year + '-' + pad2(p.month) + '-' + pad2(p.day) + ' ' + pad2(p.hour) + ':' + pad2(p.minute);
  }
  function fmtUtc(date){
    return date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }
  function parseTimeInput(value, tz){
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
    var probe = new Date(Date.UTC(y, mo - 1, d, h, mi));
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
    return localToUtc(y, mo, d, h, mi, tz);
  }
  function fmtLST(hours){
    var total = Math.round(hours * 60);
    var h = Math.floor(total / 60) % 24;
    var m = total % 60;
    return pad2(h) + 'h ' + pad2(m) + 'm';
  }

  /* ------------------------------------------------------------
     data preparation
     ------------------------------------------------------------ */
  var minimalSaved = null;
  var stars = [];
  var constellations = [];
  var conByAbbr = {};

  var STAR_COLOR_ANCHORS = [
    [-0.4, [150, 172, 255]],
    [0.0, [194, 209, 255]],
    [0.4, [248, 247, 255]],
    [0.8, [255, 236, 214]],
    [1.2, [255, 208, 166]],
    [1.8, [255, 170, 130]]
  ];
  function starColor(bv){
    var x = (bv == null || isNaN(bv)) ? 0.65 : bv;
    if (x <= STAR_COLOR_ANCHORS[0][0]) {
      var c0 = STAR_COLOR_ANCHORS[0][1];
      return 'rgb(' + c0[0] + ',' + c0[1] + ',' + c0[2] + ')';
    }
    for (var i = 0; i < STAR_COLOR_ANCHORS.length - 1; i++){
      var a = STAR_COLOR_ANCHORS[i], b = STAR_COLOR_ANCHORS[i + 1];
      if (x <= b[0]){
        var t = (x - a[0]) / (b[0] - a[0]);
        var r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * t);
        var g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * t);
        var bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * t);
        return 'rgb(' + r + ',' + g + ',' + bl + ')';
      }
    }
    var c1 = STAR_COLOR_ANCHORS[STAR_COLOR_ANCHORS.length - 1][1];
    return 'rgb(' + c1[0] + ',' + c1[1] + ',' + c1[2] + ')';
  }
  function bvTemp(bv){
    if (bv == null || isNaN(bv)) return null;
    var x = clamp(bv, -0.4, 2.0);
    var t = 4600 * (1 / (0.92 * x + 1.7) + 1 / (0.92 * x + 0.62));
    return Math.round(t / 100) * 100;
  }

  function prepareData(){
    constellations = (DATA.constellations || []).map(function(c){
      var lines = (c.lines || []).map(function(seg){
        return seg.map(function(p){ return raDecVec(p[0], p[1]); });
      });
      var con = {
        id: c.id,
        zh: c.zh || c.name || c.id,
        name: c.name || '',
        rank: c.rank || 9,
        lines: lines,
        labelVec: c.label ? raDecVec(c.label[0], c.label[1]) : null
      };
      conByAbbr[con.id] = con;
      return con;
    });

    stars = (DATA.stars || []).map(function(a){
      var s = {
        ra: a[0], dec: a[1], mag: a[2], bv: a[3], hip: a[4],
        zh: a[5] || '', en: a[6] || '', desig: a[7] || '',
        vec: raDecVec(a[0], a[1]),
        color: starColor(a[3]),
        con: null,
        alt: 0, az: 0, sx: 0, sy: 0, visible: false
      };
      s.zhL = s.zh.toLowerCase();
      s.enL = s.en.toLowerCase();
      s.desigL = s.desig.toLowerCase();
      s.hipS = String(s.hip);
      var parts = s.desig.split(/\s+/);
      var abbr = parts[parts.length - 1];
      if (abbr && conByAbbr[abbr]) s.con = conByAbbr[abbr];
      return s;
    }).sort(function(a, b){ return a.mag - b.mag; });
  }

  function countStars(limit){
    var n = 0;
    for (var i = 0; i < stars.length; i++){
      if (stars[i].mag <= limit) n++;
      else break;
    }
    return n;
  }
  function syncMagUi(){
    var lim = state.magLimit;
    if (els.magRange) els.magRange.value = String(lim);
    if (els.magLabel) els.magLabel.textContent = '≤ ' + Number(lim).toFixed(1) + ' 等';
    if (els.starCount) els.starCount.textContent = '星表中 ' + countStars(lim) + ' 颗（星等 ≤ ' + Number(lim).toFixed(1) + '）';
  }
  function syncViewUi(){
    var pairs = [
      ['optLines', 'showLines'], ['optCons', 'showCons'], ['optStarNames', 'showStarNames'],
      ['optBodies', 'showBodies'], ['optHorizon', 'showHorizon'], ['optGrid', 'showGrid']
    ];
    for (var i = 0; i < pairs.length; i++){
      var el = els[pairs[i][0]];
      if (!el) continue;
      el.checked = !!state[pairs[i][1]];
      el.disabled = state.minimal;
    }
    if (els.optMinimal) els.optMinimal.checked = state.minimal;
    if (els.skyApp) els.skyApp.classList.toggle('minimal', state.minimal);
  }
  function setMinimal(on){
    on = !!on;
    if (on === state.minimal){ syncViewUi(); return; }
    if (on){
      minimalSaved = {
        lines: state.showLines, cons: state.showCons, starNames: state.showStarNames,
        bodies: state.showBodies, horizon: state.showHorizon, grid: state.showGrid,
        magLimit: state.magLimit
      };
      state.minimal = true;
      state.magLimit = Math.min(state.magLimit, 2.0);
      if (state.selected && state.selected.type !== 'star') state.selected = null;
    } else {
      state.minimal = false;
      if (minimalSaved){
        state.showLines = minimalSaved.lines;
        state.showCons = minimalSaved.cons;
        state.showStarNames = minimalSaved.starNames;
        state.showBodies = minimalSaved.bodies;
        state.showHorizon = minimalSaved.horizon;
        state.showGrid = minimalSaved.grid;
        state.magLimit = minimalSaved.magLimit;
        minimalSaved = null;
      }
    }
    syncViewUi();
    syncMagUi();
    render();
    updatePanels();
  }

  /* ------------------------------------------------------------
     sky theme
     ------------------------------------------------------------ */
  var SKY_STOPS = [
    { alt:  20, top: [ 32,  72, 124], bottom: [164, 198, 231], ground: [ 8, 12, 18], star: 0.00 },
    { alt:   0, top: [ 24,  54,  99], bottom: [112, 142, 178], ground: [ 8, 12, 20], star: 0.04 },
    { alt:  -6, top: [ 10,  25,  55], bottom: [ 80,  70,  95], ground: [ 7, 10, 18], star: 0.35 },
    { alt: -12, top: [  5,  12,  28], bottom: [ 20,  32,  60], ground: [ 5,  8, 15], star: 0.75 },
    { alt: -18, top: [  2,   5,  12], bottom: [  7,  15,  31], ground: [ 3,  5, 10], star: 1.00 },
    { alt: -90, top: [  2,   5,  12], bottom: [  7,  15,  31], ground: [ 3,  5, 10], star: 1.00 }
  ];
  function mixArr(a, b, t){
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }
  function skyTheme(sunAlt){
    if (sunAlt >= SKY_STOPS[0].alt) {
      var s0 = SKY_STOPS[0];
      return { top: s0.top, bottom: s0.bottom, ground: s0.ground, star: s0.star };
    }
    for (var i = 0; i < SKY_STOPS.length - 1; i++){
      var a = SKY_STOPS[i], b = SKY_STOPS[i + 1];
      if (sunAlt >= b.alt){
        var t = (sunAlt - a.alt) / (b.alt - a.alt);
        return {
          top: mixArr(a.top, b.top, t),
          bottom: mixArr(a.bottom, b.bottom, t),
          ground: mixArr(a.ground, b.ground, t),
          star: a.star + (b.star - a.star) * t
        };
      }
    }
    return SKY_STOPS[SKY_STOPS.length - 1];
  }
  function rgb(c){ return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  function rgba(c, a){ return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')'; }

  /* ------------------------------------------------------------
     camera and projection
     ------------------------------------------------------------ */
  var W = 0, H = 0, DPR = 1;
  var labels = [];

  function makeCamera(){
    var alt = clamp(state.centerAlt, 5, 89.5) * DEG;
    var az = state.centerAz * DEG;
    var fwd = [Math.cos(alt) * Math.cos(az), -Math.cos(alt) * Math.sin(az), Math.sin(alt)];
    var rx = fwd[1], ry = -fwd[0], rz = 0;
    var rl = Math.hypot(rx, ry);
    if (rl < 1e-7) { rx = 0; ry = -1; rz = 0; rl = 1; }
    rx /= rl; ry /= rl;
    var ux = ry * fwd[2] - rz * fwd[1];
    var uy = rz * fwd[0] - rx * fwd[2];
    var uz = rx * fwd[1] - ry * fwd[0];
    var f = (H / 2) / Math.tan(state.fov * DEG / 2);
    return { fwd: fwd, right: [rx, ry, rz], up: [ux, uy, uz], f: f, tx: 0, ty: 0 };
  }

  function projectComponents(hx, hy, hz, cam){
    var zc = hx * cam.fwd[0] + hy * cam.fwd[1] + hz * cam.fwd[2];
    if (zc <= 0.015) return false;
    var xc = hx * cam.right[0] + hy * cam.right[1] + hz * cam.right[2];
    var yc = hx * cam.up[0] + hy * cam.up[1] + hz * cam.up[2];
    cam.tx = W / 2 + cam.f * xc / zc;
    cam.ty = H / 2 - cam.f * yc / zc;
    return true;
  }

  /* ------------------------------------------------------------
     drawing primitives
     ------------------------------------------------------------ */
  function drawSky(theme){
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(theme.top));
    g.addColorStop(1, rgb(theme.bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawGround(cam, theme){
    var pts = [];
    for (var az = 0; az < 360; az += 2){
      var a = az * DEG;
      if (!projectComponents(Math.cos(a), -Math.sin(a), 0, cam)) continue;
      if (cam.tx < -4000 || cam.tx > W + 4000 || cam.ty < -4000 || cam.ty > H + 4000) continue;
      pts.push({ x: cam.tx, y: cam.ty });
    }
    if (pts.length >= 2){
      var minX = pts[0], maxX = pts[0], minY = pts[0], maxY = pts[0];
      for (var i = 1; i < pts.length; i++){
        if (pts[i].x < minX.x) minX = pts[i];
        if (pts[i].x > maxX.x) maxX = pts[i];
        if (pts[i].y < minY.y) minY = pts[i];
        if (pts[i].y > maxY.y) maxY = pts[i];
      }
      var cands = [minX, maxX, minY, maxY];
      var p1 = pts[0], p2 = pts[1], best = -1;
      for (var a1 = 0; a1 < cands.length; a1++){
        for (var a2 = a1 + 1; a2 < cands.length; a2++){
          var dd = dist(cands[a1].x, cands[a1].y, cands[a2].x, cands[a2].y);
          if (dd > best) { best = dd; p1 = cands[a1]; p2 = cands[a2]; }
        }
      }
      if (best > 5){
        var lx = p2.x - p1.x, ly = p2.y - p1.y, ll = Math.hypot(lx, ly);
        lx /= ll; ly /= ll;
        var nx = -ly, ny = lx;
        if ((W / 2 - p1.x) * nx + (H / 2 - p1.y) * ny > 0){ nx = -nx; ny = -ny; }
        var L = 100000;
        ctx.beginPath();
        ctx.moveTo(p1.x - lx * L, p1.y - ly * L);
        ctx.lineTo(p2.x + lx * L, p2.y + ly * L);
        ctx.lineTo(p2.x + lx * L + nx * L, p2.y + ly * L + ny * L);
        ctx.lineTo(p1.x - lx * L + nx * L, p1.y - ly * L + ny * L);
        ctx.closePath();
        ctx.fillStyle = rgb(theme.ground);
        ctx.fill();
        if (state.showHorizon){
          ctx.beginPath();
          ctx.moveTo(p1.x - lx * L, p1.y - ly * L);
          ctx.lineTo(p2.x + lx * L, p2.y + ly * L);
          ctx.strokeStyle = 'rgba(156,181,219,.32)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // cardinal marks a little above the horizon
    var dirs = [[0, '北 N'], [90, '东 E'], [180, '南 S'], [270, '西 W']];
    ctx.save();
    ctx.font = '10px Consolas, "Microsoft YaHei", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(208,222,242,.72)';
    ctx.shadowColor = 'rgba(0,0,0,.8)';
    ctx.shadowBlur = 3;
    for (var di = 0; di < dirs.length; di++){
      var v = altAzVec(1.6, dirs[di][0]);
      if (!projectComponents(v[0], v[1], v[2], cam)) continue;
      if (cam.tx < 20 || cam.tx > W - 20 || cam.ty < 12 || cam.ty > H - 12) continue;
      ctx.fillText(dirs[di][1], cam.tx, cam.ty);
    }
    ctx.restore();
  }

  function drawGrid(cam, theme){
    if (!state.showGrid) return;
    var alpha = 0.10 + 0.06 * state.starAlpha;
    ctx.save();
    ctx.strokeStyle = 'rgba(120,160,210,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 0.8;
    // altitude circles
    for (var alt = 15; alt <= 75; alt += 15){
      var prev = null;
      ctx.beginPath();
      for (var az = 0; az <= 360; az += 4){
        var v = altAzVec(alt, az);
        if (!projectComponents(v[0], v[1], v[2], cam)){ prev = null; continue; }
        if (prev){ ctx.moveTo(prev.x, prev.y); ctx.lineTo(cam.tx, cam.ty); }
        prev = { x: cam.tx, y: cam.ty };
      }
      ctx.stroke();
    }
    // azimuth meridians
    for (var az2 = 0; az2 < 360; az2 += 30){
      var prev2 = null;
      ctx.beginPath();
      for (var a2 = 0; a2 <= 90; a2 += 3){
        var v2 = altAzVec(a2, az2);
        if (!projectComponents(v2[0], v2[1], v2[2], cam)){ prev2 = null; continue; }
        if (prev2){ ctx.moveTo(prev2.x, prev2.y); ctx.lineTo(cam.tx, cam.ty); }
        prev2 = { x: cam.tx, y: cam.ty };
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawConstellations(m, cam, theme){
    if (!state.showLines || state.starAlpha < 0.06) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(122,158,208,' + (0.27 * state.starAlpha).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var ci = 0; ci < constellations.length; ci++){
      var c = constellations[ci];
      for (var li = 0; li < c.lines.length; li++){
        var seg = c.lines[li], prev = null;
        for (var pi = 0; pi < seg.length; pi++){
          var v = seg[pi];
          var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
          var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
          var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
          if (hz <= 0 || !projectComponents(hx, hy, hz, cam)){ prev = null; continue; }
          if (prev){
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(cam.tx, cam.ty);
          }
          prev = { x: cam.tx, y: cam.ty };
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawStars(cam, theme){
    var alpha = state.starAlpha;
    if (alpha < 0.01) return;
    var zoom = clamp(Math.sqrt(85 / state.fov), 0.85, 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (var i = stars.length - 1; i >= 0; i--){
      var s = stars[i];
      if (s.mag > state.magLimit) continue;
      if (!s.visible || s.alt < 0) continue;
      if (s.sx < -20 || s.sx > W + 20 || s.sy < -20 || s.sy > H + 20) continue;
      var r = (0.55 + (6 - s.mag) * 0.26) * zoom;
      if (r < 0.45) r = 0.45;
      ctx.beginPath();
      ctx.arc(s.sx, s.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMoon(b, cam, sunBody, theme, date){
    var phase = A.MoonPhase(date);
    var frac = (1 - Math.cos(phase * DEG)) / 2;
    var R = b.radius;
    var x = b.sx, y = b.sy;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fillStyle = theme.star > 0.05 ? '#e7edf7' : '#edf1f8';
    ctx.fill();
    // clip to the lunar disk
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.clip();
    // direction toward the Sun on screen
    var ang = -Math.PI / 2;
    if (sunBody){
      var sv = sunBody.vec, mv = b.vec;
      var dot = sv[0] * mv[0] + sv[1] * mv[1] + sv[2] * mv[2];
      var tx = sv[0] - mv[0] * dot, ty = sv[1] - mv[1] * dot, tz = sv[2] - mv[2] * dot;
      var dx = tx * cam.right[0] + ty * cam.right[1] + tz * cam.right[2];
      var dy = tx * cam.up[0] + ty * cam.up[1] + tz * cam.up[2];
      if (Math.hypot(dx, dy) > 0.001) ang = Math.atan2(-dy, dx);
    }
    // unlit side: same-size disk shifted away from the Sun
    var ox = Math.cos(ang + Math.PI) * 2 * R * frac;
    var oy = Math.sin(ang + Math.PI) * 2 * R * frac;
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4,7,13,.94)';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230,238,250,.34)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawBodies(cam, theme, bodies){
    for (var i = 0; i < bodies.length; i++) bodies[i].drawn = false;
    if (!state.showBodies || state.minimal) return;
    var date = state.date;
    var zoom = clamp(Math.sqrt(90 / state.fov), 0.9, 1.8);
    var sunBody = null;
    for (var si = 0; si < bodies.length; si++) if (bodies[si].def.id === 'Sun') sunBody = bodies[si];
    for (var bi = 0; bi < bodies.length; bi++){
      var b = bodies[bi], def = b.def;
      if (!b.visible || b.alt < -0.5) continue;
      var isSun = def.id === 'Sun', isMoon = def.id === 'Moon';
      if (!isSun && !isMoon){
        if (!state.showBodies || state.starAlpha < 0.06) continue;
      }
      b.radius = def.r * zoom;
      var alpha = (isSun || isMoon) ? 1 : Math.min(1, state.starAlpha * 1.3);
      if (alpha < 0.05) continue;
      var x = b.sx, y = b.sy, R = b.radius;
      if (isSun){
        var glow = ctx.createRadialGradient(x, y, 0, x, y, R * 3.2);
        glow.addColorStop(0, 'rgba(255,240,180,.62)');
        glow.addColorStop(0.35, 'rgba(255,206,106,.22)');
        glow.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, R * 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd77c';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, R * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#fff6dc';
        ctx.fill();
      } else if (isMoon){
        drawMoon(b, cam, sunBody, theme, date);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        var g = ctx.createRadialGradient(x, y, 0, x, y, R * 2.4);
        g.addColorStop(0, def.color);
        g.addColorStop(0.35, def.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, R * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, alpha + 0.15);
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = def.color;
        ctx.fill();
        if (def.id === 'Saturn'){
          ctx.strokeStyle = 'rgba(238,215,164,.72)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(x, y, R * 1.95, R * 0.58, -0.35, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      b.drawn = true;
    }
  }

  function tryLabel(text, x, y, font, color, align, force){
    ctx.font = font;
    var m = ctx.measureText(text);
    var size = parseFloat(font) || 11;
    var h = size * 1.25;
    var w = m.width;
    var left = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
    var top = y - h / 2;
    if (!force){
      if (left < 2 || top < 2 || left + w > W - 2 || top + h > H - 2) return false;
      for (var i = 0; i < labels.length; i++){
        var r = labels[i];
        if (left < r.x + r.w + 2 && left + w + 2 > r.x && top < r.y + r.h + 2 && top + h + 2 > r.y) return false;
      }
    }
    labels.push({ x: left, y: top, w: w, h: h });
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    return true;
  }

  function drawLabels(cam, m, theme, bodies){
    labels = [];
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.86)';
    ctx.shadowBlur = 4;

    // bodies
    if (state.showBodies && !state.minimal){
      for (var bi = 0; bi < bodies.length; bi++){
        var b = bodies[bi];
        if (!b.drawn) continue;
        if (state.selected && state.selected.type === 'body' && state.selected.id === b.def.id) continue;
        var label = b.def.zh;
        var font = '11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
        var color = 'rgba(238,245,255,.95)';
        var x = b.sx + b.radius + 6, y = b.sy - b.radius - 5;
        if (!tryLabel(label, x, y, font, color, 'left')){
          tryLabel(label, b.sx + b.radius + 6, b.sy + b.radius + 12, font, color, 'left');
        }
      }
    }

    // constellation names
    if (state.showCons && !state.minimal && state.starAlpha > 0.12){
      var rankLimit = state.fov > 80 ? 2 : 3;
      for (var ci = 0; ci < constellations.length; ci++){
        var c = constellations[ci];
        if (!c.labelVec || c.rank > rankLimit) continue;
        if (state.selected && state.selected.type === 'constellation' && state.selected.obj === c) continue;
        var v = c.labelVec;
        var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
        var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
        var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
        if (hz <= 0) continue;
        if (!projectComponents(hx, hy, hz, cam)) continue;
        if (cam.tx < 14 || cam.tx > W - 14 || cam.ty < 14 || cam.ty > H - 14) continue;
        var cfont = (c.rank === 1 ? 13 : c.rank === 2 ? 11.5 : 10.5) + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
        tryLabel(c.zh, cam.tx, cam.ty, cfont, 'rgba(166,188,224,' + (0.58 * state.starAlpha).toFixed(3) + ')', 'center');
      }
    }

    // bright star names
    if (state.showStarNames && !state.minimal && state.starAlpha > 0.12){
      var limit = Math.min(state.magLimit, state.fov > 85 ? 1.8 : state.fov > 55 ? 2.5 : state.fov > 30 ? 3.6 : 4.8);
      for (var si = 0; si < stars.length; si++){
        var s = stars[si];
        if (s.mag > limit) break;
        if (!s.visible || s.alt <= 0) continue;
        if (state.selected && state.selected.type === 'star' && state.selected.star === s) continue;
        var text = s.zh || s.en;
        if (!text) continue;
        if (s.sx < 6 || s.sx > W - 6 || s.sy < 6 || s.sy > H - 6) continue;
        tryLabel(text, s.sx + 6, s.sy - 6, '11px "Segoe UI", "Microsoft YaHei", sans-serif',
                 'rgba(207,223,246,' + (0.84 * state.starAlpha).toFixed(3) + ')', 'left');
      }
    }

    // selected object label (drawn last, always visible)
    if (state.selected){
      var name = '', px = 0, py = 0, ok = false;
      if (state.selected.type === 'star'){
        var st = state.selected.star;
        if (st && st.visible){
          name = st.zh || st.en || st.desig || ('HIP ' + st.hip);
          px = st.sx; py = st.sy; ok = true;
        }
      } else if (state.selected.type === 'body'){
        var sb = null;
        for (var bj = 0; bj < bodies.length; bj++) if (bodies[bj].def.id === state.selected.id) sb = bodies[bj];
        if (sb && sb.visible && sb.drawn){
          name = sb.def.zh;
          px = sb.sx; py = sb.sy; ok = true;
        }
      } else if (state.selected.type === 'constellation'){
        var sc = state.selected.obj;
        if (sc && sc.labelVec){
          var sv = sc.labelVec;
          var shx = m[0][0] * sv[0] + m[1][0] * sv[1] + m[2][0] * sv[2];
          var shy = m[0][1] * sv[0] + m[1][1] * sv[1] + m[2][1] * sv[2];
          var shz = m[0][2] * sv[0] + m[1][2] * sv[1] + m[2][2] * sv[2];
          if (shz > 0 && projectComponents(shx, shy, shz, cam)){ name = sc.zh; px = cam.tx; py = cam.ty; ok = true; }
        }
      }
      if (ok){
        tryLabel(name, px, py - 16, '12px "Segoe UI", "Microsoft YaHei", sans-serif', 'rgba(223,253,249,.98)', 'center', true);
      }
    }
    ctx.restore();
  }

  function drawSelected(cam, theme, bodies){
    if (!state.selected) return;
    var x = 0, y = 0, r = 0, ok = false;
    if (state.selected.type === 'star'){
      var s = state.selected.star;
      if (s && s.visible){ x = s.sx; y = s.sy; r = 10; ok = true; }
    } else if (state.selected.type === 'body'){
      var b = null;
      for (var i = 0; i < bodies.length; i++) if (bodies[i].def.id === state.selected.id) b = bodies[i];
      if (b && b.visible && b.drawn){ x = b.sx; y = b.sy; r = b.radius + 6; ok = true; }
    } else if (state.selected.type === 'constellation'){
      var c = state.selected.obj;
      if (c && c.labelVec){
        var m = state.R.rot, v = c.labelVec;
        var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
        var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
        var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
        if (hz > 0 && projectComponents(hx, hy, hz, cam)){ x = cam.tx; y = cam.ty; r = 8; ok = true; }
      }
    }
    if (!ok) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(79,227,208,.95)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(79,227,208,.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function updateHud(){
    if (els.hudCenter) els.hudCenter.textContent = '中心 ' + compass8(state.centerAz) + ' ' + Math.round(state.centerAlt) + '°';
    if (els.hudFov) els.hudFov.textContent = '视野 ' + Math.round(state.fov) + '°';
    if (els.hudLst) els.hudLst.textContent = '恒星时 ' + fmtLST(normHours(A.SiderealTime(state.date) + state.lon / 15));
  }

  /* ------------------------------------------------------------
     main render
     ------------------------------------------------------------ */
  function render(){
    if (!W || !H) return;
    var date = state.date;
    var observer = state.observer = new A.Observer(state.lat, state.lon, 0);
    var R = state.R = A.Rotation_EQJ_HOR(date, observer);
    var m = R.rot;
    var cam = state.camera = makeCamera();

    var bodies = [];
    var sunAlt = -90;
    for (var bi = 0; bi < BODY_DEFS.length; bi++){
      var def = BODY_DEFS[bi];
      try {
        var eq = A.Equator(A.Body[def.id], date, observer, true, true);
        var hor = A.Horizon(date, observer, eq.ra, eq.dec, null);
        var b = {
          def: def, ra: eq.ra, dec: eq.dec,
          alt: hor.altitude, az: hor.azimuth,
          sx: 0, sy: 0, radius: 4, visible: false, drawn: false, vec: null
        };
        if (def.id === 'Sun') sunAlt = b.alt;
        bodies.push(b);
      } catch (e) {}
    }
    state.bodies = bodies;
    state.sunAlt = sunAlt;
    var theme = state.theme = skyTheme(sunAlt);
    state.starAlpha = theme.star;

    // stars in horizon coordinates
    for (var si = 0; si < stars.length; si++){
      var s = stars[si], v = s.vec;
      var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
      var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
      var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
      s.alt = Math.asin(clamp(hz, -1, 1)) * RAD;
      s.az = normDeg(Math.atan2(-hy, hx) * RAD);
      s.visible = false;
      if (s.alt > -0.8 && projectComponents(hx, hy, hz, cam)){
        if (cam.tx > -80 && cam.tx < W + 80 && cam.ty > -80 && cam.ty < H + 80){
          s.sx = cam.tx; s.sy = cam.ty; s.visible = true;
        }
      }
    }

    // bodies in screen coordinates
    for (var bj = 0; bj < bodies.length; bj++){
      var b2 = bodies[bj];
      var bv = altAzVec(b2.alt, b2.az);
      b2.vec = bv;
      b2.visible = false;
      if (b2.alt > -1 && projectComponents(bv[0], bv[1], bv[2], cam)){
        b2.sx = cam.tx; b2.sy = cam.ty;
        b2.visible = true;
      }
    }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawSky(theme);
    if (!state.minimal){
      drawGround(cam, theme);
      drawGrid(cam, theme);
      drawConstellations(m, cam, theme);
    }
    drawStars(cam, theme);
    if (!state.minimal) drawBodies(cam, theme, bodies);
    drawLabels(cam, m, theme, bodies);
    drawSelected(cam, theme, bodies);
    updateHud();
    if (loadingEl) loadingEl.classList.add('hide');
  }

  /* ------------------------------------------------------------
     search
     ------------------------------------------------------------ */
  function starTitle(s){
    return s.zh || s.en || s.desig || ('HIP ' + s.hip);
  }
  function starSub(s){
    var bits = ['恒星'];
    if (s.zh && s.en) bits.push(s.en);
    if (s.desig) bits.push(s.desig);
    bits.push('HIP ' + s.hip);
    return bits.join(' · ');
  }
  function bodyTitle(d){ return d.zh; }
  function bodySub(d){ return d.type + ' · ' + d.en; }
  function addMatch(list, q, text, item){
    var t = (text || '').toLowerCase();
    if (!t) return;
    var s = 99;
    if (t === q) s = 0;
    else if (t.indexOf(q) === 0) s = 1;
    else if (t.indexOf(q) > 0) s = 2;
    if (s > 2) return;
    item._score = Math.min(item._score == null ? 99 : item._score, s);
    if (list.indexOf(item) < 0) list.push(item);
  }
  function buildSearchResults(query){
    var q = (query || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    // bodies
    for (var bi = 0; bi < BODY_DEFS.length; bi++){
      var d = BODY_DEFS[bi];
      var item = { type: 'body', id: d.id, title: bodyTitle(d), sub: bodySub(d), _score: 99 };
      addMatch(out, q, d.zh, item);
      addMatch(out, q, d.en, item);
    }
    // constellations
    for (var ci = 0; ci < constellations.length; ci++){
      var c = constellations[ci];
      var citem = { type: 'constellation', obj: c, title: c.zh, sub: '星座 · ' + (c.name || c.id), _score: 99 };
      addMatch(out, q, c.zh, citem);
      addMatch(out, q, c.name, citem);
      addMatch(out, q, c.id, citem);
    }
    // stars
    for (var si = 0; si < stars.length; si++){
      var s = stars[si];
      var hit = false;
      if (s.hipS === q || s.zhL === q || s.enL === q || s.desigL === q) hit = true;
      else if (s.zhL.indexOf(q) === 0 || s.enL.indexOf(q) === 0 || s.desigL.indexOf(q) === 0) hit = true;
      else if (q.length >= 2 && (s.zhL.indexOf(q) > 0 || s.enL.indexOf(q) > 0 || s.desigL.indexOf(q) > 0)) hit = true;
      if (hit){
        var sm = Math.abs(s.mag);
        var score = (s.hipS === q || s.zhL === q || s.enL === q) ? 0 : (s.zhL.indexOf(q) === 0 || s.enL.indexOf(q) === 0) ? 1 : 2;
        out.push({ type: 'star', star: s, title: starTitle(s), sub: starSub(s), _score: score, _mag: sm });
      }
    }
    out.sort(function(a, b){
      var sa = a._score == null ? 9 : a._score, sb = b._score == null ? 9 : b._score;
      if (sa !== sb) return sa - sb;
      var ma = (a.type === 'star') ? a._mag : 0, mb = (b.type === 'star') ? b._mag : 0;
      return ma - mb;
    });
    return out.slice(0, 9);
  }
  function hideSearch(){
    if (els.searchResults) els.searchResults.hidden = true;
    state.searchResults = [];
  }
  function showSearch(){
    var list = state.searchResults;
    if (!list.length){
      els.searchResults.hidden = false;
      els.searchResults.innerHTML = '<div class="sr-empty">没有找到，试试「天狼」「木星」「猎户座」。</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < list.length; i++){
      var r = list[i];
      html += '<button type="button" class="sr-item" data-index="' + i + '">' +
              '<span class="sr-title">' + esc(r.title) + '</span>' +
              '<span class="sr-sub">' + esc(r.sub) + '</span></button>';
    }
    els.searchResults.innerHTML = html;
    els.searchResults.hidden = false;
  }
  function onSearchInput(){
    var q = els.searchIn.value;
    if (!q.trim()){ hideSearch(); return; }
    state.searchResults = buildSearchResults(q);
    showSearch();
  }

  /* ------------------------------------------------------------
     selection and info
     ------------------------------------------------------------ */
  function phaseName(angle){
    // angle from MoonPhase: 0 new, 90 first quarter, 180 full, 270 last quarter
    if (angle < 11.25 || angle >= 348.75) return '新月';
    if (angle < 78.75) return '蛾眉月';
    if (angle < 101.25) return '上弦月';
    if (angle < 168.75) return '盈凸月';
    if (angle < 191.25) return '满月';
    if (angle < 258.75) return '亏凸月';
    if (angle < 281.25) return '下弦月';
    return '残月';
  }
  function fmtRA(deg){
    var total = Math.round(normHours(deg / 15) * 3600);
    total %= 24 * 3600;
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return pad2(h) + 'h ' + pad2(m) + 'm ' + pad2(s) + 's';
  }
  function fmtDec(deg){
    var sign = deg < 0 ? '−' : '+';
    var total = Math.round(Math.abs(deg) * 3600);
    var d = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return sign + d + '° ' + pad2(m) + '′ ' + pad2(s) + '″';
  }
  function compass8(az){
    var names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    return names[Math.round(normDeg(az) / 45) % 8];
  }
  function altText(alt){
    return alt.toFixed(1) + '°' + (alt < 0 ? '（地平线下）' : '');
  }
  function kv(label, value){
    return '<div><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }
  function infoTitle(title, en, clear){
    return '<div class="info-title">' + esc(title) +
      (en ? '<span class="en">' + esc(en) + '</span>' : '') +
      (clear ? '<button type="button" class="clear-btn" data-clear>清除</button>' : '') + '</div>';
  }
  function infoStar(s){
    var en = (s.zh && s.en) ? s.en : '';
    var title = starTitle(s);
    var sub = '恒星';
    if (s.desig) sub += ' · ' + s.desig;
    sub += ' · HIP ' + s.hip;
    var temp = bvTemp(s.bv);
    var rows = '';
    rows += kv('星等', s.mag.toFixed(2));
    rows += kv('B−V', s.bv == null ? '—' : s.bv.toFixed(2));
    if (temp) rows += kv('表面温度（估）', '约 ' + temp.toLocaleString('en-US') + ' K');
    rows += kv('所属星座', s.con ? s.con.zh : '—');
    rows += kv('赤经 J2000', fmtRA(s.ra));
    rows += kv('赤纬 J2000', fmtDec(s.dec));
    rows += kv('高度角', altText(s.alt));
    rows += kv('方位角', normDeg(s.az).toFixed(1) + '°');
    return infoTitle(title, en, true) +
      '<div class="info-sub">' + esc(sub) + '</div>' +
      '<div class="kv">' + rows + '</div>' +
      '<p class="info-note">星等越小越亮；B−V 越大，表面温度通常越低。恒星位置使用 J2000 坐标，随地球自转投影到当前地平坐标。</p>';
  }
  function infoBody(def, b){
    var ill = null, phaseAngle = null;
    if (def.id !== 'Sun'){
      try { ill = A.Illumination(A.Body[def.id], state.date); } catch (e) {}
    }
    if (def.id === 'Moon'){
      try { phaseAngle = A.MoonPhase(state.date); } catch (e) {}
    }
    var rows = '';
    if (ill){
      rows += kv('视星等', ill.mag.toFixed(2));
      if (def.id === 'Moon'){
        rows += kv('月相', phaseName(phaseAngle) + ' · ' + Math.round(ill.phase_fraction * 100) + '%');
      } else {
        rows += kv('相位', Math.round(ill.phase_fraction * 100) + '%');
      }
    } else if (def.id === 'Sun'){
      rows += kv('视星等', '−26.7');
    }
    rows += kv('赤经（当日）', fmtRA(b.ra));
    rows += kv('赤纬（当日）', fmtDec(b.dec));
    rows += kv('高度角', altText(b.alt));
    rows += kv('方位角', normDeg(b.az).toFixed(1) + '°');
    var note = '位置按所选时刻与地点在地球上实时计算。';
    if (def.id === 'Sun') note = '不要用肉眼直视太阳。滤光片也要使用专业的太阳观测滤镜。';
    else if (def.id === 'Moon') note = '月相按太阳照亮月球的比例显示；图中亮面朝向太阳方向。';
    else if (def.id === 'Uranus' || def.id === 'Neptune') note = '这颗行星较暗，需要双筒望远镜或小型望远镜才能看到。';
    return infoTitle(def.zh, def.en, true) +
      '<div class="info-sub">' + esc(def.type + ' · ' + def.en) + '</div>' +
      '<div class="kv">' + rows + '</div>' +
      '<p class="info-note">' + esc(note) + '</p>';
  }
  function infoConstellation(c){
    return infoTitle(c.zh, c.name || '', true) +
      '<div class="info-sub">星座 · ' + esc(c.name || c.id) + ' · ' + esc(c.id) + '</div>' +
      '<p class="info-note">国际天文学联合会（IAU）88 个现代星座之一。星图只画出主要连线，实际星座边界并不只有这些线。</p>';
  }
  function updateInfo(){
    if (!els.infoCard) return;
    var sel = state.selected;
    if (!sel){
      els.infoCard.innerHTML = state.minimal
        ? '<div class="info-empty"><b>极简模式</b><br>' + (state.starAlpha < 0.06 ? '现在是白天，星星被阳光盖住了。把时间调到夜晚再看极简星空。' : '只显示亮星。点击一颗星查看信息，或使用上方搜索。') + '</div>'
        : '<div class="info-empty"><b>点选一个天体</b><br>点击天图上的恒星、行星或月亮，或使用上方搜索；右侧“此刻地平线上”也可以直接选择。</div>';
      return;
    }
    if (sel.type === 'star'){
      els.infoCard.innerHTML = infoStar(sel.star);
      return;
    }
    if (sel.type === 'body'){
      var b = null;
      for (var i = 0; i < state.bodies.length; i++) if (state.bodies[i].def.id === sel.id) b = state.bodies[i];
      if (b) els.infoCard.innerHTML = infoBody(b.def, b);
      else els.infoCard.innerHTML = '<div class="info-empty">这个天体暂时无法计算。</div>';
      return;
    }
    if (sel.type === 'constellation'){
      els.infoCard.innerHTML = infoConstellation(sel.obj);
      return;
    }
  }
  function updateVisibleList(){
    if (!els.visibleList) return;
    var list = state.bodies.filter(function(b){ return b.alt > 0; }).sort(function(a, b){ return b.alt - a.alt; });
    if (!list.length){
      els.visibleList.innerHTML = '<span class="vis-empty">此刻地平线上没有显眼的行星、月亮或太阳。</span>';
      return;
    }
    var html = '';
    for (var i = 0; i < list.length; i++){
      var b = list[i];
      var cls = 'vis-chip' + (state.selected && state.selected.type === 'body' && state.selected.id === b.def.id ? ' on' : '');
      html += '<button type="button" class="' + cls + '" data-body="' + esc(b.def.id) + '">' +
              esc(b.def.zh) + ' <span>' + Math.round(b.alt) + '°</span></button>';
    }
    els.visibleList.innerHTML = html;
  }
  function updateMoonLine(){
    if (!els.moonLine) return;
    try {
      var angle = A.MoonPhase(state.date);
      var ill = A.Illumination(A.Body.Moon, state.date);
      els.moonLine.textContent = '月相：' + phaseName(angle) + ' · ' + Math.round(ill.phase_fraction * 100) + '%';
    } catch (e) {
      els.moonLine.textContent = '';
    }
  }
  function updatePanels(){
    updateInfo();
    updateVisibleList();
    updateMoonLine();
  }

  function clearSelected(){
    if (!state.selected) return;
    state.selected = null;
    render();
    updatePanels();
  }

  function starHor(s){
    if (!state.R) return { alt: 0, az: 0 };
    var m = state.R.rot, v = s.vec;
    var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
    var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
    var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
    return { alt: Math.asin(clamp(hz, -1, 1)) * RAD, az: normDeg(Math.atan2(-hy, hx) * RAD) };
  }
  function centerOn(alt, az, maxFov){
    state.centerAlt = clamp(alt, 5, 89.5);
    state.centerAz = normDeg(az);
    if (maxFov) state.fov = Math.min(state.fov, maxFov);
  }
  function focusStar(s){
    if (!s) return;
    if (!state.R) render();
    if (s.mag > state.magLimit){
      state.magLimit = Math.min(6, Math.ceil((s.mag + 0.05) * 10) / 10);
      syncMagUi();
    }
    var p = starHor(s);
    centerOn(p.alt, p.az, 55);
    state.selected = { type: 'star', star: s };
    render();
    updatePanels();
  }
  function focusBody(id){
    var b = null;
    for (var i = 0; i < state.bodies.length; i++) if (state.bodies[i].def.id === id) b = state.bodies[i];
    if (!b) return;
    centerOn(b.alt, b.az, 55);
    state.selected = { type: 'body', id: id };
    render();
    updatePanels();
  }
  function focusConstellation(c){
    if (!c) return;
    if (!state.R) render();
    if (c.labelVec){
      var m = state.R.rot, v = c.labelVec;
      var hx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
      var hy = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
      var hz = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
      var alt = Math.asin(clamp(hz, -1, 1)) * RAD;
      var az = normDeg(Math.atan2(-hy, hx) * RAD);
      centerOn(alt, az, 70);
    }
    state.selected = { type: 'constellation', obj: c };
    render();
    updatePanels();
  }

  function handleCanvasClick(clientX, clientY){
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left, y = clientY - rect.top;
    var bestBody = null, bestBodyD = 1e9;
    if (state.showBodies){
      for (var i = 0; i < state.bodies.length; i++){
        var b = state.bodies[i];
        if (!b.drawn) continue;
        var d = dist(x, y, b.sx, b.sy);
        if (d < b.radius + 9 && d < bestBodyD){ bestBodyD = d; bestBody = b; }
      }
    }
    if (bestBody){
      state.selected = { type: 'body', id: bestBody.def.id };
      render();
      updatePanels();
      return;
    }
    if (state.starAlpha > 0.08){
      var bestStar = null, bestStarD = 1e9;
      for (var j = 0; j < stars.length; j++){
        var s = stars[j];
        if (!s.visible || s.alt <= 0) continue;
        var sd = dist(x, y, s.sx, s.sy);
        if (sd < 9 && sd < bestStarD){ bestStarD = sd; bestStar = s; }
      }
      if (bestStar){
        state.selected = { type: 'star', star: bestStar };
        render();
        updatePanels();
        return;
      }
    }
    if (state.selected){
      state.selected = null;
      render();
      updatePanels();
    }
  }

  /* ------------------------------------------------------------
     location / time UI
     ------------------------------------------------------------ */
  function populateCities(){
    if (!els.citySel) return;
    var html = '', currentGroup = '';
    for (var i = 0; i < CITIES.length; i++){
      var c = CITIES[i];
      if (c.group !== currentGroup){
        if (currentGroup) html += '</optgroup>';
        html += '<optgroup label="' + (c.group === '中国' ? '中国' : '世界') + '">';
        currentGroup = c.group;
      }
      html += '<option value="' + i + '">' + esc(c.name) + '</option>';
    }
    if (currentGroup) html += '</optgroup>';
    html += '<option value="custom">自定义坐标…</option>';
    els.citySel.innerHTML = html;
  }
  function populateTimezones(){
    if (!els.tzSel) return;
    var zones = [];
    try {
      if (Intl.supportedValuesOf) zones = Intl.supportedValuesOf('timeZone').slice();
    } catch (e) {}
    if (!zones.length) zones = FALLBACK_ZONES.slice();
    if (BROWSER_TZ && zones.indexOf(BROWSER_TZ) < 0) zones.unshift(BROWSER_TZ);
    if (zones.indexOf('UTC') < 0) zones.push('UTC');
    var uniq = [], seen = {};
    for (var i = 0; i < zones.length; i++){
      if (!seen[zones[i]]) { seen[zones[i]] = 1; uniq.push(zones[i]); }
    }
    var html = '';
    for (var j = 0; j < uniq.length; j++){
      html += '<option value="' + esc(uniq[j]) + '">' + esc(uniq[j]) + '</option>';
    }
    els.tzSel.innerHTML = html;
  }
  function fmtLat(v){ return Math.abs(v).toFixed(2) + '°' + (v < 0 ? 'S' : 'N'); }
  function fmtLon(v){ return Math.abs(v).toFixed(2) + '°' + (v < 0 ? 'W' : 'E'); }
  function syncLocationUi(){
    if (!els.citySel) return;
    els.citySel.value = state.custom ? 'custom' : String(state.cityIndex);
    if (els.customLoc) els.customLoc.hidden = !state.custom;
    if (els.latIn) els.latIn.value = state.lat.toFixed(4);
    if (els.lonIn) els.lonIn.value = state.lon.toFixed(4);
    if (els.tzSel) els.tzSel.value = state.tz;
    if (els.locNote) els.locNote.textContent = state.locName + ' · ' + fmtLat(state.lat) + ' ' + fmtLon(state.lon) + ' · ' + state.tz;
  }
  function syncTimeUi(){
    if (els.timeIn) els.timeIn.value = fmtLocalInput(state.date, state.tz);
    if (els.timeNote) els.timeNote.textContent = '当地时间 ' + fmtLocalText(state.date, state.tz) + '（' + state.tz + '） · ' + fmtUtc(state.date);
  }
  function setStatus(text){
    if (els.locStatus) els.locStatus.textContent = text || '';
  }
  function setCity(index){
    var c = CITIES[index];
    if (!c) return;
    state.custom = false;
    state.cityIndex = index;
    state.lat = c.lat; state.lon = c.lon; state.tz = c.tz; state.locName = c.name;
    syncLocationUi();
    syncTimeUi();
    render();
    updatePanels();
  }
  function applyCustomLocation(){
    var lat = parseFloat(els.latIn.value), lon = parseFloat(els.lonIn.value);
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180){
      setStatus('请输入有效纬度（−90…90）和经度（−180…180）。');
      return;
    }
    var tz = els.tzSel.value || BROWSER_TZ || 'UTC';
    state.custom = true;
    state.cityIndex = -1;
    state.lat = lat; state.lon = lon; state.tz = tz; state.locName = '自定义坐标';
    setStatus('');
    syncLocationUi();
    syncTimeUi();
    render();
    updatePanels();
  }
  function locate(silent){
    if (!navigator.geolocation){
      if (!silent) setStatus('这个浏览器不支持定位，请手动输入坐标。');
      return;
    }
    if (!silent){
      if (els.geoBtn){ els.geoBtn.disabled = true; els.geoBtn.textContent = '定位中…'; }
      setStatus('正在请求定位…');
    }
    navigator.geolocation.getCurrentPosition(function(pos){
      if (els.geoBtn){ els.geoBtn.disabled = false; els.geoBtn.textContent = '我的位置'; }
      state.custom = true;
      state.cityIndex = -1;
      state.lat = pos.coords.latitude;
      state.lon = pos.coords.longitude;
      state.tz = BROWSER_TZ || 'UTC';
      state.locName = '我的位置';
      setStatus(silent ? '' : '已使用当前位置');
      syncLocationUi();
      syncTimeUi();
      render();
      updatePanels();
    }, function(err){
      if (els.geoBtn){ els.geoBtn.disabled = false; els.geoBtn.textContent = '我的位置'; }
      if (!silent) setStatus('定位失败：' + ((err && err.message) ? err.message : '请检查浏览器权限'));
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  }
  function maybeLocate(){
    if (!navigator.permissions || !navigator.permissions.query) return;
    try {
      navigator.permissions.query({ name: 'geolocation' }).then(function(p){
        if (p && p.state === 'granted') locate(true);
      }).catch(function(){});
    } catch (e) {}
  }

  /* ------------------------------------------------------------
     playback
     ------------------------------------------------------------ */
  var rafId = 0, lastTick = 0, lastRenderTick = 0, lastUiTick = 0;
  function updatePlayBtn(){
    if (els.playBtn) els.playBtn.textContent = state.playing ? '⏸ 暂停' : '▶ 播放';
  }
  function setPlaying(on){
    on = !!on;
    if (state.playing === on){ updatePlayBtn(); return; }
    state.playing = on;
    updatePlayBtn();
    if (on){
      lastTick = 0; lastRenderTick = 0; lastUiTick = 0;
      rafId = requestAnimationFrame(tick);
    } else {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      syncTimeUi();
      updatePanels();
    }
  }
  function tick(ts){
    if (!state.playing){ rafId = 0; return; }
    if (!lastTick){ lastTick = ts; lastRenderTick = ts; lastUiTick = ts; }
    var dt = Math.min(100, ts - lastTick);
    lastTick = ts;
    if (dt > 0) state.date = new Date(state.date.getTime() + dt * state.speed);
    if (ts - lastRenderTick >= 32){ render(); lastRenderTick = ts; }
    if (ts - lastUiTick >= 250){ syncTimeUi(); updatePanels(); lastUiTick = ts; }
    rafId = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------
     canvas interaction
     ------------------------------------------------------------ */
  var pointers = new Map();
  var drag = null;
  var pinch = null;

  function panView(dx, dy){
    var basis = makeCamera();
    var ang = (state.fov * DEG) / H;
    var f = basis.fwd, r = basis.right, u = basis.up;
    var nx = f[0] - r[0] * dx * ang + u[0] * dy * ang;
    var ny = f[1] - r[1] * dx * ang + u[1] * dy * ang;
    var nz = f[2] - r[2] * dx * ang + u[2] * dy * ang;
    var len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    state.centerAlt = clamp(Math.asin(clamp(nz, -1, 1)) * RAD, 5, 89.5);
    state.centerAz = normDeg(Math.atan2(-ny, nx) * RAD);
    render();
  }
  function endPointer(e){
    if (!pointers.has(e.pointerId)) return;
    var wasSingle = pointers.size === 1;
    var d = (drag && drag.id === e.pointerId) ? drag : null;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0){
      if (d && wasSingle && !d.moved && Date.now() - d.t < 650){
        handleCanvasClick(e.clientX, e.clientY);
      }
      drag = null;
    } else if (pointers.size === 1){
      var ent = Array.from(pointers.entries())[0];
      drag = { id: ent[0], x: ent[1].x, y: ent[1].y, startX: ent[1].x, startY: ent[1].y, moved: true, t: Date.now() };
    }
  }

  function bindEvents(){
    if (els.timeIn) els.timeIn.addEventListener('change', function(){
      var d = parseTimeInput(els.timeIn.value, state.tz);
      if (!d){ syncTimeUi(); return; }
      if (state.playing) setPlaying(false);
      state.date = d;
      syncTimeUi();
      render();
      updatePanels();
    });
    if (els.nowBtn) els.nowBtn.addEventListener('click', function(){
      if (state.playing) setPlaying(false);
      state.date = new Date();
      syncTimeUi();
      render();
      updatePanels();
    });
    if (els.playBtn) els.playBtn.addEventListener('click', function(){ setPlaying(!state.playing); });
    if (els.optMinimal) els.optMinimal.addEventListener('change', function(){ setMinimal(this.checked); });
    if (els.magRange) els.magRange.addEventListener('input', function(){
      state.magLimit = clamp(parseFloat(this.value), -1, 6);
      syncMagUi();
      render();
    });
    if (els.speedSel) els.speedSel.addEventListener('change', function(){
      var v = parseFloat(els.speedSel.value);
      if (isFinite(v) && v > 0) state.speed = v;
    });

    if (els.citySel) els.citySel.addEventListener('change', function(){
      var v = els.citySel.value;
      if (v === 'custom'){
        state.custom = true;
        state.cityIndex = -1;
        state.locName = '自定义坐标';
        syncLocationUi();
      } else {
        setCity(parseInt(v, 10));
      }
    });
    if (els.locApply) els.locApply.addEventListener('click', applyCustomLocation);
    if (els.latIn) els.latIn.addEventListener('change', applyCustomLocation);
    if (els.lonIn) els.lonIn.addEventListener('change', applyCustomLocation);
    if (els.tzSel) els.tzSel.addEventListener('change', function(){
      if (state.custom) applyCustomLocation();
    });
    if (els.geoBtn) els.geoBtn.addEventListener('click', function(){ locate(false); });

    if (els.searchIn){
      els.searchIn.addEventListener('input', onSearchInput);
      els.searchIn.addEventListener('focus', function(){ if (els.searchIn.value.trim()) onSearchInput(); });
      els.searchIn.addEventListener('keydown', function(e){
        if (e.key === 'Enter'){
          if (state.searchResults.length){ e.preventDefault(); selectSearchResult(0); }
        } else if (e.key === 'Escape'){
          hideSearch();
        }
      });
    }
    if (els.searchResults){
      els.searchResults.addEventListener('click', function(e){
        var btn = e.target.closest ? e.target.closest('[data-index]') : null;
        if (!btn) return;
        var idx = parseInt(btn.getAttribute('data-index'), 10);
        if (isFinite(idx)) selectSearchResult(idx);
      });
    }
    document.addEventListener('click', function(e){
      if (els.searchBox && els.searchBox.contains(e.target)) return;
      if (els.searchResults && !els.searchResults.hidden) hideSearch();
    });

    var toggles = [
      ['optLines', 'showLines'], ['optCons', 'showCons'], ['optStarNames', 'showStarNames'],
      ['optBodies', 'showBodies'], ['optHorizon', 'showHorizon'], ['optGrid', 'showGrid']
    ];
    for (var i = 0; i < toggles.length; i++){
      (function(pair){
        var el = els[pair[0]];
        if (!el) return;
        el.checked = !!state[pair[1]];
        el.addEventListener('change', function(){
          state[pair[1]] = !!el.checked;
          render();
        });
      })(toggles[i]);
    }

    if (els.btnReset) els.btnReset.addEventListener('click', function(){
      state.centerAlt = 28; state.centerAz = 180; state.fov = 100;
      render();
    });
    if (els.btnZenith) els.btnZenith.addEventListener('click', function(){
      state.centerAlt = 89; state.fov = Math.min(state.fov, 85);
      render();
    });
    if (els.btnZoomIn) els.btnZoomIn.addEventListener('click', function(){
      state.fov = clamp(state.fov * 0.82, 15, 120); render();
    });
    if (els.btnZoomOut) els.btnZoomOut.addEventListener('click', function(){
      state.fov = clamp(state.fov / 0.82, 15, 120); render();
    });

    if (els.infoCard) els.infoCard.addEventListener('click', function(e){
      if (e.target.closest && e.target.closest('[data-clear]')) clearSelected();
    });
    if (els.visibleList) els.visibleList.addEventListener('click', function(e){
      var btn = e.target.closest ? e.target.closest('[data-body]') : null;
      if (btn) focusBody(btn.getAttribute('data-body'));
    });

    var demoBtns = document.querySelectorAll('[data-demo]');
    for (var di = 0; di < demoBtns.length; di++){
      (function(btn){
        btn.addEventListener('click', function(){
          var mode = btn.getAttribute('data-demo');
          if (state.playing) setPlaying(false);
          if (mode === 'beijing-now'){
            setCity(0);
            state.date = new Date();
            syncTimeUi(); render(); updatePanels();
          } else if (mode === 'sydney'){
            var idx = -1;
            for (var ci = 0; ci < CITIES.length; ci++) if (CITIES[ci].name === '悉尼') idx = ci;
            if (idx >= 0) setCity(idx);
          } else if (mode === 'winter' || mode === 'summer'){
            var year = tzParts(state.date, state.tz).year;
            var month = mode === 'winter' ? 12 : 6;
            state.date = localToUtc(year, month, 21, 21, 0, state.tz);
            syncTimeUi(); render(); updatePanels();
          }
        });
      })(demoBtns[di]);
    }

    canvas.addEventListener('pointerdown', function(e){
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1){
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, t: Date.now() };
        pinch = null;
      } else if (pointers.size === 2){
        var arr = Array.from(pointers.values());
        pinch = { dist: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y), fov: state.fov };
        if (drag) drag.moved = true;
      }
    });
    canvas.addEventListener('pointermove', function(e){
      if (!pointers.has(e.pointerId)) return;
      e.preventDefault();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2 && pinch){
        var arr = Array.from(pointers.values());
        var d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        if (d > 1){
          state.fov = clamp(pinch.fov * pinch.dist / d, 15, 120);
          render();
        }
      } else if (pointers.size === 1 && drag && drag.id === e.pointerId){
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.5){
          if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) drag.moved = true;
          panView(dx, dy);
          drag.x = e.clientX; drag.y = e.clientY;
        }
      }
    });
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function(e){
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) drag = null;
    });
    canvas.addEventListener('wheel', function(e){
      e.preventDefault();
      var k = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      state.fov = clamp(state.fov * Math.exp(k * 0.0012), 15, 120);
      render();
    }, { passive: false });

    document.addEventListener('visibilitychange', function(){
      if (document.hidden){
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      } else if (state.playing){
        lastTick = 0; lastRenderTick = 0; lastUiTick = 0;
        rafId = requestAnimationFrame(tick);
      }
    });
    window.addEventListener('resize', resizeCanvas);
    if (window.ResizeObserver){
      try { new ResizeObserver(resizeCanvas).observe(stage); } catch (e) {}
    }
  }

  function selectSearchResult(index){
    var r = state.searchResults[index];
    if (!r) return;
    hideSearch();
    if (r.type === 'star') focusStar(r.star);
    else if (r.type === 'body') focusBody(r.id);
    else if (r.type === 'constellation') focusConstellation(r.obj);
  }

  /* ------------------------------------------------------------
     resize and init
     ------------------------------------------------------------ */
  function resizeCanvas(){
    var rect = stage.getBoundingClientRect();
    var nw = Math.max(1, Math.round(rect.width));
    var nh = Math.max(1, Math.round(rect.height));
    var ndpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nw === W && nh === H && ndpr === DPR) return;
    W = nw; H = nh; DPR = ndpr;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    render();
  }

  function init(){
    prepareData();
    populateCities();
    populateTimezones();
    syncLocationUi();
    syncTimeUi();
    syncViewUi();
    syncMagUi();
    if (els.speedSel) els.speedSel.value = String(state.speed);
    updatePlayBtn();
    bindEvents();
    resizeCanvas();
    render();
    updatePanels();
    removeHashIfJunk();
    maybeLocate();
  }
  function removeHashIfJunk(){ /* reserved */ }

  try {
    init();
  } catch (err) {
    console.error(err);
    if (loadingEl) loadingEl.textContent = '星图初始化失败，请刷新重试';
  }

  // small public handle for debugging / power users
  window.SkyApp = {
    state: state,
    render: render,
    updatePanels: updatePanels,
    focusStar: focusStar,
    focusBody: focusBody,
    focusConstellation: focusConstellation,
    setCity: setCity,
    setMinimal: setMinimal,
    setMagLimit: function(v){ state.magLimit = clamp(parseFloat(v), -1, 6); syncMagUi(); render(); }
  };
})();
