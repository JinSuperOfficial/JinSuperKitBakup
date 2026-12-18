package xyz.rth1.jinsuper811

import android.content.Context

/**
 * AccountStore.kt —— 本机账号（姓名 + 性别）
 * ===========================================================
 * 这是**纯本机**的东西，不联网、不上传、不进同步收件箱，也不写进作业数据。
 * 用户 2026-10-16 的要求原话：「本地账号，只需要输入男/女与姓名」。
 *
 * 它只服务两件事：
 *   1. **主题** —— 男蓝女粉（`ui/Theme.kt` 按性别挑配色）；
 *   2. **欢迎语** —— 进主界面时显示「欢迎 {姓名}」。
 *
 * ★ 为什么不做密码 / 头像 / 邮箱等等：
 *   用户明确说过「不需要其他」。这是给同班同学用的，**多填一个字段就多一分劝退**。
 *   真要加字段，先问清楚——别顺手把「账号」做成一个注册系统。
 *
 * ★ 为什么用户可以跳过：
 *   填了才有主题和欢迎语，不填也能正常看作业（默认蓝色主题、欢迎语不显示）。
 *   强制填写会在第一次打开就拦住同学，得不偿失。
 *
 * 存储：`SharedPreferences`（和应用同生命周期，卸载即清）。**不备份**敏感信息 ——
 * 这里只有姓名和性别，跟着系统备份走也无所谓（`backup_rules.xml` 没排除它）。
 */
class AccountStore(context: Context) {

    /** 性别。取值会和 `Theme` 的配色选择一一对应；`UNSET` = 用户跳过了。 */
    enum class Gender(val id: String) {
        UNSET(""),
        MALE("male"),
        FEMALE("female");

        companion object {
            fun of(id: String?): Gender = entries.firstOrNull { it.id == id } ?: UNSET
        }
    }

    companion object {
        private const val FILE = "jinsuper811.account"
        private const val K_NAME = "name"
        private const val K_GENDER = "gender"
    }

    private val sp = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** 姓名。没填过 / 跳过 = 空串。 */
    var name: String
        get() = sp.getString(K_NAME, "").orEmpty()
        set(value) {
            /* 去掉首尾空白：同学手输时很容易带个空格，显示成「欢迎 小明 」不好看。
               上限 24 字 —— 不是防攻击，是防止有人贴一整段进来把顶栏挤爆。 */
            val clean = value.trim().take(24)
            sp.edit().putString(K_NAME, clean).apply()
        }

    var gender: Gender
        get() = Gender.of(sp.getString(K_GENDER, null))
        set(value) = sp.edit().putString(K_GENDER, value.id).apply()

    /** 填过性别或姓名就算「已经设置过」——主界面据此决定要不要显示欢迎语 */
    val hasProfile: Boolean get() = name.isNotBlank() || gender != Gender.UNSET

    /** 首次启动要不要弹「个性化使用体验」。弹过一次（无论填还是跳过）就不再弹。 */
    var askedOnboarding: Boolean
        get() = sp.getBoolean("askedOnboarding", false)
        set(value) = sp.edit().putBoolean("askedOnboarding", value).apply()

    /** 一次性存下这两项（弹窗里点「就这样」时调） */
    fun save(name: String, gender: Gender) {
        this.name = name
        this.gender = gender
        askedOnboarding = true
    }

    /** 跳过：标记问过了，但不写姓名性别（保持默认蓝色主题、不显示欢迎语） */
    fun skip() {
        askedOnboarding = true
    }

    /** 清空账号（设置页里的「清除」用） */
    fun clear() {
        sp.edit().clear().apply()
    }
}
