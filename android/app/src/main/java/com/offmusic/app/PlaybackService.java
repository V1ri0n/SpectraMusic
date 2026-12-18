package com.offmusic.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.KeyEvent;

import org.json.JSONObject;

import java.io.File;

/**
 * Фоновое воспроизведение + полноценная медиа-плашка Android (как у Яндекс Музыки):
 * MediaSession с обложкой, названием, исполнителем, перемоткой и кнопками
 * предыдущий / плей-пауза / следующий. Команды с плашки уходят в WebView через
 * {@link CommandListener}; сервис держит процесс живым, пока загружен трек.
 */
public class PlaybackService extends Service {
    public static final String ACTION_START = "com.offmusic.app.action.PLAYBACK_START";
    public static final String ACTION_STOP = "com.offmusic.app.action.PLAYBACK_STOP";
    public static final String ACTION_COMMAND = "com.offmusic.app.action.PLAYBACK_COMMAND";

    public interface CommandListener { void onMediaCommand(String command); }

    public static volatile CommandListener listener = null;
    public static volatile boolean isRunning = false;
    private static volatile PlaybackService instance = null;
    private static volatile JSONObject latestInfo = null;
    private static volatile String playbackDebug = "not initialized";
    public static String getPlaybackDebug() { return playbackDebug; }

    private static final String CHANNEL_ID = "spectra_playback";
    private static final int NOTIFICATION_ID = 1001;
    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private String lastCover = "";
    private Bitmap lastArt = null;
    private Bitmap defaultArt = null;
    private static final java.util.ArrayList<String> pendingCommands = new java.util.ArrayList<>();

    /** Обновить метаданные/состояние из JS. Если сервис ещё не запущен — просто запомнить. */
    public static void setInfo(String json) {
        try { latestInfo = new JSONObject(json); } catch (Exception ignored) { }
        PlaybackService s = instance;
        if (s != null) s.applyInfo();
    }

    private static void dispatch(String cmd) {
        CommandListener l = listener;
        if (l != null) { try { l.onMediaCommand(cmd); } catch (Exception ignored) { } }
        else if (cmd != null && !cmd.startsWith("btlog:")) {
            synchronized (pendingCommands) { pendingCommands.add(cmd); if (pendingCommands.size() > 20) pendingCommands.remove(0); }
        }
    }
    /** Set listener and deliver keys/buttons that arrived while WebView was not attached. */
    public static void setCommandListener(CommandListener l) {
        listener = l;
        if (l == null) return;
        java.util.ArrayList<String> copy;
        synchronized (pendingCommands) { copy = new java.util.ArrayList<>(pendingCommands); pendingCommands.clear(); }
        for (String c : copy) { try { l.onMediaCommand(c); } catch (Exception ignored) { } }
    }

    /** Публичный вход для BroadcastReceiver команд уведомления. */
    public static void dispatchCommand(String cmd) { dispatch(cmd); }

