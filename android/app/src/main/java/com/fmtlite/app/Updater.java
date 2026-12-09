package com.fmtlite.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * App updates without sending APK files around: the site publishes android.json
 * ({"versionCode":3,"versionName":"1.3.0","apk":"app/Sodabook.apk"}) next to the web app.
 * When its versionCode is newer than this app, the app asks "Update available", downloads the
 * APK and hands it to Android's installer (same package + same signing key = in-place update,
 * data kept). Android asks once to allow installing from this app, then confirms the update.
 */
final class Updater {
    private static final String ACTION = "com.fmtlite.app.INSTALL_STATUS";
    private static final long CHECK_EVERY = 30 * 60 * 1000L;     // on resume, at most every 30 min
    private static final long SNOOZE = 6 * 60 * 60 * 1000L;      // "Later": ask again after 6 h

    private final Activity act;
    private final SharedPreferences prefs;
    private long lastCheck;
    private boolean busy;
    private JSONObject waitingForPermission;   // user sent to "Install unknown apps" settings

    Updater(Activity act, SharedPreferences prefs) { this.act = act; this.prefs = prefs; }

    /** Call from onResume. */
    void onResume() {
        if (waitingForPermission != null) {
            JSONObject info = waitingForPermission; waitingForPermission = null;
            if (canInstall()) download(info);
            return;
        }
        long now = System.currentTimeMillis();
        if (busy || now - lastCheck < CHECK_EVERY || now < prefs.getLong("update_snooze", 0)) return;
        lastCheck = now;
        new Thread(() -> {
            try {
                JSONObject info = new JSONObject(new String(get(site("android.json?t=" + now)), "UTF-8"));
                if (info.optInt("versionCode", 0) > BuildConfig.VERSION_CODE) act.runOnUiThread(() -> ask(info));
            } catch (Exception ignored) { /* offline or no android.json: try again later */ }
        }).start();
    }

    private void ask(JSONObject info) {
        if (act.isFinishing() || busy) return;
        String name = act.getString(R.string.app_name);
        String notes = info.optString("notes", "");
        new AlertDialog.Builder(act)
            .setTitle("Update available")
            .setMessage(name + " " + info.optString("versionName", "") + " is ready to install."
                + (notes.isEmpty() ? "" : "\n\n" + notes) + "\n\nYour data and login stay as they are.")
            .setPositiveButton("Update", (d, w) -> start(info))
            .setNegativeButton("Later", (d, w) ->
                prefs.edit().putLong("update_snooze", System.currentTimeMillis() + SNOOZE).apply())
            .setCancelable(false)
            .show();
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || act.getPackageManager().canRequestPackageInstalls();
    }

    private void start(JSONObject info) {
        if (canInstall()) { download(info); return; }
        new AlertDialog.Builder(act)
            .setTitle("Allow updates")
            .setMessage("To install the update, allow " + act.getString(R.string.app_name)
                + " to install apps on the next screen, then come back.")
            .setPositiveButton("Open settings", (d, w) -> {
                waitingForPermission = info;
                act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName())));
            })
            .setNegativeButton("Later", null)
            .show();
    }

    private void download(JSONObject info) {
        busy = true;
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(20 * act.getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad / 2, pad, 0);
        TextView label = new TextView(act);
        label.setText("Downloading…");
        ProgressBar bar = new ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        box.addView(label); box.addView(bar);
        AlertDialog dlg = new AlertDialog.Builder(act).setTitle("Updating " + act.getString(R.string.app_name))
            .setView(box).setCancelable(false).show();

        new Thread(() -> {
            PackageInstaller pi = act.getPackageManager().getPackageInstaller();
            int sid = -1;
            try {
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(act.getPackageName());
                sid = pi.createSession(sp);
                try (PackageInstaller.Session s = pi.openSession(sid)) {
                    HttpURLConnection c = open(site(info.optString("apk", "app/Sodabook.apk") + "?v=" + info.optInt("versionCode")));
                    long total = c.getContentLengthLong(), done = 0;
                    try (InputStream in = c.getInputStream(); OutputStream out = s.openWrite("app.apk", 0, total > 0 ? total : -1)) {
                        byte[] buf = new byte[64 * 1024];
                        int n, last = -1;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n); done += n;
                            int p = total > 0 ? (int) (done * 100 / total) : 0;
                            if (p != last) { last = p; act.runOnUiThread(() -> bar.setProgress(p)); }
                        }
                        s.fsync(out);
                    }
                    act.runOnUiThread(() -> label.setText("Installing…"));
                    Context app = act.getApplicationContext();
                    BroadcastReceiver rcv = new BroadcastReceiver() {
                        @Override public void onReceive(Context ctx, Intent i) { onStatus(i, dlg, this); }
                    };
                    IntentFilter f = new IntentFilter(ACTION);
                    if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(rcv, f, Context.RECEIVER_NOT_EXPORTED);
                    else app.registerReceiver(rcv, f);
                    Intent cb = new Intent(ACTION).setPackage(act.getPackageName());
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getBroadcast(app, sid, cb, flags).getIntentSender());
                }
            } catch (Exception e) {
                if (sid >= 0) try { pi.abandonSession(sid); } catch (Exception ignored) { }
                act.runOnUiThread(() -> { dlg.dismiss(); busy = false; toast("Update failed — check your internet and try again"); });
            }
        }).start();
    }

    private void onStatus(Intent i, AlertDialog dlg, BroadcastReceiver self) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(confirm); }
            return;   // the installer calls back again with the result
        }
        try { act.getApplicationContext().unregisterReceiver(self); } catch (Exception ignored) { }
        act.runOnUiThread(() -> {
            if (dlg.isShowing()) dlg.dismiss();
            busy = false;
            // on success Android replaces and restarts nothing — the new app opens from the launcher
            if (st != PackageInstaller.STATUS_SUCCESS) toast("Update not installed");
        });
    }

    // ---- http -------------------------------------------------------------------------------

    private static String site(String path) {
        String s = BuildConfig.SITE_URL;
        return (s.endsWith("/") ? s : s + "/") + path;
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        return c;
    }

    private static byte[] get(String url) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toByteArray();
        }
    }

    private void toast(String m) { Toast.makeText(act, m, Toast.LENGTH_LONG).show(); }
}
