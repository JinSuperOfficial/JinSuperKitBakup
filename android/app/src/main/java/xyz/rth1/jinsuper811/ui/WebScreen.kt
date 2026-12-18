package xyz.rth1.jinsuper811.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewCompat
import xyz.rth1.jinsuper811.AppServices
import xyz.rth1.jinsuper811.Connectivity
import xyz.rth1.jinsuper811.rememberIsOnline
import xyz.rth1.jinsuper811.HomeworkBridge
import xyz.rth1.jinsuper811.LocalContentHandler
import xyz.rth1.jinsuper811.MainActivity
import xyz.rth1.jinsuper811.Origins
import xyz.rth1.jinsuper811.R

/**
 * WebScreen.kt —— 网页那一屏（两种用法）
 * ===========================================================
 * ① `SiteWebScreen`  —— 「看作业」：按回落链挑一个能开的站点
 * ② `EditorWebScreen` —— 「录作业」：加载**本机**的编辑器界面
 *    （直接复用 `desktop/src/ui/hwk/` 那套 HTML/CSS/JS，一个字节不改）
 *
 * 两屏共同的规矩：
 *   · **不往站点页面注入任何 DOM / 样式** —— 和桌面版同一条；
 *     顶栏是原生层，不是页面里的一块；
 *   · 本地内容一律走 `LocalContentHandler`（固定虚拟 origin / Range / `.php` 404）。
 *
 * ①的来源回落链对齐桌面版 `desktop/src/main.js`：
 *     cn 主站 → rth 热铁盒 → gh GitHub Pages → local 离线副本
 *   判失败 = 主框架 `onReceivedError`（忽略 `ERR_ABORTED`）+ 12 秒看门狗。
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SiteWebScreen(
    services: AppServices,
    /**
     * 打开站点里的哪个页面（相对来源根地址）。
     *
     * ★ 两个桌面图标就是靠这个区分的（对齐桌面版「同一个 exe + 一个参数」）：
     *     `811 班级百宝箱` → `/index.html`（站点首页，工具箱/作业/博客都在里面）
     *     `811 看作业`     → `/class/homework.html`（直达作业页）
     */
    path: String = "/class/homework.html",
    /**
     * 顶栏标题 —— 底栏那一项的名字（作业 / 班级 / 百宝箱）。
     *
     * ★ 名字别改成 `pageTitle` 之类，也别再往里塞网页自己的标题：
     *   这里要的是**用户在底栏点的那一项**。网页的 `<title>` 是
     *   「百宝箱 · JinSuper」，直接拿来当标题会和底栏标签重复成两行一样的字。
     */
    title: String = "",
    /** 账号姓名 —— 非空时顶栏右侧显示一枚小标签（「进入时显示小信息」那条要求） */
    welcomeName: String = "",

    /**
     * 拼在网址后面的主题参数，例如 `?theme=pink-dark`。
     *
     * ★ 为什么用 URL 参数而不是往页面注入 JS 改样式：
     *   AGENTS.md 有一条硬规矩 —— **不许为了壳层往站点页面注入 DOM / 样式钩子**。
     *   而 `?theme=` 是站点自己支持的入口（`lib/theme.js` 读它），
     *   等于「站点的 API」而不是「我们偷偷改它」，两端各守各的边界。
     */
    themeQuery: String = "",
    /**
     * 是不是当前显示的那一项。
     *
     * ★ 底栏切走时**不销毁**这个 WebView（切回来要瞬间恢复、还得停在原来的滚动位置），
     *   只把它 `onPause()` 掉：省得后台页面继续跑 JS / 动画 / 定时器。
     *   隐藏是靠外层 `Modifier.alpha(0f)` 做的，不在这里管。
     */
    active: Boolean = true,
    modifier: Modifier = Modifier,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    /* 联网状态 —— 决定 WebView 用哪种缓存模式（见 Connectivity.kt 的说明）。
       有网：正常拿最新内容并自动进缓存；断网：直接用缓存里那份、不去验证。 */
    val online by rememberIsOnline()
    val chain = remember { services.settings.chain() }
    var step by remember { mutableStateOf(0) }
    var failed by remember { mutableStateOf(false) }

    val localHandler = remember { LocalContentHandler(context) }
    val handler = remember { Handler(Looper.getMainLooper()) }

    /* ★ 换源这件事需要一个「可重入的引用」：
       `advance` 与 `load` 互相调用，而 WebView 的 onReceivedError 又要在
       WebView 构造完成之前就引用到它 —— 所以先占一个 lambda 变量，
       真正的实现等 WebView 建好之后再赋值（第一次调用必然在赋值之后）。 */
    var advance: () -> Unit = {}

    val webView = remember {
        WebView(context).apply {
            applyWebSettings()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?) =
                    request?.let { localHandler.intercept(it) }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    failed = false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    /* 页面起来了就把看门狗撤掉，否则 12 秒后会莫名其妙换源 */
                    handler.removeCallbacksAndMessages(null)
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    /* 只认主框架的失败 —— 子资源（一张图、一个字体）挂了不该换源。
                       ERR_ABORTED 是「我们自己 loadUrl 打断上一次加载」，桌面版也忽略它。 */
                    if (request?.isForMainFrame != true) return
                    if (error?.description?.contains("ERR_ABORTED") == true) return
                    advance()
                }
            }
            /* 只需要一个 WebChromeClient 本体（没有它，页面里的 JS 弹窗之类不生效）。
               以前这里还有个 onReceivedTitle 把网页标题抓出来当副标题用 ——
               已删：它和底栏标签重复，副标题改成显示**来源**了。 */
            webChromeClient = WebChromeClient()
        }
    }

    fun loadImpl() {
        val url = Origins.urlOf(chain[step]).trimEnd('/') + path + themeQuery
        webView.loadUrl(url)
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed({ advance() }, 12_000)
    }

    fun advanceImpl() {
        if (step < chain.size - 1) {
            step += 1
            failed = false
            loadImpl()
        } else {
            failed = true
        }
    }

    /* 把真正的实现接到上面那个占位的 lambda 上。
       放在这里（而不是更早）是因为它要用到 webView 和 loadImpl —— 都已经建好了。 */
    advance = { advanceImpl() }

    /* 联网状态一变就切缓存模式。放在 effect 里而不是创建时设一次 ——
       同学从 WiFi 走到没信号是随时发生的，钉死一种模式必然有一半场景是错的。 */
    androidx.compose.runtime.LaunchedEffect(online) {
        webView.settings.cacheMode = Connectivity.cacheModeFor(online)
    }

    /* 切到别的 tab 就把这一张挂起（省电、省 CPU），切回来再恢复 */
    androidx.compose.runtime.LaunchedEffect(active) {
        if (active) webView.onResume() else webView.onPause()
    }

    /* 主题参数变了（换了账号性别，或系统明暗切换）→ 重新加载一次让新主题生效。
       ★ 首次进来那次不在这里做（交给下面的 DisposableEffect），
         否则会连着加载两遍 —— 第一遍还没画完就被第二遍打断。 */
    var lastTheme by remember { mutableStateOf<String?>(null) }
    androidx.compose.runtime.LaunchedEffect(themeQuery) {
        if (lastTheme == null) lastTheme = themeQuery
        else if (lastTheme != themeQuery) {
            lastTheme = themeQuery
            step = 0
            failed = false
            loadImpl()
        }
    }

    DisposableEffect(Unit) {
        /* 只在进来时加载一次（外面是 composable，重组不该重新拉页面） */
        loadImpl()
        onDispose {
            handler.removeCallbacksAndMessages(null)
            webView.stopLoading()
            webView.destroy()
        }
    }

    BackHandler(enabled = true) {
        if (webView.canGoBack()) webView.goBack() else goHome(context)
    }

    Surface(color = MaterialTheme.colorScheme.background, modifier = modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            /* 标题 = 底栏那一项的名字（作业 / 班级 / 百宝箱）；
               副标题 = **当前用的是哪个来源**（主站 / 热铁盒 / 离线副本）。
               ★ 别再拿网页自己的标题当副标题 —— 那会和标题撞成一样的两行
                 （「百宝箱 · JinSuper」重复两遍），真机上很难看。 */
            ShellTopBar(
                title = title,
                subtitle = sourceLabel(chain[step]),
            ) {
                /* ★ 右上角只放「欢迎 XXX」那一枚小标签。
                   原来那两枚（录作业 / 设置）已经搬进「我的」——
                   底栏导航的应用不该在顶栏再挂一份同样的入口。 */
                WelcomeChip(welcomeName)
            }

            Box(Modifier.weight(1f)) {
                AndroidView(factory = { webView }, modifier = Modifier.fillMaxSize())
                if (failed) {
                    ErrorPane(
                        onRetry = {
                            step = 0
                            failed = false
                            loadImpl()
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }
    }
}

/* ═══════════════ 编辑器桥的 Promise 兼容层 ═══════════════ */

/** 编辑器那一屏的日志标签（真机排障用：`adb logcat -s JinSuper811-Editor`） */
private const val TAG_EDITOR = "JinSuper811-Editor"

/** 这份注入只对作业编辑器那几个文件生效 */
private const val HWK_UI_PATH_FILTER = "${LocalContentHandler.HWK_UI_PREFIX}/*"

/**
 * 把同步的 `window.hwk` 包成 Promise 的注入脚本。
 *
 * 与桌面版那个 preload 脚本（`ipcRenderer.invoke()`）对齐 ——
 * 页面只认「返回 thenable」这一种语义，两端的桥必须长得一样。
 * 详见 `EditorWebScreen` 里那段长注释。
 */
private const val PROMISE_BRIDGE_SHIM = """
(function () {
  var raw = window.hwk;
  if (!raw || raw.__promiseShim) return;
  function wrap(method) {
    return function (name, payload) {
      return new Promise(function (resolve, reject) {
        try { resolve(JSON.parse(raw[method](name, payload))); }
        catch (e) { reject(e); }
      });
    };
  }
  window.hwk = {
    __promiseShim: true,
    action: wrap('action'),
    getState: function () { return wrap('action')('list', null); }
  };
})();
"""

/**
 * 「录作业」：加载**本机**的编辑器界面。
 *
 * ★ 这一屏是整个安卓侧复用价值最高的地方：界面就是 `desktop/src/ui/hwk/` 那套
 *   HTML/CSS/JS（构建期由 `android/tools/sync-site-assets.mjs` 拷进 assets），
 *   桥只有两个入口（`window.hwk.getState()` / `window.hwk.action()`），
 *   由 `HomeworkBridge` 实现 —— 和桌面版的 `hwk-preload.js` 是同一份契约。
 *
 * 用的是 `WebViewAssetLoader` 那条固定虚拟域，所以 localStorage 的 origin 稳定，
 * 「改过的草稿」这类本机状态不会因为重启应用而漂走。
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun EditorWebScreen(services: AppServices, onBack: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val localHandler = remember { LocalContentHandler(context) }
    val bridge = remember { HomeworkBridge(services) }

    val webView = remember {
        WebView(context).apply {
            applyWebSettings()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?) =
                    request?.let { localHandler.intercept(it) }
            }
            webChromeClient = WebChromeClient()
            /* 桥只暴露这两个方法名（和 desktop/src/ui/hwk-preload.js 的 contextBridge 一样）。
               页面是**本机 assets**，不是站点页面 —— 所以这里加接口是安全的。 */
            addJavascriptInterface(bridge, "hwk")

            /* ══════════════════════════════════════════════════════════════
               ★★ 必须给页面一个「thenable」的桥 —— 不注入这段，编辑器整页空白 ★★
               ══════════════════════════════════════════════════════════════
               页面 `hwk.js` 是**两端共用**的同一份文件，它这样用桥：

                   act('list').then(function (res) { … }).catch(…)

               也就是说它要的是 **Promise**。而两端的桥根本不是同一种东西：

                   桌面版  ipcRenderer.invoke(...)          → 真 Promise ✓
                   安卓版  @JavascriptInterface 方法        → **同步返回 String** ✗

               字符串没有 `.then`，于是 `act('list').then(...)` 抛
               `TypeError: ... .then is not a function`。更糟的是它是**同步抛**的，
               所以连页面末尾那个 `.catch()` 都接不住 —— 启动流程整段中断，
               页面只剩静态外壳：标题栏在、正文全空白、顶栏还显示「本机 0 天作业」。
               （真机复现过，就是这个现象。）

               ★ 为什么用「注入」而不是改页面、也不是加一个安卓专用副本：
                 · 页面不许改 —— 它和桌面版共用一份（一个字节不改是同一条约定）；
                 · 也不该为安卓再拷一份 hwk.js —— 那就变成两份会各自漂移的实现。
               所以把差异挡在**边界**上：这里包一层，让页面看到的东西和桌面版一致。

               ★ 用 `addDocumentStartJavaScript`（而不是 `onPageStarted` 里
                 `evaluateJavascript`）：前者保证在页面**自己的脚本之前**执行，
                 后者会和页面脚本抢跑道，慢一点就白屏。
               ★ `hook` 只在桥上包一层，不动 `window.hwk.getState` 的原名 ——
                 页面和契约测试都认这两名字。 */
            WebViewCompat.addDocumentStartJavaScript(
                this,
                PROMISE_BRIDGE_SHIM,
                setOf("${Origins.LOCAL_BASE}/$HWK_UI_PATH_FILTER"),
            )
            Log.i(TAG_EDITOR, "编辑器桥已注入 Promise 兼容层（对齐桌面的 invoke 语义）")
        }
    }

    DisposableEffect(Unit) {
        webView.loadUrl("${Origins.LOCAL_BASE}/${LocalContentHandler.HWK_UI_PREFIX}/index.html")
        onDispose {
            webView.stopLoading()
            webView.destroy()
        }
    }

    BackHandler(enabled = true) { onBack() }

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            ShellTopBar(
                title = context.getString(R.string.edit_title),
                subtitle = services.hwkStore.stats(),
            ) {
                /* 编辑模式是**从「我的」进来的**，这里只需要一个「回去」。
                   原来还挂着一枚「设置」—— 那是「从看作业跳过来」时代的遗留，
                   留着会造成「设置 → 录作业 → 设置 → 录作业」来回绕。 */
                TopBarAction(context.getString(R.string.open_view), filled = true) { onBack() }
            }
            AndroidView(factory = { webView }, modifier = Modifier.fillMaxSize())
        }
    }
}

