package com.oilempire.ai

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var exitDialog: AlertDialog? = null

    companion object {
        private const val ENTRY_URL = "file:///android_asset/www/index.html"
        private const val ASSET_PREFIX = "file:///android_asset/"
        private const val BG_COLOR_HEX = "#0B0F17"
        private const val PREFS_NAME = "oil_empire_save"
        private const val KEY_SAVE_DATA = "save_data"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureFullscreenWindow()

        val bgColor = Color.parseColor(BG_COLOR_HEX)
        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(bgColor)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = createConfiguredWebView(bgColor)
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        setContentView(rootContainer)
        applyImmersiveMode()
        setupBackNavigation()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(ENTRY_URL)
        }
    }

    private fun configureFullscreenWindow() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
    }

    private fun applyImmersiveMode() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(bgColor: Int): WebView {
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        return WebView(this).apply {
            setBackgroundColor(bgColor)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isHorizontalScrollBarEnabled = false
            isVerticalScrollBarEnabled = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                allowContentAccess = true
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = true
                @Suppress("DEPRECATION")
                allowUniversalAccessFromFileURLs = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val urlString = uri.toString()
                    if (urlString.startsWith(ASSET_PREFIX)) {
                        return false
                    }
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        runCatching {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                        }
                    }
                    return true
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    view?.reload()
                    return true
                }
            }

            addJavascriptInterface(AndroidBridge(applicationContext), "AndroidBridge")
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    webView.evaluateJavascript(
                        "(function(){ if (typeof window.onAndroidBack === 'function') { return window.onAndroidBack() === true ? 'handled' : 'unhandled'; } return 'unhandled'; })();"
                    ) { result ->
                        val cleaned = result?.trim('"')
                        if (cleaned == "handled") {
                            return@evaluateJavascript
                        }
                        if (webView.canGoBack()) {
                            webView.goBack()
                        } else {
                            showExitConfirmationDialog()
                        }
                    }
                }
            }
        )
    }

    private fun showExitConfirmationDialog() {
        if (isFinishing || isDestroyed) return
        if (exitDialog?.isShowing == true) return

        exitDialog = AlertDialog.Builder(this)
            .setTitle("خروج من اللعبة | Exit Game")
            .setMessage("هل تريد إغلاق إمبراطورية النفط AI؟\nDo you want to exit Oil Empire AI?")
            .setPositiveButton("خروج | Exit") { _, _ ->
                finish()
            }
            .setNegativeButton("إلغاء | Cancel") { dialog, _ ->
                dialog.dismiss()
            }
            .setOnDismissListener {
                applyImmersiveMode()
            }
            .show()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveMode()
        }
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        applyImmersiveMode()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        exitDialog?.dismiss()
        exitDialog = null
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.removeJavascriptInterface("AndroidBridge")
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }

    class AndroidBridge(private val appContext: Context) {

        private val prefs by lazy {
            appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        }

        @JavascriptInterface
        fun saveGame(json: String?) {
            if (json == null) return
            prefs.edit().putString(KEY_SAVE_DATA, json).apply()
        }

        @JavascriptInterface
        fun loadGame(): String {
            return prefs.getString(KEY_SAVE_DATA, "") ?: ""
        }

        @JavascriptInterface
        fun vibrate(ms: Long) {
            val durationMs = ms.coerceIn(1L, 2000L)
            runCatching {
                val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val manager = appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)
                        as? VibratorManager
                    manager?.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    appContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                }

                if (vibrator?.hasVibrator() == true) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(
                            VibrationEffect.createOneShot(
                                durationMs,
                                VibrationEffect.DEFAULT_AMPLITUDE
                            )
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        vibrator.vibrate(durationMs)
                    }
                }
            }
        }

        @JavascriptInterface
        fun getAppVersion(): String {
            return BuildConfig.VERSION_NAME
        }
    }
}
