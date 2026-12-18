#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""build/make-bid-docx.py —— 生成给老师的那份说明（投标书.docx）

要求：python3 + python-docx（`pip3 install --user python-docx`）。
用法：`python3 build/make-bid-docx.py [输出路径]`，默认写到当前用户桌面。

口径（用户定的，别改）：
  · **完全介绍 SmartDock 的用法** —— 老师还不知道这是什么东西
  · 托盘、模拟数据收集、明文口令这些内部细节**不写**
  · 不用术语（不出现 Electron / NSIS / token / KV）
  · 明说「站点所有页面原样保留」

改完记得同步 `意见书.html` 里的说法，别两份文档打架。
"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

INK = RGBColor(0x2E, 0x2A, 0x26)
SOFT = RGBColor(0x60, 0x59, 0x50)
ACCENT = RGBColor(0x2F, 0x54, 0xD8)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

doc = Document()

# ── 页面 ──────────────────────────────────────────────
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.4)
sec.top_margin = Cm(2.2)
sec.bottom_margin = Cm(2.2)

# ── 默认样式 ───────────────────────────────────────────
normal = doc.styles['Normal']
normal.font.name = 'Microsoft YaHei'
normal.font.size = Pt(10.5)
normal.font.color.rgb = INK
normal._element.rPr.rFonts.set(qn('w:eastAsia'), '微软雅黑')
normal.paragraph_format.line_spacing = 1.42
normal.paragraph_format.space_after = Pt(3)

def set_font(run, name='微软雅黑', size=10.5, bold=False, color=INK):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)

def para(text='', size=10.5, bold=False, color=INK, space=4, before=0, align=None, indent=None, name='微软雅黑'):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space)
    p.paragraph_format.space_before = Pt(before)
    if align is not None:
        p.alignment = align
    if indent is not None:
        p.paragraph_format.left_indent = Cm(indent)
    if text:
        set_font(p.add_run(text), name, size, bold, color)
    return p

def rich(parts, size=10.5, space=4, before=0, indent=None):
    """parts = [(text, bold), ...]"""
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space)
    p.paragraph_format.space_before = Pt(before)
    if indent is not None:
        p.paragraph_format.left_indent = Cm(indent)
    for t, b in parts:
        set_font(p.add_run(t), '微软雅黑', size, b, INK if not b else INK)
    return p

