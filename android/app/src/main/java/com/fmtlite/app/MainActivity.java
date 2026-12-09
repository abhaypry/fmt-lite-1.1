package com.fmtlite.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Sodabook for Android: the Sodabook website (same pages, same server, same data) in a
 * full-screen WebView, plus what a browser gives the site and a bare WebView does not —
 * confirm boxes, file pickers (Restore / Import), saving backups to Downloads, printing reports,
 * and the Back key (closes the open dialog or window, like Esc).
 */
public class MainActivity extends Activity {

    private static final String SITE = BuildConfig.SITE_URL;
    private static final String OFFLINE = "file:///android_asset/offline.html";
    private static final int REQ_FILE = 1;
    private static final int REQ_STORAGE = 2;

    private WebView web;
    private View topBg, botBg;          // behind the status bar / navigation bar, coloured by the page
    private ProgressBar bar;
    private ValueCallback<Uri[]> fileCallback;
    private long lastBack;
    private boolean clearHistoryOnLoad;
    private PendingSave pendingSave;   // waiting for storage permission (Android 8/9)
    private String restoreSession;     // sessionStorage to put back after Android killed the app
    private SharedPreferences prefs;
    private Updater updater;           // app updates from the site's android.json

    private static final class PendingSave {
        final String name, mime; final byte[] data;
        PendingSave(String n, String m, byte[] d) { name = n; mime = m; data = d; }
    }

    // Runs in every page of the site after it loads: routes blob downloads, print and the
    // site's own <a download> links to the app.
    private static final String BRIDGE_JS =
        "(function(){if(window.__fmtAndroid)return;window.__fmtAndroid=1;" +
        "var blobs={},oc=URL.createObjectURL,orv=URL.revokeObjectURL;" +
        "URL.createObjectURL=function(o){var u=oc.call(URL,o);if(o instanceof Blob)blobs[u]=o;return u;};" +
        // the site revokes the URL right after click(); keep the blob a while so we can still read it
        "URL.revokeObjectURL=function(u){setTimeout(function(){delete blobs[u];orv.call(URL,u);},60000);};" +
        "function save(a){var h=a.href||'';var b=blobs[h];" +
        " if(b){var r=new FileReader();r.onload=function(){var s=r.result;" +
        "  FMTAndroid.saveFile(a.download||'download',b.type||'application/octet-stream',s.substring(s.indexOf(',')+1));};" +
        "  r.readAsDataURL(b);return true;}" +
        " if(h.indexOf('data:')==0){var c=h.indexOf(',');var meta=h.substring(5,c);" +
        "  var b64=meta.indexOf(';base64')>=0;var mime=meta.split(';')[0]||'application/octet-stream';" +
        "  var d=h.substring(c+1);FMTAndroid.saveFile(a.download||'download',mime,b64?d:btoa(unescape(decodeURIComponent(d))));return true;}" +
        " return false;}" +
        "var ck=HTMLAnchorElement.prototype.click;" +
        "HTMLAnchorElement.prototype.click=function(){if((this.hasAttribute('download')||/^(blob|data):/.test(this.href||''))&&save(this))return;return ck.call(this);};" +
        "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');" +
        " if(a&&/^(blob|data):/.test(a.href)&&save(a)){e.preventDefault();e.stopPropagation();}},true);" +
        "window.print=function(){FMTAndroid.print(document.title||'Sodabook');};" +
        // mirror sessionStorage (login + company) to the app, so it survives Android killing the
        // app in the background (e.g. behind the print or file screen)
        "function keep(){try{FMTAndroid.keep(JSON.stringify(sessionStorage));}catch(e){}}" +
        "['setItem','removeItem','clear'].forEach(function(m){var f=Storage.prototype[m];" +
        " Storage.prototype[m]=function(){var r=f.apply(this,arguments);if(this===sessionStorage)keep();return r;};});" +
        "keep();" +
        "})();";

