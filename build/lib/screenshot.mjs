/**
 * 整页截图（作业页用）
 * ---------------------------------------------------
 * 目标：一张**从页头到页脚**的长图，存成 PNG，不依赖 Playwright/Puppeteer。
 *
 * 这台机器（WSL）上没有 Linux Chromium，但 **Windows 侧有 Chrome/Edge**：
 * WSL2 的 mirrored networking 让两侧共用 127.0.0.1，所以可以
 *   起本地静态服务（WSL）→ 用 Windows Chrome 的 CDP 连过去 → 截全页。
 * 这也是上次人工截图走通的那条路；这里把它固化成代码。
 *
 * 步骤：
 *   1. `node build/.serve.mjs <port>` 起站点（要 fetch 作业数据，file:// 不行）；
 *   2. 起 headless Chrome，开 `--remote-debugging-port`；
 *   3. 通过 CDP 打开作业页，等字体 / 图片 / 作业表出现；
 *   4. 先量 `document.scrollHeight`，再把视口调成那么高，最多迭代 3 次；
 *   5. `Page.captureScreenshot({captureBeyondViewport, clip})` 出全页 PNG；
 *   6. `Browser.close` + 收服务（不留后台进程）。
 *
 * 跨平台：Windows 原生用 `%ProgramFiles%` 的 Chrome/Edge；macOS 用
 * `/Applications/Google Chrome.app`；Linux 用 PATH 里的 chrome/chromium。
 * 找不到浏览器时**不静默**：返回 `{ok:false,error}`，由调用方决定是警告还是失败。
 */
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { windowsHome, winToWsl } from './hwk-source.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** WSL（Linux 进程 + /mnt/c/Windows 存在） */
export function isWsl() {
  return process.platform === 'linux' && fs.existsSync('/mnt/c/Windows');
}

/** 一个当前空闲的本机端口 */
export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** 找浏览器：JINS_CHROME 优先，然后按平台给常见路径 */
export function findChrome() {
  const env = String(process.env.JINS_CHROME || '').trim();
  const list = [];
  if (env) list.push(env);

  if (isWsl()) {
    for (const p of [
      '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe',
      '/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      '/mnt/c/Program Files/Microsoft/Edge/Application/msedge.exe',
      '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ]) list.push(p);
  } else if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    for (const p of [
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      local && path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ].filter(Boolean)) list.push(p);
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    list.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    for (const p of [
      '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
    ]) list.push(p);
  }

  for (const p of list) {
    if (exists(p)) return p;
  }
  return '';
}

/* ═══════════════════════════════════════════════════
   本地静态服务
   ═══════════════════════════════════════════════════ */

async function startSiteServer(port, log = () => {}) {
  const script = path.join(PROJECT_ROOT, 'build', '.serve.mjs');
  const child = spawn(process.execPath, [script, String(port)], {
    cwd: PROJECT_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  let out = '';
  child.stdout.on('data', (c) => { out += String(c); });
  child.stderr.on('data', (c) => { out += String(c); });

  const url = `http://127.0.0.1:${port}/class/homework.html`;
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
      if (res.ok) return { child, url, port };
    } catch { /* 还没起来 */ }
    await sleep(120);
  }
  try { child.kill('SIGTERM'); } catch { /* 忽略 */ }
  throw new Error('本地预览没起来（端口 ' + port + '）：' + out.trim().split(/\r?\n/).slice(-3).join(' / '));
}

/* ═══════════════════════════════════════════════════
   Chrome + CDP
   ═══════════════════════════════════════════════════ */

/** 等 Chrome 把 `DevToolsActivePort` 写进 profile：第一行是端口 */
async function waitForDevToolsPort(profileDir, timeoutMs = 20000) {
  const file = path.join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const text = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
      const port = Number(text[0]);
      if (Number.isInteger(port) && port > 0) return port;
    } catch { /* 还没写 */ }
    await sleep(150);
  }
  throw new Error('Chrome 没写出 DevToolsActivePort（' + profileDir + '）');
}

async function waitForCdp(port, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(800) });
      if (res.ok) return await res.json();
    } catch { /* 还没起 */ }
    await sleep(150);
  }
  throw new Error('Chrome 的调试端口没起来（' + port + '）');
}

/** 极简 CDP 客户端：一条 WebSocket、命令表 + 事件等待 */
function cdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const waiters = new Map();
  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (e) => reject(new Error('CDP WebSocket 连不上：' + (e && e.message ? e.message : '')));
  });
  /* ws 一关（Browser.close 之后就是这样），把所有挂着的命令 reject 掉，
     否则 await 永远不返回 —— 整个 CLI 就卡在 finally 里 */
  ws.onclose = () => {
    for (const [id, p] of pending) {
      pending.delete(id);
      p.reject(new Error('CDP 连接已断开'));
    }
  };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    } else if (m.method) {
      const list = waiters.get(m.method);
      if (list && list.length) list.shift()(m.params);
    }
  };
  return {
    ready,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    once(method) {
      return new Promise((resolve) => {
        if (!waiters.has(method)) waiters.set(method, []);
        waiters.get(method).push(resolve);
      });
    },
    close() { try { ws.close(); } catch { /* 忽略 */ } },
  };
}

