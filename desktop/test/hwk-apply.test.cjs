'use strict';
/**
 * desktop/test/hwk-apply.test.cjs —— 作业编辑器「应用」的纯逻辑验收
 * ---------------------------------------------------------------
 * 「应用」= 本机 store → 内置静态站点副本（resources/site 或 userData/offline-site），
 * 再重建 `index.json` + `index-produce.json`。它直接决定离线浏览时看不看得到新作业，
 * 所以这几条必须钉住：
 *
 *   1. 只拷 `hwk-*.json`（`.state.json`、`backups/` 是本机记账，不许搬进站点）；
 *   2. **只覆盖、不删除**：副本里多出来的旧记录要留着，清单也要列出来；
 *   3. 相同内容不重写（mtime 稳定，部署/同步才不会被误判成"改过"）；
 *   4. 清单用 `build/lib/hwk-index.mjs` 的同一份实现在现场重建（键序 / 缩进一致）。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { applyToSite } = require('../src/hwk-apply');

const DESKTOP = path.join(__dirname, '..');
const REPO = path.join(DESKTOP, '..');
const INDEX_LIB = path.join(REPO, 'build', 'lib', 'hwk-index.mjs');

const temps = [];
function tmp(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}
process.on('exit', () => {
  for (const d of temps) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  }
});

const loadLib = () => import(pathToFileURL(INDEX_LIB).href);

const REC = (id, date, title, extra) => JSON.stringify({
  id,
  date,
  title,
  ...extra,
}, null, '\t') + '\n';

/** 造一套「本机 store + 站点副本」 */
function setup() {
  const store = tmp('jins-store-');
  const site = tmp('jins-site-');
  const hwkDir = path.join(site, 'class', 'data', 'hwk');
  fs.mkdirSync(hwkDir, { recursive: true });

  fs.writeFileSync(path.join(store, 'hwk-n260101.json'), REC('n260101', '2026-01-01', '元旦', { 语文: '抄写' }));
  fs.writeFileSync(path.join(store, 'hwk-n260102.json'), REC('n260102', '2026-01-02', '第二天', { 数学: '卷子' }));
  fs.writeFileSync(path.join(store, '.state.json'), '{"seeded":true}');
  fs.mkdirSync(path.join(store, 'backups', 'x'), { recursive: true });
  fs.writeFileSync(path.join(store, 'backups', 'x', 'hwk-n260101.json'), '{"old":1}');

  /* 副本里已经有一天（云端同步下来的），「应用」不许把它弄丢 */
  fs.writeFileSync(path.join(hwkDir, 'hwk-n251231.json'), REC('n251231', '2025-12-31', '跨年', { 英语: '听力' }));

  return { store, site, hwkDir };
}

test('把本机记录写进站点副本，并重建两个清单', async () => {
  const { store, site, hwkDir } = setup();
  const res = await applyToSite({ storeDir: store, siteRoot: site, loadIndexLib: loadLib });

  assert.equal(res.ok, true, res.error || '');
  assert.deepEqual(res.copied.sort(), ['hwk-n260101.json', 'hwk-n260102.json']);
  assert.ok(fs.existsSync(path.join(hwkDir, 'hwk-n260101.json')));
  assert.ok(fs.existsSync(path.join(hwkDir, 'hwk-n260102.json')));

  /* 本机记账不搬 */
  assert.ok(!fs.existsSync(path.join(hwkDir, '.state.json')));
  assert.ok(!fs.existsSync(path.join(hwkDir, 'backups')));

  /* 清单：三天的记录都在（含副本里原有的那一天） */
  const index = JSON.parse(fs.readFileSync(path.join(hwkDir, 'index.json'), 'utf8'));
  assert.deepEqual(index.map((e) => e.id).sort(), ['n251231', 'n260101', 'n260102']);
  const produce = JSON.parse(fs.readFileSync(path.join(site, 'class', 'data', 'index-produce.json'), 'utf8'));
  assert.equal(produce.count, 3);
  assert.equal(produce.entries.length, 3);
  assert.ok(produce.preview['hwk-n260101.json']);
});

test('只覆盖、不删除：副本里多出来的旧记录原样留着', async () => {
  const { store, site, hwkDir } = setup();
  const before = fs.readFileSync(path.join(hwkDir, 'hwk-n251231.json'));
  await applyToSite({ storeDir: store, siteRoot: site, loadIndexLib: loadLib });
  const after = fs.readFileSync(path.join(hwkDir, 'hwk-n251231.json'));
  assert.ok(before.equals(after));
});

test('幂等：第二次应用不复制、不重写清单', async () => {
  const { store, site, hwkDir } = setup();
  await applyToSite({ storeDir: store, siteRoot: site, loadIndexLib: loadLib });
  const mtime = fs.statSync(path.join(hwkDir, 'index.json')).mtimeMs;

  const again = await applyToSite({ storeDir: store, siteRoot: site, loadIndexLib: loadLib });
  assert.equal(again.ok, true);
  assert.deepEqual(again.copied, []);
  assert.deepEqual(again.manifests, []);
  assert.equal(fs.statSync(path.join(hwkDir, 'index.json')).mtimeMs, mtime);
});

test('本机没有作业时给一句人话（不当成失败崩掉）', async () => {
  const store = tmp('jins-empty-');
  const site = tmp('jins-site-');
  const res = await applyToSite({ storeDir: store, siteRoot: site, loadIndexLib: loadLib });
  assert.equal(res.ok, false);
  assert.match(res.reason, /本机还没有作业/);
});

test('清单重建失败要报出来（但已经复制的记录保留）', async () => {
  const { store, site, hwkDir } = setup();
  const res = await applyToSite({
    storeDir: store,
    siteRoot: site,
    loadIndexLib: async () => { throw new Error('模拟：模块坏了'); },
  });
  assert.equal(res.ok, false);
  assert.match(res.error, /模拟/);
  assert.ok(fs.existsSync(path.join(hwkDir, 'hwk-n260101.json')));
});

test('app 的 extraResources 里带上了清单生成器（打包后才找得到）', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(DESKTOP, 'package.json'), 'utf8'));
  const extra = pkg.build.extraResources || [];
  assert.ok(extra.some((e) => e.to === 'build-lib/hwk-index.mjs'), '缺少 build-lib/hwk-index.mjs');
  assert.ok(fs.existsSync(INDEX_LIB), 'build/lib/hwk-index.mjs 不在仓库里？');
});
