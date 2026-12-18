package xyz.rth1.jinsuper811

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import xyz.rth1.jinsuper811.ui.AppTheme
import xyz.rth1.jinsuper811.ui.EditorWebScreen
import xyz.rth1.jinsuper811.ui.OnboardingDialog
import xyz.rth1.jinsuper811.ui.PasswordGateScreen
import xyz.rth1.jinsuper811.ui.Shell
import xyz.rth1.jinsuper811.ui.Tab

/**
 * MainActivity.kt —— 唯一的 Activity
 * ===========================================================
 * ★ 一屏壳 + 底栏四项（用户 2026-10-16 定的形态）：
 *
 *       作业 │ 班级 │ 百宝箱 │ 我的
 *
 *   前三项是站点页面（各一个 WebView），第四项是壳层页面（账号 + 设置）。
 *   结构在 `ui/Shell.kt`，这里只负责三件事：**装配、启动准备、接住外部入口**。
 *
 * ★ 桌面图标两枚，靠 alias 的 `jsd.mode` 决定进来落在哪一项：
 *     .BoxAlias       mode=box       → 百宝箱（整站首页）
 *     .HomeworkAlias  mode=homework  → 作业
 *
 *   **不读 intent extra**：从桌面图标启动没有 extra（用户只是点了图标），
 *   所以每个 alias 用 `<meta-data name="jsd.mode">` 声明，这里用 componentName 反查。
 *
 * ★ 「录作业」没有桌面图标（用户 2026-10-16 定），唯一入口在「我的」里，
 *   进去先过密码门 —— 见 `Screen()` 里那段 showEditor 的分支。
 */
class MainActivity : ComponentActivity() {

    /* ── 当前在哪一项 ──────────────────────────────────────────
       界面在 setContent 里，而 onNewIntent 在 Activity 上，两边要共享状态：
       Activity 持一个 writer，Composable 里注册。 */
    private var tabWriter: (Tab) -> Unit = {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        /* ★★ 首次打开要把随包的作业基线导进 `filesDir/hwk/` ★★
           以前 `AppServices.prepare()` 写好了却**从没被调用**（死代码），
           后果是 `filesDir/hwk/` 一直是空的 → 顶栏「本机 0 天作业」→
           **作业编辑器整页空白**（连页面自己的空表单都没出来，因为更早就断了）。

           ★ 放在 Activity 的 onCreate 里而不是搞个「欢迎页」：需求是**零配置**，
             而且这一步早于任何界面，用户没机会在「还没导入」的空窗里摸到编辑器。
           ★ 很快（包内就 3 个小 json，读过一次状态位就直接返回），不必挪到协程。 */
        val s = services()
        val seeded = s.prepare()
        Log.i(TAG, "启动准备：导入了 ${seeded.count} 天基线 · ${s.hwkStore.stats()}")

        setContent { Screen() }
    }

