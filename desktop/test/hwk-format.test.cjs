'use strict';
/**
 * desktop/test/hwk-format.test.cjs —— 「常用内容」标记语言的契约
 * ---------------------------------------------------------------
 * 作业编辑器把常用内容写成一行行**标记**（磁盘上是纯文本，站点页面直接显示），
 * 编辑时再解析回来画 icon + 文字。解析/渲染是同一份实现（ui/hwk/format.js），
 * 这里钉住「宽进严出」的几条硬规矩：
 *
 *   · 页码：缺一个取另一个、相同只留一个、反序自动交换 → P12 / P12-14
 *   · 小题：①-⑩ / 1-10 / 区间 / 文字；数字类排序去重，渲染成 1. 2. 3.
 *   · 认不出的行原样当「自定义」，绝不吞内容
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const F = require(path.join(__dirname, '..', 'src', 'ui', 'hwk', 'format.js'));

const round = (line) => F.renderItem(F.parseLine(line));

test('页码：相同 / 缺一个 / 反序，输出都只按小-大', () => {
  assert.deepEqual(F.normalizePages('12', '12'), { from: 12, to: 12 });
  assert.deepEqual(F.normalizePages('12', ''), { from: 12, to: 12 });
  assert.deepEqual(F.normalizePages('', '14'), { from: 14, to: 14 });
  assert.deepEqual(F.normalizePages('14', '12'), { from: 12, to: 14 });
  assert.equal(F.rangeText({ from: 12, to: 12 }), 'P12');
  assert.equal(F.rangeText({ from: 12, to: 14 }), 'P12-14');
});

test('作业本 / 名师面对面 / 精彩练习：卷次 + 页码', () => {
  assert.equal(round('作业本① P12-14'), '作业本① P12-14');
  assert.equal(round('作业本１ P14-12'), '作业本1 P12-14');
  assert.equal(round('作业本② 第12页'), '作业本② P12');
  assert.equal(round('作业本 第12-14页'), '作业本 P12-14');
  assert.equal(round('名师面对面A P3'), '名师面对面A P3');
  assert.equal(round('精彩练习② P5~6'), '精彩练习② P5-6');
});

test('宽进：P 可省、横线可有可无、括号备注（八上/九上）前后都认', () => {
  assert.equal(round('作业本P12-14'), '作业本 P12-14');
  assert.equal(round('作业本P12 - P14'), '作业本 P12-14');
  assert.equal(round('作业本12-14'), '作业本 P12-14');
  assert.equal(round('作业本①-P12-14'), '作业本① P12-14');
  assert.equal(round('作业本（八上）P12-14'), '作业本 P12-14（八上）');
  assert.equal(round('作业本（八上）12-14'), '作业本 P12-14（八上）');
  assert.equal(round('作业本①（九上）P12-14'), '作业本① P12-14（九上）');
  assert.equal(round('作业本① P12-14（八上）'), '作业本① P12-14（八上）');
  assert.equal(round('作业本① P12-14（八上） 1. 2.'), '作业本① P12-14 1. 2.（八上）');
});

test('作业本也认小题；卷次可自定义 / 无', () => {
  assert.equal(round('作业本① P12-14 1. 2.'), '作业本① P12-14 1. 2.');
  assert.equal(round('作业本 上册 P12'), '作业本上册 P12');
  assert.equal(round('作业本 P12'), '作业本 P12');
  assert.equal(round('作业本 上册'), '作业本上册');
});

test('行首列表编号：1. / 1、/（1）/ ① / 一、，只剥编号不吞内容', () => {
  assert.equal(round('1.作业本P12'), '作业本 P12');
  assert.equal(round('1.  作业本① P12-14 1. 2.'), '作业本① P12-14 1. 2.');
  assert.equal(round('1、作业本（八上）P12-14'), '作业本 P12-14（八上）');
  assert.equal(round('1) 试卷《期中》 完成 3'), '试卷《期中》 完成 3');
  assert.equal(round('（1）记忆并背诵 教材P12-14'), '记忆并背诵 教材P12-14');
  assert.equal(round('①作业本P12'), '作业本 P12');
  assert.equal(round('一、作业本P12'), '作业本 P12');
  assert.equal(round('1.1. 作业本P12'), '作业本 P12');
  assert.equal(round('1234. 作业本P12'), '作业本 P12');
  /* 不是已知内容时，编号是正文的一部分，不能剥 */
  assert.equal(round('1. 数学卷子两张'), '1. 数学卷子两张');
});

