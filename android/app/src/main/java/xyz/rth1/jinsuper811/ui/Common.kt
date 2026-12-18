package xyz.rth1.jinsuper811.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/**
 * Common.kt —— 壳层里反复用到的几小块
 * ===========================================================
 * 抽出来只为了一件事：**触摸目标够大、圆角统一**。
 * 圆角按 theme-plus 规范走（卡片 / 浮层 10dp，按钮 8dp，标签 6dp）。
 *
 * ★ 顶栏那两枚动作按钮是**胶囊**，这是用户明确要求的，属于规范里的例外；
 *   其余组件别跟着做成胶囊（`Radii.pill` 在别处仍旧只给头像 / 开关 / 状态点）。
 */

/** 壳层的顶栏：左标题、右动作。 */
@Composable
fun ShellTopBar(
    title: String,
    subtitle: String? = null,
    actions: @Composable () -> Unit = {},
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 18.dp, end = 12.dp, top = 10.dp, bottom = 10.dp),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    /* 标题一行；底下一行小字用品牌橙 —— 这行是整个顶栏的视觉锚点，
                       也让「现在在这三屏里的哪一屏」一眼可辨 */
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = Brand.brand,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(top = 1.dp),
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) { actions() }
            }
            /* 一条**品牌色**的极细分界线：把壳层和网页分开。
               原来那条用的是 outline（近灰），和页面顶部会糊成一片；
               换成强调色的 1dp，既分得开又不喧宾夺主。 */
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(Brand.brand.copy(alpha = 0.35f)),
            )
        }
    }
}

/**
 * 顶栏上的一枚**胶囊**动作按钮。
 *
 * ★ 形状是用户明确要求做成胶囊的（规范里胶囊本来只留给头像 / 开关 / 状态点）。
 *   两种层级：
 *     `filled = true`  —— 强调色填充，一屏最多一枚（主操作）
 *     `filled = false` —— 只留描边，安静地待在旁边（次操作）
 *
 * ★ 高度 40dp；触摸区靠 `clickable` 自带的 48dp 扩张补足。
 *   如果把它塞进更紧的容器，记得自己确认触摸目标还够 48dp。
 *
 * ★ 强调填充用**深一档**的 `#B0552F` 而不是 `#D97757`：
 *   白字压浅橙只有 3.12:1（不达标），压深橙是 5.02:1 ✓。
 */
@Composable
fun TopBarAction(
    text: String,
    enabled: Boolean = true,
    filled: Boolean = false,
    onClick: () -> Unit,
) {
    val brand = Brand.brand
    val deep = Brand.deep
    val onDeep = Brand.onDeep
    val ink = MaterialTheme.colorScheme.onSurface
    val dim = MaterialTheme.colorScheme.onSurfaceVariant

    val bg = if (enabled && filled) deep else Color.Transparent
    val fg = when {
        !enabled -> dim.copy(alpha = 0.42f)
        /* ★ 填充按钮上的字色**必须**跟着主题走，不能写死白：
           深色主题下的强调色是浅蓝 / 浅粉，白字压上去几乎看不见。
           浅色主题用白、深色主题用近黑 —— 两边都实测过 >= 4.5:1。 */
        filled -> onDeep
        else -> ink
    }

    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .height(40.dp)
            .clip(RoundedCornerShape(Radii.pill.dp))
            .background(bg)
            .then(
                if (filled) Modifier
                else Modifier.border(
                    width = 1.dp,
                    color = if (enabled) brand.copy(alpha = 0.55f) else dim.copy(alpha = 0.22f),
                    shape = RoundedCornerShape(Radii.pill.dp),
                ),
            )
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 16.dp),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            color = fg,
            maxLines = 1,
        )
    }
}

/** 一行「标签 + 值」的小卡片：设置页和同步面板都用它 */
@Composable
fun InfoCard(
    label: String,
    value: String,
    hint: String? = null,
    trailing: @Composable () -> Unit = {},
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(Radii.lg.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(text = label, style = MaterialTheme.typography.bodyMedium)
                if (!hint.isNullOrBlank()) {
                    Text(
                        text = hint,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(
                    text = value,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            trailing()
        }
    }
}

/** 一整屏的加载态（不要一个光秃秃的转圈，配一句人话） */
@Composable
fun LoadingPane(text: String) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
        modifier = Modifier
            .fillMaxWidth()
            .padding(32.dp),
    ) {
        CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 2.5.dp)
        Spacer(Modifier.height(14.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}
