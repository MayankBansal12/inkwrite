const { desktopCapturer, dialog, Menu, session, shell } = require("electron");
const { origin, shareOrigin } = require("./build/service.json");
const { signIn } = require("./oauth.cjs");

// Proxy only the shared editor's explicit Ask Ink submissions. No access to
// the cloud cookie jar, other service routes or credentials from the bundle.
async function chat(request) {
  if (request.method !== "POST" || request.headers.get("content-type") !== "application/json")
    return new Response(null, { status: 400 });
  try {
    const response = await fetch(origin + "/api/chat", {
      method: "POST", redirect: "error", signal: request.signal,
      headers: { "content-type": "application/json", accept: "application/x-ndjson" },
      body: await request.arrayBuffer(),
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") || "application/json", "cache-control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

function external(window, url) {
  if (!/^(https?:\/\/|mailto:)/i.test(url)) return;
  dialog.showMessageBox(window, {
    message: url.startsWith("mailto:") ? "Open your email app?" : "Open link in your browser?",
    detail: url, buttons: ["Cancel", "Open"], cancelId: 0, defaultId: 0,
  }).then(({ response }) => {
    if (response === 1) return shell.openExternal(url);
  }).catch(() => dialog.showErrorBox("Inkwrite", "Couldn’t open the link."));
}

const documentPath = /^\/docs(?:\/[a-z0-9]+)?$/;
const trusted = url => URL.canParse(url) && new URL(url).origin === origin;
let cloud;
let opening;
let retryCloudAction;
let quitting = false;

function closeCloudForQuit(app, cancelled) {
  if (quitting) return;
  quitting = true;
  const window = cloud;
  const resume = () => setImmediate(() => app.quit());
  window.once("closed", resume);
  window.webContents.once("will-prevent-unload", () => {
    quitting = false;
    window.off("closed", resume);
    cancelled();
  });
  window.close();
}

function navigateCloud(window, url) {
  const retry = () => navigateCloud(window, url);
  retryCloudAction = retry;
  window.loadURL(url).catch(() => {}).finally(() => {
    if (retryCloudAction === retry) retryCloudAction = undefined;
  });
}

// Give the cloud window a local first paint. The launcher may still be
// bringing up the loopback server when the writer opens their first link.
async function startCloud(window, destination) {
  const paper = require("./window.cjs").pageColor();
  const dark = paper === "#1a1c20";
  const logo = require("node:fs").readFileSync(require("node:path").join(__dirname, "build/inkwrite.svg"), "base64");
  const status = `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
    <title>Inkwrite</title><style>
      body{margin:0;background:${paper};color:${dark ? "#e3e5ea" : "#343440"};display:grid;place-items:center;height:100vh;font:15px system-ui,sans-serif}
      main{display:grid;gap:16px;justify-items:center;animation:appear .15s .18s both}
      img{width:44px;color-scheme:${dark ? "dark" : "light"}}
      a{color:inherit;text-underline-offset:4px;padding:10px;animation:appear .2s .75s both}
      a:focus{animation:none}
      @keyframes appear{from{opacity:0}to{opacity:1}}
      @media(prefers-reduced-motion:reduce){main,a{animation:none}}
    </style><main><img src="data:image/svg+xml;base64,${logo}" alt=""><span role="status">Opening cloud documents…</span>
      <a href="${origin}/playground">Write on this device</a></main></html>`;
  await window.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(status)).catch(() => {});
  if (origin === "http://127.0.0.1:3001") {
    const deadline = Date.now() + 3500;
    while (!window.isDestroyed() && Date.now() < deadline) {
      try {
        await fetch(origin + "/inkwrite.svg", { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(700) });
        break;
      } catch { await new Promise(resolve => setTimeout(resolve, 150)); }
    }
  }
  if (window.isDestroyed()) return;
  opening = undefined;
  navigateCloud(window, origin + destination.path);
}

// No background capture or implicit selection, even on single-display systems.
function permissions(partition, current, validURL) {
  const trustedContents = wc => !!wc && wc === current()?.webContents && validURL(wc.getURL());
  const allow = (wc, permission) => trustedContents(wc) &&
    ["clipboard-sanitized-write", "display-capture", "web-printing", "fullscreen"].includes(permission);
  partition.setPermissionRequestHandler((wc, permission, respond, details) =>
    respond(allow(wc, permission) && details.isMainFrame !== false));
  partition.setPermissionCheckHandler(allow);
  partition.setDisplayMediaRequestHandler(async (request, respond) => {
    const window = current();
    const allowed = () => window && !window.isDestroyed() && trustedContents(window.webContents)
      && request.frame === window.webContents.mainFrame;
    if (!allowed() || !request.userGesture || request.audioRequested || !request.videoRequested) return respond(null);
    let chosen = false;
    function finish(source) {
      if (chosen) return;
      chosen = true;
      if (request.frame) respond(source && allowed() ? { video: source } : null);
    }
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 0, height: 0 } });
      if (!allowed()) return finish();
      const menu = Menu.buildFromTemplate([
        { label: "Choose a screen or window to capture", enabled: false },
        { type: "separator" },
        { label: "This Inkwrite window", click: () => finish(request.frame) },
        ...sources.map((source, index) => ({
          label: (source.name || "Source " + (index + 1)).replaceAll("&", "&&"),
          click: () => finish(source),
        })),
        { type: "separator" }, { label: "Cancel", click: () => finish() },
      ]);
      menu.popup({ window, callback: () => setImmediate(() => finish()) });
    } catch { finish(); }
  }, { useSystemPicker: true });
}

