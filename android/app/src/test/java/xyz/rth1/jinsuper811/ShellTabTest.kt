package xyz.rth1.jinsuper811

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import xyz.rth1.jinsuper811.ui.Tab

/**
 * ShellTabTest —— 底栏四项 + 桌面图标落在哪一项
 * ===========================================================
 * 用户 2026-10-16 定的形态：底栏 `作业 / 班级 / 百宝箱 / 我的`，
 * 前三项是站点页面、第四项是壳层页面。桌面图标两枚：
 *   BoxAlias（班级百宝箱）→ mode=box，HomeworkAlias（看作业）→ mode=homework。
 *
 * ★ 为什么这些映射值得钉死：
 *   它们是**跨文件的约定** —— `AndroidManifest.xml` 里的 `jsd.mode` 字符串、
 *   `ui/Shell.kt` 里 Tab 的 id、以及每个 tab 打开哪个网址，分散在三个地方。
 *   任何一处改了、另一处忘了，表现就是「点桌面图标进的不是那个页面」，
 *   而且**不会报错**，只会静静地去错地方。
 */
class ShellTabTest {

    @Test
    fun bottom_nav_has_exactly_four_tabs_in_order() {
        assertEquals(
            listOf("homework", "class", "box", "mine"),
            Tab.entries.map { it.id },
        )
    }

    @Test
    fun first_three_are_site_pages_and_mine_is_not() {
        assertTrue(Tab.HOMEWORK.isSite)
        assertTrue(Tab.CLASS.isSite)
        assertTrue(Tab.BOX.isSite)
        assertFalse("「我的」是壳层页面，不走 WebView", Tab.MINE.isSite)
    }

    @Test
    fun site_tabs_open_the_paths_the_user_specified() {
        assertEquals("/class/homework.html", Tab.HOMEWORK.path)
        assertEquals("/class/index.html", Tab.CLASS.path)
        assertEquals("/index.html", Tab.BOX.path)
    }

    @Test
    fun alias_modes_resolve_to_the_right_tab() {
        /* manifest 里那两个 jsd.mode 的值 */
        assertEquals(Tab.BOX, Tab.of("box"))
        assertEquals(Tab.HOMEWORK, Tab.of("homework"))
    }

    @Test
    fun unknown_mode_falls_back_to_box_not_mine() {
        /* ★ 兜底必须是「百宝箱」—— 零风险的整站首页。
           绝不能兜到「我的」（那是个账号/设置页，不是同学想看的），
           也不能兜到「作业」（万一哪天作业页挂了，默认入口就跟着挂）。 */
        assertEquals(Tab.BOX, Tab.of(null))
        assertEquals(Tab.BOX, Tab.of(""))
        assertEquals(Tab.BOX, Tab.of("view"))
        assertEquals(Tab.BOX, Tab.of("something-else"))
    }

    /* ═══════════════ 账号 ═══════════════ */

    @Test
    fun gender_parses_only_the_two_known_values() {
        assertEquals(AccountStore.Gender.MALE, AccountStore.Gender.of("male"))
        assertEquals(AccountStore.Gender.FEMALE, AccountStore.Gender.of("female"))
        /* 空 / 认不出的值一律是「没填」—— 主题就退回默认的蓝色 */
        assertEquals(AccountStore.Gender.UNSET, AccountStore.Gender.of(null))
        assertEquals(AccountStore.Gender.UNSET, AccountStore.Gender.of(""))
        assertEquals(AccountStore.Gender.UNSET, AccountStore.Gender.of("其它"))
    }

    @Test
    fun gender_ids_are_the_strings_that_get_written_to_disk() {
        /* 这两个字符串一旦改了，老用户存在 SharedPreferences 里的性别就认不出来了
           （主题会突然变回默认蓝）。所以钉住。 */
        assertEquals("male", AccountStore.Gender.MALE.id)
        assertEquals("female", AccountStore.Gender.FEMALE.id)
        assertEquals("", AccountStore.Gender.UNSET.id)
    }
}