test('试卷：名称可空，数量可选', () => {
  assert.equal(round('试卷 完成'), '试卷 完成');
  assert.equal(round('试卷《期中》 完成 3'), '试卷《期中》 完成 3');
  assert.equal(round('试卷（期末）完成'), '试卷《期末》 完成');
  assert.equal(round('试卷《期中》（八上） 完成 3'), '试卷《期中》 完成 3（八上）');
  assert.equal(round('试卷 完成 3（九上）'), '试卷 完成 3（九上）');
});

test('错题：阿拉伯 / 中文数字都认', () => {
  assert.equal(round('做 10 道错题'), '做 10 道错题');
  assert.equal(round('做十道错题'), '做 10 道错题');
  assert.equal(round('做 3 道错题'), '做 3 道错题');
  assert.equal(round('做 3 道错题（八上）'), '做 3 道错题（八上）');
});

test('背诵 / 默写 / 教材：小题按 1. 2. 3. 排序去重', () => {
  assert.equal(round('记忆并背诵 教材P12-14 1. 2.'), '记忆并背诵 教材P12-14 1. 2.');
  assert.equal(round('记忆并默写 教材P12 ①②③'), '记忆并默写 教材P12 1. 2. 3.');
  assert.equal(round('记忆并背诵 教材P12-14 3-5'), '记忆并背诵 教材P12-14 3. 4. 5.');
  assert.equal(round('记忆并背诵 教材P12-14 5,3,5'), '记忆并背诵 教材P12-14 3. 5.');
  assert.equal(round('完成 教材第12-14页 ①②'), '完成 教材P12-14 1. 2.');
  assert.equal(round('完成 教材P12 全部背'), '完成 教材P12 全部背');
  assert.equal(round('记忆并背诵 教材P12-14 1. 2.（八上）'), '记忆并背诵 教材P12-14 1. 2.（八上）');
  assert.equal(round('完成 教材P12 全部背（八上）'), '完成 教材P12 全部背（八上）');
});

test('认不出的行原样当自定义，不吞内容', () => {
  assert.deepEqual(F.parseLine('数学卷子两张'), { kind: 'custom', text: '数学卷子两张' });
  assert.equal(round('数学卷子两张'), '数学卷子两张');
  assert.equal(F.parseLine('   '), null);
});

test('小题解析：区间、全角、文字', () => {
  assert.deepEqual(F.parseQuestions('①③⑤'), { nums: [1, 3, 5], text: '' });
  assert.deepEqual(F.parseQuestions('3-5'), { nums: [3, 4, 5], text: '' });
  assert.deepEqual(F.parseQuestions('１０、２'), { nums: [2, 10], text: '' });
  assert.deepEqual(F.parseQuestions('全部背'), { nums: [], text: '全部背' });
  assert.equal(F.questionText({ nums: [1, 2, 3], text: '' }), '1. 2. 3.');
});

test('图标键：每条内容都有对应 icon', () => {
  assert.equal(F.iconKey(F.parseLine('作业本① P1')), 'book');
  assert.equal(F.iconKey(F.parseLine('试卷 完成')), 'paper');
  assert.equal(F.iconKey(F.parseLine('做 3 道错题')), 'pen');
  assert.equal(F.iconKey(F.parseLine('记忆并背诵 教材P1')), 'recite');
  assert.equal(F.iconKey(F.parseLine('完成 教材P1')), 'open');
  assert.equal(F.iconKey(F.parseLine('自定义')), 'text');
});
