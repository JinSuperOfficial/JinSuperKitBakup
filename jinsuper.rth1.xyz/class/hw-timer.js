/* 计时器的唯一实现：状态、换算、格式化。
   ------------------------------------------------------------
   两个页面共用这一份，页面里别再各写一遍：
     · 作业页顶栏（homework-ui.js）—— 只显示，不操作
     · 计时页（clocky.html）—— 选时长、开始 / 暂停 / 重置

   状态存在 localStorage['hw.timer.v1']，记的是**绝对结束时刻** endAt，
   所以关掉计时页它照样在走，回到作业页顶栏还能看剩下的时间。
   两个页面之间靠 storage 事件同步（同标签页靠自定义事件 hwtimer）。

   状态机（只有四个）：
     idle     还没选时长            —— 顶栏显示「计时」
     paused   选好了 / 暂停中       —— 顶栏显示剩余时间（不闪）
     running  正在走                —— 顶栏每 500ms 跟着跳
     done     走完了                —— 顶栏显示「时间到」
   done 里保留 total，所以「再来一次」不用重新选时长。
   ------------------------------------------------------------ */
(function () {
  'use strict';

  var KEY = 'hw.timer.v1';

  /* 常用时长：页面上按这个顺序摆，自定义那一条不在这里（它没固定值） */
  var PRESETS = [
    { id: 'break', name: '课间', min: 10 },
    { id: 'lesson', name: '一节课', min: 40 },
    { id: 'paper', name: '完成一张试卷', min: 90 },
    { id: 'chinese', name: '完成一张标准语文试卷', min: 120 }
  ];

  var MAX_MIN = 600;   /* 自定义的上限：10 小时，够写一天作业了 */

  var blank = function () {
    return { v: 1, status: 'idle', total: 0, remain: 0, endAt: 0, name: '', custom: false };
  };

  var clampInt = function (value, lo, hi) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
  };

  /* 把读到的任何东西收成一份能用的状态：坏 JSON、旧版本、手改过的都认 */
  function sane(raw) {
    var s = blank();
    if (!raw || typeof raw !== 'object') return s;

    var total = clampInt(raw.total, 0, MAX_MIN * 60000);
    if (!total) return s;

    var status = raw.status === 'running' || raw.status === 'paused' || raw.status === 'done'
      ? raw.status : 'paused';
    var remain = clampInt(raw.remain, 0, total);
    var endAt = Math.round(Number(raw.endAt)) || 0;

    /* 记着「在跑」却没有结束时刻（被手改 / 旧版本）→ 当暂停，别显示一个永远不动的数 */
    if (status === 'running' && !endAt) status = 'paused';
    if (status === 'done') remain = 0;

    s.status = status;
    s.total = total;
    s.remain = remain;
    s.endAt = status === 'running' ? endAt : 0;
    s.name = typeof raw.name === 'string' ? raw.name.slice(0, 40) : '';
    s.custom = !!raw.custom;
    return s;
  }

  function read() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    return sane(raw);
  }

  function emit(s) {
    try { window.dispatchEvent(new CustomEvent('hwtimer', { detail: s })); }
    catch (e) { /* 没有 CustomEvent 的老浏览器：调用方还有轮询兜底 */ }
  }

  function write(s) {
    s = sane(s);
    try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 隐私模式：只在本页显示 */ }
    emit(s);
    return s;
  }

  /* 还剩多少毫秒：跑着的算到 endAt，其余的看 remain */
  function left(s) {
    if (s.status === 'running') return Math.max(0, s.endAt - Date.now());
    return s.status === 'done' ? 0 : s.remain;
  }

  var pad = function (n) { return n < 10 ? '0' + n : String(n); };

  /* 40 分钟以下 → MM:SS；一小时以上 → H:MM:SS（和手机自带计时器一个习惯） */
  function fmt(ms) {
    var sec = Math.ceil(Math.max(0, ms) / 1000);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var t = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(t) : pad(m) + ':' + pad(t);
  }

  /* 给说完一句人话用的：6 分 / 1 小时 5 分 */
  function human(ms) {
    var sec = Math.ceil(Math.max(0, ms) / 1000);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    if (h && m) return h + ' 小时 ' + m + ' 分';
    if (h) return h + ' 小时';
    if (m) return m + ' 分';
    return sec + ' 秒';
  }

  /* 选一个时长：算好但先不跑（暂停态），页面再自己决定要不要立刻 start */
  function select(minutes, name, custom) {
    var total = clampInt(minutes, 1, MAX_MIN) * 60000;
    return write({
      v: 1, status: 'paused', total: total, remain: total,
      endAt: 0, name: name || '', custom: !!custom
    });
  }

  function start(s) {
    s = sane(s);
    if (!s.total || s.status === 'running') return s;
    var ms = s.status === 'done' ? s.total : (s.remain > 0 ? s.remain : s.total);
    s.status = 'running';
    s.remain = ms;
    s.endAt = Date.now() + ms;
    return write(s);
  }

  function pause(s) {
    s = sane(s);
    if (s.status !== 'running') return s;
    var ms = Math.max(0, s.endAt - Date.now());
    s.endAt = 0;
    s.remain = ms;
    s.status = ms > 0 ? 'paused' : 'done';
    if (s.status === 'done') s.remain = 0;
    return write(s);
  }

  function toggle(s) {
    return sane(s).status === 'running' ? pause(s) : start(s);
  }

  function reset() {
    return write(blank());
  }

  /* 谁在读就顺手把「走完了」这件事记下来（两个页面同时看也只写一次） */
  function tick(s) {
    s = s || read();
    if (s.status === 'running' && Date.now() >= s.endAt) {
      s.status = 'done';
      s.remain = 0;
      s.endAt = 0;
      return write(s);
    }
    return s;
  }

  /* 订阅状态变化：同标签页用自定义事件，别的标签页用 storage（浏览器自己发） */
  function on(fn) {
    window.addEventListener('hwtimer', function (e) { fn(e.detail || read()); });
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === KEY) fn(read());
    });
  }

  window.HWTimer = {
    KEY: KEY,
    PRESETS: PRESETS,
    MAX_MIN: MAX_MIN,
    read: read,
    write: write,
    left: left,
    fmt: fmt,
    human: human,
    select: select,
    start: start,
    pause: pause,
    toggle: toggle,
    reset: reset,
    tick: tick,
    on: on
  };
})();
