package xyz.rth1.jinsuper811.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import xyz.rth1.jinsuper811.AccountStore
import xyz.rth1.jinsuper811.AppServices
import xyz.rth1.jinsuper811.R

/**
 * Shell.kt —— 壳层的骨架：底栏四项 + 四个页面
 * ===========================================================
 * 用户 2026-10-16 的要求（原话）：「UI 要符合正常的，放在底栏，
 * 是[作业/班级/百宝箱/我的]」。
 *
 *   ┌─────────────────────────────┐
 *   │                             │
 *   │   页面区（前三项是 WebView，  │
 *   │    第四项是壳层页面）          │
 *   │                             │
 *   ├─────────────────────────────┤
 *   │ 作业 │ 班级 │ 百宝箱 │ 我的  │  ← NavigationBar
 *   └─────────────────────────────┘
 *
 * ★ 前三项走同一个 `SiteWebScreen`，只是 `path` 不同：
 *     作业   → /class/homework.html
 *     班级   → /class/index.html      （811 专区）
 *     百宝箱 → /index.html            （整站首页）
 *   用户明确指定了这个映射，别自己改。
 *
 * ★ 第四项「我的」**不是网页**，是壳层页面（设置 + 本地账号）。
 *   它用 Compose 写，不进 WebView —— 账号是纯本机的东西，没必要过一层网页。
 *
 * ★ 为什么每个站点 tab 各留一个 WebView、而不是共用一个换 URL：
 *   共用一个的话每次切 tab 都要重新加载（白屏闪一下），回来还得重新滚到原位置。
 *   三个 WebView 换「切回来瞬间就在原来那一屏」，代价是几十 MB —— 平板扛得住。
 *   没访问过的 tab **不创建**（`visited` 那个集合），所以冷启动只加载一个页面。
 */
enum class Tab(val id: String, val labelRes: Int, val iconRes: Int) {
    HOMEWORK("homework", R.string.tab_homework, R.drawable.ic_tab_homework),
    CLASS("class", R.string.tab_class, R.drawable.ic_tab_class),
    BOX("box", R.string.tab_box, R.drawable.ic_tab_box),
    MINE("mine", R.string.tab_mine, R.drawable.ic_tab_mine);

    /** 前三项是站点页面，第四项是壳层页面 */
    val isSite: Boolean get() = this != MINE

    /** 站点页面各自的路径（用户指定的映射，别改） */
    val path: String
        get() = when (this) {
            HOMEWORK -> "/class/homework.html"
            CLASS -> "/class/index.html"
            BOX -> "/index.html"
            MINE -> ""
        }

    companion object {
        fun of(id: String?): Tab = entries.firstOrNull { it.id == id } ?: BOX
    }
}

/**
 * 壳层主体。
 *
 * @param tab          当前在哪一项
 * @param onTabChange  用户点了底栏
 * @param onOpenEditor 进「录作业」（唯一入口在「我的」里）
 */
@Composable
fun Shell(
    services: AppServices,
    account: AccountStore,
    userName: String,
    themeQuery: String,
    tab: Tab,
    onTabChange: (Tab) -> Unit,
    onOpenEditor: () -> Unit,
    onGenderChange: (AccountStore.Gender) -> Unit,
    onNameChange: (String) -> Unit,
) {
    /* 访问过的站点 tab —— 只有进过的才建 WebView，冷启动只加载一个页面。
       ★ 这里是**普通集合**，不是 Compose 状态：往状态里写值属于「组合期间产生副作用」，
         轻则告警、重则把重组打成环。而它本来也不需要触发重组 ——
         `tab` 自身就是状态，切 tab 时这个函数一定会重跑，顺手把新 tab 记进去就够了。 */
    val visited = remember { mutableSetOf<Tab>() }
    if (tab.isSite) visited.add(tab)

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.weight(1f)) {
                /* 站点页面：**未激活的排在前面、激活的排在最后** ——
                   Box 里后画的在上层，触摸也只给最上层。所以点得到的一定是当前 tab。 */
                val order = visited.filter { it.isSite }.sortedBy { it == tab }
                order.forEach { t ->
                    SiteTabPane(
                        services = services,
                        tab = t,
                        userName = userName,
                        themeQuery = themeQuery,
                        active = t == tab,
                        modifier = Modifier
                            .fillMaxSize()
                            .alpha(if (t == tab) 1f else 0f),
                    )
                }
                if (tab == Tab.MINE) {
                    MineScreen(
                        services = services,
                        account = account,
                        onOpenEditor = onOpenEditor,
                        onGenderChange = onGenderChange,
                        onNameChange = onNameChange,
                        onOpenSite = { onTabChange(Tab.BOX) },
                    )
                }
            }

            BottomNav(current = tab, onSelect = onTabChange)
        }
    }
}

/** 底栏。选中项用主题强调色，未选中用次要色。 */
@Composable
private fun BottomNav(current: Tab, onSelect: (Tab) -> Unit) {
    val context = LocalContext.current
    val brand = Brand.brand
    NavigationBar(
        containerColor = MaterialTheme.colorScheme.surface,
        tonalElevation = 0.dp,
    ) {
        Tab.entries.forEach { t ->
            NavigationBarItem(
                selected = t == current,
                onClick = { onSelect(t) },
                icon = {
                    Icon(
                        painter = painterResource(t.iconRes),
                        contentDescription = context.getString(t.labelRes),
                    )
                },
                label = { Text(context.getString(t.labelRes)) },
                alwaysShowLabel = true,
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = brand,
                    selectedTextColor = brand,
                    indicatorColor = brand.copy(alpha = 0.12f),
                    unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                ),
            )
        }
    }
}

/**
 * 一个站点 tab 的网页。
 *
 * ★ `active = false` 时**只是看不见**，并没有销毁 —— 这正是切回来能瞬间恢复的原因。
 *   同时把它 `onPause()` 掉，省得后台那几张页面继续跑 JS / 动画。
 */
@Composable
private fun SiteTabPane(
    services: AppServices,
    tab: Tab,
    userName: String,
    themeQuery: String,
    active: Boolean,
    modifier: Modifier = Modifier,
) {
    SiteWebScreen(
        services = services,
        path = tab.path,
        title = androidx.compose.ui.platform.LocalContext.current.getString(tab.labelRes),
        welcomeName = userName,
        themeQuery = themeQuery,
        active = active,
        modifier = modifier,
    )
}
