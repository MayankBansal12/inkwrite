// Round 10 · the pen. page.tsx inlines these functions into the HTML (as
// source text, so they can't fail to load with a script chunk). They keep
// every keystroke meant for the draft, from the first paint until the editor
// has taken over, whatever React or the network is doing meanwhile.
//
// Everything listens on window in the capture phase, ahead of React. React's
// own capture listener on the document stops a click or key aimed at a part of
// the page it is still hydrating, so a listener anywhere later would miss it.
//
// - Links to the inline draft focus its plain field in the same gesture.
//   Once the editor is in charge, it takes focus instead.
// - Once someone has asked for the draft (that link, or focusing the field),
//   keys that would land anywhere but a text field (the page itself, or the
//   link just pressed) are held, and typed into the field or the editor as
//   soon as either can take them.
// - Every input in the plain field is saved at once, in memory and in
//   localStorage, so it survives an island failing, the page failing, or a
//   reload. A plain field that appears empty (after a reload, or rebuilt as a
//   static copy) gets the saved text back.
// - The editor (Takeaway.tsx) takes the text, caret, focus and any held keys
//   from the field in one frame, then sets `live` and keeps the draft itself.

import { followScroll } from "./navigation";
import { edition } from "./daylight";
import { draftKey, type Pen } from "./draft";
import { films, startFilm, type Films } from "./film";

function pen(key: string) {
  const top = document.getElementById("top")!;

  // The page itself outlives a failed load. If React drops the page for an
  // error screen (a chunk failing after hydration started, beyond the guards
  // in Guard.tsx and Net.tsx, whose own chunks can fail too), put the page
  // back: the same nodes, still holding whatever was typed, with the error
  // screen hidden. Code that ships in the HTML is the only code that can't
  // fail to arrive.
  let rescued = false;
  const keep = new MutationObserver(() => {
    if (!top.isConnected && !document.getElementById("top")) {
      rescued = true;
      document.body.prepend(top);
    }
    // The error screen can arrive a commit later; keep it hidden.
    if (rescued) for (const el of Array.from(document.body.children)) {
      // Inline, since the error screen sets its own display inline.
      if (el !== top && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(el.tagName) && !el.tagName.includes("-")) (el as HTMLElement).style.display = "none";
    }
  });
  keep.observe(document.documentElement, { childList: true });
  keep.observe(document.body, { childList: true });

  const P: Pen = {
    text: null, head: 0, held: [], armed: false, live: false, composing: false, starter: undefined,
    take() { const keys = P.held; P.held = []; P.live = true; observer.disconnect(); return keys; },
  };
  window.__pen = P;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved && typeof saved.text === "string") { P.text = saved.text; P.head = Math.min(saved.head ?? saved.text.length, saved.text.length); P.starter = saved.starter; }
  } catch {}

  const turn = () => document.getElementById("your-turn");
  const plain = (): HTMLTextAreaElement | null => document.querySelector("#your-turn textarea");
  const usable = () => { const f = plain(); return f && f.getClientRects().length ? f : null; };
  const smooth = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const save = (f: HTMLTextAreaElement) => {
    P.text = f.value;
    P.head = f.selectionEnd;
    try {
      localStorage.setItem(key, JSON.stringify({ text: f.value, head: f.selectionEnd }));
      turn()?.removeAttribute("data-unsaved");
    } catch {
      turn()?.setAttribute("data-unsaved", "");
    }
  };
  // The three ways to start (round 11). The section carries the current one
  // (data-starter) and whether the page holds the visitor's own words
  // (data-written), when the choices step back. Takeaway.tsx keeps both once
  // the editor is in charge.
  const mark = () => {
    const section = turn();
    if (!section) return;
    const f = plain();
    if (P.starter) section.dataset.starter = P.starter;
    else delete section.dataset.starter;
    section.toggleAttribute("data-written", !P.starter && !!f?.value);
    for (const b of Array.from(section.querySelectorAll("[data-start]"))) b.setAttribute("aria-pressed", String(b.getAttribute("data-start") === (P.starter ?? "")));
  };
  const type = (f: HTMLTextAreaElement, keys: string[]) => {
    for (const k of keys) {
      if (k === "\b") {
        const at = f.selectionStart;
        if (at !== f.selectionEnd) f.setRangeText("", at, f.selectionEnd, "end");
        else if (at > 0) f.setRangeText("", at - 1, at, "end");
      } else f.setRangeText(k, f.selectionStart, f.selectionEnd, "end");
    }
    save(f);
  };
  // Give held keys to the plain field once it is on the page.
  const deliver = () => {
    if (P.live || !P.held.length) return;
    const f = usable();
    if (!f) return;
    if (document.activeElement !== f) f.focus({ preventScroll: true });
    type(f, P.held.splice(0));
  };
  // A plain field that appears empty gets the saved draft back.
  let filled: HTMLTextAreaElement | null = null;
  const fill = () => {
    const f = plain();
    if (!f || f === filled) return;
    filled = f;
    if (!f.value && P.text) {
      f.value = P.text;
      f.setSelectionRange(P.head, P.head);
    }
    mark();
    deliver();
  };
  const observer = new MutationObserver(fill);
  observer.observe(document, { childList: true, subtree: true });
  addEventListener("DOMContentLoaded", fill);

  let tries = 0;
  const jump = () => {
    const section = turn(), f = usable();
    if (!section || (!f && !P.live)) {
      if (++tries < 900) requestAnimationFrame(jump);
      return;
    }
    section.scrollIntoView({ block: "start", behavior: smooth() ? "smooth" : "instant" });
    if (P.live) section.dispatchEvent(new Event("take-pen"));
    else { f!.focus({ preventScroll: true }); deliver(); }
  };
  // A choice before the editor is in charge is kept, and the editor opens
  // with it (Takeaway.tsx); afterwards the editor makes it. Never over the
  // visitor's own words: then the choices have stepped back.
  addEventListener("click", (e: MouseEvent) => {
    const choice = (e.target as Element).closest?.("[data-start]");
    if (!choice) return;
    e.preventDefault();
    const name = choice.getAttribute("data-start")!, section = turn();
    if (P.live) { section?.dispatchEvent(new CustomEvent("starter", { detail: name })); return; }
    if (section?.hasAttribute("data-written")) return;
    if (P.starter === name) return;
    P.starter = name || undefined;
    // A starter restored as plain text gives way to the new choice.
    const f = plain();
    if (f?.value) { f.value = ""; save(f); }
    mark();
    section?.dispatchEvent(new Event("starter-pending"));
  }, true);
  addEventListener("click", (e: MouseEvent) => {
    const target = e.target as Element;
    const start = target.closest?.('#top a[href="/playground?start=blank"]');
    const section = turn();
    if (start && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.button &&
        section?.matches("[data-written],[data-starter]")) {
      e.preventDefault();
      const open = section.querySelector<HTMLButtonElement>("[data-open-draft]");
      if (open) open.click();
      else {
        P.openDraft = true;
        section.dispatchEvent(new Event("starter-pending"));
        // Even if the editor bundle never arrives, keep the writer with their work.
        window.setTimeout(() => {
          const message = section.querySelector<HTMLElement>("[data-draft-loading]");
          if (!P.openDraft || !message) return;
          message.hidden = false;
          jump();
        }, 4000);
      }
      return;
    }
    if (start) {
      // A first visit inherits the selected paper, even before hydration.
      // Once a writer has picked a background it always wins.
      try {
        if (!localStorage.getItem("wavmo.appearance")) {
          localStorage.setItem("wavmo.appearance", JSON.stringify({ theme: top.dataset.look === "dusk" ? "Dark" : "Sepia" }));
        }
      } catch { /* The editor also works without saved preferences. */ }
    }
    const link = target.closest?.('a[href="#your-turn"]');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    P.armed = true;
    tries = 0;
    jump();
  }, true);
  const inside = (t: EventTarget | null) => !!(t instanceof Node && turn()?.contains(t));
  addEventListener("focusin", e => {
    if (e.target === plain()) { P.armed = true; deliver(); }
    else if (e.target !== document.body && !inside(e.target)) P.armed = false;
  }, true);
  addEventListener("pointerdown", e => {
    const t = e.target as Element;
    if (!inside(t) && !t.closest?.('a[href="#your-turn"]')) P.armed = false;
  }, true);
  addEventListener("input", e => {
    if (P.live || e.target !== plain()) return;
    save(e.target as HTMLTextAreaElement);
    // Their own words (an edit to a restored starter too): the choices step back.
    P.starter = undefined;
    mark();
  }, true);
  addEventListener("compositionstart", () => { P.composing = true; }, true);
  addEventListener("compositionend", () => { P.composing = false; }, true);
  addEventListener("keydown", (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    const editable = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if (P.live || !P.armed || editable || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key === "Enter" ? "\n" : e.key === "Backspace" ? "\b" : e.key;
    if (k.length !== 1) return;
    e.preventDefault();
    if (k === "\b" && P.held.length) P.held.pop();
    else P.held.push(k);
    deliver();
  }, true);
}

