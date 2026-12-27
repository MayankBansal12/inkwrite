const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, session } = require("electron");
const { cloudWindow, closeCloudForQuit, permissions, openCloud, openShared, external, chat } = require("./services.cjs");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const home = "inkwrite://editor/";
const assets = path.join(__dirname, "build");
const mac = process.platform === "darwin";
app.setName("Inkwrite");
protocol.registerSchemesAsPrivileged([{
  scheme: "inkwrite",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}]);

// A stable origin keeps IndexedDB across upgrades and AppImage mount points.
function serveAsset(request) {
  const { host, pathname } = new URL(request.url);
  if (host === "widget" && pathname === "/") {
    // This opaque-origin sandbox cannot access the parent DOM or IPC. Its
    // document carries the same embed CSP as the web editor.
    return new Response(`<!doctype html><script>
      addEventListener("message", event => {
        if (event.source !== parent || event.origin !== "inkwrite://editor" || typeof event.data !== "string") return;
        document.open();
        document.write(event.data);
        document.close();
      }, { once: true });
    </script>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  if (host === "editor" && pathname === "/api/chat") return chat(request);
  if (host !== "editor" || !/^\/[\w./@-]*$/.test(pathname) || pathname.includes("..")) {
    return new Response(null, { status: 404 });
  }
  const file = path.join(assets, pathname === "/" ? "index.html" : pathname);
  return net.fetch(pathToFileURL(file).href);
}

let win;
let quitting = false;
let browsing = false;
// A missing preference (including upgrades from the original preview)
// goes through /docs. Only the cloud session decides whether to ask for login.
const startupFile = path.join(app.getPath("userData"), "startup");
let startup = "cloud";
try { startup = fs.readFileSync(startupFile, "utf8"); } catch {}
function remember(surface) {
  if (startup === surface || quitting) return;
  startup = surface;
  try { fs.writeFileSync(startupFile, surface); } catch { /* Still allow writing. */ }
}
function showLocal() {
  if (!win) return openEditor(true);
  if (win.isMinimized()) win.restore();
  win.focus();
  return win;
}

function activate() {
  const current = BrowserWindow.getFocusedWindow() ?? cloudWindow() ?? win;
  if (current) {
    if (current.isMinimized()) current.restore();
    current.focus();
  } else if (startup === "library" || startup === "editor") {
    openEditor(startup === "library");
  } else {
    openCloud(showLocal);
  }
}

function installMenu(cloud = false) {
  const history = (label, accelerator) => ({
    label, accelerator,
    click: () => (BrowserWindow.getFocusedWindow() ?? (cloud ? cloudWindow() : win))
      ?.webContents.send("edit-history", label === "Redo"),
  });
  const command = (label, accelerator, action) => ({
    label, accelerator, enabled: !browsing || !["export", "print", "focus"].includes(action),
    click: () => win?.webContents.send("command", action),
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [
      { label: "Write on This Device", accelerator: "CmdOrCtrl+Shift+L", click: showLocal },
      { label: "Cloud Documents", accelerator: "CmdOrCtrl+Shift+O", click: () => openCloud(showLocal) },
      { label: "Open Copied Document Link", click: async () => {
        try { openShared(showLocal, (await clipboard.readText()).trim()); }
        catch { dialog.showErrorBox("Couldn’t read the clipboard", "Copy an Inkwrite document link and try again."); }
      } },
      { type: "separator" },
      ...(cloud ? [{ label: "Print…", accelerator: "CmdOrCtrl+P",
        click: () => BrowserWindow.getFocusedWindow()?.webContents.print() }] : [
      command("New Document", "CmdOrCtrl+N", "new"),
      command("All Documents", "CmdOrCtrl+O", "library"),
      { type: "separator" },
      command("Export HTML…", "CmdOrCtrl+Alt+E", "export"),
      command("Print…", "CmdOrCtrl+P", "print"),
      ]),
      { type: "separator" },
      { role: "close" },
      ...(!mac ? [{ role: "quit", accelerator: "Ctrl+Q" }] : []),
    ] },
    { label: "Edit", submenu: [
      history("Undo", "CmdOrCtrl+Z"),
      history("Redo", process.platform === "win32" ? "Ctrl+Y" : "CmdOrCtrl+Shift+Z"),
      { type: "separator" },
      { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "pasteAndMatchStyle" },
      { role: "delete" }, { type: "separator" }, { role: "selectAll" },
      ...(mac ? [{ type: "separator" }, { role: "services" }] : []),
    ] },
    { label: "View", submenu: [
      ...(!cloud ? [command("Focus Mode", "CmdOrCtrl+Shift+.", "focus")] : []),
      { role: "togglefullscreen" },
      { type: "separator" },
      { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomIn", accelerator: "CmdOrCtrl+=", visible: false, acceleratorWorksWhenHidden: true }, { role: "zoomOut" },
    ] },
    ...(mac ? [{ role: "windowMenu" }] : [{ label: "Window", submenu: [{ role: "minimize" }, { role: "close" }] }]),
  ]));
}

function openEditor(library) {
  browsing = library;
  const window = require("./window.cjs").editorWindow("local", {
    icon: path.join(assets, "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  win = window;
  const contents = window.webContents;
  contents.on("will-navigate", (event, url) => {
    // The editor's Retry button reloads the current URL after a failed read.
    if (url === contents.getURL() && url.startsWith(home)) return;
    event.preventDefault();
    if (url === home + "docs") openCloud(showLocal);
  });
  contents.setWindowOpenHandler(({ url }) => {
    external(window, url);
    return { action: "deny" };
  });

  // Closing an Electron window can interrupt a pending IndexedDB transaction.
  let ready = false;
  const onReady = event => {
    if (event.sender === contents && event.senderFrame === contents.mainFrame) ready = true;
  };
  ipcMain.on("editor-ready", onReady);
  let waiting = false;
  let saved = false;
  window.on("close", event => {
    if (saved || contents.isCrashed() || !ready) return;
    event.preventDefault();
    if (waiting) return;
    waiting = true;
    contents.send("command", "close");
  });
  const onSaved = (event, ok) => {
    if (!waiting || event.sender !== contents || event.senderFrame !== contents.mainFrame) return;
    waiting = false;
    if (ok === true) {
      saved = true;
      if (quitting) app.quit();
      else window.close();
    } else {
      quitting = false;
      dialog.showErrorBox("Inkwrite is still open", "Your document couldn’t be saved. Check your disk space and try again.");
    }
  };
  ipcMain.on("saved", onSaved);
  window.on("closed", () => {
    ipcMain.off("editor-ready", onReady);
    ipcMain.off("saved", onSaved);
    win = undefined;
  });
  window.loadURL(home + (library ? "?workspace=documents" : "")).catch(error => {
    dialog.showErrorBox("Couldn’t open Inkwrite", error.message);
    window.destroy();
  });
  return window;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (app.isReady()) activate(); });
  app.on("browser-window-focus", (_event, focused) => {
    if (focused === win) remember(browsing ? "library" : "editor");
    else if (focused === cloudWindow()) remember("cloud");
    installMenu(focused !== win);
  });
  ipcMain.on("browsing", (event, active) => {
    if (event.sender !== win?.webContents || event.senderFrame !== event.sender.mainFrame) return;
    browsing = !!active;
    if (win.isFocused()) remember(browsing ? "library" : "editor");
    if (!cloudWindow()?.isFocused()) installMenu();
  });
  ipcMain.on("open-cloud", event => {
    if (win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame) openCloud(showLocal);
  });
  app.on("before-quit", event => {
    const cloud = cloudWindow();
    quitting = true;
    if (!cloud) return;
    // Resolve the cloud window's beforeunload veto before closing local drafts.
    event.preventDefault();
    closeCloudForQuit(app, () => { quitting = false; });
  });
  app.on("window-all-closed", () => { if (!mac) app.quit(); });
  app.whenReady().then(() => {
    protocol.handle("inkwrite", serveAsset);
    require("./bridge.cjs").bridge(() => win);
    permissions(session.defaultSession, () => win, url => url.startsWith(home));
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
      ({ frame, url, resourceType }, respond) => {
        const widgetAsset = frame?.url === "inkwrite://widget/" && url.startsWith("https://") &&
          ["script", "stylesheet", "font", "image", "media"].includes(resourceType);
        respond({ cancel: !widgetAsset });
      },
    );
    installMenu();
    activate();
    app.on("activate", activate);
  });
}
