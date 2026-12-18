# Android media controls — stable baseline

**Confirmed working on the phone: Spectra Music 1.32.4, androidVersionCode 86.**

Не ломать эти места при будущих изменениях:

- `PlaybackService` и `MainActivity` из тега `v1.32.4` — рабочая связка медиа-уведомления, Dynamic Island и Bluetooth.
- НЕ добавлять `PlaybackState.CustomAction` / `onCustomAction` для кнопок повтора/лайка: в 1.32.1 это сломало стандартное управление и Bluetooth.
- Кнопки «Повтор» и «Нравится» в 1.32.4 добавлены **только** как `Notification.Action` с командами `repeat` и `like` через существующий `PendingIntent`/`NotificationCommandReceiver`.
- Логотип: `setSmallIcon(R.drawable.ic_stat_spectra)`. Для треков без обложки используется нейтральная заглушка `defaultArtwork()` (нота), чтобы не было двух логотипов.
- `PlaybackService.setCommandListener(...)` и очередь `pendingCommands` в `PlaybackService.dispatch(...)` доставляют команды, пришедшие без WebView.
- В `web/app.js`: `window.__omNative.onMediaCommand` обрабатывает `play`, `pause`, `next`, `prev`, `seek:`, `repeat`, `like`; `pushAndroidMediaInfo()` передаёт `repeat` и `favorite` для состояния кнопок.

Проверка перед любым изменением Android-медиа: после установки новой версии на реальном телефоне проверить play/pause, перемотку, next/prev, Bluetooth-гарнитуру, кнопки «Повтор» и «Нравится», затем зафиксировать новую рабочую версию здесь. Не считать mock-Android достаточной проверкой.
