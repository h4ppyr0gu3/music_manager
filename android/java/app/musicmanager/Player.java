package app.musicmanager;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.SizeF;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The music player. It owns the queue, so songs keep advancing with the screen
 * off and the notification, lock screen, headset buttons and widget all work
 * without the page. The page sends it the queue and hears back what it played.
 * All methods run on the main thread.
 */
final class Player implements MediaPlayer.OnPreparedListener, MediaPlayer.OnCompletionListener,
        MediaPlayer.OnErrorListener, AudioManager.OnAudioFocusChangeListener {

    static final String ACTION_TOGGLE = "app.musicmanager.TOGGLE";
    static final String ACTION_NEXT = "app.musicmanager.NEXT";
    static final String ACTION_PREV = "app.musicmanager.PREV";
    static final String ACTION_SHOW = "app.musicmanager.SHOW";
    static final int NOTIFICATION_ID = 1;
    private static final String CHANNEL = "playback";

    interface Listener {
        void onPlayerEvent(String name, JSONObject data);
    }

    /** One song as the page describes it: path, playable URI, leveling gain, title, artist. */
    static final class Item {
        final String p, u, t, a;
        double g;

        Item(JSONObject o) {
            p = o.optString("p");
            u = o.optString("u");
            t = o.optString("t", p);
            a = o.optString("a", "");
            g = o.optDouble("g", 0);
        }

        JSONObject json() {
            JSONObject o = new JSONObject();
            try { o.put("p", p).put("u", u).put("t", t).put("a", a).put("g", g); } catch (Exception ignored) { /* never */ }
            return o;
        }
    }

    private static Player instance;

    static synchronized Player get(Context c) {
        if (instance == null) instance = new Player(c.getApplicationContext());
        return instance;
    }

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AudioManager audio;
    private final MediaSession session;
    private final SharedPreferences prefs;
    private MediaPlayer mp;
    private LoudnessEnhancer enhancer;
    private AudioFocusRequest focus;
    private Listener listener;

    private Item now;
    private final ArrayList<Item> queue = new ArrayList<>();
    private final ArrayList<String> history = new ArrayList<>();
    private final LinkedHashMap<String, Item> all = new LinkedHashMap<>();
    private final Set<String> played = new HashSet<>();
    private final Random random = new Random();

    private boolean prepared, playWhenReady, resumeOnFocus, noisyRegistered;
    private int startAtMs;
    private Bitmap cover;
    private String coverFor;

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); } // headphones pulled out
    };
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            emitState();
            if (isPlaying()) main.postDelayed(this, 1000);
        }
    };

    private Player(Context ctx) {
        this.ctx = ctx;
        audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        prefs = ctx.getSharedPreferences("player", Context.MODE_PRIVATE);
        session = new MediaSession(ctx, "music");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { play(); }
            @Override public void onPause() { pause(); }
            @Override public void onSkipToNext() { next(); }
            @Override public void onSkipToPrevious() { prev(); }
            @Override public void onSeekTo(long pos) { seek((int) pos); }
            @Override public void onStop() { pause(); }
        });
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        session.setSessionActivity(PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE));
        session.setActive(true);
        restore();
    }

    void setListener(Listener l) { listener = l; }

    // ------------------------------------------------------------- page API

    /** Every song with its gain, so random play and re-leveling work without the page. */
    void setAll(JSONArray items) {
        all.clear();
        for (int i = 0; i < items.length(); i++) {
            Item it = new Item(items.optJSONObject(i));
            all.put(it.p, it);
        }
        // pick up new gains (the leveling target may have changed)
        if (now != null && all.containsKey(now.p)) {
            now.g = all.get(now.p).g;
            applyGain();
        }
        for (Item q : queue) if (all.containsKey(q.p)) q.g = all.get(q.p).g;
        worker.execute(() -> writeFile("all.json", items.toString()));
    }

    /** Play a song now, with what comes after it and what came before. */
    void setQueue(JSONObject o) {
        Item item = new Item(o.optJSONObject("now"));
        queue.clear();
        JSONArray next = o.optJSONArray("next");
        if (next != null) for (int i = 0; i < next.length(); i++) queue.add(new Item(next.optJSONObject(i)));
        JSONArray hist = o.optJSONArray("history");
        if (hist != null) {
            history.clear();
            for (int i = 0; i < hist.length(); i++) history.add(hist.optString(i));
        }
        load(item, o.optInt("start", 0), o.optBoolean("autoplay", true));
        persist();
    }

    void updateQueue(JSONArray items) {
        queue.clear();
        for (int i = 0; i < items.length(); i++) queue.add(new Item(items.optJSONObject(i)));
        persist();
    }

    void setGain(double db) {
        if (now == null) return;
        now.g = db;
        applyGain();
    }

    JSONObject snapshot() {
        JSONObject o = new JSONObject();
        try {
            o.put("now", now == null ? JSONObject.NULL : now.json());
            JSONArray q = new JSONArray();
            for (Item it : queue) q.put(it.p);
            o.put("queue", q);
            o.put("history", new JSONArray(history));
            o.put("playing", isPlaying());
            o.put("pos", position());
            o.put("dur", duration());
        } catch (Exception ignored) { /* never */ }
        return o;
    }

    // ------------------------------------------------------------ transport

    void toggle() {
        if (isPlaying()) pause();
        else play();
    }

    void play() {
        if (now == null) { next(); return; }
        if (!prepared) { playWhenReady = true; if (mp == null) load(now, startAtMs, true); return; }
        if (!requestFocus()) return;
        mp.start();
        onPlayStateChanged();
    }

    void pause() {
        playWhenReady = false;
        if (mp != null && prepared && mp.isPlaying()) mp.pause();
        onPlayStateChanged();
    }

    void next() {
        if (now != null) pushHistory(now.p);
        if (!queue.isEmpty()) {
            load(queue.remove(0), 0, true);
            emitTrack("next");
        } else {
            Item r = randomItem();
            if (r == null) return;
            load(r, 0, true);
            emitTrack("random");
        }
        persist();
    }

    void prev() {
        if (position() > 3000 || history.isEmpty()) { seek(0); return; }
        String p = history.remove(history.size() - 1);
        Item it = all.get(p);
        if (it == null) { seek(0); return; }
        if (now != null) queue.add(0, now);
        load(it, 0, true);
        emitTrack("prev");
        persist();
    }

    void seek(int ms) {
        if (mp != null && prepared) mp.seekTo(Math.max(0, ms));
        else startAtMs = ms;
        updateSession();
        emitState();
    }

    boolean hasSomething() { return now != null || !all.isEmpty(); }

    // ------------------------------------------------------------ internals

    private void load(Item item, int startMs, boolean autoplay) {
        now = item;
        played.add(item.p);
        prepared = false;
        playWhenReady = autoplay;
        startAtMs = startMs;
        if (mp == null) {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setWakeMode(ctx, PowerManager.PARTIAL_WAKE_LOCK);
            mp.setOnPreparedListener(this);
            mp.setOnCompletionListener(this);
            mp.setOnErrorListener(this);
            try { enhancer = new LoudnessEnhancer(mp.getAudioSessionId()); }
            catch (Exception e) { enhancer = null; } // some phones lack it: quiet songs then stay quiet
        } else {
            mp.reset();
        }
        try {
            mp.setDataSource(ctx, Uri.parse(item.u));
            mp.prepareAsync();
        } catch (Exception e) {
            main.post(this::skipBroken);
        }
        applyGain();
        loadCover(item);
        updateSession();
        refreshNotification();
        WidgetProvider.refresh(ctx);
    }

    private void skipBroken() {
        if (listener != null) listener.onPlayerEvent("error", jsonOf("p", now == null ? "" : now.p));
        if (!queue.isEmpty() || !all.isEmpty()) next();
    }

    @Override public void onPrepared(MediaPlayer m) {
        prepared = true;
        if (startAtMs > 0) m.seekTo(startAtMs);
        startAtMs = 0;
        if (playWhenReady && requestFocus()) m.start();
        onPlayStateChanged();
    }

    @Override public void onCompletion(MediaPlayer m) { next(); }

    @Override public boolean onError(MediaPlayer m, int what, int extra) {
        prepared = false;
        main.post(this::skipBroken);
        return true;
    }

    /** Volume leveling: turn down with the player volume, turn up with LoudnessEnhancer. */
    private void applyGain() {
        if (mp == null || now == null) return;
        double g = Math.max(-24, Math.min(12, now.g));
        try {
            if (g > 0 && enhancer != null) {
                mp.setVolume(1f, 1f);
                enhancer.setTargetGain((int) Math.round(g * 100));
                enhancer.setEnabled(true);
            } else {
                if (enhancer != null) enhancer.setEnabled(false);
                float lin = (float) Math.pow(10, Math.min(0, g) / 20);
                mp.setVolume(lin, lin);
            }
        } catch (Exception ignored) { /* player mid-reset */ }
    }

    private boolean requestFocus() {
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setOnAudioFocusChangeListener(this, main)
                    .build();
        }
        return audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    @Override public void onAudioFocusChange(int change) {
        if (change == AudioManager.AUDIOFOCUS_LOSS) {
            resumeOnFocus = false;
            pause();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            resumeOnFocus = isPlaying();
            pause();
        } else if (change == AudioManager.AUDIOFOCUS_GAIN && resumeOnFocus) {
            resumeOnFocus = false;
            play();
        }
    }

    private boolean isPlaying() {
        try { return mp != null && prepared && mp.isPlaying(); } catch (Exception e) { return false; }
    }

    private int position() {
        try { return mp != null && prepared ? mp.getCurrentPosition() : startAtMs; } catch (Exception e) { return 0; }
    }

    private int duration() {
        try { return mp != null && prepared ? mp.getDuration() : 0; } catch (Exception e) { return 0; }
    }

    private void onPlayStateChanged() {
        boolean playing = isPlaying();
        if (playing && !noisyRegistered) {
            ctx.registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
            noisyRegistered = true;
        } else if (!playing && noisyRegistered) {
            ctx.unregisterReceiver(noisy);
            noisyRegistered = false;
        }
        main.removeCallbacks(tick);
        if (playing) main.post(tick);
        else emitState();
        updateSession();
        if (playing) PlayerService.start(ctx);
        refreshNotification();
        PlayerService.setForeground(playing);
        WidgetProvider.refresh(ctx);
        persist();
    }

    private void pushHistory(String p) {
        history.add(p);
        while (history.size() > 200) history.remove(0);
    }

    private Item randomItem() {
        List<Item> pool = new ArrayList<>();
        for (Item it : all.values()) if (!played.contains(it.p) && (now == null || !it.p.equals(now.p))) pool.add(it);
        if (pool.isEmpty()) {
            played.clear();
            for (Item it : all.values()) if (now == null || !it.p.equals(now.p)) pool.add(it);
        }
        return pool.isEmpty() ? null : pool.get(random.nextInt(pool.size()));
    }

    // -------------------------------------------------- events for the page

    private void emitTrack(String how) {
        if (listener == null || now == null) return;
        JSONObject o = jsonOf("p", now.p);
        try { o.put("how", how); } catch (Exception ignored) { /* never */ }
        listener.onPlayerEvent("track", o);
    }

    private void emitState() {
        if (listener == null) return;
        JSONObject o = new JSONObject();
        try { o.put("playing", isPlaying()).put("pos", position()).put("dur", duration()); } catch (Exception ignored) { /* never */ }
        listener.onPlayerEvent("state", o);
    }

    private static JSONObject jsonOf(String k, String v) {
        JSONObject o = new JSONObject();
        try { o.put(k, v); } catch (Exception ignored) { /* never */ }
        return o;
    }

    // ----------------------------------------- lock screen, notification, widget

    private void updateSession() {
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO;
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(actions)
                .setState(isPlaying() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position(), isPlaying() ? 1f : 0f)
                .build());
        if (now == null) return;
        MediaMetadata.Builder m = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, now.t)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, now.a)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration());
        if (cover != null && now.p.equals(coverFor)) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
        session.setMetadata(m.build());
    }

    private void loadCover(Item item) {
        if (item.p.equals(coverFor)) return;
        cover = null;
        coverFor = null;
        final String p = item.p;
        final String u = item.u;
        worker.execute(() -> {
            Bitmap b = u.startsWith("content:") ? Library.cover(ctx, Uri.parse(u), 320) : null;
            main.post(() -> {
                if (now == null || !now.p.equals(p)) return;
                cover = b;
                coverFor = p;
                updateSession();
                refreshNotification();
                WidgetProvider.refresh(ctx);
            });
        });
    }

    private PendingIntent action(String a, int code) {
        Intent i = new Intent(ctx, PlayerService.class).setAction(a);
        return PendingIntent.getForegroundService(ctx, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent openApp() {
        Intent i = new Intent(ctx, MainActivity.class).setAction(ACTION_SHOW)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, 10, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    Notification buildNotification() {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        boolean playing = isPlaying();
        Notification.Builder b = new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_note)
                .setContentTitle(now == null ? ctx.getString(R.string.nothing_playing) : now.t)
                .setContentText(now == null ? "" : now.a)
                .setContentIntent(openApp())
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .setShowWhen(false)
                .setColor(0xFFC9D05C)
                .addAction(new Notification.Action.Builder(Icon.createWithResource(ctx, R.drawable.ic_prev), "Previous", action(ACTION_PREV, 1)).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(ctx, playing ? R.drawable.ic_pause : R.drawable.ic_play),
                        playing ? "Pause" : "Play", action(ACTION_TOGGLE, 2)).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(ctx, R.drawable.ic_next), "Next", action(ACTION_NEXT, 3)).build())
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (cover != null && now != null && now.p.equals(coverFor)) b.setLargeIcon(cover);
        return b.build();
    }

    private void refreshNotification() {
        if (now == null || !PlayerService.isRunning()) return;
        try { ctx.getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, buildNotification()); }
        catch (SecurityException ignored) { /* notifications switched off */ }
    }

    /** Both widget sizes; Android 12+ picks the one that fits, older versions get the full one. */
    RemoteViews widgetViews() {
        RemoteViews full = widgetLayout(R.layout.widget, true);
        if (Build.VERSION.SDK_INT < 31) return full;
        Map<SizeF, RemoteViews> sizes = new HashMap<>();
        sizes.put(new SizeF(110f, 40f), widgetLayout(R.layout.widget_small, false));
        sizes.put(new SizeF(220f, 40f), full);
        return new RemoteViews(sizes);
    }

    private RemoteViews widgetLayout(int layout, boolean full) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
        boolean playing = isPlaying();
        v.setImageViewResource(R.id.w_toggle, playing ? R.drawable.ic_pause_dark : R.drawable.ic_play_dark);
        v.setContentDescription(R.id.w_toggle, playing ? "Pause" : "Play");
        if (cover != null && now != null && now.p.equals(coverFor)) v.setImageViewBitmap(R.id.w_art, cover);
        else v.setImageViewResource(R.id.w_art, R.drawable.art_placeholder);
        if (full) {
            v.setTextViewText(R.id.w_title, now == null ? ctx.getString(R.string.nothing_playing) : now.t);
            v.setTextViewText(R.id.w_artist, now == null ? ctx.getString(R.string.tap_to_open) : now.a);
            v.setOnClickPendingIntent(R.id.w_prev, action(ACTION_PREV, 21));
        }
        v.setOnClickPendingIntent(R.id.w_toggle, action(ACTION_TOGGLE, 22));
        v.setOnClickPendingIntent(R.id.w_next, action(ACTION_NEXT, 23));
        v.setOnClickPendingIntent(R.id.w_art, openApp());
        v.setOnClickPendingIntent(R.id.w_root, openApp());
        return v;
    }

    void updateWidgets(AppWidgetManager mgr, int[] ids) {
        RemoteViews views = widgetViews();
        for (int id : ids) mgr.updateAppWidget(id, views);
    }

    // ----------------------------------------------------- surviving restarts

    private void persist() {
        try {
            JSONObject o = new JSONObject();
            o.put("now", now == null ? JSONObject.NULL : now.json());
            JSONArray q = new JSONArray();
            for (int i = 0; i < Math.min(queue.size(), 500); i++) q.put(queue.get(i).json());
            o.put("queue", q);
            o.put("history", new JSONArray(history));
            o.put("pos", position());
            prefs.edit().putString("state", o.toString()).apply();
        } catch (Exception ignored) { /* nothing worth failing over */ }
    }

    /** After Android killed the app: come back paused on the same song and queue. */
    private void restore() {
        try {
            String all = readFile("all.json");
            if (all != null) {
                JSONArray arr = new JSONArray(all);
                for (int i = 0; i < arr.length(); i++) {
                    Item it = new Item(arr.getJSONObject(i));
                    this.all.put(it.p, it);
                }
            }
            String s = prefs.getString("state", null);
            if (s == null) return;
            JSONObject o = new JSONObject(s);
            JSONArray q = o.optJSONArray("queue");
            if (q != null) for (int i = 0; i < q.length(); i++) queue.add(new Item(q.getJSONObject(i)));
            JSONArray h = o.optJSONArray("history");
            if (h != null) for (int i = 0; i < h.length(); i++) history.add(h.getString(i));
            JSONObject n = o.optJSONObject("now");
            if (n != null) {
                now = new Item(n);
                startAtMs = o.optInt("pos", 0);
                loadCover(now);
            }
        } catch (Exception ignored) { /* start fresh */ }
    }

    private void writeFile(String name, String text) {
        try (FileOutputStream out = new FileOutputStream(new File(ctx.getFilesDir(), name))) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) { /* random play just has less to pick from */ }
    }

    private String readFile(String name) {
        try {
            File f = new File(ctx.getFilesDir(), name);
            return f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : null;
        } catch (Exception e) {
            return null;
        }
    }
}