    /**
     * ★★ 没有这个函数，界面里那些「切到别的项」的按钮就是死的 ★★
     *
     * `MainActivity` 是 `singleTop`，而两枚桌面图标（activity-alias）也指向它 ——
     * 从桌面点进来时它**已经在栈顶**。此时 `startActivity` 一发带 action 的 Intent，
     * 系统不会新建实例，而是把 Intent **投递给现有实例**，真机上抓到的就是：
     *
     *   Warning: Activity not started, intent has been delivered to
     *            currently running top-most instance.
     *
     * 随后系统回调 `onNewIntent`。以前这里没有它，于是 Intent 被静默丢弃 ——
     * 表现是「按钮点下去有涟漪、界面一动不动」。
     *
     * ★ 这个 bug 单测和静态断言都抓不到：它是「Android 生命周期 + launchMode」的
     *   组合行为，只有真机上点一下才看得见。
     */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        tabWriter(readTab())
    }

    /**
     * 从「发起这次启动的那个身份」读出该落在哪一项：
     *   1. 带 action 的内部跳转（壳层自己发的）→ 用 action 指定；
     *   2. 否则读自己这个 activity-alias 上的 `jsd.mode`（点桌面图标的正常路径）；
     *   3. 都拿不到 → 百宝箱（整站首页）。这是零风险的默认，别默认成「我的」。
     */
    private fun readTab(): Tab {
        when (intent?.action) {
            ACTION_OPEN_MINE -> return Tab.MINE
            ACTION_OPEN_HOMEWORK -> return Tab.HOMEWORK
        }
        val fromAlias = try {
            val info = packageManager.getActivityInfo(componentName, PackageManager.GET_META_DATA)
            Tab.of(info.metaData?.getString(KEY_MODE))
        } catch (e: Exception) {
            Tab.BOX
        }
        return fromAlias
    }

    /**
     * 全应用共用的那一份 `AppServices`。
     * 懒加载 + 缓存：`prepare()` 和界面拿到的必须是**同一个实例**，
     * 否则「导入的目录」和「读取的目录」有可能指向不同的对象。
     */
    private fun services(): AppServices =
        serviceCache ?: AppServices(application).also { serviceCache = it }

    private var serviceCache: AppServices? = null

    @Composable
    private fun Screen() {
        val account = remember { AccountStore(application) }

        /* 主题跟着性别走（男蓝女粉）。这里是**唯一**持有它的地方 ——
           「我的」页改了性别就回调过来，整棵树跟着重绘。 */
        var gender by remember { mutableStateOf(account.gender) }
        var userName by remember { mutableStateOf(account.name) }

        /* 落在哪一项。rememberSaveable：转屏 / 被系统回收后回来还在原来那一项 */
        var tab by rememberSaveable { mutableStateOf(readTab()) }
        tabWriter = { tab = it }

        /* 首次启动的「个性化使用体验」，可跳过 */
        var askOnboarding by remember { mutableStateOf(!account.askedOnboarding) }

        /* 「录作业」：没有桌面图标，从「我的」进，先过密码门 */
        var showEditor by remember { mutableStateOf(false) }
        var unlocked by remember { mutableStateOf(PasswordGate.unlocked) }

        /* ★ 给网页的主题参数：让站点和壳层**同一套配色**（用户 2026-10-16 的诉求：
           「默认主题不一致，一个是粉色，一个是蓝色」）。
             女生 → pink，男生/没填 → blue（和桌面图标同色系）
             明暗 → 跟随系统（站点那边也是 prefers-color-scheme）
           站点侧由 `lib/theme.js` 读这个参数（见那支文件的说明），
           我们**不往页面注入任何样式** —— 只是用了站点自己的入口。 */
        val themeQuery = "?theme=" + (if (gender == AccountStore.Gender.FEMALE) "pink" else "blue") +
            (if (androidx.compose.foundation.isSystemInDarkTheme()) "-dark" else "-light")

        AppTheme(gender) {
            if (showEditor) {
                if (!unlocked) {
                    /* 密码门自己会调 PasswordGate.tryUnlock() 校验，过了才回调 */
                    PasswordGateScreen(
                        onPass = { unlocked = true },
                        onCancel = { showEditor = false },
                    )
                } else {
                    EditorWebScreen(
                        services = services(),
                        onBack = {
                            showEditor = false
                            /* 离开编辑模式就把门重新锁上（PasswordGate 的约定） */
                            PasswordGate.lock()
                            unlocked = false
                        },
                    )
                }
            } else {
                Shell(
                    services = services(),
                    account = account,
                    userName = userName,
                    themeQuery = themeQuery,
                    tab = tab,
                    onTabChange = { tab = it },
                    onOpenEditor = { showEditor = true },
                    onGenderChange = { gender = it },
                    onNameChange = { userName = it },
                )
            }

            if (askOnboarding) {
                OnboardingDialog(
                    onDone = { name, g ->
                        account.save(name, g)
                        userName = account.name
                        gender = account.gender
                        askOnboarding = false
                    },
                    onSkip = {
                        account.skip()
                        askOnboarding = false
                    },
                )
            }
        }
    }

    companion object {
        private const val TAG = "JinSuper811"

        /** 与 AndroidManifest.xml 里两处 `<meta-data android:name="jsd.mode">` 一致 */
        const val KEY_MODE = "jsd.mode"

        /** 壳层内部跳「我的」用的 action（不走 alias 那条路） */
        const val ACTION_OPEN_MINE = "xyz.rth1.jinsuper811.action.OPEN_MINE"

        /** 壳层内部跳「作业」用的 action */
        const val ACTION_OPEN_HOMEWORK = "xyz.rth1.jinsuper811.action.OPEN_HOMEWORK"
    }
}
