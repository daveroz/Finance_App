package app.tripplanner;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * The trip planner, full screen. The web app at the root of the repository is bundled in the APK's assets and served
 * from https://appassets.androidplatform.net (the host Android sets aside for an app's own files), so it has a proper
 * origin for its saved trips, works offline and only goes online for exchange rates and flags.
 *
 * <p>Requests to Wise are made here rather than by the page: Wise doesn't answer web pages (CORS), but it answers
 * the app, so the planner gets Wise's live mid-market rate the way Worldly does.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final String UA = "Mozilla/5.0 (Linux; Android) TripPlanner";
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;

    private WebView web;
    private ValueCallback<Uri[]> picking;
    private String saving;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // the saved trips (localStorage)
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100); // Nova's type is set to the pixel; the phone's font size would break its layout

        web.addJavascriptInterface(new Bridge(), "TripAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.loadUrl(HOME);
    }

    @Override
    protected void onPause() {
        // save the trips now, not a moment later, in case Android closes the app while it's in the background
        web.evaluateJavascript("window.TripStore && TripStore.saveNow()", null);
        web.onPause();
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

    /** Back closes the open dialog, then returns to the plan, then leaves the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.TripApp && TripApp.back ? TripApp.back() : false", (handled) -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE) {
            if (picking != null) picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picking = null;
        } else if (request == SAVE_FILE) {
            String text = saving;
            saving = null;
            if (result != RESULT_OK || data == null || data.getData() == null || text == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IOException("no stream");
                out.write(text.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, R.string.saved, Toast.LENGTH_SHORT).show();
            } catch (IOException e) {
                Toast.makeText(this, R.string.save_failed, Toast.LENGTH_LONG).show();
            }
        }
    }

    /** What the page can ask of the app: window.TripAndroid. */
    private class Bridge {
        /** The app's language, first choice first (e.g. "es-CO,en-US"): the phone's, or the one picked for this app
         *  in Settings, Apps, Trip planner, Language. The page shows Spanish when it starts with "es". */
        @JavascriptInterface
        public String locale() {
            return getResources().getConfiguration().getLocales().toLanguageTags();
        }

        /** A light tick as a button or a switch answers: the phone's own touch feedback, the kind its keyboard and
         *  settings give, so it follows Settings, Sound and vibration, and asks for no permission. "tap" for a
         *  button, "switch" for a switch's lit frame moving, "step" for each repeat of a held stepper. */
        @JavascriptInterface
        public void feel(String kind) {
            final int tick;
            if ("switch".equals(kind)) {
                tick = Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CONTEXT_CLICK;
            } else if ("step".equals(kind)) {
                tick = Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_FREQUENT_TICK : HapticFeedbackConstants.CLOCK_TICK;
            } else {
                tick = HapticFeedbackConstants.CONTEXT_CLICK;
            }
            web.post(() -> web.performHapticFeedback(tick));
        }

        /** Export: the system's "save as" screen, then the backup is written where the user chose. */
        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    saving = null;
                    Toast.makeText(MainActivity.this, R.string.no_saver, Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private class Chrome extends WebChromeClient {
        /** Import: the page's file input opens the system's file picker. */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = callback;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*"); // backups often come back from cloud drives without a JSON type
            try {
                startActivityForResult(i, PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                picking = null;
                return false;
            }
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            String host = u.getHost();
            if (HOST.equals(host)) return asset(u.getPath());
            if ("wise.com".equals(host) && "GET".equals(req.getMethod())) return wise(u.toString());
            return null; // rates and flags go out as usual
        }

        /** Links out of the planner open in the browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException e) { /* nothing can open it */ }
            return true;
        }
    }

    /** One of the planner's own files, from the APK's assets. */
    private WebResourceResponse asset(String path) {
        String p = path == null || path.equals("/") ? "index.html" : path.replaceFirst("^/+", "");
        String type = typeOf(p);
        String enc = type.startsWith("text/") || type.contains("json") || type.contains("svg") ? "UTF-8" : null;
        try {
            InputStream in = getAssets().open(p);
            return new WebResourceResponse(type, enc, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(),
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    /** Wise's rate feed, fetched by the app and handed to the page with the header the page needs to read it. */
    private static WebResourceResponse wise(String url) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Cache-Control", "no-store");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(6000);
            c.setReadTimeout(6000);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", "application/json, */*");
            c.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            byte[] body = in == null ? new byte[0] : readAll(in);
            String reason = c.getResponseMessage();
            if (reason == null || reason.trim().isEmpty()) reason = code < 400 ? "OK" : "Error";
            return new WebResourceResponse("application/json", "UTF-8", code, reason, headers,
                    new ByteArrayInputStream(body));
        } catch (Exception e) {
            return new WebResourceResponse("application/json", "UTF-8", 502, "Bad Gateway", headers,
                    new ByteArrayInputStream(new byte[0]));
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        try (InputStream src = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = src.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static String typeOf(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }
}