/** 用浏览器级 CDP 关掉 Chrome（比 SIGTERM 干净，不会留下后台进程） */
async function closeBrowser(port) {
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/json/version`,
      { signal: AbortSignal.timeout(3000) })).json();
    if (info && info.webSocketDebuggerUrl) {
      const c = cdpClient(info.webSocketDebuggerUrl);
      await Promise.race([c.ready, sleep(3000)]);
      /* Browser.close 正常不返回结果（浏览器直接关），最多等 3 秒 */
      await Promise.race([c.send('Browser.close').catch(() => {}), sleep(3000)]);
      c.close();
      return;
    }
  } catch { /* 退到 kill */ }
}

/** 页面稳定：字体 + 图片 + 作业表出现 + 一小段静置 */
async function settle(c) {
  await c.send('Runtime.evaluate', {
    awaitPromise: true,
    expression: `(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      await document.fonts.ready.catch(() => {});
      const imgs = [...document.images];
      await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => {
        img.onload = img.onerror = r;
      })));
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) {
        if (document.querySelector('[data-subject], .rv-tr, #hwkList li')) break;
        await sleep(100);
      }
      await sleep(900);
      return true;
    })()`,
  });
}

/* ═══════════════════════════════════════════════════
   对外：截一张整页
   ═══════════════════════════════════════════════════ */

/**
 * @param {object} o
 * @param {string} o.out        PNG 落盘路径（目录会按需创建）
 * @param {string} [o.url]      直接给完整 URL（给了就不再起本地站点服务）
 * @param {string} [o.page]     相对站点根的页面，默认 /class/homework.html
 * @param {number} [o.width]    CSS 宽度，默认 1440
 * @param {number} [o.dpr]      设备像素比，默认 2（2880px 宽，字够清楚）
 * @param {(s:string)=>void} [o.log]
 * @returns {Promise<{ok:boolean,file?:string,width?:number,height?:number,bytes?:number,title?:string,url?:string,chrome?:string,error?:string}>}
 */
export async function captureFullPage(o = {}) {
  const log = o.log || (() => {});
  const out = path.resolve(o.out || path.join(process.cwd(), 'HWK.tmp.png'));
  const page = o.page || '/class/homework.html';
  const width = Number(o.width) || 1440;
  const dpr = Number(o.dpr) || 2;

  const chrome = findChrome();
  if (!chrome) {
    return {
      ok: false,
      error: '找不到 Chrome/Edge。设 JINS_CHROME=<浏览器可执行文件> 后重试。',
    };
  }

  fs.mkdirSync(path.dirname(out), { recursive: true });

  const directUrl = String(o.url || '').trim();
  const sitePort = directUrl ? 0 : await freePort();
  let server = null;
  let chromeProc = null;
  let cdpPort = 0;
  let profileWin = '';
  let profileUnix = '';
  try {
    if (!directUrl) {
      log('起本地预览服务（端口 ' + sitePort + '）');
      const site = await startSiteServer(sitePort, log);
      server = site.child;
    }

    /* 端口交给 Chrome 自己挑（--remote-debugging-port=0），再读 profile 里的
       DevToolsActivePort —— WSL 的 freePort() 只证明 Linux 侧空闲，
       同一个端口在 Windows 侧可能被 Hyper-V 保留区占着（Chrome 会直接退出）。 */
    /* Chrome 在 Windows 侧跑时，--user-data-dir 必须是 Windows 路径。
       o.profileWin 允许调用方指定一个**已存在**的目录（WSL 里 C:\Temp 不可写、或 sandbox
       只放行工作区时用；比如 \\wsl.localhost\<发行版>\… 这种 UNC 路径）。
       给了就用它，没给还是 Windows 临时目录。 */
    const wsl = isWsl();
    const winHome = wsl ? windowsHome() : '';
    const wantWin = String(o.profileWin || '').trim();
    const wantUnix = String(o.profileUnix || '').trim();
    if (wsl && !winHome && !wantWin) {
      throw new Error('WSL 里问不到 Windows 用户目录（cmd.exe 超时）。设 JINS_WIN_HOME=C:\\Users\\<名字> 再试。');
    }
    if (wsl && (wantWin || winHome)) {
      if (wantWin) {
        /* 调用方指定了 profile（比如沙箱只放行工作区时，用
           \\wsl.localhost\<发行版>\home\… 这种 UNC 路径；9p 慢一点，但能写）。
           给了 profileUnix 就按它建目录 / 清理，否则按盘符换算。 */
        profileWin = wantWin.replace(/[\\/]+$/, '');
        profileUnix = wantUnix || winToWsl(profileWin);
        fs.mkdirSync(profileUnix, { recursive: true });
      } else {
        const rand = Math.random().toString(36).slice(2, 8);
        profileWin = winHome.replace(/[\\/]+$/, '')
          + '\\AppData\\Local\\Temp\\jins-hwk-shot-' + process.pid + '-' + rand;
        profileUnix = winToWsl(profileWin);
        fs.mkdirSync(profileUnix, { recursive: true });
      }
    } else {
      profileUnix = fs.mkdtempSync(path.join(os.tmpdir(), 'jins-hwk-shot-'));
      profileWin = profileUnix;
    }

    /* 截线上站点时经常要走代理（这台机器的 WSL 里在 127.0.0.1:7890）；
       截本地预览服务则必须直连，否则代理会把 127.0.0.1 也接管掉。 */
    const proxy = String(o.proxy || process.env.JINS_CHROME_PROXY || '').trim();
    const proxyArg = proxy === 'system'
      ? null                                             /* 用 Windows 的系统代理 */
      : ((!directUrl || !proxy) ? '--no-proxy-server' : '--proxy-server=' + proxy);

    const args = [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--no-first-run', '--no-default-browser-check',
      ...(proxyArg ? [proxyArg] : []),
      ...(Array.isArray(o.extraArgs) ? o.extraArgs : []),
      '--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1',
      '--user-data-dir=' + profileWin,
      'about:blank',
    ];
    log('起 headless Chrome（端口由 Chrome 自己挑）');
    chromeProc = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe'], detached: false });
    let chromeErr = '';
    if (chromeProc.stderr) chromeProc.stderr.on('data', (c) => { chromeErr += String(c); });
    let chromeExit = null;
    chromeProc.on('exit', (code) => { chromeExit = code; });

    try {
      cdpPort = await waitForDevToolsPort(profileUnix, 20000);
      await waitForCdp(cdpPort, 8000);
    } catch (e) {
      const tail = chromeErr.trim().split(/\r?\n/).slice(-4).join(' / ');
      throw new Error((e && e.message ? e.message : 'Chrome 没起来')
        + (tail ? ' · Chrome 输出：' + tail : '')
        + (chromeExit != null ? ' · 退出码 ' + chromeExit : ''));
    }

    /* 新建标签页：新版 Chrome 的 /json/new 要 PUT */
    const tab = await (await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: 'PUT' })).json();
    const c = cdpClient(tab.webSocketDebuggerUrl);
    await c.ready;

    await c.send('Page.enable');
    await c.send('Runtime.enable');
    await c.send('Emulation.setDeviceMetricsOverride', {
      width, height: 900, deviceScaleFactor: dpr, mobile: false,
    });

    const loaded = c.once('Page.loadEventFired');
    const url = directUrl || `http://127.0.0.1:${sitePort}${page}`;
    await c.send('Page.navigate', { url });
    await Promise.race([loaded, sleep(12000)]);
    await settle(c);

    const measure = async () => (await c.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const d = document.documentElement, b = document.body;
        return {
          h: Math.max(d.scrollHeight, b.scrollHeight, d.offsetHeight, b.offsetHeight),
          w: Math.max(d.scrollWidth, b.scrollWidth),
          title: document.title,
          text: (b.innerText || '').length
        };
      })()`,
    })).result.value;

    let info = await measure();
    log('页面：' + info.title + ' · ' + info.w + '×' + info.h + ' CSS px');
    const probeText = o.probeText
      ? (await c.send('Runtime.evaluate', { returnByValue: true, expression: 'document.body.innerText.slice(0, 6000)' })).result.value
      : '';
    let fullH = Math.min(Math.max(info.h, 900), 20000);

    /* 视口拉高后布局可能再长一点（100vh 之类），量到稳定为止 */
    for (let i = 0; i < 3; i++) {
      await c.send('Emulation.setDeviceMetricsOverride', {
        width, height: fullH, deviceScaleFactor: dpr, mobile: false,
      });
      await sleep(500);
      info = await measure();
      if (info.h <= fullH + 1) break;
      fullH = Math.min(info.h, 20000);
    }

    await sleep(300);
    const shot = await c.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: fullH, scale: 1 },
    });
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    c.close();

    const bytes = fs.statSync(out).size;
    log('已截图：' + out + '（' + width + '×' + fullH + ' CSS · ' + dpr + 'x · ' + (bytes / 1024 / 1024).toFixed(2) + ' MB）');

    return {
      ok: true, file: out, width, height: fullH, dpr, bytes,
      title: info.title, url, chrome, text: probeText,
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e), file: out, chrome };
  } finally {
    if (cdpPort) await closeBrowser(cdpPort).catch(() => {});
    if (chromeProc) {
      await sleep(400);
      try { chromeProc.kill(); } catch { /* 忽略 */ }
    }
    if (server) { try { server.kill('SIGTERM'); } catch { /* 忽略 */ } }
    if (profileUnix) {
      /* Chrome 的 profile 有几十 MB，走 WSL 的 Windows 盘（9p）同步删要几分钟，
         删着删着 CLI 就像卡死了。丢给一个 detached 子进程慢慢删，主流程立刻返回。 */
      try {
        const child = spawn(process.execPath, ['-e',
          'try{require("fs").rmSync(process.argv[1],{recursive:true,force:true})}catch{}',
          profileUnix], { detached: true, stdio: 'ignore' });
        child.unref();
      } catch { /* 删不掉就留着，下次 /tmp 清理时再收 */ }
    }
  }
}
