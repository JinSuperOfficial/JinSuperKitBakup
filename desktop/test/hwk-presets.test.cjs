'use strict';
/**
 * desktop/test/hwk-presets.test.cjs —— 自定义预设的契约
 * ---------------------------------------------------------------
 * 预设是「把常用的一条事先填好」的模板，存在 localStorage，不进作业数据。
 * 这里钉住纯逻辑（ui/hwk/presets.js）：
 *
 *   · normalize：白名单 kind / icon / 书名 / 卷次，长度收敛，小题排序去重
 *   · 没起名字 → 用渲染出来的一行当名字
 *   · toItem → format.renderItem 的结果必须稳定（宽进严出）
 *   · normalizeList：坏数据丢掉、id 去重
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const F = require(path.join(__dirname, '..', 'src', 'ui', 'hwk', 'format.js'));
const P = require(path.join(__dirname, '..', 'src', 'ui', 'hwk', 'presets.js'))(F);

test('normalize：补 id、白名单、长度收敛', () => {
  const p = P.normalize({ kind: 'book', book: '不是书', vol: '③', p1: ' 14 ', p2: '12', label: '  数学  ' });
  assert.ok(p && p.id);
  assert.equal(p.book, '作业本');
  assert.equal(p.vol, '自定义');
  assert.equal(p.volText, '③');
  assert.equal(p.label, '数学');
  assert.equal(F.renderItem(P.toItem(p)), '作业本③ P12-14');

  const bad = P.normalize({ kind: 'nope', text: 'x' });
  assert.equal(bad.kind, 'custom');
});

test('没起名字：自动用渲染出来的一行当名字', () => {
  const p = P.normalize({ kind: 'mistakes', count: '5' });
  assert.equal(p.label, '做 5 道错题');
  const q = P.normalize({ kind: 'recite', p1: '12', p2: '14', qnums: [3, 1] });
  assert.equal(q.label, '记忆并背诵 教材P12-14 1. 3.');
});

test('小题：排序、去重、只收 1-10', () => {
  const p = P.normalize({ kind: 'dictate', p1: '1', p2: '2', qnums: [9, 2, 2, 11, 0, '4'] });
  assert.deepEqual(p.qnums, [2, 4, 9]);
});

test('每种类型的 toItem 都能渲染成规整标记行', () => {
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'book', book: '名师面对面', vol: 'A', p1: '3' }))), '名师面对面A P3');
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'paper', name: '期中', done: '3' }))), '试卷《期中》 完成 3');
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'mistakes', count: '十' }))), '做 10 道错题');
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'recite', p1: '7', p2: '7', qtext: '全部背' }))), '记忆并背诵 教材P7 全部背');
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'textbook', p1: '12', p2: '14', qnums: [1, 2] }))), '完成 教材P12-14 1. 2.');
  assert.equal(F.renderItem(P.toItem(P.normalize({ kind: 'custom', text: '两张卷子' }))), '两张卷子');
});

test('科目 / 卷次自定义 / 无 / 括号备注', () => {
  const p = P.normalize({ kind: 'book', subject: '语文', vol: '无', p1: '12', p2: '14', qnums: [1, 2], paren: true, note: '八上' });
  assert.equal(P.subjectLabel(p), '语文');
  assert.equal(P.volLabel(p), '');
  assert.equal(F.renderItem(P.toItem(p)), '作业本 P12-14 1. 2.（八上）');
  assert.equal(p.label, '语文 · 作业本 P12-14 1. 2.（八上）');

  const q = P.normalize({ kind: 'book', vol: '自定义', volText: '上册', p1: '3' });
  assert.equal(P.volLabel(q), '上册');
  assert.equal(F.renderItem(P.toItem(q)), '作业本上册 P3');

  const r = P.normalize({ kind: 'book', vol: '无', p1: '3' });
  assert.equal(P.volLabel(r), '');
  assert.equal(F.renderItem(P.toItem(r)), '作业本 P3');
});

test('自定义预设：%字母 填空', () => {
  assert.deepEqual(P.placeholders('作业本P%p - P%e，%%'), ['p', 'e']);
  assert.equal(P.applyFills('作业本P%p - P%e', { p: '12', e: '14' }), '作业本P12 - P14');
  assert.equal(P.applyFills('作业本P%p - P%e', { p: '12' }), '作业本P12 - P[e]');
  assert.deepEqual(P.missingFills('作业本P%p - P%e', { p: '12' }), ['e']);
  const p = P.normalize({ kind: 'custom', text: '作业本P%p - P%e' });
  assert.equal(F.renderItem(P.toItem(p)), '作业本P[p] - P[e]');
});

test('normalizeList：坏数据丢掉、id 去重', () => {
  const list = P.normalizeList([
    { id: 'a', kind: 'book', p1: '1' },
    { id: 'a', kind: 'paper' },
    null,
    { id: 'b', kind: 'custom', text: '自定义' },
  ]);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((p) => p.id), ['a', 'b']);
});

test('换类型：blank 给默认图标，iconForKind 对得上', () => {
  assert.equal(P.blank('recite').icon, 'recite');
  assert.equal(P.blank('paper').icon, 'paper');
  assert.equal(P.iconForKind('mistakes'), 'pen');
  assert.equal(P.iconForKind('textbook'), 'open');
  assert.equal(P.iconForKind('nope'), 'text');
});
