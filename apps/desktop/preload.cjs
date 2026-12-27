const { contextBridge, ipcRenderer } = require("electron");

// Only the top-level editor can receive commands and acknowledge a close.
if (process.isMainFrame) {
  ipcRenderer.on("edit-history", (_event, redo) => {
    // Let the focused Tiptap view, suggestion review or Find field handle the
    // same command as the keyboard. Text inputs also have a native undo stack.
    const target = document.activeElement;
    if (!target) return;
    const mac = process.platform === "darwin";
    const key = new KeyboardEvent("keydown", {
      key: "z", code: "KeyZ", keyCode: 90, ctrlKey: !mac, metaKey: mac,
      shiftKey: redo, bubbles: true, cancelable: true,
    });
    if (target.dispatchEvent(key) && !target.matches(".ProseMirror")) {
      document.execCommand(redo ? "redo" : "undo");
    }
  });
  contextBridge.exposeInMainWorld("inkPage", {
    read: () => ipcRenderer.sendSync("page-read"),
    save: prefs => ipcRenderer.send("page-save", prefs),
    listen(handle) {
      const update = (_event, prefs) => handle(prefs);
      ipcRenderer.on("page-change", update);
      return () => { ipcRenderer.off("page-change", update); };
    },
  });
  if (location.protocol !== "inkwrite:") {
    contextBridge.exposeInMainWorld("inkLogin", {
      start: provider => ipcRenderer.send("login-start", provider),
      cancel: () => ipcRenderer.send("login-cancel"),
      listen(handle) {
        const update = (_event, provider) => handle(provider);
        ipcRenderer.on("login-pending", update);
        return () => ipcRenderer.off("login-pending", update);
      },
    });
    contextBridge.exposeInMainWorld("pickLocalReference", () => navigator.userActivation.isActive ? ipcRenderer.invoke("pick-reference") : Promise.resolve(null));
  } else if (location.search === "?reference") {
    contextBridge.exposeInMainWorld("referenceChoice", item => ipcRenderer.send("reference-choice", item));
  } else {
    setupEditor();
  }
}

function setupEditor() {
  let ready = false;
  contextBridge.exposeInMainWorld("inkwrite", {
    browsing: active => ipcRenderer.send("browsing", active),
    openCloud: () => ipcRenderer.send("open-cloud"),
    subscribe(handle) {
      const listener = async (_event, command) => {
        if (command !== "close") return handle(command);
        // Commit the active title field before the close handler drains writes.
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
        document.body.inert = true;
        try {
          await handle(command);
          ipcRenderer.send("saved", true);
        } catch {
          document.body.inert = false;
          ipcRenderer.send("saved", false);
        }
      };
      ipcRenderer.on("command", listener);
      if (!ready) {
        ready = true;
        ipcRenderer.send("editor-ready");
      }
      return () => { ipcRenderer.removeListener("command", listener); };
    },
  });
}
