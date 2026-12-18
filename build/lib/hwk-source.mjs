/**
 * 作业来源 → 站点的「导入计划」（唯一实现）
 * ---------------------------------------------------
 * 作业先在**作业编辑器**（桌面版 / 安卓版）里录，本机库是一个和站点
 * `class/data/hwk/` 形状完全一样的目录：
 *
 *   <来源>/
 *   ├── hwk-n261023.json     一天一份
 *   ├── hwk-n261017.json
 *   ├── index.json           目录（这里**不读它**，以磁盘上的文件为准）
 *   ├── .state.json          编辑器的同步状态（dirty / lastSyncAt，不读）
 *   └── backups/             编辑器自己留的旧版本（不当来源）
 *
 * 这个模块负责两件纯逻辑的事（不写站点、不联网、不截图）：
 *
 *   1. `planImport(source, site)` 把两边逐天比一遍，给出 add / update /
 *      same / stale / bad 五种结论；
 *   2. `findDefaultSource()` 在没有 `--from` 时，去几个常见位置找
 *      「最近的 hwk 目录」（微信收到的、Downloads 里解压的）。
 *
 * 规则（和上一次人工处理时一致）：
 *   · 站点没有这天 → 新增；
 *   · 内容一样（按站点写盘格式逐字节比）→ 跳过；
 *   · 内容不一样：**来源文件比站点文件新**才覆盖，旧的记成 `stale` 并跳过
 *     —— 站点上可能有人后来补过内容（比如 10-17 多出来的「社会」），
 *     不能拿一份更早的编辑器副本把它擦掉。`--force` 才强制覆盖。
 *
 * 这里不碰 `console/`：CLI（build/hwk-sync.mjs）和网页控制台都 import 它，
 * 两边看到的计划必须是同一份。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ID_RE, nameFor, normalizeDate, dateFromId, parseLoose, dumpJson, normalizeInput,
} from '../../sync/lib/hwk-schema.mjs';

/** 一天一份文件的命名（和站点同一个口径） */
export const SOURCE_FILE_RE = /^hwk-[A-Za-z0-9._-]+\.json$/;

/** 来源比站点新多少才算「真的改过」：文件系统 mtime 有秒级/时区毛刺，留 2 秒余地 */
export const STALE_GRACE_MS = 2000;

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const read = (p) => fs.readFileSync(p, 'utf8');

function listDirSafe(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
}

/** 来源目录里所有 `hwk-*.json`（按文件名排序；`index.json` 不是一天） */
export function listSourceFiles(sourceDir) {
  return listDirSafe(sourceDir)
    .filter((d) => d.isFile() && SOURCE_FILE_RE.test(d.name))
    .map((d) => d.name)
    .sort();
}

/**
 * 逐天比对来源与站点。
 *
 * @param {string} sourceDir 作业编辑器/微信那份 hwk 目录
 * @param {string} siteDir   站点的 class/data/hwk
 * @returns {{
 *   ok: boolean, sourceDir: string, siteDir: string,
 *   entries: Array<object>, errors: string[], counts: object, latestDate: string
 * }}
 */
