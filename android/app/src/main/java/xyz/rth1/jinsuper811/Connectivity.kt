package xyz.rth1.jinsuper811

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue

/**
 * Connectivity.kt —— 「现在有没有网」+ 离线缓存策略
 * ===========================================================
 * 用户 2026-10-16 的要求：「把每次联网缓存下来，断网读缓存的本地」。
 *
 * ★ 为什么不去自己写一个 HTTP 缓存层（`shouldInterceptRequest` 全接管）：
 *   那等于把 Chromium 的网络栈搬一遍 —— 重定向、Cookie、gzip、Range、
 *   缓存语义全得自己处理，任何一条漏了都会让站点当场坏掉。风险极高、收益为零：
 *   **WebView 本身就有 HTTP 缓存**，联机时它已经把内容缓存下来了。
 *
 * ★ 那为什么光靠默认值不够：
 *   站点返回的缓存头是 `cache-control: private, max-age=1`（HTML 页面）——
 *   1 秒就过期。默认的 `LOAD_DEFAULT` 在过期后**会去重新验证**，
 *   断网时这次验证失败，页面就白屏了（哪怕内容明明还在缓存里）。
 *
 * ★ 所以做法是**按联网状态切缓存模式**：
 *     有网 → `LOAD_DEFAULT`            正常拿最新内容，同时自动进缓存
 *     断网 → `LOAD_CACHE_ELSE_NETWORK` 不验证、直接用缓存里那份
 *
 *   这正好就是「联网缓存、断网读缓存」，而且一个字节的网络代码都不用自己写。
 *
 * 另：断网时如果缓存里也没有那一页，加载会失败 → `SiteWebScreen` 的回落链
 * 继续走到最后一级（随包离线副本）。三层兜底叠在一起，同学感觉不到差别。
 */
object Connectivity {

    /**
     * 当前是否在线。
     * 判据取 `NET_CAPABILITY_INTERNET` + `NET_CAPABILITY_VALIDATED` —— 只看
     * 「连上了 WiFi」不够：连上一个没有出口的 WiFi（学校很常见）同样是断网。
     */
    fun isOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return true                      /* 拿不到服务就当作有网，别把缓存模式误钉死 */
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    /** 对应的 WebView 缓存模式 */
    fun cacheModeFor(online: Boolean): Int =
        if (online) android.webkit.WebSettings.LOAD_DEFAULT
        else android.webkit.WebSettings.LOAD_CACHE_ELSE_NETWORK
}

/**
 * Compose 里订阅「有没有网」。
 *
 * ★ 用 `registerDefaultNetworkCallback`（API 24+，正好是我们的 minSdk）而不是
 *   轮询：轮询要么费电要么反应慢，而网络切换恰恰是「越快知道越好」的事。
 * ★ `onLost` 也要处理 —— 不然从 WiFi 掉到断网时界面还以为有网，
 *   继续用 `LOAD_DEFAULT` 去验证，结果就是白屏。
 */
@Composable
fun rememberIsOnline(): State<Boolean> {
    val context = androidx.compose.ui.platform.LocalContext.current
    /* ★ 这里必须**留着 MutableState 本体**再返回它。
       写成 `var online by remember { mutableStateOf(…) }` 然后返回
       `derivedStateOf { online }` 会把初始值钉死 —— 回调里改的是那个局部
       delegate，外面拿到的快照永远是 false，缓存模式就再也不会切了。 */
    val state = remember { mutableStateOf(Connectivity.isOnline(context)) }

    DisposableEffect(context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        if (cm == null) {
            onDispose { }
        } else {
            val cb = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    state.value = Connectivity.isOnline(context)
                }

                override fun onLost(network: Network) {
                    state.value = Connectivity.isOnline(context)
                }

                override fun onCapabilitiesChanged(
                    network: Network,
                    caps: NetworkCapabilities,
                ) {
                    state.value = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                }
            }
            runCatching { cm.registerDefaultNetworkCallback(cb) }
            onDispose { runCatching { cm.unregisterNetworkCallback(cb) } }
        }
    }
    return state
}