    // Back key, as on the desktop: a dialog / pick list open -> Esc; else the window in front
    // -> close it (its x button, Ctrl+F4); else nothing open -> 'none' (press again to exit).
    private static final String BACK_JS =
        "(function(){var o=document.querySelectorAll('.overlay,.viewer');" +
        "if(o.length){var top=o[o.length-1];var t=document.activeElement;" +
        " if(!t||!top.contains(t))t=top.querySelector('button,input,select,textarea')||top;" +
        " t.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true}));" +
        " return 'esc';}" +
        "if(typeof window.fmtBack==='function')return window.fmtBack();" +   // phone layout: screen -> menu -> Home
        "var x=document.querySelector('.tabs .tab.active .x');if(x){x.click();return 'tab';}" +
        "return 'none';})()";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("fmt", MODE_PRIVATE);
        updater = new Updater(this, prefs);
        // fresh start = fresh login, as a new browser tab; a restart after Android killed the
        // app in the background picks up where it was
        if (state == null) prefs.edit().remove("session").apply();
        else restoreSession = prefs.getString("session", null);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bar));
        topBg = new View(this); topBg.setBackgroundColor(getColor(R.color.bar));
        botBg = new View(this); botBg.setBackgroundColor(getColor(R.color.bar));
        root.addView(topBg, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.TOP));
        root.addView(botBg, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.parseColor("#FFD54F")));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        root.addView(bar, lp);
        setContentView(root);
        applyInsets(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // sessionStorage (login) + localStorage (theme)
        s.setDatabaseEnabled(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportZoom(true);                    // pinch-zoom the desktop-style screens
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);                        // ignore system font size: keep the site's layout exact
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " SodabookAndroid/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "FMTAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (isSite(u) || OFFLINE.equals(u.toString())) return false;
                openOutside(u);
                return true;
            }
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                bar.setVisibility(View.VISIBLE);
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                bar.setVisibility(View.GONE);
                if (url != null && url.startsWith("http")) {
                    if (restoreSession != null) {
                        String js = "(function(){var o=JSON.parse(" + JSONObject.quote(restoreSession) + ");" +
                            "if(sessionStorage.getItem('fmt_user')||!o.fmt_user)return 0;" +
                            "for(var k in o)sessionStorage.setItem(k,o[k]);location.reload();return 1;})()";
                        restoreSession = null;
                        v.evaluateJavascript(js, null);
                    }
                    v.evaluateJavascript(BRIDGE_JS, null);
                }
                if (clearHistoryOnLoad && url != null && url.startsWith("http")) { v.clearHistory(); clearHistoryOnLoad = false; }
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                // only the page itself failing (no internet) — API errors are shown by the site
                if (req.isForMainFrame()) v.loadUrl(OFFLINE);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int p) { bar.setProgress(p); }

            // alert() / confirm(): same boxes, titled Sodabook instead of "The page at ... says"
            @Override
            public boolean onJsAlert(WebView v, String url, String msg, JsResult res) {
                new AlertDialog.Builder(MainActivity.this).setTitle(R.string.app_name).setMessage(msg)
                    .setPositiveButton(android.R.string.ok, (d, w) -> res.confirm())
                    .setOnCancelListener(d -> res.confirm()).show();
                return true;
            }
            @Override
            public boolean onJsConfirm(WebView v, String url, String msg, JsResult res) {
                new AlertDialog.Builder(MainActivity.this).setTitle(R.string.app_name).setMessage(msg)
                    .setPositiveButton(android.R.string.ok, (d, w) -> res.confirm())
                    .setNegativeButton(android.R.string.cancel, (d, w) -> res.cancel())
                    .setOnCancelListener(d -> res.cancel()).show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");   // .json / .csv mime types vary by phone; the site checks the file itself
                try {
                    startActivityForResult(Intent.createChooser(i, "Choose file"), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    toast("No file picker on this phone");
                    return false;
                }
                return true;
            }
        });

        // plain http(s) downloads (blob/data ones go through the bridge)
        web.setDownloadListener((url, ua, disp, mime, len) -> {
            if (!url.startsWith("http")) return;
            try {
                String name = URLUtil.guessFileName(url, disp, mime);
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setMimeType(mime);
                r.addRequestHeader("User-Agent", ua);
                String ck = CookieManager.getInstance().getCookie(url);
                if (ck != null) r.addRequestHeader("Cookie", ck);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                toast("Downloading " + name);
            } catch (Exception e) { openOutside(Uri.parse(url)); }
        });

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        if (state != null) web.restoreState(state);
        else {
            Uri link = getIntent() != null ? getIntent().getData() : null;
            web.loadUrl(link != null && isSite(link) ? link.toString() : SITE);
        }
    }

    // ---- back key -------------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { handleBack(); }   // Android 12 and older

    private void handleBack() {
        String url = web.getUrl();
        if (url == null || !url.startsWith("http")) {    // offline page
            if (web.canGoBack()) { web.goBack(); return; }
            exitOrWarn(); return;
        }
        web.evaluateJavascript(BACK_JS, r -> {
            if (r != null && r.contains("none")) exitOrWarn();
        });
    }

    private void exitOrWarn() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) { finish(); return; }
        lastBack = now;
        toast("Press back again to exit");
    }

    // ---- links ----------------------------------------------------------------------------

    private static boolean isSite(Uri u) {
        Uri site = Uri.parse(SITE);
        return site.getScheme().equals(u.getScheme()) && site.getHost().equals(u.getHost())
            && site.getPort() == u.getPort()
            && u.getPath() != null && u.getPath().startsWith(site.getPath().replaceAll("/$", ""));
    }

    private void openOutside(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
        catch (ActivityNotFoundException e) { toast("No app can open this link"); }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri link = intent.getData();
        if (link != null && isSite(link)) web.loadUrl(link.toString());
    }

    // ---- JS bridge ------------------------------------------------------------------------

    private final class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            byte[] data;
            try { data = Base64.decode(base64, Base64.DEFAULT); }
            catch (Exception e) { runOnUiThread(() -> toast("Could not save file")); return; }
            String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
            runOnUiThread(() -> save(safe, mime, data));
        }

        @JavascriptInterface
        public void print(String title) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                String job = (title == null || title.isEmpty() ? "Sodabook" : title);
                pm.print(job, web.createPrintDocumentAdapter(job),
                    new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            });
        }

        @JavascriptInterface
        public void setBars(String top, String bottom) {
            try {
                int t = Color.parseColor(top.trim()), b = Color.parseColor(bottom.trim());
                runOnUiThread(() -> setBarColors(t, b));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void keep(String sessionJson) {
            prefs.edit().putString("session", sessionJson).commit();
        }

        @JavascriptInterface
        public void retry() {
            runOnUiThread(() -> { clearHistoryOnLoad = true; web.loadUrl(SITE); });
        }
    }

    private void save(String name, String mime, byte[] data) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                cv.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri == null) throw new Exception("no uri");
                try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(data); }
                cv.clear();
                cv.put(MediaStore.Downloads.IS_PENDING, 0);
                getContentResolver().update(uri, cv, null, null);
            } else {
                if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    pendingSave = new PendingSave(name, mime, data);
                    requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
                    return;
                }
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                try (FileOutputStream o = new FileOutputStream(new File(dir, name))) { o.write(data); }
            }
            toast("Saved to Downloads: " + name);
        } catch (Exception e) {
            toast("Could not save " + name);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_STORAGE && pendingSave != null) {
            PendingSave p = pendingSave; pendingSave = null;
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) save(p.name, p.mime, p.data);
            else toast("Storage permission needed to save " + p.name);
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        }
    }

    // ---- lifecycle / layout ---------------------------------------------------------------

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); updater.onResume(); }

    @Override
    protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.stopLoading();
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }

    /** Draw below the status bar and above the navigation bar / keyboard (edge-to-edge on Android 15+). */
    @SuppressWarnings("deprecation")
    private void applyInsets(View root) {
        setBarColors(getColor(R.color.bar), getColor(R.color.bar));
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                l = i.left; t = i.top; r = i.right; b = i.bottom;
            } else {
                l = ins.getSystemWindowInsetLeft(); t = ins.getSystemWindowInsetTop();
                r = ins.getSystemWindowInsetRight(); b = ins.getSystemWindowInsetBottom();
            }
            topBg.getLayoutParams().height = t; topBg.requestLayout();
            botBg.getLayoutParams().height = b; botBg.requestLayout();
            FrameLayout.LayoutParams wl = (FrameLayout.LayoutParams) web.getLayoutParams();
            wl.setMargins(l, t, r, b); web.setLayoutParams(wl);
            FrameLayout.LayoutParams pl = (FrameLayout.LayoutParams) bar.getLayoutParams();
            pl.setMargins(l, t, r, 0); bar.setLayoutParams(pl);
            return ins;
        });
    }

    /** Status bar / navigation bar colours, with dark or light icons to suit each. */
    @SuppressWarnings("deprecation")
    private void setBarColors(int top, int bottom) {
        topBg.setBackgroundColor(top);
        botBg.setBackgroundColor(bottom);
        boolean lightTop = luminance(top) > 0.6, lightBottom = luminance(bottom) > 0.6;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(
                (lightTop ? WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS : 0) | (lightBottom ? WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS : 0),
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            getWindow().setStatusBarColor(top);
            getWindow().setNavigationBarColor(bottom);
            int f = getWindow().getDecorView().getSystemUiVisibility();
            f = lightTop ? f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            f = lightBottom ? f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(f);
        }
    }

    private static double luminance(int c) {
        return (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_SHORT).show(); }
}
