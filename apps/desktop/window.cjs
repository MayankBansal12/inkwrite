const { app, BrowserWindow, clipboard, Menu, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

function pageColor() {
  try {
    const { theme } = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "page-settings.json"), "utf8"));
    if (theme === "Dark") return "#1a1c20";
    if (theme === "Sepia") return "#f7efdf";
  } catch { /* Light paper is the default. */ }
  return "#ffffff";
}

// Keep the local workspace and the cloud window independently positioned.
// A disconnected monitor should never strand an editor off screen.
function editorWindow(name, options) {
  const file = path.join(app.getPath("userData"), name + "-window.json");
  const work = screen.getPrimaryDisplay().workArea;
  let bounds = { width: Math.min(1240, work.width), height: Math.min(860, work.height) };
  let maximized = false;
  try {
    const { x, y, width, height, max } = JSON.parse(fs.readFileSync(file, "utf8"));
    if ([x,y,width,height].every(Number.isInteger) && width >= 720 && height >= 500) {
      const area = screen.getDisplayMatching({ x, y, width, height }).workArea;
      if (x + width > area.x + 100 && x < area.x + area.width - 100 &&
          y >= area.y && y < area.y + area.height - 80) {
        bounds = { x, y, width: Math.min(width, area.width), height: Math.min(height, area.height) };
        maximized = !!max;
      }
    }
  } catch { /* First launch or missing state. */ }
  const suffix = name === "local" ? " · On this device" : " · Cloud";
  const window = new BrowserWindow({
    backgroundColor: pageColor(), title: "Inkwrite" + suffix,
    ...bounds, minWidth: 720, minHeight: 500, autoHideMenuBar: true, show: false, ...options,
  });
  window.on("page-title-updated", (event, title) => {
    event.preventDefault();
    window.setTitle((title.replace(/ · Inkwrite$/, "").trim() || "Inkwrite") + suffix);
  });
  const session = window.webContents.session;
  const learn = () => session.addWordToSpellCheckerDictionary("Inkwrite");
  learn();
  session.once("spellcheck-dictionary-initialized", learn);
  window.once("ready-to-show", () => {
    if (maximized) window.maximize();
    window.show();
  });
  window.on("close", () => {
    const position = { ...window.getNormalBounds(), max: window.isMaximized() };
    try { fs.writeFileSync(file, JSON.stringify(position)); } catch { /* Position is optional. */ }
  });
  editingMenu(window);
  return window;
}

function editingMenu(window) {
  const wc = window.webContents;
  wc.on("context-menu", (_event, params) => {
    const { editFlags, isEditable, selectionText, dictionarySuggestions, misspelledWord } = params;
    const link = /^(https?:\/\/|mailto:)/i.test(params.linkURL) && params.linkURL;
    if (!isEditable && !selectionText && !link) return;
    const items = [];
    if (link) {
      items.push({ label: "Copy Link", click: () => clipboard.writeText(link) });
      if (isEditable || selectionText) items.push({ type: "separator" });
    }
    if (isEditable && misspelledWord) {
      for (const word of dictionarySuggestions.slice(0, 5))
        items.push({ label: word.replaceAll("&", "&&"), click: () => wc.replaceMisspelling(word) });
      if (!items.length) items.push({ label: "No spelling suggestions", enabled: false });
      items.push({ label: "Add to Dictionary", click: () => wc.session.addWordToSpellCheckerDictionary(misspelledWord) });
      items.push({ type: "separator" });
    }
    if (isEditable) items.push({ role: "cut", enabled: editFlags.canCut });
    if (isEditable || selectionText) items.push({ role: "copy", enabled: editFlags.canCopy });
    if (isEditable) items.push({ role: "paste", enabled: editFlags.canPaste },
      { role: "pasteAndMatchStyle", label: "Paste Without Formatting", enabled: editFlags.canPaste });
    items.push({ type: "separator" }, { role: "selectAll", enabled: editFlags.canSelectAll });
    Menu.buildFromTemplate(items).popup({ window, x: params.x, y: params.y });
  });
}

module.exports = { editorWindow, editingMenu, pageColor };
