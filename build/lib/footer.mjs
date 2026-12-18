/**
 * 站点页脚：模板 → 各页面（唯一实现）
 * ---------------------------------------------------
 * 页脚的「真话」只有两份：
 *   build/template/footer.html     标记区之间的那段 HTML（可单独打开预览）
 *   jinsuper.rth1.xyz/lib/footer.css   唯一一份样式
 *
 * 这里负责把它们**组装**进页面：
 *   · 页面里用一对标记圈出页脚位置：
 *       <!-- @footer:start … -->
 *       …生成的内容…
 *       <!-- @footer:end -->
 *   · 样式表用 `?v=<css 内容哈希>` 引用 —— 改了 CSS 哈希就变，
 *     页面上的引用跟着变（浏览器缓存自然失效），没改则输出完全一致（幂等）。
 *
 * 谁在调：
 *   · build/gen-footer.mjs     手写页面（21 个），命令行 / 组装时跑
 *   · build/build.mjs          生成物（p/index.html、p/docs.html）在写盘前注入
 *
 * 页面清单与「不装页脚」的白名单在 build/footer-pages.json；
 * 站点里新出现一个 html 却三边都没登记 → gen-footer --check 会报错，
 * 逼着做一次「装 / 不装」的决定（不让新页悄悄没有页脚）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** 相对项目根 */
export const TEMPLATE_REL = 'build/template/footer.html';
export const CSS_REL = 'jinsuper.rth1.xyz/lib/footer.css';
export const CSS_HREF = '/lib/footer.css';
export const CONFIG_REL = 'build/footer-pages.json';

/** 标记：start 那行带说明，生成器每次原样重写，别手改中间的内容 */
export const MARK_START = '<!-- @footer:start · 由 build/gen-footer.mjs 生成，别手改 -->';
export const MARK_END = '<!-- @footer:end -->';

/** 整块（含标记）—— 用 \r?\n 容忍 CRLF 的页面 */
const BLOCK_RE = /[ \t]*<!--\s*@footer:start[^>]*-->[^\n]*\r?\n[\s\S]*?[ \t]*<!--\s*@footer:end[^>]*-->/;

/** 项目根（build/lib/ → ../..） */
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function readConfig(projectRoot = PROJECT_ROOT) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, CONFIG_REL), 'utf8'));
}

/** 抠出模板里两块标记之间的内容（去首尾空行，保留相对缩进） */
export function readRegion(projectRoot = PROJECT_ROOT) {
  const file = path.join(projectRoot, TEMPLATE_REL);
  const text = fs.readFileSync(file, 'utf8');
  const start = text.indexOf('<!-- @footer:start');
  const end = text.indexOf('<!-- @footer:end');
  if (start < 0 || end < 0 || end < start) {
    throw new Error(`${TEMPLATE_REL}：找不到 @footer:start / @footer:end 标记`);
  }
  const startClose = text.indexOf('-->', start);
  let body = text.slice(startClose + 3, end);
  /* 去掉标记行尾换行与结尾缩进 */
  body = body.replace(/^[ \t]*\r?\n/, '');
  const lines = body.replace(/\r\n/g, '\n').replace(/[ \t]+$/, '').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines;
}

