/* ===========================================================================
   random-stage.js —— 「随机抽选」大屏舞台（站点版 / 单文件版共用）
   ---------------------------------------------------------------------------
   用法：
     PickStage.mount({ root:'#pickStage', names:[...] })

   它负责三件事：
     ① 抽签规则：crypto.getRandomValues + 拒绝采样；抽 n 人用 Fisher–Yates；
        「不重复」把抽过的人排除，记录在 localStorage['pick.drawn']（按 key 可换）
     ② 舞台：光束 / 极光 / 粒子 / 冲击波 / 逐字揭晓（DOM 与动画都在 random-stage.css）
     ③ 大屏操作：全屏、空格抽、F 全屏、R 重置、手机底部大按钮

   名单不在这里读：站点版自己 fetch roster.json，单文件版把名单内嵌后作为
   opts.names 传进来。所以这个文件里没有任何网络请求，离线也能跑。

   演示/截图可以传 opts.preview = { mode:'idle'|'rolling'|'reveal', names:[...] }
   （只在本地截图脚本里用，正常页面不用）。
   =========================================================================== */
(function (global) {
  'use strict';

  if (global.PickStage) return;

  var DEFAULT_HINT = '按下方按钮，或敲空格键';
  var DRAW_MS = 1250;

  var reduceMotion = !!(global.matchMedia &&
    global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------ 抽签规则 */
  /* 拒绝采样：直接 % n 会让小余数偏多，这里把最后一段截掉重取。 */
  function randInt(n) {
    if (n <= 1) return 0;
    var c = global.crypto || global.msCrypto;
    if (c && c.getRandomValues) {
      var buf = new Uint32Array(1);
      var max = Math.floor(4294967296 / n) * n;
      var v = 0;
      do { c.getRandomValues(buf); v = buf[0]; } while (v >= max);
      return v % n;
    }
    return Math.floor(Math.random() * n);
  }

  /* Fisher–Yates 取前 k 个，天然不重复。 */
  function sample(arr, k) {
    var pool = arr.slice();
    var take = Math.min(k, pool.length);
    for (var i = 0; i < take; i++) {
      var j = i + randInt(pool.length - i);
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, take);
  }

  function readDrawn(key) {
    try {
      var raw = global.localStorage.getItem(key);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (n) { return typeof n === 'string'; }) : [];
    } catch (e) { return []; }
  }

  function saveDrawn(key, arr) {
    try { global.localStorage.setItem(key, JSON.stringify(arr)); } catch (e) { /* 满了就算了 */ }
  }

  /* ------------------------------------------------------------ 舞台 DOM */
  var ART =
    '<svg class="art" viewBox="0 0 220 200" role="img" aria-label="签筒与签">' +
      '<ellipse cx="110" cy="188" rx="56" ry="7.5" fill="currentColor" opacity=".16"/>' +
      '<g stroke="currentColor" stroke-width="2.8" stroke-linecap="round" fill="none" opacity=".6">' +
        '<path d="M88 80 78 34"/><path d="M100 78 96 24"/>' +
        '<path d="M120 78 126 27"/><path d="M132 80 146 38"/>' +
      '</g>' +
      '<g stroke="var(--ps-gold)" stroke-width="4" stroke-linecap="round" fill="none" opacity=".92">' +
        '<path d="M77.4 39.6 78.6 33.4"/><path d="M95.2 29.6 96.4 23.4"/>' +
        '<path d="M125.4 32.6 126.6 26.4"/><path d="M144.2 43.4 146.2 37.2"/>' +
      '</g>' +
      '<path d="M68 78h84v88a12 12 0 0 1-12 12H80a12 12 0 0 1-12-12z" ' +
            'fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>' +
      '<ellipse cx="110" cy="78" rx="42" ry="9" fill="var(--ps-bg)" stroke="currentColor" stroke-width="3"/>' +
      '<path d="M68 108h84" stroke="currentColor" stroke-width="2.4" opacity=".4"/>' +
      '<path d="M68 146h84" stroke="currentColor" stroke-width="2.4" opacity=".4"/>' +
      '<text x="104" y="135" fill="currentColor" opacity=".4" font-family="Georgia, serif" ' +
            'font-size="21" letter-spacing="2" text-anchor="middle">811</text>' +
      '<g class="sign" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none">' +
        '<path d="M150 74 188 22"/>' +
      '</g>' +
      '<circle class="sign" cx="188" cy="22" r="3.2" fill="currentColor"/>' +
      '<path class="sign" fill="currentColor" opacity=".92" ' +
            'd="M196 6.5l2.3 4.6 5.1.7-3.7 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.7-3.6 5.1-.7z"/>' +
    '</svg>';

  var BEAMS =
    '<div class="ps-beams" aria-hidden="true">' +
      '<i class="ps-beam ps-beam--gold" style="--a:-26deg;--d:11s;--delay:-2s"></i>' +
      '<i class="ps-beam ps-beam--cyan" style="--a:-13deg;--d:9s;--delay:-5s"></i>' +
      '<i class="ps-beam ps-beam--warm" style="--a:-3deg;--d:13s;--delay:-7s"></i>' +
      '<i class="ps-beam ps-beam--violet" style="--a:8deg;--d:10s;--delay:-3s"></i>' +
      '<i class="ps-beam ps-beam--magenta" style="--a:19deg;--d:12s;--delay:-6s"></i>' +
      '<i class="ps-beam ps-beam--gold" style="--a:28deg;--d:9.5s;--delay:-1s"></i>' +
    '</div>';

  var ICON_FS =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>' +
    '</svg>';
  var ICON_RESET =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>' +
    '</svg>';

  var STAGE_HTML =
    '<div class="ps-sky" aria-hidden="true"></div>' +
    BEAMS +
    '<div class="ps-aurora" aria-hidden="true"></div>' +
    '<div class="ps-grid" aria-hidden="true"></div>' +
    '<div class="ps-rings" aria-hidden="true"><i></i><i></i><i></i></div>' +
    '<div class="ps-emblem">' + ART + '</div>' +
    '<canvas class="ps-fx" aria-hidden="true"></canvas>' +
    '<div class="ps-flash" aria-hidden="true"></div>' +
    '<div class="ps-shock" aria-hidden="true"></div>' +

    '<header class="ps-top">' +
      '<p class="ps-brand"><span class="ps-live" aria-hidden="true"></span>' +
        '<b>八年(11)班</b><span aria-hidden="true">·</span>幸运抽选</p>' +
    '</header>' +

    '<main class="ps-arena">' +
      '<div class="ps-core">' +
        '<p class="ps-kicker">Class 8-11 · Lucky Draw</p>' +
        '<div class="ps-namewrap">' +
          '<p class="ps-roll" id="psRoll" hidden aria-hidden="true"></p>' +
          '<p class="ps-names empty" id="names" aria-live="polite"><b class="ps-name">等待抽选</b></p>' +
        '</div>' +
        '<p class="ps-hint" id="psHint" role="status" aria-live="polite">' + DEFAULT_HINT + '</p>' +
        '<div class="ps-meta">' +
          '<span id="psStat">—</span>' +
          '<span class="ps-track" aria-hidden="true"><i id="psBar"></i></span>' +
        '</div>' +
      '</div>' +
    '</main>' +

    '<div class="ps-dock">' +
      '<div class="ps-recent" id="psRecent" aria-label="本轮抽到"></div>' +
      '<div class="ps-dock-inner">' +
        '<div class="ps-side">' +
          '<div class="ps-seg" role="group" aria-label="每次抽几位">' +
            '<button type="button" data-count="1" aria-pressed="true">1</button>' +
            '<button type="button" data-count="2" aria-pressed="false">2</button>' +
            '<button type="button" data-count="3" aria-pressed="false">3</button>' +
            '<button type="button" data-count="4" aria-pressed="false">4</button>' +
            '<button type="button" data-count="6" aria-pressed="false">6</button>' +
          '</div>' +
          '<label class="ps-switch" for="noRepeat">' +
            '<input type="checkbox" id="noRepeat" checked>' +
            '<span class="ps-toggle" aria-hidden="true"></span>' +
            '<span>不重复</span>' +
          '</label>' +
        '</div>' +
        '<button class="ps-draw" id="draw" type="button">' +
          '<span class="ps-draw-text">抽一个人</span>' +
          '<span class="ps-draw-sub">SPACE</span>' +
        '</button>' +
        '<div class="ps-side ps-side--right">' +
          '<button class="ps-ghost" type="button" data-act="reset" aria-label="重置本轮">' +
            ICON_RESET + '<span>重置</span></button>' +
          '<button class="ps-ghost" type="button" data-act="fullscreen" aria-label="全屏">' +
            ICON_FS + '<span>全屏</span></button>' +
        '</div>' +
      '</div>' +
      '<p class="ps-keyhint">空格 / 回车 抽一次 · F 全屏 · R 重置</p>' +
    '</div>';

  /* ------------------------------------------------------------ 粒子层 */
  function initFx(canvas) {
    if (!canvas || !canvas.getContext || reduceMotion) return null;
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var W = 0;
    var H = 0;
    var dust = [];
    var sparks = [];
    var confetti = [];
    var raf = 0;

    var RGBS = [
      [246, 198, 103],
      [116, 231, 255],
      [255, 123, 213],
      [161, 140, 255],
      [255, 245, 223]
    ];

    function makeSprite(rgb) {
      var c = document.createElement('canvas');
      c.width = c.height = 64;
      var g = c.getContext('2d');
      var lg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      lg.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',1)');
      lg.addColorStop(0.3, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',.55)');
      lg.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = lg;
      g.fillRect(0, 0, 64, 64);
      return c;
    }
    var sprites = RGBS.map(makeSprite);

    function seed() {
      dust = [];
      var count = Math.max(34, Math.min(96, Math.round((W * H) / 24000)));
      for (var i = 0; i < count; i++) {
        dust.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 1.2 + Math.random() * 5.6,
          vx: (Math.random() - 0.5) * 0.16,
          vy: -0.08 - Math.random() * 0.34,
          a: 0.16 + Math.random() * 0.5,
          tw: 0.6 + Math.random() * 2.2,
          ph: Math.random() * 6.28,
          ci: (Math.random() * sprites.length) | 0
        });
      }
    }

    function resize() {
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (!W || !H) { W = W || 960; H = H || 600; }
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!dust.length) seed();
    }

    function burst() {
      var cx = W * 0.5;
      var cy = H * 0.43;
      var i;
      for (i = 0; i < 86; i++) {
        var ang = Math.random() * Math.PI * 2;
        var sp = 1.6 + Math.random() * 9.5;
        sparks.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 30,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 1.2,
          g: 0.045 + Math.random() * 0.06,
          r: 1 + Math.random() * 3.6,
          life: 1,
          decay: 0.008 + Math.random() * 0.012,
          ci: (Math.random() * sprites.length) | 0
        });
      }
      for (i = 0; i < 58; i++) {
        var c = RGBS[(Math.random() * RGBS.length) | 0];
        confetti.push({
          x: cx + (Math.random() - 0.5) * 110,
          y: cy + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 11,
          vy: -3.2 - Math.random() * 10,
          g: 0.24 + Math.random() * 0.1,
          w: 3 + Math.random() * 6,
          h: 7 + Math.random() * 12,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 0.34,
          life: 1,
          decay: 0.006 + Math.random() * 0.007,
          rgb: c
        });
      }
    }

    var last = 0;
    function frame(now) {
      raf = global.requestAnimationFrame(frame);
      var dt = Math.min(32, now - last || 16);
      last = now;
      ctx.clearRect(0, 0, W, H);

      /* 浮尘：加色混合，像舞台灯里的灰尘 */
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < dust.length; i++) {
        var d = dust[i];
        d.x += d.vx * dt * 0.06;
        d.y += d.vy * dt * 0.06;
        if (d.y < -20) { d.y = H + 20; d.x = Math.random() * W; }
        if (d.x < -20) d.x = W + 20;
        if (d.x > W + 20) d.x = -20;
        var tw = 0.55 + 0.45 * Math.sin(now * 0.001 * d.tw + d.ph);
        ctx.globalAlpha = d.a * tw;
        var s = d.r * 7;
        ctx.drawImage(sprites[d.ci], d.x - s / 2, d.y - s / 2, s, s);
      }

      for (var j = sparks.length - 1; j >= 0; j--) {
        var p = sparks[j];
        p.x += p.vx * dt * 0.06;
        p.y += p.vy * dt * 0.06;
        p.vy += p.g * dt * 0.06;
        p.vx *= 0.992;
        p.life -= p.decay * dt * 0.06;
        if (p.life <= 0) { sparks.splice(j, 1); continue; }
        ctx.globalAlpha = Math.max(0, p.life);
        var ps = p.r * 9;
        ctx.drawImage(sprites[p.ci], p.x - ps / 2, p.y - ps / 2, ps, ps);
      }

      /* 彩纸：正常混合，别被灯光吃掉 */
      ctx.globalCompositeOperation = 'source-over';
      for (var k = confetti.length - 1; k >= 0; k--) {
        var f = confetti[k];
        f.x += f.vx * dt * 0.06;
        f.y += f.vy * dt * 0.06;
        f.vy += f.g * dt * 0.06;
        f.vx *= 0.995;
        f.rot += f.vr * dt * 0.06;
        f.life -= f.decay * dt * 0.06;
        if (f.life <= 0 || f.y > H + 60) { confetti.splice(k, 1); continue; }
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.8));
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.fillStyle = 'rgb(' + f.rgb[0] + ',' + f.rgb[1] + ',' + f.rgb[2] + ')';
        ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    resize();
    if (global.ResizeObserver) {
      try { new global.ResizeObserver(resize).observe(canvas); } catch (e) { /* 老浏览器不观察也行 */ }
    }
    global.addEventListener('resize', resize);
    raf = global.requestAnimationFrame(frame);

    return {
      burst: burst,
      resize: resize,
      stop: function () { if (raf) global.cancelAnimationFrame(raf); raf = 0; }
    };
  }

  /* ------------------------------------------------------------ mount */
  function mount(opts) {
    opts = opts || {};
    var root = typeof opts.root === 'string'
      ? document.querySelector(opts.root)
      : (opts.root || document.getElementById('pickStage'));
    if (!root) return null;
    if (root.__pickStage) return root.__pickStage;

    root.classList.add('pick-stage');
    root.innerHTML = STAGE_HTML;
    document.documentElement.classList.add('ps-ready');

    var stage = root;
    var q = function (sel) { return stage.querySelector(sel); };
    var elNames = q('#names');
    var elRoll = q('#psRoll');
    var elHint = q('#psHint');
    var elStat = q('#psStat');
    var elBar = q('#psBar');
    var elRecent = q('#psRecent');
    var elNoRepeat = q('#noRepeat');
    var elDraw = q('#draw');
    var elDrawText = q('.ps-draw-text');
    var elFs = q('[data-act="fullscreen"]');
    var elReset = q('[data-act="reset"]');
    var elFx = q('.ps-fx');
    var segButtons = stage.querySelectorAll('[data-count]');

    var key = opts.drawnKey || 'pick.drawn';
    var state = {
      names: [],
      drawn: readDrawn(key),
      busy: false,
      count: 1,
      result: []
    };
    var fx = initFx(elFx);

    function setHint(msg, alert) {
      elHint.textContent = msg;
      if (alert) elHint.classList.add('is-alert');
      else elHint.classList.remove('is-alert');
    }

    function setDrawLabel() {
      if (!elDrawText) return;
      var n = state.count;
      if (n === 1) elDrawText.textContent = state.drawn.length ? '再抽一位' : '抽一个人';
      else elDrawText.textContent = (state.drawn.length ? '再抽 ' : '抽 ') + n + ' 个';
    }

    function renderNames(list) {
      elNames.className = 'ps-names' + (list.length ? (list.length > 1 ? ' multi' : '') : ' empty');
      elNames.setAttribute('data-count', String(list.length));
      elNames.textContent = '';
      if (!list.length) {
        var b = document.createElement('b');
        b.className = 'ps-name';
        b.textContent = '等待抽选';
        elNames.appendChild(b);
        return;
      }
      list.forEach(function (name, idx) {
        var item = document.createElement('b');
        item.className = 'ps-name';
        item.style.setProperty('--i', idx);
        var chars = Array.from ? Array.from(name) : name.split('');
        chars.forEach(function (ch, j) {
          var s = document.createElement('span');
          s.textContent = ch === ' ' ? '\u00A0' : ch;
          s.style.setProperty('--j', j);
          item.appendChild(s);
        });
        elNames.appendChild(item);
      });
    }

    function renderRecent() {
      elRecent.textContent = '';
      if (!state.drawn.length) return;
      var lab = document.createElement('span');
      lab.className = 'ps-chip is-more';
      lab.textContent = '本轮';
      elRecent.appendChild(lab);
      var recent = state.drawn.slice(-12).reverse();
      recent.forEach(function (n, i) {
        var chip = document.createElement('span');
        chip.className = 'ps-chip' + (i === 0 ? ' is-last' : '');
        chip.textContent = n;
        elRecent.appendChild(chip);
      });
      if (state.drawn.length > 12) {
        var more = document.createElement('span');
        more.className = 'ps-chip is-more';
        more.textContent = '+' + (state.drawn.length - 12);
        elRecent.appendChild(more);
      }
    }

    function updateStat() {
      if (!state.names.length) {
        elStat.textContent = '名单未载入';
        elBar.style.width = '0%';
        return;
      }
      var left = elNoRepeat.checked ? state.names.length - state.drawn.length : state.names.length;
      elStat.textContent = state.names.length + ' 人 · 剩 ' + Math.max(0, left);
      var pct = state.names.length ? (state.drawn.length / state.names.length) * 100 : 0;
      elBar.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
    }

    function setNames(list) {
      state.names = (Array.isArray(list) ? list : []).filter(function (n) {
        return typeof n === 'string' && n.trim();
      });
      var kept = state.drawn.filter(function (n) { return state.names.indexOf(n) !== -1; });
      if (kept.length !== state.drawn.length) {
        state.drawn = kept;
        saveDrawn(key, state.drawn);
      }
      renderRecent();
      updateStat();
      if (!state.names.length) {
        elDraw.disabled = true;
        setHint('名单没读到（data/roster.json），先回工具箱看看。', true);
      } else {
        elDraw.disabled = false;
        setHint(DEFAULT_HINT);
      }
      setDrawLabel();
    }

    function poolOf() {
      if (!elNoRepeat.checked) return state.names.slice();
      return state.names.filter(function (n) { return state.drawn.indexOf(n) === -1; });
    }

    function roll(pool, ms) {
      return new Promise(function (resolve) {
        if (ms <= 0) { elRoll.hidden = true; resolve(); return; }
        var started = Date.now();
        var done = false;
        var hard = 0;
        function finish() {
          if (done) return;
          done = true;
          clearTimeout(hard);
          elRoll.hidden = true;
          resolve();
        }
        function tick() {
          var p = Math.min(1, (Date.now() - started) / ms);
          if (p >= 1) { finish(); return; }
          elRoll.textContent = pool[randInt(pool.length)];
          stage.style.setProperty('--roll-p', p.toFixed(3));
          setTimeout(tick, 44 + 130 * p * p);
        }
        hard = setTimeout(finish, ms + 500);
        tick();
      });
    }

    function finishDraw(result) {
      stage.classList.remove('is-rolling');
      stage.classList.add('is-reveal');
      renderNames(result);
      state.result = result;
      result.forEach(function (n) {
        if (state.drawn.indexOf(n) === -1) state.drawn.push(n);
      });
      saveDrawn(key, state.drawn);
      renderRecent();
      updateStat();
      setHint(result.length > 1 ? '恭喜 ' + result.length + ' 位，请上台！' : '恭喜！请上台。');
      elNames.setAttribute('aria-busy', 'false');
      elRoll.hidden = true;
      if (fx) fx.burst();
      setTimeout(function () { stage.classList.remove('is-reveal'); }, 1100);
      state.busy = false;
      elDraw.disabled = false;
      setDrawLabel();
    }

    function draw() {
      if (state.busy) return;
      if (!state.names.length) {
        setHint('名单没读到，抽不了。', true);
        return;
      }
      var k = state.count;
      var pool = poolOf();
      if (pool.length < k) {
        setHint('只剩 ' + pool.length + ' 人，不够抽 ' + k + ' 个。点「重置」重新洗牌。', true);
        return;
      }
      var result = sample(pool, k);
      state.busy = true;
      elDraw.disabled = true;
      elNames.setAttribute('aria-busy', 'true');
      elRoll.hidden = false;
      stage.classList.remove('is-reveal');
      stage.classList.add('is-rolling');
      setHint('正在抽取…');
      var ms = reduceMotion ? 0 : DRAW_MS;
      roll(pool, ms).then(function () { finishDraw(result); });
    }

    function reset() {
      if (state.busy) return;
      state.drawn = [];
      state.result = [];
      saveDrawn(key, state.drawn);
      renderRecent();
      updateStat();
      renderNames([]);
      setHint(DEFAULT_HINT);
      setDrawLabel();
      stage.classList.remove('is-reveal');
    }

    function setCount(k) {
      state.count = k;
      Array.prototype.forEach.call(segButtons, function (b) {
        b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-count')) === k));
      });
      setDrawLabel();
    }

    /* 全屏：浏览器需要用户手势，只能在按钮 / 键盘里调 */
    function isFs() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }
    function syncFs() {
      stage.classList.toggle('is-fs', isFs());
      if (elFs) {
        var span = elFs.querySelector('span');
        if (span) span.textContent = isFs() ? '退出' : '全屏';
        elFs.setAttribute('aria-label', isFs() ? '退出全屏' : '全屏');
      }
    }
    function toggleFs() {
      var el = document.documentElement;
      if (isFs()) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        return;
      }
      var p = null;
      if (el.requestFullscreen) p = el.requestFullscreen();
      else if (el.webkitRequestFullscreen) p = el.webkitRequestFullscreen();
      else { setHint('这个浏览器不允许网页全屏，按 F11 也行。', true); return; }
      if (p && p.catch) p.catch(function () { setHint('全屏被浏览器拦住了，按 F11 也行。', true); });
    }

    /* 接线 */
    elDraw.addEventListener('click', draw);
    elReset.addEventListener('click', reset);
    elNoRepeat.addEventListener('change', updateStat);
    if (elFs) {
      if (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) {
        elFs.addEventListener('click', toggleFs);
      } else {
        elFs.hidden = true;
      }
    }
    Array.prototype.forEach.call(segButtons, function (b) {
      b.addEventListener('click', function () { setCount(Number(b.getAttribute('data-count')) || 1); });
    });

    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);

    document.addEventListener('keydown', function (e) {
      var t = e.target || {};
      var tag = String(t.tagName || '').toLowerCase();
      if (t.isContentEditable || tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        draw();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFs();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        reset();
      }
    });

    /* 光束跟着鼠标轻微偏移：只有鼠标设备、且没开减弱动效时才做 */
    if (!reduceMotion && global.matchMedia && global.matchMedia('(pointer:fine)').matches) {
      var tx = 0, ty = 0, px = 0, py = 0, motionRaf = 0;
      function motion() {
        px += (tx - px) * 0.07;
        py += (ty - py) * 0.07;
        stage.style.setProperty('--ps-px', px.toFixed(3));
        stage.style.setProperty('--ps-py', py.toFixed(3));
        if (Math.abs(tx - px) > 0.002 || Math.abs(ty - py) > 0.002) {
          motionRaf = global.requestAnimationFrame(motion);
        } else {
          motionRaf = 0;
        }
      }
      global.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        tx = (e.clientX / global.innerWidth - 0.5) * 2;
        ty = (e.clientY / global.innerHeight - 0.5) * 2;
        if (!motionRaf) motionRaf = global.requestAnimationFrame(motion);
      }, { passive: true });
      global.addEventListener('pointerleave', function () {
        tx = 0; ty = 0;
        if (!motionRaf) motionRaf = global.requestAnimationFrame(motion);
      });
    }

    /** 截图 / 文档预览用；正常页面不传 preview */
    function preview(p) {
      if (!p) return;
      if (p.mode === 'rolling') {
        stage.classList.add('is-rolling');
        elRoll.hidden = false;
        elRoll.textContent = p.name || (state.names[0] || '正在抽取');
        setHint('正在抽取…');
      } else if (p.mode === 'reveal') {
        var list = p.names || (state.names.length ? [state.names[0]] : ['王小明']);
        renderNames(list);
        stage.classList.add('is-reveal');
        setHint(list.length > 1 ? '恭喜 ' + list.length + ' 位，请上台！' : '恭喜！请上台。');
      } else {
        renderNames(p.names || []);
      }
    }

    setNames(opts.names || []);
    renderRecent();
    updateStat();
    setHint(state.names.length ? DEFAULT_HINT : '名单没读到（data/roster.json），先回工具箱看看。', !state.names.length);
    setDrawLabel();
    if (opts.preview) preview(opts.preview);
    setTimeout(function () { if (fx) fx.resize(); }, 60);

    var api = {
      draw: draw,
      reset: reset,
      setCount: setCount,
      setNames: setNames,
      preview: preview,
      toggleFullscreen: toggleFs,
      state: state,
      destroy: function () {
        if (fx) fx.stop();
        root.__pickStage = null;
        root.textContent = '';
      }
    };
    root.__pickStage = api;
    return api;
  }

  global.PickStage = { mount: mount };
})(window);
