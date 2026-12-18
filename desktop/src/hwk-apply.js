'use strict';
/**
 * src/hwk-apply.js —— 「应用」：把本机作业写进**内置静态站点副本**
 * ---------------------------------------------------------------
 * 作业编辑器平时只写本机（<userData>/hwk）。可桌面版看网页用的是随包那份站点快照
 * （打包后在 `<安装目录>/resources/site`，做过「云端同步」更新时是
 *  `<userData>/offline-site`，`local-server.js` 的 `siteRoot()` 决定用哪个）。
 *
 * 「应用」这一下就是把它俩接上：
 *
 *   1. 把本机的 `hwk-*.json` **逐个比字节**复制进 `<站点根>/class/data/hwk/`
 *      —— 相同的跳过（保持 mtime，部署/同步那边才不会把没变的也算成改动）；
 *   2. 用 `build/lib/hwk-index.mjs` 的 `buildAll()` 重建两个清单
 *      （`class/data/hwk/index.json` + `class/data/index-produce.json`），
 *      和 `gen-hwk-index.mjs`、控制台、GitHub Actions 是同一份实现。
 *
 * 两条硬规矩：
 *   · **只覆盖、不删除**：副本里多出来的旧日子（比如云端同步下来的）原样留着，
 *     清单里照样列出它们；
 *   · `.state.json`、`backups/` 这些本机记账**不搬**（它们不属于站点）。
 *
 * 这层刻意写成纯逻辑（目录都从外面传进来），不依赖 electron —— 单测直接跑。
 */

const fs = require('node:fs');
const path = require('node:path');

const RECORD_RE = /^hwk-.+\.json$/;

/** 本机 store 里有哪些天的记录（只看顶层，不看 backups/） */
function listRecords(dir) {
  try {
    return fs.readdirSync(dir).filter((n) => RECORD_RE.test(n)).sort();
  } catch {
    return [];
  }
}

/**
 * @param {object} o
 * @param {string} o.storeDir     本机作业目录（<userData>/hwk）
 * @param {string} o.siteRoot     站点根（localServer.siteRoot()）
 * @param {() => Promise<any>} [o.loadIndexLib]  加载 build/lib/hwk-index.mjs 的函数
 * @returns {Promise<object>} { ok, dir?, copied?, skipped?, manifests?, entries?, reason?, error? }
 */
async function applyToSite({ storeDir, siteRoot, loadIndexLib } = {}) {
  if (!storeDir || !siteRoot) return { ok: false, error: '缺少目录参数' };

  const names = listRecords(storeDir);
  if (!names.length) return { ok: false, reason: '本机还没有作业' };

  const hwkDir = path.join(siteRoot, 'class', 'data', 'hwk');
  try {
    fs.mkdirSync(hwkDir, { recursive: true });
  } catch (e) {
    return { ok: false, error: '建不了站点数据目录：' + e.message };
  }

  const copied = [];
  const skipped = [];
  try {
    for (const name of names) {
      const from = path.join(storeDir, name);
      const to = path.join(hwkDir, name);
      const buf = fs.readFileSync(from);
      let same = false;
      try {
        same = fs.readFileSync(to).equals(buf);
      } catch {
        same = false;
      }
      if (same) {
        skipped.push(name);
        continue;
      }
      fs.writeFileSync(to, buf);
      copied.push(name);
    }
  } catch (e) {
    return { ok: false, error: '复制失败：' + e.message, dir: hwkDir, copied, skipped };
  }

  /* 重建清单：这份实现只 import node:fs / node:path，打包后放 resources/build-lib/ */
  let manifests = [];
  let entries = 0;
  let problems = [];
  if (typeof loadIndexLib === 'function') {
    try {
      const lib = await loadIndexLib();
      const res = lib.buildAll(siteRoot, { preview: 5 });
      manifests = res.changed.slice();
      entries = res.entries.length;
      problems = res.problems || [];
    } catch (e) {
      return {
        ok: false,
        error: '清单没重建成功：' + e.message,
        dir: hwkDir,
        copied,
        skipped,
      };
    }
  }

  return { ok: true, dir: hwkDir, copied, skipped, manifests, entries, problems };
}

module.exports = { applyToSite, listRecords, RECORD_RE };
