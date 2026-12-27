// Runs in the bundled editor and in the trusted Inkwrite cloud workspace.
(() => {
  document.documentElement.setAttribute("data-ink-phone", "");
  // Report only surface state to Android. Never forward document contents.
  if (/ InkwriteAndroid\//.test(navigator.userAgent) && !window.inkSurfaceObserver) {
    let last;
    const update = () => {
      const desk = document.querySelector(".app.desk");
      const surface = desk?.classList.contains("cloud-desk") ? "document"
        : document.querySelector(".welcome[data-phone],.cloud-opening,.cloud-library.library") ? "workspace"
        : document.querySelector(".welcome") ? "signin"
        : document.querySelector(".library,.first-run,.ink-loading") ? "library" : "page";
      const state = surface + "/" + (desk?.dataset.theme || "Light");
      if (last === state) return;
      last = state;
      window.prompt("inkwrite-surface", state);
    };
    window.inkSurfaceObserver = new MutationObserver(update);
    window.inkSurfaceObserver.observe(document.documentElement,
      { childList:true, subtree:true, attributes:true, attributeFilter:["data-theme"] });
    update();
  }
  const visible = selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
  const press = selector => {
    const button = visible(selector);
    if (button) button.click();
    return !!button;
  };
  const escape = (target = document.activeElement) => {
    target.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", code:"Escape", bubbles:true, cancelable:true}));
    return true;
  };

  window.inkFlush = () => {
    const math = visible(".math-editor [aria-label='LaTeX source']");
    if (math) return escape(math);
    if (press('.html-editor .source-done,.html-editor [title="Back to writing"],.return-write')) return true;
    return false;
  };

  window.inkBack = () => {
    if (window.inkIntroBack) return window.inkIntroBack();
    const menu = visible('[role="menu"]:not([data-ending-style]):not([data-closed])');
    if (menu) return escape(menu.querySelector('[tabindex="0"]') ?? menu);
    const dialog = visible("dialog[open]");
    if (dialog) {
      if (dialog.requestClose) dialog.requestClose();
      else if (dialog.dispatchEvent(new Event("cancel", { cancelable:true }))) dialog.close();
      return true;
    }
    if (visible(".desk-chat")) return escape(visible(".desk-chat"));
    if (press(".review-count[aria-expanded=true]")) return true;
    if (visible(".review-bar")) {
      // Leave the preview without treating Back as an accept or reject decision.
      document.querySelector('[title="Close assistant"]')?.click();
      return true;
    }
    if (visible(".drawing-palette,.appearance-panel,.format-panel,.type-panel,.bubble-input")) return escape();
    if (visible(".slash-menu,.slash-empty")) return escape(visible(".ProseMirror"));
    if (press('[aria-label="Back to image"]')) return true;
    if (window.inkFlush()) return true;
    if (press('[title="Close search"]') || press('[aria-label="Close outline"]')) return true;
    if (press('.exit-focus,[aria-label="Format"][aria-pressed="true"]')) return true;
    const rename = visible("input.doc-name");
    if (rename) { rename.blur(); return true; }
    if (visible(".library")) {
      if (press(".leave-search")) return true;
      if (visible(".cloud-library .folder-toggle[aria-pressed=true]")) return press(".shelf-options button:first-child");
      if (visible('input[type="search"]')?.value || visible(".folder-toggle[aria-pressed=true]")) return escape();
      if (visible('.shelf-options button:not(:first-child)[aria-pressed=true]')) return press(".shelf-options button:first-child");
      return press(".device-link");
    }
    return press('button[aria-label="All documents"]');
  };
  window.print = () => {
    window.dispatchEvent(new Event("beforeprint"));
    window.prompt("inkwrite-print");
  };
})();
