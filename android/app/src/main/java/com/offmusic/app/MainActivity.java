package com.offmusic.app;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * OffMusic для Android — WebView-оболочка над тем же интерфейсом, что и на компьютере.
 * Локальные файлы (assets/www) и скачанные треки (files/tracks, files/covers) отдаются
 * офлайн через перехват http://offmusic.local/…; синхронизация идёт по Wi-Fi с компьютером.
 */
public class MainActivity extends Activity {
    private static final String HOST = "offmusic.local";
    private static final int DISCOVERY_PORT = 8741;
    private static final String YANDEX_API_BASE = "https://api.music.yandex.net";
    private static final String YANDEX_AUTH_PREFS = "spectra_yandex";

    private WebView webView;
    private File tracksDir;
    private File coversDir;

    private final ExecutorService downloadPool = Executors.newSingleThreadExecutor();
    private final ExecutorService coverPool = Executors.newFixedThreadPool(3);
    private final ExecutorService netPool = Executors.newCachedThreadPool();
    private final ConcurrentHashMap<String, YandexAudioInfo> yandexAudioCache = new ConcurrentHashMap<>();

    private volatile boolean cancelDownloads = false;
    private volatile HttpURLConnection currentConnection = null;
    private volatile DatagramSocket discoverySocket = null;
    private volatile DatagramSocket tvPairSocket = null;
    private int safeTopCss = 0;
    private int safeBottomCss = 0;
    private volatile int systemNavColor = Color.BLACK;
    private volatile boolean systemLightBars = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        tracksDir = new File(getFilesDir(), "tracks");
        coversDir = new File(getFilesDir(), "covers");
        if (!tracksDir.exists()) tracksDir.mkdirs();
        if (!coversDir.exists()) coversDir.mkdirs();

        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#0a0c11"));
        // Нижняя системная панель должна быть чёрной (без серого contrast-scrim от Material-темы)
        w.setNavigationBarColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        w.getDecorView().setBackgroundColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= 28) {
            w.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        setContentView(webView);
        // Android 13+: без runtime-разрешения POST_NOTIFICATIONS медиа-плашка не показывается.
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4712);
                }
            } catch (Exception ignored) { }
        }
        // Отступы под системные бары/вырез считаем в CSS-пикселях (dp), а не в физических px.
        // Слушатель обновляет их при показе/скрытии баров и повороте экрана.
        webView.setOnApplyWindowInsetsListener((v, insets) -> { applySafeAreaVars(insets); return insets; });

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        ws.setUserAgentString(ws.getUserAgentString() + " OffMusicAndroid/1.0");
        ws.setTextZoom(100);

        webView.addJavascriptInterface(new Bridge(), "AndroidHost");
        // Команды с медиа-плашки/экрана блокировки (prev/play/pause/next/seek) → в JS-плеер
        PlaybackService.setCommandListener(command -> runOnUiThread(() -> {
            try {
                if (webView != null) webView.evaluateJavascript("window.__omNative && window.__omNative.onMediaCommand && window.__omNative.onMediaCommand(" + JSONObject.quote(command == null ? "" : command) + ");", null);
            } catch (Exception ignored) { }
        }));
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    try {
                        if (request.getResources() != null) {
                            for (String r : request.getResources()) {
                                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                                    return;
                                }
                            }
                        }
                    } catch (Exception ignored) { }
                    try { request.deny(); } catch (Exception ignored) { }
                });
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri uri = request.getUrl();
                    if (uri == null || !HOST.equals(uri.getHost())) return null;
                    String path = uri.getPath();
                    if (path == null || path.isEmpty()) path = "/";
                    if (path.startsWith("/_local/tracks/")) {
                        return serveLocalFile(tracksDir, path.substring("/_local/tracks/".length()), request);
                    }
                    if (path.startsWith("/_local/covers/")) {
                        return serveLocalFile(coversDir, path.substring("/_local/covers/".length()), request);
                    }
                    if (path.equals("/_yandex/api")) {
                        return serveYandexApi(uri, request);
                    }
                    if (path.startsWith("/_yandex/wave-audio")) {
                        return serveYandexAudio(uri, request);
                    }
                    return serveAsset(path);
                } catch (Exception e) {
                    return errorResponse(500, "Internal error");
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && HOST.equals(uri.getHost())) return false;
                // внешние ссылки открываем в браузере
                try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectStoredSafeAreas();
            }
        });

        applyImmersive();
        // https-origin (перехватывается локально) — нужен для getUserMedia/камеры в WebView (secure context)
        webView.loadUrl("https://" + HOST + "/index.html");
    }

    // ============================================================ полноэкранный immersive-режим (убираем чёрные полосы)

    private void applyImmersive() {
        try {
            Window win = getWindow();
            if (Build.VERSION.SDK_INT >= 30) {
                win.setDecorFitsSystemWindows(false);
            } else {
                win.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }
            win.setStatusBarColor(Color.TRANSPARENT);
            applySystemBarAppearance(win);
        } catch (Exception ignored) { }
    }

    /** Красит нижнюю системную панель и иконки статус-бара/навигации под выбранную тему. */
    private void applySystemBarAppearance(Window win) {
        try {
            int color = systemNavColor;
            win.setNavigationBarColor(color);
            if (Build.VERSION.SDK_INT >= 29) win.setNavigationBarContrastEnforced(false);
            win.getDecorView().setBackgroundColor(color);
            boolean light = systemLightBars;
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController ic = win.getInsetsController();
                if (ic != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ic.setSystemBarsAppearance(light ? mask : 0, mask);
                }
            } else {
                int flags = win.getDecorView().getSystemUiVisibility();
                int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                flags = light ? (flags | lightFlags) : (flags & ~lightFlags);
                win.getDecorView().setSystemUiVisibility(flags);
            }
        } catch (Exception ignored) { }
    }

    /**
     * Отдаём странице реальные видимые отступы системных баров и выреза — в CSS-пикселях.
     * getInsets() учитывает скрытые immersive-бары: когда навигационная панель показана
     * (например, на прошивке не скрывается), снизу появляется отступ и плеер не уходит под кнопки.
     */
    private void applySafeAreaVars(WindowInsets wi) {
        int top = 0, bottom = 0;
        try {
            if (wi != null) {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets i = wi.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    top = i.top; bottom = i.bottom;
                } else {
                    top = wi.getSystemWindowInsetTop(); bottom = wi.getSystemWindowInsetBottom();
                }
            }
        } catch (Exception ignored) { }
        float density = getResources().getDisplayMetrics().density;
        if (density <= 0) density = 1f;
        safeTopCss = Math.round(top / density);
        safeBottomCss = Math.round(bottom / density);
        injectStoredSafeAreas();
    }

    private void injectStoredSafeAreas() {
        if (webView == null) return;
        String js = "(function(){var r=document.documentElement.style;r.setProperty('--android-safe-top','" + safeTopCss + "px');r.setProperty('--android-safe-bottom','" + safeBottomCss + "px');})();";
        webView.evaluateJavascript(js, null);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 4711) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            JSONObject ev = new JSONObject();
            try { ev.put("granted", ok); } catch (Exception ignored) { }
            emit("onCameraPermission", ev.toString());
        }
    }

    // ============================================================ HTTP-перехват (assets и локальные файлы)

    private static String mimeFor(String name) {
        String n = name.toLowerCase();
        int dot = n.lastIndexOf('.');
        String ext = dot >= 0 ? n.substring(dot + 1) : "";
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "gif": return "image/gif";
            case "ico": return "image/x-icon";
            case "mp3": return "audio/mpeg";
            case "m4a": return "audio/mp4";
            case "aac": return "audio/aac";
            case "flac": return "audio/flac";
            case "ogg": case "opus": return "audio/ogg";
            case "wav": return "audio/wav";
            case "webm": return "audio/webm";
            case "wma": return "audio/x-ms-wma";
            default: return "application/octet-stream";
        }
    }

    private WebResourceResponse errorResponse(int code, String message) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        ByteArrayInputStream empty = new ByteArrayInputStream(new byte[0]);
        return new WebResourceResponse("text/plain", "utf-8", code, message, headers, empty);
    }

    private WebResourceResponse serveAsset(String path) {
        String rel = path.startsWith("/") ? path.substring(1) : path;
        if (rel.isEmpty()) rel = "index.html";
        try { rel = Uri.decode(rel); } catch (Exception ignored) { }
        if (rel.contains("..") || rel.startsWith("/") || rel.contains("\\")) return errorResponse(404, "Not found");
        try {
            InputStream is = getAssets().open("www/" + rel);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mimeFor(rel), "utf-8", 200, "OK", headers, is);
        } catch (IOException e) {
            return errorResponse(404, "Not found");
        }
    }

    private WebResourceResponse serveLocalFile(File dir, String name, WebResourceRequest request) {
        try {
            if (name == null || name.isEmpty() || name.contains("/") || name.contains("\\") || name.contains("..")) {
                return errorResponse(400, "Bad name");
            }
            File f = new File(dir, name);
            String dirCanon = dir.getCanonicalPath();
            String fileCanon = f.getCanonicalPath();
            if (!fileCanon.startsWith(dirCanon + File.separator)) return errorResponse(403, "Forbidden");
            if (!f.isFile()) return errorResponse(404, "Not found");

            long total = f.length();
            long start = 0;
            long end = total - 1;
            int status = 200;
            // Chromium в WebView присылает заголовки в нижнем регистре ("range"),
            // поэтому ищем без учёта регистра — иначе медиаплеер получает 200 вместо 206
            // и падает с FFmpegDemuxer: data source error.
            String rangeHeader = null;
            Map<String, String> reqHeaders = request.getRequestHeaders();
            if (reqHeaders != null) {
                for (Map.Entry<String, String> e : reqHeaders.entrySet()) {
                    if (e.getKey() != null && e.getKey().equalsIgnoreCase("range")) { rangeHeader = e.getValue(); break; }
                }
            }
            if (rangeHeader != null) rangeHeader = rangeHeader.trim();
            if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                try {
                    String spec = rangeHeader.substring("bytes=".length()).split(",")[0].trim();
                    int dash = spec.indexOf('-');
                    if (dash >= 0) {
                        String a = spec.substring(0, dash).trim();
                        String b = spec.substring(dash + 1).trim();
                        if (a.isEmpty()) {
                            long suffix = Long.parseLong(b);
                            start = Math.max(0, total - suffix);
                        } else {
                            start = Long.parseLong(a);
                            if (!b.isEmpty()) end = Math.min(Long.parseLong(b), total - 1);
                        }
                        if (start < 0 || start > end || start >= total) {
                            Map<String, String> h = new HashMap<>();
                            h.put("Content-Range", "bytes */" + total);
                            h.put("Accept-Ranges", "bytes");
                            return new WebResourceResponse("text/plain", "utf-8", 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0]));
                        }
                        status = 206;
                    }
                } catch (Exception ignored) { start = 0; end = total - 1; status = 200; }
            }
            long length = total == 0 ? 0 : (end - start + 1);
            Map<String, String> headers = new HashMap<>();
            headers.put("Content-Type", mimeFor(name));
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Length", String.valueOf(length));
            headers.put("Cache-Control", "no-cache");
            headers.put("Access-Control-Allow-Origin", "*");
            if (status == 206) headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
            if ("HEAD".equalsIgnoreCase(request.getMethod())) {
                return new WebResourceResponse(mimeFor(name), null, status, status == 206 ? "Partial Content" : "OK", headers, new ByteArrayInputStream(new byte[0]));
            }

            FileInputStream fis = new FileInputStream(f);
            long toSkip = start;
            while (toSkip > 0) {
                long skipped = fis.skip(toSkip);
                if (skipped <= 0) break;
                toSkip -= skipped;
            }
            InputStream limited = new LimitedInputStream(fis, length);
            String reason = status == 206 ? "Partial Content" : "OK";
            return new WebResourceResponse(mimeFor(name), null, status, reason, headers, limited);
        } catch (Exception e) {
            return errorResponse(500, "Read error");
        }
    }

    private static class LimitedInputStream extends BufferedInputStream {
        private long remaining;
        LimitedInputStream(InputStream in, long limit) {
            super(in, 65536);
            remaining = limit;
        }
        @Override public int read() throws IOException {
            if (remaining <= 0) return -1;
            int b = super.read();
            if (b >= 0) remaining--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, remaining));
            if (n > 0) remaining -= n;
            return n;
        }
    }

    // ============================================================ Яндекс Музыка напрямую с телефона
    // Токен хранится в SharedPreferences, а сетевые запросы к api.music.yandex.net идут из Java:
    // так «Моя волна» работает на Android без компьютера, без CORS и без WebView-ограничений.

    private static class YandexAudioInfo {
        final String url;
        final String codec;
        final long at;
        YandexAudioInfo(String url, String codec, long at) {
            this.url = url;
            this.codec = codec;
            this.at = at;
        }
    }

    private static class DisconnectingInputStream extends FilterInputStream {
        private final HttpURLConnection conn;
        DisconnectingInputStream(InputStream in, HttpURLConnection conn) {
            super(in);
            this.conn = conn;
        }
        @Override
        public void close() throws IOException {
            try {
                super.close();
            } finally {
                try { conn.disconnect(); } catch (Exception ignored) { }
            }
        }
    }

    private String readYandexToken() {
        try {
            SharedPreferences sp = getSharedPreferences(YANDEX_AUTH_PREFS, MODE_PRIVATE);
            return sp.getString("token", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static String headerValue(Map<String, String> headers, String name) {
        if (headers == null) return null;
        for (Map.Entry<String, String> e : headers.entrySet()) {
            if (e.getKey() != null && e.getKey().equalsIgnoreCase(name)) return e.getValue();
        }
        return null;
    }

    private static byte[] readAllBytes(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            return bo.toByteArray();
        } finally {
            try { in.close(); } catch (Exception ignored) { }
        }
    }

    private WebResourceResponse yandexJsonError(int status, String code, String message) {
        try {
            JSONObject o = new JSONObject();
            o.put("error", message);
            if (code != null && !code.isEmpty()) o.put("code", code);
            byte[] body = o.toString().getBytes(StandardCharsets.UTF_8);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse("application/json", "utf-8", status, "Error", headers, new ByteArrayInputStream(body));
        } catch (Exception e) {
            return errorResponse(status, message == null ? "Error" : message);
        }
    }

    /** Прокси для JSON-запросов к api.music.yandex.net из JS (вызывается как / _yandex/api?...). */
    private WebResourceResponse serveYandexApi(Uri uri, WebResourceRequest request) {
        HttpURLConnection conn = null;
        try {
            String token = readYandexToken();
            if (token == null || token.isEmpty()) return yandexJsonError(401, "NO_TOKEN", "Яндекс Музыка не подключена на телефоне");
            String path = uri.getQueryParameter("path");
            if (path == null || !path.startsWith("/") || path.startsWith("//")) return yandexJsonError(400, "BAD_PATH", "Некорректный путь API");
            String method = uri.getQueryParameter("method");
            if (method == null || method.isEmpty()) method = request.getMethod();
            if (method == null || !(method.equals("GET") || method.equals("POST"))) return yandexJsonError(400, "BAD_METHOD", "Метод не поддерживается");
            String body = null;
            String b64 = uri.getQueryParameter("body");
            if (b64 != null && !b64.isEmpty()) {
                try { body = new String(Base64.decode(b64, Base64.DEFAULT), StandardCharsets.UTF_8); }
                catch (Exception e) { return yandexJsonError(400, "BAD_BODY", "Некорректное тело запроса"); }
            }
            URL url = new URL(YANDEX_API_BASE + path);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(40000);
            conn.setRequestMethod(method);
            conn.setRequestProperty("Authorization", "OAuth " + token);
            conn.setRequestProperty("X-Yandex-Music-Client", "YandexMusicAndroid/24023621");
            conn.setRequestProperty("User-Agent", "SpectraMusicAndroid/1.27");
            conn.setRequestProperty("Accept", "application/json");
            if (body != null) {
                byte[] data = body.getBytes(StandardCharsets.UTF_8);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setFixedLengthStreamingMode(data.length);
                OutputStream os = conn.getOutputStream();
                os.write(data);
                os.close();
            }
            int code = conn.getResponseCode();
            InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in == null) in = new ByteArrayInputStream(new byte[0]);
            byte[] data = readAllBytes(in);
            conn.disconnect();
            conn = null;
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse("application/json", "utf-8", code, code < 400 ? "OK" : "Error", headers, new ByteArrayInputStream(data));
        } catch (Exception e) {
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
            String msg = e.getMessage();
            return yandexJsonError(502, "NETWORK", msg == null || msg.isEmpty() ? "Нет связи с Яндекс Музыкой" : msg);
        }
    }

    private String mimeForYandexCodec(String codec) {
        String c = codec == null ? "" : codec.toLowerCase();
        if (c.equals("flac")) return "audio/flac";
        if (c.equals("mp3")) return "audio/mpeg";
        if (c.contains("mp4") || c.contains("aac")) return "audio/mp4";
        return "audio/mpeg";
    }

    /** Возвращает подписанную ссылку на аудио. Подпись get-file-info считается так же, как в server/yandex.mjs. */
    private YandexAudioInfo resolveYandexAudio(String trackId, String quality, String token, boolean force) throws Exception {
        String key = trackId + "|" + quality;
        long now = System.currentTimeMillis();
        YandexAudioInfo cached = yandexAudioCache.get(key);
        if (!force && cached != null && now - cached.at < 5L * 60L * 1000L) return cached;
        long ts = now / 1000L;
        String codecs = "flac,flac-mp4,aac-mp4,he-aac-mp4,aac,he-aac,mp3";
        // В подписи кодеки идут БЕЗ запятых (codecs.join('') в server/yandex.mjs),
        // а в query-параметре — через запятую. Это важно: иначе Яндекс отвечает 403 not-allowed.
        String message = ts + trackId + quality + codecs.replace(",", "") + "raw";
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("kzqU4XhfCaY6B6JTHODeq5".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String sign = Base64.encodeToString(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        if (sign.endsWith("=")) sign = sign.substring(0, sign.length() - 1);
        String qs = "ts=" + ts
                + "&trackId=" + URLEncoder.encode(trackId, "UTF-8")
                + "&quality=" + URLEncoder.encode(quality, "UTF-8")
                + "&codecs=" + URLEncoder.encode(codecs, "UTF-8")
                + "&transports=raw&sign=" + URLEncoder.encode(sign, "UTF-8");
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(YANDEX_API_BASE + "/get-file-info?" + qs).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("Authorization", "OAuth " + token);
            conn.setRequestProperty("X-Yandex-Music-Client", "YandexMusicDesktopAppWindows/5.95.0");
            conn.setRequestProperty("User-Agent", "SpectraMusicAndroid/1.27");
            int code = conn.getResponseCode();
            InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in == null) in = new ByteArrayInputStream(new byte[0]);
            byte[] raw = readAllBytes(in);
            if (code != 200) throw new IOException("Яндекс не дал ссылку на аудио (get-file-info " + code + ")");
            JSONObject j = new JSONObject(new String(raw, StandardCharsets.UTF_8));
            JSONObject result = j.optJSONObject("result");
            JSONObject di = result == null ? null : result.optJSONObject("downloadInfo");
            if (di == null && result != null) di = result.optJSONObject("download_info");
            String url = di == null ? "" : di.optString("url", "");
            if (url.isEmpty()) throw new IOException("Яндекс не вернул ссылку на аудио");
            YandexAudioInfo info = new YandexAudioInfo(url, di.optString("codec", ""), now);
            yandexAudioCache.put(key, info);
            return info;
        } finally {
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
        }
    }

    /** Потоковое аудио «Моей волны» с Range: WebView видит обычный same-origin URL и умеет перематывать. */
    private WebResourceResponse serveYandexAudio(Uri uri, WebResourceRequest request) {
        HttpURLConnection conn = null;
        try {
            String token = readYandexToken();
            if (token == null || token.isEmpty()) return errorResponse(401, "NO_TOKEN");
            String trackId = uri.getQueryParameter("track");
            if (trackId == null || !trackId.matches("[0-9]{1,20}")) return errorResponse(400, "Bad track");
            String quality = uri.getQueryParameter("quality");
            if (quality == null || !(quality.equals("hq") || quality.equals("nq") || quality.equals("lossless"))) quality = "hq";
            String range = headerValue(request.getRequestHeaders(), "range");
            boolean head = "HEAD".equalsIgnoreCase(request.getMethod());
            YandexAudioInfo info = resolveYandexAudio(trackId, quality, token, false);
            int code = 0;
            for (int attempt = 0; attempt < 2; attempt++) {
                if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
                conn = (HttpURLConnection) new URL(info.url).openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(45000);
                conn.setRequestProperty("User-Agent", "SpectraMusicAndroid/1.27");
                if (range != null) conn.setRequestProperty("Range", range.trim());
                conn.setRequestMethod(head ? "HEAD" : "GET");
                code = conn.getResponseCode();
                if ((code == 401 || code == 403) && attempt == 0) {
                    info = resolveYandexAudio(trackId, quality, token, true);
                    continue;
                }
                break;
            }
            if (code != 200 && code != 206 && code != 416) {
                if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
                return errorResponse(502, "Yandex audio HTTP " + code);
            }
            String mime = mimeForYandexCodec(info.codec);
            Map<String, String> headers = new HashMap<>();
            headers.put("Content-Type", mime);
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges");
            String cl = conn.getHeaderField("Content-Length");
            if (cl != null) headers.put("Content-Length", cl);
            String cr = conn.getHeaderField("Content-Range");
            if (cr != null) headers.put("Content-Range", cr);
            String reason = code == 206 ? "Partial Content" : (code == 416 ? "Range Not Satisfiable" : "OK");
            if (head || code == 416) {
                if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
                return new WebResourceResponse(mime, null, code, reason, headers, new ByteArrayInputStream(new byte[0]));
            }
            InputStream up = conn.getInputStream();
            return new WebResourceResponse(mime, null, code, reason, headers, new DisconnectingInputStream(up, conn));
        } catch (Exception e) {
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
            String msg = e.getMessage();
            return errorResponse(502, msg == null || msg.isEmpty() ? "Yandex audio error" : msg);
        }
    }

    // ============================================================ мост JS <-> Java

    private void emit(final String fn, final String json) {
        final String js = "window.__omNative && window.__omNative." + fn + " && window.__omNative." + fn + "(" + JSONObject.quote(json) + ");";
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(js, null);
        });
    }

    private class Bridge {
        @JavascriptInterface public String playbackDebug() { try { return PlaybackService.getPlaybackDebug(); } catch (Throwable t) { return "debug-error " + t; } }

        @JavascriptInterface
        public String getLanIp() {
            try {
                String fallback = "";
                for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                    for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                        InetAddress a = ia.getAddress();
                        if (!(a instanceof Inet4Address)) continue;
                        String ip = a.getHostAddress();
                        if (ip == null || ip.startsWith("127.") || ip.startsWith("169.254.")) continue;
                        if (a.isSiteLocalAddress()) return ip;
                        if (fallback.isEmpty()) fallback = ip;
                    }
                }
                return fallback;
            } catch (Throwable t) { return ""; }
        }

        @JavascriptInterface
        public void stopTvPairing() {
            DatagramSocket old = tvPairSocket; tvPairSocket = null;
            if (old != null) { try { old.close(); } catch (Throwable ignored) { } }
        }

        /** TV side: listen on UDP 8762 for a phone that sends the PC connection URL after scanning TV's QR. */
        @JavascriptInterface
        public boolean startTvPairing() {
            stopTvPairing();
            try {
                final DatagramSocket sock = new DatagramSocket(8762);
                tvPairSocket = sock;
                Thread th = new Thread(() -> {
                    byte[] buf = new byte[8192];
                    long deadline = System.currentTimeMillis() + 10 * 60 * 1000L;
                    try {
                        sock.setSoTimeout(1000);
                        while (tvPairSocket == sock && System.currentTimeMillis() < deadline) {
                            DatagramPacket packet = new DatagramPacket(buf, buf.length);
                            try { sock.receive(packet); } catch (SocketTimeoutException te) { continue; }
                            String raw = new String(packet.getData(), packet.getOffset(), packet.getLength(), StandardCharsets.UTF_8);
                            JSONObject o = new JSONObject(raw);
                            if (!"spectra-tv-connect".equals(o.optString("t"))) continue;
                            String url = o.optString("url", "");
                            String pin = o.optString("pin", "");
                            if (!(url.startsWith("http://") || url.startsWith("https://"))) continue;
                            JSONObject ev = new JSONObject(); ev.put("url", url); ev.put("pin", pin);
                            emit("onTvPairing", ev.toString());
                            break;
                        }
                    } catch (Throwable ignored) { }
                    finally { try { sock.close(); } catch (Throwable ignored) { } if (tvPairSocket == sock) tvPairSocket = null; }
                }, "spectra-tv-pair");
                th.setDaemon(true); th.start();
                return true;
            } catch (Throwable t) { return false; }
        }

        /** Phone side: send the PC connection URL to the TV whose QR was scanned. */
        @JavascriptInterface
        public boolean sendTvPairing(String host, int port, String url, String pin) {
            DatagramSocket s = null;
            try {
                if (host == null || host.trim().isEmpty() || url == null || !url.startsWith("http")) return false;
                JSONObject o = new JSONObject(); o.put("t", "spectra-tv-connect"); o.put("url", url); o.put("pin", pin == null ? "" : pin);
                byte[] b = o.toString().getBytes(StandardCharsets.UTF_8);
                s = new DatagramSocket();
                s.send(new DatagramPacket(b, b.length, InetAddress.getByName(host), port));
                return true;
            } catch (Throwable t) { return false; }
            finally { if (s != null) { try { s.close(); } catch (Throwable ignored) { } } }
        }
        @JavascriptInterface
        public void setSystemBarsTheme(final String color, final boolean lightBackground) {
            int parsed = Color.BLACK;
            try {
                if (color != null && color.startsWith("#")) parsed = Color.parseColor(color);
            } catch (Exception ignored) { }
            systemNavColor = parsed;
            systemLightBars = lightBackground;
            runOnUiThread(() -> {
                try { applySystemBarAppearance(getWindow()); } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public String getLocalFiles() {
            JSONObject out = new JSONObject();
            JSONObject tracks = new JSONObject();
            JSONObject covers = new JSONObject();
            JSONObject sizes = new JSONObject();
            try {
                File[] tf = tracksDir.listFiles();
                if (tf != null) {
                    for (File f : tf) {
                        String n = f.getName();
                        if (n.endsWith(".part")) continue;
                        int dot = n.lastIndexOf('.');
                        if (dot <= 0) continue;
                        String id = n.substring(0, dot);
                        String ext = n.substring(dot + 1);
                        if (id.matches("[a-f0-9]{8,32}") && ext.matches("[a-z0-9]{2,5}")) {
                            tracks.put(id, ext);
                            sizes.put(id, f.length());
                        }
                    }
                }
                File[] cf = coversDir.listFiles();
                if (cf != null) {
                    for (File f : cf) {
                        String n = f.getName();
                        if (n.endsWith(".part")) continue;
                        if (n.matches("[a-f0-9]{8,64}\\.(jpg|jpeg|png|webp|gif)")) covers.put(n, true);
                    }
                }
            } catch (Exception ignored) { }
            try {
                out.put("tracks", tracks);
                out.put("covers", covers);
                out.put("sizes", sizes);
            } catch (Exception ignored) { }
            return out.toString();
        }

        @JavascriptInterface
        public void setYandexToken(final String token) {
            try {
                SharedPreferences sp = getSharedPreferences(YANDEX_AUTH_PREFS, MODE_PRIVATE);
                sp.edit().putString("token", token == null ? "" : token.trim()).apply();
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public String getYandexToken() {
            return readYandexToken();
        }

        @JavascriptInterface
        public void clearYandexToken() {
            try {
                SharedPreferences sp = getSharedPreferences(YANDEX_AUTH_PREFS, MODE_PRIVATE);
                sp.edit().remove("token").apply();
            } catch (Exception ignored) { }
            try { yandexAudioCache.clear(); } catch (Exception ignored) { }
        }

        private String yandexAudioUrlResult(final String trackId, final String quality, final boolean force) {
            JSONObject out = new JSONObject();
            try {
                if (trackId == null || !trackId.matches("[0-9]{1,20}")) {
                    out.put("error", "Некорректный трек");
                } else {
                    String q = quality;
                    if (q == null || !(q.equals("hq") || q.equals("nq") || q.equals("lossless"))) q = "hq";
                    String token = readYandexToken();
                    if (token == null || token.isEmpty()) out.put("error", "Яндекс Музыка не подключена на телефоне");
                    else {
                        YandexAudioInfo info = resolveYandexAudio(trackId, q, token, force);
                        out.put("url", info.url);
                        out.put("codec", info.codec);
                    }
                }
            } catch (Exception e) {
                try { out.put("error", e.getMessage() == null ? "Не удалось получить ссылку на аудио" : e.getMessage()); } catch (Exception ignored) { }
            }
            return out.toString();
        }

        /**
         * Синхронно возвращает подписанный URL аудио Яндекса для прямого воспроизведения в &lt;audio&gt;
         * без прокси через WebView (меньше точек отказа на Android).
         */
        @JavascriptInterface
        public String yandexAudioUrl(final String trackId, final String quality) {
            return yandexAudioUrlResult(trackId, quality, false);
        }

        @JavascriptInterface
        public String refreshYandexAudioUrl(final String trackId, final String quality) {
            return yandexAudioUrlResult(trackId, quality, true);
        }

        @JavascriptInterface
        public boolean downloadTrack(final String id, final String url, final String ext, final String pin) {
            if (id == null || !id.matches("[a-f0-9]{8,32}")) return false;
            if (ext == null || !ext.matches("mp3|m4a|flac|ogg|opus|aac|wav|webm")) return false;
            if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return false;
            cancelDownloads = false;
            downloadPool.execute(() -> doDownloadTrack(id, url, ext, pin == null ? "" : pin));
            return true;
        }

        @JavascriptInterface
        public void downloadCover(final String key, final String url, final String pin) {
            if (key == null || !key.matches("[a-f0-9]{8,64}\\.(jpg|jpeg|png|webp|gif|txt)")) return;
            if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
            coverPool.execute(() -> doDownloadCover(key, url, pin == null ? "" : pin));
        }

        @JavascriptInterface
        public boolean deleteTrack(String id) {
            if (id == null || !id.matches("[a-f0-9]{8,32}")) return false;
            boolean ok = true;
            File[] tf = tracksDir.listFiles();
            if (tf != null) {
                for (File f : tf) if (f.getName().startsWith(id + ".")) ok = f.delete() && ok;
            }
            return ok;
        }

        @JavascriptInterface
        public void startDiscovery() {
            netPool.execute(() -> doDiscovery());
        }

        @JavascriptInterface
        public void stopDiscovery() {
            DatagramSocket s = discoverySocket;
            discoverySocket = null;
            if (s != null) { try { s.close(); } catch (Exception ignored) { } }
        }

        @JavascriptInterface
        public void cancelDownloads() {
            cancelDownloads = true;
            HttpURLConnection c = currentConnection;
            if (c != null) { try { c.disconnect(); } catch (Exception ignored) { } }
        }

        @JavascriptInterface
        public void openExternal(final String url) {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "Не удалось открыть ссылку", Toast.LENGTH_SHORT).show(); }
            });
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, String.valueOf(msg), Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public String getVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return "1.1.0"; }
        }

        @JavascriptInterface
        public String getDeviceName() { return Build.MANUFACTURER + " " + Build.MODEL; }

        @JavascriptInterface
        public int getVersionCode() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) { return 0; }
        }

        /** Скачивает APK с компьютера (из раздела «Синхронизация») и открывает системный установщик. */
        @JavascriptInterface
        public boolean installUpdate(final String url, final String pin, final String expectedSha) {
            if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return false;
            netPool.execute(() -> doDownloadAndInstallUpdate(url, pin == null ? "" : pin, expectedSha == null ? "" : expectedSha));
            return true;
        }

        @JavascriptInterface
        public boolean hasCameraPermission() {
            try { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
            catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void requestCameraPermission() {
            runOnUiThread(() -> {
                try { requestPermissions(new String[]{Manifest.permission.CAMERA}, 4711); }
                catch (Exception e) { emit("onCameraPermission", "{\"granted\":false}"); }
            });
        }

        /** Включает/выключает foreground-сервис, чтобы музыка не замолкала в свёрнутом приложении. */
        @JavascriptInterface
        public void setPlaybackState(final boolean playing) {
            runOnUiThread(() -> {
                try {
                    Intent si = new Intent(MainActivity.this, PlaybackService.class);
                    if (playing) {
                        if (!PlaybackService.isRunning) {
                            si.setAction(PlaybackService.ACTION_START);
                            if (Build.VERSION.SDK_INT >= 26) startForegroundService(si); else startService(si);
                        }
                    } else {
                        stopService(si);
                    }
                } catch (Exception ignored) { }
            });
        }

        /** Метаданные и состояние плеера для медиа-уведомления / экрана блокировки. */
        @JavascriptInterface
        public void updateMediaInfo(final String json) {
            runOnUiThread(() -> {
                try { PlaybackService.setInfo(json); } catch (Exception ignored) { }
            });
        }
    }

    // ============================================================ обновление APK с компьютера

    private void emitUpdate(JSONObject ev) { emit("onUpdate", ev.toString()); }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private void doDownloadAndInstallUpdate(String url, String pin, String expectedSha) {
        JSONObject ev = new JSONObject();
        File tmp = new File(getCacheDir(), "update.apk.part");
        File apk = new File(getCacheDir(), "update.apk");
        HttpURLConnection conn = null;
        FileOutputStream fos = null;
        InputStream in = null;
        try {
            ev.put("status", "downloading");
            ev.put("progress", 0);
            emitUpdate(ev);
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(60000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "SpectraMusicAndroid/1.1");
            if (pin != null && !pin.isEmpty()) conn.setRequestProperty("X-OffMusic-Pin", pin);
            int code = conn.getResponseCode();
            if (code == 401) throw new IOException("PIN_REQUIRED");
            if (code != 200) throw new IOException("HTTP " + code);
            long total = conn.getContentLengthLong();
            if (total > 200L * 1024 * 1024) throw new IOException("Слишком большой файл обновления");
            in = new BufferedInputStream(conn.getInputStream(), 65536);
            fos = new FileOutputStream(tmp);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[65536];
            long got = 0, last = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                fos.write(buf, 0, n);
                md.update(buf, 0, n);
                got += n;
                long now = System.currentTimeMillis();
                if (now - last > 250) {
                    last = now;
                    ev.put("progress", total > 0 ? Math.min(0.99, (double) got / total) : 0);
                    emitUpdate(ev);
                }
            }
            fos.flush();
            fos.close();
            fos = null;
            in.close();
            in = null;
            String sha = toHex(md.digest());
            if (expectedSha != null && !expectedSha.isEmpty() && !expectedSha.equalsIgnoreCase(sha)) {
                throw new IOException("Контрольная сумма APK не совпала");
            }
            if (apk.exists()) apk.delete();
            if (!tmp.renameTo(apk)) throw new IOException("Не удалось сохранить APK");
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                JSONObject p = new JSONObject();
                p.put("status", "permission");
                emitUpdate(p);
                Intent si = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                si.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                runOnUiThread(() -> { try { startActivity(si); } catch (Exception ignored) { } });
                return;
            }
            JSONObject ins = new JSONObject();
            ins.put("status", "installing");
            emitUpdate(ins);
            UpdateProvider.apkFile = apk;
            Uri uri = new Uri.Builder().scheme("content").authority("com.offmusic.app.update").appendPath("update.apk").build();
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            runOnUiThread(() -> {
                try { startActivity(i); }
                catch (Exception ex) {
                    JSONObject e2 = new JSONObject();
                    try { e2.put("status", "error"); e2.put("error", "Не удалось открыть установщик: " + ex.getMessage()); } catch (Exception ignored) { }
                    emitUpdate(e2);
                }
            });
        } catch (Exception e) {
            try { if (fos != null) fos.close(); } catch (Exception ignored) { }
            try { if (in != null) in.close(); } catch (Exception ignored) { }
            try { if (tmp.exists()) tmp.delete(); } catch (Exception ignored) { }
            try {
                ev.put("status", "error");
                ev.put("error", e.getMessage() != null ? e.getMessage() : "Ошибка скачивания обновления");
                emitUpdate(ev);
            } catch (Exception ignored) { }
        } finally {
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
        }
    }

    // ============================================================ загрузка файлов с компьютера

    private void doDownloadTrack(String id, String url, String ext, String pin) {
        JSONObject ev = new JSONObject();
        File tmp = new File(tracksDir, id + "." + ext + ".part");
        File dest = new File(tracksDir, id + "." + ext);
        HttpURLConnection conn = null;
        FileOutputStream fos = null;
        InputStream in = null;
        try {
            ev.put("id", id);
            conn = (HttpURLConnection) new URL(url).openConnection();
            currentConnection = conn;
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(60000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "OffMusicAndroid/1.0");
            if (pin != null && !pin.isEmpty()) conn.setRequestProperty("X-OffMusic-Pin", pin);
            int code = conn.getResponseCode();
            if (code == 401) throw new IOException("PIN_REQUIRED");
            if (code != 200) throw new IOException("HTTP " + code);
            long total = conn.getContentLengthLong();
            in = new BufferedInputStream(conn.getInputStream(), 65536);
            fos = new FileOutputStream(tmp);
            byte[] buf = new byte[65536];
            long got = 0;
            long lastReport = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                if (cancelDownloads) throw new IOException("Отменено");
                fos.write(buf, 0, n);
                got += n;
                long now = System.currentTimeMillis();
                if (now - lastReport > 250) {
                    lastReport = now;
                    ev.put("status", "progress");
                    ev.put("progress", total > 0 ? Math.min(0.99, (double) got / total) : 0);
                    emit("onDownload", ev.toString());
                }
            }
            fos.flush();
            fos.close();
            fos = null;
            in.close();
            in = null;
            // Обязательная проверка целостности: если сервер перезапустился/связь оборвалась,
            // чтение может завершиться с EOF на середине файла. Такой «огрызок» нельзя
            // сохранять как скачанный трек — иначе телефон считает его локальным и не перекачивает.
            if (got <= 0) throw new IOException("Пустой файл");
            if (total > 0 && got != total) throw new IOException("Файл скачан не полностью (" + got + " из " + total + " байт)");
            if (dest.exists()) dest.delete();
            if (!tmp.renameTo(dest)) throw new IOException("Не удалось сохранить файл");
            // удаляем прежний файл этого трека с другим расширением (например, старый .m4a после перехода на .mp3)
            try {
                File[] leftovers = tracksDir.listFiles();
                if (leftovers != null) {
                    for (File f : leftovers) {
                        String nm = f.getName();
                        if (!nm.equals(dest.getName()) && nm.startsWith(id + ".")) { try { f.delete(); } catch (Exception ignored) { } }
                    }
                }
            } catch (Exception ignored) { }
            ev.remove("progress");
            ev.put("status", "done");
            ev.put("size", got);
            emit("onDownload", ev.toString());
        } catch (Exception e) {
            try { if (fos != null) fos.close(); } catch (Exception ignored) { }
            try { if (in != null) in.close(); } catch (Exception ignored) { }
            try { if (tmp.exists()) tmp.delete(); } catch (Exception ignored) { }
            try {
                ev.put("id", id);
                ev.put("status", "error");
                ev.put("error", e.getMessage() != null ? e.getMessage() : "Ошибка загрузки");
                emit("onDownload", ev.toString());
            } catch (Exception ignored) { }
        } finally {
            currentConnection = null;
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
        }
    }

    private void doDownloadCover(String key, String url, String pin) {
        File tmp = new File(coversDir, key + ".part");
        File dest = new File(coversDir, key);
        HttpURLConnection conn = null;
        FileOutputStream fos = null;
        InputStream in = null;
        boolean ok = false;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(20000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "OffMusicAndroid/1.0");
            if (pin != null && !pin.isEmpty()) conn.setRequestProperty("X-OffMusic-Pin", pin);
            if (conn.getResponseCode() == 200) {
                long total = conn.getContentLengthLong();
                in = new BufferedInputStream(conn.getInputStream(), 16384);
                fos = new FileOutputStream(tmp);
                byte[] buf = new byte[16384];
                long got = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancelDownloads) throw new IOException("Отменено");
                    fos.write(buf, 0, n);
                    got += n;
                    if (got > 8 * 1024 * 1024) throw new IOException("Слишком большой файл обложки");
                }
                fos.close();
                fos = null;
                in.close();
                in = null;
                if (total > 0 && got != total) throw new IOException("Обложка скачана не полностью");
                if (dest.exists()) dest.delete();
                ok = got > 0 && tmp.renameTo(dest);
            }
        } catch (Exception ignored) {
            ok = false;
        } finally {
            try { if (fos != null) fos.close(); } catch (Exception ignored) { }
            try { if (in != null) in.close(); } catch (Exception ignored) { }
            if (!ok) { try { if (tmp.exists()) tmp.delete(); } catch (Exception ignored) { } }
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) { } }
        }
        JSONObject ev = new JSONObject();
        try {
            ev.put("key", key);
            ev.put("ok", ok);
        } catch (Exception ignored) { }
        emit("onCover", ev.toString());
    }

    // ============================================================ поиск сервера в LAN (UDP broadcast)

    private void doDiscovery() {
        DatagramSocket s = null;
        WifiManager.MulticastLock lock = null;
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                lock = wm.createMulticastLock("offmusic");
                lock.setReferenceCounted(true);
                lock.acquire();
            }
            s = new DatagramSocket();
            s.setBroadcast(true);
            s.setSoTimeout(500);
            discoverySocket = s;
            byte[] msg = "{\"type\":\"offmusic.discover\",\"v\":1}".getBytes(StandardCharsets.UTF_8);
            Set<String> targets = new LinkedHashSet<>();
            targets.add("255.255.255.255");
            try {
                List<NetworkInterface> nis = Collections.list(NetworkInterface.getNetworkInterfaces());
                for (NetworkInterface ni : nis) {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                    for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                        InetAddress a = ia.getAddress();
                        if (!(a instanceof Inet4Address)) continue;
                        short prefix = ia.getNetworkPrefixLength();
                        if (prefix <= 0 || prefix >= 32) continue;
                        int ip = toInt(a.getAddress());
                        int mask = 0xffffffff << (32 - prefix);
                        int bc = ip | ~mask;
                        targets.add(intToIp(bc));
                    }
                }
            } catch (Exception ignored) { }
            Map<String, JSONObject> found = new LinkedHashMap<>();
            for (int round = 0; round < 4 && found.isEmpty(); round++) {
                if (discoverySocket != s) break;
                for (String target : targets) {
                    try {
                        s.send(new DatagramPacket(msg, msg.length, InetAddress.getByName(target), DISCOVERY_PORT));
                    } catch (Exception ignored) { }
                }
                long until = System.currentTimeMillis() + 900;
                while (System.currentTimeMillis() < until) {
                    if (discoverySocket != s) break;
                    try {
                        byte[] buf = new byte[2048];
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        s.receive(p);
                        String str = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                        JSONObject o = new JSONObject(str);
                        if ("offmusic.server".equals(o.optString("type"))) {
                            String address = p.getAddress().getHostAddress();
                            int port = o.optInt("port", 8740);
                            JSONObject item = new JSONObject();
                            item.put("name", o.optString("name", "OffMusic"));
                            item.put("address", address);
                            item.put("port", port);
                            found.put(address + ":" + port, item);
                        }
                    } catch (SocketTimeoutException te) {
                        break;
                    } catch (Exception ignored) { }
                }
            }
            JSONArray arr = new JSONArray();
            for (JSONObject o : found.values()) arr.put(o);
            emit("onDiscovered", arr.toString());
        } catch (Exception e) {
            emit("onDiscovered", "[]");
        } finally {
            if (discoverySocket == s) discoverySocket = null;
            if (s != null) { try { s.close(); } catch (Exception ignored) { } }
            if (lock != null) { try { lock.release(); } catch (Exception ignored) { } }
        }
    }

    private static int toInt(byte[] b) {
        return ((b[0] & 0xff) << 24) | ((b[1] & 0xff) << 16) | ((b[2] & 0xff) << 8) | (b[3] & 0xff);
    }

    private static String intToIp(int i) {
        return ((i >> 24) & 0xff) + "." + ((i >> 16) & 0xff) + "." + ((i >> 8) & 0xff) + "." + (i & 0xff);
    }

    // ============================================================ жизненный цикл

    @Override
    public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        webView.evaluateJavascript("window.__omBack ? String(window.__omBack()) : 'false'", value -> {
            boolean handled = value != null && value.replace("\"", "").equals("true");
            if (!handled) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        cancelDownloads = true;
        cancelDiscoverySocket();
        PlaybackService.listener = null;
        try { stopService(new Intent(MainActivity.this, PlaybackService.class)); } catch (Exception ignored) { }
        try { if (webView != null) { webView.loadUrl("about:blank"); webView.destroy(); } } catch (Exception ignored) { }
        downloadPool.shutdownNow();
        coverPool.shutdownNow();
        netPool.shutdownNow();
        super.onDestroy();
    }

    private void cancelDiscoverySocket() {
        DatagramSocket s = discoverySocket;
        discoverySocket = null;
        if (s != null) { try { s.close(); } catch (Exception ignored) { } }
    }
}
