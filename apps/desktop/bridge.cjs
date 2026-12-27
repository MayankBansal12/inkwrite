const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { origin } = require("./build/service.json");
const { cloudWindow } = require("./services.cjs");

function bridge(editor) {
  const cloudFrame = event => event.sender === cloudWindow()?.webContents &&
    event.senderFrame === event.sender.mainFrame && event.sender.getURL().startsWith(origin + "/docs");
  const authorized = event => cloudFrame(event) || (event.sender === editor()?.webContents &&
    event.senderFrame === event.sender.mainFrame && event.sender.getURL().startsWith("inkwrite://editor/"));

  // Store only page appearance in common. No cookies, chat history or
  // document identifiers cross the local/cloud storage boundary here.
  const file = path.join(app.getPath("userData"), "page-settings.json");
  let prefs;
  try { prefs = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  ipcMain.on("page-read", event => { event.returnValue = (authorized(event) || (picker && event.sender === picker.webContents && event.senderFrame === event.sender.mainFrame)) ? prefs ?? null : null; });
  ipcMain.on("page-save", (event, value) => {
    if (!authorized(event) || !value) return;
    const { font, custom, size, spacing, width, theme } = value;
    if (!["Sans", "Serif", "Mono", "Hand", "Humanist", "Book", "Custom"].includes(font)
      || typeof custom !== "string" || custom.length > 256 || !Number.isInteger(size) || size < 14 || size > 32
      || !["Tight", "Normal", "Loose"].includes(spacing) || !["Narrow", "Normal", "Wide"].includes(width)
      || !["Light", "Sepia", "Dark"].includes(theme)) return;
    const next = { font, custom, size, spacing, width, theme };
    if (JSON.stringify(next) === JSON.stringify(prefs)) return;
    prefs = next;
    try { fs.writeFileSync(file, JSON.stringify(prefs)); } catch { /* Each renderer retains its own fallback. */ }
    for (const window of [editor(), cloudWindow()]) {
      if (window && window.webContents !== event.sender) window.webContents.send("page-change", prefs);
    }
  });

  let picker;
  ipcMain.handle("pick-reference", event => {
    if (!cloudFrame(event) || picker) return null;
    const frame = event.senderFrame;
    const parent = cloudWindow();
    return new Promise(resolve => {
      // Only this local, modal window may enumerate files and return a choice.
      const dialog = picker = new BrowserWindow({
        parent, modal: true, width: 480, height: 540, title: "Reference a document",
        autoHideMenuBar: true, minimizable: false, backgroundColor: require("./window.cjs").pageColor(),
        webPreferences: { preload: path.join(__dirname, "preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false },
      });
      dialog.setMenu(null);
      require("./window.cjs").editingMenu(dialog);
      const wc = dialog.webContents;
      wc.on("will-navigate", event => event.preventDefault());
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      let selected = null;
      const finish = (reply, item) => {
        if (reply.sender !== wc || reply.senderFrame !== wc.mainFrame) return;
        if (item && typeof item.label === "string" && typeof item.text === "string" && item.text.length <= 40000)
          selected = { label: item.label.slice(0, 160), text: item.text };
        dialog.close();
      };
      const cancel = () => dialog.close();
      ipcMain.on("reference-choice", finish);
      event.sender.once("did-start-navigation", cancel);
      dialog.on("closed", () => {
        picker = undefined;
        ipcMain.off("reference-choice", finish);
        event.sender.off("did-start-navigation", cancel);
        resolve(!parent.isDestroyed() && frame === parent.webContents.mainFrame ? selected : null);
      });
      dialog.loadURL("inkwrite://editor/?reference").catch(cancel);
    });
  });
}
module.exports = { bridge };
