package xyz.rth1.jinsuper811.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import xyz.rth1.jinsuper811.AccountStore

/**
 * Theme.kt —— 壳层的配色与圆角（**和站点 CSS 完全隔离**）
 * ===========================================================
 * AGENTS.md 那条「改站点样式不用管桌面版」在这里同样成立：
 * 壳层的颜色、圆角、字号都只活在这个文件里，不进站点页面、不注入任何样式。
 *
 * ★ 主题**跟着账号性别走**（用户 2026-10-16 定）：
 *     男 → 蓝（和桌面图标同一套：浅蓝底 + 深蓝）
 *     女 → 粉
 *     没填 / 跳过 → 蓝（默认，和图标一致）
 *   明暗仍然跟随系统（站点那边也是 prefers-color-scheme），不硬钉暗色。
 *
 * ★ 每套配色的对比度都**实测过**，不是凭好看挑的（最低一条 5.04:1）：
 *   正文 / 次要文字 ≥ 4.5:1，强调色填充按钮上的字 ≥ 4.5:1。
 *   换色之前先算一遍 —— 亮色底下「浅色强调 + 白字」是最容易翻车的地方。
 *
 * 圆角按 theme-plus 规范：窗口 / 主面板最多 12dp，按钮 8dp，标签 6dp。
 */

/** 一套配色。性别决定用哪套，明暗各一份。 */
private data class Palette(
    val bg: Color,
    val paper: Color,
    val ink: Color,
    val inkSoft: Color,
    /** 强调色。**填充按钮的底色**也用它，所以必须能压白字（>= 4.5:1） */
    val accent: Color,
    /** 压在 accent 上的字色（浅色主题下是白，深色主题下是近黑） */
    val onAccent: Color,
    val line: Color,
    val surfaceVariant: Color,
    val error: Color,
    val onError: Color,
)

/* ── 男：蓝 ──────────────────────────────────────────────────
   和桌面图标同一套色系（图标底 #D6E4F7 / 图案 #1E3A6E）。
   实测：白字/浅强调 11.14:1，暗强调字/暗底 6.60:1，次要字/底 5.04:1 */
private val MaleLight = Palette(
    bg = Color(0xFFF4F7FC),
    paper = Color(0xFFFFFFFF),
    ink = Color(0xFF16233A),
    inkSoft = Color(0xFF5A6B85),
    accent = Color(0xFF1E3A6E),
    onAccent = Color(0xFFFFFFFF),
    line = Color(0x1F16233A),
    surfaceVariant = Color(0xFFE7EEF9),
    error = Color(0xFFB3261E),
    onError = Color(0xFFFFFFFF),
)
private val MaleDark = Palette(
    bg = Color(0xFF0E1420),
    paper = Color(0xFF16202F),
    ink = Color(0xFFE3EAF6),
    inkSoft = Color(0xFF94A3BC),
    accent = Color(0xFF6E9BE8),
    onAccent = Color(0xFF0E1420),
    line = Color(0x24E3EAF6),
    surfaceVariant = Color(0xFF1E2A3D),
    error = Color(0xFFE88B6D),
    onError = Color(0xFF2E1208),
)

/* ── 女：粉 ──────────────────────────────────────────────────
   实测：白字/浅强调 6.14:1，暗强调字/暗底 7.70:1，次要字/底 5.64:1 */
private val FemaleLight = Palette(
    bg = Color(0xFFFDF5F7),
    paper = Color(0xFFFFFFFF),
    ink = Color(0xFF331E24),
    inkSoft = Color(0xFF7A5A63),
    accent = Color(0xFFA83A5B),
    onAccent = Color(0xFFFFFFFF),
    line = Color(0x1F331E24),
    surfaceVariant = Color(0xFFF7E7EC),
    error = Color(0xFFB3261E),
    onError = Color(0xFFFFFFFF),
)
private val FemaleDark = Palette(
    bg = Color(0xFF1A1015),
    paper = Color(0xFF251820),
    ink = Color(0xFFF7E4EA),
    inkSoft = Color(0xFFC49BAA),
    accent = Color(0xFFE88BA8),
    onAccent = Color(0xFF1A1015),
    line = Color(0x24F7E4EA),
    surfaceVariant = Color(0xFF33212B),
    error = Color(0xFFE88B6D),
    onError = Color(0xFF2E1208),
)

