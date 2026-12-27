package page.inkwrite.mobile;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.print.PrintManager;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class Main extends Activity {
    private static final String HOME = Host.ORIGIN + "/inkwrite-local/";
    private static final int PICK = 1, EXPORT = 2;
    private WebView page;
    private FrameLayout content;
    private ImageView splash;
    private ValueCallback<Uri[]> picker;
    private String export;
    private String hostScript;
    private TextView address;
    private LinearLayout bar, root;
    private ScrollView unavailable;
    boolean cloud() { return false; }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        try (InputStream input = getAssets().open("host.js")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int n;
            while ((n = input.read(chunk)) != -1) bytes.write(chunk, 0, n);
            hostScript = bytes.toString("UTF-8");
        } catch (IOException e) { throw new IllegalStateException("Missing editor controls", e); }
        page = new WebView(this);
        page.setBackgroundColor(Color.rgb(255, 253, 248));
        page.setOverScrollMode(View.OVER_SCROLL_NEVER);
        if (cloud()) {
            bar = new LinearLayout(this);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.addView(action("‹  Device", v -> checkPending(this::finish)));
            address = new TextView(this);
            address.setGravity(Gravity.CENTER);
            address.setMaxLines(1);
            address.setTextSize(12);
            bar.addView(address, new LinearLayout.LayoutParams(0, -2, 1));
            bar.addView(action("More", v -> {
                PopupMenu menu = new PopupMenu(this, v);
                menu.getMenu().add("Open document link").setOnMenuItemClickListener(item -> {
                    openLink();
                    return true;
                });
                menu.getMenu().add("Reload").setOnMenuItemClickListener(item -> {
                    checkPending(page::reload);
                    return true;
                });
                menu.show();
            }));
            root.addView(bar);
        }
        content = new FrameLayout(this);
        content.addView(page);
        // Keep the launch surface visible while the first WebView frame loads.
        splash = new ImageView(this);
        splash.setBackgroundColor(Color.rgb(251,246,234));
        splash.setImageResource(getApplicationInfo().icon);
        splash.setScaleType(ImageView.ScaleType.CENTER);
        splash.setClickable(true);
        content.addView(splash);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        splash.postDelayed(this::revealPage, 8000);
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " InkwriteAndroid/0.3");
        // WebView cannot hand blob: URLs to Android's download manager. Fetch
        // the recovery JSON inside its originating document before URL expiry.
        if (cloud()) page.setDownloadListener((url, agent, disposition, mime, length) -> {
            if (!own(Uri.parse(page.getUrl())) || !url.startsWith("blob:" + Host.ORIGIN + "/")) return;
            page.evaluateJavascript("fetch(" + JSONObject.quote(url) + ")"
                + ".then(r=>r.blob()).then(async b=>{if(b.type==='application/json')"
                + "prompt('inkwrite-recovery',await b.text())}).catch(()=>alert('Could not read the draft. Please try again.'))", null);
        });
        page.setWebChromeClient(new Chrome());
        page.setWebViewClient(new Pages());
        page.loadUrl(cloud() ? Host.ORIGIN + "/docs" : HOME);
    }

    private void revealPage() {
        if (splash == null || isDestroyed()) return;
        ImageView cover = splash;
        splash = null;
        cover.setClickable(false);
        cover.animate().alpha(0f).setDuration(140).withEndAction(() -> content.removeView(cover));
    }

    private Button action(String label, View.OnClickListener click) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setAllCaps(false);
        b.setTextColor(Color.rgb(43,47,143));
        b.setText(label);
        b.setOnClickListener(click);
        return b;
    }

    private static boolean own(Uri u) {
        return Host.ORIGIN.equals(u.getScheme() + "://" + u.getEncodedAuthority());
    }

    // The personal preview is protected by bb before reaching Inkwrite.
    private static boolean signInHost(Uri target) {
        if (!"https".equals(target.getScheme())) return false;
        String host = target.getHost();
        return host != null && (host.equals("getbb.app") || host.equals("github.com")
            || host.equals("accounts.google.com") || host.equals("appleid.apple.com")
            || host.equals("api.workos.com") || host.endsWith(".authkit.app"));
    }

    private void surface(String state) {
        if (unavailable != null) return;
        boolean dark = state.endsWith("/Dark");
        boolean library = state.startsWith("library/") || state.startsWith("workspace/");
        int color = dark ? Color.rgb(26,28,32) : state.endsWith("/Sepia") ? Color.rgb(247,239,223)
            : library ? Color.rgb(255,253,248) : Color.WHITE;
        root.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        View decor = getWindow().getDecorView();
        int icons = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        decor.setSystemUiVisibility(dark ? decor.getSystemUiVisibility() & ~icons : decor.getSystemUiVisibility() | icons);
        if (bar != null) {
            bar.setVisibility(state.startsWith("document/") || state.startsWith("workspace/") ? View.GONE : View.VISIBLE);
            address.setVisibility(state.startsWith("signin/") ? View.VISIBLE : View.INVISIBLE);
            bar.setBackgroundColor(Color.WHITE);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void cloudUnavailable(Uri failed) {
        if (unavailable != null || isFinishing()) return;
        // Don't replay sign-in callbacks, form submissions or temporary URLs.
        String path = failed.getEncodedPath();
        String retry = own(failed) && path != null && path.matches("/docs/[a-zA-Z0-9_-]+/?")
            ? Host.ORIGIN + path : Host.ORIGIN + "/docs";
        surface("library/Light");
        bar.setVisibility(View.GONE);
        content.setVisibility(View.GONE);
        unavailable = new ScrollView(this);
        unavailable.setFillViewport(true);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(dp(32), dp(24), dp(32), dp(36));
        ImageView icon = new ImageView(this);
        icon.setImageResource(getApplicationInfo().icon);
        icon.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View view, android.graphics.Outline outline) {
                outline.setOval(0, 0, view.getWidth(), view.getHeight());
            }
        });
        icon.setClipToOutline(true);
        panel.addView(icon, dp(68), dp(68));
        TextView title = new TextView(this);
        title.setText("Cloud is out of reach");
        title.setTypeface(android.graphics.Typeface.SERIF);
        title.setTextColor(Color.rgb(30, 31, 42));
        title.setTextSize(25);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, dp(18), 0, dp(8));
        panel.addView(title);
        TextView hint = new TextView(this);
        hint.setText("Check your connection and try again. You can still write in documents on this device.");
        hint.setTextColor(Color.rgb(87, 87, 98));
        hint.setTextSize(16);
        hint.setLineSpacing(dp(3), 1);
        hint.setMaxWidth(dp(320));
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(0, 0, 0, dp(28));
        panel.addView(hint, -2, -2);
        Button again = action("Try again", v -> {
            root.removeView(unavailable);
            unavailable = null;
            content.setVisibility(View.VISIBLE);
            page.loadUrl(retry);
        });
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(Color.rgb(43, 47, 143));
        shape.setCornerRadius(dp(24));
        again.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x40ffffff), shape, null));
        again.setTextColor(Color.WHITE);
        panel.addView(again, dp(190), dp(48));
        panel.addView(action("Back to device", v -> finish()), dp(190), dp(56));
        unavailable.addView(panel);
        root.addView(unavailable, new LinearLayout.LayoutParams(-1, 0, 1));
    }

    private void openLink() {
        EditText link = new EditText(this);
        link.setSingleLine(true);
        link.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        link.setHint("Paste a link from Inkwrite");
        android.app.AlertDialog dialog = new android.app.AlertDialog.Builder(this)
            .setTitle("Open document link").setView(link)
            .setNegativeButton("Cancel", null).setPositiveButton("Open", null).show();
        dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            Uri uri = Uri.parse(link.getText().toString().trim());
            String path = uri.getEncodedPath();
            if (!own(uri) || path == null || !path.matches("/docs/[a-zA-Z0-9_-]+/?")) {
                link.setError("Use a document link from " + Uri.parse(Host.ORIGIN).getHost());
                return;
            }
            dialog.dismiss();
            checkPending(() -> page.loadUrl(Host.ORIGIN + path));
        });
    }

    private void checkPending(Runnable leave) {
        if (page.getUrl() == null || !own(Uri.parse(page.getUrl()))) { leave.run(); return; }
        // Finish source edits and start async drawing export before checking sync.
        page.evaluateJavascript("!!window.inkFlush?.()", flushing ->
            page.postDelayed(() -> confirmPending(leave), "true".equals(flushing) ? 500 : 0));
    }

    private void confirmPending(Runnable leave) {
        if (isFinishing() || isDestroyed()) return;
        page.evaluateJavascript("document.querySelector('.math-editor,.html-editor,.drawing-editor') ? 'block' : "
            + "document.querySelector('.cloud-activity textarea')?.value.trim() ? 'comment' : "
            + "document.querySelector('.cloud-desk .cloud-state:not([data-phase=idle])')"
            + " && !document.querySelector('.cloud-desk[data-viewing=true]') ? 'sync' : 'ready'", pending -> {
            if ("\"ready\"".equals(pending)) { leave.run(); return; }
            if ("\"block\"".equals(pending)) { notice("Finish editing this block before leaving"); return; }
            new android.app.AlertDialog.Builder(this).setTitle("Leave this document?")
                .setMessage("\"comment\"".equals(pending) ? "Your unsent comment will be discarded."
                    : "Some changes may not have synced yet. Stay until the document saves.")
                .setNegativeButton("Stay", null).setPositiveButton("Leave", (d, w) -> leave.run()).show();
        });
    }

    private class Pages extends WebViewClient {
        private boolean previewSignIn;
        private boolean offeredSignIn;
        @Override public void onReceivedError(WebView web, WebResourceRequest request, WebResourceError error) {
            if (cloud() && request.isForMainFrame()) cloudUnavailable(request.getUrl());
        }
        @Override public void onReceivedHttpError(WebView web, WebResourceRequest request, WebResourceResponse response) {
            if (cloud() && request.isForMainFrame() && response.getStatusCode() >= 500)
                cloudUnavailable(request.getUrl());
            // The private preview's access page links to bb before WorkOS.
            // Only follow that exact sign-in link once, never replay a callback.
            if (cloud() && request.isForMainFrame() && response.getStatusCode() == 401
                && !offeredSignIn && Host.ORIGIN.endsWith(".getbb.app")
                && request.getUrl().toString().equals(Host.ORIGIN + "/docs")) previewSignIn = true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
            if (cloud()) return null;
            Uri u = request.getUrl();
            if (own(u) && "/api/chat".equals(u.getPath()) && "POST".equals(request.getMethod())) return null;
            // Only the packaged editor can load in this view, even on a cold offline launch.
            if (own(u) && "GET".equals(request.getMethod())) {
                String path = HOME.equals(u.toString()) ? "index.html" : u.getPath().replaceFirst("^/", "");
                if (!path.contains("..") && !path.contains("\\")) {
                    String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
                        path.substring(path.lastIndexOf('.') + 1));
                    if (path.endsWith(".js")) mime = "text/javascript";
                    if (path.endsWith(".woff2")) mime = "font/woff2";
                    if (path.endsWith(".wasm")) mime = "application/wasm";
                    if (path.endsWith(".webp")) mime = "image/webp";
                    try {
                        return new WebResourceResponse(mime, null, getAssets().open(path));
                    } catch (IOException missing) { /* No network fallback for local files. */ }
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", null);
        }
        @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!request.isForMainFrame()) return false;
            if (own(u) && "/docs".equals(u.getPath()) && !cloud()) {
                startActivity(new Intent(Main.this, Cloud.class));
                return true;
            }
            if (cloud() && own(u) && "/playground".equals(u.getPath())) {
                finish();
                return true;
            }
            if (cloud() && (own(u) || signInHost(u))) return false;
            if (cloud() && request.hasGesture() && "mailto".equals(u.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_SENDTO, u)); }
                catch (ActivityNotFoundException e) { notice("No email app available. Copy the link instead."); }
                return true;
            }
            if (request.hasGesture() && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
                catch (ActivityNotFoundException e) { notice("No browser available"); }
            }
            return true;
        }
        @Override public void onPageStarted(WebView web, String url, android.graphics.Bitmap icon) {
            if (cloud()) {
                address.setText(Uri.parse(url).getHost());
                Uri next = Uri.parse(url);
                surface(own(next) && next.getPath() != null && next.getPath().startsWith("/docs")
                    ? "workspace/Light" : "signin/Light");
            }
        }
        @Override public void onPageFinished(WebView web, String url) {
            if (unavailable != null) return;
            if (!cloud()) {
                web.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long id) { revealPage(); }
                });
                return;
            }
            if (previewSignIn && !offeredSignIn && url.equals(Host.ORIGIN + "/docs")) {
                offeredSignIn = true;
                String login = "https://getbb.app/dashboard?returnTo=" + Uri.encode(url);
                web.evaluateJavascript("Array.from(document.links).some(a=>a.href===" + JSONObject.quote(login) + ")", found -> {
                    if (isDestroyed() || isFinishing()) return;
                    if ("true".equals(found) && url.equals(web.getUrl())) web.loadUrl(login);
                    else revealPage();
                });
                return;
            }
            Uri u = Uri.parse(url);
            address.setText(u.getHost());
            if (own(u)) web.evaluateJavascript("if(location.origin===" + JSONObject.quote(Host.ORIGIN)
                + "){" + hostScript + "}", result -> {
                    if (!isDestroyed()) web.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                        @Override public void onComplete(long id) { revealPage(); }
                    });
                });
            else revealPage();
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> reply, FileChooserParams params) {
            if (!own(Uri.parse(web.getUrl()))) return false;
            if (picker != null) picker.onReceiveValue(null);
            picker = reply;
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            startActivityForResult(pick, PICK);
            return true;
        }
        @Override public boolean onJsPrompt(WebView web, String url, String message, String value, JsPromptResult result) {
            if (!own(Uri.parse(url))) return false;
            if ("inkwrite-surface".equals(message) && value != null) {
                result.confirm("");
                page.post(() -> surface(value));
                return true;
            }
            if (cloud() && "inkwrite-open-link".equals(message)) {
                result.confirm("");
                page.post(Main.this::openLink);
                return true;
            }
            if (cloud() && "inkwrite-reload".equals(message)) {
                result.confirm("");
                page.post(() -> checkPending(page::reload));
                return true;
            }
            if (cloud() && "inkwrite-device".equals(message)) {
                result.confirm("");
                page.post(() -> checkPending(Main.this::finish));
                return true;
            }
            if ("inkwrite-print".equals(message)) {
                result.confirm("");
                web.post(() -> {
                    PrintManager manager = (PrintManager)getSystemService(PRINT_SERVICE);
                    manager.print("Inkwrite", web.createPrintDocumentAdapter("Inkwrite"), null);
                });
                return true;
            }
            if (cloud() && "inkwrite-recovery".equals(message)) {
                result.confirm("");
                try {
                    new JSONObject(value);
                    export = value;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, "inkwrite-recovery.json"), EXPORT);
                } catch (Exception error) { export = null; notice("Couldn’t save the draft"); }
                return true;
            }
            if (!cloud() && "inkwrite-export".equals(message)) {
                result.confirm("");
                try {
                    JSONObject data = new JSONObject(value);
                    export = data.getString("html");
                    String file = data.getString("name").replace('/', '-') + ".html";
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("text/html").putExtra(Intent.EXTRA_TITLE, file), EXPORT);
                } catch (Exception error) { export = null; notice("Couldn’t start export"); }
                return true;
            }
            return false;
        }
    }

    private void notice(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        if (request == PICK && picker != null) {
            picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, intent));
            picker = null;
        } else if (request == EXPORT) {
            String html = export;
            export = null;
            if (result != RESULT_OK || intent == null || intent.getData() == null) return;
            if (html == null) { notice("Please export again"); return; }
            new Thread(() -> {
                try (OutputStream stream = getContentResolver().openOutputStream(intent.getData())) {
                    stream.write(html.getBytes(StandardCharsets.UTF_8));
                } catch (Exception error) { runOnUiThread(() -> notice("Couldn’t save the file")); }
            }).start();
        }
    }

    @Override public void onBackPressed() {
        if (unavailable != null) { finish(); return; }
        if (cloud() && (page.getUrl() == null || !own(Uri.parse(page.getUrl())))) {
            if (page.canGoBack()) page.goBack(); else finish();
            return;
        }
        page.evaluateJavascript("window.inkBack?.() || false", handled -> {
            if ("true".equals(handled) || isFinishing()) return;
            if (!cloud()) moveTaskToBack(true);
            else checkPending(() -> {
                if (page.canGoBack()) page.goBack(); else finish();
            });
        });
    }

    @Override protected void onPause() {
        page.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); page.onResume(); }
    @Override protected void onDestroy() {
        ((ViewGroup)page.getParent()).removeView(page);
        page.destroy();
        super.onDestroy();
    }
}
