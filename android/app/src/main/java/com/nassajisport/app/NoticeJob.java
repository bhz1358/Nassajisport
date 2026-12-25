package com.nassajisport.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.webkit.CookieManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Notifications from the site's panel ("ticket sales have started", "the match moved to
 * Sunday"). The site is asked every 15 minutes or so (Android decides exactly when) for
 * messages newer than the last one shown; no Google or other outside service is involved,
 * so it works wherever the site itself opens. While Nassaji plays, the site's answer says to
 * come back sooner ("next", in seconds), so goals arrive within a few minutes.
 */
public class NoticeJob extends JobService {
    private static final int JOB_ID = 1;
    private static final int SOON_ID = 2;
    private static final String CHANNEL = "notices";
    private static final String PREFS = "notices";
    private static final String LAST = "last";

    /** Called whenever the app opens; keeps the existing schedule if there is one. */
    public static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB_ID) return;
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, NoticeJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build();
        js.schedule(job);
    }

    /** One extra look after so many seconds (match time); a newer one replaces it. */
    private static void soon(Context c, long seconds) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        long ms = Math.max(60, Math.min(seconds, 900)) * 1000L;
        js.schedule(new JobInfo.Builder(SOON_ID, new ComponentName(c, NoticeJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setMinimumLatency(ms)
                .setOverrideDeadline(ms + 60_000L)
                .build());
    }

    private volatile Thread worker;

    @Override
    public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            long next = 0;
            try {
                next = check(this);
            } catch (Exception ignored) {
                // No connection or a bad answer: try again next time.
            }
            jobFinished(params, false);
            // After jobFinished: scheduling a job's own id while it runs would stop it.
            if (next > 0) soon(getApplicationContext(), next);
        });
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return true;
    }

    /** Fetches and shows new messages; returns after how many seconds to look again (0: as usual). The first time, it only learns the newest id. */
    static synchronized long check(Context c) throws Exception {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long last = p.getLong(LAST, -1);
        HttpURLConnection con = (HttpURLConnection) new URL(BuildConfig.SITE + "/go/notices/?after=" + last).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setRequestProperty("User-Agent", "NassajiSportApp/" + BuildConfig.VERSION_NAME);
        // Signed in on the site inside the app: the fan's own reminders (prediction contest).
        try {
            String cookie = CookieManager.getInstance().getCookie(BuildConfig.SITE);
            if (cookie != null) con.setRequestProperty("Cookie", cookie);
        } catch (Exception ignored) {
            // No WebView on this phone right now: messages for everyone still come.
        }
        if (con.getResponseCode() != 200) return 0;
        String body;
        try (InputStream in = con.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0 && out.size() < 200_000; ) out.write(b, 0, n);
            body = out.toString(StandardCharsets.UTF_8.name());
        } finally {
            con.disconnect();
        }
        JSONObject res = new JSONObject(body);
        long latest = res.optLong("latest", last);
        JSONArray list = res.optJSONArray("notices");
        if (last >= 0 && list != null) {
            for (int i = 0; i < list.length(); i++) {
                JSONObject n = list.getJSONObject(i);
                show(c, n.getLong("id"), n.optString("title", c.getString(R.string.app_name)), n.optString("body"), n.optString("url", ""));
            }
        }
        p.edit().putLong(LAST, Math.max(latest, 0)).apply();
        return res.optLong("next", 0);
    }

    /** When the app opens: look now, and keep looking if a match is on. */
    static void checkNow(Context c) throws Exception {
        long next = check(c);
        if (next > 0) soon(c, next);
    }

    private static void show(Context c, long id, String title, String body, String url) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, c.getString(R.string.notice_channel), NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription(c.getString(R.string.notice_channel_desc));
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        String link = url.isEmpty() ? BuildConfig.SITE + "/?source=notice" : (url.startsWith("/") ? BuildConfig.SITE + url : url);
        open.setData(Uri.parse(link));
        PendingIntent pi = PendingIntent.getActivity(c, (int) id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notice)
                .setColor(Color.parseColor("#731627"))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify((int) id, b.build());
    }
}