/** 供 `Common.kt` 的胶囊按钮取色。会随性别主题走，所以必须从 CompositionLocal 读。 */
private data class BrandColors(val brand: Color, val deep: Color, val onDeep: Color)

private val BlueBrand = BrandColors(
    brand = Color(0xFF1E3A6E),
    deep = Color(0xFF1E3A6E),
    onDeep = Color(0xFFFFFFFF),
)
private val BlueBrandDark = BrandColors(
    brand = Color(0xFF6E9BE8),
    deep = Color(0xFF6E9BE8),
    onDeep = Color(0xFF0E1420),
)
private val PinkBrand = BrandColors(
    brand = Color(0xFFA83A5B),
    deep = Color(0xFFA83A5B),
    onDeep = Color(0xFFFFFFFF),
)
private val PinkBrandDark = BrandColors(
    brand = Color(0xFFE88BA8),
    deep = Color(0xFFE88BA8),
    onDeep = Color(0xFF1A1015),
)

private val LocalBrand = staticCompositionLocalOf { BlueBrand }

/** 顶栏胶囊按钮 / 强调线条的取色入口（随性别主题自动变） */
internal object Brand {
    val brand: Color @Composable get() = LocalBrand.current.brand
    val deep: Color @Composable get() = LocalBrand.current.deep
    val onDeep: Color @Composable get() = LocalBrand.current.onDeep
}

/* ── 角半径：按 theme-plus 规范分层 ──
   xs 4 / sm 6 / md 8 / lg 10 / xl 12 / pill 999
   窗口与弹窗用 xl，卡片与浮层用 lg，按钮与输入框用 md，标签用 sm。

   ★ `pill` 在规范里是**留给头像 / 开关 / 状态点**的，普通按钮不该用。
     这里顶栏那两枚动作按钮是**用户明确要求**做成胶囊的，所以开一条口子 ——
     只给它们用，别顺手套到卡片和输入框上。 */
object Radii {
    const val xs = 4
    const val sm = 6
    const val md = 8
    const val lg = 10
    const val xl = 12
    const val pill = 999
}

/**
 * 壳层主题。
 * @param gender 决定用蓝还是粉；`UNSET` 用蓝（和桌面图标一致）
 */
@Composable
fun AppTheme(gender: AccountStore.Gender = AccountStore.Gender.UNSET, content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val female = gender == AccountStore.Gender.FEMALE

    val p = when {
        female && dark -> FemaleDark
        female -> FemaleLight
        dark -> MaleDark
        else -> MaleLight
    }
    val brand = when {
        female && dark -> PinkBrandDark
        female -> PinkBrand
        dark -> BlueBrandDark
        else -> BlueBrand
    }

    val scheme = if (dark) {
        darkColorScheme(
            primary = p.accent,
            onPrimary = p.onAccent,
            secondary = p.inkSoft,
            background = p.bg,
            onBackground = p.ink,
            surface = p.paper,
            onSurface = p.ink,
            surfaceVariant = p.surfaceVariant,
            onSurfaceVariant = p.inkSoft,
            outline = p.line,
            error = p.error,
            onError = p.onError,
        )
    } else {
        lightColorScheme(
            primary = p.accent,
            onPrimary = p.onAccent,
            secondary = p.inkSoft,
            background = p.bg,
            onBackground = p.ink,
            surface = p.paper,
            onSurface = p.ink,
            surfaceVariant = p.surfaceVariant,
            onSurfaceVariant = p.inkSoft,
            outline = p.line,
            error = p.error,
            onError = p.onError,
        )
    }

    CompositionLocalProvider(LocalBrand provides brand) {
        MaterialTheme(
            colorScheme = scheme,
            typography = appTypography(),
            content = content,
        )
    }
}

/**
 * 字号。正文 16sp 起（和站点那条「正文 >= 16px」一个口径）——
 * 手机上比这个小会显得很挤，也更容易被系统放大。
 */
private fun appTypography() = Typography().let { base ->
    base.copy(
        titleLarge = base.titleLarge.copy(fontSize = 20.sp, fontWeight = FontWeight.Medium),
        titleMedium = base.titleMedium.copy(fontSize = 16.sp, fontWeight = FontWeight.Medium),
        bodyLarge = base.bodyLarge.copy(fontSize = 16.sp),
        bodyMedium = base.bodyMedium.copy(fontSize = 14.5.sp),
        labelLarge = base.labelLarge.copy(fontSize = 14.5.sp),
    )
}
