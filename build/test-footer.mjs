#!/usr/bin/env node
/**
 * build/test-footer.mjs —— 站点页脚：模板 / 装机清单 / 各页面的一致性
 * =================================================================
 * 页脚的「真话」只有两处（模板 + 样式表），其余全是生成物。这份测试钉住：
 *
 *   ① 模板本身：只有一对标记、四栏、版权行、用户协议链接、坏链已修
 *   ② 样式表：不写死颜色（全走 token）、有手机断点、有宽度上限
 *   ③ 装机清单：站点里每个 html 都能归到「装 / 生成物 / 豁免」之一
 *   ④ 每个手写页面：页脚块和模板逐字一致（跑过 gen-footer）、引用带版本号的样式
 *   ⑤ 幂等：再注入一次不会变（不然每次组装都改一遍 mtime，部署增量全废）
 *   ⑥ 生成物：build.mjs 真的会给 p/index.html / p/docs.html 注入
 *
 * 不测的：视觉效果。页脚长什么样靠人眼看截图。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PROJECT_ROOT, CONFIG_REL, TEMPLATE_REL, CSS_REL, CSS_HREF,
  MARK_START, MARK_END, readRegion, renderBlock, cssVersion,
  injectCss, injectBlock, planPage, listSitePages, classify, readConfig,
} from './lib/footer.mjs';

const SITE = path.join(PROJECT_ROOT, 'jinsuper.rth1.xyz');
const read = (rel) => fs.readFileSync(path.isAbsolute(rel) ? rel : path.join(PROJECT_ROOT, rel), 'utf8');

/* ═══════════════ ① 模板 ═══════════════ */

test('模板里只有一对页脚标记', () => {
  const html = read(TEMPLATE_REL);
  const starts = html.match(/<!--\s*@footer:start/g) || [];
  const ends = html.match(/<!--\s*@footer:end/g) || [];
  assert.equal(starts.length, 1, `${TEMPLATE_REL}：@footer:start 应该只有一处，实际 ${starts.length}`);
  assert.equal(ends.length, 1, `${TEMPLATE_REL}：@footer:end 应该只有一处，实际 ${ends.length}`);
  assert.ok(html.indexOf('@footer:start') < html.indexOf('@footer:end'), '结束标记在开始标记之前');
});

test('模板区里是四栏 + 版权行 + 用户协议链接', () => {
  const region = readRegion().join('\n');
  assert.match(region, /<footer class="mf"/, '缺 <footer class="mf">');
  assert.match(region, /role="contentinfo"/, '缺 role="contentinfo"');
  assert.equal((region.match(/class="mf-col"/g) || []).length, 4, '应该是四栏');
  for (const title of ['核心产品', '平台与网络', 'AI 与开发者服务', '开源项目']) {
    assert.ok(region.includes(title), `缺栏目「${title}」`);
  }
  assert.match(region, /©Copyright 2026 金旭/, '缺版权行');
  assert.match(region, /href="\/docs\/terms\.html"/, '版权行要能链到用户协议');
});

