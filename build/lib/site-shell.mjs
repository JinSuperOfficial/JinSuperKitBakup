/**
 * 作业专用域名（homework.jinsuper.cn）的部署目录
 * ---------------------------------------------------
 * 热铁盒里那几个站是**互相独立**的（`jinsuper` / `jinsuper.cn` / 作业域名各一份存储）。
 * 主站那套 `dist/` 有 86MB，作业域名上根本用不着 —— 它只需要一个外壳页：
 * 顶部一条身份条 + 一整页 iframe，把主站的作业页框进来（见 template/hwk-domain.html）。
 *
 * 所以这里单独组装一个只有 3 个文件的小目录：
 *
 *   dist-homework/index.html            外壳页（源头：build/template/hwk-domain.html）
 *   dist-homework/favicon.svg           图标（从站点根拷，别让浏览器 404）
 *   dist-homework/apple-touch-icon.svg
 *
 * 组装规则和 `deploy-files.mjs` 的镜像一样：**内容没变就不写** —— 保持 mtime 稳定，
 * 部署工具那边才不会把没变的文件也算成"改动"。
 *
 * 谁在调：`build/prep-deploy.mjs`（组装 dist/ 之后顺手组装它）。
 * 谁在用：`build/deploy.mjs` 对带 `outdir` 的站点传 `--outdir <目录>`。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');

/** 部署目录（相对项目根）—— rth-sites.json 里那个站点的 outdir 必须和它一致 */
export const SHELL_OUT_DIR = 'dist-homework';

/** 外壳页的源头 */
export const SHELL_SRC = path.join(PROJECT_ROOT, 'build', 'template', 'hwk-domain.html');

/** 顺手带上这几个站点根的小图标（不存在就跳过） */
export const SHELL_VENDOR = ['favicon.svg', 'apple-touch-icon.svg'];

function writeIfChanged(file, text) {
  let before = null;
  try { before = fs.readFileSync(file, 'utf8'); } catch (e) { /* 没有就是新的 */ }
  if (before === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return true;
}

/**
 * 组装作业域名的部署目录。
 * @param {object} o
 * @param {string} o.siteRoot 站点源码根（jinsuper.rth1.xyz/）
 * @param {string} [o.outDir] 输出目录（默认 <项目根>/dist-homework）
 * @returns {{ outDir: string, files: string[], written: string[], missing: string[] }}
 */
export function prepareShellOut({ siteRoot, outDir } = {}) {
  const target = outDir || path.join(PROJECT_ROOT, SHELL_OUT_DIR);
  const written = [];
  const files = [];
  const missing = [];

  const html = fs.readFileSync(SHELL_SRC, 'utf8');
  const indexPath = path.join(target, 'index.html');
  if (writeIfChanged(indexPath, html)) written.push('index.html');
  files.push('index.html');

  for (const name of SHELL_VENDOR) {
    const from = path.join(siteRoot, name);
    let buf = null;
    try { buf = fs.readFileSync(from); } catch (e) { missing.push(name); continue; }
    const to = path.join(target, name);
    let same = false;
    try { same = fs.readFileSync(to).equals(buf); } catch (e) { same = false; }
    if (!same) {
      fs.mkdirSync(target, { recursive: true });
      fs.writeFileSync(to, buf);
      written.push(name);
    }
    files.push(name);
  }

  return { outDir: target, files, written, missing };
}
