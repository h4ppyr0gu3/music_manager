package app.musicmanager;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/**
 * Keeps the app alive while music plays and holds the media notification.
 * Notification and widget buttons arrive here as intents; the work is done by Player.
 */
public class PlayerService extends Service {
    private static PlayerService running;

    static boolean isRunning() { return running != null; }

    /** Start the service (only while the app is visible, or from a notification or widget tap). */
    static void start(Context ctx) {
        if (running != null) return;
        try { ctx.startForegroundService(new Intent(ctx, PlayerService.class)); }
        catch (Exception ignored) { /* not allowed from the background; the next tap will start it */ }
    }

    static void setForeground(boolean playing) {
        if (running != null && playing) running.goForeground();
    }

    @Override public void onCreate() {
        super.onCreate();
        running = this;
    }

    private void goForeground() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(Player.NOTIFICATION_ID, Player.get(this).buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(Player.NOTIFICATION_ID, Player.get(this).buildNotification());
            }
        } catch (Exception ignored) { /* Android refused: playback still works while the app is open */ }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        goForeground(); // must happen within seconds of startForegroundService
        Player p = Player.get(this);
        String a = intent == null ? null : intent.getAction();
        if (Player.ACTION_TOGGLE.equals(a)) p.toggle();
        else if (Player.ACTION_NEXT.equals(a)) p.next();
        else if (Player.ACTION_PREV.equals(a)) p.prev();
        if (!p.hasSomething()) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent rootIntent) {
        // swiping the app away from recents keeps the music going, like other players
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        running = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
