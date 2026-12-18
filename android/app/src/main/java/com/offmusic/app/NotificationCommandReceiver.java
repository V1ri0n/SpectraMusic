package com.offmusic.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Команды кнопок уведомления плеера: prev / play / pause / next.
 * Идём через broadcast, а не PendingIntent.getService: на Android 13–17
 * сервисный PendingIntent иногда не доставляет onStartCommand, если сервис
 * уже свернули из foreground или PendingIntent закэшировался со старым extra.
 */
public class NotificationCommandReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (intent == null) return;
            String cmd = intent.getStringExtra("cmd");
            if (cmd == null || cmd.isEmpty()) return;
            PlaybackService.dispatchCommand("btlog:notify " + cmd);
            if (PlaybackService.listener != null) {
                PlaybackService.dispatchCommand(cmd);
                return;
            }
            // Процесс/активити ещё не подняты — будим сервис, он заберёт команду.
            Intent si = new Intent(context, PlaybackService.class);
            si.setAction(PlaybackService.ACTION_COMMAND);
            si.putExtra("cmd", cmd);
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(si); else context.startService(si);
        } catch (Exception ignored) { }
    }
}