    private static long lastMediaButtonAt = 0;
    /** Какая команда соответствует нажатию гарнитуры (с учётом текущего play/pause). */
    public static String commandForKeyEvent(KeyEvent ke) {
        if (ke == null || ke.getAction() != KeyEvent.ACTION_DOWN) return null;
        boolean playing = latestInfo != null && latestInfo.optBoolean("playing", false);
        switch (ke.getKeyCode()) {
            case KeyEvent.KEYCODE_HEADSETHOOK:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                return playing ? "pause" : "play";
            case KeyEvent.KEYCODE_MEDIA_PLAY: return "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_STOP: return "pause";
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD: return "next";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD: return "prev";
            default: return null;
        }
    }
    /** Общий обработчик кнопок для MediaSession.Callback и MediaButtonReceiver (с защитой от двойного срабатывания). */
    public static boolean handleMediaButton(KeyEvent ke) {
        if (ke == null || ke.getAction() != KeyEvent.ACTION_DOWN) return false;
        long now = SystemClock.elapsedRealtime();
        if (now - lastMediaButtonAt < 250) return true;
        String cmd = commandForKeyEvent(ke);
        if (cmd == null) return false;
        lastMediaButtonAt = now;
        dispatch("btlog:key " + ke.getKeyCode() + " -> " + cmd);
        dispatch(cmd);
        return true;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null) {
                    NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Воспроизведение музыки", NotificationManager.IMPORTANCE_LOW);
                    ch.setDescription("Плеер Spectra Music: обложка, трек, перемотка и кнопки управления");
                    ch.setShowBadge(false);
                    nm.createNotificationChannel(ch);
                }
            } catch (Exception ignored) { }
        }
        try {
            mediaSession = new MediaSession(this, "SpectraMusic");
            // без флагов некоторые Bluetooth-гарнитуры не шлют media-button события в сессию
            mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { dispatch("play"); }
                @Override public void onPause() { dispatch("pause"); }
                @Override public void onSkipToNext() { dispatch("next"); }
                @Override public void onSkipToPrevious() { dispatch("prev"); }
                @Override public void onSeekTo(long pos) { dispatch("seek:" + pos); }
                @Override public void onStop() { dispatch("pause"); }
                @Override public void onCustomAction(String action, Bundle extras) {
                    if ("com.offmusic.app.action.REPEAT".equals(action)) dispatch("repeat");
                    else if ("com.offmusic.app.action.LIKE".equals(action)) dispatch("like");
                }
                @Override public boolean onMediaButtonEvent(Intent intent) {
                    // Явная обработка кнопок наушников: одно нажатие — play/pause (toggle),
                    // двойное/тройное обычно приходит как NEXT/PREVIOUS — их тоже ловим.
                    try {
                        KeyEvent ke = intent != null && intent.hasExtra(Intent.EXTRA_KEY_EVENT)
                                ? (KeyEvent) intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT) : null;
                        if (handleMediaButton(ke)) return true;
                    } catch (Exception ignored) { }
                    return super.onMediaButtonEvent(intent);
                }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) { }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_COMMAND.equals(intent.getAction())) {
            // Команда из уведомления может прийти, когда сервис уже не foreground
            // (например, после паузы/сворачивания). Сначала снова поднимаем его.
            if (!isRunning) {
                try { startForeground(NOTIFICATION_ID, buildNotification()); } catch (Exception ignored) { }
                isRunning = true;
                acquireWake();
                applyInfo();
            }
            dispatch(intent.getStringExtra("cmd") == null ? "" : intent.getStringExtra("cmd"));
            return START_NOT_STICKY;
        }
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopPlayback();
            return START_NOT_STICKY;
        }
        try { startForeground(NOTIFICATION_ID, buildNotification()); } catch (Exception ignored) { }
        isRunning = true;
        acquireWake();
        applyInfo();
        try { if (mediaSession != null) mediaSession.setActive(true); } catch (Exception ignored) { }
        dispatch("btlog:service started");
        return START_STICKY;
    }

    private void acquireWake() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SpectraMusic:playback");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) wakeLock.acquire();
        } catch (Exception ignored) { }
    }

    private void releaseWake() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) { }
    }

    private PendingIntent activityPI() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(this, 0, open, flags);
    }

    private PendingIntent commandPI(String cmd, int requestCode) {
        Intent i = new Intent(this, NotificationCommandReceiver.class);
        i.setAction("com.offmusic.app.action.NOTIFICATION_COMMAND");
        i.putExtra("cmd", cmd);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(this, requestCode, i, flags);
    }

    private Bitmap loadArtwork(String cover) {
        try {
            if (cover == null) cover = "";
            if (cover.equals(lastCover)) return lastArt;
            lastCover = cover; lastArt = null;
            if (cover.isEmpty() || cover.contains("/") || cover.contains("\\") || cover.contains("..")) return null;
            File f = new File(new File(getFilesDir(), "covers"), cover);
            if (!f.isFile()) return null;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            int sample = 1;
            while (o.outWidth / sample > 512 || o.outHeight / sample > 512) sample *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = sample;
            lastArt = BitmapFactory.decodeFile(f.getAbsolutePath(), o2);
            return lastArt;
        } catch (Throwable t) { return null; }
    }

    /** Neutral artwork for tracks without a cover, so the island does not show the app logo twice. */
    private Bitmap defaultArtwork() {
        if (defaultArt != null) return defaultArt;
        try {
            Bitmap bmp = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(bmp); c.drawColor(Color.rgb(24, 24, 24));
            Drawable d = getDrawable(R.drawable.ic_stat_music);
            if (d != null) { d.setTint(0xFFE8B900); d.setBounds(156,156,356,356); d.draw(c); }
            defaultArt = bmp;
        } catch (Throwable t) { defaultArt = null; }
        return defaultArt;
    }

    private Notification buildNotification() {
        JSONObject info = latestInfo;
        String title = "Spectra Music", artist = "", album = "", cover = "";
        boolean playing = true; double dur = 0, pos = 0;
        if (info != null) {
            title = info.optString("title", title);
            artist = info.optString("artist", artist);
            album = info.optString("album", album);
            cover = info.optString("cover", cover);
            playing = info.optBoolean("playing", true);
            dur = info.optDouble("duration", 0);
            pos = info.optDouble("position", 0);
        }
        if (title == null || title.trim().isEmpty()) title = "Spectra Music";
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_spectra)
                .setContentTitle(title)
                .setContentText(artist)
                .setSubText(album)
                .setContentIntent(activityPI())
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setShowWhen(false)
                .setOngoing(playing);
        Bitmap art = loadArtwork(cover);
        if (art == null) art = defaultArtwork();
        if (art != null) b.setLargeIcon(art);
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Предыдущий", commandPI("prev", 1)).build());
        // Разные requestCode для play и pause: иначе на некоторых прошивках (Android 13–17)
        // PendingIntent с FLAG_UPDATE_CURRENT продолжает присылать старую команду.
        b.addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, playing ? "Пауза" : "Играть", commandPI(playing ? "pause" : "play", playing ? 2 : 4)).build());
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Следующий", commandPI("next", 3)).build());
        String repeat = info != null ? info.optString("repeat", "off") : "off";
        boolean favorite = info != null && info.optBoolean("favorite", false);
        String repeatLabel = "one".equals(repeat) ? "Повтор: один" : "all".equals(repeat) ? "Повтор: все" : "Повтор: выкл";
        int repeatIcon = "one".equals(repeat) ? R.drawable.ic_repeat_one : "all".equals(repeat) ? R.drawable.ic_repeat_all : R.drawable.ic_repeat_off;
        int likeIcon = favorite ? R.drawable.ic_media_like : R.drawable.ic_like_outline;
        b.addAction(new Notification.Action.Builder(repeatIcon, repeatLabel, commandPI("repeat", 5)).build());
        b.addAction(new Notification.Action.Builder(likeIcon, favorite ? "Убрать лайк" : "Нравится", commandPI("like", 6)).build());
        try {
            b.setStyle(new Notification.MediaStyle().setMediaSession(mediaSession.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        } catch (Exception ignored) { }
        return b.build();
    }

    /** Применяет метаданные и состояние к MediaSession + обновляет уведомление. */
    private void applyInfo() {
        if (mediaSession == null) return;
        JSONObject info = latestInfo;
        String title = "Spectra Music", artist = "", album = "", cover = "";
        boolean playing = false; long durMs = 0, posMs = 0;
        if (info != null) {
            title = info.optString("title", title);
            artist = info.optString("artist", artist);
            album = info.optString("album", album);
            cover = info.optString("cover", cover);
            playing = info.optBoolean("playing", false);
            durMs = (long) Math.round(info.optDouble("duration", 0) * 1000.0);
            posMs = (long) Math.round(info.optDouble("position", 0) * 1000.0);
        }
        if (title == null || title.trim().isEmpty()) title = "Spectra Music";
        long safeDur = Math.max(0, durMs);
        long safePos = Math.max(0, posMs);
        if (safeDur > 0 && safePos > safeDur) safePos = safeDur;
        try {
            // Держим сессию активной и после паузы/выхода из foreground: иначе
            // Bluetooth-гарнитура на некоторых прошивках перестаёт слать кнопки.
            mediaSession.setActive(true);
            MediaMetadata.Builder mb = new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                    .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, safeDur);
            Bitmap art = loadArtwork(cover);
            if (art == null) art = defaultArtwork();
            if (art != null) mb.putBitmap(MediaMetadata.METADATA_KEY_ART, art);
            mediaSession.setMetadata(mb.build());
            long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                    | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                    | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
            PlaybackState standard = new PlaybackState.Builder().setActions(actions)
                    .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, safePos, playing ? 1f : 0f, SystemClock.elapsedRealtime())
                    .build();
            // Always publish the working standard transport state first.
            mediaSession.setPlaybackState(standard);
            PlaybackState enhanced = null;
            try {
                String repeat = info != null ? info.optString("repeat", "off") : "off";
                boolean favorite = info != null && info.optBoolean("favorite", false);
                PlaybackState.Builder psb = new PlaybackState.Builder().setActions(actions)
                        .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, safePos, playing ? 1f : 0f, SystemClock.elapsedRealtime());
                int repeatIcon2 = "one".equals(repeat) ? R.drawable.ic_repeat_one : "all".equals(repeat) ? R.drawable.ic_repeat_all : R.drawable.ic_repeat_off;
                int likeIcon2 = favorite ? R.drawable.ic_media_like : R.drawable.ic_like_outline;
                psb.addCustomAction(new PlaybackState.CustomAction.Builder("com.offmusic.app.action.REPEAT", "one".equals(repeat) ? "Повтор: один" : "all".equals(repeat) ? "Повтор: все" : "Повтор: выкл", repeatIcon2).build());
                psb.addCustomAction(new PlaybackState.CustomAction.Builder("com.offmusic.app.action.LIKE", favorite ? "Убрать лайк" : "Нравится", likeIcon2).build());
                enhanced = psb.build();
                if (enhanced != null && enhanced.getCustomActions() != null && enhanced.getCustomActions().size() == 2) {
                    mediaSession.setPlaybackState(enhanced);
                    playbackDebug = "custom actions ON: " + enhanced.getActions() + ", count=" + enhanced.getCustomActions().size();
                } else {
                    playbackDebug = "custom actions NOT applied: builder returned no actions";
                }
            } catch (Throwable t) {
                playbackDebug = "custom actions FAILED: " + t.getClass().getName() + ": " + t.getMessage();
                try { mediaSession.setPlaybackState(standard); } catch (Throwable ignored) { }
            }
        } catch (Throwable t) {
            playbackDebug = "standard state FAILED: " + t.getClass().getName() + ": " + t.getMessage();
        }
        try {
            if (isRunning) {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(NOTIFICATION_ID, buildNotification());
            }
        } catch (Exception ignored) { }
    }

    private void stopPlayback() {
        releaseWake();
        try {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        } catch (Exception ignored) { }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        instance = null;
        releaseWake();
        try { if (mediaSession != null) { mediaSession.setActive(false); mediaSession.release(); } } catch (Exception ignored) { }
        try { stopForeground(true); } catch (Exception ignored) { }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
