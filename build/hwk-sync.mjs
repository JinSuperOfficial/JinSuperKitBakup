#!/usr/bin/env node
/**
 * 作业同步 CLI（apply → 部署 → 截图）
 * ===========================================================
 * 把「作业编辑器里录的作业」一条龙送上站点：
 *
 *   1. **apply**   读来源目录里的 `hwk-*.json`，和站点 `class/data/hwk/` 逐天比：
 *                  新增 / 更新（来源较新）/ 相同 / 跳过（来源较旧）/ 坏文件；
 *                  写入走 `console/lib/hwk.mjs` 的 `saveHomework()` —— 和控制台
 *                  「作业数据」面板、`部署.sh hwk` 是同一份实现（备份、清单、生成物
 *                  都按老规矩来）。
 *   2. **部署**    `build/deploy-cli.mjs full -y`（构建 → 自检 → 组装 → 热铁盒 → GitHub）。
 *   3. **screenshot** 起本地预览 + headless Chrome，截作业页整页，
 *                  默认存到 Windows 桌面 `HWK.tmp.png`（老规矩）。
 *                  同时在 `console/shots/` 留一份给网页控制台预览。
 *
 * 跑法：
 *   node build/hwk-sync.mjs                     默认来源 + 全流程
 *   node build/hwk-sync.mjs --from <dir>        指定来源（微信下载的 hwk 目录）
 *   node build/hwk-sync.mjs --plan              只预检，不写、不传、不截
 *   node build/hwk-sync.mjs --no-deploy         只 apply + 截图
 *   node build/hwk-sync.mjs --no-shot           只 apply + 部署
 *   node build/hwk-sync.mjs --force             来源比站点旧也覆盖
 *   node build/hwk-sync.mjs -y                  部署前不再确认（脚本/控制台用）
 *
 * 环境变量：JINS_HWK_SOURCE / JINS_HWK_SHOT / JINS_CHROME
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { planImport, findDefaultSource, defaultShotPath, resolveUserPath } from './lib/hwk-source.mjs';
import { captureFullPage } from './lib/screenshot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..');
const SITE_HWK = path.join(PROJECT_ROOT, 'jinsuper.rth1.xyz', 'class', 'data', 'hwk');
const SHOTS_DIR = path.join(PROJECT_ROOT, 'console', 'shots');
const LAST_FILE = path.join(SHOTS_DIR, 'last.json');

/* ── 参数 ── */
const argv = process.argv.slice(2);
const argOf = (name, dflt = '') => {
  const eq = argv.find((a) => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[i + 1] : dflt;
};
const has = (...names) => names.some((n) => argv.includes(n));

const PLAN_ONLY = has('--plan', '--dry-run');
const NO_DEPLOY = has('--no-deploy');
const NO_SHOT = has('--no-shot');
const FORCE = has('--force');
const YES = has('-y', '--yes');
const WIDTH = Number(argOf('--width', '1440')) || 1440;
const DPR = Number(argOf('--dpr', '2')) || 2;

/* 颜色只在真终端里上 */
const COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR && !has('--no-color');
const paint = (c) => (s) => (COLOR ? `\u001b[${c}m${s}\u001b[0m` : String(s));
const bold = paint(1), dim = paint(2), red = paint(31), green = paint(32), yellow = paint(33), cyan = paint(36);
const RULE = '─'.repeat(60);
const title = (s) => { console.log('\n' + bold(s)); console.log(dim(RULE)); };
const ok = (s) => console.log(green('  ✓ ') + s);
const warn = (s) => console.log(yellow('  ! ') + s);
const bad = (s) => console.log(red('  ✗ ') + s);
const note = (s) => console.log(dim('    ' + s));

const ACTION = {
  add: { text: '新增', color: green },
  update: { text: '更新', color: cyan },
  same: { text: '相同', color: dim },
  stale: { text: '跳过', color: yellow },
  bad: { text: '坏文件', color: red },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function printPlan(plan) {
  title('作业同步 · 预检');
  note('来源  ' + plan.sourceDir);
  note('站点  ' + plan.siteDir);
  console.log('');
  if (!plan.entries.length) {
    warn('来源里一个 hwk-*.json 都没有');
  } else {
    const pad = (s, n) => {
      let w = 0;
      for (const ch of String(s)) w += /[\u1100-\u115f\u2e80-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1;
      return String(s) + ' '.repeat(Math.max(0, n - w));
    };
    for (const e of plan.entries) {
      const a = ACTION[e.action] || ACTION.bad;
      console.log('  ' + a.color(a.text) + '  ' + pad(e.date || '----------', 12) + pad(e.id || e.name, 12)
        + dim(e.reason || ''));
    }
  }
  console.log('');
  const c = plan.counts;
  console.log('  新增 ' + c.add + ' · 更新 ' + c.update + ' · 相同 ' + c.same
    + ' · 跳过 ' + c.stale + ' · 坏文件 ' + c.bad);
  for (const err of plan.errors || []) bad(err);
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (a) => { rl.close(); resolve(String(a).trim()); });
  });
}