function openCloud(local, path = "/docs") {
  if (cloud) {
    if (cloud.isMinimized()) cloud.restore();
    cloud.focus();
    if (opening) {
      if (path !== "/docs") opening.path = path;
      return;
    }
    if (path !== "/docs" && origin + path !== cloud.webContents.getURL()) navigateCloud(cloud, origin + path);
    return;
  }
  const partition = session.fromPartition("persist:inkwrite-cloud");
  const window = require("./window.cjs").editorWindow("cloud", {
    webPreferences: { preload: require("node:path").join(__dirname, "preload.cjs"), session: partition, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  cloud = window;
  const contents = window.webContents;
  // Let the server paint the desktop choice before React hydrates the page.
  contents.setUserAgent(contents.getUserAgent() + " InkwriteDesktop/1");
  permissions(partition, () => cloud, trusted);
  let login;
  // loadURL (including Open Copied Document Link) skips will-navigate.
  // A callback from the previous document must never take over its successor.
  contents.on("did-start-navigation", event => {
    if (event.isMainFrame) login?.abort();
  });
  contents.ipc.on("login-start", (event, provider) => {
    if (event.senderFrame !== contents.mainFrame || !trusted(contents.getURL())) return;
    const path = new URL(contents.getURL()).pathname;
    if (!documentPath.test(path)) return;
    route(origin + "/sign-in?provider=" + encodeURIComponent(provider) + "&next=" + path);
  });
  contents.ipc.on("login-cancel", event => {
    if (event.senderFrame !== contents.mainFrame) return;
    login?.abort();
    contents.send("login-pending", null);
  });
  window.on("closed", () => { login?.abort(); cloud = undefined; opening = undefined; quitting = false; retryCloudAction = undefined; });
  window.on("close", () => { retryCloudAction = quitting ? () => require("electron").app.quit() : () => window.close(); });
  const load = path => navigateCloud(window, origin + path);
  contents.on("will-prevent-unload", () => {
    // Let Chromium honour the veto. A new close attempt must check again.
    const retry = retryCloudAction;
    retryCloudAction = undefined;
    dialog.showMessageBox(window, {
      type: "warning", message: "Some cloud changes haven’t synced yet",
      detail: "Keep this window open until saving finishes, then try again. Check your connection if saving takes longer than expected.",
      buttons: retry ? ["Keep editing", "Try again"] : ["Keep editing"], defaultId: 0, cancelId: 0,
    }).then(({ response }) => {
      if (response === 1 && !window.isDestroyed()) retry?.();
    });
  });
  async function unavailable(url) {
    if (window.isDestroyed()) return;
    if (!window.isVisible()) window.show();
    const { response } = await dialog.showMessageBox(window, {
      message: "Cloud documents are unavailable",
      detail: "Check your connection and try again, or open your local documents and write offline.",
      buttons: ["Write on this device", "Try again"], cancelId: 0,
    });
    if (window.isDestroyed()) return;
    if (response === 1 && trusted(url)) load(new URL(url).pathname);
    else route(origin + "/playground");
  }
  contents.on("did-fail-load", (_event, code, _reason, url, main) => {
    if (main && code !== -3) void unavailable(url);
  });
  contents.on("did-navigate", (_event, url, status) => {
    if (trusted(url) && status >= 500) void unavailable(url);
  });
  function route(url) {
    if (!trusted(url)) return external(window, url);
    const target = new URL(url);
    if (target.pathname === "/playground") {
      login?.abort();
      const device = local();
      const dismiss = () => { if (!window.isDestroyed() && !quitting) window.close(); };
      if (device.isVisible()) dismiss();
      else device.once("show", dismiss);
    } else if (target.pathname === "/sign-in") {
      login?.abort();
      login = new AbortController();
      const { signal } = login;
      const next = target.searchParams.get("next");
      const path = documentPath.test(next) ? next : "/docs";
      const provider = target.searchParams.get("provider");
      if (!["GoogleOAuth", "AppleOAuth", "GitHubOAuth"].includes(provider)) return;
      contents.send("login-pending", provider);
      signIn(partition, origin, provider, signal)
        .then(() => { if (!signal.aborted) { window.focus(); load(path); } })
        .catch(() => { if (!signal.aborted) load(path + "?signin=retry"); });
    } else if (documentPath.test(target.pathname)) {
      load(target.pathname + target.search + target.hash);
    }
  }
  contents.on("will-navigate", (event, url) => {
    if (trusted(url) && documentPath.test(new URL(url).pathname)) {
      login?.abort();
      return;
    }
    event.preventDefault();
    route(url);
  });
  contents.on("will-redirect", (event, url) => {
    if (!trusted(url) || !documentPath.test(new URL(url).pathname)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    route(url);
    return { action: "deny" };
  });
  opening = { path };
  void startCloud(window, opening);
}

function openShared(local, text) {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (url && [origin, shareOrigin].includes(url.origin) && documentPath.test(url.pathname)) return openCloud(local, url.pathname + url.hash);
  dialog.showErrorBox("Copy a document link first", "Copy an Inkwrite link from " + origin + "/docs and try again.");
}

module.exports = { cloudWindow: () => cloud, closeCloudForQuit, permissions, openCloud, openShared, external, chat };
