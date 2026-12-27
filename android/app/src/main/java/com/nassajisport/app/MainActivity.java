package com.nassajisport.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * The whole app: the site in a WebView, made to feel like an app — a splash until the first page
 * is drawn, pull to refresh, the back button walking back through pages, links to other sites and
 * apps (Telegram, Instagram, phone numbers) opening outside, downloads (story cards), photo
 * uploads, full-screen video and a friendly page when there is no connection.
 */
public class MainActivity extends Activity {
    private static final String SITE = BuildConfig.SITE;
    private static final int FILE_REQUEST = 1;
    private static final int MIC_REQUEST = 4;

    private WebView web;
    private SwipeRefreshLayout refresh;
    private ProgressBar progress;
    /** Over everything until the first page is drawn. */
    private LoadingView loading;
    private FrameLayout fullscreen;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private ValueCallback<Uri[]> fileCallback;
    private long lastBack;
    /** The page asked for the microphone and the fan is answering Android's question. */
    private PermissionRequest micRequest;
    /** The fan is in a voice room. */
    private boolean voice;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_main);
        web = findViewById(R.id.web);
        refresh = findViewById(R.id.refresh);
        progress = findViewById(R.id.progress);
        loading = findViewById(R.id.loading);
        fullscreen = findViewById(R.id.fullscreen);

        // Android 15 draws apps under the status and navigation bars: keep the page clear of them.
        View root = findViewById(R.id.root);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int top, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                top = bars.top;
                bottom = bars.bottom;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(0, top, 0, bottom);
            return insets;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // muted video ads play like on the site
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        // The site can tell it is inside the app (no "install the app" offer there).
        s.setUserAgentString(s.getUserAgentString() + " NassajiSportApp/" + BuildConfig.VERSION_NAME);
        web.setBackgroundColor(Color.parseColor("#0b0b0d"));
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Voice(), "NassajiVoice");
        web.setDownloadListener((url, userAgent, disposition, mime, length) -> download(url, userAgent, disposition, mime));

        refresh.setColorSchemeColors(Color.parseColor("#731627"));
        refresh.setProgressBackgroundColorSchemeColor(Color.parseColor("#f3e6d0"));
        refresh.setOnChildScrollUpCallback((parent, child) -> web.getScrollY() > 0);
        refresh.setOnRefreshListener(() -> web.reload());

        if (state != null) web.restoreState(state);
        else web.loadUrl(startUrl(getIntent()));
    }

    /**
     * Notifications: ask once on Android 13+, keep the 15-minute check scheduled, and check now
     * (the first check only notes the newest message). Runs once the first page is showing.
     */
    private void afterFirstPage() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !getSharedPreferences("notices", MODE_PRIVATE).getBoolean("asked", false)) {
            getSharedPreferences("notices", MODE_PRIVATE).edit().putBoolean("asked", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
        }
        Context app = getApplicationContext();
        new Thread(() -> {
            try {
                NoticeJob.schedule(app);
                NoticeJob.checkNow(app);
            } catch (Exception ignored) {
            }
        }).start();
    }

    /** The site's home, or the site link the app was opened with. */
    private String startUrl(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data != null && isSite(data)) return data.toString();
        return SITE + "/?source=app";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getData() != null && isSite(intent.getData())) web.loadUrl(intent.getData().toString());
    }

    private static final String HOST = Uri.parse(SITE).getHost();

    private static boolean isSite(Uri u) {
        String h = u.getHost();
        return h != null && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))
                && (h.equals(HOST) || h.equals("www." + HOST));
    }

    /** Another site or app: Telegram, Instagram, a phone number, an ad's page. */
    private void openOutside(Uri uri) {
        Intent i = "tel".equals(uri.getScheme()) ? new Intent(Intent.ACTION_DIAL, uri) : new Intent(Intent.ACTION_VIEW, uri);
        if ("intent".equals(uri.getScheme())) {
            try {
                i = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
            } catch (Exception e) {
                return;
            }
        }
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_app, Toast.LENGTH_SHORT).show();
        }
    }

    /** Called by the voice rooms' page (window.NassajiVoice): keeps the sound on in the background. */
    private class Voice {
        @JavascriptInterface
        public void start(String title) {
            runOnUiThread(() -> setVoice(true, title));
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> setVoice(false, null));
        }
    }

    private void setVoice(boolean on, String title) {
        if (!on && !voice) return;
        voice = on;
        // Pulling the page down would reload it and leave the room.
        refresh.setEnabled(!on);
        if (on) VoiceService.start(this, title);
        else VoiceService.stop(this);
    }

    private boolean micAllowed() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != MIC_REQUEST || micRequest == null) return;
        if (micAllowed()) micRequest.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else micRequest.deny();
        micRequest = null;
    }

    private class Client extends WebViewClient {
        private boolean shown;

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (isSite(u)) return false;
            openOutside(u);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            setVoice(false, null); // a new document: the room of the old one is gone
            if (shown) progress.setVisibility(View.VISIBLE);
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            show();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            progress.setVisibility(View.GONE);
            refresh.setRefreshing(false);
            show();
            CookieManager.getInstance().flush();
        }

        /** The first page is on screen. */
        private void show() {
            if (shown) return;
            shown = true;
            getWindow().setBackgroundDrawable(null);
            loading.finish();
            // Only now, so nothing competes with the first page: the notification permission and check.
            afterFirstPage();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (!req.isForMainFrame()) return;
            String failed = req.getUrl().toString();
            view.loadDataWithBaseURL(SITE + "/", offlinePage(failed), "text/html", "utf-8", failed);
            show();
        }
    }

    private String offlinePage(String retryUrl) {
        try (InputStream in = getAssets().open("offline.html"); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            String safe = isSite(Uri.parse(retryUrl)) ? retryUrl.replace("\\", "").replace("\"", "%22") : SITE + "/";
            return out.toString(StandardCharsets.UTF_8.name()).replace("__URL__", safe);
        } catch (Exception e) {
            return "<p dir=rtl>اتصال برقرار نیست.</p>";
        }
    }

    private class Chrome extends WebChromeClient {
        /** The microphone, for the site's own pages only (never the camera, never another site's frame). */
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean mic = java.util.Arrays.equals(request.getResources(), new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            if (!mic || !isSite(request.getOrigin())) {
                request.deny();
            } else if (micAllowed()) {
                request.grant(request.getResources());
            } else {
                if (micRequest != null) micRequest.deny();
                micRequest = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC_REQUEST);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request == micRequest) micRequest = null;
        }

        @Override
        public void onProgressChanged(WebView view, int p) {
            progress.setProgress(p);
            loading.setTarget(p);
            if (p >= 100) progress.setVisibility(View.GONE);
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customView = view;
            customViewCallback = callback;
            fullscreen.addView(view);
            fullscreen.setVisibility(View.VISIBLE);
            fullscreen.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override
        public void onHideCustomView() {
            if (customView == null) return;
            fullscreen.removeView(customView);
            fullscreen.setVisibility(View.GONE);
            fullscreen.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            customView = null;
            if (customViewCallback != null) customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == FILE_REQUEST && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(request, result, data);
    }

    /** Story cards and other files the site offers: saved to Downloads, signed in like the page. */
    private void download(String url, String userAgent, String disposition, String mime) {
        if (Build.VERSION.SDK_INT <= 28 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 2);
            return;
        }
        try {
            String name = URLUtil.guessFileName(url, disposition, mime);
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setMimeType(mime);
            r.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
            r.addRequestHeader("User-Agent", userAgent);
            r.setTitle(name);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(this, R.string.download_started, Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            openOutside(Uri.parse(url));
        }
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            new Chrome().onHideCustomView();
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        // On the first page: a second press within two seconds leaves the app.
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) {
            super.onBackPressed();
        } else {
            lastBack = now;
            Toast.makeText(this, R.string.press_back_again, Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (!voice) web.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        setVoice(false, null);
        web.destroy();
        super.onDestroy();
    }
}