// The first thing in the page, before the header and hero are parsed, so no
// frame can show the hero without these marks (a frame painted before a later
// script ran used to swap the wordmark for its print and shift the hero):
// - hold the name until its own lettering has loaded, 0.9 s at most, then let
//   it fade in (hero.module.css);
// - hide a decorative image that fails (a dropped connection), so the page never shows a broken-image icon.
function first() {
  const top = document.getElementById("top")!;
  try {
    top.setAttribute("data-scripted", "");
    // Not when coming back to the page, or arriving at a section further down.
    const visit = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (visit?.type !== "back_forward" && !location.hash) {
      top.setAttribute("data-name", "wait");
      const go = () => { top.setAttribute("data-name", "go"); };
      const late = setTimeout(go, 900);
      Promise.all(["700 99px Syahi", "700 99px 'Syahi Mark'", "400 40px 'Syahi Solid'"].map(face => document.fonts.load(face)))
        .then(() => { clearTimeout(late); go(); }, () => {});
    }
  } catch {}
  addEventListener("error", e => {
    const t = e.target;
    if (t instanceof HTMLImageElement && t.alt === "") t.style.visibility = "hidden";
  }, true);
}

// Before hydration hand the film to native controls. Demo takes over the
// same video, including any pause or seek, when the hero chunk arrives.
function film(files: Films, start: typeof startFilm) {
  addEventListener("click", (event: MouseEvent) => {
    const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[data-film]");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    const video = link.parentElement!.querySelector("video")!;
    if (video.dataset.live) return;
    event.preventDefault();
    event.stopPropagation();
    video.controls = true;
    start(video, files, link.dataset.film === "phone").catch(() => {
      if (!video.dataset.live && video.paused) video.controls = false;
    });
  }, true);
}

export const penScript = `(${pen.toString()})(${JSON.stringify(draftKey)});(${film.toString()})(${JSON.stringify(films)},${startFilm.toString()});(${followScroll.toString()})()`;
export const firstScript = `document.getElementById("top").dataset.look=(${edition.toString()})();(${first.toString()})()`;
