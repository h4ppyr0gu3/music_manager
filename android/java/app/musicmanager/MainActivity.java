package app.musicmanager;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shows the phone page (bundled in the APK under assets/) in a WebView and
 * gives it two things a web page can't have: the phone's music folder and a
 * player that keeps going in the background.
 *
 * The page is served from https://appassets.androidplatform.net/, a name
 * reserved for exactly this, so it counts as a secure page.
 */
public class MainActivity extends Activity implements Player.Listener {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PICK_FOLDER = 1;

    private WebView web;
    private Library library;
    private Player player;
    private final ExecutorService io = Executors.newFixedThreadPool(3);

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        library = Library.get(this);
        player = Player.get(this);
        setVolumeControlStream(AudioManager.STREAM_MUSIC); // volume keys change music volume

        if (BuildInfo.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#121110"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // the computer is plain http on the home network
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        web.addJavascriptInterface(new Bridge(), "MMNativeBridge");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
        setContentView(web);
        web.requestFocus();

        player.setListener(this);
        web.loadUrl("https://" + HOST + "/mini/index.html");

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 2);
        }
        handleIntent(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent != null && Player.ACTION_SHOW.equals(intent.getAction())) emit("show", new JSONObject());
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.mmBack ? mmBack() : false", (handled) -> {
            if (!"true".equals(handled)) moveTaskToBack(true); // keep playing, like other music apps
        });
    }

    @Override protected void onDestroy() {
        player.setListener(null);
        web.destroy();
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FOLDER) return;
        JSONObject o = new JSONObject();
        try {
            Uri tree = result == RESULT_OK && data != null ? data.getData() : null;
            if (tree != null) {
                library.setTree(tree);
                o.put("ok", true).put("name", library.folderName());
            } else {
                o.put("ok", false);
            }
        } catch (Exception e) {
            try { o.put("ok", false).put("error", e.getMessage()); } catch (Exception ignored) { /* never */ }
        }
        emit("folder", o);
    }

    @Override public void onPlayerEvent(String name, JSONObject data) { emit(name, data); }

    /** Calls window.__mmEvent(name, data) in the page. */
    private void emit(String name, Object data) {
        final String js = "window.__mmEvent && __mmEvent(" + JSONObject.quote(name) + "," + data + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    /** Methods the page can call, as window.MMNativeBridge.*. They run on a background thread. */
    private final class Bridge {
        @JavascriptInterface public String config() {
            JSONObject o = new JSONObject();
            try {
                o.put("computer", getString(R.string.default_computer));
                o.put("folder", library.hasFolder() ? library.folderName() : "");
                o.put("version", BuildInfo.VERSION);
            } catch (Exception ignored) { /* never */ }
            return o.toString();
        }

        @JavascriptInterface public void pickFolder() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                startActivityForResult(i, PICK_FOLDER);
            });
        }

        /** Slow work: answers later through __mmEvent('cb', {id, result | error}). */
        @JavascriptInterface public void async(String method, String arg, int id) {
            io.execute(() -> {
                JSONObject reply = new JSONObject();
                try {
                    reply.put("id", id);
                    if ("list".equals(method)) reply.put("result", library.scan());
                    else throw new IllegalArgumentException("Unknown method " + method);
                } catch (Exception e) {
                    try { reply.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) { /* never */ }
                }
                emit("cb", reply);
            });
        }

        @JavascriptInterface public void setAll(String json) { onMain(() -> player.setAll(new JSONArray(json))); }
        @JavascriptInterface public void setQueue(String json) { onMain(() -> player.setQueue(new JSONObject(json))); }
        @JavascriptInterface public void updateQueue(String json) { onMain(() -> player.updateQueue(new JSONArray(json))); }
        @JavascriptInterface public void toggle() { onMain(player::toggle); }
        @JavascriptInterface public void play() { onMain(player::play); }
        @JavascriptInterface public void pause() { onMain(player::pause); }
        @JavascriptInterface public void next() { onMain(player::next); }
        @JavascriptInterface public void prev() { onMain(player::prev); }
        @JavascriptInterface public void seek(double ms) { onMain(() -> player.seek((int) ms)); }
        @JavascriptInterface public void setGain(double db) { onMain(() -> player.setGain(db)); }

        @JavascriptInterface public String snapshot() {
            final String[] out = {"{}"};
            final Object lock = new Object();
            synchronized (lock) {
                runOnUiThread(() -> {
                    synchronized (lock) {
                        out[0] = player.snapshot().toString();
                        lock.notifyAll();
                    }
                });
                try { lock.wait(1500); } catch (InterruptedException ignored) { /* return what we have */ }
            }
            return out[0];
        }
    }

    private interface Job { void run() throws Exception; }

    private void onMain(Job job) {
        runOnUiThread(() -> {
            try { job.run(); } catch (Exception e) { emit("error", JSONObject.quote(String.valueOf(e.getMessage()))); }
        });
    }

    /** Serves the bundled page and byte ranges of music files; everything else goes to the network. */
    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "/" : u.getPath();
            try {
                if (path.equals("/local/range")) {
                    long off = Long.parseLong(u.getQueryParameter("o"));
                    int len = Integer.parseInt(u.getQueryParameter("n"));
                    byte[] b = library.read(u.getQueryParameter("p"), off, len);
                    String type = u.getQueryParameter("t");
                    return respond(type == null ? "application/octet-stream" : type, new ByteArrayInputStream(b), "max-age=3600");
                }
                InputStream in = getAssets().open(path.substring(1));
                return respond(mimeFor(path), in, "no-cache");
            } catch (Exception e) {
                WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                r.setStatusCodeAndReasonPhrase(404, "Not found");
                return r;
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { /* no browser */ }
            return true; // links such as Deezer open outside the app
        }
    }

    private static WebResourceResponse respond(String mime, InputStream in, String cache) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", cache);
        String charset = mime.startsWith("text/") || mime.endsWith("javascript") || mime.endsWith("json") || mime.endsWith("svg+xml") ? "utf-8" : null;
        return new WebResourceResponse(mime, charset, 200, "OK", headers, in);
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }
}