export function planImport(sourceDir, siteDir) {
  const errors = [];
  if (!isDir(sourceDir)) errors.push('来源目录不存在：' + sourceDir);
  if (!isDir(siteDir)) errors.push('站点作业目录不存在：' + siteDir);

  const entries = [];
  const files = isDir(sourceDir) ? listSourceFiles(sourceDir) : [];

  for (const name of files) {
    const file = path.join(sourceDir, name);
    let raw = '';
    let rec = null;
    try {
      raw = read(file);
      rec = parseLoose(raw);
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) throw new Error('顶层不是对象');
    } catch (e) {
      entries.push({
        name, file, id: '', date: '', title: '', action: 'bad',
        reason: 'JSON 读不了：' + (e && e.message ? e.message : e),
      });
      continue;
    }

    /* id / 日期：以记录里的为准；没有 id 就用文件名，没有日期就按 id 反推 */
    const idFromName = name.replace(/^hwk-/, '').replace(/\.json$/, '');
    const id = String(rec.id || idFromName).trim();
    const date = normalizeDate(rec.date) || dateFromId(id);
    const title = String(rec.title || '');
    if (!ID_RE.test(id)) {
      entries.push({ name, file, id, date, title, action: 'bad', reason: 'id 不能当文件名：' + id });
      continue;
    }
    if (!date) {
      entries.push({ name, file, id, date, title, action: 'bad', reason: '认不出日期（date 或 id 都不是 2026-10-23 这种）' });
      continue;
    }

    let canonical;
    try {
      canonical = dumpJson(normalizeInput({ mode: 'json', source: raw, id, date }).record);
    } catch (e) {
      entries.push({ name, file, id, date, title, action: 'bad', reason: '记录不合法：' + (e && e.message ? e.message : e) });
      continue;
    }

    const target = path.join(siteDir, nameFor(id));
    const srcStat = fs.statSync(file);
    const base = {
      name, file, id, date, title,
      target, targetName: nameFor(id),
      sourceMtime: srcStat.mtimeMs,
      sourceBytes: srcStat.size,
    };

    if (!isFile(target)) {
      entries.push({ ...base, action: 'add', reason: '站点还没有这一天' });
      continue;
    }

    const siteRaw = read(target);
    const siteStat = fs.statSync(target);
    if (canonical === siteRaw) {
      entries.push({ ...base, action: 'same', siteMtime: siteStat.mtimeMs, siteBytes: siteStat.size, reason: '内容一致' });
      continue;
    }

    if (srcStat.mtimeMs > siteStat.mtimeMs + STALE_GRACE_MS) {
      entries.push({
        ...base, action: 'update', siteMtime: siteStat.mtimeMs, siteBytes: siteStat.size,
        reason: '来源比站点新 ' + Math.round((srcStat.mtimeMs - siteStat.mtimeMs) / 1000) + ' 秒',
      });
    } else {
      entries.push({
        ...base, action: 'stale', siteMtime: siteStat.mtimeMs, siteBytes: siteStat.size,
        reason: '来源比站点旧，站点那份保留（要覆盖用 --force）',
      });
    }
  }

  entries.sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || '')) ||
    String(b.id || '').localeCompare(String(a.id || '')));

  const counts = { add: 0, update: 0, same: 0, stale: 0, bad: 0 };
  for (const e of entries) counts[e.action] = (counts[e.action] || 0) + 1;
  const latest = entries.find((e) => e.date) || null;

  return {
    ok: errors.length === 0,
    sourceDir,
    siteDir,
    entries,
    errors,
    counts,
    latestDate: latest ? latest.date : '',
    latestId: latest ? latest.id : '',
  };
}

/* ═══════════════════════════════════════════════════
   默认来源 / 默认截图位置
   ═══════════════════════════════════════════════════ */

/** Windows 用户目录（WSL 里通过 cmd.exe 问一次；失败返回 ''） */
let _winHome;
export function windowsHome() {
  if (process.platform === 'win32') return process.env.USERPROFILE || '';
  if (_winHome !== undefined) return _winHome;
  const env = String(process.env.JINS_WIN_HOME || '').trim();
  if (env) { _winHome = env; return _winHome; }
  _winHome = '';
  if (!fs.existsSync('/mnt/c/Windows')) return _winHome;

  try {
    const cmd = fs.existsSync('/mnt/c/Windows/System32/cmd.exe')
      ? '/mnt/c/Windows/System32/cmd.exe' : 'cmd.exe';
    const r = spawnSync(cmd, ['/d', '/c', 'echo %USERPROFILE%'], {
      cwd: '/mnt/c', encoding: 'utf8', timeout: 10000, windowsHide: true,
    });
    const line = String((r && r.stdout) || '').split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => /^[A-Za-z]:\\/.test(s));
    if (line) { _winHome = line; return _winHome; }
  } catch { /* 走下面的兜底 */ }

  /* cmd.exe 起不来/超时：挑一个真实的用户目录（有 AppData\Local\Temp 和 Desktop） */
  for (const d of listDirSafe('/mnt/c/Users')) {
    if (!d.isDirectory() || /^Default/i.test(d.name) || d.name === 'Public' || d.name === 'All Users') continue;
    const dir = path.join('/mnt/c/Users', d.name);
    if (isDir(path.join(dir, 'AppData', 'Local', 'Temp')) && isDir(path.join(dir, 'Desktop'))) {
      _winHome = 'C:\\Users\\' + d.name;
      break;
    }
  }
  return _winHome;
}

/**
 * 用户在命令行/控制台里给的路径：Windows 写法（`I:\\xxx`）在 WSL 里
 * 自动换成 `/mnt/i/xxx`；其余按当前目录解析成绝对路径。
 */
export function resolveUserPath(p) {
  const s = String(p == null ? '' : p).trim();
  if (!s) return '';
  if (/^[A-Za-z]:[\\/]/.test(s) && process.platform !== 'win32' && fs.existsSync('/mnt/c/Windows')) {
    return path.resolve(winToWsl(s));
  }
  return path.resolve(s);
}

/** `C:\Users\30394` → `/mnt/c/Users/30394`（不是 WSL 路径形态就原样返回） */
export function winToWsl(p) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(String(p || ''));
  if (!m) return String(p || '');
  return '/mnt/' + m[1].toLowerCase() + '/' + m[2].replace(/\\/g, '/');
}

const looksLikeHwkDir = (dir) => {
  if (!isDir(dir)) return false;
  const names = listDirSafe(dir)
    .filter((d) => d.isFile() && SOURCE_FILE_RE.test(d.name))
    .map((d) => d.name);
  return names.length > 0;
};