def h1(text, num=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    if num:
        set_font(p.add_run(num + '  '), '微软雅黑', 10, True, ACCENT)
    set_font(p.add_run(text), '微软雅黑', 13.5, True, INK)
    return p

def bullet(text, bold_head=None):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.left_indent = Cm(0.7)
    p.paragraph_format.line_spacing = 1.45
    if bold_head:
        set_font(p.add_run(bold_head), '微软雅黑', 10.5, True, INK)
    set_font(p.add_run(text), '微软雅黑', 10.5, False, INK)
    return p

def numlist(head, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.left_indent = Cm(0.85)
    p.paragraph_format.line_spacing = 1.42
    set_font(p.add_run(head), '微软雅黑', 10.5, True, ACCENT)
    set_font(p.add_run(text), '微软雅黑', 10.5, False, INK)
    return p

def hr():
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.space_before = Pt(2)
    pPr = p._p.get_or_add_pPr()
    bdr = OxmlElement('w:pBdr')
    bottom = OxmlElement('w:bottom')
    bottom.set(qn('w:val'), 'single')
    bottom.set(qn('w:sz'), '6')
    bottom.set(qn('w:space'), '1')
    bottom.set(qn('w:color'), 'D8CFC1')
    bdr.append(bottom)
    pPr.append(bdr)

# ── 标题区 ────────────────────────────────────────────
para('智慧悬浮窗 SmartDock', 24, True, INK, space=2)
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(2)
set_font(p.add_run('给老师的一份说明 · 811 班'), '微软雅黑', 11.5, False, SOFT)
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(10)
set_font(p.add_run('2026 年 11 月    ·    金旭（811 班）'), '微软雅黑', 9.5, False, SOFT)
hr()

rich([('一句话：', True),
      ('它是一块贴在屏幕最边上、很薄的小条，随时告诉你「这节课还剩几分钟、下节课是什么、什么时候该去吃饭」，'
       '顺手还能打开作业、在屏幕上写字。不装驱动、不改系统、不弹窗，全屏放课件时会自动让开。', False)],
     space=8, before=6)

# ── 一 ─────────────────────────────────────────────────
h1('它长什么样、待在哪儿', '一')
para('默认是屏幕最上面的一条，高 38 像素，只占左边一半，靠左上角放着 —— 也就是不压课件、不碰屏幕两侧的工具条、'
     '也不碰最下面的 SEEWO 任务栏。', space=4)
bullet('只占边上一条，中间上课件的部分完全空着；可以设成只剩左边半条，或者整条。', '顶栏（默认）：')
bullet('宽 58 像素的竖条，贴在右边，让开两侧的工具条。想省地方的时候用这个。', '侧栏：')
bullet('就是左上角那张小卡片，300×216，能看到最多信息，用来看细节。', '概述卡：')
para('三种是同一个程序的不同排法，点一下就换，换过之后会记住。', space=4, color=SOFT)

# ── 二 ─────────────────────────────────────────────────
h1('上面能看到的四样东西', '二')
para('当前科目和还剩几分钟（越用越少的小圈）、下节课是什么、现在的钟点，以及排队到哪了。'
     '排队这一项，是吃饭前最有用的一条：轮到我们班时会变成一个绿色的「可以下楼」，同时「叮」一声。', space=6)

# ── 三 ─────────────────────────────────────────────────
h3p = h1('四个按钮各做什么', '三')
h3p.paragraph_format.keep_with_next = True

rows = [
    ('抽选', '随机点一个同学。名单就是班里那 51 个人，和网页上的抽选一样。'),
    ('作业', '打开作业页：今天各科布置了什么、有没有勾掉。网不好也能看，因为程序里带着一份。'),
    ('批注', '在整个屏幕上写字：红笔、橡皮、清空。写完点右键或按 Esc 就退出来，课件上什么痕迹都不留。'),
    ('设置', '开机自启、显示层级、顶栏还是侧栏、响铃开不开。'),
]
table = doc.add_table(rows=1, cols=2)
table.style = 'Table Grid'
table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr = table.rows[0].cells
for i, t in enumerate(['按钮', '作用']):
    hdr[i].text = ''
    pr = hdr[i].paragraphs[0]
    pr.paragraph_format.space_after = Pt(2)
    set_font(pr.add_run(t), '微软雅黑', 10, True, INK)
    shd = OxmlElement('w:shd')
    shd.set(qn('w:fill'), 'F3EFE8')
    hdr[i]._tc.get_or_add_tcPr().append(shd)
for name, desc in rows:
    cells = table.add_row().cells
    for i, t in enumerate([name, desc]):
        cells[i].text = ''
        pr = cells[i].paragraphs[0]
        pr.paragraph_format.space_after = Pt(2)
        pr.paragraph_format.line_spacing = 1.4
        set_font(pr.add_run(t), '微软雅黑', 10, i == 0, INK)
for i, row in enumerate(table.rows):
    trPr = row._tr.get_or_add_trPr()
    cant = OxmlElement('w:cantSplit')
    trPr.append(cant)
    if i == 0:
        trPr.append(OxmlElement('w:tblHeader'))
    if i < len(table.rows) - 1:
        for cell in row.cells:
            for pr in cell.paragraphs:
                pr.paragraph_format.keep_with_next = True
table.columns[0].width = Cm(2.6)
table.columns[1].width = Cm(13.2)
for row in table.rows:
    row.cells[0].width = Cm(2.6)
    row.cells[1].width = Cm(13.2)

# ── 四 ─────────────────────────────────────────────────
h1('怎么用（三步就够）', '四')
numlist('① ', '开机就在屏幕上，不用点任何东西。')
numlist('② ', '要看细节就点一下小条，展开成卡片；再点「收起」回到小条。')
numlist('③ ', '写板书时点最右边那个「—」，整条收成一根 6 像素的细线，只剩时间；再点回来。')
para('要停掉它：设置里选「退出」，或者直接右键小条。它不占任务栏、不常驻后台联网。', space=6, color=SOFT)

# ── 五 ─────────────────────────────────────────────────
h1('为什么它不会挡课件', '五')
bullet('全屏放课件、放视频的时候，它会自动退到后面去；退出全屏再回来。', '让位：')
bullet('只占屏幕上沿一条，或者右边一条；中间整块给课件。', '占位：')
bullet('不出消息框、不抢焦点、不自己打开网页；只有点按钮才动。', '安静：')
bullet('想要它消失，点细条、切侧栏，或者设置里退出，都是一下的事。', '随时能收：')

# ── 六 ─────────────────────────────────────────────────
h1('它不会动学校的东西', '六')
para('单文件，绿色程序，拷过去就能用；删掉就等于卸载干净，不留东西。'
     '学校的网站、作业页、班级名单都保持原样，不新增页面、不改动任何一页。'
     '它只看「现在几点、课表排到哪一节、饭点叫到哪个班」，其余一律不碰。', space=6)

# ── 七 ─────────────────────────────────────────────────
h1('需要老师点头的只有三件小事', '七')
numlist('① ', '把它放到班里那台一体机上（当前用户目录里，不需要管理员密码）。')
numlist('② ', '允许开机自动启动，这样上课前它已经在了。')
numlist('③ ', '同意它待在左上角那条位置；如果想换角落，告诉我就行。')

# ── 八 ─────────────────────────────────────────────────
h1('交付与维护', '八')
para('装好之后是三样：一个安装包、一份一页纸的用法说明、以及我这里随时能改。'
     '后面要改，只发一个几 MB 的补丁包，不用重装整个程序；有意见也可以直接在班群里说，'
     '我按周更新一次。', space=8)

hr()
para('附：几个常见问题', 11, True, INK, before=10, space=4)
bullet('右下角没有图标、任务栏里也看不到，是正常的 —— 它就该待在那一条里。', '找不到它了？')
bullet('不会。它是本机程序，不上传任何东西。', '会不会偷偷联网？')
bullet('不会。全屏时它自动让开；不是全屏时它也只占最上面一条。', '会不会挡住课件？')
bullet('设置里点「退出」，或者删掉安装目录即可，屏幕和系统都恢复原样。', '怎么彻底关掉？')

doc.core_properties.title = '智慧悬浮窗 SmartDock · 说明'
doc.core_properties.author = '金旭'
doc.core_properties.subject = '811 班一体机小工具说明'
import sys
out = sys.argv[1] if len(sys.argv) > 1 else '/mnt/c/Users/30394/Desktop/投标书.docx'
doc.save(out)
print('saved')
