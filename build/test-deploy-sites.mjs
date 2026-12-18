#!/usr/bin/env node
/**
 * build/test-deploy-sites.mjs —— 「部署到哪几个站」这件事的静态 + 组装断言
 * ===========================================================
 * 背景：热铁盒里每个站点都是**独立的一份存储**。主站那套 86MB 的 dist/ 不能、
 * 也不需要整个发到作业专用域名（homework.jinsuper.cn）上 —— 那边只要一个外壳页。
 *
 * 这条链由四个文件共同保证，少一处就会静默走偏（传错目录 / 传整站）：
 *   1. rth-sites.json            外壳站那条要带 outdir + shell
 *   2. build/lib/site-shell.mjs  组装 dist-homework/（内容没变不写盘）
 *   3. build/prep-deploy.mjs     组装 dist/ 之后顺手组装它
 *   4. build/deploy.mjs          对带 outdir 的站传 --outdir
 *
 * 另外钉住外壳页本身：iframe 指向主站作业页、透传 query、不引外部资源、
 * 不被误写成 /better-theme/（那是 design skill 的名字，不是站内路径）。
 *
 * 跑法：node build/test-deploy-sites.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareShellOut, SHELL_OUT_DIR, SHELL_SRC } from './lib/site-shell.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SITE = path.join(ROOT, 'jinsuper.rth1.xyz');

let pass = 0, fail = 0;
const ok = (m) => { pass++; console.log('  ✓ ' + m); };
const bad = (m) => { fail++; console.log('  ✗ ' + m); };
const check = (m, cond, extra) => (cond ? ok(m + (extra ? '：' + extra : '')) : bad(m + (extra ? '：' + extra : '')));

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jins-shell-'));
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* 忽略 */ } });

/* ═══════════ A. 站点清单 ═══════════ */
console.log('\n── A. rth-sites.json ──');
const sitesFile = path.join(ROOT, 'rth-sites.json');
const cfg = JSON.parse(fs.readFileSync(sitesFile, 'utf8'));
const sites = (cfg.sites || []).map((s) => (typeof s === 'string' ? { site: s } : s));
check('至少两个站', sites.length >= 2, sites.map((s) => s.site).join(' / '));
check('每个站都有 site 字段', sites.every((s) => s && typeof s.site === 'string' && s.site));
check('站名不重复', new Set(sites.map((s) => s.site)).size === sites.length);

const shellSite = sites.find((s) => s.shell);
check('有一个外壳站（shell: true）', !!shellSite, shellSite && shellSite.site);
check('外壳站就是作业专用域名', !!shellSite && shellSite.site === 'homework.jinsuper.cn' &&
  (shellSite.domains || []).includes('homework.jinsuper.cn'));
check('外壳站的 outdir 和 site-shell 里那个常量一致', !!shellSite && shellSite.outdir === SHELL_OUT_DIR,
  shellSite && shellSite.outdir);

/* 主站那两条不许带 outdir：带了就等于每次只传一个小目录，整站更新会静默失效 */
const mainSites = sites.filter((s) => !s.shell);
check('非外壳站都不写 outdir（不然整站会只传一部分）', mainSites.every((s) => !s.outdir));

/* ═══════════ B. 组装 dist-homework/ ═══════════ */
console.log('\n── B. 组装外壳目录 ──');
check('外壳模板在', fs.existsSync(SHELL_SRC), path.relative(ROOT, SHELL_SRC));
{
  const outDir = path.join(TMP, 'out');
  const first = prepareShellOut({ siteRoot: SITE, outDir });
  const index = path.join(outDir, 'index.html');
  check('第一次组装写出了 index.html', fs.existsSync(index));
  check('index.html 和模板逐字节一致',
    fs.readFileSync(index).equals(fs.readFileSync(SHELL_SRC)));
  check('顺手带上了站点图标（favicon / apple-touch-icon）',
    fs.existsSync(path.join(outDir, 'favicon.svg')) && fs.existsSync(path.join(outDir, 'apple-touch-icon.svg')));
  check('第一次有写入记录', first.written.length > 0, first.written.join('、'));
  check('站点根里没有缺文件', first.missing.length === 0, first.missing.join('、') || '齐');

  const second = prepareShellOut({ siteRoot: SITE, outDir });
  check('第二次组装一个文件都不写（幂等，mtime 才稳）', second.written.length === 0,
    second.written.join('、') || '没写');
}

/* ═══════════ C. 外壳页本身 ═══════════ */
console.log('\n── C. 外壳页 ──');
const shellHtml = fs.readFileSync(SHELL_SRC, 'utf8');
check('iframe 指向主站的作业页',
  /<iframe[^>]+src="https:\/\/www\.jinsuper\.cn\/class\/homework\.html\?skin=deepseek"/.test(shellHtml));
check('默认带 DeepSeek 皮肤（?skin=deepseek）', /skin=deepseek/.test(shellHtml));
check('外壳自己的 query 会透传给作业页',
  /URLSearchParams/.test(shellHtml) && /p\.set\('skin'/.test(shellHtml) &&
  /\['theme','appearance','accent','layout'\]/.test(shellHtml));
check('没有 /better-theme/ 这种路径（那是 design skill 的名字，不是站内目录）',
  !/\/better-theme\//.test(shellHtml) && !/src=["'][^"']*better-theme/i.test(shellHtml));
check('不引外部脚本 / 字体 / CDN',
  !/<script[^>]+src=["']https?:/i.test(shellHtml) && !/@font-face/i.test(shellHtml) &&
  !/(cdn\.|unpkg|jsdelivr)/i.test(shellHtml));
check('viewport 带 viewport-fit=cover',
  /<meta\s+name="viewport"[^>]*viewport-fit=cover/.test(shellHtml));
check('有 prefers-reduced-motion 兜底', /@media \(prefers-reduced-motion: reduce\)/.test(shellHtml));
check('圆角不超过 12px（--r-card 是 12px）', /--r-card:\s*12px/.test(shellHtml));
check('暗色是跟随系统的（@media prefers-color-scheme: dark）', /@media \(prefers-color-scheme: dark\)/.test(shellHtml));
check('iframe 有 title（屏读要念得出来）', /<iframe[^>]+title="八年\(11\)班作业"/.test(shellHtml));

/* ═══════════ D. 接线 ═══════════ */
console.log('\n── D. 组装 / 部署接线 ──');
const prep = fs.readFileSync(path.join(ROOT, 'build/prep-deploy.mjs'), 'utf8');
check('prep-deploy 会组装外壳目录', /prepareShellOut/.test(prep) && /SHELL_OUT_DIR/.test(prep));
const deploy = fs.readFileSync(path.join(ROOT, 'build/deploy.mjs'), 'utf8');
check('deploy 对带 outdir 的站传 --outdir',
  /if \(outdir\) args\.push\('--outdir', outdir\)/.test(deploy));
check('传的是相对路径（CLI 拒绝绝对路径）', /path\.relative\(projectRoot, path\.resolve\(projectRoot/.test(deploy));
check('deploy 的 outdir 是从 rth-sites.json 读的', /entry\.outdir/.test(deploy));
const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
check('dist-homework/ 进了 .gitignore', /^dist-homework\/?$/m.test(gitignore));
const cloud = fs.readFileSync(path.join(ROOT, 'console/lib/cloud.mjs'), 'utf8');
check('控制台的域名下拉框会过滤掉外壳站', /filter\(\(s\) => !s\.shell\)/.test(cloud));

/* ═══════════ 收尾 ═══════════ */
console.log('\n合计 ' + (pass + fail) + ' 项：通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
