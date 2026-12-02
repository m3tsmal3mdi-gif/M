package app.masaa;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.OutputStream;
import java.lang.reflect.Method;

/** Shows the app (assets/index.html) full screen. It never loads anything from the internet. */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;
    private WebView web;
    private ValueCallback<Uri[]> pickCallback;
    private String pendingSave;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        barColors(0xff13244a);

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return !url.startsWith("file:///android_asset/");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, null), PICK_FILE);
                } catch (Exception e) {
                    pickCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "MasaaAndroid");

        if (saved != null) web.restoreState(saved);
        else web.loadUrl("file:///android_asset/index.html");
        setContentView(web);
    }

    /** Status and navigation bars in the app's navy (Android 5 and later). */
    private void barColors(int c) {
        try {
            Window w = getWindow();
            Method m = w.getClass().getMethod("setStatusBarColor", int.class);
            m.invoke(w, c);
            m = w.getClass().getMethod("setNavigationBarColor", int.class);
            m.invoke(w, c);
        } catch (Exception ignored) {
        }
    }

    public class Bridge {
        @JavascriptInterface
        public void saveFile(final String name, final String data) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingSave = data;
                    Intent i = new Intent("android.intent.action.CREATE_DOCUMENT");
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/json");
                    i.putExtra("android.intent.extra.TITLE", name);
                    try {
                        startActivityForResult(i, SAVE_FILE);
                    } catch (Exception e) {
                        pendingSave = null;
                        web.loadUrl("javascript:window.masaaSaved&&masaaSaved(false)");
                    }
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        Uri uri = (res == RESULT_OK && data != null) ? data.getData() : null;
        if (req == PICK_FILE) {
            if (pickCallback != null) pickCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pickCallback = null;
        } else if (req == SAVE_FILE) {
            boolean ok = false;
            if (uri != null && pendingSave != null) {
                try {
                    OutputStream out = getContentResolver().openOutputStream(uri);
                    out.write(pendingSave.getBytes("UTF-8"));
                    out.close();
                    ok = true;
                } catch (Exception ignored) {
                }
            }
            pendingSave = null;
            if (uri != null) web.loadUrl("javascript:window.masaaSaved&&masaaSaved(" + ok + ")");
        }
    }

    /** Back closes an open window inside the app first; otherwise it leaves the app as usual. */
    @Override
    public void onBackPressed() {
        try {
            Method m = WebView.class.getMethod("evaluateJavascript", String.class, ValueCallback.class);
            m.invoke(web, "(function(){var d=document.querySelector('dialog[open]');if(d){d.close();return 1}return 0})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String r) {
                        if (!"1".equals(r)) MainActivity.super.onBackPressed();
                    }
                });
        } catch (Exception e) {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }
}