/* ── 部署：直接调 deploy-cli（和 部署.sh full -y 完全一样） ── */
function runDeployCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(HERE, 'deploy-cli.mjs'), ...args], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      env: { ...process.env, JINS_NO_TERM: '1', NO_COLOR: process.env.NO_COLOR || (process.stdout.isTTY ? '' : '1') },
    });
    child.on('error', (e) => resolve({ code: 1, error: e.message }));
    child.on('close', (code, signal) => resolve({ code: code == null ? 1 : code, signal }));
  });
}

/* ── 最近一天（截图和文件名用） ── */
function latestSiteDate() {
  try {
    const list = readJson(path.join(SITE_HWK, 'index.json'));
    if (Array.isArray(list) && list[0] && list[0].date) return String(list[0].date);
  } catch { /* 忽略 */ }
  return new Date().toISOString().slice(0, 10);
}

/** 控制台读的「最近一次」 */
function writeLast(payload) {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  fs.writeFileSync(LAST_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

async function main() {
  /* 头 */
  console.log('');
  console.log(bold('  作业同步：apply → 部署 → 截图'));
  console.log(dim('  ' + RULE));

  /* 1. 来源 + 计划 */
  const fromArg = String(argOf('--from', process.env.JINS_HWK_SOURCE || '')).trim();
  let sourceDir = '';
  if (fromArg) {
    sourceDir = resolveUserPath(fromArg);
  } else {
    const found = findDefaultSource();
    sourceDir = found.dir;
    if (!found.found) {
      bad('没找到作业来源目录（hwk-*.json）。');
      note('用 --from <目录> 指定，或把 JINS_HWK_SOURCE 指向它。');
      if (found.candidates.length) note('扫到这些候选：' + found.candidates.join('、'));
      return 2;
    }
    note('默认来源：' + sourceDir);
  }

  const plan = planImport(sourceDir, SITE_HWK);
  printPlan(plan);
  if (!plan.ok || plan.entries.some((e) => e.action === 'bad')) {
    bad('来源里有读不了的记录，先修好再来（一个字节都没写）。');
    return 2;
  }
  if (PLAN_ONLY) {
    note('--plan：只预检，不写、不传、不截图。');
    return 0;
  }

  /* 2. apply */
  const hwk = await import(path.join(PROJECT_ROOT, 'console', 'lib', 'hwk.mjs'));
  const toWrite = plan.entries.filter((e) =>
    e.action === 'add' || e.action === 'update' || (FORCE && e.action === 'stale'));
  const applied = [];
  const applyErrors = [];

  title('apply · 写进站点');
  for (const e of toWrite) {
    try {
      const res = await hwk.saveHomework({ mode: 'json', source: fs.readFileSync(e.file, 'utf8') });
      applied.push({ id: res.id, date: res.date, title: res.title, action: e.action, rel: res.rel });
      ok((e.action === 'add' ? '新增 ' : '更新 ') + res.date + ' · ' + res.id
        + (res.replaced ? '（旧版本已备份）' : ''));
    } catch (err) {
      applyErrors.push(e.id + '：' + (err && err.message ? err.message : err));
      bad(e.id + ' 写不进去：' + (err && err.message ? err.message : err));
    }
  }
  if (!toWrite.length) note('没有需要写的（都是相同 / 跳过）。');
  if (applyErrors.length) {
    bad('有 ' + applyErrors.length + ' 天写失败，先停下（部署没跑）。');
    return 2;
  }

  /* 3. 部署 */
  let deploy = { ran: false, ok: true, code: 0 };
  let doDeploy = !NO_DEPLOY;
  if (doDeploy && !YES && process.stdin.isTTY) {
    const a = await ask('  现在上传到热铁盒 + GitHub？[Y/n] ');
    if (/^n/i.test(a)) doDeploy = false;
  }
  if (doDeploy) {
    title('部署 · 构建 → 自检 → 组装 → 热铁盒 → GitHub');
    let r = await runDeployCli(['full', '-y']);
    let partial = false;
    if (r.code !== 0) {
      /* 热铁盒偶尔欠费 / 额度用完直接回 402，那时 full 会就地中止、连 GitHub 都不推。
         作业要紧：单独再推一次 GitHub Pages，让镜像站先有数据。 */
      warn('一条龙没成功（退出码 ' + r.code + '），单独重试 GitHub Pages…');
      const g = await runDeployCli(['gh', '-y']);
      partial = g.code === 0;
      if (partial) ok('GitHub Pages 已推上去（热铁盒这次没传）');
      else bad('GitHub Pages 也没推上去（退出码 ' + g.code + '）');
    }
    deploy = { ran: true, ok: r.code === 0 || partial, partial, code: r.code, signal: r.signal || null };
    if (r.code === 0) ok('部署完成');
    else if (partial) warn('只有 GitHub Pages 生效了');
    else bad('部署没成功（退出码 ' + r.code + '）');
  } else {
    note(NO_DEPLOY ? '跳过部署（--no-deploy）。' : '跳过部署。');
  }

  /* 4. 截图 */
  let shot = { ok: false, skipped: true };
  const date = latestSiteDate();
  if (!NO_SHOT) {
    const out = resolveUserPath(argOf('--out', defaultShotPath()));
    title('截图 · 整页（存桌面）');
    note('目标  ' + out);
    shot = await captureFullPage({ out, width: WIDTH, dpr: DPR, log: (s) => note(s) });
    if (shot.ok) {
      ok('截图已存：' + shot.file);
      /* 控制台预览用的那一份（不进站点、不上传） */
      try {
        fs.mkdirSync(SHOTS_DIR, { recursive: true });
        const keep = path.join(SHOTS_DIR, 'hwk-' + date + '.png');
        fs.copyFileSync(shot.file, keep);
        shot.shotsFile = keep;
        note('控制台副本：' + keep);
      } catch (e) {
        warn('控制台副本没写成：' + (e && e.message ? e.message : e));
      }
    } else {
      bad('截图失败：' + shot.error);
    }
  } else {
    note('跳过截图（--no-shot）。');
  }

  /* 5. 收尾：给控制台留一份 last.json */
  const payload = {
    at: new Date().toISOString(),
    sourceDir: plan.sourceDir,
    counts: plan.counts,
    applied,
    deploy,
    shot: shot.ok ? {
      file: shot.file, shotsFile: shot.shotsFile || '', width: shot.width, height: shot.height,
      bytes: shot.bytes, dpr: shot.dpr, date, title: shot.title,
    } : (shot.skipped ? null : { error: shot.error }),
  };
  try { writeLast(payload); } catch { /* 控制台副本失败不影响结果 */ }

  /* 总结 */
  console.log('');
  console.log(dim('  ' + RULE));
  console.log('  写入 ' + applied.length + ' 天 · 部署 ' + (deploy.ran ? (deploy.ok ? (deploy.partial ? '部分成功' : '成功') : '失败') : '跳过')
    + ' · 截图 ' + (shot.ok ? '成功' : (shot.skipped ? '跳过' : '失败')));
  if (shot.ok) console.log('  截图  ' + shot.file);
  console.log('');

  if (!deploy.ok) return 1;
  if (!shot.ok && !NO_SHOT) return 1;
  return 0;
}

main().then((code) => { process.exitCode = code; }).catch((e) => {
  bad('出错了：' + (e && e.stack ? e.stack : e));
  process.exitCode = 1;
});
