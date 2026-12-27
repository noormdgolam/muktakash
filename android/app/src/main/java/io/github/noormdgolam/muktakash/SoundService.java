package io.github.noormdgolam.muktakash;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class SoundService extends Service {

    static final String TITLE = "title";
    private static final String STOP = "io.github.noormdgolam.muktakash.STOP";
    private static final String CHANNEL = "sound";

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            SoundKeeperPlugin.stopTapped();
            stopSelf();
            return START_NOT_STICKY;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.sound_channel), NotificationManager.IMPORTANCE_LOW));
        String title = intent == null ? null : intent.getStringExtra(TITLE);
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, SoundService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder note = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_kite)
            .setContentTitle(title == null ? getString(R.string.app_name) : title)
            .setContentText(getString(R.string.sound_playing))
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(0, getString(R.string.sound_stop), stop);
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
        ServiceCompat.startForeground(this, 1432, note.build(), type);
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
