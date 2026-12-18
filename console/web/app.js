/* ═══════════════════════════════════════════════════
   发布控制台 · 前端
   ---------------------------------------------------
   零依赖：一个文件里装完视图、编辑器、队列。
   分节：#0 小工具 / #1 编辑器 / #2 写作 / #3 管理 / #4 归档 / #5 素材 /
        #6 设置 / #7 拖拽队列 / #8 启动与路由 / #9 作业数据
   ═══════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ═══════════ #0 小工具 ═══════════ */

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  async function api(method, path, body) {
    const init = { method, headers: {} };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(path, init);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
    if (!res.ok) {
      /* 服务端可以带一句 hint（比如「控制台是老进程，重启一下」）——
         只说「没有这个接口」会让人以为是代码坏了 */
      const err = new Error(((data && data.error) || ('HTTP ' + res.status))
        + (data && data.hint ? '　' + data.hint : ''));
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  function toast(msg, kind) {
    const t = el('div', 'toast' + (kind ? ' ' + kind : ''), msg);
    $('toasts').appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 200);
    }, (kind === 'bad' || kind === 'warn') ? 5200 : 2600);
  }

  /** 二次确认（设置里能关掉） */
  let CONFIRM_DANGER = true;
  function confirmBox(title, body) {
    if (!CONFIRM_DANGER) return Promise.resolve(true);
    return new Promise((resolve) => {
      const modal = $('modal');
      $('modalTitle').textContent = title;
      $('modalBody').textContent = body || '';
      modal.hidden = false;
      const done = (v) => {
        modal.hidden = true;
        $('modalOk').removeEventListener('click', okFn);
        $('modalCancel').removeEventListener('click', noFn);
        document.removeEventListener('keydown', keyFn);
        resolve(v);
      };
      const okFn = () => done(true);
      const noFn = () => done(false);
      const keyFn = (e) => { if (e.key === 'Escape') done(false); };
      $('modalOk').addEventListener('click', okFn);
      $('modalCancel').addEventListener('click', noFn);
      document.addEventListener('keydown', keyFn);
      $('modalOk').focus();
    });
  }

  const fmtBytes = (n) => {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  };
  const fmtTime = (ms) => {
    const d = new Date(Number(ms) || 0);
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const STATUS_TEXT = {
    published: '已发布',
    archived: '已归档',
    draft: '草稿',
    unpublished: '未发布',
    'orphan-archive': '产物无登记',
  };
  function badge(a) {
    const key = a.status === 'unpublished' && a.draft ? 'draft' : a.status;
    const cls = a.status === 'orphan-archive' ? 'orphan' : key;
    return `<span class="badge ${cls}">${STATUS_TEXT[key] || a.status}</span>`;
  }

  /* 全局状态 */
  const S = {
    state: null,      /* /api/state 结果 */
    groups: [],
    articles: [],
    stats: {},
    archive: { archived: [] },
    queue: [],
    dirty: false,
    currentPath: null,
    mode: 'split',
  };

  /* ═══════════ #1 编辑器（行号 + 高亮 + Tab 缩进） ═══════════ */

  const MD = {
    init() {
      const ta = $('ed');
      const hl = $('hl');
      const lines = $('lines');

      const render = () => {
        /* 逐行：先转义，再在转义后的文本上着色。
           着色只插入我们自己的 <span>，不会再引入未转义的尖括号。 */
        hl.innerHTML = marked2html(ta.value.split('\n'));

        const n = ta.value.split('\n').length;
        if (lines.childElementCount !== n) {
          const frag = document.createDocumentFragment();
          for (let i = 1; i <= n; i++) frag.appendChild(el('span', null, String(i)));
          lines.replaceChildren(frag);
        }
      };

      /* 逐行：先转义，再着色（标记本身是安全的 span） */
      function marked2html(linesArr) {
        return linesArr.map((line) => {
          let s = esc(line);
          s = s.replace(/^(\s*)(#{1,6})(\s+)/, (m, a, b, c) => `${a}<span class="t-h">${b}</span>${c}`);
          s = s.replace(/^(\s*(?:```|~~~).*)$/, (m, a) => `<span class="t-fence">${a}</span>`);
          s = s.replace(/^(\s*)(&gt;.*)$/, (m, a, b) => `${a}<span class="t-quote">${b}</span>`);
          s = s.replace(/(`+[^`]*`+)/g, (m) => `<span class="t-code">${m}</span>`);
          s = s.replace(/(\$\$[^$]*\$\$|\$[^$\n]+\$)/g, (m) => `<span class="t-math">${m}</span>`);
          s = s.replace(/(\*\*[^*]+\*\*|__[^_]+__)/g, (m) => `<span class="t-strong">${m}</span>`);
          s = s.replace(/(!?\[[^\]]*\]\([^)]*\))/g, (m) => `<span class="t-link">${m}</span>`);
          s = s.replace(/(&lt;\/?[a-zA-Z][^&]*?&gt;)/g, (m) => `<span class="t-tag">${m}</span>`);
          return s;
        }).join('\n');
      }

      const syncScroll = () => {
        hl.scrollTop = ta.scrollTop;
        hl.scrollLeft = ta.scrollLeft;
        lines.scrollTop = ta.scrollTop;
      };

      /* 编辑器是这里才建出来的，所以 input 必须在这一刻绑 ——
         提前到 initWrite 里绑的话，事件触发时 MD_CUR 还是 null，
         预览就永远不刷新（这个坑真踩过）。 */
      ta.addEventListener('input', () => {
        render();
        onEdit();
      });
      ta.addEventListener('scroll', syncScroll, { passive: true });
      ta.addEventListener('keydown', (e) => onEditorKey(e, ta, render));

      /* 拖滚动条也会触发 scroll，够用 */
      render();

      return {
        get value() { return ta.value; },
        set value(v) {
          ta.value = v == null ? '' : String(v);
          render();
          syncScroll();
        },
        focus() { ta.focus(); },
        render,
        /** 在光标处插入（保留选区） */
        insert(before, after, placeholder) {
          const s = ta.selectionStart, en = ta.selectionEnd;
          const v = ta.value;
          const sel = v.slice(s, en) || placeholder || '';
          ta.value = v.slice(0, s) + before + sel + (after || '') + v.slice(en);
          const caret = s + before.length + sel.length;
          ta.setSelectionRange(caret, caret);
          render();
          ta.focus();
          onEdit();
        },
        wrapLine(prefix) {
          const s = ta.selectionStart, en = ta.selectionEnd;
          const v = ta.value;
          const ls = v.lastIndexOf('\n', s - 1) + 1;
          const le = v.indexOf('\n', en) === -1 ? v.length : v.indexOf('\n', en);
          const block = v.slice(ls, le);
          const out = block.split('\n').map((l) => prefix + l).join('\n');
          ta.value = v.slice(0, ls) + out + v.slice(le);
          ta.setSelectionRange(ls, ls + out.length);
          render();
          ta.focus();
          onEdit();
        },
      };
    },
  };

  /** 编辑动作的统一出口：脏标记 + 草稿 + 重新预览。 */
  function onEdit() {
    markDirty();
    scheduleAutosave();
    schedulePreview();
  }

  /** 编辑器按键：Tab 缩进 / 常用快捷键 */
  function onEditorKey(e, ta, render) {
    const meta = e.metaKey || e.ctrlKey;

    if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
      if (s !== en && v.slice(s, en).includes('\n')) {
        /* 多行：整块缩进 / 反缩进 */
        const ls = v.lastIndexOf('\n', s - 1) + 1;
        const block = v.slice(ls, en);
        const out = block.split('\n').map((l) => (e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l)).join('\n');
        ta.value = v.slice(0, ls) + out + v.slice(en);
        ta.setSelectionRange(ls, ls + out.length);
      } else if (e.shiftKey) {
        const ls = v.lastIndexOf('\n', s - 1) + 1;
        const seg = v.slice(ls, s);
        const trimmed = seg.replace(/ {1,2}$/, '');
        ta.value = v.slice(0, ls) + trimmed + v.slice(s);
        ta.setSelectionRange(ls + trimmed.length, ls + trimmed.length);
      } else {
        ta.value = v.slice(0, s) + '  ' + v.slice(en);
        ta.setSelectionRange(s + 2, s + 2);
      }
      render();
      onEdit();
      return;
    }

    if (!meta) return;
    const k = e.key.toLowerCase();
    const map = {
      b: () => MD_CUR.insert('**', '**', '粗体'),
      i: () => MD_CUR.insert('*', '*', '斜体'),
      k: () => MD_CUR.insert('[', '](https://)', '链接文字'),
      e: () => MD_CUR.insert('$', '$', 'x^2'),
      '/': () => MD_CUR.insert('\n| 列 1 | 列 2 |\n| --- | --- |\n|  |  |\n', '', ''),
    };
    if (map[k]) { e.preventDefault(); map[k](); return; }
    if (k === 's') { e.preventDefault(); saveArticle({ publish: false }); }
  }

  let MD_CUR = null;   /* 编辑器实例，onEditorKey 里用 */

  /* ═══════════ #2 写作 ═══════════ */

  let autosaveTimer = null;
  function scheduleAutosave() {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    const ms = (S.state && S.state.settings.autosaveMs) || 1500;
    autosaveTimer = setTimeout(() => {
      /* 本地草稿先落 localStorage：不落盘也能防丢 */
      try {
        localStorage.setItem('console.draft.' + ($('writePath').value || 'untitled'), MD_CUR.value);
        localStorage.setItem('console.draft.at', String(Date.now()));
      } catch { /* 隐私模式下写不了，不影响主流程 */ }
      updateSaveState();
    }, ms);
  }

  function markDirty() {
    S.dirty = true;
    updateSaveState();
  }
  function updateSaveState() {
    const n = $('saveState');
    if (!S.dirty) { n.textContent = '已保存'; n.className = 'save-state saved'; return; }
    n.textContent = '未保存';
    n.className = 'save-state dirty';
  }

  let previewTimer = null;
  function schedulePreview() {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(runPreview, 220);
  }
  async function runPreview() {
    const content = MD_CUR.value;
    try {
      const t0 = performance.now();
      const r = await api('POST', '/api/preview', { content });
      $('preview').innerHTML = r.html;
      $('pvMeta').textContent = '预览 · ' + content.length + ' 字符';
      $('pvMs').textContent = Math.round(performance.now() - t0) + ' ms';
      /* 代码组的标签行由页面脚本生成，预览里补一下 */
      initPreviewWidgets();
      /* 卡片兜底：预渲染稿 / 平台渲染稿里残留的 <card> 换成同一套 a.card 结构 */
      if (window.DocsCard && typeof window.DocsCard.enhance === 'function') {
        window.DocsCard.enhance($('preview'));
      }
      /* mermaid 是浏览器端画的（服务端那一趟只留下 .mermaid 占位） */
      renderMermaidIn($('preview'));
      renderExtras(r);
    } catch (e) {
      $('preview').innerHTML = '<p style="color:var(--danger)">渲染失败：' + esc(e.message) + '</p>';
      $('pvHint').hidden = true;
    }
  }

  /* ═══ 预览增强状态（图表 / 外部插件 / 画不出来的语法） ═══ */

  /**
   * mermaid：本地那份（/vendor/mermaid.min.js，就是 build/node_modules 里的包）
   * 只注入一次，之后每轮预览把 .mermaid 占位画成 SVG。
   * 没装的话服务端会在占位旁边写一条提示，这里直接跳过。
   */
  let mermaidLoading = null;
  function loadMermaid() {
    if (window.mermaid) return Promise.resolve(window.mermaid);
    if (mermaidLoading) return mermaidLoading;
    mermaidLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/vendor/mermaid.min.js';
      s.onload = () => {
        try {
          window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'dark' });
        } catch { /* 初始化参数不认识也不影响后面 run */ }
        resolve(window.mermaid);
      };
      s.onerror = () => { mermaidLoading = null; reject(new Error('mermaid.min.js 没取到')); };
      document.head.appendChild(s);
    });
    return mermaidLoading;
  }

  let mermaidSeq = 0;
  function renderMermaidIn(root) {
    const nodes = [...root.querySelectorAll('.md-mermaid:not([data-processed])')];
    if (!nodes.length) return;
    loadMermaid()
      .then((m) => {
        /* run 是异步的，而且每张图各自可能失败：失败只标记这一张，不影响正文 */
        const seq = ++mermaidSeq;
        nodes.forEach((n) => {
          if (seq !== mermaidSeq) return;           /* 预览又刷新了，这批作废 */
          n.setAttribute('data-processed', '1');
        });
        return m.run({ nodes, suppressErrors: true }).catch(() => {
          nodes.forEach((n) => n.classList.add('md-mermaid-bad'));
        });
      })
      .catch((e) => {
        nodes.forEach((n) => {
          n.setAttribute('data-processed', '1');
          n.classList.add('md-mermaid-bad');
          n.textContent = 'mermaid 没渲染：' + e.message;
        });
      });
  }

  /** 右上角的增强状态 + 画不出来的语法提示 */
  function renderExtras(r) {
    const chip = $('pvExtras');
    const hint = $('pvHint');
    const extras = r && r.extras;
    const missing = (r && r.unsupported) || [];
    const errors = (r && r.setupErrors) || [];

    if (extras && extras.features) {
      const keys = [
        ...extras.features.filter((f) => f.id !== 'plantuml').map((f) => ({ ok: f.ok, label: f.label })),
        ...(extras.external || []).map((p) => ({ ok: p.ok, label: p.label })),
      ];
      const title = [
        ...extras.features.map((f) => `${f.ok ? '✓' : '✗'} ${f.label}：${f.detail}`),
        ...(extras.external || []).map((p) => `${p.ok ? '✓' : '✗'} ${p.label}：${p.detail}`),
      ].join('\n');
      chip.hidden = false;
      chip.title = title;
      chip.textContent = keys.map((k) => (k.ok ? '✓ ' : '✗ ') + k.label).join(' · ') || '只用文档站语法';
      chip.classList.toggle('is-partial', keys.some((k) => !k.ok));
    } else {
      chip.hidden = true;
    }

    const lines = missing.map((u) => `「${u.lang}」这段不会渲染（${u.label}）：${u.detail}`);
    errors.forEach((m) => lines.push('增强装载报错：' + m));
    if (lines.length) {
      hint.hidden = false;
      hint.replaceChildren(...lines.map((t) => el('p', 'pv-hint-line', t)));
    } else {
      hint.hidden = true;
      hint.replaceChildren();
    }
  }

  /** 归档 / 重建返回的 warnings：产物照常生成，但要说清楚哪几篇的图没烘进去 */
  function toastArchiveWarnings(warnings) {
    if (!warnings || !warnings.length) return;
    const first = warnings[0];
    const more = warnings.length > 1 ? `等 ${warnings.length} 处` : '';
    toast(`归档完成，但「${first.lang}」这类图表不进产物（${first.label}）${more}：归档 HTML 不引外部脚本，仍是代码块`, 'warn');
  }

  /** 预览里的代码组 / 选项卡：跟阅读器一样，打开第一个面板 */
  function initPreviewWidgets() {
    const root = $('preview');
    root.querySelectorAll('.code-group').forEach((g) => {
      const tabs = g.querySelector('.cg-tabs');
      const panels = [...g.querySelectorAll('.cg-panel')];
      if (!tabs) return;
      if (panels.length <= 1) { g.setAttribute('data-single', 'true'); return; }
      tabs.replaceChildren();
      panels.forEach((p, i) => {
        const b = el('button', 'cg-tab' + (i === 0 ? ' is-active' : ''), p.dataset.label || '代码');
        b.type = 'button';
        b.addEventListener('click', () => {
          tabs.querySelectorAll('.cg-tab').forEach((x) => x.classList.remove('is-active'));
          b.classList.add('is-active');
          panels.forEach((q, j) => { q.hidden = j !== i; });
        });
        tabs.appendChild(b);
        p.hidden = i !== 0;
      });
    });
  }

  async function openArticle(path, { quiet } = {}) {
    if (S.dirty && !quiet) {
      const go = await confirmBox('还没保存', '当前这篇改了没保存，确定切走吗？');
      if (!go) return;
    }
    try {
      const r = await api('GET', '/api/editor?path=' + encodeURIComponent(path));
      MD_CUR.value = r.content;
      S.currentPath = r.path;
      $('writePath').value = r.path;
      $('writeGroup').value = r.group || '';
      S.dirty = false;
      updateSaveState();
      runPreview();
      setView('write');
      toast('打开了 ' + r.path);
    } catch (e) {
      toast('打不开：' + e.message, 'bad');
    }
  }

  async function saveArticle({ publish }) {
    const path = $('writePath').value.trim();
    if (!path) { toast('先填目标路径，例如 idea/新文章.md', 'bad'); return; }
    try {
      const r = await api('PUT', '/api/article', {
        path,
        content: MD_CUR.value,
        title: ($('writePath').value.split('/').pop() || '').replace(/\.[^.]+$/, ''),
        group: $('writeGroup').value || '未分组',
        publish: !!publish,
      });
      S.currentPath = r.path;
      S.dirty = false;
      updateSaveState();
      try { localStorage.removeItem('console.draft.' + path); } catch { /* 无所谓 */ }
      toast(publish ? '已保存并登记进 sk.json：' + r.path : '已保存：' + r.path, 'ok');
      /* 登记状态变了，刷新统计 */
      await refreshState();
      if (publish) renderManage();
    } catch (e) {
      toast('保存失败：' + e.message, 'bad');
    }
  }

  function initWrite() {
    MD_CUR = MD.init();

    $('btnWriteSave').addEventListener('click', () => saveArticle({ publish: false }));
    $('btnWritePublish').addEventListener('click', () => saveArticle({ publish: true }));
    $('btnWriteLoad').addEventListener('click', () => {
      const p = $('writePath').value.trim();
      if (p) openArticle(p, { quiet: true });
    });
    $('writePath').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnWriteLoad').click(); });

    /* 编辑器的 input 事件在 MD.init 里已经接了（走 onEdit），这里不再重复绑。 */

    /* 工具栏 */
    $('toolbar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-md]');
      if (!btn) return;
      const act = btn.dataset.md;
      const acts = {
        bold: () => MD_CUR.insert('**', '**', '粗体'),
        italic: () => MD_CUR.insert('*', '*', '斜体'),
        strike: () => MD_CUR.insert('~~', '~~', '删除线'),
        code: () => MD_CUR.insert('`', '`', 'code'),
        h2: () => MD_CUR.wrapLine('## '),
        quote: () => MD_CUR.wrapLine('> '),
        ul: () => MD_CUR.wrapLine('- '),
        task: () => MD_CUR.wrapLine('- [ ] '),
        link: () => MD_CUR.insert('[', '](https://)', '链接文字'),
        image: () => MD_CUR.insert('![', '](/p/asset/图片.png)', '图片说明'),
        codeblock: () => MD_CUR.insert('\n```js\n', '\n```\n', 'const a = 1;'),
        math: () => MD_CUR.insert('\n$$\n', '\n$$\n', 'E = mc^2'),
        table: () => MD_CUR.insert('\n| 列 1 | 列 2 |\n| --- | --- |\n|  ', '  |  |\n', ''),
        alert: () => MD_CUR.insert('\n> [!NOTE] 小提示\n> ', '\n', '内容'),
        tabs: () => MD_CUR.insert('\n::: tabs\n@tab:active 第一个\n', '\n@tab 第二个\n\n:::\n', '面板一'),
        codegroup: () => MD_CUR.insert('\n::: code-group\n```js [JavaScript]\n', '\n```\n```python [Python]\nprint(1)\n```\n:::\n', 'const a = 1'),
        spoiler: () => MD_CUR.insert('\n>! ', '\n', '这里是要折起来的内容'),
      };
      (acts[act] || (() => {}))();
    });

    /* 布局切换 */
    document.querySelectorAll('.tool[data-mode]').forEach((b) => {
      b.addEventListener('click', () => setMode(b.dataset.mode));
    });

    /* 分栏拖动 */
    const splitter = $('splitter');
    const work = $('work');
    let dragging = false;
    const onMove = (e) => {
      if (!dragging) return;
      const box = work.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - box.left;
      const pct = Math.min(82, Math.max(18, (x / box.width) * 100));
      $('ed').style.flex = '0 0 ' + pct + '%';
    };
    splitter.addEventListener('mousedown', () => { dragging = true; document.body.style.cursor = 'col-resize'; });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', () => { dragging = false; document.body.style.cursor = ''; });
    splitter.addEventListener('keydown', (e) => {
      const cur = parseFloat($('ed').style.flex?.match(/([\d.]+)%/)?.[1] || '50');
      if (e.key === 'ArrowLeft') { e.preventDefault(); $('ed').style.flex = '0 0 ' + Math.max(18, cur - 4) + '%'; }
      if (e.key === 'ArrowRight') { e.preventDefault(); $('ed').style.flex = '0 0 ' + Math.min(82, cur + 4) + '%'; }
    });

    /* 打开时先把 localStorage 里的草稿捞出来（免得白写） */
    try {
      const last = localStorage.getItem('console.draft.' + ($('writePath').value || 'untitled'));
      if (last && !MD_CUR.value) {
        MD_CUR.value = last;
        markDirty();
      }
    } catch { /* 忽略 */ }
  }

  function setMode(mode) {
    S.mode = mode;
    $('work').dataset.mode = mode;
    document.querySelectorAll('.tool[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  }

  /* ═══════════ #3 管理文章 ═══════════ */

  const selected = new Set();
  let collapsed = {};

  async function renderManage() {
    const q = ($('manageQuery').value || '').trim().toLowerCase();
    const sort = $('manageSort').value;
    const filter = $('manageFilter').value;

    let list = S.articles.filter((a) => a.kind === 'md' || a.kind === 'text');
    if (filter === 'draft') list = list.filter((a) => a.draft && a.status === 'unpublished');
    else if (filter) list = list.filter((a) => a.status === filter);
    if (q) list = list.filter((a) => (a.title + ' ' + a.path).toLowerCase().includes(q));

    const bySort = {
      mtime: (a, b) => b.mtime - a.mtime,
      name: (a, b) => String(a.title).localeCompare(String(b.title), 'zh'),
      status: (a, b) => String(a.status).localeCompare(String(b.status)) || b.mtime - a.mtime,
    };
    list.sort(bySort[sort] || bySort.mtime);

    /* 分组：登记过的按 sk.json 的分组，没登记的归到「未登记」 */
    const groups = new Map();
    for (const a of list) {
      const g = a.group || '未登记（磁盘上有，sk.json 里没有）';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(a);
    }

    const body = $('manageBody');
    body.replaceChildren();
    if (!list.length) { $('manageEmpty').hidden = false; return; }
    $('manageEmpty').hidden = true;

    for (const [gname, items] of groups) {
      const tr = el('tr', 'group-row');
      const td = el('td');
      td.colSpan = 7;
      const btn = el('button');
      btn.type = 'button';
      btn.innerHTML = `<span aria-hidden="true">${collapsed[gname] ? '▸' : '▾'}</span> ${esc(gname)} <em class="mono">${items.length}</em>`;
      btn.addEventListener('click', () => {
        collapsed[gname] = !collapsed[gname];
        try { localStorage.setItem('console.collapsed', JSON.stringify(collapsed)); } catch { /* 忽略 */ }
        renderManage();
      });
      td.appendChild(btn);
      tr.appendChild(td);
      body.appendChild(tr);
      if (collapsed[gname]) continue;

      for (const a of items) {
        const r = el('tr');
        r.dataset.path = a.path;

        const c1 = el('td', 'c-check');
        const cb = el('input');
        cb.type = 'checkbox';
        cb.checked = selected.has(a.path);
        cb.setAttribute('aria-label', '选择 ' + a.title);
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(a.path); else selected.delete(a.path);
          updateBulk();
        });
        c1.appendChild(cb);
        r.appendChild(c1);

        const t = el('td');
        t.innerHTML = `<span class="t-title">${esc(a.title)}</span>${a.isArchive ? ' <span class="badge archived">产物</span>' : ''}`;
        r.appendChild(t);

        const p = el('td');
        p.innerHTML = `<span class="t-path">${esc(a.path)}</span>`;
        r.appendChild(p);

        const s = el('td', 'c-status');
        s.innerHTML = badge(a);
        r.appendChild(s);

        const tm = el('td', 'c-time');
        tm.innerHTML = `<span class="t-time">${fmtTime(a.mtime)}</span>`;
        r.appendChild(tm);

        const sz = el('td', 'c-size');
        sz.innerHTML = `<span class="t-size">${fmtBytes(a.bytes)}</span>`;
        r.appendChild(sz);

        const ac = el('td', 'c-act');
        const box = el('div', 'row-actions');
        const mk = (label, fn, cls) => {
          const b = el('button', cls || null, label);
          b.type = 'button';
          b.addEventListener('click', fn);
          box.appendChild(b);
        };
        mk('编辑', () => openArticle(a.path));
        mk('重命名', () => renameArticle(a));
        mk('分组', () => moveDialog(a));
        if (a.status === 'published') mk('归档', () => archiveOne(a.path));
        if (a.status === 'archived') mk('取消归档', () => unarchiveOne(a));
        mk('删除', () => deleteArticle(a), 'danger');
        ac.appendChild(box);
        r.appendChild(ac);

        body.appendChild(r);
      }
    }

    $('checkAll').checked = false;
    updateBulk();
  }

  function selectedMd() { return [...selected]; }

  function updateBulk() {
    const bar = $('bulkBar');
    const n = selected.size;
    bar.hidden = n === 0;
    $('bulkCount').textContent = '已选 ' + n + ' 篇';
  }

  async function renameArticle(a) {
    const to = prompt('新文件名（含后缀）', a.path.split('/').pop());
    if (!to || to === a.path.split('/').pop()) return;
    try {
      const r = await api('POST', '/api/article/rename', { path: a.path, to });
      toast('已改名为 ' + r.path, 'ok');
      await refreshState();
      renderManage();
    } catch (e) { toast('改名失败：' + e.message, 'bad'); }
  }

  async function moveDialog(a) {
    const g = prompt('移到哪个分组？（填新名字就是新建分组）', a.group || '未分组');
    if (!g) return;
    try {
      await api('POST', '/api/article/move', { path: a.path, group: g });
      toast('已移到「' + g + '」', 'ok');
      await refreshState();
      renderManage();
    } catch (e) { toast('移动失败：' + e.message, 'bad'); }
  }

  async function deleteArticle(a) {
    const go = await confirmBox('删除这篇文章？',
      a.path + '\n\n文件会从磁盘上删掉，登记也一并撤销。这个动作不能撤销。');
    if (!go) return;
    try {
      await api('POST', '/api/article/delete', { path: a.path });
      selected.delete(a.path);
      toast('已删除 ' + a.path, 'ok');
      await refreshState();
      renderManage();
    } catch (e) { toast('删除失败：' + e.message, 'bad'); }
  }

  async function archiveOne(path) {
    try {
      const r = await api('POST', '/api/archive', { paths: [path] });
      toast('已归档 → ' + (r.archived[0] ? r.archived[0].output : ''), 'ok');
      toastArchiveWarnings(r.warnings);
      await refreshState();
      renderManage();
      renderArchive();
    } catch (e) { toast('归档失败：' + e.message, 'bad'); }
  }

  async function unarchiveOne(a) {
    const go = await confirmBox('取消归档？',
      (a.archivedPath || a.path) + '\n\n产物会删掉，原文从留底目录搬回 /p，登记还原。');
    if (!go) return;
    try {
      const r = await api('POST', '/api/unarchive', { path: a.path });
      toast('已取消归档，原文回到 ' + (r.restored || '?'), 'ok');
      await refreshState();
      renderManage();
      renderArchive();
    } catch (e) { toast('取消失败：' + e.message, 'bad'); }
  }

  function initManage() {
    $('btnManageRefresh').addEventListener('click', async () => { await refreshState(); renderManage(); toast('已刷新'); });
    $('btnManageNew').addEventListener('click', async () => {
      const p = prompt('新文章的路径（相对 /p/）', '笔记/新想法.md');
      if (!p) return;
      try {
        const r = await api('POST', '/api/article/new', { path: p });
        toast('建好了：' + r.path, 'ok');
        await refreshState();
        await openArticle(r.path);
      } catch (e) { toast('新建失败：' + e.message, 'bad'); }
    });
    $('manageQuery').addEventListener('input', renderManage);
    $('manageSort').addEventListener('change', renderManage);
    $('manageFilter').addEventListener('change', renderManage);
    $('checkAll').addEventListener('change', (e) => {
      const on = e.target.checked;
      selected.clear();
      if (on) {
        S.articles.filter((a) => a.kind === 'md' || a.kind === 'text').forEach((a) => selected.add(a.path));
      }
      renderManage();
    });

    $('bulkClear').addEventListener('click', () => { selected.clear(); renderManage(); });

    $('bulkArchive').addEventListener('click', async () => {
      const paths = selectedMd().filter((p) => !p.startsWith('archive/'));
      if (!paths.length) { toast('选中的里面没有可归档的 .md', 'bad'); return; }
      const go = await confirmBox('归档这 ' + paths.length + ' 篇？',
        paths.join('\n') + '\n\n原文会移到项目根的留底目录，/p 下不再保留；产物写进 /p/archive/ 并登记进 sk.json。');
      if (!go) return;
      try {
        const r = await api('POST', '/api/archive', { paths });
        toast('归档完成：' + r.archived.length + ' 篇', 'ok');
        toastArchiveWarnings(r.warnings);
        selected.clear();
        await refreshState();
        renderManage();
        renderArchive();
      } catch (e) { toast('归档失败：' + e.message, 'bad'); }
    });

    $('bulkUnarchive').addEventListener('click', async () => {
      const paths = selectedMd();
      if (!paths.length) return;
      const go = await confirmBox('取消归档这 ' + paths.length + ' 篇？', paths.join('\n'));
      if (!go) return;
      let ok = 0;
      for (const p of paths) {
        try { await api('POST', '/api/unarchive', { path: p }); ok++; } catch (e) { toast(p + '：' + e.message, 'bad'); }
      }
      toast('已取销归档 ' + ok + ' 篇', 'ok');
      selected.clear();
      await refreshState();
      renderManage();
      renderArchive();
    });

    $('bulkMove').addEventListener('click', async () => {
      const g = $('bulkGroup').value;
      if (!g) { toast('先在右边选一个分组', 'bad'); return; }
      const paths = selectedMd();
      let ok = 0;
      for (const p of paths) {
        try { await api('POST', '/api/article/move', { path: p, group: g }); ok++; }
        catch (e) { toast(p + '：' + e.message, 'bad'); }
      }
      toast('已移动 ' + ok + ' 篇到「' + g + '」', 'ok');
      await refreshState();
      renderManage();
    });

    $('bulkDelete').addEventListener('click', async () => {
      const paths = selectedMd();
      const go = await confirmBox('删除这 ' + paths.length + ' 篇？', paths.join('\n') + '\n\n文件会从磁盘删掉，不能撤销。');
      if (!go) return;
      let ok = 0;
      for (const p of paths) {
        try { await api('POST', '/api/article/delete', { path: p }); ok++; } catch (e) { toast(p + '：' + e.message, 'bad'); }
      }
      toast('已删除 ' + ok + ' 篇', 'ok');
      selected.clear();
      await refreshState();
      renderManage();
    });
  }

  /* ═══════════ #4 归档与预渲染 ═══════════ */

  const archSelected = new Set();

  function renderArchive() {
    const can = S.articles.filter((a) => a.kind === 'md' && a.status === 'published');
    const arch = S.archive.archived || [];

    $('canCount').textContent = String(can.length);
    $('archCount').textContent = String(arch.length);
    $('archSize').textContent = '产物 ' + fmtBytes(arch.reduce((n, a) => n + a.bytes, 0)) +
      ' · 会被一起上传到站点';

    const cl = $('canList');
    cl.replaceChildren();
    if (!can.length) cl.appendChild(el('li', null, '没有可归档的 .md（未发布的文章先「发布」再归档）'));
    for (const a of can) {
      const li = el('li', archSelected.has(a.path) ? 'on' : null);
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = archSelected.has(a.path);
      cb.setAttribute('aria-label', '选择 ' + a.title);
      cb.addEventListener('change', () => {
        if (cb.checked) archSelected.add(a.path); else archSelected.delete(a.path);
        li.classList.toggle('on', cb.checked);
      });
      li.appendChild(cb);
      const body = el('div', 'a-body');
      body.innerHTML = `<span class="a-title">${esc(a.title)}</span>` +
        `<span class="a-meta">${esc(a.path)} · ${fmtBytes(a.bytes)} · ${fmtTime(a.mtime)}</span>`;
      li.appendChild(body);
      li.addEventListener('click', (e) => { if (e.target !== cb) cb.click(); });
      cl.appendChild(li);
    }

    const al = $('archList');
    al.replaceChildren();
    if (!arch.length) al.appendChild(el('li', null, '还没有归档产物。勾左边的文章 → 「归档选中」。'));
    for (const a of arch) {
      const li = el('li', archSelected.has(a.path) ? 'on' : null);
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = archSelected.has(a.path);
      cb.setAttribute('aria-label', '选择 ' + a.title);
      cb.addEventListener('change', () => {
        if (cb.checked) archSelected.add(a.path); else archSelected.delete(a.path);
        li.classList.toggle('on', cb.checked);
      });
      li.appendChild(cb);

      const body = el('div', 'a-body');
      body.innerHTML =
        `<span class="a-title">${esc(a.title)}${a.registered ? '' : ' <span class="badge orphan">未登记</span>'}</span>` +
        `<span class="a-meta">${esc(a.path)} · ${fmtBytes(a.bytes)} · 版本 ${a.versions}</span>` +
        `<span class="a-meta">原文留底：${esc(a.originalRel || '（元数据缺失）')}${a.originalExists ? '' : ' ⚠ 不在了'}</span>`;
      li.appendChild(body);

      const acts = el('div', 'a-acts');
      const mk = (label, fn, cls) => {
        const b = el('button', cls || null, label); b.type = 'button';
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        acts.appendChild(b);
      };
      mk('预览', () => window.open('/' + a.path, '_blank', 'noopener'));
      mk('回滚', () => rollbackOne(a));
      mk('取消归档', () => unarchiveOne(a), 'danger');
      li.appendChild(acts);

      al.appendChild(li);
    }
  }

  async function rollbackOne(a) {
    const go = await confirmBox('回滚到上一版？', a.path + '\n\n当前这一版会先存进 .versions，所以还能再回滚回来。');
    if (!go) return;
    try {
      const r = await api('POST', '/api/archive/rollback', { path: a.path });
      toast('已回滚到 ' + r.restoredFrom, 'ok');
      await refreshState();
      renderArchive();
    } catch (e) { toast('回滚失败：' + e.message, 'bad'); }
  }

  function initArchive() {
    $('btnArchiveRefresh').addEventListener('click', async () => { await refreshState(); renderArchive(); toast('已刷新'); });

    $('btnArchiveGo').addEventListener('click', async () => {
      const paths = [...archSelected].filter((p) => !p.startsWith('archive/'));
      if (!paths.length) { toast('先勾左边的文章', 'bad'); return; }
      const go = await confirmBox('归档这 ' + paths.length + ' 篇？',
        paths.join('\n') + '\n\n原文移到留底目录、产物写进 /p/archive/ 并登记 sk.json。');
      if (!go) return;
      try {
        const r = await api('POST', '/api/archive', { paths });
        toast('归档完成：' + r.archived.length + ' 篇', 'ok');
        toastArchiveWarnings(r.warnings);
        archSelected.clear();
        await refreshState();
        renderArchive();
        renderManage();
      } catch (e) { toast('归档失败：' + e.message, 'bad'); }
    });

    $('btnUnarchiveGo').addEventListener('click', async () => {
      const paths = [...archSelected];
      if (!paths.length) { toast('先勾右边的产物', 'bad'); return; }
      const go = await confirmBox('取消归档这 ' + paths.length + ' 篇？', paths.join('\n'));
      if (!go) return;
      let ok = 0;
      for (const p of paths) {
        try { await api('POST', '/api/unarchive', { path: p }); ok++; } catch (e) { toast(p + '：' + e.message, 'bad'); }
      }
      toast('已取销 ' + ok + ' 篇', 'ok');
      archSelected.clear();
      await refreshState();
      renderArchive();
      renderManage();
    });

    $('btnReshell').addEventListener('click', async () => {
      const paths = [...archSelected].filter((p) => p.startsWith('archive/'));
      if (!paths.length) { toast('「重刷外壳」作用于右边勾选的已归档产物', 'bad'); return; }
      const go = await confirmBox('重刷这 ' + paths.length + ' 篇的外壳？',
        paths.join('\n') + '\n\n正文不动：只按当前模板重写 head / 顶栏 / 侧栏目录 / 页脚。' +
        '\n覆盖前会先存一版到 .versions，随时能回滚。');
      if (!go) return;
      try {
        const r = await api('POST', '/api/archive/reshell', { paths });
        const n = (r.reshelled || []).length;
        toast('重刷完成：' + n + ' 篇' + (r.failed && r.failed.length ? '，' + r.failed.length + ' 篇失败' : ''), n ? 'ok' : 'bad');
        for (const f of (r.failed || [])) toast(f.path + '：' + f.error, 'bad');
        await refreshState();
        renderArchive();
      } catch (e) { toast('重刷失败：' + e.message, 'bad'); }
    });

    $('btnRebuild').addEventListener('click', async () => {
      const paths = [...archSelected].filter((p) => p.startsWith('archive/'));
      if (!paths.length) { toast('「重新构建」只作用于右边勾选的已归档产物', 'bad'); return; }
      try {
        const r = await api('POST', '/api/archive/rebuild', { paths });
        toast('重新构建了 ' + r.rebuilt.length + ' 篇', 'ok');
        toastArchiveWarnings(r.warnings);
        await refreshState();
        renderArchive();
      } catch (e) { toast('重建失败：' + e.message, 'bad'); }
    });
  }

  /* ═══════════ #5 素材库 ═══════════ */

  function renderAssets() {
    const q = ($('assetQuery').value || '').trim().toLowerCase();
    const kind = $('assetFilter').value;
    let list = S.articles.filter((a) => ['image', 'pdf', 'audio', 'video'].includes(a.kind));
    if (kind) list = list.filter((a) => a.kind === kind);
    if (q) list = list.filter((a) => a.path.toLowerCase().includes(q));

    const grid = $('assetGrid');
    grid.replaceChildren();
    $('assetEmpty').hidden = list.length > 0;
    if (!list.length) return;

    for (const a of list) {
      const card = el('div', 'asset');
      const thumb = el('div', 'asset-thumb');
      const url = a.href;
      if (a.kind === 'image') {
        const img = el('img');
        img.src = url; img.loading = 'lazy'; img.alt = a.title;
        thumb.appendChild(img);
      } else if (a.kind === 'audio') {
        const au = el('audio'); au.controls = true; au.preload = 'none'; au.src = url;
        thumb.appendChild(au);
      } else {
        thumb.innerHTML = a.kind === 'pdf'
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l5 5v13H6z"/><path d="M14 3v6h6"/><path d="M9 14h6M9 17h4"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>';
      }
      card.appendChild(thumb);

      const body = el('div', 'asset-body');
      body.innerHTML = `<span class="asset-name">${esc(a.path.split('/').pop())}</span>` +
        `<span class="asset-meta">${esc(a.path)} · ${fmtBytes(a.bytes)}</span>`;
      card.appendChild(body);

      const acts = el('div', 'asset-acts');
      const mk = (label, fn, cls) => {
        const b = el('button', cls || null, label); b.type = 'button';
        b.addEventListener('click', fn);
        acts.appendChild(b);
      };
      mk('打开', () => window.open(url, '_blank', 'noopener'));
      mk('复制路径', async () => {
        try { await navigator.clipboard.writeText(a.path); toast('已复制 ' + a.path, 'ok'); }
        catch { prompt('手动复制：', a.path); }
      });
      mk('删除', async () => {
        const go = await confirmBox('删除这个素材？', a.path + '\n\n文件会从磁盘删掉，不能撤销。');
        if (!go) return;
        try {
          await api('POST', '/api/article/delete', { path: a.path });
          toast('已删除 ' + a.path, 'ok');
          await refreshState();
          renderAssets();
        } catch (e) { toast('删除失败：' + e.message, 'bad'); }
      }, 'danger');
      card.appendChild(acts);

      grid.appendChild(card);
    }
  }

  function initAssets() {
    $('btnAssetsRefresh').addEventListener('click', async () => { await refreshState(); renderAssets(); toast('已刷新'); });
    $('assetQuery').addEventListener('input', renderAssets);
    $('assetFilter').addEventListener('change', renderAssets);

    $('btnAssetsPick').addEventListener('click', () => $('assetPicker').click());
    $('assetPicker').addEventListener('change', async (e) => {
      const files = [...e.target.files];
      if (!files.length) return;
      await enqueueFiles(files);
      e.target.value = '';
    });
  }

  /* ═══════════ #6 设置 ═══════════ */

  function renderSettings() {
    const s = S.state.settings;
    const form = $('settingsForm');
    form.replaceChildren();

    const group = (title, rows) => {
      const g = el('section', 'set-group');
      g.appendChild(el('h2', null, title));
      rows.forEach((r) => g.appendChild(r));
      return g;
    };
    const row = (label, node, hint) => {
      const r = el('div', 'set-row');
      const l = el('label', null, label);
      r.appendChild(l);
      const box = el('div', 'len');
      box.appendChild(node);
      r.appendChild(box);
      if (hint) r.title = hint;
      return r;
    };
    const input = (name, type) => {
      const i = el('input', 'input');
      i.type = type || 'text';
      i.dataset.setting = name;
      i.value = s[name];
      return i;
    };

    form.appendChild(group('外观', [
      (() => {
        const sel = el('select', 'input');
        sel.dataset.setting = 'uiTheme';
        [['dark', '深色（推荐）'], ['light', '浅色']].forEach(([v, t]) => {
          const o = el('option', null, t); o.value = v; sel.appendChild(o);
        });
        sel.value = s.uiTheme === 'light' ? 'light' : 'dark';
        return row('控制台主题', sel, '只影响控制台自己；归档产物用的主题在「路径」那一组');
      })(),
      (() => {
        const r = el('input'); r.type = 'range'; r.min = '11'; r.max = '22'; r.step = '1';
        r.dataset.setting = 'editorFontSize'; r.value = s.editorFontSize;
        const out = el('em', 'mono', s.editorFontSize + 'px');
        r.addEventListener('input', () => { out.textContent = r.value + 'px'; });
        const wrap = el('div', 'len'); wrap.appendChild(r); wrap.appendChild(out);
        const rr = el('div', 'set-row');
        rr.appendChild(el('label', null, '编辑器字号'));
        rr.appendChild(wrap);
        return rr;
      })(),
      (() => {
        const r = el('input'); r.type = 'range'; r.min = '400'; r.max = '6000'; r.step = '100';
        r.dataset.setting = 'autosaveMs'; r.value = s.autosaveMs;
        const out = el('em', 'mono', s.autosaveMs + ' ms');
        r.addEventListener('input', () => { out.textContent = r.value + ' ms'; });
        const wrap = el('div', 'len'); wrap.appendChild(r); wrap.appendChild(out);
        const rr = el('div', 'set-row');
        rr.appendChild(el('label', null, '自动保存间隔'));
        rr.appendChild(wrap);
        return rr;
      })(),
      (() => {
        const cb = el('input'); cb.type = 'checkbox'; cb.dataset.setting = 'confirmDanger';
        cb.checked = !!s.confirmDanger;
        return row('危险操作二次确认', cb);
      })(),
    ]));

    form.appendChild(group('路径', [
      row('归档产物的主题', (() => {
        const sel = el('select', 'input');
        sel.dataset.setting = 'theme';
        [['obsidian', '曜石（默认）'], ['cloud', '云舞者'], ['linen', '暖米'], ['ink', '水墨'],
         ['forest', '森林'], ['ocean', '深海'], ['rose', '玫瑰'], ['sepia', '羊皮纸'],
         ['midnight', '午夜'], ['paper', '纸张'], ['amber', '琥珀'], ['moss', '苔藓']].forEach(([v, t]) => {
          const o = el('option', null, t); o.value = v; sel.appendChild(o);
        });
        sel.value = s.theme;
        sel.dataset.setting = 'theme';
        return sel;
      })(), '归档 HTML 的 data-theme，和阅读器 12 套主题一致'),
      row('归档输出目录', input('archiveDir'), '站点绝对路径，默认 p/archive'),
      row('原文留底目录', input('paraDir'), '项目工作空间相对路径，默认 para（站点之外，不会被上传）'),
      row('sk.json 路径', input('skPath'), '文档站清单，默认 sk.json'),
    ]));

    /* 预览：默认行为都在这里定，界面上就不用每次再选 */
    const pvSelect = (name, opts, value) => {
      const sel = el('select', 'input');
      sel.dataset.setting = name;
      opts.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; sel.appendChild(o); });
      sel.value = value;
      return sel;
    };
    const pvCheck = (name, checked) => {
      const cb = el('input'); cb.type = 'checkbox';
      cb.dataset.setting = name; cb.checked = !!checked;
      return cb;
    };
    form.appendChild(group('预览', [
      row('预览服务端口', (() => {
        const i = el('input', 'input');
        i.type = 'number'; i.min = '1'; i.max = '65535'; i.step = '1';
        i.dataset.setting = 'previewPort';
        i.value = s.previewPort;
        return i;
      })(), '默认 8790；控制台自己是 8791，刻意错开'),
      row('进面板自动开服务', pvCheck('previewAutoStart', s.previewAutoStart),
        '打开「预览」面板就把服务起起来'),
      row('开服务后打开首页', pvCheck('previewOpenAfterStart', s.previewOpenAfterStart),
        '点「Server On」之后顺手打开站点根'),
      row('点页面的默认行为', pvSelect('previewClickMode', [
        ['auto', '没开就先开，再打开（推荐）'],
        ['server', '只打开（服务得先开着）'],
        ['path', '只复制站点路径'],
      ], s.previewClickMode), '点页面标题时干什么'),
      row('页面清单来源', pvSelect('previewTreeSource', [
        ['auto', '自动：清单优先，目录补齐（推荐）'],
        ['manifest', '只看清单：site.json / collection / sk.json'],
        ['dir', '只扫目录：盘上所有 .html'],
      ], s.previewTreeSource), '「预览」面板默认按哪份来源列页面'),
    ]));

    const hint = el('p', 'set-hint',
      '路径改完点右上角「保存设置」。归档目录必须在 /p 下（产物要跟着站点上传），' +
      '留底目录必须在项目根里（站点之外，prep-deploy 不会碰它）。');
    form.appendChild(hint);

    const env = $('envInfo');
    env.replaceChildren();
    const add = (k, v) => { env.appendChild(el('dt', null, k)); env.appendChild(el('dd', null, String(v))); };
    add('工作空间', S.state.paths.workspaceRoot);
    add('站点根', S.state.paths.siteRoot);
    add('文章目录', S.state.paths.pDir);
    add('留底目录', S.state.paths.paraDir);
    add('归档目录', S.state.paths.archiveDir);
    add('预渲染核心', S.state.core.ok ? S.state.core.file : '⚠ ' + S.state.core.error);
    add('预览服务', (PV.service && PV.service.running)
      ? PV.service.url
      : ('没开（端口 ' + s.previewPort + '，点预览面板的 Server On）'));
  }

  async function saveSettings() {
    const form = $('settingsForm');
    const settings = {};
    form.querySelectorAll('[data-setting]').forEach((n) => {
      const key = n.dataset.setting;
      if (n.type === 'checkbox') settings[key] = n.checked;
      else if (n.type === 'range' || n.type === 'number') settings[key] = Number(n.value);
      else settings[key] = n.value;
    });

    try {
      S.state = await api('PUT', '/api/settings', { settings });
      applyTheme(S.state.settings.uiTheme);
      CONFIRM_DANGER = !!S.state.settings.confirmDanger;
      $('settingsNote').hidden = false;
      $('settingsNote').textContent = '已保存 · ' + new Date().toLocaleTimeString();
      toast('设置已保存', 'ok');
      renderSettings();
    } catch (e) {
      toast('保存失败：' + e.message, 'bad');
    }
  }

  function applyTheme(uiTheme) {
    document.documentElement.dataset.theme = uiTheme === 'light' ? 'light' : 'dark';
  }

  function initSettings() {
    $('btnSettingsSave').addEventListener('click', saveSettings);
  }

  /* ═══════════ #7 拖拽入队 ═══════════ */

  const TEXT_EXT = ['.md', '.markdown', '.mdown', '.txt'];
  const KNOWN_EXT = TEXT_EXT.concat(['.html', '.htm', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg',
    '.pdf', '.mp3', '.wav', '.ogg', '.m4a', '.mp4', '.webm', '.mov']);

  function fileKind(name) {
    const ext = ('.' + String(name).split('.').pop()).toLowerCase();
    if (TEXT_EXT.includes(ext)) return 'text';
    if (ext === '.html' || ext === '.htm') return 'html';
    if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext)) return 'image';
    if (ext === '.pdf') return 'pdf';
    if (['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) return 'audio';
    if (['.mp4', '.webm', '.mov'].includes(ext)) return 'video';
    return null;
  }

  function readAsBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const s = String(fr.result || '');
        resolve(s.slice(s.indexOf(',') + 1));
      };
      fr.onerror = () => reject(new Error('读文件失败：' + file.name));
      fr.readAsDataURL(file);
    });
  }

  /** 拖入或选择文件 → 组队列（先读内容、判类型、预判重名） */
  async function enqueueFiles(files) {
    const unknown = [];
    const items = [];

    for (const f of files) {
      const kind = fileKind(f.name);
      if (!kind) { unknown.push(f.name); continue; }
      const item = {
        file: f,
        name: f.name,
        kind,
        bytes: f.size,
        target: (kind === 'image' || kind === 'pdf' || kind === 'audio' || kind === 'video' ? 'asset/' : '') + f.name,
        title: f.name.replace(/\.[^.]+$/, ''),
        group: '未分组',
        text: null,
        conflict: 'rename',
        archive: false,
        publish: kind === 'text',
        htmlMode: 'page',
      };
      if (kind === 'text' || kind === 'html') {
        try { item.text = await f.text(); } catch { item.text = ''; }
        if (kind === 'html' && item.text) {
          const m = /<title[^>]*>([^<]{1,80})<\/title>/i.exec(item.text);
          if (m) item.title = m[1].trim();
        }
      }
      items.push(item);
    }

    /* 重名预判交给后端（它才知道盘上有什么） */
    try {
      const r = await api('POST', '/api/queue', {
        files: items.map((i) => ({ name: i.name, targetDir: i.target.includes('/') ? i.target.split('/')[0] : '', bytes: i.bytes })),
      });
      r.items.forEach((info, idx) => {
        if (!items[idx]) return;
        items[idx].preview = info;
        if (info.conflict) items[idx].conflict = 'rename';
      });
    } catch { /* 预判失败不影响入队 */ }

    S.queue.push(...items);
    renderQueue();
    openQueue();
    if (unknown.length) toast('这些类型不认识，没入队：' + unknown.join('、'), 'bad');
    if (items.length) toast('入队 ' + items.length + ' 个文件', 'ok');
  }

  function openQueue() {
    $('queueDrawer').classList.add('on');
    $('queueDrawer').setAttribute('aria-hidden', 'false');
    $('scrim').hidden = false;
  }
  function closeQueue() {
    $('queueDrawer').classList.remove('on');
    $('queueDrawer').setAttribute('aria-hidden', 'true');
    $('scrim').hidden = true;
  }

  function renderQueue() {
    const list = $('queueList');
    $('queueCount').textContent = String(S.queue.length);
    list.replaceChildren();
    if (!S.queue.length) {
      list.appendChild(el('p', 'empty', '队列是空的。把文件拖进窗口就会进来。'));
      return;
    }

    S.queue.forEach((it, idx) => {
      const card = el('div', 'qitem');
      card.dataset.idx = String(idx);

      const head = el('div', 'qitem-head');
      head.appendChild(el('b', null, it.name));
      const kindName = { text: '文本', html: 'HTML', image: '图片', pdf: 'PDF', audio: '音频', video: '视频' }[it.kind] || it.kind;
      head.appendChild(el('span', 'badge unpublished', kindName + ' · ' + fmtBytes(it.bytes)));
      if (it.preview && it.preview.conflict) {
        const c = el('span', 'qconflict', '⚠ 已存在同名文件');
        head.appendChild(c);
      }
      card.appendChild(head);

      const grid = el('div', 'qgrid');
      const f1 = el('label', 'field');
      f1.appendChild(el('span', null, '目标路径（相对 /p/）'));
      const inp = el('input', 'input mono');
      inp.value = it.target;
      inp.addEventListener('input', () => { it.target = inp.value; });
      f1.appendChild(inp);
      grid.appendChild(f1);

      const f2 = el('label', 'field');
      f2.appendChild(el('span', null, '标题'));
      const t = el('input', 'input');
      t.value = it.title;
      t.addEventListener('input', () => { it.title = t.value; });
      f2.appendChild(t);
      grid.appendChild(f2);

      const f3 = el('label', 'field');
      f3.appendChild(el('span', null, '分组'));
      const gsel = el('select', 'input');
      ['未分组'].concat(S.groups).forEach((g) => { const o = el('option', null, g); o.value = g; gsel.appendChild(o); });
      gsel.value = it.group;
      gsel.addEventListener('change', () => { it.group = gsel.value; });
      f3.appendChild(gsel);
      grid.appendChild(f3);

      if (it.preview && it.preview.conflict) {
        const f4 = el('label', 'field');
        f4.appendChild(el('span', null, '重名怎么办'));
        const csel = el('select', 'input');
        [['rename', '自动改名'], ['overwrite', '覆盖'], ['skip', '跳过']].forEach(([v, tx]) => {
          const o = el('option', null, tx); o.value = v; csel.appendChild(o);
        });
        csel.value = it.conflict;
        csel.addEventListener('change', () => { it.conflict = csel.value; });
        f4.appendChild(csel);
        grid.appendChild(f4);
      }
      card.appendChild(grid);

      const row = el('div', 'qrow');
      if (it.kind === 'text' || it.kind === 'html') {
        const l1 = el('label');
        const cb1 = el('input'); cb1.type = 'checkbox'; cb1.checked = it.publish;
        cb1.addEventListener('change', () => { it.publish = cb1.checked; });
        l1.appendChild(cb1); l1.appendChild(document.createTextNode('发布到 sk.json'));
        row.appendChild(l1);
      }
      const l2 = el('label');
      const cb2 = el('input'); cb2.type = 'checkbox'; cb2.checked = it.archive;
      cb2.addEventListener('change', () => { it.archive = cb2.checked; });
      l2.appendChild(cb2); l2.appendChild(document.createTextNode('同时归档（预渲染）'));
      row.appendChild(l2);

      if (it.kind === 'html') {
        const l3 = el('label');
        l3.appendChild(document.createTextNode('HTML 处理：'));
        const hsel = el('select', 'input');
        [['page', '当独立页面上传'], ['extract', '提取正文转 Markdown'], ['asset', '只当素材']].forEach(([v, tx]) => {
          const o = el('option', null, tx); o.value = v; hsel.appendChild(o);
        });
        hsel.value = it.htmlMode;
        hsel.addEventListener('change', () => { it.htmlMode = hsel.value; });
        l3.appendChild(hsel);
        row.appendChild(l3);
      }

      const spacer = el('span'); spacer.style.flex = '1';
      row.appendChild(spacer);

      const bp = el('button', 'btn primary', '发布这一个'); bp.type = 'button';
      bp.addEventListener('click', () => publishQueue([idx]));
      const bd = el('button', 'btn ghost', '移除'); bd.type = 'button';
      bd.addEventListener('click', () => { S.queue.splice(idx, 1); renderQueue(); });
      row.appendChild(bp); row.appendChild(bd);

      card.appendChild(row);
      list.appendChild(card);
    });
  }

  /** HTML → 保守的 Markdown 提取（不追求完美，界面里也提示了要人眼过一遍） */
  function htmlToMarkdown(html) {
    let s = String(html);
    s = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(p|div|section|article|li|h[1-6])>/gi, '\n\n');
    s = s.replace(/<h1[^>]*>/gi, '\n# ').replace(/<h2[^>]*>/gi, '\n## ')
      .replace(/<h3[^>]*>/gi, '\n### ').replace(/<h4[^>]*>/gi, '\n#### ')
      .replace(/<h5[^>]*>/gi, '\n##### ').replace(/<h6[^>]*>/gi, '\n###### ');
    s = s.replace(/<li[^>]*>/gi, '- ');
    s = s.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
    s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
    s = s.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
    s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
    s = s.replace(/<[^>]+>/g, '');
    s = s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    return s.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  async function publishQueue(indexes) {
    const picks = indexes.map((i) => S.queue[i]).filter(Boolean);
    if (!picks.length) return;

    const items = [];
    for (const it of picks) {
      const base = { name: it.name, target: it.target, title: it.title, group: it.group, conflict: it.conflict };
      if (it.kind === 'text') {
        items.push({ ...base, text: it.text, publish: it.publish, archive: it.archive });
      } else if (it.kind === 'html') {
        if (it.htmlMode === 'extract') {
          const md = htmlToMarkdown(it.text || '');
          items.push({ ...base, name: it.name.replace(/\.html?$/i, '.md'), target: it.target.replace(/\.html?$/i, '.md'), text: md, publish: it.publish, archive: it.archive });
        } else if (it.htmlMode === 'asset') {
          items.push({ ...base, dataBase64: await readAsBase64(it.file), publish: false, archive: false });
        } else {
          items.push({ ...base, dataBase64: await readAsBase64(it.file), publish: it.publish, archive: it.archive });
        }
      } else {
        items.push({ ...base, dataBase64: await readAsBase64(it.file), publish: false, archive: it.archive });
      }
    }

    try {
      const r = await api('POST', '/api/publish-drop', { items });
      const okN = r.results.filter((x) => x.ok).length;
      const bad = r.results.filter((x) => !x.ok);
      toast('发布完成：成功 ' + okN + ' 个' + (bad.length ? '，跳过/失败 ' + bad.length + ' 个' : ''), bad.length ? 'bad' : 'ok');
      bad.forEach((b) => toast((b.name || '') + '：' + (b.reason || '失败'), 'bad'));

      /* 移除已成功的；失败的留着让人改 */
      const doneSet = new Set();
      for (const idx of indexes) {
        const it = S.queue[idx];
        const hit = r.results.find((x) => x.name === it.name && x.ok);
        if (hit) doneSet.add(idx);
      }
      S.queue = S.queue.filter((_, i) => !doneSet.has(i));
      renderQueue();
      if (!S.queue.length) closeQueue();
      await refreshState();
      renderManage();
      renderArchive();
      renderAssets();
    } catch (e) {
      toast('发布失败：' + e.message, 'bad');
    }
  }

  function initDrop() {
    const veil = $('dropVeil');
    let depth = 0;

    window.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      depth++;
      veil.hidden = false;
    });
    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
    });
    window.addEventListener('dragleave', () => {
      depth = Math.max(0, depth - 1);
      if (!depth) veil.hidden = true;
    });
    window.addEventListener('drop', async (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      depth = 0;
      veil.hidden = true;
      await enqueueFiles([...e.dataTransfer.files]);
    });

    $('btnQueueClose').addEventListener('click', closeQueue);
    $('scrim').addEventListener('click', closeQueue);
    $('btnQueueClear').addEventListener('click', () => { S.queue = []; renderQueue(); closeQueue(); });
    $('btnQueuePublishAll').addEventListener('click', () => publishQueue(S.queue.map((_, i) => i)));
  }

  /* ═══════════ #9 文档清单（sk.json） ═══════════ */

  const MFS = { data: null, mode: 'table', dirty: false, picked: new Set() };

  function manifestHeader() {
    const d = MFS.data;
    if (!d) return;
    $('manifestSub').textContent = `${d.file} · ${d.stats.groups} 组 / ${d.stats.entries} 条 · 约定：路径相对 /p`;
    $('manifestStats').innerHTML =
      `<div class="stat"><b>${d.stats.groups}</b><span>分组</span></div>` +
      `<div class="stat"><b>${d.stats.entries}</b><span>条目</span></div>` +
      `<div class="stat ${d.stats.problems ? 's-draft' : 's-pub'}"><b>${d.stats.problems}</b><span>问题</span></div>` +
      `<div class="stat"><b>${d.stats.unregistered}</b><span>未登记</span></div>`;
  }

  function renderManifest() {
    const d = MFS.data;
    if (!d) return;
    manifestHeader();
    renderManifestTable(d);
    renderManifestProblems(d);
    renderManifestUnregistered(d);
    if (document.activeElement !== $('manifestRaw')) $('manifestRaw').value = d.raw;
    $('manifestRaw').disabled = false;
  }

  function renderManifestTable(d) {
    const body = $('manifestBody');
    body.replaceChildren();
    let rows = 0;

    d.groups.forEach((g, gi) => {
      const head = el('tr', 'mf-group');
      const td = el('td');
      td.colSpan = 4;
      const wrap = el('div', 'mf-group-head');
      const name = el('input', 'input mono');
      name.value = g.name;
      name.title = '分组名';
      name.addEventListener('change', () => op('renameGroup', { group: g.name, to: name.value.trim() }));
      wrap.appendChild(name);
      wrap.appendChild(el('em', 'mono', `${g.items.length} 条`));
      const up = el('button', 'btn ghost', '↑');
      up.title = '上移分组';
      up.disabled = gi === 0;
      up.addEventListener('click', () => {
        const order = d.groups.map((x) => x.name);
        [order[gi - 1], order[gi]] = [order[gi], order[gi - 1]];
        op('reorderGroups', { order });
      });
      const del = el('button', 'btn ghost danger', '删分组');
      del.addEventListener('click', async () => {
        const okd = await confirmBox('删掉分组？', `「${g.name}」和它下面的 ${g.items.length} 条登记都会消失（文件不动）。`);
        if (!okd) return;
        for (const it of g.items) await op('remove', { group: g.name, title: it.title }, { silent: true, tolerant: true });
        try {
          MFS.data = await api('POST', '/api/manifest/fix', { kinds: ['empty-group'] });
          renderManifest();
          toast('分组已删除', 'ok');
        } catch (e) { toast('删分组失败：' + e.message, 'bad'); }
      });
      wrap.appendChild(up);
      wrap.appendChild(del);
      td.appendChild(wrap);
      head.appendChild(td);
      body.appendChild(head);

      g.items.forEach((it, ii) => {
        rows++;
        const tr = el('tr');
        const c1 = el('td');
        const title = el('input', 'input');
        title.value = it.title;
        title.addEventListener('change', () => op('rename', { group: g.name, title: it.title, to: title.value.trim() }));
        c1.appendChild(title);
        tr.appendChild(c1);

        const c2 = el('td');
        const p = el('input', 'input mono');
        p.value = it.path;
        p.setAttribute('list', 'manifestPathHints');
        p.addEventListener('change', () => op('repath', { group: g.name, title: it.title, to: p.value.trim() }));
        c2.appendChild(p);
        tr.appendChild(c2);

        const c3 = el('td');
        c3.appendChild(existsBadge(it));
        tr.appendChild(c3);

        const c4 = el('td');
        const acts = el('div', 'row-acts');
        const mk = (label, title2, fn, cls) => {
          const b = el('button', 'btn ghost' + (cls ? ' ' + cls : ''), label);
          b.title = title2;
          b.addEventListener('click', fn);
          acts.appendChild(b);
        };
        mk('↑', '上移', () => {
          const order = g.items.map((x) => x.title);
          if (ii === 0) return;
          [order[ii - 1], order[ii]] = [order[ii], order[ii - 1]];
          op('reorderItems', { group: g.name, order });
        });
        mk('↓', '下移', () => {
          const order = g.items.map((x) => x.title);
          if (ii === g.items.length - 1) return;
          [order[ii + 1], order[ii]] = [order[ii], order[ii + 1]];
          op('reorderItems', { group: g.name, order });
        });
        mk('换组', '移动到其它分组', async () => {
          const to = prompt('移到哪个分组？（写新名字就是新建）', d.groups[0] ? d.groups[0].name : '未分组');
          if (!to) return;
          op('moveGroup', { group: g.name, title: it.title, to: to.trim() });
        });
        mk('删', '从清单里移除（文件不动）', () => op('remove', { group: g.name, title: it.title }), 'danger');
        c4.appendChild(acts);
        tr.appendChild(c4);
        body.appendChild(tr);
      });
    });

    /* 新条目一行：分组 + 标题 + 路径 */
    const addRow = el('tr', 'mf-add');
    const ac1 = el('td');
    const addTitle = el('input', 'input');
    addTitle.placeholder = '新条目标题';
    const addGroup = el('input', 'input mono');
    addGroup.placeholder = '分组';
    addGroup.value = d.groups[0] ? d.groups[0].name : '未分组';
    ac1.appendChild(addGroup);
    ac1.appendChild(addTitle);
    addRow.appendChild(ac1);
    const ac2 = el('td');
    const addPath = el('input', 'input mono');
    addPath.placeholder = 'idea/新文章.md';
    addPath.setAttribute('list', 'manifestPathHints');
    ac2.appendChild(addPath);
    addRow.appendChild(ac2);
    const ac3 = el('td');
    ac3.appendChild(el('span', 'hint', '手填或从下拉里挑'));
    addRow.appendChild(ac3);
    const ac4 = el('td');
    const addBtn = el('button', 'btn primary', '加条目');
    addBtn.addEventListener('click', async () => {
      if (!addTitle.value.trim() || !addPath.value.trim()) { toast('标题和路径都得填', 'bad'); return; }
      const okd = await op('add', { group: addGroup.value.trim() || '未分组', title: addTitle.value.trim(), path: addPath.value.trim() });
      if (okd) { addTitle.value = ''; addPath.value = ''; }
    });
    ac4.appendChild(addBtn);
    addRow.appendChild(ac4);
    body.appendChild(addRow);

    $('manifestEmpty').hidden = rows > 0;
  }

  function existsBadge(it) {
    if (!it.exists) return el('span', 'badge orphan', '文件不在');
    if (!it.href) return el('span', 'badge archived', '站点外');
    return el('span', 'badge published', it.kind || 'ok');
  }

  function renderManifestProblems(d) {
    const box = $('manifestProblems');
    box.replaceChildren();
    $('manifestProblemCount').textContent = String(d.problems.length);
    if (!d.problems.length) {
      box.appendChild(el('p', 'hint', '没有发现问题。'));
      return;
    }
    d.problems.forEach((p) => {
      const item = el('div', 'problem ' + (p.level === 'error' ? 'err' : p.level === 'warn' ? 'warn' : 'info'));
      const body = el('div', 'p-body');
      body.appendChild(el('span', 'p-title', p.message));
      if (p.kind) body.appendChild(el('span', 'p-meta', p.kind));
      item.appendChild(body);
      if (p.fixable) {
        const b = el('button', 'btn', '修复');
        b.addEventListener('click', () => fixProblem(p));
        item.appendChild(b);
      }
      box.appendChild(item);
    });
  }

  async function fixProblem(p) {
    const body = { kinds: [p.kind] };
    if (p.kind === 'unregistered' || p.kind === 'orphan-archive') {
      const paths = p.paths || [];
      const okd = await confirmBox('登记这些文件？', `${paths.length} 个文件会登记到「未分组」，之后可以在表格里改标题与分组。`);
      if (!okd) return;
      body.paths = paths;
      body.group = '未分组';
    } else if (['missing-file', 'archive-missing', 'duplicate-path', 'outside-p'].includes(p.kind)) {
      const paths = p.path ? [p.path] : (p.items || []).map((x) => x.path);
      const okd = await confirmBox('移除这些登记？', `会从 sk.json 里删掉：${paths.join('、')}（只动清单，不删文件）`);
      if (!okd) return;
      body.paths = paths;
    }
    try {
      const r = await api('POST', '/api/manifest/fix', body);
      MFS.data = r;
      renderManifest();
      (r.report || []).forEach((line) => toast(line, 'ok'));
      if (!r.report || !r.report.length) toast('没什么可改的', 'bad');
    } catch (e) { toast('修复失败：' + e.message, 'bad'); }
  }

  function renderManifestUnregistered(d) {
    const box = $('manifestUnregistered');
    box.replaceChildren();
    $('manifestUnregCount').textContent = String(d.unregistered.length);
    if (!d.unregistered.length) {
      box.appendChild(el('p', 'hint', '/p 下的文件都在清单里。'));
      return;
    }
    d.unregistered.forEach((a) => {
      const item = el('div', 'problem info');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = MFS.picked.has(a.path);
      cb.addEventListener('change', () => {
        if (cb.checked) MFS.picked.add(a.path); else MFS.picked.delete(a.path);
      });
      item.appendChild(cb);
      const body = el('div', 'p-body');
      body.appendChild(el('span', 'p-title', a.title || a.path));
      body.appendChild(el('span', 'p-meta', `${a.path} · ${a.kind} · ${fmtBytes(a.bytes)}`));
      item.appendChild(body);
      box.appendChild(item);
    });
    const bar = el('div', 'row-acts');
    const bin = el('button', 'btn primary', '登记选中的');
    bin.addEventListener('click', async () => {
      const paths = [...MFS.picked];
      if (!paths.length) { toast('先勾几个文件', 'bad'); return; }
      try {
        const r = await api('POST', '/api/manifest/fix', { kinds: ['unregistered'], paths, group: '未分组' });
        MFS.data = r;
        MFS.picked.clear();
        renderManifest();
        (r.report || []).forEach((line) => toast(line, 'ok'));
      } catch (e) { toast('登记失败：' + e.message, 'bad'); }
    });
    const only = el('button', 'btn', '全选');
    only.addEventListener('click', () => { d.unregistered.forEach((a) => MFS.picked.add(a.path)); renderManifest(); });
    bar.appendChild(bin);
    bar.appendChild(only);
    box.appendChild(bar);
  }

  async function refreshManifest() {
    try {
      MFS.data = await api('GET', '/api/manifest');
      MFS.dirty = false;
      renderManifest();
      fillManifestHints();
    } catch (e) { toast('读不到清单：' + e.message, 'bad'); }
  }

  function fillManifestHints() {
    let dl = $('manifestPathHints');
    if (!dl) {
      dl = el('datalist');
      dl.id = 'manifestPathHints';
      document.body.appendChild(dl);
    }
    dl.replaceChildren();
    (S.articles || []).filter((a) => a.kind === 'md' || a.kind === 'html').slice(0, 300).forEach((a) => {
      const o = el('option');
      o.value = a.path;
      dl.appendChild(o);
    });
  }

  async function op(kind, payload, { silent = false, refresh = true, tolerant = false } = {}) {
    try {
      const r = await api('POST', '/api/manifest/entry', { op: kind, ...payload });
      MFS.data = r;
      renderManifest();
      if (!silent) toast('已改：' + kind, 'ok');
      return true;
    } catch (e) {
      if (tolerant) return false;
      toast('改动失败：' + e.message, 'bad');
      await refreshManifest();
      return false;
    }
  }

  function setManifestMode(mode) {
    MFS.mode = mode === 'source' ? 'source' : 'table';
    $('manifestTableWrap').hidden = MFS.mode !== 'table';
    $('manifestSrcWrap').classList.toggle('on', MFS.mode === 'source');
    $('manifestSide').hidden = MFS.mode !== 'table';
    $('btnManifestSave').hidden = MFS.mode !== 'source';
    document.querySelectorAll('#manifestMode .seg-btn').forEach((b) => {
      b.classList.toggle('on', b.dataset.mode === MFS.mode);
    });
    if (MFS.mode === 'source' && MFS.data) $('manifestRaw').value = MFS.data.raw;
  }

  function initManifest() {
    document.querySelectorAll('#manifestMode .seg-btn').forEach((b) => {
      b.addEventListener('click', () => setManifestMode(b.dataset.mode));
    });
    $('btnManifestReload').addEventListener('click', () => refreshManifest().then(() => toast('已重新加载', 'ok')));
    $('btnManifestScan').addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/manifest/scan');
        MFS.data = await api('GET', '/api/manifest');
        renderManifest();
        toast(r.ok ? '扫描完成：没问题' : `扫描完成：${r.problems.length} 条`, r.ok ? 'ok' : 'bad');
      } catch (e) { toast('扫描失败：' + e.message, 'bad'); }
    });
    $('btnManifestSave').addEventListener('click', saveManifestRaw);
    $('manifestRaw').addEventListener('input', () => {
      const raw = $('manifestRaw').value;
      $('manifestRaw').classList.add('dirty');
      try {
        JSON.parse(raw);
        $('manifestErr').hidden = true;
        $('btnManifestSave').disabled = false;
      } catch (e) {
        $('manifestErr').hidden = false;
        $('manifestErr').textContent = 'JSON 语法错误：' + e.message;
        $('btnManifestSave').disabled = true;
      }
    });
    $('manifestRaw').addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveManifestRaw(); }
    });
  }

  async function saveManifestRaw() {
    try {
      const r = await api('PUT', '/api/manifest', { raw: $('manifestRaw').value });
      MFS.data = r;
      renderManifest();
      toast(r.backup ? `已保存（旧版备份 ${r.backup}）` : '已保存', 'ok');
    } catch (e) { toast('保存失败：' + e.message, 'bad'); }
  }

  /* ═══════════ #10 发布与部署 ═══════════ */

  const JOB = { id: null, timer: null, offset: 0, steps: [], running: false, pipelines: [] };
  const HIST_KEY = 'console.deploy.histOpen';   /* 「最近的作业」展开还是收起 */

  async function refreshDeploy() {
    try {
      const r = await api('GET', '/api/jobs');
      JOB.pipelines = r.pipelines || [];
      renderDeployStats(r);
      renderDeployHistory(r.jobs || []);
      if (r.current && r.current.state === 'running' && !JOB.running) {
        JOB.id = r.current.id;
        JOB.offset = 0;
        JOB.running = true;
        $('deployLog').textContent = '';
        startPolling();
      }
      $('btnDeployStop').hidden = !JOB.running;
      $('btnDeployFull').disabled = JOB.running;
    } catch (e) { toast('读不到作业状态：' + e.message, 'bad'); }
  }

  function renderDeployStats(r) {
    const st = (S.state && S.state.stats) || {};
    const cur = r.current;
    $('deployStats').innerHTML =
      `<div class="stat"><b>${st.total || 0}</b><span>文章</span></div>` +
      `<div class="stat"><b>${st.draft || 0}</b><span>草稿</span></div>` +
      `<div class="stat ${r.busy ? 's-draft' : 's-pub'}"><b>${r.busy ? '跑着' : '空闲'}</b><span>作业状态</span></div>` +
      `<div class="stat"><b>${(r.jobs || []).length}</b><span>历史作业</span></div>`;
    if (cur) $('deployMeta').textContent = `${cur.label} · ${cur.state}`;
  }

  function renderDeployHistory(jobs) {
    const box = $('deployHistory');
    const cnt = $('deployHistCount');
    if (cnt) cnt.textContent = jobs.length ? jobs.length + ' 条' : '空的';
    box.replaceChildren();
    if (!jobs.length) { box.appendChild(el('p', 'hint', '还没有跑过作业。')); return; }
    jobs.slice(0, 10).forEach((j) => {
      const row = el('div', 'hist-row');
      const st = j.state === 'done' ? 'published' : j.state === 'running' ? 'archived' : j.state === 'unknown' ? 'draft' : 'orphan';
      row.appendChild(el('span', 'badge ' + st, j.state));
      row.appendChild(el('span', null, j.label));
      row.appendChild(el('span', 'mono', j.startedAt ? fmtTime(j.startedAt) : ''));
      const open = el('button', 'btn ghost', '看日志');
      open.addEventListener('click', () => {
        JOB.id = j.id;
        JOB.offset = 0;
        JOB.running = j.state === 'running';
        $('deployLog').textContent = '';
        $('deploySteps').replaceChildren();
        startPolling();
      });
      row.appendChild(open);
      box.appendChild(row);
    });
  }

  function startJob(pipeline) {
    const flags = {
      noBuild: $('flagNoBuild').checked,
      noCheck: $('flagNoCheck').checked,
      noGh: $('flagNoGh').checked,
    };
    api('POST', '/api/jobs', { pipeline, flags })
      .then((r) => {
        JOB.id = r.id;
        JOB.offset = 0;
        JOB.steps = [];
        JOB.running = true;
        $('deployLog').textContent = '';
        $('deploySteps').replaceChildren();
        $('btnDeployStop').hidden = false;
        $('btnDeployFull').disabled = true;
        startPolling();
        toast('作业已开始：' + pipeline, 'ok');
      })
      .catch((e) => toast('起不来：' + e.message, 'bad'));
  }

  function startPolling() {
    if (JOB.timer) clearInterval(JOB.timer);
    pollJob();
    JOB.timer = setInterval(pollJob, 500);
  }

  async function pollJob() {
    if (!JOB.id) return;
    try {
      const r = await api('GET', `/api/jobs/one?id=${encodeURIComponent(JOB.id)}&offset=${JOB.offset}`);
      JOB.offset = r.log.nextOffset;
      if (r.log.chunk) {
        const pre = $('deployLog');
        const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
        pre.textContent += r.log.chunk;
        if (atBottom) pre.scrollTop = pre.scrollHeight;
      }
      JOB.steps = r.job.steps || [];
      renderJobSteps(r.job);
      const running = r.job.state === 'running';
      if (JOB.running && !running) {
        JOB.running = false;
        $('btnDeployStop').hidden = true;
        $('btnDeployFull').disabled = false;
        toast(r.job.state === 'done' ? '作业完成' : `作业结束：${r.job.state}`, r.job.state === 'done' ? 'ok' : 'bad');
        refreshState().then(() => { fillManifestHints(); });
        refreshDeploy();
      }
      if (!running && JOB.timer) { clearInterval(JOB.timer); JOB.timer = null; }
    } catch (e) {
      if (JOB.timer) { clearInterval(JOB.timer); JOB.timer = null; }
      JOB.running = false;
      $('btnDeployStop').hidden = true;
      $('btnDeployFull').disabled = false;
      toast('读日志失败：' + e.message, 'bad');
    }
  }

  const JOB_MARK = { pending: '·', start: '▶', ok: '✓', fail: '✗', skipped: '－', stopped: '■' };

  function renderJobSteps(job) {
    const box = $('deploySteps');
    if (!job.steps || !job.steps.length) {
      box.replaceChildren(el('li', null, '（还在准备…）'));
      return;
    }
    box.replaceChildren();
    job.steps.forEach((s) => {
      const li = el('li', 'st-' + (s.state || 'pending'));
      li.appendChild(el('span', 'mark', JOB_MARK[s.state] || '·'));
      li.appendChild(el('span', null, s.label || s.id));
      if (s.ms) li.appendChild(el('span', 'ms', (s.ms / 1000).toFixed(1) + 's'));
      box.appendChild(li);
    });
    const done = job.steps.filter((s) => ['ok', 'fail', 'skipped', 'stopped'].includes(s.state)).length;
    $('deployMeta').textContent = `${job.label} · ${job.state} · ${done}/${job.steps.length}${job.ms ? ' · ' + (job.ms / 1000).toFixed(1) + 's' : ''}`;
  }

  function initDeploy() {
    /* 「最近的作业」：默认收起，把高度留给日志卡片；展开/收起记在 localStorage */
    const hist = $('deployHist');
    if (hist) {
      try { hist.open = localStorage.getItem(HIST_KEY) === '1'; } catch (e) { /* 忽略 */ }
      hist.addEventListener('toggle', () => {
        try { localStorage.setItem(HIST_KEY, hist.open ? '1' : '0'); } catch (e) { /* 忽略 */ }
      });
    }
    $('btnDeployRefresh').addEventListener('click', () => refreshDeploy().then(() => toast('已刷新', 'ok')));
    $('btnDeployFull').addEventListener('click', async () => {
      const okd = await confirmBox('一键部署并推送？', '构建 → 自检 → 组装 dist → 传热铁盒（两个站） → 推 GitHub。');
      if (okd) startJob('full');
    });
    document.querySelectorAll('#panel-deploy [data-job]').forEach((b) => {
      b.addEventListener('click', () => startJob(b.dataset.job));
    });
    $('btnDeployDiff').addEventListener('click', () => startJob('diff'));
    $('btnDeployStop').addEventListener('click', async () => {
      if (!JOB.id) return;
      const okd = await confirmBox('中止这个作业？', '会先给管线发一次 Ctrl+C，1 秒后还没停就强杀进程树。');
      if (!okd) return;
      try { await api('POST', '/api/jobs/stop', { id: JOB.id }); toast('已请求中止', 'ok'); }
      catch (e) { toast('中止失败：' + e.message, 'bad'); }
    });
    $('btnDeployClearLog').addEventListener('click', () => { $('deployLog').textContent = ''; });
    $('btnPublishAll').addEventListener('click', async () => {
      const items = queueItemsForPublish();
      const okd = await confirmBox(
        '发布队列 + 部署？',
        items.length
          ? `${items.length} 个待发布文件会先写进 /p，然后查清单，最后构建并部署到两个热铁盒站 + GitHub。`
          : '队列是空的：只会查清单，然后构建并部署到两个热铁盒站 + GitHub。',
      );
      if (!okd) return;
      try {
        const r = await api('POST', '/api/publish-all', { items });
        renderPublishPhases(r.phases || []);
        if (r.stopped) { toast('清单有错误，已拦下部署', 'bad'); return; }
        if (r.jobId) {
          JOB.id = r.jobId;
          JOB.offset = 0;
          JOB.running = true;
          $('deployLog').textContent = '';
          $('deploySteps').replaceChildren();
          $('btnDeployStop').hidden = false;
          startPolling();
          toast('已开始构建部署', 'ok');
        }
      } catch (e) { toast('失败：' + e.message, 'bad'); }
    });
  }

  function renderPublishPhases(phases) {
    const box = $('publishPhases');
    box.replaceChildren();
    phases.forEach((p) => {
      const row = el('div', 'hist-row');
      const st = p.state === 'ok' ? 'published' : p.state === 'fail' ? 'orphan' : p.state === 'running' ? 'archived' : 'draft';
      row.appendChild(el('span', 'badge ' + st, p.state));
      row.appendChild(el('span', null, p.name));
      row.appendChild(el('span', 'mono', p.detail || ''));
      box.appendChild(row);
    });
  }

  /** 队列里勾了「发布」的那些（没勾的只入队不登记） */
  function queueItemsForPublish() {
    return (S.queue || []).map((it) => ({
      name: it.name,
      target: it.target,
      title: it.title,
      group: it.group,
      text: it.text,
      dataBase64: it.dataBase64,
      publish: it.publish !== false,
      archive: !!it.archive,
      conflict: it.conflict,
    }));
  }

  /* ═══════════ #11 同步与合并 ═══════════ */

  const CL = { scan: null, picked: new Set(), domain: null };

  async function refreshCloudDomains() {
    try {
      const r = await api('GET', '/api/state');
      const rth = await api('GET', '/api/cloud/domains');
      const sel = $('cloudDomain');
      sel.replaceChildren();
      (rth.domains || []).forEach((d) => { const o = el('option', null, d); o.value = d; sel.appendChild(o); });
      if (rth.domains && rth.domains.length) sel.value = rth.domains.find((d) => d.startsWith('www.')) || rth.domains[0];
      const csel = $('cmpDomain');
      csel.replaceChildren();
      (rth.domains || []).forEach((d) => { const o = el('option', null, d); o.value = d; csel.appendChild(o); });
      if (rth.domains && rth.domains.length) csel.value = csel.options[0].value;
    } catch (e) { /* 域名拿不到不致命 */ }
  }

  function renderCloud(r) {
    CL.scan = r;
    const c = r.counts || {};
    $('cloudStats').innerHTML =
      `<div class="stat"><b>${c.local || 0}</b><span>本地文件</span></div>` +
      `<div class="stat"><b>${c.base || 0}</b><span>dist（上次部署）</span></div>` +
      `<div class="stat"><b>${c.cloud || 0}</b><span>云端文件</span></div>` +
      `<div class="stat s-arch"><b>${c['cloud-changed'] || 0}</b><span>云端更新</span></div>` +
      `<div class="stat s-draft"><b>${c.conflict || 0}</b><span>两边都改</span></div>` +
      `<div class="stat s-draft"><b>${(c['cloud-only'] || 0) + (c['local-deleted'] || 0)}</b><span>云端独有/本地已删</span></div>`;

    const lim = $('cloudLimits');
    lim.replaceChildren();
    (r.limits || []).forEach((t) => lim.appendChild(el('li', null, t)));
    (r.notes || []).forEach((t) => lim.appendChild(el('li', null, '· ' + t)));

    const body = $('cloudBody');
    body.replaceChildren();
    const diffs = r.diffs || [];
    $('cloudEmpty').hidden = diffs.length > 0;
    $('cloudEmpty').textContent = diffs.length ? '' : '没有差异：本地 / dist / 云端三方一致。';

    diffs.forEach((d) => {
      const tr = el('tr');
      const cc = el('td', 'c-check');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = CL.picked.has(d.path);
      cb.addEventListener('change', () => {
        if (cb.checked) CL.picked.add(d.path); else CL.picked.delete(d.path);
        renderCloudActions();
      });
      cc.appendChild(cb);
      tr.appendChild(cc);

      const cp = el('td', 't-path');
      cp.textContent = d.path;
      tr.appendChild(cp);

      const cs = el('td', 'c-status');
      cs.appendChild(el('span', 'badge ' + d.status, CLOUD_STATUS_TEXT[d.status] || d.status));
      tr.appendChild(cs);

      const cz = el('td', 't-size');
      cz.textContent = `${d.localBytes == null ? '—' : fmtBytes(d.localBytes)} / ${d.cloudBytes == null ? '—' : fmtBytes(d.cloudBytes)}`;
      tr.appendChild(cz);

      const ca = el('td', 'c-act');
      const acts = el('div', 'row-acts');
      const bdiff = el('button', 'btn ghost', '看差异');
      bdiff.addEventListener('click', () => showDiff(d.path));
      const bpull = el('button', 'btn', '取回云端');
      bpull.disabled = d.cloudBytes == null;
      bpull.addEventListener('click', () => pullPaths([d.path]));
      acts.appendChild(bdiff);
      acts.appendChild(bpull);
      ca.appendChild(acts);
      tr.appendChild(ca);
      body.appendChild(tr);
    });

    $('cloudActions').hidden = !diffs.length;
    renderCloudActions();
  }

  function renderCloudActions() {
    $('cloudPicked').textContent = `已选 ${CL.picked.size} 个`;
  }

  async function doScan() {
    const source = $('cloudSource').value;
    const domain = $('cloudDomain').value;
    if (source === 'retinbox') toast('热铁盒没有列目录接口，会逐个探测，可能要十几秒…', 'ok');
    else toast('正在跟 GitHub 比对…', 'ok');
    try {
      const r = await api('POST', '/api/cloud/scan', { source, domain });
      CL.picked.clear();
      renderCloud(r);
      toast(`比对完成：${(r.diffs || []).length} 处差异`, 'ok');
    } catch (e) { toast('比对失败：' + e.message, 'bad'); }
  }

  async function showDiff(path) {
    const box = $('cloudDiff');
    box.replaceChildren(el('p', 'hint', '正在取差异…'));
    try {
      const r = await api('POST', '/api/cloud/diff', { source: $('cloudSource').value, domain: $('cloudDomain').value, path });
      box.replaceChildren();
      box.appendChild(el('p', 'hint', `${r.path} · ${r.summary}`));
      if (r.hunks && r.hunks.length) {
        const wrap = el('div', 'diff');
        r.hunks.slice(0, 400).forEach((h) => {
          const line = el('div', 'diff-line ' + (h.type === 'add' ? 'add' : 'del'));
          line.appendChild(el('span', 'ln', String(h.line)));
          line.appendChild(el('span', null, (h.type === 'add' ? '+ ' : '- ') + h.text));
          wrap.appendChild(line);
        });
        box.appendChild(wrap);
      }
    } catch (e) { box.replaceChildren(el('p', 'hint', '取差异失败：' + e.message)); }
  }

  async function pullPaths(paths, force = false) {
    if (!paths.length) { toast('先选几个文件', 'bad'); return; }
    const okd = await confirmBox(
      `取回 ${paths.length} 个文件的云端版本？`,
      '本地已有的会先备份到 console/backups/<时间戳>/，然后被云端内容覆盖。',
    );
    if (!okd) return;
    try {
      const r = await api('POST', '/api/cloud/pull', {
        source: $('cloudSource').value, domain: $('cloudDomain').value, paths, force,
      });
      const fails = (r.results || []).filter((x) => !x.ok);
      toast(`取回 ${r.pulled} 个${fails.length ? `，${fails.length} 个没取成` : ''}`, fails.length ? 'bad' : 'ok');
      fails.slice(0, 5).forEach((f) => toast(`${f.path}：${f.reason}`, 'bad'));
      CL.picked.clear();
      await refreshState();
      await doScan();
    } catch (e) { toast('取回失败：' + e.message, 'bad'); }
  }

  async function doPrecheck() {
    const box = $('precheckBody');
    box.replaceChildren(el('p', 'hint', '正在预检…（会比对 + 查域名，十秒左右）'));
    try {
      const r = await api('POST', '/api/cloud/precheck', { source: $('cloudSource').value, domain: $('cloudDomain').value });
      box.replaceChildren();
      const card = (title, list, kind) => {
        const b = el('div', 'problem ' + (kind || 'info'));
        const body = el('div', 'p-body');
        body.appendChild(el('span', 'p-title', title));
        if (list && list.length) body.appendChild(el('span', 'p-meta', list.slice(0, 12).join('、') + (list.length > 12 ? ` …共 ${list.length} 个` : '')));
        b.appendChild(body);
        return b;
      };
      box.appendChild(card(`会覆盖云端改动：${r.overwrite.length}`, r.overwrite.map((x) => x.path), r.overwrite.length ? 'warn' : null));
      box.appendChild(card(`发布可能删掉云端：${r.deleteOnCloud.length}`, r.deleteOnCloud.map((x) => x.path), r.deleteOnCloud.length ? 'err' : null));
      box.appendChild(card(`清单问题：${r.manifest.problems.length}（错误 ${r.manifest.errors}）`,
        r.manifest.problems.map((p) => p.kind), r.manifest.errors ? 'err' : null));
      (r.domains || []).forEach((d) => {
        box.appendChild(card(
          `域名 ${d.domain}：${d.ok ? 'HTTP ' + d.status : d.reason}`,
          [], d.ok ? null : 'err',
        ));
      });
      box.appendChild(el('p', 'hint', `基准：dist（${r.base.files} 个文件${r.base.at ? ' · ' + r.base.at.slice(0, 16).replace('T', ' ') : ''}）· 本地 ${r.siteFiles} 个文件`));
    } catch (e) { box.replaceChildren(el('p', 'hint', '预检失败：' + e.message)); }
  }

  function initCloud() {
    $('btnCloudScan').addEventListener('click', doScan);
    $('btnPrecheck').addEventListener('click', doPrecheck);
    $('btnCloudPullPicked').addEventListener('click', () => pullPaths([...CL.picked]));
    $('btnCloudPullOnly').addEventListener('click', () => {
      const r = CL.scan;
      if (!r) return;
      pullPaths(r.diffs.filter((d) => d.status === 'cloud-only' || d.status === 'local-deleted').map((d) => d.path));
    });
    $('btnCloudPullChanged').addEventListener('click', () => {
      const r = CL.scan;
      if (!r) return;
      pullPaths(r.diffs.filter((d) => d.status === 'cloud-changed' || d.status === 'conflict').map((d) => d.path));
    });
    $('btnCloudClear').addEventListener('click', () => { CL.picked.clear(); renderCloud(CL.scan || { counts: {}, diffs: [] }); });
    $('cloudCheckAll').addEventListener('change', (e) => {
      if (!CL.scan) return;
      CL.picked.clear();
      if (e.target.checked) CL.scan.diffs.forEach((d) => { if (d.cloudBytes != null) CL.picked.add(d.path); });
      renderCloud(CL.scan);
    });
    $('cloudSource').addEventListener('change', () => {
      const isGithub = $('cloudSource').value === 'github';
      $('cloudDomain').disabled = isGithub;
    });
    $('cloudDomain').disabled = true;
  }

  /* ═══════════ #12 检查（死链 / 资源） ═══════════ */

  async function runLinkCheck(scope) {
    try {
      const r = await api('POST', '/api/links/scan', { scope });
      const c = r.checked || {};
      $('checkStats').innerHTML =
        `<div class="stat"><b>${c.files || 0}</b><span>检查文件</span></div>` +
        `<div class="stat"><b>${c.links || 0}</b><span>链接</span></div>` +
        `<div class="stat"><b>${c.images || 0}</b><span>图片</span></div>` +
        `<div class="stat ${r.problems.length ? 's-draft' : 's-pub'}"><b>${r.problems.length}</b><span>问题</span></div>`;
      const body = $('checkBody');
      body.replaceChildren();
      $('checkEmpty').hidden = r.problems.length > 0;
      $('checkEmpty').textContent = r.problems.length ? '' : '没有发现问题。';
      r.problems.forEach((p) => {
        const tr = el('tr');
        tr.appendChild(el('td', 't-path', `${p.file}:${p.line || '?'}`));
        const cs = el('td');
        cs.appendChild(el('span', 'badge ' + (p.kind === 'image' ? 'draft' : 'orphan'), p.kind === 'image' ? '图片' : p.kind === 'card' ? '卡片' : '链接'));
        tr.appendChild(cs);
        tr.appendChild(el('td', 't-path', p.href));
        tr.appendChild(el('td', null, p.reason));
        body.appendChild(tr);
      });
      toast(r.problems.length ? `发现 ${r.problems.length} 处问题` : '没有发现问题', r.problems.length ? 'bad' : 'ok');
    } catch (e) { toast('检查失败：' + e.message, 'bad'); }
  }

  function initCheck() {
    $('btnCheckScopeP').addEventListener('click', () => runLinkCheck('p'));
    $('btnCheckScopeAll').addEventListener('click', () => runLinkCheck('all'));
    $('btnCheckRun').addEventListener('click', () => { setView('deploy'); startJob('check'); });
  }

  /* ═══════════ #13 本地 / 线上对照 ═══════════ */

  function cmpFillDocs() {
    const sel = $('cmpDoc');
    const cur = sel.value;
    sel.replaceChildren();
    (S.articles || []).filter((a) => a.kind === 'md' || a.kind === 'html').forEach((a) => {
      const o = el('option', null, `${a.title || a.path}（${a.path}）`);
      o.value = a.path;
      sel.appendChild(o);
    });
    if (cur) sel.value = cur;
  }

  function cmpLoad() {
    const path = $('cmpDoc').value;
    if (!path) { toast('清单里还没有文章', 'bad'); return; }
    const hash = '#' + encodeURIComponent(path);
    const localUrl = location.origin + '/p/docs.html' + hash;
    const domain = $('cmpDomain').value;
    const cloudUrl = domain ? `https://${domain}/p/docs.html${hash}` : '';
    $('cmpLocal').src = localUrl;
    $('cmpLocalUrl').textContent = localUrl.replace(location.origin, '');
    if (cloudUrl) {
      $('cmpCloud').src = cloudUrl;
      $('cmpCloudUrl').textContent = cloudUrl.replace('https://', '');
    }
    $('cmpMeta').textContent = `文档：${path} · 线上域名：${domain || '（rth-sites.json 没配域名）'}`;
    const note = $('cmpNote');
    note.hidden = false;
    note.textContent = '提示：线上那份是「已经发上去的版本」。改了还没部署，两边就会不一样 —— 这正是这个面板要看的。';
  }

  function initCompare() {
    $('btnCmpReload').addEventListener('click', cmpLoad);
    $('btnCmpTabs').addEventListener('click', () => {
      const path = $('cmpDoc').value;
      if (!path) return;
      const hash = '#' + encodeURIComponent(path);
      window.open(location.origin + '/p/docs.html' + hash, '_blank', 'noopener');
      const domain = $('cmpDomain').value;
      if (domain) window.open(`https://${domain}/p/docs.html${hash}`, '_blank', 'noopener');
    });
    $('cmpDoc').addEventListener('change', cmpLoad);
    $('cmpDomain').addEventListener('change', cmpLoad);
  }

  const CLOUD_STATUS_TEXT = {
    same: '一致',
    'cloud-changed': '云端更新',
    'local-changed': '本地更新',
    'cloud-only': '云端独有',
    'local-new': '本地新增',
    'local-deleted': '本地已删',
    conflict: '两边都改',
  };

  /* ═══════════ #7.5 预览（页面树 + 预览服务） ═══════════ */

  const PV = {
    tree: [],
    stats: {},
    notes: [],
    service: null,     /* /api/preview/status 的形状 */
    source: 'auto',
    sourceTouched: false,
    loaded: false,
    loading: false,
    open: {},          /* groupId → 是否展开（存 localStorage，默认展开） */
    query: '',
    filter: '',
    hideIgnored: false,
  };

  const PV_OPEN_KEY = 'console.preview.open';

  /** 站点 href → 预览地址；服务没开就返回 null */
  function pvUrl(href) {
    const svc = PV.service;
    if (!svc || !svc.running || !href) return null;
    return String(svc.url).replace(/\/+$/, '') + href;
  }

  function pvSetOpenState() {
    try { localStorage.setItem(PV_OPEN_KEY, JSON.stringify(PV.open)); } catch { /* 忽略 */ }
  }

  function pvIsOpen(node) {
    /* 默认：全展开 —— 「一键列出所有页面」就该真的列出来 */
    return PV.open[node.id] !== false;
  }

  /** 搜索时无视折叠状态：命中项在收起的组里也得看得见 */
  function pvShown(node) {
    return PV.query.trim() ? true : pvIsOpen(node);
  }

  function pvAllGroups(open) {
    const set = (ns) => ns.forEach((n) => {
      if (n.type === 'group') { PV.open[n.id] = open; set(n.children || []); }
    });
    set(PV.tree);
    pvSetOpenState();
    pvRender();
  }

  function pvMatches(node) {
    const q = PV.query.trim().toLowerCase();
    if (PV.hideIgnored && node.ignored) return false;
    if (PV.filter && node.type === 'page' && node.kind !== PV.filter) return false;
    if (!q) return true;
    return (String(node.title) + ' ' + (node.href || '') + ' ' + (node.desc || '')).toLowerCase().includes(q);
  }

  /** 过滤后的树：父节点只要有一个后代命中就留着（搜索时 ancestors 自动展开） */
  function pvFilterTree(nodes) {
    const out = [];
    for (const n of nodes) {
      if (n.type === 'group') {
        const kids = pvFilterTree(n.children || []);
        /* 分组本身命中关键词时，整棵子树都算命中 */
        const selfHit = PV.query.trim() && String(n.title).toLowerCase().includes(PV.query.trim().toLowerCase());
        if (kids.length || selfHit) out.push({ ...n, children: selfHit && !kids.length ? n.children || [] : kids });
      } else if (pvMatches(n)) {
        out.push(n);
      }
    }
    return out;
  }

  function pvRender() {
    /* 注意：只换 #pvList 的内容。#pvEmpty 是它的兄弟节点，
       要是把它一起 replaceChildren 掉，下一行 getElementById 就拿到 null 了。 */
    const box = $('pvList');
    const empty = $('pvEmpty');
    const tree = pvFilterTree(PV.tree);
    box.replaceChildren();
    empty.hidden = !!tree.length;

    if (!tree.length) {
      empty.textContent = PV.loaded
        ? '没有匹配的页面（换个关键词，或把「隐藏忽略项」关掉）。'
        : '点右上角「重新列出」把站点里的页面列出来。';
    } else {
      box.appendChild(pvNodes(tree, 0));
    }
    pvRenderStats();
  }

  function pvNodes(nodes, depth) {
    const frag = document.createDocumentFragment();
    nodes.forEach((n) => frag.appendChild(pvNode(n, depth)));
    return frag;
  }

  function pvNode(node, depth) {
    if (node.type === 'page') return pvPageRow(node, depth);

    const wrap = el('div', 'pv-group');
    const row = el('div', 'pv-row');
    row.style.setProperty('--depth', String(depth));
    row.dataset.id = node.id;

    const open = pvShown(node);
    /* 树语义：分组是 treeitem，子树是它肚子里的 group（ARIA tree 那一套） */
    wrap.setAttribute('role', 'treeitem');
    wrap.setAttribute('aria-level', String(depth + 1));
    wrap.setAttribute('aria-expanded', open ? 'true' : 'false');

    const toggle = el('button', 'pv-toggle' + (open ? ' open' : ''));
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', (open ? '折叠 ' : '展开 ') + node.title);
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
    toggle.addEventListener('click', () => {
      PV.open[node.id] = !pvIsOpen(node);
      pvSetOpenState();
      pvRender();
    });
    row.appendChild(toggle);

    const btn = el('button', 'pv-title' + (node.type === 'group' ? ' is-group' : ''));
    btn.type = 'button';
    btn.appendChild(el('span', 'pv-name', node.title));
    if (node.note) btn.appendChild(el('em', 'pv-note', node.note));
    btn.addEventListener('click', () => {
      PV.open[node.id] = !pvIsOpen(node);
      pvSetOpenState();
      pvRender();
    });
    row.appendChild(btn);

    const kids = el('div', 'pv-children');
    kids.setAttribute('role', 'group');
    if (open) kids.appendChild(pvNodes(node.children || [], depth + 1));
    else kids.hidden = true;

    wrap.appendChild(row);
    wrap.appendChild(kids);
    return wrap;
  }

  function pvPageRow(node, depth) {
    const row = el('div', 'pv-row is-page');
    row.style.setProperty('--depth', String(depth));
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-level', String(depth + 1));
    if (node.ignored) row.classList.add('is-ignored');
    if (node.missing) row.classList.add('is-missing');

    /* 缩进对齐：分组有那个三角按钮，页面用一个小圆点占位 */
    row.appendChild(el('span', 'pv-bullet'));

    const url = pvUrl(node.href);
    const link = el(url ? 'a' : 'button');
    link.className = 'pv-title';
    if (url) {
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
    } else {
      link.type = 'button';
    }
    link.appendChild(el('span', 'pv-name', node.title));
    if (node.href) link.appendChild(el('em', 'pv-path', node.href));
    if (node.missing) link.appendChild(el('em', 'pv-note bad', '文件不在盘上'));
    else if (node.dir) link.appendChild(el('em', 'pv-note', '目录'));
    else if (node.ignored) link.appendChild(el('em', 'pv-note', '已忽略'));
    if (node.desc && !node.missing) link.title = node.desc;

    link.addEventListener('click', (e) => {
      const acts = pvClickActs(node, e);
      if (acts === 'default') return;   /* 交给浏览器按 <a> 自己走 */
      e.preventDefault();
      acts();
    });
    row.appendChild(link);

    const acts = el('div', 'pv-acts');
    const copy = el('button', 'pv-act');
    copy.type = 'button';
    copy.textContent = '复制路径';
    copy.title = '只复制站点路径（/p/docs.html）';
    copy.addEventListener('click', () => pvCopy(node.href || node.rel));
    acts.appendChild(copy);
    row.appendChild(acts);
    return row;
  }

  /**
   * 点一个页面要干什么。返回 'default' 表示就让 <a> 自己开新标签；
   * 否则返回一个函数，由调用方 preventDefault 之后再跑。
   */
  function pvClickActs(node, e) {
    const url = pvUrl(node.href);
    const mode = (S.state && S.state.settings.previewClickMode) || 'auto';

    if (node.missing) return () => toast('这个文件不在盘上：' + (node.rel || node.href), 'bad');
    if (!node.href) return () => toast('这一条没有可打开的地址', 'bad');

    /* 想按原样开新标签（Ctrl/⌘+点、中键）就别抢 */
    if (e && (e.ctrlKey || e.metaKey || e.button === 1)) return 'default';

    if (mode === 'path') return () => pvCopy(node.href);
    if (mode === 'server') {
      if (url) return 'default';
      return () => toast('预览服务没开：先点右上角「Server On」', 'bad');
    }
    /* auto：没开就先开起来，再打开 */
    if (url) return 'default';
    return async () => {
      try {
        await pvStart({ openRoot: false });
        const u = pvUrl(node.href);
        if (u) window.open(u, '_blank', 'noopener');
        else toast('服务开了，但这一条没有可打开的地址', 'bad');
      } catch (err) {
        toast('预览服务起不来：' + err.message, 'bad');
      }
    };
  }

  function pvCopy(text) {
    const s = String(text || '');
    if (!s) return;
    const done = () => toast('已复制：' + s, 'ok');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(done).catch(() => pvCopyFallback(s, done));
      return;
    }
    pvCopyFallback(s, done);
  }

  function pvCopyFallback(text, done) {
    try {
      const ta = el('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch {
      toast('复制失败，路径是：' + text, 'bad');
    }
  }

  function pvRenderStats() {
    const st = PV.stats || {};
    const dl = $('pvStats');
    dl.replaceChildren();
    const add = (k, v) => { dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, String(v))); };
    add('页面', (st.pages || 0) + ' 个');
    add('分组', (st.groups || 0) + ' 个');
    add('忽略', (st.ignored || 0) + ' 个');
    if (st.missing) add('找不到', st.missing + ' 个');

    const svc = PV.service || {};
    const info = $('pvInfo');
    info.replaceChildren();
    const add2 = (k, v) => { info.appendChild(el('dt', null, k)); info.appendChild(el('dd', null, String(v))); };
    add2('状态', svc.running ? '运行中' : '没开');
    add2('地址', svc.url || ('http://127.0.0.1:' + ((S.state && S.state.settings.previewPort) || 8790) + '/'));
    add2('站点根', svc.root || (S.state && S.state.paths ? S.state.paths.siteRoot : ''));

    const note = $('pvNote');
    note.hidden = !(PV.notes && PV.notes.length);
    if (PV.notes && PV.notes.length) note.textContent = PV.notes.join('；');
  }

  function pvRefreshState() {
    const svc = PV.service || {};
    const dot = $('pvDot');
    dot.className = 'dot ' + (svc.running ? 'ok' : '');
    $('pvStateText').textContent = svc.running ? ('预览服务 ' + svc.url) : '预览服务没开';
    const btn = $('btnPvServer');
    btn.textContent = svc.running ? 'Server Off' : 'Server On';
    btn.classList.toggle('primary', !svc.running);
    $('pvHint').textContent = svc.running
      ? '服务开着：点页面直接在新标签里打开；Ctrl/⌘+点、中键也照常。关掉控制台它一起停。'
      : '不开服务也能点页面：默认会先把服务开起来再打开（可在设置里改）。';
  }

  async function pvLoad({ silent } = {}) {
    if (PV.loading) return;
    PV.loading = true;
    try {
      const data = await api('GET', '/api/pages?source=' + encodeURIComponent(PV.source));
      PV.tree = data.tree || [];
      PV.stats = data.stats || {};
      PV.notes = data.notes || [];
      PV.service = data.service || PV.service;
      PV.loaded = true;
      /* 第一次进来自动跟随设置里的来源 */
      pvRender();
      pvRefreshState();
      if (!silent) toast('列出了 ' + ((PV.stats.pages) || 0) + ' 个页面', 'ok');
    } catch (e) {
      toast('列不出页面：' + e.message, 'bad');
    } finally {
      PV.loading = false;
    }
  }

  async function pvStatus() {
    try {
      const svc = await api('GET', '/api/preview/status');
      PV.service = svc;
      pvRefreshState();
      pvRender();     /* 服务开了/关了，页面上的链接形态要跟着变 */
    } catch { /* 忽略 */ }
  }

  async function pvStart({ openRoot } = {}) {
    const port = (S.state && S.state.settings.previewPort) || 8790;
    const svc = await api('POST', '/api/preview/start', { port });
    PV.service = svc;
    pvRefreshState();
    pvRender();
    if (svc.running) {
      toast('预览服务已开：' + svc.url, 'ok');
      const wantOpen = openRoot === undefined
        ? !!((S.state && S.state.settings.previewOpenAfterStart))
        : !!openRoot;
      if (wantOpen) window.open(svc.url, '_blank', 'noopener');
    }
    return svc;
  }

  async function pvStop() {
    const svc = await api('POST', '/api/preview/stop');
    PV.service = svc;
    pvRefreshState();
    pvRender();
    toast('预览服务已停', 'ok');
  }

  function initPreview() {
    try {
      PV.open = JSON.parse(localStorage.getItem(PV_OPEN_KEY) || '{}') || {};
    } catch { PV.open = {}; }

    $('btnPvReload').addEventListener('click', () => pvLoad());
    $('btnPvExpand').addEventListener('click', () => pvAllGroups(true));
    $('btnPvCollapse').addEventListener('click', () => pvAllGroups(false));

    $('btnPvServer').addEventListener('click', async () => {
      const btn = $('btnPvServer');
      btn.disabled = true;
      try {
        if (PV.service && PV.service.running) await pvStop();
        else await pvStart({});
      } catch (e) {
        toast((PV.service && PV.service.running ? '停不掉：' : '起不来：') + e.message, 'bad');
      } finally {
        btn.disabled = false;
      }
    });

    $('btnPvOpenRoot').addEventListener('click', async () => {
      if (!(PV.service && PV.service.running)) {
        try { await pvStart({ openRoot: true }); } catch (e) { toast('起不来：' + e.message, 'bad'); }
        return;
      }
      window.open(PV.service.url, '_blank', 'noopener');
    });

    $('btnPvCopy').addEventListener('click', () => {
      const url = (PV.service && PV.service.url)
        || ('http://127.0.0.1:' + (((S.state && S.state.settings.previewPort)) || 8790) + '/');
      pvCopy(url);
    });

    let t = null;
    $('pvQuery').addEventListener('input', (e) => {
      PV.query = e.target.value;
      clearTimeout(t);
      t = setTimeout(pvRender, 120);
    });
    $('pvFilter').addEventListener('change', (e) => { PV.filter = e.target.value; pvRender(); });
    $('pvHideIgnored').addEventListener('change', (e) => { PV.hideIgnored = e.target.checked; pvRender(); });

    /* 来源切换：自动 / 清单 / 目录 */
    $('pvSource').addEventListener('click', (e) => {
      const b = e.target.closest('.seg-btn');
      if (!b) return;
      PV.source = b.dataset.source;
      PV.sourceTouched = true;
      [...$('pvSource').querySelectorAll('.seg-btn')].forEach((x) => x.classList.toggle('on', x === b));
      pvLoad();
    });

    pvRefreshState();
  }

  function pvEnter() {
    /* 进面板：按设置里的来源列出页面；开了自动开服务就顺手开起来 */
    const s = S.state && S.state.settings ? S.state.settings : {};
    if (!PV.sourceTouched && s.previewTreeSource && s.previewTreeSource !== PV.source) {
      PV.source = s.previewTreeSource;
      [...$('pvSource').querySelectorAll('.seg-btn')].forEach((x) => x.classList.toggle('on', x.dataset.source === PV.source));
    }
    if (!PV.loaded) pvLoad({ silent: true });
    else pvStatus();

    if (s.previewAutoStart && !(PV.service && PV.service.running)) {
      pvStart({ openRoot: false }).catch((e) => toast('自动开预览服务失败：' + e.message, 'bad'));
    }
  }

  /* ═══════════ #9 作业数据（class/data/hwk/） ═══════════
     写一天 = 一份 hwk-<id>.json + 把它顶到 index.json 最前，
     再重建「生产清单」class/data/index-produce.json（时光机的 CDN 兜底读它）。
     两条输入路：表单（一科一格）与 JSON 源码（直接粘一份记录）。
     落盘、备份、目录维护全在服务端（console/lib/hwk.mjs），前端只管收集与提示。 */

  /* 记录里的保留字：必须和 homework.html 的 INLINE_RESERVED、lib/hwk.mjs 的 RESERVED 对齐 */
  const HK_RESERVED = ['id', 'date', 'title', 'bg', 'name', 'file',
                       'subjects', 'notesId', 'eggId', 'homework', 'notes', 'egg', '彩蛋'];
  const HK_BG_FALLBACK = ['default', 'game-mc', 'game-ut', 'egg',
                          'bg_grid', 'bg_ink', 'bg_map', 'bg_botanical'];

  const HK = {
    info: null,
    mode: 'form',
    loadedOnce: false,   /* 首次进面板才按默认值填表单，之后刷新不覆盖人家正在写的东西 */
  };

  /** 背景下拉：可选值来自服务端（认不出的值页面会退回默认，所以这里给的是认得的那几个） */
  function hkFillBg(keep) {
    const sel = $('hwkBg');
    const values = (HK.info && HK.info.bgKnown && HK.info.bgKnown.length) ? HK.info.bgKnown : HK_BG_FALLBACK;
    const cur = keep || sel.value || 'default';
    sel.replaceChildren();
    /* 手上这份记录如果写的是个「不认识」的值，把它当额外一项留着：
       拿它当底稿再写一次时，不该悄悄被换成 default */
    const list = values.slice();
    if (cur && !list.includes(cur)) list.unshift(cur);
    list.forEach((v) => { const o = el('option', null, v); o.value = v; sel.appendChild(o); });
    sel.value = list.includes(cur) ? cur : list[0];
  }

  /** 一科一格的骨架（笔记那格用虚线框，名字只读） */
  function hkSubjectRow(name, text, { notes } = {}) {
    const row = el('div', 'hwk-sub' + (notes ? ' is-notes' : ''));
    row.dataset.kind = notes ? 'notes' : 'subject';

    const head = el('div', 'hwk-sub-head');
    const nameIn = el('input', 'input hwk-sub-name');
    nameIn.value = name || '';
    nameIn.setAttribute('aria-label', '科目名');
    if (notes) { nameIn.readOnly = true; nameIn.tabIndex = -1; }
    head.appendChild(nameIn);
    if (!notes) {
      const del = el('button', 'btn ghost hwk-sub-del', '×');
      del.type = 'button';
      del.title = '删掉这一科';
      del.setAttribute('aria-label', '删掉 ' + (name || '这一科'));
      del.addEventListener('click', () => row.remove());
      head.appendChild(del);
    }
    row.appendChild(head);

    const ta = el('textarea', 'input hwk-sub-text');
    ta.rows = 2;
    ta.value = text || '';
    ta.spellcheck = false;
    ta.placeholder = notes ? '写在下面的备注…' : '一行一条，页面自己按行拆';
    ta.setAttribute('aria-label', (name || '科目') + '的正文');
    row.appendChild(ta);
    return row;
  }

  /** 表单 ← 一份记录（底稿），传 null 就按今天生成一份空的 */
  function hkFillForm(rec) {
    const box = $('hwkSubjects');
    box.replaceChildren();
    if (rec) {
      $('hwkDate').value = rec.date || '';
      $('hwkId').value = rec.id || '';
      $('hwkTitle').value = rec.title || '';
      const bg = (rec.bg && typeof rec.bg === 'object') ? (rec.bg.value || rec.bg.slug || '') : (rec.bg || '');
      hkFillBg(bg ? String(bg) : 'default');
      Object.keys(rec).forEach((k) => {
        if (HK_RESERVED.includes(k) || k === '笔记') return;
        if (k.slice(0, 2) === '__') return;                  /* 时光机塞进来的内部键 */
        if (typeof rec[k] !== 'string') return;              /* 内容片写法（subjects/notesId）不往表单搬 */
        box.appendChild(hkSubjectRow(k, rec[k]));
      });
      box.appendChild(hkSubjectRow('笔记', typeof rec['笔记'] === 'string' ? rec['笔记'] : '', { notes: true }));
      return;
    }
    const info = HK.info || {};
    const date = info.today || '';
    $('hwkDate').value = date;
    $('hwkId').value = 'n' + String(date).slice(2).replace(/-/g, '');
    $('hwkTitle').value = '作业-' + String(date).replace(/-/g, '');
    hkFillBg('default');
    (info.defaultSubjects || []).forEach((n) => box.appendChild(hkSubjectRow(n, '')));
    box.appendChild(hkSubjectRow('笔记', '', { notes: true }));
  }

  /** 表单 → 请求体 */
  function hkReadForm() {
    const subjects = [];
    Array.prototype.forEach.call($('hwkSubjects').children, (row) => {
      if (row.dataset.kind === 'notes') return;              /* 笔记单独取 */
      const name = row.querySelector('.hwk-sub-name').value.trim();
      const text = row.querySelector('.hwk-sub-text').value;
      if (!name || !text.trim()) return;
      subjects.push({ name, text });
    });
    const notesEl = $('hwkSubjects').querySelector('.hwk-sub[data-kind="notes"] .hwk-sub-text');
    return {
      mode: 'form',
      date: $('hwkDate').value.trim(),
      id: $('hwkId').value.trim(),
      title: $('hwkTitle').value.trim(),
      bg: $('hwkBg').value,
      subjects,
      notes: notesEl ? notesEl.value : '',
    };
  }

  function hkSetMode(mode) {
    HK.mode = mode === 'json' ? 'json' : 'form';
    $('hwkFormPane').hidden = HK.mode !== 'form';
    $('hwkJsonPane').hidden = HK.mode !== 'json';
    Array.prototype.forEach.call($('hwkMode').children, (b) => {
      const on = b.dataset.mode === HK.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('hwkHint').textContent = HK.mode === 'json'
      ? '粘一份记录：顶层 id/date/title/bg 是元数据，其余字符串键都当科目，「笔记」特殊。'
      : '日期 / id 留空就按今天生成；科目留空就不写那一科。';
  }

  /** 结果写进底部那条 note（预览、成功、警告都在这一处，不刷屏） */
  function hkNote(res, dryRun) {
    const box = $('hwkNote');
    const lines = [];
    lines.push((dryRun ? '预览（一个字节都没写）' : '已写入') + ' ' + res.rel
      + '　' + res.date + ' · ' + res.title
      + '　科目：' + (res.meta.subjects.join('、') || '（一个都没有）')
      + (res.meta.hasNotes ? ' + 笔记' : ''));
    lines.push('目录 index.json 现在 ' + res.indexCount + ' 天，这条'
      + (res.isFirst ? '在最前（页面今天就显示它）' : '不在最前（日期比现有的早）'));
    if (res.replaced) lines.push('原来同一天的文件已经备份：' + (res.backups.join('、') || '（没备份成）'));
    res.backups.slice(1).forEach((b) => lines.push('旧版本备份：' + b));
    res.archived.forEach((a) => lines.push('老文件 homework.json 那份已按 ' + a.name + ' 补进历史（' + a.date + '）'));
    if (res.manifests && !res.manifests.skipped) {
      lines.push('清单已重建：index.json + class/data/index-produce.json'
        + (res.manifests.changed.length ? '（变了 ' + res.manifests.changed.join('、') + '）' : '（内容没变）'));
    } else if (res.manifests && res.manifests.reason && !dryRun) {
      lines.push('清单生成器没跑成：' + res.manifests.reason);
    }
    res.notes.forEach((n) => lines.push('⚠ ' + n));
    if (!dryRun) lines.push('要上线：部署面板「一键部署」，或者 部署.cmd full -y');
    box.textContent = lines.join('\n');
    box.hidden = false;
  }

  async function hkSubmit(kind) {
    const input = HK.mode === 'json'
      ? { mode: 'json', source: $('hwkSource').value }
      : hkReadForm();
    if (kind === 'preview') input.dryRun = true;
    const btns = ['hwkSave', 'hwkJsonSave', 'hwkPreview', 'hwkJsonPreview'].map($).filter(Boolean);
    btns.forEach((b) => { b.disabled = true; });
    try {
      const res = await api('POST', '/api/hwk/save', input);
      hkNote(res, kind === 'preview');
      toast(kind === 'preview' ? '算完了：' + res.name : '已写入 ' + res.name, 'ok');
      if (kind !== 'preview') {
        if (HK.mode === 'json') {
          /* 写完把源码框对齐成刚落盘的样子（顺手消掉手写时的多余空格） */
          try {
            const one = await api('GET', '/api/hwk/record?id=' + encodeURIComponent(res.id));
            $('hwkSource').value = JSON.stringify(one.record, null, '\t');
          } catch { /* 读不回来就算了，反正已经写进去了 */ }
        }
        await hkLoad();
      }
    } catch (e) {
      toast((kind === 'preview' ? '预览失败：' : '写入失败：') + e.message, 'bad');
    } finally {
      btns.forEach((b) => { b.disabled = false; });
    }
  }

  function hkRenderList() {
    const info = HK.info || {};
    const list = $('hwkList');
    list.replaceChildren();
    const records = info.records || [];
    if (!records.length) list.appendChild(el('li', 'empty', '还没有任何一天。左边填一份，点「写入作业」。'));
    records.forEach((r, i) => {
      const li = el('li');
      if (i === 0 && r.exists) li.classList.add('is-current');
      if (!r.exists) li.classList.add('is-bad');
      const body = el('div', 'a-body');
      body.appendChild(el('span', 'a-title',
        (r.date || '(无日期)') + '　' + (r.title || r.id) + (i === 0 && r.exists ? '　（今天这份）' : '')));
      body.appendChild(el('span', 'a-meta', r.name + ' · ' + fmtBytes(r.bytes) + (r.exists ? '' : ' · 文件不在')));
      li.appendChild(body);

      const acts = el('div', 'a-acts');
      if (r.exists) {
        const draft = el('button', null, '底稿');
        draft.type = 'button';
        draft.title = '把这一天填进左边表单，改完再写入（同一天会先备份旧版本）';
        draft.addEventListener('click', () => hkUseDraft(r.id));
        acts.appendChild(draft);

        const asJson = el('button', null, '源码');
        asJson.type = 'button';
        asJson.title = '把这一天填进「JSON 源码」那一档';
        asJson.addEventListener('click', () => hkUseSource(r.id));
        acts.appendChild(asJson);
      }
      li.appendChild(acts);
      list.appendChild(li);
    });

    if (info.orphans && info.orphans.length) {
      const li = el('li', 'is-bad');
      li.appendChild(el('div', 'a-body',
        '目录里没登记：' + info.orphans.map((o) => o.name).join('、') + '（点「重建清单」就会收进来）'));
      list.appendChild(li);
    }
    $('hwkCount').textContent = records.length;
  }

  async function hkUseDraft(id) {
    try {
      const one = await api('GET', '/api/hwk/record?id=' + encodeURIComponent(id));
      hkSetMode('form');
      hkFillForm(one.record);
      toast('把 ' + one.name + ' 填进表单了（写入前会先备份旧版本）', 'ok');
    } catch (e) { toast('读不到这一天：' + e.message, 'bad'); }
  }

  async function hkUseSource(id) {
    try {
      const one = await api('GET', '/api/hwk/record?id=' + encodeURIComponent(id));
      hkSetMode('json');
      $('hwkSource').value = one.source;
      toast('把 ' + one.name + ' 的源码填进来了', 'ok');
    } catch (e) { toast('读不到这一天：' + e.message, 'bad'); }
  }

  async function hkFromCurrent() {
    const cur = ((HK.info && HK.info.records) || []).find((r) => r.exists);
    if (!cur) { toast('现在还没有任何一天', 'warn'); return; }
    await hkUseSource(cur.id);
  }

  async function hkReindex() {
    const b = $('hwkReindex');
    b.disabled = true;
    try {
      const res = await api('POST', '/api/hwk/reindex', {});
      toast(res.changed.length ? '清单已重建：' + res.changed.join('、') : '清单检查过了，内容没变', 'ok');
      const box = $('hwkNote');
      box.textContent = '清单：' + res.count + ' 天　'
        + (res.changed.length ? '更新了 ' + res.changed.join('、') : '两个文件都和现场一致')
        + (res.problems.length ? '\n⚠ ' + res.problems.join('\n⚠ ') : '')
        + '\n生成物（docs/info/site-index.js / sitemap.xml）：'
        + (res.generated && res.generated.skipped ? res.generated.reason : '已刷新');
      box.hidden = false;
      await hkLoad();
    } catch (e) {
      toast('重建清单失败：' + e.message, 'bad');
    } finally {
      b.disabled = false;
    }
  }

  async function hkLoad() {
    const info = await api('GET', '/api/hwk');
    const first = !HK.loadedOnce;
    HK.info = info;
    HK.loadedOnce = true;
    $('hwkWhere').textContent = info.dirRel + '/hwk-<id>.json'
      + (info.produceExists ? '　·　index-produce.json ✓' : '　·　index-produce.json ✗');
    if (first) hkFillForm(null);
    else hkFillBg($('hwkBg').value);
    hkRenderList();
  }

  function initHwk() {
    $('hwkMode').addEventListener('click', (e) => {
      const b = e.target.closest('.seg-btn');
      if (b) hkSetMode(b.dataset.mode);
    });
    $('hwkAddSubject').addEventListener('click', () => {
      const box = $('hwkSubjects');
      const row = hkSubjectRow('', '');
      box.insertBefore(row, box.querySelector('.hwk-sub.is-notes'));
      row.querySelector('.hwk-sub-name').focus();
    });
    $('hwkSave').addEventListener('click', () => hkSubmit('save'));
    $('hwkPreview').addEventListener('click', () => hkSubmit('preview'));
    $('hwkJsonSave').addEventListener('click', () => hkSubmit('save'));
    $('hwkJsonPreview').addEventListener('click', () => hkSubmit('preview'));
    $('hwkFromCurrent').addEventListener('click', hkFromCurrent);
    $('hwkRefresh').addEventListener('click', () => {
      hkLoad().then(() => toast('已刷新', 'ok')).catch((e) => toast('刷新失败：' + e.message, 'bad'));
    });
    $('hwkReindex').addEventListener('click', hkReindex);
  }

  /* ═══════════ #13.5 作业同步（apply → 部署 → 截图） ═══════════
     和 `./部署.sh hwksync` 是同一份实现：服务端起 `hwksync` 管线，
     里面跑 build/hwk-sync.mjs（导入 → deploy-cli full → 截图）。
     面板只负责三件事：预检、起作业、看日志 / 最近那张图。
     截图存两份：桌面 HWK.tmp.png（老规矩）+ console/shots/（这里 <img> 预览）。
     ═══════════ */

  const HKS = {
    loaded: false,
    plan: null,
    job: { id: null, timer: null, offset: 0, running: false },
  };

  const HKS_LS = { from: 'console.hwksync.from', out: 'console.hwksync.out' };
  function hksRead(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }
  function hksWrite(key, val) { try { if (val) localStorage.setItem(key, val); } catch { /* 忽略 */ } }

  const HKS_BADGE = {
    add: ['published', '新增'],
    update: ['archived', '更新'],
    same: ['unpublished', '相同'],
    stale: ['draft', '跳过'],
    bad: ['orphan', '坏文件'],
  };

  function hksNote(text) {
    const box = $('hwkSyncNote');
    box.textContent = text;
    box.hidden = !text;
  }

  function hksRenderPlan(plan) {
    HKS.plan = plan;
    const c = (plan && plan.counts) || {};
    $('hwkSyncCounts').textContent =
      `新增 ${c.add || 0} · 更新 ${c.update || 0} · 相同 ${c.same || 0} · 跳过 ${c.stale || 0}`;
    const list = $('hwkSyncPlan');
    list.replaceChildren();
    const entries = (plan && plan.entries) || [];
    if (!entries.length) {
      list.appendChild(el('li', 'empty', (plan && plan.errors && plan.errors[0]) || '来源里没有 hwk-*.json'));
    }
    entries.forEach((e) => {
      const [cls, text] = HKS_BADGE[e.action] || HKS_BADGE.bad;
      const li = el('li');
      li.appendChild(el('span', 'badge ' + cls, text));
      const body = el('div', 'a-body');
      body.appendChild(el('span', 'a-title', (e.date || '（无日期）') + '　' + (e.id || e.name)));
      body.appendChild(el('span', 'a-meta', (e.reason || '') + (e.file ? '　' + e.file.split('/').pop() : '')));
      li.appendChild(body);
      if (e.action === 'update' || e.action === 'add') {
        li.title = '点「同步 → 上传 → 截图」就会写进站点';
      }
      list.appendChild(li);
    });
    if (plan && plan.errors && plan.errors.length) {
      hksNote(plan.errors.join('\n'));
    } else {
      hksNote('');
    }
  }

  function hksShowShot(shot) {
    if (!shot || !shot.name) { $('hwkSyncShotWrap').hidden = true; return; }
    const src = shot.url + '?t=' + Date.now();
    $('hwkSyncShot').src = src;
    $('hwkSyncShotLink').href = src;
    $('hwkSyncShotWrap').hidden = false;
    const parts = [];
    if (shot.date) parts.push(shot.date);
    if (shot.bytes) parts.push(fmtBytes(shot.bytes));
    $('hwkSyncShotMeta').textContent = parts.join(' · ') + '　点图看原图';
  }

  function hksShowLast(last, shots) {
    const newest = (shots && shots[0]) || null;
    if (newest) {
      hksShowShot(newest);
      if (last && last.shot && last.shot.width) {
        $('hwkSyncShotMeta').textContent =
          `${last.shot.width}×${last.shot.height} CSS · ${last.shot.dpr}x · ${fmtBytes(last.shot.bytes)}　`
          + (last.at ? fmtTime(Date.parse(last.at)) : '');
      }
      return;
    }
    $('hwkSyncShotWrap').hidden = true;
  }

  async function hksLoad(showToast) {
    let r;
    try {
      r = await api('GET', '/api/hwk/sync');
    } catch (e) {
      hksNote('读不到作业同步状态：' + e.message);
      if (showToast) toast('读不到作业同步状态：' + e.message, 'bad');
      return;
    }
    HKS.loaded = true;
    const fromEl = $('hwkSyncFrom');
    const outEl = $('hwkSyncOut');
    if (!fromEl.value) fromEl.value = hksRead(HKS_LS.from) || (r.source && r.source.dir) || '';
    if (!outEl.value) outEl.value = hksRead(HKS_LS.out) || r.shot || '';
    if (r.plan) hksRenderPlan(r.plan);
    if (r.ok === false && r.error) hksNote(r.error);
    hksShowLast(r.last, r.shots);

    /* 控制台重启过也要能接上正在跑的那个作业 */
    try {
      const jobs = await api('GET', '/api/jobs');
      const cur = jobs.current;
      if (cur && cur.pipeline === 'hwksync' && !HKS.job.running) {
        HKS.job.id = cur.id;
        HKS.job.offset = 0;
        HKS.job.running = true;
        $('hwkSyncLog').textContent = '';
        hksPoll();
        HKS.job.timer = setInterval(hksPoll, 600);
      }
    } catch { /* 忽略 */ }
    if (showToast) toast('预检完成：新增 ' + (r.plan && r.plan.counts.add || 0)
      + ' · 更新 ' + (r.plan && r.plan.counts.update || 0), 'ok');
  }

  async function hksPlanNow() {
    const from = $('hwkSyncFrom').value.trim();
    if (!from) { toast('先填来源目录', 'warn'); return; }
    hksWrite(HKS_LS.from, from);
    $('hwkSyncReload').disabled = true;
    try {
      const r = await api('POST', '/api/hwk/sync/plan', { from });
      hksRenderPlan(r.plan);
      toast('预检完成', 'ok');
    } catch (e) {
      toast('预检失败：' + e.message, 'bad');
    } finally {
      $('hwkSyncReload').disabled = false;
    }
  }

  function hksSetRunning(on) {
    HKS.job.running = on;
    $('hwkSyncStop').hidden = !on;
    $('hwkSyncRun').disabled = on;
  }

  async function hksRun() {
    if (HKS.job.running) return;
    const from = $('hwkSyncFrom').value.trim();
    const out = $('hwkSyncOut').value.trim();
    if (!from) { toast('先填来源目录', 'warn'); return; }
    const okd = await confirmBox(
      '同步并上传？',
      '把来源里新增/更新的作业写进 class/data/hwk/，然后构建 → 自检 → 传热铁盒 + GitHub，'
      + '最后截一张作业页整页图存到 ' + (out || '桌面\\HWK.tmp.png') + '。',
    );
    if (!okd) return;
    hksWrite(HKS_LS.from, from);
    hksWrite(HKS_LS.out, out);
    try {
      const r = await api('POST', '/api/hwk/sync', {
        from, out, force: $('hwkSyncForce').checked,
      });
      HKS.job.id = r.id;
      HKS.job.offset = 0;
      $('hwkSyncLog').textContent = '';
      $('hwkSyncSteps').replaceChildren();
      $('hwkSyncMeta').textContent = '已开始…';
      hksSetRunning(true);
      hksPoll();
      HKS.job.timer = setInterval(hksPoll, 600);
      toast('作业同步已开始', 'ok');
    } catch (e) {
      toast('起不来：' + e.message, 'bad');
    }
  }

  async function hksPoll() {
    if (!HKS.job.id) return;
    try {
      const r = await api('GET', `/api/jobs/one?id=${encodeURIComponent(HKS.job.id)}&offset=${HKS.job.offset}`);
      HKS.job.offset = r.log.nextOffset;
      if (r.log.chunk) {
        const pre = $('hwkSyncLog');
        const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
        pre.textContent += r.log.chunk;
        if (atBottom) pre.scrollTop = pre.scrollHeight;
      }
      const job = r.job;
      const box = $('hwkSyncSteps');
      box.replaceChildren();
      (job.steps || []).forEach((st) => {
        const li = el('li', 'st-' + (st.state || 'pending'));
        li.appendChild(el('span', 'mark', { pending: '·', start: '▶', ok: '✓', fail: '✗', skipped: '－', stopped: '■' }[st.state] || '·'));
        li.appendChild(el('span', null, st.label || st.id));
        if (st.ms) li.appendChild(el('span', 'ms', (st.ms / 1000).toFixed(1) + 's'));
        box.appendChild(li);
      });
      if (!job.steps || !job.steps.length) box.appendChild(el('li', 'st-pending', '（还在准备…）'));
      const done = (job.steps || []).filter((x) => ['ok', 'fail', 'skipped', 'stopped'].includes(x.state)).length;
      $('hwkSyncMeta').textContent = `${job.label} · ${job.state} · ${done}/${(job.steps || []).length}`
        + (job.ms ? ' · ' + (job.ms / 1000).toFixed(1) + 's' : '');

      if (HKS.job.running && job.state !== 'running') {
        hksSetRunning(false);
        if (HKS.job.timer) { clearInterval(HKS.job.timer); HKS.job.timer = null; }
        toast(job.state === 'done' ? '作业同步完成' : `作业同步结束：${job.state}`, job.state === 'done' ? 'ok' : 'bad');
        await hksLoad(false);
      }
      if (job.state !== 'running' && HKS.job.timer) {
        clearInterval(HKS.job.timer);
        HKS.job.timer = null;
        hksSetRunning(false);
      }
    } catch (e) {
      if (HKS.job.timer) { clearInterval(HKS.job.timer); HKS.job.timer = null; }
      hksSetRunning(false);
      toast('读日志失败：' + e.message, 'bad');
    }
  }

  function initHwkSync() {
    $('hwkSyncReload').addEventListener('click', hksPlanNow);
    $('hwkSyncRun').addEventListener('click', hksRun);
    $('hwkSyncFrom').addEventListener('change', () => hksWrite(HKS_LS.from, $('hwkSyncFrom').value.trim()));
    $('hwkSyncOut').addEventListener('change', () => hksWrite(HKS_LS.out, $('hwkSyncOut').value.trim()));
    $('hwkSyncStop').addEventListener('click', async () => {
      if (!HKS.job.id) return;
      const okd = await confirmBox('中止这个作业？', '会先给管线发一次 Ctrl+C，1 秒后还没停就强杀进程树（上传已完成的那部分不受影响）。');
      if (!okd) return;
      try { await api('POST', '/api/jobs/stop', { id: HKS.job.id }); toast('已请求中止', 'ok'); }
      catch (e) { toast('中止失败：' + e.message, 'bad'); }
    });
  }

  /* ═══════════ #14 跨网同步（Gitee 镜像 + 收件箱） ═══════════
     面板只调 /api/sync/**，实现在 sync/lib/**（和 `部署.cmd sync` 同一份）。
     两条规矩：
       · 配置不全时后端返回 {ok:false, error, problems} 而不是 500 ——
         这里照着 problems 把「缺什么、去哪儿配」显出来，别白屏；
       · 「推送镜像」是长任务，走作业子进程，日志呈现和「发布与部署」那条一样。
     ═══════════ */

  const SYNC = {
    channel: '',
    ok: false,
    error: '',
    problems: [],
    cloud: null,
    local: { count: 0, version: '' },
    diff: null,
    inbox: { remote: [], local: [], pending: [] },
    git: { dirty: 0, last: '' },
    apply: null,          /* 最近一次预览/写入的结果（写入时拿它的 stamp） */
    pulled: [],           /* 云端完整的那几份（列表里标「已拉/未拉」用） */
    loaded: false,
    job: { id: null, timer: null, offset: 0, running: false },
  };

  const SYNC_OK = (n) => (Number(n) || 0).toLocaleString('zh-CN');

  /** 「检查」：重新拉一次状态（`/api/sync/check` 不单开路由，就是它） */
  async function syncLoad(showToast) {
    let r;
    try {
      r = await api('GET', '/api/sync');
    } catch (e) {
      /* 老进程没有这条路由 / 服务挂了：给一句能照做的提示 */
      renderSyncIdle('读不到同步状态：' + e.message, ['确认控制台是刚重启过的（改了代码要重启才生效）']);
      if (showToast) toast('读不到同步状态：' + e.message, 'bad');
      return;
    }
    syncApplyState(r);
    if (showToast) toast(r.ok ? '同步状态已刷新' : '同步还没配好，看面板上的提示', r.ok ? 'ok' : 'bad');
  }

  function syncApplyState(r) {
    SYNC.loaded = true;
    SYNC.channel = r.channel || '';
    SYNC.ok = !!r.ok;
    SYNC.error = r.error || '';
    SYNC.problems = r.problems || [];
    SYNC.cloud = r.cloud || null;
    SYNC.local = r.local || { count: 0, version: '' };
    SYNC.diff = r.diff || null;
    SYNC.git = r.git || { dirty: 0, last: '' };
    const inbox = r.inbox || {};
    SYNC.inbox = {
      remote: inbox.remote || [],
      local: inbox.local || [],
      pending: inbox.pending || [],
    };
    SYNC.pulled = (inbox.remote || []).filter((x) => x.complete).map((x) => x.stamp);
    renderSync();
  }

  /** 状态读不到时：清空各处，只留一句能照做的话 */
  function renderSyncIdle(msg, problems) {
    SYNC.loaded = true;
    SYNC.ok = false;
    SYNC.error = msg;
    SYNC.problems = problems || [];
    SYNC.cloud = null;
    SYNC.diff = null;
    SYNC.inbox = { remote: [], local: [], pending: [] };
    renderSync();
  }

  function renderSync() {
    const n = SYNC.inbox.remote.length;
    const complete = SYNC.inbox.remote.filter((x) => x.complete).length;
    const pending = SYNC.inbox.pending.length;
    const need = SYNC.diff ? (SYNC.diff.toDownload || 0) + (SYNC.diff.extra || 0) : 0;
    const broken = !SYNC.ok && !!(SYNC.error || SYNC.problems.length);

    $('syncStats').innerHTML =
      `<div class="stat"><b>${SYNC.cloud ? SYNC_OK(SYNC.cloud.count) : '—'}</b><span>云端文件</span></div>` +
      `<div class="stat"><b>${SYNC_OK(SYNC.local.count)}</b><span>本地 dist</span></div>` +
      `<div class="stat ${need ? 's-draft' : 's-pub'}"><b>${SYNC.diff ? SYNC_OK(need) : '—'}</b><span>要更新/要删</span></div>` +
      `<div class="stat ${pending ? 's-draft' : 's-pub'}"><b>${SYNC_OK(pending)}</b><span>待拉收件箱</span></div>` +
      `<div class="stat ${SYNC.git.dirty ? 's-draft' : 's-pub'}"><b>${SYNC_OK(SYNC.git.dirty)}</b><span>仓库未提交</span></div>`;

    $('syncWhere').textContent = SYNC.channel || '（还没读到通道）';
    renderSyncNote(broken);
    renderSyncInbox(complete, n);
    renderSyncApplyList();
  }

  function renderSyncNote(broken) {
    const note = $('syncNote');
    const lines = [];
    if (SYNC.channel) lines.push('通道：' + SYNC.channel);
    if (SYNC.error) lines.push('问题：' + SYNC.error);
    (SYNC.problems || []).forEach((p) => lines.push('· ' + p));
    const cl = SYNC.cloud;
    lines.push(cl
      ? `云端镜像：${cl.count} 个文件 · ${cl.version || '未标注版本'}${cl.builtAt ? ' · ' + cl.builtAt : ''}`
      : '云端还没有镜像清单（第一次推完就有了）');
    lines.push(`本地 dist：${SYNC.local.count} 个文件 · 版本 ${SYNC.local.version || 'dev'}`);
    lines.push(SYNC.diff
      ? `差异：要更新 ${SYNC.diff.toDownload || 0} 个 · 云端多出来 ${SYNC.diff.extra || 0} 个`
      : '差异：还没有可比对的清单');
    lines.push(`仓库：${SYNC.git.dirty ? SYNC.git.dirty + ' 个文件没提交' : '干净'} · 最后一次提交「${SYNC.git.last || '—'}」`);
    if (SYNC.pulled.length) lines.push('云端完整：' + SYNC.pulled.join('、'));
    const extra = SYNC.inbox.local.filter((s) => !SYNC.pulled.includes(s));
    if (extra.length) lines.push('本地多出来（云端已经没了）：' + extra.join('、'));
    if (broken) lines.push('配置细节见 sync/README.md。');
    note.textContent = lines.join('\n');
    note.hidden = false;
  }

  function renderSyncInbox(complete, total) {
    $('syncInboxCount').textContent = complete + '/' + total;
    const box = $('syncInboxList');
    box.replaceChildren();
    if (!total) { box.appendChild(el('p', 'hint', '收件箱是空的。')); return; }
    SYNC.inbox.remote.forEach((x) => {
      const li = el('li');
      const pulled = SYNC.pulled.includes(x.stamp) && SYNC.inbox.local.includes(x.stamp);
      const badgeSt = !x.complete ? 'orphan' : pulled ? 'published' : 'archived';
      const badgeText = !x.complete ? '没传完' : pulled ? '已拉' : '未拉';
      li.appendChild(el('span', 'badge ' + badgeSt, badgeText));
      const body = el('div', 'a-body');
      body.appendChild(el('span', 'a-title', `${x.stamp} · ${x.root || 'misc'} · ${x.files} 个文件`));
      body.appendChild(el('span', 'a-meta',
        `来自 ${x.from || '未知设备'}${x.createdAt ? ' · ' + fmtTime(Date.parse(x.createdAt) || 0) : ''}`));
      li.appendChild(body);
      box.appendChild(li);
    });
  }

  function renderSyncApplyList() {
    const box = $('syncApplyList');
    box.replaceChildren();
    $('syncApplyStamp').textContent = SYNC.apply ? SYNC.apply.stamp + (SYNC.apply.dryRun ? '（预览）' : '（已写入）') : '—';
    if (!SYNC.apply) { box.appendChild(el('p', 'hint', '先「拉取收件箱」，再「预览应用」。')); return; }
    const rows = SYNC.apply.actions.filter((a) => a.state !== 'identical');
    const same = SYNC.apply.actions.length - rows.length;
    if (!rows.length) {
      box.appendChild(el('p', 'hint', '这份收件箱里的文件仓库里都有，一个字都不用改。'));
      return;
    }
    rows.forEach((a) => {
      const li = el('li');
      const cls = a.state === 'added' ? 'published' : a.state === 'updated' ? 'draft' : 'unpublished';
      li.appendChild(el('span', 'badge ' + cls, a.state === 'added' ? '新增' : a.state === 'updated' ? '覆盖' : a.state));
      const body = el('div', 'a-body');
      body.appendChild(el('span', 'a-title', '[' + a.root + '] ' + a.rel));
      body.appendChild(el('span', 'a-meta', '→ ' + a.to));
      li.appendChild(body);
      box.appendChild(li);
    });
    if (same) box.appendChild(el('p', 'hint', `另有 ${same} 个文件内容一样，会跳过。`));
  }

  /** 拉件 →（可选）接着预览一份 */
  async function syncPullThen(stamp, then) {
    try {
      const r = await api('POST', '/api/sync/pull', stamp ? { stamp } : {});
      const n = (r.stamps || []).length;
      toast(n ? `拉了 ${n} 份收件箱` : '没有新东西可拉', n ? 'ok' : 'warn');
      await syncLoad(false);
      if (then) await then();
    } catch (e) {
      toast('拉取失败：' + e.message, 'bad');
    }
  }

  async function syncApply(write) {
    const stamp = (SYNC.apply && SYNC.apply.stamp) || SYNC.pulled[0] || '';
    if (!stamp) { toast('先拉一次收件箱（sync/inbox/ 还是空的）', 'bad'); return; }
    try {
      const r = await api('POST', '/api/sync/apply', { stamp, write });
      SYNC.apply = r;
      renderSyncApplyList();
      const c = r.counts || {};
      toast(`${r.stamp}：新增 ${c.added || 0} · 覆盖 ${c.updated || 0} · 一样 ${c.identical || 0}`
        + (r.dryRun ? '（还没写，确认后再点「写入仓库」）' : '（已写进仓库）'), 'ok');
    } catch (e) {
      toast('应用失败：' + e.message, 'bad');
    }
  }

  function syncPush(dryRun) {
    api('POST', '/api/sync/push', { dryRun: !!dryRun })
      .then((r) => {
        SYNC.job.id = r.id;
        SYNC.job.offset = 0;
        SYNC.job.running = true;
        $('syncLog').textContent = '';
        $('syncJobMeta').textContent = '跑着…';
        syncPollStart();
        toast(dryRun ? '已开始：只算不推' : '已开始推送镜像', 'ok');
      })
      .catch((e) => toast('起不来：' + e.message, 'bad'));
  }

  function syncPollStart() {
    if (SYNC.job.timer) clearInterval(SYNC.job.timer);
    syncPoll();
    SYNC.job.timer = setInterval(syncPoll, 500);
  }

  /** 和部署面板同一套增量读日志的做法（这里是纯文本，没有 JSON 步骤事件） */
  async function syncPoll() {
    if (!SYNC.job.id) return;
    try {
      const r = await api('GET', `/api/jobs/one?id=${encodeURIComponent(SYNC.job.id)}&offset=${SYNC.job.offset}`);
      SYNC.job.offset = r.log.nextOffset;
      if (r.log.chunk) {
        const pre = $('syncLog');
        const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
        pre.textContent += r.log.chunk;
        if (atBottom) pre.scrollTop = pre.scrollHeight;
      }
      $('syncJobMeta').textContent = `${r.job.label} · ${r.job.state}`
        + (r.job.ms ? ' · ' + (r.job.ms / 1000).toFixed(1) + 's' : '');
      $('syncJobState').textContent = r.job.state === 'running' ? '跑着' : r.job.state;
      const running = r.job.state === 'running';
      if (SYNC.job.running && !running) {
        SYNC.job.running = false;
        toast(r.job.state === 'done' ? '推送完成' : `推送结束：${r.job.state}`, r.job.state === 'done' ? 'ok' : 'bad');
        syncLoad(false);
      }
      if (!running && SYNC.job.timer) { clearInterval(SYNC.job.timer); SYNC.job.timer = null; }
    } catch (e) {
      if (SYNC.job.timer) { clearInterval(SYNC.job.timer); SYNC.job.timer = null; }
      SYNC.job.running = false;
      $('syncJobState').textContent = '读日志失败';
      toast('读日志失败：' + e.message, 'bad');
    }
  }

  async function syncUpload() {
    const paths = $('syncPaths').value.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
    if (!paths.length) { toast('先写一个要传的路径（文件或目录，仓库相对路径）', 'bad'); return; }
    const root = $('syncRoot').value || 'misc';
    try {
      const r = await api('POST', '/api/sync/upload', { paths, root });
      toast(`已传 ${r.count} 个文件 → 收件箱 ${r.stamp}`, 'ok');
      $('syncPaths').value = '';
      await syncLoad(false);
    } catch (e) {
      toast('上传失败：' + e.message, 'bad');
    }
  }

  function initSync() {
    $('btnSyncCheck').addEventListener('click', () => syncLoad(true));
    $('btnSyncPush').addEventListener('click', async () => {
      const okd = await confirmBox('推送站点镜像？', '会重新组装 dist/、写 _sync.json，再推 GitHub Pages 与 Gitee 镜像（几十秒，日志在下面刷）。');
      if (okd) syncPush(false);
    });
    $('btnSyncPull').addEventListener('click', () => syncPullThen('', () => syncApply(false)));
    $('btnSyncApply').addEventListener('click', async () => {
      if (SYNC.job.running) { toast('推送还跑着，等它结束再看', 'bad'); return; }
      await syncApply(false);
    });
    $('btnSyncWrite').addEventListener('click', async () => {
      const a = SYNC.apply;
      if (!a) { toast('先点「预览应用」看一眼会改什么', 'bad'); return; }
      if (a.dryRun && !((a.counts && a.counts.added) || (a.counts && a.counts.updated))) {
        toast('没有要改的，不用写', 'ok');
        return;
      }
      const okd = await confirmBox('把这些文件写进仓库？',
        `${a.stamp}：新增 ${(a.counts && a.counts.added) || 0} 个 · 覆盖 ${(a.counts && a.counts.updated) || 0} 个。写完还要去「发布与部署」跑一次 full 才会出现在站点上。`);
      if (okd) await syncApply(true);
    });
    $('btnSyncPublish').addEventListener('click', () => {
      toast('一键发布：先在「发布与部署」面板跑 full；要从头来一遍就在终端跑 部署.cmd sync home', 'warn');
    });
    $('btnSyncUpload').addEventListener('click', syncUpload);
    $('btnSyncLogClear').addEventListener('click', () => { $('syncLog').textContent = ''; });
  }

  /* ═══════════ #8 启动 / 路由 / 刷新 ═══════════ */

  const VIEWS = ['write', 'manage', 'preview', 'manifest', 'hwk', 'hwksync', 'archive', 'assets', 'deploy', 'sync', 'cloud', 'check', 'compare', 'settings'];

  function setView(name, { focusTab } = {}) {
    if (!VIEWS.includes(name)) name = 'write';
    if (location.hash.slice(1) !== name) {
      try { history.replaceState(null, '', '#' + name); } catch { /* 忽略 */ }
    }
    VIEWS.forEach((v) => {
      const panel = $('panel-' + v);
      const tab = $('tab-' + v);
      const on = v === name;
      panel.hidden = !on;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    if (focusTab) $('tab-' + name).focus();
    if (name === 'manage') renderManage();
    if (name === 'preview') pvEnter();
    if (name === 'manifest') { refreshManifest(); fillManifestHints(); }
    if (name === 'hwk') hkLoad().catch((e) => toast('读不到作业数据：' + e.message, 'bad'));
    if (name === 'hwksync') hksLoad(false);
    if (name === 'archive') renderArchive();
    if (name === 'assets') renderAssets();
    if (name === 'deploy') refreshDeploy();
    if (name === 'sync') syncLoad(false);
    if (name === 'cloud') { refreshCloudDomains(); if (CL.scan) renderCloud(CL.scan); }
    if (name === 'compare') { refreshCloudDomains(); cmpFillDocs(); if ($('cmpDoc').value) cmpLoad(); }
    if (name === 'settings') renderSettings();
    if (name === 'write' && MD_CUR) MD_CUR.focus();
  }

  function initNav() {
    const nav = $('nav');
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('.nav-item');
      if (b) setView(b.dataset.view);
    });
    /* 键盘上下切换（roving tabindex） */
    nav.addEventListener('keydown', (e) => {
      const cur = document.activeElement && document.activeElement.classList.contains('nav-item')
        ? document.activeElement : null;
      if (!cur) return;
      const idx = VIEWS.indexOf(cur.dataset.view);
      let next = null;
      if (e.key === 'ArrowDown') next = (idx + 1) % VIEWS.length;
      else if (e.key === 'ArrowUp') next = (idx - 1 + VIEWS.length) % VIEWS.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = VIEWS.length - 1;
      if (next == null) return;
      e.preventDefault();
      setView(VIEWS[next], { focusTab: true });
    });
    window.addEventListener('hashchange', () => setView(location.hash.slice(1) || 'write'));

    $('selfCheck').addEventListener('click', async () => {
      try {
        const r = await api('GET', '/api/selfcheck');
        if (r.ok) toast('环境正常：核心就绪、sk.json 可读、登记都有对应文件', 'ok');
        else r.problems.forEach((p) => toast(p, 'bad'));
      } catch (e) { toast('自检失败：' + e.message, 'bad'); }
    });
  }

  async function refreshState() {
    S.state = await api('GET', '/api/state');
    S.groups = S.state.groups || [];
    S.stats = S.state.stats || {};
    document.documentElement.dataset.theme = S.state.settings.uiTheme === 'light' ? 'light' : 'dark';
    document.documentElement.style.setProperty('--editor-fs', S.state.settings.editorFontSize + 'px');
    CONFIRM_DANGER = !!S.state.settings.confirmDanger;

    const list = await api('GET', '/api/articles');
    S.articles = list.articles || [];
    S.stats = list.stats || S.stats;
    S.archive = await api('GET', '/api/archive');

    renderStats();
    fillGroupSelects();
    fillPathHints();
    updateBrandStat();
  }

  function renderStats() {
    const st = S.stats;
    $('stats').innerHTML =
      `<div class="stat"><b>${st.total || 0}</b><span>总篇数</span></div>` +
      `<div class="stat s-draft"><b>${st.draft || 0}</b><span>草稿</span></div>` +
      `<div class="stat s-pub"><b>${st.published || 0}</b><span>已发布</span></div>` +
      `<div class="stat s-arch"><b>${st.archived || 0}</b><span>已归档</span></div>` +
      `<div class="stat"><b>${st.unpublished || 0}</b><span>未发布</span></div>` +
      `<div class="stat"><b>${st.media || 0}</b><span>素材</span></div>` +
      `<div class="stat"><b>${fmtBytes(st.archivedBytes || 0)}</b><span>归档体积</span></div>`;
  }

  function fillGroupSelects() {
    const gsel = $('writeGroup');
    const cur = gsel.value;
    gsel.replaceChildren();
    const opt = el('option', null, '（不登记）'); opt.value = ''; gsel.appendChild(opt);
    S.groups.forEach((g) => { const o = el('option', null, g); o.value = g; gsel.appendChild(o); });
    gsel.value = S.groups.includes(cur) ? cur : (S.groups[0] || '');

    const bsel = $('bulkGroup');
    bsel.replaceChildren();
    S.groups.forEach((g) => { const o = el('option', null, g); o.value = g; bsel.appendChild(o); });
  }

  function fillPathHints() {
    const dl = $('pathHints');
    dl.replaceChildren();
    S.articles.filter((a) => a.kind === 'md').slice(0, 200).forEach((a) => {
      const o = el('option'); o.value = a.path; dl.appendChild(o);
    });
  }

  function updateBrandStat() {
    const st = S.stats;
    $('brandStat').textContent = `${st.total || 0} 篇 · ${st.draft || 0} 草稿 · ${st.archived || 0} 归档`;
  }

  async function boot() {
    try {
      collapsed = JSON.parse(localStorage.getItem('console.collapsed') || '{}') || {};
    } catch { collapsed = {}; }

    try {
      await refreshState();
    } catch (e) {
      toast('读不到状态：' + e.message, 'bad');
      return;
    }

    initNav();
    initWrite();
    initManage();
    initPreview();
    initManifest();
    initHwk();
    initHwkSync();
    initArchive();
    initAssets();
    initDeploy();
    initSync();
    initCloud();
    initCheck();
    initCompare();
    initSettings();
    initDrop();

    /* 自检小灯 */
    try {
      const sc = await api('GET', '/api/selfcheck');
      $('selfDot').className = 'dot ' + (sc.ok ? 'ok' : 'bad');
      $('selfText').textContent = sc.ok ? '环境正常' : ('自检 ' + sc.problems.length + ' 项异常');
      $('selfCheck').title = sc.ok ? '核心就绪、sk.json 可读、登记都有对应文件' : sc.problems.join('\n');
    } catch { /* 忽略 */ }

    setView(location.hash.slice(1) || 'write');

    /* 离开前提醒没保存 */
    window.addEventListener('beforeunload', (e) => {
      if (!S.dirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
