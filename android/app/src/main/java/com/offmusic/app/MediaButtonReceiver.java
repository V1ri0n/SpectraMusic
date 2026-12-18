package com.offmusic.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.view.KeyEvent;

/**
 * Резервный путь для кнопок Bluetooth-гарнитур: некоторые прошивки/гарнитуры
 * шлют ACTION_MEDIA_BUTTON широковещательно, не доставляя его в MediaSession.
 * Клавиши обрабатывает общий PlaybackService.handleMediaButton (с защитой от дублей).
 */
public class MediaButtonReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (intent == null || !Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) return;
            KeyEvent ke = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
            PlaybackService.handleMediaButton(ke);
        } catch (Exception ignored) { }
    }
}
