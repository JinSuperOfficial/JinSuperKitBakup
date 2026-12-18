package xyz.rth1.jinsuper811

import android.app.Application
import android.webkit.WebView
import java.io.File

/**
 * JinSuperApp.kt —— 进程级的东西都在这儿
 * ===========================================================
 * 只有三件事，但每一件都得在「任何 Activity 起来之前」做好：
 *
 *   1. **WebView 数据目录**：默认落在应用私有目录里（不用外部存储）。
 *   2. **WebView 调试开关**：只在 debug 包里开 —— release 包里开着等于把
 *      页面内容暴露给任何能连 adb 的人。
 *   3. **给壳层提供几个共享的路径**（hwk / sync / 离线副本），
 *      免得每个 Activity 自己拼一遍 `filesDir` 的路径。
 *
 * ★ 注意：这里**不**做「清缓存」「建目录」这类带副作用的活儿 ——
 *   那些是用户点了才该发生的事（AGENTS.md：改代码别顺手加副作用）。
 */
class JinSuperApp : Application() {

    override fun onCreate() {
        super.onCreate()

        /* release 包里 WebView 不能调试（debug 包留着，方便同学群里丢 logcat 过来） */
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        /* WebView 的数据目录固定在应用私有目录下（别的应用看不到）：
           设了之后数据落在 `/data/data/<包名>/app_webview_jinsuper/`，
           而不是默认的 `app_webview/`。

           ══════════════════════════════════════════════════════════════
           ★★★ 这一句必须能「失败时放过」—— 真机闪退换来的教训 ★★★
           ══════════════════════════════════════════════════════════════
           它能生效的**唯一前提**是「WebView 还没初始化过」，而这个前提我们控制不了：

           `WebViewFactory.setDataDirectorySuffix()` 一旦发现 WebView 已经初始化，
           抛 `IllegalStateException("Can't set data directory suffix: WebView already
           initialized")`。而这行写在 `Application.onCreate()` 里 —— 它已经在
           「进程起来之后最早能跑用户代码的地方」了，**没有更早的位置可挪**。

           小米 HyperOS 2（Android 15）会在 `Application.onCreate` **之前**就预热
           WebView。抓到的启动日志里能直接看到这个时间差：

             22:23:25.675  Start proc .../SandboxedProcessService0:0  caller=xyz.rth1.jinsuper811
             22:23:25.775  FATAL EXCEPTION ... JinSuperApp.onCreate(SourceFile:14)

           进程在 25.675 秒起了一个 WebView 的沙箱子进程，25.775 秒我们这行抛异常 ——
           应用**还没走到任何一行界面代码**就死在 `Unable to create application` 上。
           因为异常发生在 Application 创建阶段，三个桌面图标（view / edit / sync）
           表现完全一样：点了就闪退。

           ★ 为什么不是「删掉这一句」了事：
             它在 API 28+ 上确实有正当用途 —— 一个 APK 里若有**多个进程**，
             每个进程的 WebView 都要各自的数据目录，否则 Chromium 会直接报错。
             只是我们是单进程应用（AndroidManifest 里没有任何 `android:process`），
             所以这个后缀在当前形态下不影响功能，纯粹是目录隔离。
             真到了哪天真加多进程，这个 try 也不会把问题藏住：那时 Chromium
             会抛它自己的「不能共享数据目录」错误，那是**另一个**异常、照样崩。
             换句话说这里不能吞的只有「已经初始化」，而它恰好是唯一无害的那个。
           ──────────────────────────────────────────────────────────────
           踩过的坑留个记号：`android/app/src/test/` 那 100 条 JVM 单测和
           `build/test-android.mjs` 都覆盖不到这里 —— 它们跑在纯 JVM 上，
           没有 WebView，也就永远看不到「Application.onCreate 抛异常」这条路。
           所以改完必须真机点一遍图标，别只看测试绿。 */
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            try {
                WebView.setDataDirectorySuffix("jinsuper")
            } catch (e: IllegalStateException) {
                /* 系统（或厂商）已经先把 WebView 拉起来了 → 退回系统默认数据目录。
                   功能不受影响，只是少了目录后缀那一层隔离；绝不能让启动挂在这儿。 */
            }
        }
    }

    companion object {
        /**
         * 作业数据的家：`filesDir/hwk/`
         *
         * ★ 一定是 `filesDir`，**不是**外部存储（Android 那个 getExternal… 开头的 API）：
         *   外部存储会被系统清理、也会被别的应用看见。
         *   `HwkStoreTest` 有一条专门盯这个。
         */
        fun hwkDir(context: android.content.Context): File = File(context.filesDir, "hwk")

        /** 同步的临时区：收件箱下载、本地快照、断网队列 */
        fun syncDir(context: android.content.Context): File = File(context.filesDir, "sync")

        /** 云端同步下来的站点更新（**优先于 assets 里的离线副本**） */
        fun siteDir(context: android.content.Context): File = File(context.filesDir, "site")

        /**
         * 随包离线副本在 assets 里的位置。
         * 与 `SiteAssets.ASSET_ROOT` 一致；`LocalContentHandler` 用它拼 asset 路径。
         */
        const val ASSETS_SITE = "site"

        /** 作业编辑器界面（直接复用 desktop/src/ui/hwk/ 那套 HTML/CSS/JS） */
        const val ASSETS_HWK_UI = "hwk-ui"
    }
}