/* ═══════════════ 小工具 ═══════════════ */



private fun goHome(context: android.content.Context) {
    val i = Intent(Intent.ACTION_MAIN)
    i.addCategory(Intent.CATEGORY_HOME)
    i.flags = Intent.FLAG_ACTIVITY_NEW_TASK
    context.startActivity(i)
}

/** 来源的中文名（顶栏那行小字，同学一眼知道现在看的是哪一份） */
private fun sourceLabel(id: String): String = when (id) {
    "cn" -> "主站"
    "rth" -> "热铁盒"
    "gh" -> "GitHub Pages"
    "local" -> "离线副本"
    else -> id
}

/**
 * 打不开时的整屏兜底。**只说一句人话 + 一个重试按钮**，不暴露技术细节
 * （同学看到「net::ERR_NAME_NOT_RESOLVED」只会更慌）。
 */
@Composable
private fun ErrorPane(onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Surface(color = MaterialTheme.colorScheme.background, modifier = modifier) {
        Column(
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .fillMaxSize()
                .padding(28.dp),
        ) {
            Text("🌧", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(12.dp))
            Text(
                text = "打不开这个页面",
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "网络好像不太顺。点「重试」再来一次；断网时也能看离线副本里存着的那份。",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = onRetry,
                shape = RoundedCornerShape(Radii.md.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
            ) { Text("重试") }
        }
    }
}

/**
 * ★ WebView 的配置常量 —— **这几条不许随手改**（每条都对应一个线上会犯的错）：
 *
 *   domStorageEnabled = true     不配 = 作业页的勾选状态（localStorage）写不进去，
 *                                表现是「勾了没反应 / 刷新就没」
 *   javaScriptEnabled = true     站点是 JS 渲染的，关了整页空白
 *   databaseEnabled = true       老 WebView 上 localStorage 依赖它
 *   mixedContentMode = COMPAT    线上是 https，但个别镜像会引 http 图；
 *                                不放宽就是一片灰框（站点本身不做 http 外链）
 *   cacheMode = LOAD_DEFAULT     有网走网络、没网走缓存（默认值，写出来是给人看）
 *   allowFileAccess = false      我们不走 file://：清单是 fetch 出来的，会被 CORS 拦
 *                                （而且关掉它本身也更安全）
 *   userAgent 保留系统默认       站点按 UA 做过适配，别伪装
 */
@SuppressLint("SetJavaScriptEnabled")
private fun WebView.applyWebSettings() {
    settings.apply {
        domStorageEnabled = true
        javaScriptEnabled = true
        databaseEnabled = true
        mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        cacheMode = WebSettings.LOAD_DEFAULT
        allowFileAccess = false
        allowContentAccess = false
        loadsImagesAutomatically = true
        useWideViewPort = true
        loadWithOverviewMode = false
        /* 站点自己是响应式的（viewport meta + 媒体查询），
           所以这里**不**用 setInitialScale 去硬缩，交给页面自己排版。 */
        builtInZoomControls = false
        displayZoomControls = false
        textZoom = 100
    }
    isVerticalScrollBarEnabled = true
    isHorizontalScrollBarEnabled = false
    overScrollMode = WebView.OVER_SCROLL_IF_CONTENT_SCROLLS
}