test('页脚里的链接都是合法地址，坏链已修', () => {
  const region = readRegion().join('\n');
  const hrefs = [...region.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 10, '链接太少，模板是不是被截断了');
  assert.ok(!region.includes('{$rthSuffix}'), '模板里还留着没渲染的 {$rthSuffix} 占位符');
  for (const href of hrefs) {
    assert.ok(/^https:\/\/|^\//.test(href), `页脚链接应该是 https:// 或站内绝对路径：${href}`);
    assert.ok(!/^https:\/\/jinsuper\{/.test(href), `坏链：${href}`);
  }
});

/* ═══════════════ ② 样式表 ═══════════════ */

test('页脚样式表存在、不写死颜色、颜色全走 token', () => {
  const css = read(CSS_REL);
  assert.match(css, /\.mf\{/, '找不到 .mf 规则');
  assert.match(css, /max-width:\s*var\(--mf-max/, '.mf 要有宽度上限（和正文列对齐）');
  /* 颜色只许出现在 var(...) 里；@media print 那几行是唯一的例外（打印用纯黑） */
  const printAt = css.indexOf('@media print');
  const screen = printAt >= 0 ? css.slice(0, printAt) : css;
  const hex = [...screen.matchAll(/#[0-9A-Fa-f]{3,8}\b/g)].map((m) => m[0]);
  assert.deepEqual(hex, [], `样式表里写死了颜色：${[...new Set(hex)].join(', ')} —— 一律走 token`);
  const rgb = [...screen.matchAll(/rgba?\(\s*\d/g)].map((m) => m[0]);
  assert.deepEqual(rgb, [], `样式表里写死了 rgba 数字：${rgb.length} 处`);
});

test('页脚样式表带手机断点与触摸友好高度', () => {
  const css = read(CSS_REL);
  assert.match(css, /@media \(max-width:\s*767px\)/, '缺手机断点（统一口径 767px）');
  assert.match(css, /@media \(max-width:\s*420px\)/, '缺窄屏断点（420px）');
  assert.match(css, /prefers-reduced-motion/, '缺 prefers-reduced-motion 兜底');
  const mobile = css.slice(css.indexOf('@media (max-width: 767px)'));
  const m = mobile.match(/\.mf-col a\{[\s\S]*?min-height:\s*(\d+)px/);
  assert.ok(m, '手机上页脚链接要有点击高度（min-height）');
  assert.ok(Number(m[1]) >= 40, `手机上页脚链接只有 ${m[1]}px 高，点起来太窄（至少 40px）`);
});

/* ═══════════════ ③ 装机清单 ═══════════════ */

test('装机清单：站点里每个 html 都有归宿', () => {
  const config = readConfig(PROJECT_ROOT);
  const pages = listSitePages(PROJECT_ROOT);
  const buckets = classify(config, pages);
  assert.deepEqual(
    buckets.unaccounted,
    [],
    `这些页面没登记（加到 ${CONFIG_REL} 的 pages 或 skip）：${buckets.unaccounted.join(', ')}`,
  );
  /* pages / generated / skip 不能重复登记同一页 */
  const seen = new Map();
  for (const rel of [...(config.pages || []), ...(config.generated || [])]) {
    assert.ok(!seen.has(rel), `${rel} 在清单里登记了两次`);
    seen.set(rel, true);
    assert.ok(fs.existsSync(path.join(SITE, rel)), `清单里的页面不存在：${rel}`);
  }
});

test('清单里的手写页面都在站点里，生成物都在 build.mjs 的注入范围内', () => {
  const config = readConfig(PROJECT_ROOT);
  for (const rel of config.generated || []) {
    assert.ok(['p/index.html', 'p/docs.html'].includes(rel), `未知的生成物：${rel}`);
  }
  const buildSrc = read('build/build.mjs');
  assert.match(buildSrc, /from '\.\/lib\/footer\.mjs'/, 'build.mjs 没引入页脚模块');
  assert.match(buildSrc, /footerBlock\(footerCss\(html\)\.html\)/, 'build.mjs 写生成物时没注入页脚');
});

/* ═══════════════ ④ 各页面一致 ═══════════════ */

test('每个手写页面的页脚都和模板逐字一致，且引用了当前版本的样式表', () => {
  const config = readConfig(PROJECT_ROOT);
  const version = cssVersion(PROJECT_ROOT);
  const bad = [];
  for (const rel of config.pages) {
    const plan = planPage(PROJECT_ROOT, rel);
    if (plan.mode !== 'same') bad.push(`${rel}（${plan.mode}）`);
    const html = read(path.join(SITE, rel));
    if (!html.includes(`${CSS_HREF}?v=${version}`)) bad.push(`${rel}（样式表引用不是 ?v=${version}）`);
  }
  assert.deepEqual(bad, [],
    `这些页面没跟上模板，跑一次 node build/gen-footer.mjs：\n  ${bad.join('\n  ')}`);
});

test('页脚块每页只出现一次，样式表只引一次', () => {
  const config = readConfig(PROJECT_ROOT);
  for (const rel of config.pages) {
    const html = read(path.join(SITE, rel));
    assert.equal((html.match(/<!--\s*@footer:start/g) || []).length, 1, `${rel}：页脚块出现了不止一次`);
    assert.equal((html.match(/<!--\s*@footer:end/g) || []).length, 1, `${rel}：结束标记出现了不止一次`);
    const links = html.match(/<link[^>]+href="\/lib\/footer\.css[^"]*"/g) || [];
    assert.equal(links.length, 1, `${rel}：footer.css 引了 ${links.length} 次（应该 1 次）`);
  }
});

/* ═══════════════ ⑤ 幂等 ═══════════════ */

test('再注入一次不会变（幂等）', () => {
  const config = readConfig(PROJECT_ROOT);
  for (const rel of config.pages.slice(0, 6)) {
    const html = read(path.join(SITE, rel));
    const once = injectBlock(injectCss(html).html).html;
    const twice = injectBlock(injectCss(once).html).html;
    assert.equal(twice, once, `${rel}：重复注入会改动文件`);
  }
});

/* ═══════════════ ⑥ 别的页面 ═══════════════ */

test('站点里没有页面手写一份自己的页脚（避免两份页脚）', () => {
  /* 排除：豁免清单里的页面、博客文章产物（自带博客外壳页脚）。 */
  const config = readConfig(PROJECT_ROOT);
  const pages = listSitePages(PROJECT_ROOT);
  const buckets = classify(config, pages);
  const owned = new Set(buckets.skip.map((s) => s.rel));
  const offenders = [];
  for (const rel of allHtml(config)) {
    if (owned.has(rel) || rel.startsWith('p/post/') || rel.startsWith('p/archive/')) continue;
    const html = read(path.join(SITE, rel));
    if (/<footer class="mf"/.test(html) && !/<!--\s*@footer:start/.test(html)) {
      offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, [], `这些页面手写了一份页脚（应该交给 gen-footer）：${offenders.join(', ')}`);
});

function allHtml(config) {
  return listSitePages(PROJECT_ROOT);
}
