'use strict';
/**
 * desktop/test/hwk-editor.test.cjs —— 常用内容弹窗的 DOM 契约
 * ---------------------------------------------------------------
 * hwk.js 是 IIFE + 一堆 DOM 事件，纯逻辑测试碰不到。这里用 jsdom 把
 * index.html 的骨架和三个脚本真的跑起来，钉住用户点得到的几件事：
 *
 *   · 内置「名师面对面 / 精彩练习」预览必须是它们自己，不能都变作业本（回归）
 *   · 自定义模板的 %p / %e 会生成填空；没填完不能插入；填完替换成实际值
 *   · 「允许括号备注」勾上后，预览与插入都带上（八上）
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
/* jsdom 通常装在 build/ 的 devDependencies 里（build/test-*.mjs 用它）；
   有就先用，没有就按 build/node_modules 取，别为一条 UI 测试再装一份。 */
let JSDOM;
try {
  ({ JSDOM } = require('jsdom'));
} catch {
  ({ JSDOM } = require(path.join(__dirname, '..', '..', 'build', 'node_modules', 'jsdom')));
}

const UI = path.join(__dirname, '..', 'src', 'ui', 'hwk');

function boot() {
  const html = fs
    .readFileSync(path.join(UI, 'index.html'), 'utf8')
    .replace(/<script[\s\S]*?<\/script>/gi, '');
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  window.confirm = () => true;
  window.hwk = {
    action(name) {
      if (name === 'list') {
        return Promise.resolve({
          records: [],
          dirty: [],
          defaultSubjects: ['语文'],
          today: '2026-12-08',
        });
      }
      return Promise.resolve({ ok: true });
    },
  };
  for (const f of ['format.js', 'presets.js', 'hwk.js']) {
    window.eval(fs.readFileSync(path.join(UI, f), 'utf8'));
  }
  return window;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const text = (window, id) => window.document.getElementById(id).textContent;
const chip = (window, label) =>
  [...window.document.querySelectorAll('#tplList button')].find((b) => b.textContent === label);

async function openModal() {
  const window = boot();
  await wait(10);
  window.document.querySelector('.subj .mini').click();
  await wait(0);
  return window;
}

test('内置「名师面对面 / 精彩练习」不会被统一成作业本', async () => {
  const window = await openModal();
  chip(window, '名师面对面').click();
  assert.match(text(window, 'tplPreview'), /^名师面对面/);
  chip(window, '精彩练习').click();
  assert.match(text(window, 'tplPreview'), /^精彩练习/);
  chip(window, '作业本').click();
  assert.match(text(window, 'tplPreview'), /^作业本/);
});

test('把内置「名师面对面」存为预设时，书名也保留', async () => {
  const window = await openModal();
  chip(window, '名师面对面').click();
  [...window.document.querySelectorAll('#tplForm .f-actions button')]
    .find((b) => b.textContent === '存为预设').click();
  const saved = JSON.parse(window.localStorage.getItem('hwk.presets.v1')).list[0];
  assert.equal(saved.book, '名师面对面');
  assert.equal(saved.kind, 'book');
});

test('自定义模板的 %字母 生成填空，填完才能插入', async () => {
  const window = await openModal();
  chip(window, '自定义').click();
  const ta = window.document.querySelector('#tplForm textarea');
  ta.value = '作业本P%p - P%e';
  ta.dispatchEvent(new window.Event('input', { bubbles: true }));

  const fills = [...window.document.querySelectorAll('#tplForm input[aria-label^="填空 "]')];
  assert.equal(fills.length, 2);
  assert.equal(text(window, 'tplPreview'), '作业本P[p] - P[e]');
  assert.equal(window.document.getElementById('tplInsert').disabled, true);

  fills[0].value = '12';
  fills[0].dispatchEvent(new window.Event('input', { bubbles: true }));
  fills[1].value = '14';
  fills[1].dispatchEvent(new window.Event('input', { bubbles: true }));

  assert.equal(text(window, 'tplPreview'), '作业本P12 - P14');
  assert.equal(window.document.getElementById('tplInsert').disabled, false);
  window.document.getElementById('tplInsert').click();
  await wait(0);
  assert.equal(window.document.querySelector('.subj textarea').value, '作业本P12 - P14');
  assert.equal(window.document.getElementById('tplModal').hidden, true);
});

test('允许括号备注：预览和插入都带（八上）', async () => {
  const window = await openModal();
  chip(window, '作业本').click();
  const cb = window.document.querySelector('#tplForm .f-check input');
  cb.checked = true;
  cb.dispatchEvent(new window.Event('change', { bubbles: true }));
  const note = window.document.querySelector('#tplForm input[placeholder="如 八上 / 九上"]');
  note.value = '八上';
  note.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.match(text(window, 'tplPreview'), /（八上）$/);
  window.document.getElementById('tplInsert').click();
  await wait(0);
  assert.match(window.document.querySelector('.subj textarea').value, /（八上）$/);
});

test('新建预设：科目 / 自定义卷次 / 括号备注都存进 localStorage', async () => {
  const window = await openModal();
  chip(window, '＋ 新建预设').click();

  const subject = [...window.document.querySelectorAll('#tplForm select')]
    .find((s) => s.options[0] && s.options[0].textContent === '语文');
  assert.ok(subject, '新建预设应有科目下拉');
  subject.value = '语文';
  subject.dispatchEvent(new window.Event('change', { bubbles: true }));

  [...window.document.querySelectorAll('#tplForm .seg button')]
    .find((b) => b.textContent === '自定义').click();
  const vol = window.document.querySelector('#tplForm input[placeholder="如 上册 / C"]');
  vol.value = '上册';
  vol.dispatchEvent(new window.Event('input', { bubbles: true }));

  const cb = window.document.querySelector('#tplForm .f-check input');
  cb.checked = true;
  cb.dispatchEvent(new window.Event('change', { bubbles: true }));
  const note = window.document.querySelector('#tplForm input[placeholder="如 八上 / 九上"]');
  note.value = '九上';
  note.dispatchEvent(new window.Event('input', { bubbles: true }));

  const p1 = window.document.querySelector('#tplForm input[placeholder="12"]');
  p1.value = '3';
  p1.dispatchEvent(new window.Event('input', { bubbles: true }));

  [...window.document.querySelectorAll('#tplForm .f-actions button')]
    .find((b) => b.textContent === '创建预设').click();
  const saved = JSON.parse(window.localStorage.getItem('hwk.presets.v1')).list[0];
  assert.equal(saved.subject, '语文');
  assert.equal(saved.vol, '自定义');
  assert.equal(saved.volText, '上册');
  assert.equal(saved.note, '九上');
  assert.equal(saved.paren, true);
  assert.match(window.document.getElementById('tplPreview').textContent, /^作业本上册 P3（九上）$/);
});
