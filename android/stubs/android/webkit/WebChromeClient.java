package android.webkit;
/* Compile-time stand-in for the parts added after Android 4.1; the real class is on the phone. Not packaged. */
public class WebChromeClient {
    public static abstract class FileChooserParams {}
    public boolean onShowFileChooser(WebView v, ValueCallback<android.net.Uri[]> cb, FileChooserParams p) { return false; }
}
