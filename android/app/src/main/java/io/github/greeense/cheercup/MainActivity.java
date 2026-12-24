package io.github.greeense.cheercup;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 앱 안에 넣어 둔 웹 게임을 전체 화면으로 보여 준다. 게임 규칙과 화면은 모두 ../src 의 웹 코드가 한다. */
public class MainActivity extends Activity {
    // 진짜 인터넷 주소가 아니다. 저장된 방이 이 주소에 묶여 있으므로 바꾸면 안 된다.
    private static final String HOST = "cheercup.invalid";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PICK_PHOTO = 1;

    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json",
            "png", "image/png", "jpg", "image/jpeg", "svg", "image/svg+xml", "woff2", "font/woff2");

    private WebView web;
    private ValueCallback<Uri[]> photoWaiting;
    private int keyboard; // 화면 키보드 높이 (px). 0이면 닫힘

    // 지금 쓰는 칸의 아래쪽 위치 (화면 높이를 1로 본 값)
    private static final String FIELD_BOTTOM =
            "(e => e && e.matches('input, textarea') ? e.getBoundingClientRect().bottom / innerHeight : 0)(document.activeElement)";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // 이야기하는 동안 화면이 꺼지지 않게
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::askExit);
        }
        openGame();
    }

    private void openGame() {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.around));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings set = web.getSettings();
        set.setJavaScriptEnabled(true);
        set.setDomStorageEnabled(true); // 방 저장 (localStorage)
        set.setMediaPlaybackRequiresUserGesture(false);
        set.setAllowFileAccess(false);
        set.setAllowContentAccess(true); // 고른 참가자 사진을 읽는 데 필요하다
        set.setTextZoom(100); // 기기의 큰 글씨 설정 때문에 화면이 어긋나지 않게
        web.setWebViewClient(new GameFiles());
        web.setWebChromeClient(new PhotoChooser());
        web.addJavascriptInterface(new Bridge(), "CheerCupApp");
        if (Build.VERSION.SDK_INT >= 30) {
            web.setOnApplyWindowInsetsListener((view, insets) -> {
                keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
                liftField();
                return view.onApplyWindowInsets(insets);
            });
        }
        setContentView(web);
        web.loadUrl(HOME);
    }

    /** 전체 화면에서는 키보드가 쓰는 칸을 가린다. 칸이 키보드 바로 위에 오도록 게임 화면을 올린다. */
    private void liftField() {
        if (keyboard == 0) {
            web.setTranslationY(0);
            return;
        }
        web.evaluateJavascript(FIELD_BOTTOM, answer -> {
            float bottom;
            try {
                bottom = Float.parseFloat(answer) * web.getHeight();
            } catch (NumberFormatException e) {
                return;
            }
            float gap = 16 * getResources().getDisplayMetrics().density;
            float over = bottom + gap - (web.getHeight() - keyboard);
            web.setTranslationY(keyboard == 0 ? 0 : -Math.max(0, Math.min(over, keyboard)));
        });
    }

    /** 게임이 달라는 파일을 앱 안에서 꺼내 준다. 다른 주소는 열지 않는다. */
    private class GameFiles extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String scheme = url.getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null;
            String path = url.getPath();
            if (HOST.equals(url.getHost()) && path != null) {
                String type = TYPES.getOrDefault(path.substring(path.lastIndexOf('.') + 1), "application/octet-stream");
                boolean text = type.startsWith("text/") || type.equals("application/json") || type.equals("image/svg+xml");
                try {
                    return new WebResourceResponse(type, text ? "utf-8" : null, getAssets().open("game" + path));
                } catch (IOException e) {
                    // 아래에서 "없음"으로 답한다
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            // 키보드를 연 채 다른 칸으로 옮겨 갈 때도 다시 맞춘다
            view.evaluateJavascript("document.addEventListener('focusin', () => CheerCupApp.fieldChanged())", null);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // 메모리가 모자라 화면이 죽으면 게임을 다시 연다. 방은 그때그때 저장되어 있다.
            view.destroy();
            openGame();
            return true;
        }
    }

    /** 참가자 사진 고르기 */
    private class PhotoChooser extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (photoWaiting != null) photoWaiting.onReceiveValue(null);
            photoWaiting = callback;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            try {
                startActivityForResult(pick, PICK_PHOTO);
            } catch (ActivityNotFoundException e) {
                photoWaiting = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_PHOTO || photoWaiting == null) return;
        photoWaiting.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        photoWaiting = null;
    }

    /** 웹 코드가 부르는 것 (src/saveFile.js) */
    private class Bridge {
        @JavascriptInterface
        public void fieldChanged() {
            runOnUiThread(() -> {
                if (keyboard > 0) liftField();
            });
        }

        /** 글을 다운로드 폴더에 파일로 남긴다. */
        @JavascriptInterface
        public boolean saveFile(String name, String text) {
            ContentValues about = new ContentValues();
            about.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            about.put(MediaStore.MediaColumns.MIME_TYPE, "text/plain");
            about.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri file = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about);
            if (file == null) return false;
            try (OutputStream out = getContentResolver().openOutputStream(file)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
                return true;
            } catch (IOException e) {
                getContentResolver().delete(file, null, null);
                return false;
            }
        }
    }

    /** 뒤로 가기를 잘못 눌러도 게임이 바로 꺼지지 않게 묻는다. */
    private void askExit() {
        web.evaluateJavascript("document.documentElement.lang", lang -> {
            if (isFinishing()) return;
            boolean en = "\"en\"".equals(lang);
            new AlertDialog.Builder(this)
                    .setMessage(en ? "Close Cheer Cup!?\nYour game is saved." : "Cheer Cup!을 끌까요?\n하던 게임은 저장되어 있어요.")
                    .setPositiveButton(en ? "Close" : "끄기", (d, w) -> finishAndRemoveTask())
                    .setNegativeButton(en ? "Keep playing" : "계속하기", null)
                    .show();
        });
    }

    @Override
    @SuppressWarnings("deprecation") // 안드로이드 12까지는 이쪽으로 온다
    public void onBackPressed() {
        askExit();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    /** 위아래 시스템 줄을 숨긴다. 화면 끝을 쓸면 잠깐 나온다. */
    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        web.onPause(); // 다른 앱을 보는 동안 소리와 그림을 멈춘다
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
