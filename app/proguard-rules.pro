# Keep WebView JavascriptInterface methods
-keepclassmembers class com.oilempire.ai.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
