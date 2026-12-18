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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import xyz.rth1.jinsuper811.AccountStore
import xyz.rth1.jinsuper811.R

/**
 * Onboarding.kt —— 首次启动的「个性化使用体验」
 * ===========================================================
 * 用户 2026-10-16 的要求：
 *   · 首次打开弹一次，标题就叫「个性化使用体验」；
 *   · **允许跳过**（第 3 个选项）—— 不填也能正常看作业；
 *   · 只收两样东西：姓名 + 性别，别的一律不要。
 *
 * ★ 为什么允许跳过：
 *   这是给同班同学用的工具，不是注册系统。第一次打开就被表单拦住，
 *   同学会直接卸载。跳过之后用默认主题（蓝色，和桌面图标一致），
 *   欢迎语不显示 —— 功能一个都不少。
 *
 * ★ 为什么性别只有两个选项、没有「不愿透露」：
 *   用户明确说了「只需要输入男/女」。不想要这份「个性化」的同学走「以后再说」，
 *   那条路已经覆盖了「我不想填」的需求，再加一个选项只会让弹窗更复杂。
 *   （真要加，加在跳过的语义里，别再加一个按钮。）
 */
@Composable
fun OnboardingDialog(
    onDone: (name: String, gender: AccountStore.Gender) -> Unit,
    onSkip: () -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var gender by remember { mutableStateOf(AccountStore.Gender.UNSET) }

    Dialog(onDismissRequest = onSkip) {
        Surface(
            shape = RoundedCornerShape(Radii.xl.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(22.dp)) {
                Text(
                    text = androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_title),
                    style = MaterialTheme.typography.titleLarge,
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_lead),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                Spacer(Modifier.height(18.dp))
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it.take(24) },
                    label = { Text(androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_name)) },
                    singleLine = true,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                        imeAction = ImeAction.Done,
                    ),
                    shape = RoundedCornerShape(Radii.md.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(Modifier.height(16.dp))
                Text(
                    text = androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_gender),
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GenderChip(
                        text = androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_male),
                        selected = gender == AccountStore.Gender.MALE,
                        onClick = { gender = AccountStore.Gender.MALE },
                    )
                    GenderChip(
                        text = androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_female),
                        selected = gender == AccountStore.Gender.FEMALE,
                        onClick = { gender = AccountStore.Gender.FEMALE },
                    )
                }

                Spacer(Modifier.height(22.dp))
                Button(
                    onClick = { onDone(name, gender) },
                    enabled = name.isNotBlank() || gender != AccountStore.Gender.UNSET,
                    shape = RoundedCornerShape(Radii.md.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                ) { Text(androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_save)) }

                Spacer(Modifier.height(4.dp))
                TextButton(
                    onClick = onSkip,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                ) { Text(androidx.compose.ui.platform.LocalContext.current.getString(R.string.onb_later)) }
            }
        }
    }
}

/** 性别选项：胶囊形（规范里胶囊留给开关 / 标签，这里是「二选一开关」的语义） */
@Composable
private fun GenderChip(text: String, selected: Boolean, onClick: () -> Unit) {
    val brand = Brand.brand
    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .height(44.dp)
            .clip(RoundedCornerShape(Radii.pill.dp))
            .background(if (selected) brand else Color.Transparent)
            .then(
                if (selected) Modifier
                else Modifier.border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(Radii.pill.dp)),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 22.dp),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            color = if (selected) Brand.onDeep else MaterialTheme.colorScheme.onSurface,
        )
    }
}

/** 顶栏右侧那枚「欢迎 XXX」小标签（没填名字就不显示） */
@Composable
fun WelcomeChip(name: String) {
    if (name.isBlank()) return
    val brand = Brand.brand
    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .clip(RoundedCornerShape(Radii.sm.dp))
            .background(brand.copy(alpha = 0.14f))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) {
        Text(
            text = name,
            style = MaterialTheme.typography.labelSmall,
            color = brand,
            maxLines = 1,
        )
    }
}