function newestMtime(dir) {
  let newest = 0;
  for (const name of listSourceFiles(dir)) {
    try { newest = Math.max(newest, fs.statSync(path.join(dir, name)).mtimeMs); } catch { /* 忽略 */ }
  }
  return newest;
}

/**
 * 几个常见位置里的候选 hwk 目录。只扫固定几层，不去递归整个盘
 * （微信的 msg 目录动辄几十 GB）。
 */
export function sourceCandidates() {
  const out = [];
  const push = (dir) => { if (dir && isDir(dir) && !out.includes(dir)) out.push(dir); };
  const home = os.homedir();

  if (process.platform === 'win32') {
    const up = process.env.USERPROFILE || home;
    const bases = [
      path.join(up, 'Documents', 'xwechat_files'),
      path.join(up, 'Documents', 'WeChat Files'),
      path.join(up, 'xwechat_files'),
      path.join(up, 'Downloads'),
      path.join(up, 'Desktop'),
    ];
    for (const base of bases) scanBase(base, push, true);
  } else {
    for (const drive of ['c', 'd', 'e', 'f', 'g', 'h']) {
      for (const base of [
        `/mnt/${drive}/@FILE/xwechat_files`,
        `/mnt/${drive}/xwechat_files`,
        `/mnt/${drive}/Documents/xwechat_files`,
        `/mnt/${drive}/Documents/WeChat Files`,
        `/mnt/${drive}/WeChat Files`,
      ]) scanBase(base, push, true);
    }
    for (const base of [path.join(home, 'Downloads'), path.join(home, 'Desktop'), home]) {
      for (const d of [path.join(base, 'hwk'), base]) push(d);
      for (const d of listDirSafe(base)) {
        if (d.isDirectory()) push(path.join(base, d.name, 'hwk'));
      }
    }
  }
  return out;
}

/** 从微信 / WeChat 的根往下找 `msg/file/<月>/hwk` 与 `FileStorage/File/<月>/hwk` */
function scanBase(base, push, deep) {
  if (!isDir(base)) return;
  /* 根目录本身就是 hwk（Downloads/Desktop 那种） */
  if (path.basename(base) === 'hwk') { push(base); return; }
  for (const child of listDirSafe(base)) {
    if (!child.isDirectory()) continue;
    const dir = path.join(base, child.name);
    if (path.basename(dir) === 'hwk') { push(dir); continue; }
    if (!deep) continue;
    const m1 = path.join(dir, 'msg', 'file');
    const m2 = path.join(dir, 'FileStorage', 'File');
    for (const mid of [m1, m2]) {
      if (!isDir(mid)) continue;
      for (const month of listDirSafe(mid)) {
        if (month.isDirectory()) push(path.join(mid, month.name, 'hwk'));
      }
    }
    /* 少数微信版本多一层 `<账号>/msg/file/<月>/<文件>`，这里不深挖文件 */
  }
}

/**
 * 找默认来源：环境变量 `JINS_HWK_SOURCE` 优先；否则取候选里
 * **最新一天的文件 mtime 最大**的那个（同一个月里最新的那份）。
 * @returns {{dir:string, candidates:string[], found:boolean}}
 */
export function findDefaultSource() {
  const env = String(process.env.JINS_HWK_SOURCE || '').trim();
  if (env) {
    const dir = path.resolve(env);
    return { dir, candidates: [dir], found: looksLikeHwkDir(dir) };
  }
  const candidates = sourceCandidates().filter(looksLikeHwkDir);
  let best = '';
  let bestMs = -1;
  for (const dir of candidates) {
    const ms = newestMtime(dir);
    if (ms > bestMs) { bestMs = ms; best = dir; }
  }
  return { dir: best, candidates, found: !!best };
}

/**
 * 截图默认存哪儿：Windows 桌面 `HWK.tmp.png`（老规矩）。
 * `JINS_HWK_SHOT` 可以覆盖；不是桌面环境就退回当前目录。
 */
export function defaultShotPath() {
  const env = String(process.env.JINS_HWK_SHOT || '').trim();
  if (env) return path.resolve(env);

  if (process.platform === 'win32') {
    const up = process.env.USERPROFILE || os.homedir();
    return path.join(up, 'Desktop', 'HWK.tmp.png');
  }
  const wh = windowsHome();
  if (wh) {
    const desktop = winToWsl(path.join(wh, 'Desktop'));
    if (isDir(desktop)) return path.join(desktop, 'HWK.tmp.png');
  }
  const homeDesktop = path.join(os.homedir(), 'Desktop');
  if (isDir(homeDesktop)) return path.join(homeDesktop, 'HWK.tmp.png');
  return path.join(process.cwd(), 'HWK.tmp.png');
}
