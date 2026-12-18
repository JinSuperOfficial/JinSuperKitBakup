#!/usr/bin/env node
/**
 * build/test-account.mjs —— 「金旭的号」：登录 + 跨设备同步
 * ===========================================================================
 * A 段（静态）：PHP 契约 —— 账号白名单、token 只在服务端、体积上限、动作齐全；
 *               页面契约 —— 四张页面都引了 lib/account.*，而 **JS 里没有 token**
 * B 段（jsdom）：真把 lib/account.js 跑起来：
 *               · 已登录：进页面就 merge（并集）→ 本机多出云端的勾 → 回写云端
 *               · 未登录：不打接口，点开头像能看见登录框，token 填错有提示
 *               · 连不上（fetch 全挂）：降级成「先只记在本机」，不弹错误框、不崩
 *
 * 跑法：node build/test-account.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..');
const SITE = path.join(PROJECT, 'jinsuper.rth1.xyz');

let pass = 0, fail = 0;
const ok = (m) => { pass++; console.log('  ✓ ' + m); };
const bad = (m) => { fail++; console.log('  ✗ ' + m); };
const check = (m, cond, extra) => (cond ? ok(m + (extra ? '：' + extra : '')) : bad(m + (extra ? '：' + extra : '')));
const read = (rel) => fs.readFileSync(path.join(SITE, rel), 'utf8');

/* ═══════════════════════ A1. 服务端契约 ═══════════════════════ */
console.log('\n── A1. class/data/account-api.php ──');
const php = read('class/data/account-api.php');
check('只放「金旭」这一个号', /const\s+ACCOUNT\s*=\s*'金旭'/.test(php));
check('token 就是那个口令（服务端常量）', /const\s+ADMIN_TOKEN\s*=\s*'114514'/.test(php));
check('名字先哈希再当 KV 键（中文不能当键）', /md5\('acc\|'/.test(php));
check('四个动作都在', ['ping', 'login', 'load', 'save'].every((a) => php.includes(`$action === '${a}'`)));
/* 这台机器没有 php，跑不了 php -l；但「同一个函数声明两遍」是 PHP 的致命错误（500），
   这一轮真踩过（改成「原样存」时把 auth() 留了两份）—— 静态查一遍，别再上线才 500。 */
{
  const names = [...php.matchAll(/^function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/gm)].map((m) => m[1]);
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  check('没有重复的函数声明（重复 = 500，php -l 才知道）', dup.length === 0, dup.join(',') || '无');
  /* 先抹掉字符串字面量再数：`$json[0] !== '{'` 这种字符串里的花括号不算 */
  const bare = php.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''")
                  .replace(/\/\*[\s\S]*?\*\//g, '')
                  .replace(/\/\/[^\n]*/g, '');
  check('花括号配平（截断/多写一个都会 500）',
    (bare.match(/{/g) || []).length === (bare.match(/}/g) || []).length,
    `${(bare.match(/{/g) || []).length} / ${(bare.match(/}/g) || []).length}`);
}
check('体积上限 + 超了要拒', /MAX_BYTES\s*=\s*\d+/.test(php) && /strlen\(\$json\) > MAX_BYTES/.test(php));
check('写入节流（别让谁写爆 KV）', /COOLDOWN/.test(php));
check('错误也回 200 + ok:false（好让页面降级）', /function fail/.test(php) && /'ok' => false/.test(php));
check('不把 token 存进 KV 值里', !/array\('n' => \$name, 't' =>/.test(php));
check('空对象补回 stdClass（PHP 会把 {} 当空数组、encode 成 []）', /new stdClass\(\)/.test(php));
check('回包时把原文拼进 data（不再 decode→encode）', php.includes("',\"data\":' . $st['json']"));
check('data 只收对象，不收字符串（平台的转义不可控）',
  !php.includes('is_string($data)') && !php.includes('stripslashes($json)'));

/* ═══════════════════════ A2. 页面契约 ═══════════════════════ */
console.log('\n── A2. 四张页面都引了 lib/account.* ──');
for (const rel of ['class/index.html', 'class/homework.html', 'class/report.html', 'class/random.html']) {
  const html = read(rel);
  check(rel + ' 引了 css + js', html.includes('../lib/account.css') && html.includes('../lib/account.js'));
}

console.log('\n── A3. token 不许出现在任何前端文件里 ──');
const js = read('lib/account.js');
const css = read('lib/account.css');
check('lib/account.js 里没有 114514', !js.includes('114514'));
check('lib/account.css 里没有 114514', !css.includes('114514'));
check('account.js 走的是服务端校验（只传 name + token）', /action:\s*'login',\s*name:\s*name,\s*token:\s*token/.test(js));

console.log('\n── A4. 同步口径写死在代码里（不是随手 union） ──');
check('上云时把打勾收成 {id:[hash]}', /function collectDone/.test(js) && js.includes('DONE_RE = /^hw:'));
check('只增不减：合并就取并集', /function mergeDone/.test(js));
check('云端最多留 400 天（值上限 65535）', /MAX_IDS = 400/.test(js));
check('打勾改动 → 防抖 4 秒再推', /PUSH_DELAY = 4000/.test(js));

console.log('\n── A5. 头像落点是「左上角」，且有兜底 ──');
for (const sel of ['.head-top', '.titlebar .traffic', '.wrap > .back']) {
  check('落点 ' + sel, js.includes(sel));
}
check('全都不在就贴视口左上角', /hwa--fixed/.test(js) && /left:12px; top:12px/.test(css));

/* ═══════════════════════ B. 真跑一遍 lib/account.js ═══════════════════════ */
console.log('\n── B. jsdom 里跑真脚本 ──');

const SCRIPT = read('lib/account.js');

/** 造一个最小页面：作业页那种 .head-top + 几个 .hw-item */
function makeDom(bodyHtml) {
  const vc = new VirtualConsole();
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body>${bodyHtml || `
      <header class="head"><div class="head-top"><p class="kicker">Homework</p>
      <div class="head-acts"></div></div></header>
      <ul><li class="hw-item" data-key="hw:2026-11-07:aaa111" aria-checked="true"></li></ul>`}</body></html>`,
    { url: 'http://127.0.0.1:8123/class/homework.html', runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true }
  );
  return dom;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 装一个假接口：calls 记录每一次请求，方便断言「发了什么、发了几次」 */
function installFakeApi(win, opts) {
  const calls = [];
  let saved = null;
  let savedRaw = null;
  win.fetch = (url, init) => {
    const body = JSON.parse((init && init.body) || '{}');
    calls.push({ url: String(url), action: body.action });
    const reply = (obj) => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify(obj))
    });
    if (opts.dead) return Promise.reject(new Error('network down'));
    if (body.action === 'ping') return reply({ ok: true, service: 'hw-account' });
    if (body.action === 'login') {
      if (body.token !== '114514') return reply({ ok: false, error: 'token 不对 —— 在微信找金旭要', reason: 'badtoken' });
      return reply({ ok: true, name: body.name, rev: 2, at: '2026-11-07T21:00:00+08:00', data: opts.data || {} });
    }
    if (body.action === 'load') return reply({ ok: true, name: body.name, rev: 2, at: '2026-11-07T21:00:00+08:00', data: opts.data || {} });
    if (body.action === 'save') {
      savedRaw = body.data;
      saved = typeof body.data === 'string' ? JSON.parse(body.data) : body.data;
      return reply({ ok: true, rev: 3, at: '2026-11-07T21:03:00+08:00' });
    }
    return reply({ ok: false, error: 'unknown action' });
  };
  return { calls, saved: () => saved, savedRaw: () => savedRaw };
}

/* ---- B1. 已登录 + 云端有新勾 + 新偏好 ---- */
{
  const dom = makeDom();
  const win = dom.window;
  win.localStorage.setItem('hwa.user', JSON.stringify({ name: '金旭', token: '114514' }));
  win.localStorage.setItem('hw:2026-11-07:aaa111', '1');
  win.localStorage.setItem('hw.skin', 'deepseek');
  /* 让脚本别在最省事的地方 reload（jsdom 不支持 location.reload） */
  win.sessionStorage.setItem('hwa.reload', String(Date.now()));
  const fake = installFakeApi(win, {
    data: { v: 1, done: { '2026-11-07': ['bbb222'], '2026-11-06': ['ccc333'] }, prefs: { 'hw.layout': 'two' } }
  });

  win.eval(SCRIPT);
  await sleep(120);

  check('左上角出现了头像', !!win.document.querySelector('.hwa-chip'));
  check('已登录：chip 标成 on + 名字是金旭',
    win.document.querySelector('.hwa-chip').getAttribute('data-on') === '1' &&
    win.document.querySelector('.hwa-label').textContent === '金旭');
  check('云端的勾合进了本机', win.localStorage.getItem('hw:2026-11-07:bbb222') === '1' &&
    win.localStorage.getItem('hw:2026-11-06:ccc333') === '1');
  check('本机原来的勾还在（并集，不是覆盖）', win.localStorage.getItem('hw:2026-11-07:aaa111') === '1');
  check('云端的界面偏好也补进来了', win.localStorage.getItem('hw.layout') === 'two');
  check('本机已有的偏好不被云端顶掉', win.localStorage.getItem('hw.skin') === 'deepseek');
  const push = fake.saved();
  check('回过一次 save', !!push);
  check('推上去的是并集', push && push.done['2026-11-07'].length === 2 &&
    push.done['2026-11-07'].includes('aaa111') && push.done['2026-11-07'].includes('bbb222'));
  check('接口只探一次（记住地址）', fake.calls.filter((c) => c.action === 'ping').length === 1);
  check('save 发的是对象而不是字符串（热铁盒会再把引号转义一层，字符串字段会被弄坏）',
    fake.savedRaw() !== null && typeof fake.savedRaw() === 'object' && !Array.isArray(fake.savedRaw()));
  dom.window.close();
}

/* ---- B2. 未登录：不打接口；点开头像能登录；token 错了有提示 ---- */
{
  const dom = makeDom();
  const win = dom.window;
  win.sessionStorage.setItem('hwa.reload', String(Date.now()));
  const fake = installFakeApi(win, { data: {} });
  win.eval(SCRIPT);
  await sleep(80);

  const chip = win.document.querySelector('.hwa-chip');
  check('未登录：chip 上写着「登录」', win.document.querySelector('.hwa-label').textContent === '登录');
  check('未登录：一个请求都不打', fake.calls.length === 0);

  chip.dispatchEvent(new win.Event('click', { bubbles: true }));
  const panel = win.document.querySelector('.hwa-panel');
  check('点开有登录框', panel && !panel.hidden && !!panel.querySelector('input[name="token"]'));

  /* token 填错：服务端拒 → 面板里出提示，本机不记 token */
  const form = panel.querySelector('form');
  panel.querySelector('input[name="token"]').value = '123456';
  form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(120);
  const status = win.document.querySelector('.hwa-status');
  check('token 不对时有提示', /token/.test(status.textContent), status.textContent);
  check('token 不对时没登录', win.localStorage.getItem('hwa.user') === null);
  dom.window.close();
}

/* ---- B3. 连不上（离线副本 / 学校网络）：降级，不报错 ---- */
{
  const dom = makeDom();
  const win = dom.window;
  win.localStorage.setItem('hwa.user', JSON.stringify({ name: '金旭', token: '114514' }));
  win.localStorage.setItem('hw:2026-11-07:aaa111', '1');
  const fake = installFakeApi(win, { dead: true });
  win.eval(SCRIPT);
  await sleep(120);

  check('连不上也照样挂出头像', !!win.document.querySelector('.hwa-chip'));
  check('本机打勾没被动过', win.localStorage.getItem('hw:2026-11-07:aaa111') === '1');
  const chip = win.document.querySelector('.hwa-chip');
  chip.dispatchEvent(new win.Event('click', { bubbles: true }));
  await sleep(60);
  const status = win.document.querySelector('.hwa-status');
  check('面板上说清了「连不上账号服务」', /连不上/.test(status.textContent || ''), status.textContent);
  check('没有把页面搞炸（JSAccount 还在）', typeof win.JSAccount === 'object');
  dom.window.close();
}

/* ═══════════════════════ 收尾 ═══════════════════════ */
console.log('\n──────────────────────────────');
console.log(fail === 0 ? `全部通过：${pass} 项` : `失败 ${fail} 项 / 通过 ${pass} 项`);
process.exit(fail === 0 ? 0 : 1);
