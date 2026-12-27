package com.nassajisport.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Runs while the fan is in a voice room, with a notification: without it Android stops the sound
 * and the microphone soon after the screen goes off. The sound itself is the page's (WebRTC).
 */
public class VoiceService extends Service {
    private static final int ID = 7001;
    private static final String CHANNEL = "voice";
    private static final String TITLE = "title";

    private PowerManager.WakeLock awake;

    static void start(Context c, String title) {
        String t = title == null ? "" : title.length() > 80 ? title.substring(0, 80) : title;
        Intent i = new Intent(c, VoiceService.class).putExtra(TITLE, t);
        try {
            // Not startForegroundService: Android closes the app if the fan leaves before the service is up.
            c.startService(i);
        } catch (Exception ignored) {
            // The app is not on screen: the room goes on as long as Android lets it.
        }
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, VoiceService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = notice(intent == null ? "" : intent.getStringExtra(TITLE));
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        try {
            show(n, mic);
        } catch (Exception e) {
            try {
                show(n, false);
            } catch (Exception e2) {
                stopSelf();
                return START_NOT_STICKY;
            }
        }
        if (awake == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            awake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nassaji:voice");
            awake.setReferenceCounted(false);
        }
        awake.acquire(4 * 3600_000L); // the longest a room stays open
        return START_NOT_STICKY;
    }

    private void show(Notification n, boolean mic) {
        if (Build.VERSION.SDK_INT >= 30) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK | (mic ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0));
        else startForeground(ID, n);
    }

    private Notification notice(String title) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.voice_channel), NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        return b.setSmallIcon(R.drawable.ic_notice)
                .setColor(Color.parseColor("#731627"))
                .setContentTitle(title == null || title.isEmpty() ? getString(R.string.voice_channel) : title)
                .setContentText(getString(R.string.voice_on))
                .setContentIntent(PendingIntent.getActivity(this, ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .setOngoing(true)
                .build();
    }

    /** The app was swiped away: the page is gone, and the room with it. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (awake != null && awake.isHeld()) awake.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