/** 样式表的缓存版本：内容哈希前 8 位（改了 CSS 就自动换 URL） */
export function cssVersion(projectRoot = PROJECT_ROOT) {
  const buf = fs.readFileSync(path.join(projectRoot, CSS_REL));
  return createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

export function cssTag(indent = '  ', projectRoot = PROJECT_ROOT) {
  return `${indent}<link rel="stylesheet" href="${CSS_HREF}?v=${cssVersion(projectRoot)}">`;
}

/** 渲染整块（标记 + 内容），缩进 / 换行跟着宿主页面走 */
export function renderBlock(indent = '', projectRoot = PROJECT_ROOT, eol = '\n') {
  const lines = readRegion(projectRoot);
  const body = lines.map((l) => (l ? indent + l : '')).join(eol);
  return `${indent}${MARK_START}${eol}${body}${eol}${indent}${MARK_END}`;
}

/** 页面用 CRLF 就跟着 CRLF，不把整页的换行风格搞成一半一半 */
export function eolOf(html) {
  return html.includes('\r\n') ? '\r\n' : '\n';
}

/**
 * 在 </body> 前插样式表；已有的（不管带不带 ?v=）先摘掉再插，
 * 保证「位置固定、版本最新」—— 重复调用输出不变。
 */
export function injectCss(html, projectRoot = PROJECT_ROOT) {
  const without = html.replace(
    /[ \t]*<link\s+rel=["']stylesheet["']\s+href=["']\/lib\/footer\.css[^"']*["']\s*>\s*\r?\n?/g,
    '',
  );
  const idx = without.lastIndexOf('</head>');
  if (idx < 0) throw new Error('页面里没有 </head>，插不进页脚样式表');
  const out = without.slice(0, idx) + cssTag('  ', projectRoot) + eolOf(without) + without.slice(idx);
  return { html: out, changed: out !== html };
}

/**
 * 页脚块：有标记就替换标记之间，没有就插在 </body> 前（新页首次接入）。
 * @returns {{html:string, mode:'same'|'updated'|'added'|'no-body'}}
 */
export function injectBlock(html, projectRoot = PROJECT_ROOT) {
  const m = html.match(BLOCK_RE);
  if (m) {
    const indent = (m[0].match(/^[ \t]*/) || [''])[0];
    const eol = eolOf(html);
    const next = html.replace(BLOCK_RE, () => renderBlock(indent, projectRoot, eol));
    return { html: next, mode: next === html ? 'same' : 'updated' };
  }
  const idx = html.lastIndexOf('</body>');
  if (idx < 0) return { html, mode: 'no-body' };
  const eol = eolOf(html);
  const block = renderBlock('  ', projectRoot, eol);
  const out = html.slice(0, idx) + block + eol + eol + html.slice(idx);
  return { html: out, mode: 'added' };
}

/**
 * 一个页面从「读盘」到「该写什么」的完整判断。
 * @returns {{rel:string, mode:string, next:string, changed:boolean}}
 */
export function planPage(projectRoot, rel) {
  const abs = path.join(projectRoot, 'jinsuper.rth1.xyz', rel);
  const before = fs.readFileSync(abs, 'utf8');
  const css = injectCss(before, projectRoot);
  const block = injectBlock(css.html, projectRoot);
  const mode = block.mode !== 'same' ? block.mode : (css.changed ? 'updated' : 'same');
  return { rel, abs, mode, next: block.html, changed: block.html !== before };
}

/** 站点里所有 html（跳过 .versions 历史版本） */
export function listSitePages(projectRoot = PROJECT_ROOT) {
  const root = path.join(projectRoot, 'jinsuper.rth1.xyz');
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.versions') continue;
      const rel = prefix ? prefix + '/' + entry.name : entry.name;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(abs, rel); continue; }
      if (entry.isFile() && /\.html?$/i.test(entry.name)) out.push(rel);
    }
  };
  walk(root, '');
  return out.sort();
}

/**
 * 把站点里每个 html 归到「装 / 生成物 / 豁免 / 没登记」四类之一。
 * 没登记的 = 新页面：--check 报错，--write 时插在 </body> 前并提示。
 */
export function classify(config, pages) {
  const inPages = new Set(config.pages || []);
  const generated = new Set(config.generated || []);
  const skip = config.skip || {};
  const buckets = { pages: [], generated: [], skip: [], unaccounted: [] };
  for (const rel of pages) {
    if (inPages.has(rel)) { buckets.pages.push(rel); continue; }
    if (generated.has(rel)) { buckets.generated.push(rel); continue; }
    const hit = Object.keys(skip).find((prefix) => rel === prefix || rel.startsWith(prefix));
    if (hit) { buckets.skip.push({ rel, reason: skip[hit] }); continue; }
    buckets.unaccounted.push(rel);
  }
  return buckets;
}
