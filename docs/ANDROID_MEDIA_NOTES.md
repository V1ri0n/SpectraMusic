# Android media controls — stable baseline

**Confirmed working on the phone: Spectra Music 1.32.10, androidVersionCode 92.**
Previous confirmed working baseline: 1.32.4 / 88 (`stable-android-media-1.32.4`).

Не ломать эти места при будущих изменениях:

- `PlaybackService` и `MainActivity` из тега `stable-android-media-1.32.10` — рабочая связка медиа-уведомления, Dynamic Island и Bluetooth.
- Стандартный `PlaybackState` всегда публикуется первым; пользовательские кнопки добавляются в отдельном `try/catch (Throwable)`. Если расширенное состояние не собралось — остаётся стандартное.
- Кнопки «Повтор»/«Нравится» в Dynamic Island — `PlaybackState.CustomAction` с namespace-ID `com.offmusic.app.action.REPEAT` и `.LIKE`; `onCustomAction` переводит их в команды `repeat`/`like` для JS.
- **Иконки custom actions:** только простые fill-only векторы (`ic_repeat_off.xml`, `ic_repeat_all.xml`, `ic_repeat_one.xml`, `ic_like_outline.xml`, `ic_media_like.xml`). В 1.32.8 иконки со stroke/transparent fill сломали управление; не использовать stroke/transparent fill в этих иконках.
- Иконки обычных `Notification.Action` — проверенные `ic_media_repeat` / `ic_media_like` (их не меняли на state-иконки).
- Логотип: `setSmallIcon(R.drawable.ic_stat_spectra)`. Для треков без обложки — `defaultArtwork()` (нота), чтобы не было двух логотипов.
- `PlaybackService.setCommandListener(...)` и очередь `pendingCommands` в `PlaybackService.dispatch(...)` доставляют команды, пришедшие без WebView.
- `pushAndroidMediaInfo()` передаёт `repeat`/`favorite`; `onMediaCommand` обрабатывает `play`, `pause`, `next`, `prev`, `seek:`, `repeat`, `like`.
- `mediaDebug` в отчётах об ошибках: `custom actions ON: 823, count=2` — рабочее состояние.
- В 1.32.9 текстовые маркеры в artist были временным обходом; в 1.32.10 их убрали — не возвращать.

Проверка перед любым изменением Android-медиа: после установки новой версии на реальном телефоне проверить play/pause, перемотку, next/prev, Bluetooth-гарнитуру, кнопки «Повтор» и «Нравится» и смену их иконок, затем зафиксировать новую рабочую версию здесь. Mock-Android недостаточно.
